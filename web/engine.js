// Only the embedded page can request a job. The desktop broker is the single
// owner of the worker. Cancel rejects the caller even during local decoding.
const native=window.chrome?.webview
let inFlight=null,jobNo=0,taskNow=null
const didCancel=()=>new DOMException('已取消本次处理。','AbortError')
native?.addEventListener('message',event=>{
 const d=event.data,j=inFlight
 if(!d||!j||(d.job!=null&&d.job!==j.id))return
 if(d.type==='progress'){j.report(bound(+d.pct||0,0,100),d.message);return}
 if(!['done','error'].includes(d.type))return
 inFlight=null
 if(d.type==='done')j.resolve(d)
 else j.reject(Error(String(d.message||'分析未能完成，请重试。')))
})
function requestAI(params,report=()=>{}){
 if(!native)throw Error('此操作需要从完整解压的「Gedeng.exe」打开。')
 if(inFlight)throw Error('已有一项分析正在运行。')
 return new Promise((resolve,reject)=>{
  const id=++jobNo
  inFlight={id,resolve,reject,report}
  try{native.postMessage(JSON.stringify({...params,job:id}))}
  catch{inFlight=null;reject(Error('没有把本次任务交给本机引擎。请缩短音频后再试。'))}
 })
}
function cancelWork(){
 const job=taskNow
 if(!job||job.finalizing||job.cancelled)return
 job.cancelled=true
 if(inFlight){
  const p=inFlight;inFlight=null
  try{native.postMessage('cancel')}finally{p.reject(didCancel())}
 }
 job.cleanup()
}
function progressBar(){
 return `<div class="workStatus" id="workStatus" hidden>
 <div class="split"><strong id="workLabel" role="status">准备中</strong><span id="workValue"></span></div>
 <progress id="workProgress" max="100" value="0" aria-label="分析进度"></progress>
 <div class="split"><small id="workClock"></small><button type="button" id="cancelAI" class="small">取消处理</button></div></div>`
}
async function processing(run){
 if(busy||taskNow)return
 const box=$('#workStatus'),timerStart=performance.now(),cancel=$('#cancelAI')
 const errorbox=$('.error')
 if(errorbox)errorbox.textContent=''
 lock(true)
 let timer
 const job=taskNow={
   cancelled:false,finalizing:false,
   check(){if(job.cancelled||taskNow!==job)throw didCancel()},
   progress(p,text){
    job.check()
    if(!box)return
    $('#workProgress').value=bound(p,0,100)
    $('#workValue').textContent=Math.floor(bound(p,0,100))+'%'
    $('#workLabel').textContent=text
   },
   async pause(){await wait(9);job.check()},
   async ask(data,lo,hi){
    job.check()
    // One confirmation covers exactly this generation, including its batches.
    // Never let a retry after a timeout or cancellation reuse the checked box.
    if(data.online===true&&(data.op==='speech'||data.op==='translate'||data.op==='question')){
     job.sentOnline=true
     for(const id of ['#textKey']){
      const field=$(id)
      if(field)field.value=''
     }
     const agree=$('#agree')
     if(agree)agree.checked=false
    }
    const result=await requestAI(data,(n,msg)=>job.progress(lo+(hi-lo)*n/100,msg))
    job.check();return result
   },
   commit(){
    job.check();job.finalizing=true
    if(cancel)cancel.disabled=true
    job.progress(98,'保存到本机曲库')
   },
   cleanup(){
    if(taskNow!==job)return
    clearInterval(timer)
    taskNow=null
    if(box){box.hidden=true;cancel.onclick=null}
    modal.classList.remove('working')
    lock(false)
    if(job.cancelled&&errorbox)errorbox.textContent=job.kind==='download'?'下载已暂停，已保留进度。':
     job.sentOnline?'已停止等待。已提交的云端请求仍可能计费，重试前请先在服务商平台检查记录。':'已取消。现有练习未改动。'
   }
 }
 if(box){
  modal.classList.add('working')
  box.hidden=false;cancel.disabled=false;cancel.onclick=cancelWork
  const count=()=>{$('#workClock').textContent='已用 '+clock((performance.now()-timerStart)/1000)+(job.kind==='download'?'　·　可暂停并续传':job.kind==='uninstall'?'':'　·　处理时间取决于电脑性能')}
  cancel.textContent='取消处理'
  count();timer=setInterval(count,500)
  box.scrollIntoView({block:'nearest'})
 }
 try{
  const answer=await run(job);job.check()
  return answer
 }catch(e){
  if(!job.cancelled&&e.name!=='AbortError')throw e
 }finally{job.cleanup()}
}
async function encodeAudio(buffer,job){
 if(!buffer)throw Error('AI 对时需要能在本机解码的音频。请改用 15 分钟以内的 MP3、M4A 或 WAV 文件，或选择快速估时。')
 if(buffer.sampleRate!==16000||buffer.duration>900||buffer.duration<.25)throw Error('自动识别支持 0.25 秒至 15 分钟的音频。')
 const channels=Math.min(2,buffer.numberOfChannels),n=buffer.length
 const parts=[],hop=12288
 const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i))
 for(let start=0;start<n;start+=hop){
  const take=Math.min(hop,n-start),r=new Int16Array(take*channels)
  for(let c=0;c<channels;c++)for(let i=0;i<take;i++)r[channels*i+c]=Math.round(bound(data[c][i+start],-1,1)*32767)
  parts.push(btoa(String.fromCharCode(...new Uint8Array(r.buffer))))
  if(!(parts.length%32)){job.progress(4+4*start/n,'准备音频片段');await job.pause()}
 }
 return {channels,pcm:parts.join('')}
}
function checkRows(rows){
 if(!rows.length)throw Error('请先选择歌曲音频，或导入日文词本。')
 if(rows.length>1200||rows.some(l=>!l.jp.trim()||l.jp.length>100||(l.zh||'').length>260))throw Error('请将长段落拆句。单句日文最多 100 字、中文 260 字，每份最多 1200 句。')
}
function mergeClocks(raw,ref,duration){
 // Preserve user-provided starts exactly even on a partially stamped book.
 const out=ref.map((l,i)=>({...raw[i],jp:raw[i]?.jp||l.jp,zh:raw[i]?.zh||'',t:l.t,end:l.end,words:l.words,quality:l.quality,why:l.why||''}))
 const fixed=raw.flatMap((l,i)=>l.t==null?[]:[i])
 if(!fixed.length)return out
 let last=-1,prior=-.04
 for(const i of [...fixed,out.length]){
  const t=i===out.length?duration:raw[i].t
  if((t>=duration&&i<out.length)||t-prior<(i-last)*.025)throw Error('原有的部分时间与音频冲突，可以勾选「忽略时间标签」重新对时。')
  let prev=prior
  for(let k=last+1;k<i;k++){
   const r=out[k],s=bound(r.t,prev+.024,t-(i-k)*.024)
   if(Math.abs(s-r.t)>.11){
    const v=(k-last)/(i-last)
    const next=bound(prior+v*(t-prior),prev+.024,t-(i-k)*.024)
    r.t=next;r.words=undefined;r.why='靠近词本时间边界，建议确认'
   }else r.t=s
   r.end=bound(r.end||r.t+1.8,r.t+.012,t)
   prev=r.t
  }
  if(i<out.length)out[i]={...raw[i],why:''}
  prior=t;last=i
 }
 return out
}
async function matchAudio(raw,scan,options,job){
 const guide=raw.map(l=>l.jp)
 job.progress(4,'准备音频片段')
 const payload=await encodeAudio(scan.buffer,job)
 job.progress(8,'启动本机识别引擎')
 const data=await job.ask({op:'speech',method:'local',guide,...payload,vocals:options.vocals},8,options.text==='off'?82:60)
 let rows=data.rows
 if(!Array.isArray(rows)||!rows.length)throw Error('没有取得可用的时间轴。请换一段更清楚的音频。')
 checkRows(rows)
 const normal=s=>s.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase()
 if(guide.length&&(rows.length!==guide.length||rows.some((l,i)=>normal(l.jp)!==normal(guide[i]))))throw Error('识别结果与原词本的行数或内容不一致。为防止错行，请换用本机对时。')
 if(rows.some((l,i)=>!Number.isFinite(l.t)||l.t<0||l.t>=scan.duration||(i&&l.t<=rows[i-1].t)))throw Error('识别结果的时间超出了音频范围，未修改原文件。')
 rows=mergeClocks(raw,rows,scan.duration)
 job.progress(options.text==='off'?82:60,'检查歌词顺序')
 return {rows,origin:data.origin}
}
// A learner may correct a translation or an explanation independently.
// Keep the same selection and edit rules for paid, offline and pasted results.
const keepDirect=l=>!!l.alternate&&l.alternateBy==='个人校对'
const keepTutor=l=>l.tutor?.by==='个人校对'
const fullyChecked=l=>keepDirect(l)&&keepTutor(l)
function noteRange(rows,part){
 const partial=part==='one'||part==='five'
 const start=partial?bound(idx,0,rows.length-1):0
 const selected=partial?rows.slice(start,start+(part==='one'?1:5)):rows
 return {start,selected,partial,locked:!!selected.length&&selected.every(fullyChecked),
   revised:selected.filter(l=>keepDirect(l)||keepTutor(l)).length}
}
function addNote(line,note,by){
 if(typeof note?.lyric==='string'&&note.lyric.trim()&&line.lyricBy!=='个人校对'){
  line.lyric=note.lyric.trim().slice(0,260);line.lyricBy=by
 }
 if(fullyChecked(line))return
 if(!note||typeof note!=='object'){line.textIssue='本句未获得模型讲解';return}
 const zh=typeof note.zh==='string'?note.zh.trim().slice(0,260):''
 const grammar=Array.isArray(note.grammar)?note.grammar.map(v=>typeof v==='string'?v.trim():'').slice(0,3):[]
 if(zh&&!keepDirect(line)){
  if(!line.zh){line.zh=zh;line.translatedBy=by}
  else if(line.zh!==zh){line.alternate=zh;line.alternateBy=by}
  else{delete line.alternate;delete line.alternateBy}
 }
 if(grammar[1]&&!keepTutor(line))line.tutor={grammar,by:note.basis==='本机句型规则'?by+' 直译 · 本机句型规则':by}
 line.textIssue=!zh&&!line.zh?'未生成中文译文':!grammar[1]&&!keepTutor(line)?'未生成本句讲解':''
}
async function enrich(rows,options,job,lo,hi){
 const m=options.text
 if(m==='off')return ''
 const tutor=isTutor(m)
 const {start,selected,partial,locked}=noteRange(rows,tutor?options.part:'all')
 if(tutor&&locked&&!options.artistic)return '已保留你校对过的直译和助教笔记，未调用模型。'
 const lines=tutor?selected:rows.filter(l=>!l.zh)
 const surrounding=partial?{before:rows.slice(Math.max(0,start-2),start).map(l=>l.jp),after:rows.slice(start+lines.length,start+lines.length+2).map(l=>l.jp)}:{}
 if(!lines.length)return ''
 job.progress(lo,tutor?'准备逐句讲解':'准备补全翻译')
 try{
  const result=await job.ask({op:'translate',method:m,lines:lines.map(l=>l.jp),
   ...(isRemote(m)?{online:options.online,key:options.textKey,workspace:options.workspace}:{}),...(tutor?{model:options.model,...surrounding,proof:options.proof===true&&options.heard===true,artistic:options.artistic===true}:{})},lo,hi)
  const flag=new Set(result.flag||[])
  if(tutor&&(!Array.isArray(result.notes)||result.notes.length!==lines.length)||!tutor&&(!Array.isArray(result.values)||result.values.length!==lines.length))throw Error('服务返回的句数有误，原文已保留。')
  const by=providerName(m)+(result.model?' · '+result.model:'')
  for(const [i,l] of lines.entries()){
    if(tutor){
      const note=result.notes[i]
      if(options.proof&&options.heard&&note?.suggestion&&!l.jpVerified)l.suggestion=note.suggestion
      if(!fullyChecked(l))delete l.research
      addNote(l,note,by);continue
    }
    const s=result.values[i]
    if(typeof s==='string'&&s.trim()){l.zh=s.trim().slice(0,260);l.translatedBy=by}
    l.textIssue=!l.zh?'未生成中文译文':flag.has(l.jp)?'译文可能需要结合上下句确认':''
  }
  return result.warning||''
 }catch(e){
  job.check()
  if(options.onlyText)throw e
  if(e.name==='AbortError')throw e
  for(const l of lines)l.textIssue=tutor?'模型讲解未完成':'中文补译未完成'
  return e.message||'补译未完成，可在「AI 助教」中重试。'
 }
}
