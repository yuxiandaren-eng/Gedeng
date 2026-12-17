const player=new Audio(),wave=$('#wave'),seek=$('#seek')
let url='',playing=false,pos=0,now=0,raf=0,wake=0,targets=[],active=-1,waveform=[],mute=false,loading=false,lastPixel=-1
function weight(t){return Math.max(.2,(t.k||t.r||t.s).replace(/[\sゃゅょャュョ、。…!?']/g,'').length*(t.k?1:.56))}
function makeTimings(){
 const line=current(),ss=line.tokens,marks=line.words||[]
 let amount=0,off=0
 const offsets=ss.map(t=>{const coord={off,w:amount};off+=t.s.length;amount+=weight(t);return coord})
 offsets.push({off,w:amount})
 const knots=[{p:0,at:line.t}]
 for(const point of marks){
  let k=ss.findIndex((_,i)=>offsets[i+1].off>point.offset)
  if(k<0)continue
  const p=offsets[k].w+(point.offset-offsets[k].off)*weight(ss[k])/ss[k].s.length
  if(p===0)knots[0].at=bound(point.at,line.t,line.end)
  else if(p>knots.at(-1).p&&point.at>knots.at(-1).at&&point.at<line.end)knots.push({p,at:point.at})
 }
 const stop=practicing()?drillStop():line.end
 knots.push({p:amount,at:stop})
 const at=p=>{
  for(let i=1;i<knots.length;i++)if(p<=knots[i].p){
    const a=knots[i-1],b=knots[i];return a.at+(b.at-a.at)*(p-a.p)/(b.p-a.p)
  }
  return stop
 }
 targets=$$('#jp button').map(el=>{const i=+el.dataset.n;return {i,el,a:at(offsets[i].w),b:at(offsets[i+1].w)}})
 active=-1
}
let lastTurn=false,hiddenWords=[]
function reveal(){
 hiddenWords=[]
 $$('.masked').forEach(b=>b.classList.remove('masked'))
 renderLearn();paint(pos)
}
function refreshChallenge(){
 const turn=myTurn()
 if(lastTurn===turn)return
 lastTurn=turn
 if(!turn){if(hiddenWords.length)reveal();return}
 if(settings.mask===false)return
 hiddenWords=targets.filter(x=>isFav(current().tokens[x.i])).map(x=>x.i)
 if(!hiddenWords.length)return
 for(const x of targets)x.el.classList.toggle('masked',hiddenWords.includes(x.i))
 renderLearn();$('#learn').scrollTop=0
}
function statusLabel(){
 if(!current())return
 refreshChallenge()
 const note=passLabel()||(pos<current().t-.12&&playing?'准备':jpCue(current()).replace(/\s*·\s*$/,''))
 const label=[note,roundLabel(),pad(idx+1)+'  /  '+pad(song.lines.length)].filter(Boolean).join('   ·   ')
 if($('#cue').textContent!==label)$('#cue').textContent=label
 document.body.classList.toggle('turn',myTurn())
 document.body.classList.toggle('guided',guided())
 drawSteps()
}
function paint(t){
 let a=-1
 for(const {el,i,a:start,b:end} of targets){
  const ratio=bound((t-start)/Math.max(.001,end-start),0,1)
  el.style.setProperty('--fill',ratio*100+'%')
  el.classList.toggle('played',ratio===1)
  el.classList.toggle('singing',ratio>0&&ratio<1)
  if(ratio>0&&ratio<1)a=i
 }
 if(active!==a){
  active=a;$('#learn .current')?.classList.remove('current')
  $(`#learn [data-key="${a}"]`)?.classList.add('current')
 }
}
function peaks(buffer,n=960){
 const x=buffer.getChannelData(0),chunk=Math.max(1,Math.floor(x.length/n)),step=Math.max(1,Math.floor(chunk/280))
 const vals=Array.from({length:n},(_,i)=>{
  let amp=0
  for(let j=i*chunk;j<(i+1)*chunk&&j<x.length;j+=step)amp=Math.max(amp,Math.abs(x[j]))
  return amp
 })
 const max=Math.max(.001,...vals)
 return vals.map(y=>Math.round(100*Math.pow(y/max,.75)))
}
function waveSetup(values){
 const ratio=Math.min(2,window.devicePixelRatio||1),w=wave.clientWidth
 wave.width=w*ratio;wave.height=wave.clientHeight*ratio
 wave.getContext('2d').setTransform(ratio,0,0,ratio,0,0)
 const count=Math.max(1,Math.floor(w/4.6))
 waveform=Array.from({length:count},(_,i)=>{
  if(values?.length)return Math.max(...values.slice(Math.floor(i/count*values.length),Math.ceil((i+1)/count*values.length)))/100
  const t=i*song.duration/count,l=song.lines.find(l=>l.t<=t&&l.end>=t)
  return l?.t!=null?.36+.27*Math.sin(i*1.27)**2+.18*Math.sin(i*.25):.09
 })
 lastPixel=-1;drawWave()
}
function drawWave(){
 if(!song)return
 const ratio=bound(pos/song.duration,0,1),w=wave.clientWidth,h=wave.clientHeight,x=w*ratio
 if(Math.round(x)===lastPixel)return
 lastPixel=Math.round(x);$('#needle').style.left=(100*ratio)+'%'
 const ctx=wave.getContext('2d');ctx.clearRect(0,0,w,h);ctx.lineCap='round';ctx.lineWidth=2.2
 for(let i=0;i<waveform.length;i++){
  const center=(i+.5)*w/waveform.length,dy=Math.max(.7,waveform[i]*h*.38)
  ctx.strokeStyle=center<x?'#ffc297':'rgba(223,220,242,.44)'
  ctx.beginPath();ctx.moveTo(center,h/2-dy);ctx.lineTo(center,h/2+dy);ctx.stroke()
 }
}
function update(){
 if(!song)return
 let i=0
 while(i+1<song.lines.length&&song.lines[i+1].t<=pos+.0001)i++
 if(idx!==i)displayLine(i)
 statusLabel();paint(pos);drawWave()
 seek.value=pos;$('#current').textContent=clock(pos)
 if(draft&&$('#syncNow')){$('#syncNow').textContent=stamp(pos);$('#syncSeek').value=pos}
}
function setSoundLevel(){
 player.muted=mute
 player.volume=bound(settings.vol*(guided()?backing():1),0,1)
 player.playbackRate=settings.speed
}
function positionAt(t){
 pos=bound(t,0,song.duration);now=performance.now()
 setSoundLevel()
 if(url){
  if(myTurn()||drill.rest>0)player.pause()
  player.currentTime=pos
  if(playing&&!myTurn()&&!drill.rest&&player.paused)startSound()
 }
 update()
}
function seekTo(t){
 clearPass()
 positionAt(t)
 if(practicing()&&!draft&&(pos<current().t||pos>=drillStop()))positionAt(current().t)
 if(playing)schedule()
}
function jump(i){
 i=bound(i,0,song.lines.length-1)
 seekTo(song.lines[i].t)
}
function playerButtons(){
 $('#play').innerHTML=ic(playing?'Pause':'Play')
 $('#play').setAttribute('aria-label',playing?'暂停':'播放')
 const repeat=drill.rounds!==1
 $('#loop').classList.toggle('on',repeat)
 $('#loop').setAttribute('aria-pressed',String(repeat))
 $('#loop').title=repeat?'关闭单句循环 (L)':'一直循环当前句 (L)'
 $('#loop span').textContent=drill.rounds>1?'每句 '+drill.rounds+' 轮':'单句循环'
 $('.repeatControl').classList.toggle('on',repeat)
 for(const mode of ['normal','follow','echo']){
  const active=mode===drill.mode,button=$('#'+mode)
  button.classList.toggle('active',active)
  button.setAttribute('aria-pressed',String(active))
 }
 $('#rate').textContent=settings.speed.toFixed(settings.speed*10%1?2:1)+'×'
 $('#mute').innerHTML=ic(mute||settings.vol===0?'VolumeX':'Volume2')
 $('#volume').value=settings.vol
 setSoundLevel()
 if($('#syncPlay'))$('#syncPlay').textContent=playing?'暂停':'播放'
 if(song&&current())statusLabel()
}
function cancelTick(){
 cancelAnimationFrame(raf);clearTimeout(wake);wake=raf=0
}
function pause(){
 playing=false;player.pause();cancelTick();playerButtons()
}
function startSound(){
 const ticket=serial
 player.play().catch(e=>{
   if(ticket===serial&&playing&&!myTurn()&&!drill.rest&&e.name!=='AbortError'){
     pause();error(new Error('播放失败，请重新选择本机可播放的音频。'))
   }
 })
}
function play(){
 if(loading||!song||playing)return
 if($('#toast').dataset.practice==='1')$('#toast').hidden=true
 if(pos>=song.duration-.001)seekTo(0)
 else if(practicing()&&(pos<current().t||pos>=drillStop()))jump(idx)
 playing=true;now=performance.now();playerButtons()
 if(url&&!myTurn()&&!drill.rest){player.currentTime=pos;startSound()}
 else if(!url&&(!myTurn()||drill.rest))toast('当前是无声预览，点「配音频」可添加本地歌曲。')
 schedule()
}
function togglePlay(){playing?pause():play()}
function schedule(){
 cancelTick()
 if(!playing)return
 // A boundary timer keeps the guide from running on into the next line
 // when the view is hidden or frames are delayed.
 if(practicing()){
   const remaining=drill.rest||((drillStop()-pos)/settings.speed)
   wake=setTimeout(tick,Math.max(8,remaining*1000-3))
 }else if(document.hidden)wake=setTimeout(tick,220)
 raf=requestAnimationFrame(tick)
}
function finishSong(){
 clearPass()
 pos=song.duration;pause();update()
}
function passFinished(){
 const plan=nextPass(drill,idx,song.lines.length)
 if(!plan){finishSong();return}
 if(url)player.pause()
 drill.second=plan.second;drill.round=plan.round
 // Breathe before an answer or a repeat. Never insert silence in continuous play.
 drill.rest=gapSeconds()
 positionAt(song.lines[plan.index].t)
}
function tick(){
 if(!playing)return
 const time=performance.now(),elapsed=Math.max(0,(time-now)/1000)
 now=time
 if(drill.rest>0){
   drill.rest=Math.max(0,drill.rest-elapsed)
   if(!drill.rest){
     setSoundLevel()
     if(url&&!myTurn())startSound()
   }
   statusLabel();schedule();return
 }
 const audible=!!url&&!myTurn()
 const t=audible?player.currentTime:pos+elapsed*settings.speed
 if(audible&&player.seeking){schedule();return}
 const ended=audible&&player.ended
 if(practicing()&&(t>=drillStop()-.005||ended))passFinished()
 else if(t>=song.duration-.005||ended)finishSong()
 else {pos=t;update()}
 if(playing)schedule()
}
player.addEventListener('ended',()=>{if(playing&&!myTurn()&&!drill.rest)tick()})
document.addEventListener('visibilitychange',()=>{if(playing)tick()})
function setPractice(mode,rounds=drill.rounds){
 if(!['normal','follow','echo'].includes(mode)||![0,1,2,3,5].includes(rounds))return
 const previousMode=drill.mode,wasAnswer=drill.second||drill.rest>0
 const restart=mode!==drill.mode||rounds!==drill.rounds
 drill.mode=mode;drill.rounds=rounds
 if(restart&&mode===previousMode&&rounds===1&&mode!=='normal'){
   drill.round=1
 }else if(restart){
   if(practicing()||wasAnswer)jump(idx)
   else {clearPass();setSoundLevel();if(playing)schedule()}
 }
 playerButtons();makeTimings();update();fit()
 const action=mode==='follow'?'听一遍，再跟原声唱':mode==='echo'?'听一遍，再自己唱':rounds===1?'连续播放':'跟着音频唱'
 const count=rounds===1?'':rounds===0?'单句循环':'每句 '+rounds+' 轮'
 const help=!url&&practicing()?'无声预览，请先配音频':!playing?'空格开始':''
 toast([url?action:'',count,help].filter(Boolean).join('  ·  ')||'连续预览',true)
}
function switchPractice(mode){
 setPractice(drill.mode===mode?'normal':mode)
}
function toggleRepeat(){
 setPractice(drill.mode,drill.rounds===1?0:1)
}
async function selectSong(id,at,keep=false){
 pause();clearPass(!keep);idx=-1;loading=true
 const ticket=++serial
 const s=getSong(id);song=s
 try{await prepareStudy(s,()=>ticket===serial)}catch{toast('本机词形分析暂不可用，已保留原有的歌词和笔记。')}
 if(ticket!==serial)return
 if(url)URL.revokeObjectURL(url)
 player.removeAttribute('src');player.load();url=''
 let file=null
 if(s.kind==='music'||s.kind==='spoken')file=new Blob([bytes(PACK.audio[s.kind==='music'?'music':id])],{type:'audio/mpeg'})
 else if(!silent(s))file=media.get(id)||await dbRead('files',id)
 if(ticket!==serial)return
 if(file){
   url=URL.createObjectURL(file);player.src=url;player.preload='auto'
  if(!s.peaks&&s.duration<900)decode(file).then(buf=>{
     if(ticket===serial&&buf){s.peaks=peaks(buf);waveSetup(s.peaks)}
   }).catch(()=>{})
 }else if(!silent(s)){s.kind='silent';toast('未找到本地音频，已切换到无声预览。')}
 $('#title').textContent=s.title;$('#artist').textContent=s.artist||`${s.lines.length} 句  ·  我的练习`
 $('#mode').innerHTML=ic(silent(s)?'Music2':'Headphones')+(silent(s)?'配音频':kindLabel(s))+ic('ChevronDown')
 $('#duration').textContent=clock(s.duration);seek.max=s.duration
 pos=at!=null?s.lines[bound(at,0,s.lines.length-1)].t:silent(s)?s.lines[0].t:0
 if(url&&pos)player.currentTime=pos
 lyricList();playerButtons();waveSetup(s.peaks);update();loading=false
 put('.last',id)
}
