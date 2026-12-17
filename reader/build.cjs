const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
// Optional build from unmodified npm archives. See README.md for licensing.
const output = path.resolve(process.argv[2] || 'build');
fs.mkdirSync(output, {recursive:true});
const modules = path.join(__dirname,'node_modules');
const read = name => fs.readFileSync(path.join(modules, name), 'utf8');
const raw = name => zlib.gunzipSync(fs.readFileSync(path.join(modules, 'kuromoji/dict/' + name + '.dat.gz')));
const encode = bytes => zlib.gzipSync(bytes, {level:9}).toString('base64');

// Decode kuromoji's IPADIC records. The compact dictionary uses binary search
// over sorted terms instead of storing a large double-array trie and id map.
const tags = [], morph = [];
function records(prefix) {
  const ids = raw(prefix);
  const features = raw(prefix + '_pos');
  const rows = [];
  for (let start = 0; start + 10 <= ids.length; start += 10) {
    const featureStart = ids.readUInt32LE(start + 6);
    if (start && !featureStart) break;
    const [word, tag, sub, sub2, sub3, kind, form, lemma, kana, pronunciation] =
      features.toString('utf8', featureStart, features.indexOf(0, featureStart)).split(',');
    const id = ids.readInt16LE(start);
    if (id !== ids.readInt16LE(start + 2)) throw new Error('Asymmetric context ids');
    if (tags[id] && tags[id] !== tag) throw new Error('Unexpected POS context');
    tags[id] = tag;
    const featuresForId = [sub,sub2,sub3,kind,form].map(v=>!v||v==='*'?'':v).join('|').replace(/\|+$/,'');
    if(morph[id]!=null && morph[id]!==featuresForId)throw Error('Different inflection for context '+id+' '+morph[id]+' '+featuresForId);
    morph[id]=featuresForId;
    const cost = ids.readInt16LE(start + 4);
    rows.push({word, id, cost, lemma, kana, pronunciation});
  }
  return rows;
}
const words = records('tid');
// Missing all-kana spellings can otherwise swallow the next predicate.
for(const [word,spelling,reading] of [
  ['どしゃぶり','土砂降り','ドシャブリ'],['ずぶぬれ','ずぶ濡れ','ズブヌレ'],
  ['ひととき','一時','ヒトトキ']
]){
  if(words.some(x=>x.word===word))continue;
  const noun=words.find(x=>x.word===spelling&&x.kana===reading&&tags[x.id]==='名詞')||
    words.find(x=>x.word==='土砂降り'&&tags[x.id]==='名詞');
  if(!noun)throw Error('No noun context');
  words.push({...noun,word,lemma:spelling,kana:reading,pronunciation:reading,cost:3100});
}
words.sort((a, b) => a.word < b.word ? -1 : a.word > b.word ? 1 : 0);
const ids = Buffer.alloc(2 * words.length);
const costs = Buffer.alloc(2 * words.length);
const lines = words.map(({word, id, cost, lemma, kana, pronunciation}, index) => {
  ids.writeInt16LE(id, index * 2);
  costs.writeInt16LE(cost, index * 2);
  const row = [word, kana, lemma === word ? '' : lemma, pronunciation === kana ? '' : pronunciation];
  if (row.some(field => /[\t\n]/.test(field))) throw new Error('Unexpected field delimiter');
  return row.join('\t').replace(/\t+$/, '');
});
const unknown = records('unk');
const classes = [];
const defs = raw('unk_invoke');
for (let cursor = 0; cursor + 6 < defs.length;) {
  const end = defs.indexOf(0, cursor + 6);
  const name = defs.toString('utf8', cursor + 6, end);
  if (!name) break;
  const entries = unknown.filter(x => x.word === name).map(x => [x.id, x.cost]);
  if (!entries.length) throw new Error('Missing class ' + name);
  classes.push({always: defs[cursor], group: defs[cursor + 1], entries});
  cursor = end + 1;
}
const packed = {
  lexicon: encode(lines.join('\n')),
  ids: encode(ids),
  costs: encode(costs),
  transitions: encode(raw('cc')),
  charClasses: encode(raw('unk_char')),
  maxWordLength: words.reduce((n, row) => Math.max(n, row.word.length), 0),
  tags, classes, morph
};
const credits = [
  'Japanese tokenizer and pronunciation data',
  'kuromoji.js 0.1.2  https://github.com/takuyaa/kuromoji.js',
  'Copyright 2014 Takuya Asano',
  'Copyright 2010-2014 Atilika Inc. and contributors',
  'The Viterbi lattice, node, and search classes were repackaged for inline use.',
  'The bundled MeCab-IPADIC lexicon was reindexed and compressed for offline lookup.',
  'GeDeng AI additionally retains IPADIC part-of-speech details and inflection tags for offline study.',
  read('kuromoji/LICENSE-2.0.txt'), read('kuromoji/NOTICE.md'),
  'WanaKana 5.3.1  https://github.com/WaniKani/WanaKana', read('wanakana/LICENSE')
].join('\n\n');
const viterbi = ['ViterbiNode','ViterbiLattice','ViterbiSearcher'].map(name =>
  read('kuromoji/src/viterbi/' + name + '.js')
    .replace(/^var ViterbiNode = require\(.+$/m, '')
    .replace(/^module\.exports = .+$/m, '')
).join('\n');
const kana = read('wanakana/wanakana.min.js').split('//# sourceMappingURL=')[0];
const runtime = fs.readFileSync(path.join(__dirname,'runtime.js'),'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const bundle = [
  '/*\n' + credits.replaceAll('*/', '* /') + '\n*/',
  '(() => {',
  'const wanakana = (() => { const exports = {}, module = {exports};',
  kana,
  'return exports; })();',
  '// Adapted from kuromoji.js: inline the three Viterbi modules and remove CommonJS imports and exports.',
  viterbi,
  'const packed = ' + JSON.stringify(packed) + ';',
  runtime,
  '})();'
].join('\n');
if (/<\/script/i.test(bundle)) throw new Error('HTML script closing tag in inline data');
fs.writeFileSync(path.join(output, 'credits.txt'), credits);
fs.writeFileSync(path.join(output, 'reader.js'), bundle);
console.log(words.length, 'lexicon entries;', Buffer.byteLength(bundle), 'bytes');
