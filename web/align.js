(function () {
  "use strict";

  // A coarse envelope is enough for phrase boundaries. Limit both the number of
  // windows and samples per window so long recordings stay cheap on the UI thread.
  function envelope(buffer, duration) {
    if (!buffer || typeof buffer.getChannelData !== "function") return null;
    const channels = [buffer.getChannelData(0)];
    if (buffer.numberOfChannels > 1) channels.push(buffer.getChannelData(1));
    const length = channels[0].length;
    const frames = Math.min(48000, Math.floor(length / 4), Math.ceil(duration / 0.04));
    if (frames < 6) return null;
    const rms = new Float64Array(frames);
    for (let frame = 0; frame < frames; frame++) {
      const first = Math.floor(frame * length / frames);
      const limit = Math.floor((frame + 1) * length / frames);
      const stride = Math.max(1, Math.ceil((limit - first) / 180));
      let energy = 0;
      let count = 0;
      // Stagger the decimation phase to avoid sampling a pure tone at its zeros.
      for (let ix = first; ix < limit; ix += stride) {
        const sample = Math.min(limit - 1, ix + (frame + count * 7) % stride);
        for (const channel of channels) energy += channel[sample] ** 2;
        count++;
      }
      rms[frame] = Math.sqrt(energy / (count * channels.length));
    }
    return rms;
  }

  function findPauses(buffer, duration) {
    let rms;
    try {
      rms = envelope(buffer, duration);
    } catch {
      // A detached AudioBuffer can become unreadable after playback is replaced.
      return null;
    }
    if (!rms) return null;
    const size = rms.length;
    const step = duration / size;
    const sorted = rms.slice().sort();
    const peak = sorted[size - 1];
    if (!Number.isFinite(peak) || peak < 1e-7) return null;
    const reference = Math.max(peak * 0.05, sorted[Math.floor(size * 0.9)]);
    const silent = reference * 0.032;
    let first = 0, last = size - 1;
    while (first < size && rms[first] <= silent) first++;
    while (last > first && rms[last] <= silent) last--;
    // A lone click or digital silence gives no usable timing signal.
    if (last - first < 2) return null;
    const start = first * step;
    const end = Math.min(duration, (last + 1) * step);
    const pauses = [];
    const prefix = new Float64Array(size + 1);
    for (let i = 0; i < size; i++) prefix[i + 1] = prefix[i] + rms[i];
    const radius = Math.max(3, Math.round(0.75 / step));
    function mean(a, b) {
      return (prefix[b] - prefix[a]) / (b - a);
    }

    for (let i = first + 1; i < last; i++) {
      if (rms[i] <= silent) {
        // Preserve real air between vocal lines instead of stretching a word
        // across a silent break. Only the adjacent ends of the break are sung.
        const a = i;
        while (i < last && rms[i] <= silent) i++;
        if (i - a >= 2) {
          pauses.push({left: a * step, right: i * step, reward: 1.6});
        }
        continue;
      }
      if (rms[i] > rms[i - 1] || rms[i] >= rms[i + 1]) continue;
      const shoulder = Math.min(
        mean(Math.max(first, i - radius), i),
        mean(i + 1, Math.min(last + 1, i + 1 + radius))
      );
      const center = mean(i - 1, i + 2);
      const depth = 1 - center / Math.max(1e-9, shoulder);
      if (depth < 0.22) continue;
      const at = (i + 0.5) * step;
      pauses.push({left: at, right: at, reward: 1.05 * depth});
    }
    return {start, end, pauses};
  }

  function distribute(duration, weights, signal) {
    const start = signal ? signal.start : 0;
    const end = signal ? signal.end : duration;
    const pauses = signal ? signal.pauses : [];
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const span = end - start;
    let cumulative = 0;
    const targets = [start];
    for (const weight of weights) {
      cumulative += weight;
      targets.push(start + span * (cumulative / total));
    }
    targets[weights.length] = end;
    if (!pauses.length || weights.length === 1) {
      return {times: targets.slice(0, -1), ends: targets.slice(1)};
    }

    // Each node describes the previous line's end and the next line's start.
    // Always retain the proportional split so even very short clips have a
    // feasible path. Competing pauses are scored jointly to avoid tiny lines.
    let previous = [{right: start, cost: 0}];
    for (let i = 1; i <= weights.length; i++) {
      const target = targets[i];
      const expected = target - targets[i - 1];
      const nodes = [{left: target, right: target, cost: Infinity, bias: 0}];
      if (i < weights.length) {
        const neighbor = targets[i + 1] - target;
        const radius = Math.min(3, 0.65 * Math.sqrt(expected * neighbor));
        let lo = 0, hi = pauses.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (pauses[mid].right < target - radius) lo = mid + 1;
          else hi = mid;
        }
        for (let p = lo; p < pauses.length && pauses[p].left <= target + radius; p++) {
          const gap = pauses[p];
          const distance = Math.max(0, gap.left - target, target - gap.right);
          const bias = (distance / radius) ** 2 - gap.reward;
          if (bias < 0) nodes.push({...gap, cost: Infinity, bias});
        }
        nodes.sort((a, b) => a.bias - b.bias);
        // Retain the exact split even in recordings with many local minima.
        if (nodes.length > 13) nodes.splice(12, nodes.length - 13);
      }
      for (const node of nodes) {
        for (const prev of previous) {
          const ratio = (node.left - prev.right) / expected;
          if (ratio < 0.12) continue;
          const cost = prev.cost + node.bias + 0.85 * Math.log(ratio) ** 2;
          if (cost < node.cost) {
            node.cost = cost;
            node.prev = prev;
          }
        }
      }
      previous = nodes;
    }
    const times = [], ends = [];
    let boundary = previous[0];
    for (let i = weights.length - 1; i >= 0; i--) {
      ends[i] = boundary.left;
      boundary = boundary.prev;
      times[i] = boundary.right;
    }
    return {times, ends};
  }

  window.alignLyrics = function alignLyrics(duration, weights, audioBufferOrNull) {
    if (!Number.isFinite(duration) || duration <= 0 || !weights?.length) {
      return {times: [], ends: []};
    }
    const safe = Array.from(weights, value => Number.isFinite(value) && value > 0 ? value : 1);
    // Bound pathological weights before taking sums so timestamps never collapse.
    const largest = safe.reduce((max, value) => Math.max(max, value), 0);
    const normalized = safe.map(value => Math.max(1e-6, value / largest));
    return distribute(duration, normalized, findPauses(audioBufferOrNull, duration));
  };
})();
