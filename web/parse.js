(() => {
  'use strict';

  const kana = /[ぁ-ゖァ-ヺｦ-ﾟ]/u;
  const han = /\p{Script=Han}/u;
  const simplified = /[们这还说吗么让给为对见过经开时变离听样边爱总风发亲颜话记间远语愿怀请别终续场译转墙吧呢呀哦啦哟谢欢谁]/u;
  const chinese = /你|我|她|它|拥有|什么|怎么|正在|已经|如果|好像|即使|可是|因为|所以|还是|不想|不要|只能|我们|的[人事]|[了的]$/u;
  const metadata = /^\[(?:ar|al|ti|au|by|re|ve|length|language|lang|offset|id|tool|artist|title|album|author|creator|composer|lyricist|kana|encoding|total|version|hash|source|sign|qq|krc|歌手|专辑|歌曲|作词|作曲|作詞|作曲)\s*[:：][^\]]*\]$/i;
  const timePattern = /^(?:(\d{1,3}):)?(\d{1,4}):(\d{1,2})(?:[.,:](\d{1,3}))?$/;
  const tagPattern = /^\[\s*(\d[\d.,:]+)\s*\]\s*/;
  const cuePattern = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)(?:\s+.*)?$/;
  // A singer credit in a plain text duet is not an extra sung line.
  const speaker = /^(?:boy|girl|male|female|男声?|女声?|合唱?|男生|女生)\s*(?:[（(][^()（）]{1,50}[）)]\s*[:：]?|[:：])$/i;
  const inlineSinger = /^[（(]?\s*(?:boy|girl|male|female|男声?|女声?|合唱?|男生|女生)\s*[:：]\s*(?=.+)/i;
  const invalid = (number, explanation) => new Error('第 ' + number + ' 行' + explanation);

  function seconds(tag, number) {
    const value = timePattern.exec(tag);
    if (!value || Number(value[3]) >= 60 || (value[1] && Number(value[2]) >= 60)) {
      throw invalid(number, '的时间格式有误，请检查分、秒和小数位。');
    }
    const [, hours, minutes, secs, fraction] = value;
    const wholeSeconds = (Number(hours || 0) * 60 + Number(minutes)) * 60 + Number(secs);
    return (wholeSeconds * 1000 + Number((fraction || '').padEnd(3, '0'))) / 1000;
  }

  function stripStyles(line) {
    return line.replace(/<\/?(?:b|i|u|font|c|v|ruby|rt|lang)(?:[ .][^<>]*)?>/gi, '')
      .replace(/\{\\[^{}]*\}/g, '').replace(/\\[Nn]/g, '\n').trim();
  }

  // Use UTF-16 indices into the exact, trimmed line that the player receives.
  function readWords(raw, number) {
    const marks = [];
    const plain = raw.replace(/<\s*(\d[\d.,:]+)\s*>/g, (whole, clock, index) => {
      const at = seconds(clock, number);
      if (marks.length && at < marks[marks.length - 1].at) {
        throw invalid(number, '的逐词时间不是按先后排列的。');
      }
      const last = marks[marks.length - 1];
      const removed = last ? last.removed : 0;
      marks.push({offset:index - removed, at, removed:removed + whole.length});
      return '';
    });
    if (/<\s*\d+[:.,]/.test(plain)) throw invalid(number, '的逐词时间标签不完整，请检查尖括号。');
    const jp = plain.trim();
    const words = [];
    let end = null;
    const leading = plain.length - plain.trimStart().length;
    for (const mark of marks) {
      let offset = Math.max(mark.offset - leading, 0);
      while (offset < jp.length && /\s/.test(jp[offset])) offset++;
      if (offset >= jp.length) {
        end = mark.at;
        continue;
      }
      if (words.length && words[words.length - 1].offset === offset) words.pop();
      words.push({at:mark.at, offset});
    }
    return {jp, end, words};
  }

  function splitLine(line, number) {
    const delimiter = /\t+|(?<!:)\/\/|[|｜]|\n/.exec(line);
    const lhs = delimiter ? line.slice(0, delimiter.index) : line;
    const rhs = delimiter ? line.slice(delimiter.index + delimiter[0].length) : '';
    const {jp, end, words} = readWords(lhs, number);
    const zh = rhs.replace(/<\s*[\d:.,]+\s*>/g, '').trim();
    if (!jp && zh) throw invalid(number, '缺少日文歌词，请把日文放在分隔符左边。');
    const row = {jp, zh, t:null, end};
    if (words.length) {
      row.words = words;
      row.t = words[0].at;
    }
    return row;
  }

  function translationScore(text) {
    if (!han.test(text) || kana.test(text)) return 0;
    // Avoid treating kanji-only titles and short Japanese refrains as Chinese.
    if (simplified.test(text) || text.includes('你')) return 3;
    if (chinese.test(text) && text.length > 2) return 2;
    return text.length >= 5 ? 1 : 0;
  }

  function classify(rows, format) {
    if (format === 'single') return rows;
    const merged = [];
    // A consistent bilingual layout provides evidence for lines which, on
    // their own, could be either a Japanese noun or a Chinese translation.
    const candidates = rows.filter(row => !row.zh);
    let alternating = candidates.length >= 4 && candidates.length % 2 === 0;
    let confident = 0;
    for (let i = 0; i + 1 < candidates.length; i += 2) {
      const a = candidates[i], b = candidates[i + 1];
      if (kana.test(b.jp) || !han.test(b.jp) || (a.t != null && b.t != null && a.t !== b.t)) alternating = false;
      if (translationScore(b.jp) >= 2 && kana.test(a.jp)) confident++;
    }
    alternating = alternating && confident >= Math.min(2, Math.ceil(candidates.length / 4));
    for (let i = 0; i < rows.length; i++) {
      const current = rows[i], next = rows[i + 1];
      merged.push(current);
      if (current.zh) continue;
      if (!next || next.zh) {
        if (format === 'pairs') throw new Error('日中交替模式下，请在每句日文后另起一行写中文。也可以改选单语模式。');
        continue;
      }
      const sameTime = current.t != null && current.t === next.t;
      const continuation = next.t == null || sameTime;
      const canPair = continuation && !next.words &&
        (alternating || (/^『.+』[）)]?$/.test(next.jp) && !kana.test(next.jp) && han.test(next.jp)) ||
         (sameTime && !kana.test(next.jp) && han.test(next.jp)) ||
         (translationScore(next.jp) >= 2 && (kana.test(current.jp) || !han.test(current.jp))));
      if (format === 'pairs' || canPair) {
        current.zh = next.jp.replace(/^『(.*)』[）)]?$/, '$1');
        i++;
      }
    }
    return merged;
  }

  function readSubtitles(lines, format) {
    const rows = [];
    let current = null;
    function finishCue() {
      if (!current || !current.text.length) return;
      const lines = current.text.map(line => splitLine(line, current.number)).filter(row => row.jp);
      if (!lines.length) return;
      let cue;
      if (lines.length === 2 && !lines[0].zh && format !== 'single' &&
          (format === 'pairs' || (!kana.test(lines[1].jp) && han.test(lines[1].jp) &&
          (kana.test(lines[0].jp) || translationScore(lines[1].jp) >= 2)))) {
        cue = lines[0];
        cue.zh = lines[1].jp;
      } else {
        cue = lines[0];
        for (const extra of lines.slice(1)) {
          if (extra.words) {
            const start = cue.jp.length + 1;
            cue.words = (cue.words || []).concat(extra.words.map(mark => ({...mark, offset:mark.offset + start})));
          }
          cue.jp += ' ' + extra.jp;
          if (extra.zh) cue.zh = [cue.zh, extra.zh].filter(Boolean).join(' ');
        }
      }
      cue.t = current.t;
      cue.end = current.end;
      rows.push(cue);
    }
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line || (i === 0 && /^WEBVTT\b/.test(line))) continue;
      if (/^\d+$/.test(line) && cuePattern.test(lines[i+1] || '')) continue;
      if (line.includes('-->')) {
        finishCue();
        const match = cuePattern.exec(line);
        if (!match) throw invalid(i + 1, '的字幕时间格式有误。');
        const t = seconds(match[1], i + 1), end = seconds(match[2], i + 1);
        if (end <= t) throw invalid(i + 1, '的结束时间必须晚于开始时间。');
        current = {t, end, text:[], number:i+1};
      } else if (current) {
        current.text.push(...stripStyles(line).split('\n').filter(Boolean));
      }
    }
    finishCue();
    rows.sort((a,b) => a.t - b.t);
    return format === 'auto' ? classify(rows, format) : rows;
  }

  function readLines(lines, format) {
    const rows = [];
    const blankStarts = [];
    let adjustment = 0;
    for (let index = 0; index < lines.length; index++) {
      let line = lines[index];
      const number = index + 1;
      if (!line) continue;
      const offset = /^\[offset\s*[:：]\s*([+-]?\d+)\s*\]$/i.exec(line);
      if (offset) {
        // Positive LRC offset means that the lyric appears earlier.
        adjustment = -Number(offset[1]) / 1000;
        continue;
      }
      if (metadata.test(line) || /^\[(?:intro|outro|pre[- ]?chorus|chorus|bridge|verse|solo|interlude|间奏|主歌|副歌)(?:\s*\d*)?\]$/i.test(line)) continue;
      const stamps = [];
      let tag;
      while ((tag = tagPattern.exec(line))) {
        stamps.push(seconds(tag[1], number));
        line = line.slice(tag[0].length);
      }
      if (/^\[\d+[:.,]/.test(line)) throw invalid(number, '的时间标签有误，请使用 [分:秒.百分秒]。');
      if (!line || metadata.test(line) || speaker.test(line) || /^[:：]$/.test(line)) {
        blankStarts.push(...stamps);
        continue;
      }
      if (inlineSinger.test(line)) {
        const outer = /^[（(]/.test(line);
        line = line.replace(inlineSinger, '');
        if (outer) line = line.replace(/[）)]$/, '');
      }
      const row = splitLine(stripStyles(line), number);
      if (!row.jp) continue;
      if (!stamps.length) {
        rows.push(row);
        continue;
      }
      if (stamps.length > 1 && !row.zh && format !== 'single' && lines[index + 1] && !tagPattern.test(lines[index + 1]) &&
          (format === 'pairs' || translationScore(lines[index + 1]) >= 2)) {
        row.zh = stripStyles(lines[++index]);
      }
      for (const t of stamps) {
        const repeat = t - stamps[0];
        const copy = {...row, t};
        if (row.words) copy.words = row.words.map(mark => ({...mark, at:mark.at + repeat}));
        if (row.end != null) copy.end = row.end + repeat;
        rows.push(copy);
      }
    }
    if (rows.every(row => row.t !== null)) rows.sort((a,b) => a.t - b.t);
    const paired = classify(rows, format);
    if (paired.every(row => row.t !== null)) {
      paired.sort((a,b) => a.t - b.t);
      blankStarts.sort((a,b) => a-b);
      let blankIndex = 0;
      for (const row of paired) {
        while (blankStarts[blankIndex] <= row.t) blankIndex++;
        if (row.end == null && blankIndex < blankStarts.length) row.end = blankStarts[blankIndex];
      }
    }
    const shifted = time => Math.max(0, Math.round((time + adjustment) * 1000) / 1000);
    for (let i = 0; i < paired.length; i++) {
      const row = paired[i];
      if (row.t == null) continue;
      const next = paired[i + 1];
      if (next && next.t != null && next.t > row.t && (row.end == null || row.end > next.t)) row.end = next.t;
      if (row.end != null && row.end <= row.t) throw new Error('请检查逐词标签，结束时间应晚于本句开头。');
      row.t = shifted(row.t);
      if (row.end != null) row.end = shifted(row.end);
      if (row.words) for (const mark of row.words) mark.at = shifted(mark.at);
    }
    return paired;
  }

  window.parseLyrics = (text, format = 'auto') => {
    if (typeof text !== 'string' || !text.trim()) throw new Error('请粘贴歌词，或选择包含歌词的 LRC、SRT、TXT 文件。');
    if (text.includes('\u0000')) throw new Error('文件不是可读的歌词文本，请另存为 UTF-8 编码后重试。');
    const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).map(line => line.trim().replace(/\\$/, '').trimEnd());
    const rows = lines.some(line => line.includes('-->')) ? readSubtitles(lines, format) : readLines(lines, format);
    if (!rows.length) throw new Error('没有找到歌词正文。请检查文件内容和时间标签。');
    return rows;
  };
})();
