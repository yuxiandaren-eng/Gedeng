let lexReady,upload=null
async function lexicon(){
 if(!lexReady){
   if(!window.DecompressionStream)throw new Error('请更新 Microsoft Edge WebView2，以便使用离线词库。')
   const stream=new Blob([bytes(PACK.lex)]).stream().pipeThrough(new DecompressionStream('gzip'))
   lexReady=new Response(stream).json()
 }
 return lexReady
}
const known=new Map(PACK.songs.flatMap(s=>s.lines.map(l=>[l.jp,l])))
async function lesson(line){
 const from=known.get(line.jp)
 const auto=await analyzeLesson(line.jp)
 if(!from)return {...line,...auto}
 const copy={...line,zh:line.zh||from.zh,tokens:structuredClone(from.tokens),grammar:[...from.grammar]}
 keepExisting(copy,auto)
 return copy
}
async function decode(file){
 if(file.size>180*1024*1024)return null
 const decoder=new OfflineAudioContext(1,1,16000)
 return decoder.decodeAudioData(await file.arrayBuffer())
}
function metadata(file){
 return new Promise((resolve,reject)=>{
  const a=new Audio(),url=URL.createObjectURL(file)
  const finish=value=>{clearTimeout(timeout);a.onerror=a.onloadedmetadata=null;URL.revokeObjectURL(url);a.removeAttribute('src');a.load()
   if(value>0&&Number.isFinite(value))resolve(value)
   else reject(new Error('无法读取音频时长。请尝试常见的 MP3、M4A 或 WAV 文件。'))
  }
  const timeout=setTimeout(()=>finish(0),18000)
  a.onloadedmetadata=()=>finish(a.duration);a.onerror=()=>finish(0);a.preload='metadata';a.src=url
 })
}
async function scanAudio(file){
 if(!file)return {}
 let duration=await metadata(file)
 const buffer=duration<=900?await decode(file).catch(()=>null):null
 return {duration,buffer}
}
function distribute(lines,duration,buffer){
 const weights=lines.map(l=>Math.max(3,l.tokens.reduce((v,t)=>v+weight(t),0)))
 const timeline=window.alignLyrics(duration,weights,buffer)
 return lines.map((l,i)=>({...l,t:timeline.times[i],end:timeline.ends[i],words:undefined}))
}
function markTiming(lines,length,buffer){
 const timed=lines.filter(l=>l.t!=null).length
 if(timed&&timed!==lines.length)throw Error('有些句子缺少时间标签。请补齐，或者勾选「忽略时间标签」。')
 if(!timed){
  const duration=length||lines.reduce((v,l)=>v+Math.max(2.3,l.jp.length*.29),0)
  return {lines:distribute(lines,duration,buffer),kind:length?'estimated':'silent',duration}
 }
 const last=lines.at(-1),duration=length||(last.end||Math.max(last.t+4,(last.words?.at(-1)?.at||0)+.6))
 if(last.t>=duration)throw Error('最后一句超过音频时长。请检查音频版本，或勾选「忽略时间标签」重新估算。')
 lines.forEach((l,i)=>{
  if(i&&l.t<=lines[i-1].t)throw Error(`第 ${i+1} 句与上一句时间重叠，请检查原文或双语格式。`)
  const end=lines[i+1]?.t??duration
  l.autoEnd=l.end==null
  l.end=Math.min(l.end??Math.max(l.t+bound(l.jp.length*.39,2.2,7.5),(l.words?.at(-1)?.at||0)+.4),end)
  if(l.end<=l.t)l.end=end
 })
 return {lines,kind:length?'timed':'silent',duration,stamped:true}
}
function readLyrics(){
 const text=$('#inputText').value
 return text.trim()?window.parseLyrics(text,$('#format').value):[]
}
function preview(){
 const out=$('#preview')
 if(!out)return
 $('.error').textContent=''
 if($('#agree'))$('#agree').checked=false
 try{
  const arr=readLyrics(),translated=arr.filter(l=>l.zh).length
  const tagged=$('#ignore').checked?0:arr.filter(l=>l.t!=null).length
  const speech=$('#speechProvider').value,text=$('#textProvider').value
  const timing=upload&&(!arr.length||tagged!==arr.length)
  const method=(!arr.length&&!upload?'':!upload?'无声预览':!timing?'保留原有时间':speech==='quick'?'快速估时':('本机 AI')+(arr.length?' 对时':' 听写'))
  const fills=isTutor(text)||(text!=='off'&&(!arr.length||translated<arr.length))
  const remote=fills&&isRemote(text)
  const mode=fills?(isTutor(text)?providerName(text)+' 直译与讲解':text==='qwen'?'千问补译':'本机补译'):'保留原文'
  $('#summaryText').textContent=[method||(speech==='quick'?'快速估时':'本机 AI'),mode].join('  ·  ')
  $('#privacy').innerHTML=ic(remote?'Info':'HardDrive')+(remote?'本次含联网服务':isLoopback(text)&&fills?'本机处理 · 连接本地模型':'仅在本机处理')
  $('#speechProvider').closest('label').hidden=!timing&&!!(upload||arr.length)
  $('#voiceRow').hidden=!timing||speech!=='local'
  disclosure(!!timing,!!fills,arr)
  setupHints(!!timing,!!(upload||arr.length)&&(!arr.length||translated<arr.length||isTutor(text)))
  $('#trySample').hidden=!!upload||!!arr.length
  $('#clearText').hidden=!arr.length&&!$('#inputText').value
  const tip=arr.length?`${arr.length} 句原文　·　${translated} 句译文　·　${tagged===arr.length?'沿用时间标签':tagged?`保留 ${tagged} 个已有起点`:upload?'自动定位，无需逐句打点':'可先学歌词，稍后配音频'}`:
   upload?((!available('voice')&&speech==='quick')?'已选音频。请再添加词本，或选择听写服务。':'已选音频。留空词本可自动听写日语，添加原词能提高准确度。'):'添加歌曲和词本即可练习。有时间标签会自动沿用。'
  out.textContent=(!arr.length&&$('#inputText').dataset.needsBook)?'已带入本课音频。选择或粘贴新的词本，自动生成一份独立练习。':tip
  out.classList.toggle('ok',!!upload||!!arr.length)
 }catch(e){
  out.classList.remove('ok')
  $('#clearText').hidden=false
  out.textContent=e.message
 }
}
function clearText(){
 pendingBook++;sourceText=null;wordHints=new Map()
 $('#inputText').value='';$('#textIn').value='';$('#format').value='auto'
 $('#ignore').checked=false;$('#encodingRow').hidden=true
 $('#pickedText').textContent='LRC、TXT、SRT、VTT、DOCX'
 $('label[for=textIn]').classList.remove('chosen')
 $('#generate').disabled=false;preview()
}
function trySample(){
 if(upload||$('#inputText').value.trim())return
 loadAudio(new File([bytes(PACK.audio.trial)],'海边散步.wav',{type:'audio/wav'}))
 if(!available('voice')){
  $('#inputText').value='[00:00.37]今日はいい天気ですね。 | 今天天气真好啊。\n[00:02.63]一緒に海へ行きましょう。 | 我们一起去海边吧。\n[00:05.10]青い空がきれいです。 | 蓝天真美。\n[00:07.37]風がとても気持ちいいですね。 | 风吹着真舒服啊。\n[00:10.22]明日もここで会いましょう。 | 明天也在这儿见吧。'
  $('#pickedText').textContent='示例双语词本 · 已带时间'
  $('label[for=textIn]').classList.add('chosen')
  preview()
 }
}
function refreshEncoding(){
 if(!sourceText)return
 const {text,encoding}=decodeText(sourceText,$('#encoding').value)
 $('#inputText').value=text
 $('#encNote').textContent='当前按 '+encoding.toUpperCase()+' 读取'
 preview()
}
async function loadText(file){
 const input=$('#inputText')
 if(!input||!file)return
 const isWord=/\.docx$/i.test(file.name)
 if(!isWord&&file.size>1500000)throw Error('词本太大，请选择 1.5 MB 以内的文本。')
 const token=++pendingBook
 $('#generate').disabled=true;$('.error').textContent=''
 try{
  const doc=isWord?parseWordBook(await readDocumentXML(file)):null
  const raw=isWord?null:new Uint8Array(await file.arrayBuffer())
  if(input!==$('#inputText')||token!==pendingBook)return
  const loaded=doc||decodeText(raw)
  if(!loaded.text.trim())throw Error('这份词本里没有可用歌词。')
  if(loaded.text.length>120000)throw Error('内容太长，请只保留歌词或分成多份导入。')
  sourceText=raw;wordHints=doc?.hints||new Map()
  input.value=loaded.text;input.scrollTop=0
  $('#encoding').value='auto';$('#encodingRow').hidden=isWord
  $('#encNote').textContent=isWord?'':'当前按 '+loaded.encoding.toUpperCase()+' 读取'
  $('#pickedText').textContent=file.name
  $('label[for=textIn]').classList.add('chosen')
  titleFrom(doc?.title||loaded.text.match(/^\[ti:(.*?)\]/mi)?.[1]||file.name,!!doc?.title)
  preview()
 }finally{if(input===$('#inputText')&&token===pendingBook)$('#generate').disabled=false}
}
function titleFrom(s,overwrite=false){
 const box=$('#inputTitle')
 if(!box.value||overwrite&&box.value===importTrackName){
  importTrackName=s.replace(/\.(lrc|txt|srt|vtt|docx|mp3|m4a|flac|aac|wav|mp4|oga|ogg|opus|webm|weba)$/i,'').slice(0,100)
  box.value=importTrackName
 }
}
function loadAudio(file){
 if(!file)return
 upload=file
 $('#picked').textContent=file.name
 $('label[for=audioIn]').classList.add('chosen')
 $('#clearAudio').hidden=false
 titleFrom(file.name,true);preview()
}
function importer(){
 upload=null;sourceText=null;wordHints=new Map();pendingBook++;importTrackName=''
 show('导入歌曲',`<div class="inputGrid">
 <label class="drop" for="audioIn" tabindex="0" role="button">${ic('FileAudio2')}<span><b>选择歌曲音频</b><small id="picked">MP3、WAV、M4A、FLAC 等</small></span></label>
 <label class="drop" for="textIn" tabindex="0" role="button">${ic('BookOpen')}<span><b>添加词本 <em>可选</em></b><small id="pickedText">LRC、TXT、SRT、VTT、DOCX</small></span></label>
 </div>
 <input type="file" id="audioIn" accept="audio/*,.m4a,.mp4,.wav,.mp3,.flac,.ogg,.aac,.opus,.webm" hidden>
 <input type="file" id="textIn" accept=".lrc,.txt,.srt,.vtt,.docx,text/plain" hidden>
 <div class="fileTip"><span>可以把音频和词本一起拖进来</span><div>${btn('trySample',ic('Play')+'试用示例音频','small','id="trySample"')}${btn('clearText','移除词本','small','id="clearText" hidden')}${btn('clearAudio','移除音频','small','id="clearAudio" hidden')}</div></div>
 <label for="inputTitle">歌曲名</label>
 <input id="inputTitle" maxlength="100" placeholder="默认使用文件名">
 <div class="split"><label for="inputText">歌词与译文</label><div id="encodingRow" hidden><span id="encNote" class="muted"></span><select aria-label="词本编码" id="encoding"><option value="auto">自动编码</option><option value="utf-8">UTF-8</option><option value="gb18030">GBK</option><option value="shift_jis">Shift-JIS</option><option value="big5">Big5</option><option value="utf-16le">UTF-16</option></select></div></div>
 <textarea id="inputText" rows="4" maxlength="120000" spellcheck="false" placeholder="可留空自动听写，或粘贴每行一句的日文、中日交替文本。&#10;海まで歩こう&#10;一起走到海边吧"></textarea>
 <div class="split formatrow"><select id="format" aria-label="歌词排列方式"><option value="auto">自动识别中日对照</option><option value="single">每行一句日文</option><option value="pairs">日文和中文交替</option></select><label class="tick"><input type="checkbox" id="ignore">忽略时间标签</label></div>
 <div class="hint" id="preview"></div>
 <div id="kitOffer" class="kitOffer" hidden></div>
 <details id="setupDetails"><summary><span>${ic('Settings2')}处理方式</span><span id="summaryText"></span>${ic('ChevronDown')}</summary>${setupPanel('import')}</details>
 ${progressBar()}<div class="tools aiButtons"><span class="hint" id="privacy"></span>${btn('generate',ic('Sparkles')+'生成练习','solid','id="generate"')}</div>`)
 modal.classList.add('importing')
 closeHook=()=>{pendingBook++;sourceText=null;wordHints=new Map();upload=null;modal.classList.remove('importing')}
 const choose=e=>{const files=Array.from(e.target.files);e.target.value='';acceptFiles(files).catch(error)}
 $('#audioIn').onchange=choose;$('#textIn').onchange=choose
 $('#encoding').onchange=refreshEncoding
 for(const b of $$('.inputGrid .drop'))b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.click()}}
 for(const id of ['#format','#inputText','#ignore'])$(id).oninput=preview
 bindSetup()
}
function clearAudio(){
 upload=null;$('#audioIn').value='';$('#picked').textContent='MP3、WAV、M4A、FLAC 等'
 $('label[for=audioIn]').classList.remove('chosen');$('#clearAudio').hidden=true;preview()
}
async function buildLessons(rows,job){
 const memo=new Map(),out=[]
 for(const [i,l] of rows.entries()){
  if(i%10===0){
   job.progress(82+14*i/rows.length,`生成罗马音与词语讲解　${i+1} / ${rows.length}`);await job.pause()
  }
  if(!memo.has(l.jp)){
   const material=preserveReadings(await lesson({jp:l.jp,zh:''}))
   memo.set(l.jp,material)
  }
  const old=memo.get(l.jp)
  out.push({...l,zh:l.zh||old.zh||'',tokens:structuredClone(old.tokens),grammar:[...old.grammar],usage:old.usage&&{...old.usage},studyEdition:old.studyEdition})
 }
 return out
}
async function generate(){
 let raw=readLyrics()
 if(!raw.length&&$('#inputText').dataset.needsBook)throw Error('请为这份副本补充日文词本。')
 if(raw.length||!upload)checkRows(raw)
 const file=upload
 if($('#ignore').checked)raw=raw.map(l=>({jp:l.jp,zh:l.zh,t:null,end:null}))
 const needs=!!file&&(!raw.length||raw.some(l=>l.t==null))
 const opts=readOptions({needSpeech:needs,needText:!raw.length||raw.some(l=>!l.zh)||isTutor($('#textProvider').value)})
 if(needs&&opts.speech==='quick'&&!raw.length)throw Error('快速估时需要原词。请添加词本，或在「离线模型」安装日语听写与对时。')
 if(!needs&&raw.some(l=>l.t!=null)&&raw.some(l=>l.t==null))throw Error('只有部分时间标签。请配上音频自动对时，或忽略时间标签。')
 const title=$('#inputTitle').value.trim()
 const answer=await processing(async job=>{
  job.progress(1,'读取本地音频')
  const scan=await scanAudio(file)
  job.check()
  let origin=''
  if(needs&&opts.speech!=='quick'){
    const result=await matchAudio(raw,scan,opts,job)
    raw=result.rows;origin=result.origin
  }else if(needs&&raw.some(l=>l.t!=null))throw Error('已有部分时间标签，请选择本机 AI 补全或勾选忽略时间标签。')
  else if(file&&!needs&&raw.at(-1).t>=scan.duration)throw Error('最后一句超过音频时长，请确认版本或忽略标签重新对时。')
  opts.heard=['heard','cloud-speech'].includes(origin)
  const warn=await enrich(raw,opts,job,origin?60:7,81)
  const lines=await buildLessons(raw,job)
  const timeline=markTiming(lines,scan.duration,scan.buffer)
  if(origin)timeline.kind=origin
  const item={id:'u'+Date.now(),title:title||lines[0].jp.slice(0,25),artist:'',fileName:file?.name,peaks:scan.buffer?peaks(scan.buffer):null,...timeline}
  if(origin)item.origin=origin
  if(opts.artistic&&!warn)item.preferPoem=true
  job.commit()
  return {item,persisted:await save(item,file),warn}
 })
 await announce(answer)
}
// Import, reattach and realign use the same matching function. Reanalysis
// changes clock fields only. Personal translations and edited tokens survive.
let replacement=null
function attach(file){
 if(!file)return
 openMatch(file)
}
function realign(){
 if(!hasLocalSong())throw Error('请先为本课选择歌曲音频。')
 openMatch(null)
}
function openMatch(file){
 const keep=!!file&&(preset(song.id)||song.stamped||song.kind==='manual')
 show(file?'匹配新音频':'AI 重新对时',`<div class="hint">${esc(file?.name||song.fileName)}　·　${song.lines.length} 句</div>
 <p>${file?'保存后会替换本课原先的音频。':'重新匹配全曲时间，完成后可以恢复之前的时间轴。'}原文、译文和个人笔记都会保留。</p>`+setupPanel('speech',keep)+progressBar()+`<div class="tools aiButtons">${btn('close','取消','alt')}${btn('runMatch','开始匹配','solid')}</div>`)
 replacement=file;closeHook=()=>{replacement=null}
 bindSetup()
}
const clockCopy=l=>({t:l.t,end:l.end,words:l.words,autoEnd:l.autoEnd,why:l.why,quality:l.quality,jp:l.jp})
async function runMatch(){
 const opts=readOptions({needSpeech:true}),newFile=replacement
 const answer=await processing(async job=>{
  job.progress(1,'读取本地音频')
  const item=structuredClone(song),file=newFile||media.get(item.id)||await dbRead('files',item.id)
  if(!file)throw Error('没有找到本课音频，请重新选择。')
  const scan=await scanAudio(file)
  job.check()
  if(newFile)delete item.backup
  else item.backup={lines:item.lines.map(clockCopy),kind:item.kind,stamped:item.stamped,origin:item.origin}
  if(opts.speech==='keep'){
    if(item.lines.at(-1).t>=scan.duration)throw Error('现有时间超出新音频，请选择本机 AI 重新对时。')
    item.kind='paired';item.stamped=true
    item.lines.forEach(l=>{l.end=Math.min(l.end,scan.duration);l.words=l.words?.filter(w=>w.at<l.end)})
  }else if(opts.speech==='quick'){
    item.lines=distribute(item.lines.map(l=>({...l,why:'',quality:undefined,autoEnd:false})),scan.duration,scan.buffer)
    item.kind='estimated';item.stamped=false
  }else{
    const result=await matchAudio(item.lines.map(l=>({jp:l.jp,zh:l.zh})),scan,opts,job)
    const lines=markTiming(result.rows,scan.duration,scan.buffer).lines
    item.lines=item.lines.map((l,i)=>({...l,...clockCopy(lines[i])}))
    item.kind=result.origin;item.stamped=true
  }
  if(newFile)delete item.origin
  item.duration=scan.duration;item.fileName=file.name;item.peaks=scan.buffer?peaks(scan.buffer):null;delete item.anchors
  job.commit()
  return {item,persisted:await save(item,newFile||undefined)}
 })
 await announce(answer,idx,true)
}
async function restoreClock(){
 if(!song.backup)return
 const item=structuredClone(song),backup=item.backup
 item.lines.forEach((l,i)=>{
  const last=backup.lines[i]
  const changed=last.jp!==l.jp
  Object.assign(l,last,{jp:l.jp,words:changed?undefined:last.words})
 })
 item.kind=backup.kind;item.stamped=backup.stamped;item.origin=backup.origin;delete item.backup
 await announce({item,persisted:await save(item)},idx,true)
}
