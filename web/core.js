const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s))
const esc=v=>String(v??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'})[c])
const ic=(key,fill=false)=>`<svg viewBox="0 0 24 24" ${fill?'data-fill':''} aria-hidden="true">${PACK.icons[key]||''}</svg>`
const btn=(action,text,cls='',extra='')=>`<button type="button" data-do="${action}" class="${cls}" ${extra}>${text}</button>`
const attrs=n=>`data-n="${n}"`
const pad=n=>String(n).padStart(2,'0')
const clock=t=>pad(Math.floor(Math.max(0,t)/60))+':'+pad(Math.floor(Math.max(0,t))%60)
const stamp=t=>{const i=Math.round(t*100);return clock(i/100)+'.'+pad(i%100)}
const bound=(n,min,max)=>Math.max(min,Math.min(max,n))
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const storeId='GeDengCommunity-v2'
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(storeId+key))??fallback}catch{return fallback}}
const put=(key,v)=>{try{localStorage.setItem(storeId+key,JSON.stringify(v))}catch{toast('设置未能保存到本机，请检查剩余空间。')}}
const settings=get('.prefs',{reading:0,zh:true,speed:1,vol:.8})
let favorites=get('.words',[]), song=null,idx=-1,hot=-1,tab='learn',records=new Map(),media=new Map(),serial=0
const modal=$('#modal'),panel=$('#body')
let notifyTimer
function toast(msg,practice=false){
 const t=$('#toast');clearTimeout(notifyTimer);t.dataset.practice=practice?'1':'0';t.textContent=msg;t.hidden=false;notifyTimer=setTimeout(()=>t.hidden=true,practice?2100:3300)
}
const database=new Promise(resolve=>{
 try{
  const req=indexedDB.open(storeId,1)
  req.onupgradeneeded=()=>{for(const n of ['lessons','files'])req.result.createObjectStore(n)}
  req.onsuccess=()=>resolve(req.result)
  req.onerror=req.onblocked=()=>resolve(null)
 }catch{resolve(null)}
})
async function dbRead(store,key){
 const db=await database
 if(!db)return
 return new Promise((resolve,reject)=>{
  const obj=db.transaction(store).objectStore(store),q=key==null?obj.getAll():obj.get(key)
  q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)
 })
}
async function save(item=song,blob,remove=false){
 const id=item.id
 if(remove)records.delete(id);else records.set(id,item)
 if(remove||blob===null)media.delete(id);else if(blob)media.set(id,blob)
 try{
  const db=await database;if(!db)throw Error()
  await new Promise((resolve,reject)=>{
   const tr=db.transaction(['lessons','files'],'readwrite'),a=tr.objectStore('lessons'),b=tr.objectStore('files')
   if(remove)a.delete(id);else a.put(item,id)
   if(remove||blob===null)b.delete(id);else if(blob)b.put(blob,id)
   tr.oncomplete=resolve;tr.onerror=tr.onabort=reject
  })
  if(blob&&media.get(id)===blob)media.delete(id)
  return true
 }catch{toast('本机保存失败，请导出歌词备份，检查剩余空间。');return false}
}
function bytes(s){
 const v=atob(s),b=new Uint8Array(v.length)
 for(let i=0;i<v.length;i++)b[i]=v.charCodeAt(i)
 return b
}
function saveFile(name,data,type='text/plain;charset=utf-8'){
 const a=document.createElement('a')
 a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.href=URL.createObjectURL(new Blob([data],{type}));a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
let closeHook=null,busy=false
function show(title,content,freeze=true){
 if(freeze)pause()
 if(closeHook){closeHook();closeHook=null}
 $('#dialogTitle').textContent=title;panel.innerHTML=content+'<div class="error" role="alert"></div>'
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function closeDlg(){
 if(busy)return
 if(closeHook){closeHook();closeHook=null}
 if(modal.open)modal.close()
 panel.replaceChildren()
}
function error(e){
 const msg=e.message||String(e)
 if(modal.open&&$('.error')){const alert=$('.error')
  alert.textContent=msg
  alert.scrollIntoView({block:'nearest'})}else toast(msg)
}
function lock(state){busy=state;for(const b of $$('dialog button,dialog input,dialog textarea,dialog select'))b.disabled=state}
function preset(id){return PACK.songs.find(x=>x.id===id)}
function getSong(id){
 if(records.has(id))return records.get(id)
 const s=structuredClone(preset(id))
 if(s.kind==='preset'&&PACK.spoken[id])builtinAudio(s,'spoken')
 return s
}
function builtinAudio(s,kind){
 const base=preset(s.id),m=kind==='spoken'?PACK.spoken[s.id]:base
 s.duration=m.duration;s.kind=kind;s.peaks=null;s.fileName='';delete s.anchors;delete s.backup;delete s.origin
 s.lines.forEach((l,i)=>{
  l.why='';delete l.quality;delete l.autoEnd
  l.t=m.times?m.times[i]:m.lines[i].t;l.end=m.ends?m.ends[i]:m.lines[i].end
  l.words=structuredClone(m.lines?.[i].words)
 })
}
const collection=()=>[...PACK.songs.map(s=>getSong(s.id)),...Array.from(records.values()).filter(s=>!preset(s.id)).reverse()]
const current=()=>song.lines[idx]
const translationOf=l=>(song.preferPoem&&l.lyric)||(song.preferAlternate&&l.alternate)||l.zh
const spell=t=>settings.reading===0?t.r:settings.reading===1?t.k:''
const isFav=t=>favorites.some(x=>x.s===t.s&&x.k===t.k&&x.g===t.g)
const kindLabel=s=>({aligned:'AI 对时',heard:'AI 听写','cloud-align':'云端对时','cloud-speech':'云端听写',music:'原创伴奏',spoken:'日语朗读',preset:'无声预览',estimated:'估算同步',timed:'字幕同步',paired:'本地音频',manual:'手动校准',silent:'无声预览'})[s.kind]||'本地音频'
const silent=s=>s.kind==='preset'||s.kind==='silent'
const jpCue=l=>l.voice?l.voice+'  ·  ':''
const ruby=l=>l.tokens.map(t=>spell(t)?`<ruby>${esc(t.s)}<rt>${esc(spell(t))}</rt></ruby>`:esc(t.s)).join('')
function tabTo(k){
 tab=k
 for(const name of ['learn','lyrics']){
  $('#'+name).hidden=name!==k
  $(`[data-do="${name}"]`).classList.toggle('active',name===k)
 }
 if(k==='lyrics')highlightList()
}
function highlightList(){
 $('#lyrics .active')?.classList.remove('active')
 const item=$(`#lyrics [data-n="${idx}"]`),list=$('#lyrics')
 if(!item)return
 item.classList.add('active')
 if(tab==='lyrics')list.scrollTop+=item.getBoundingClientRect().top-list.getBoundingClientRect().top-(list.clientHeight-item.offsetHeight)/2
}
function lyricList(){
 reviewBadge()
 $('#lyrics').innerHTML=song.lines.map((l,i)=>btn('jump',`<time>${clock(l.t)}${issueOf(l)?'<i class="reviewDot" aria-label="待检查"></i>':''}</time><span lang="ja">${esc(l.jp)}${settings.zh&&translationOf(l)?`<small lang="zh-CN">${esc(translationOf(l))}</small>`:''}</span>`,'lyricrow',attrs(i))).join('')
 highlightList()
}
function renderLearn(){
 const l=current(),[rule,why,example]=l.grammar
 if(hiddenWords.length){
   $('#learn').innerHTML='<div class="blocktitle">'+ic('Bookmark')+'生词接唱</div><div class="recall"><small>轮到你唱</small><h3>记得这里怎么唱吗？</h3><p class="hint">想一想空白处的日语，试着按节奏唱出来。</p>'+hiddenWords.map(i=>'<div class="meaningCue">'+ic('Music2')+esc(l.tokens[i].g||'回想这个词的读音')+'</div>').join('')+btn('reveal',ic('Eye')+'看答案','alt')+'</div>'
   return
 }
 renderStudy(l,rule,why,example)
}
function selectToken(i){
 if(hiddenWords.length){reveal();return}
 pause()
 if(document.body.classList.contains('focus'))toggleFocus()
 tabTo('learn')
 hot=i===hot?-1:i
 $$('.piece').forEach(b=>b.classList.toggle('hot',+b.dataset.n===hot))
 renderLearn()
 $('#learn .hot')?.scrollIntoView({block:'nearest',behavior:'smooth'})
}
function fit(){
 const stage=$('#stage'),jp=$('#jp'),row=$('#lyric')
 if(!song||!current()||!stage.clientWidth)return
 let length=current().tokens.reduce((a,t)=>a+Math.max(Array.from(t.s).reduce((x,s)=>x+(/[ -~]/.test(s)?.55:1),0),spell(t).length*.205)+.18,0)
 const w=stage.clientWidth,mobile=innerWidth<=900
 let font=bound((w-8)/length,mobile?31:36,mobile?46:Math.min(76,innerHeight*.079))
 const limit=stage.clientHeight-$('.songbar').offsetHeight-$('.stagefoot').offsetHeight
 jp.style.setProperty('--lyricSize',font+'px')
 if(!mobile){
  for(let j=0;j<15&&(row.scrollHeight>limit+2||jp.scrollHeight>limit*.56);j++){
   font=Math.max(19,font-2);jp.style.setProperty('--lyricSize',font+'px')
  }
 }
}
function displayLine(i){
 idx=i;hot=-1;hiddenWords=[];lastTurn=false
 const l=current(),after=song.lines[i+1]
 $('#jp').innerHTML=l.tokens.map((t,j)=>t.s.trim()?btn('word',`<small>${esc(spell(t))}</small><span class="jpbase" data-text="${esc(t.s)}">${esc(t.s)}</span>`,'piece',attrs(j)+` aria-label="${esc(t.s+' '+spell(t))}"`):'<span class="space"></span>').join('')
 $('#zh').hidden=!settings.zh
 $('#zh').innerHTML=translationOf(l)?esc(translationOf(l)):btn('edit',ic('Pencil')+'添加中文译文','small')
 $('#nextline').innerHTML=after?ruby(after):''
 $('#nextline').hidden=practicing()
 $('#nextline').disabled=!after
 $('#reading').textContent=['罗马音','假名','原文'][settings.reading]
 $('#meaning').classList.toggle('active',settings.zh)
 $('#learn').scrollTop=0;renderLearn();highlightList();makeTimings();fit();statusLabel()
}
function toggleFocus(){
 const on=document.body.classList.toggle('focus')
 $('#focus').innerHTML=ic(on?'Minimize':'Maximize')
 $('#focus').title=on?'退出沉浸模式':'沉浸模式'
 fit()
}
