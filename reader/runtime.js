const extendedKana = {
  'てぃ':'ti', 'でぃ':'di', 'とぅ':'tu', 'どぅ':'du',
  'ふぁ':'fa', 'ふぃ':'fi', 'ふぇ':'fe', 'ふぉ':'fo',
  'うぃ':'wi', 'うぇ':'we', 'うぉ':'wo', 'しぇ':'she',
  'ちぇ':'che', 'じぇ':'je', 'でゅ':'dyu', 'てゅ':'tyu',
  'つぁ':'tsa', 'つぃ':'tsi', 'つぇ':'tse', 'つぉ':'tso',
  'ゔぁ':'va', 'ゔぃ':'vi', 'ゔぇ':'ve', 'ゔぉ':'vo'
};
const longVowels = { a:'ā', e:'ē', i:'ī', o:'ō', u:'ū' };
const japanesePiece = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々ゝゞヽヾ゛゜\u3099\u309a]+/gu;
const phoneticText = /^[ぁ-ゖァ-ヺー]+$/u;

function romanize(kana) {
  if (!kana || !phoneticText.test(kana)) return '';
  return kana.split('ー').map((piece, i, chunks) => {
    let result = wanakana.toRomaji(piece, {customRomajiMapping: extendedKana});
    if (i + 1 < chunks.length) result = result.replace(/[aeiou]$/, c => longVowels[c]);
    return result;
  }).join('');
}

async function unpack(key, format) {
  const src = atob(packed[key]);
  const bytes = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) bytes[i] = src.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const response = new Response(stream);
  return format ? new format(await response.arrayBuffer()) : response.text();
}

async function loadDictionary() {
  const [lexicon, ids, costs, transitions, charClasses] = await Promise.all([
    unpack('lexicon'), unpack('ids', Int16Array), unpack('costs', Int16Array),
    unpack('transitions', Int16Array), unpack('charClasses', Uint8Array)
  ]);
  // Offsets let us decode just the few matching records for a phrase.
  const starts = new Uint32Array(ids.length + 1);
  const ends = new Uint32Array(ids.length);
  const first = new Uint32Array(65537);
  first.fill(ids.length);
  for (let i = 0; i < ids.length; i++) {
    const offset = starts[i];
    const code = lexicon.charCodeAt(offset);
    if (first[code] === ids.length) first[code] = i;
    ends[i] = lexicon.indexOf('\t', offset);
    starts[i + 1] = lexicon.indexOf('\n', offset) + 1;
  }
  starts[ids.length] = lexicon.length + 1;
  for (let i = 65535; i >= 0; i--) {
    if (first[i] === ids.length) first[i] = first[i + 1];
  }
  const searcher = new ViterbiSearcher({
    get(previous, next) { return transitions[2 + previous * transitions[1] + next]; }
  });

  function appendWords(lattice, text, position) {
    const code = text.charCodeAt(position);
    const lower = first[code];
    const upper = first[code + 1];
    let found = false;
    for (let length = 1; length <= Math.min(text.length - position, packed.maxWordLength); length++) {
      const prefix = text.slice(position, position + length);
      let left = lower;
      let right = upper;
      while (left < right) {
        const mid = (left + right) >>> 1;
        if (lexicon.slice(starts[mid], ends[mid]) < prefix) left = mid + 1;
        else right = mid;
      }
      if (left >= upper || !lexicon.startsWith(prefix, starts[left])) break;
      for (let k = left; k < upper && ends[k] - starts[k] === length && lexicon.startsWith(prefix, starts[k]); k++) {
        lattice.append(new ViterbiNode(k, costs[k], position + 1, length, 'KNOWN', ids[k], ids[k], prefix));
        found = true;
      }
    }
    const category = charClasses[code];
    const rules = packed.classes[category] || packed.classes[0];
    if (found && !rules.always) return;
    let end = position + 1;
    if (rules.group) {
      while (end < text.length && charClasses[text.charCodeAt(end)] === category) end++;
    }
    const word = text.slice(position, end);
    for (const [id, cost] of rules.entries) {
      lattice.append(new ViterbiNode(-1, cost, position + 1, word.length, 'UNKNOWN', id, id, word));
    }
  }

  function describe(node) {
    const text = node.surface_form;
    const pos = packed.tags[node.left_id] || '';
    if (node.name < 0) {
      const normalized = text.normalize('NFKC');
      const reading = phoneticText.test(normalized) ? normalized : '';
      return {text, base:text, pos, reading, sound:reading};
    }
    const i = node.name;
    const [reading, lemma, pronunciation] = lexicon.slice(ends[i]+1, starts[i+1]-1).split('\t');
    // Keep native "ii" and "ei" spellings, but transcribe long ō and ū when
    // the dictionary's pronunciation explicitly calls for a prolonged vowel.
    let sound = pronunciation || reading;
    if (pos === '助詞' && text === 'は') sound = 'ワ';
    if (pos === '助詞' && text === 'へ') sound = 'エ';
    if (text === 'を') sound = 'オ';
    if (sound.includes('ー') && reading.length === sound.length) {
      sound = [...sound].map((c, index) => c === 'ー' && reading[index] === 'イ' ? 'イ' : c).join('');
    }
    return {text, base:lemma || text, pos, reading, sound};
  }

  return (text, detailed=false) => {
    const lattice = new ViterbiLattice();
    for (let i = 0; i < text.length; i++) appendWords(lattice, text, i);
    lattice.appendEos();
    const result = [];
    const path = searcher.search(lattice);
    if(detailed)return path.map(node=>{
      const item=describe(node);
      const [sub='',sub2='',sub3='',type='',form='']=(packed.morph[node.left_id]||'').split('|');
      return {...item,sub,sub2,sub3,type,form,unknown:node.name<0};
    });
    for (let index = 0; index < path.length; index++) {
      const node = path[index];
      const token = describe(node);
      const prev = result[result.length - 1];
      // IPADIC analyses counters as separate morphemes. 一人 and 二人 are
      // pronounced irregularly, except when attached to larger numbers.
      if (/^[一二]$/.test(token.text) && path[index + 1]?.surface_form === '人' &&
          !/[〇零一二三四五六七八九十百千万億兆]$/.test(prev?.text || '')) {
        const sound = token.text === '一' ? 'ヒトリ' : 'フタリ';
        token.text += '人';
        token.base = token.text;
        token.reading = sound;
        token.sound = sound;
        index++;
      }
      // Attach verb endings and sokuon to the next mora, e.g. 待っ + て.
      if (prev && token.reading && prev.reading &&
          (/[ッっ]$/.test(prev.reading) || token.pos === '助動詞' ||
           (token.pos === '助詞' && /^[てで]$/.test(token.text) && prev.pos === '動詞'))) {
        prev.text += token.text;
        prev.reading += token.reading;
        // The volitional ending -う lengthens the preceding o sound.
        prev.sound += token.text === 'う' && prev.pos === '動詞' ? 'ー' : token.sound;
      } else result.push(token);
    }
    return result.map(({text, base, pos, reading, sound}) => ({
      text, base, pos,
      kana: reading ? wanakana.toHiragana(reading) : '',
      romaji: romanize(sound)
    }));
  };
}

let loading;
async function analyze(input,detailed=false) {
  const text = String(input ?? '');
  const result = [];
  function appendForeign(part) {
    for (const chunk of part.match(/\s+|[\p{Letter}\p{Number}]+(?:['’\-][\p{Letter}\p{Number}]+)*|[^\s\p{Letter}\p{Number}]+/gu) || []) {
      result.push({text:chunk, base:chunk, pos:'', kana:'', romaji:''});
    }
  }
  let cursor = 0;
  for (const match of text.matchAll(japanesePiece)) {
    appendForeign(text.slice(cursor, match.index));
    if (!loading) {
      loading = loadDictionary().catch(error => {
        loading = null;
        throw error;
      });
    }
    const parse = await loading;
    const piece = match[0];
    // Most inputs are single lyric lines. Bound the lattice for pasted prose.
    for (let p = 0; p < piece.length; p += 256) {
      const chunk = piece.slice(p, p + 256);
      const modern={殘:'残',戀:'恋',觸:'触',顏:'顔',聲:'声',體:'体',氣:'気',樂:'楽',淚:'涙',來:'来',變:'変',夢:'夢',歸:'帰',會:'会',圖:'図',學:'学',眞:'真',獨:'独',驛:'駅',澤:'沢',櫻:'桜'};
      const key=detailed?chunk.replace(/[殘戀觸顏聲體氣樂淚來變歸會圖學眞獨驛澤櫻]/g,c=>modern[c]):chunk;
      const parsed = parse(key,detailed);
      if(key!==chunk){
        let offset=0;
        for(const t of parsed){
          const count=t.text.length;
          t.text=chunk.slice(offset,offset+count);offset+=count;
        }
      }
      if (parsed.map(token => token.text).join('') === chunk) result.push(...parsed);
      else appendForeign(chunk);
    }
    cursor = match.index + piece.length;
  }
  appendForeign(text.slice(cursor));
  return result;
}

async function kanaEngine(text) {
  const tokens = await analyze(text);
  return tokens.map(token => [token.text, token.romaji]);
}
kanaEngine.analyze = input=>analyze(input);
kanaEngine.morphemes = input=>analyze(input,true);
kanaEngine.hiragana = value=>wanakana.toHiragana(value);
kanaEngine.romanize = romanize;
window.kanaEngine = kanaEngine;
