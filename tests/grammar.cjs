// Shared classroom examples only. No access to the Windows user's library.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const zlib = require('node:zlib')
process.chdir(path.join(__dirname, '..'))
global.window=global
require('../build/reader/reader.js')
for (const name of ['grammar','inflection','usage','context','contrast']) require('../web/'+name+'.js')
const dictionary = JSON.parse(zlib.gunzipSync(fs.readFileSync('build/reader/study-lexicon.json.gz')))
const defaultGrammar = new Function(fs.readFileSync('web/study.js','utf8')+'\nreturn defaultGrammar')()
async function test() {
  const examples=fs.readFileSync('assets/phrases.txt','utf8').trim().split(/\r?\n/)
  assert.ok(examples.length>=20)
  for(const example of examples) {
    const [jp,zh]=example.split('|').map(s=>s.trim())
    assert.ok(jp && zh)
    const lesson=jpStudy.analyze(jp,await kanaEngine.morphemes(jp),dictionary)
    assert.equal(lesson.tokens.map(t=>t.s).join(''),jp)
    for(const t of lesson.tokens.filter(t=>t.m)) {
      assert.ok(t.k && t.r && t.g, 'Missing reading or gloss for '+t.s)
      if(t.m.parts)assert.equal(t.m.parts.map(part=>part[0]).join(''),t.s)
      if(t.m.conj)assert.equal(jpStudy.paradigm(t).length,8)
    }
    const explanation = defaultGrammar(jp,lesson)
    assert.ok(explanation[0] && explanation[1])
    assert.doesNotMatch(explanation[0],/分词练习/)
    if(jp==='一緒に食べませんか')assert.match(explanation.join(' '), /邀请/)
  }
  console.log('Offline grammar and inflection checks passed:',examples.length)
}
test().catch(e=>{console.error(e);process.exitCode=1})
