// Web assets only. No npm installation, browser login, or model download needed.
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
process.chdir(path.resolve(__dirname, '..'))
const read = p => fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')
const json = p => JSON.parse(read(p))
const image = p => fs.readFileSync(p).toString('base64')
const timing = json('assets/timing.json')
const lines = require('../web/original.js')
for (const [i, line] of lines.entries()) {
  line.t = timing.times[i]
  line.end = timing.ends[i]
  if (line.tokens.map(t => t.s).join('') !== line.jp ||
      timing.words[i].length !== line.tokens.length) throw Error('Check demo line ' + i)
  let offset = 0
  line.words = timing.words[i].map((at, j) => {
    const pos = {at, offset}
    offset += line.tokens[j].s.length
    return pos
  })
}
const pack = {
  demo: true, revision:'community-1.0-20261217',
  terms: read('LICENSE.md'), privacy: read('docs/DATA.md'),
  icons: json('web/icons.json'),
  songs: [{id:'original',title:'数灯',artist:'歌灯原创曲  ·  灯りを数えよう',
    lines, duration:timing.duration, kind:'music'}],
  studySample: read('assets/phrases.txt').trim(),
  audio: json('build/demo.json'), spoken:{original:json('assets/spoken.json')},
  credits: ['assets/NOTICES.txt','assets/voice-credits.txt','THIRD-PARTY.txt',
    'build/sdk/LICENSE.txt','build/sdk/NOTICE.txt'].map(read).join('\n\n'),
  lex: image('build/reader/study-lexicon.json.gz')
}
const modules = ['align','grammar','parse','inflection','usage','context','contrast']
const app = ['core','drill','player','files','engine','study','study-ui','generate',
  'menus','ai','public-tools','permission','packs','review','start']
const code = files => files.map(n => read('web/' + n + '.js')).join('\n;\n')
const parts = {
  STYLE: ['style','ai','study','personal'].map(n => read('web/' + n + '.css')).join('\n')
    .replace('var(--scene)', 'url(data:image/png;base64,' + image('build/scene.png') + ')'),
  PACK: 'const PACK=' + JSON.stringify(pack).replace(/</g,'\\u003c') + ';',
  READER: read('build/reader/reader.js'),
  MODULES: code(modules),
  APP: '(()=>{"use strict";\n'+ code(app) + '\n})();'
}
for (const k of ['PACK','READER','MODULES','APP']) {
  if (/<\/script/i.test(parts[k])) throw Error('Unexpected closing tag in '+ k)
  new vm.Script(parts[k], {filename:k})
}
let html = read('web/index.html')
for (const [k, value] of Object.entries(parts)) {
  const marker = '/*' + k + '*/'
  if (html.split(marker).length !== 2) throw Error('Missing/duplicate marker: ' + marker)
  html = html.replace(marker, () => value)
}
fs.writeFileSync('build/application.html',html)
console.log('UI bytes',Buffer.byteLength(html))
