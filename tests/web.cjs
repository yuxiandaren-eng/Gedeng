// Tests use only synthetic text and built-in modules.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
process.chdir(path.join(__dirname,'..'))
const ui = {window:{}}
for (const file of ['drill','parse','align']) {
  vm.runInNewContext(fs.readFileSync('web/'+file+'.js','utf8'), ui, {filename:file})
}
const {parseLyrics,alignLyrics} = ui.window
const lyrics = parseLyrics('[ti:test]\n[00:01.20]朝だよ | 天亮了\n[00:05.90]こんにちは | 你好')
assert.equal(lyrics.length,2)
assert.equal(lyrics[0].zh,'天亮了')
assert.equal(lyrics[0].t,1.2)
assert.equal(lyrics[0].end,lyrics[1].t)
assert.equal(lyrics[1].jp,'こんにちは')
assert.throws(()=>parseLyrics(''))
const {times,ends} = alignLyrics(12,[1,3,1],null)
assert.equal(times.length,3)
assert.ok(times.every((t,i)=>t>=0 && ends[i]>t && (i===0||t>times[i-1])))
assert.ok(ends[2]<=12)
for(const mode of ['follow','echo']){
  const first=ui.nextPass({mode,second:false,rounds:1,round:1},1,4)
  assert.equal(first.index,1)
  assert.equal(first.second,true)
  const next=ui.nextPass({mode,...first,rounds:1},1,4)
  assert.equal(next.index,2)
  assert.equal(next.second,false)
}
assert.equal(ui.nextPass({mode:'normal',round:2,rounds:0},2,3).index,2)
assert.equal(ui.nextPass({mode:'normal',round:1,rounds:1},2,3),null)
assert.equal(ui.lineStop({jp:"朝だよ",t:1,end:6,autoEnd:false},{t:4},8),4)
console.log('LRC, estimated timing, repeat, follow and echo tests passed')
