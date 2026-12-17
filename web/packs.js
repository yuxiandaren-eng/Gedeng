// Install or remove only the pinned model data. The cloud switch controls
// analysis services separately. A model transfer never receives form content.
const kits={
 voice:{label:'日语听写与对时',name:'Whisper small',info:'用歌声匹配无时间的词本，也可只听音频出初稿。',source:'魔搭、Hugging Face',license:'MIT',path:'whisper\\model.bin',bytes:483546902},
 mt:{label:'日中翻译',name:'M2M-100',info:'为缺少中文的句子补译，保留你写的译文。',source:'Hugging Face',license:'MIT',path:'translate\\model.bin',bytes:490667752},
 teacher:{label:'离线千问 4B',name:'Qwen3 · 实验功能',info:'用 CPU 结合上下文生成直译和释义，速度较慢。',source:'魔搭、Hugging Face',license:'Apache 2.0',path:'Models\\Qwen3-4B-Q4_K_M.gguf',bytes:2497280256}
}
const basePacks=['voice','mt']
let inventory={},modelRuntime=true,ggufCPU=null,inventoryError=''
function updateCatalog(answer){
 if(answer?.packs)inventory=answer.packs
 if(answer?.runtime!=null)modelRuntime=answer.runtime
 if(answer?.avx!=null)ggufCPU=answer.avx
 inventoryError=''
}
const available=k=>!!inventory[k]?.installed&&inventory[k].complete&&(k==='teacher'?ggufCPU!==false:modelRuntime)
const bytesLabel=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':Math.ceil(n/1e6)+' MB'
const kitSize=k=>bytesLabel(kits[k].bytes)
async function inventoryAtLaunch(){
 try{updateCatalog(await requestAI({op:'inventory',method:'local'}))}
 catch(e){inventoryError=e.message||'本机引擎没有启动，请确认已完整解压。'}
}
function labelKits(){
 const s=$('#speechProvider'),t=$('#textProvider')
 if(!s||!t)return
 const change=(sel,v,key,desc)=>{
  const opt=sel.querySelector('option[value="'+v+'"]')
  if(!opt)return
  const flag=available(key)?'':inventory[key]?.installed?' · 查看组件':' · 需下载 '+kitSize(key)
  opt.textContent=desc+flag
 }
 change(s,'local','voice',available('voice')?'本机 AI · 自动对时 / 听写':'本机听写与对时')
 change(t,'local','mt',available('mt')?'本机翻译 · 补空白':'本机翻译')
 change(t,'gguf','teacher','离线千问')
}
function initKits(){
 labelKits()
 const s=$('#speechProvider'),t=$('#textProvider')
 if(!available('voice')&&s.value==='local')s.value='quick'
 if(!available('mt'))t.value='off'
}
function setupHints(needSpeech=true,needText=true){
 const box=$('#kitOffer')
 if(!box)return
 const s=$('#speechProvider').value,t=$('#textProvider').value
 const notes=[]
 if(inventoryError)notes.push('本机引擎未就绪，基础练习可用。')
 if(needSpeech&&!available('voice')&&['quick','local'].includes(s)){
   if($('#setup').dataset.scope==='import'&&upload&&!$('#inputText').value.trim())notes.push('只有音频时需要听写。可下载日语模型，或加词本快速估时。')
   else notes.push(s==='quick'?'快速估时仅供参考。安装日语模型后可听歌对时。':'听写与对时模型未就绪。')
 }
 if(needText&&!available('mt')&&t==='local')notes.push('离线翻译需要日中翻译模型。')
 if(needText&&!available('mt')&&t==='off'&&!notes.length)notes.push('已有译文会保留。安装日中翻译模型后可离线补译。')
 if(needText&&t==='gguf'&&!available('teacher'))notes.push('离线千问需要另行下载。')
 const text=notes.join(' ')
 box.hidden=!text
 box.innerHTML=text?`<span>${esc(text)}</span>${btn('modelsHere',ic('Download')+'离线模型','small')}`:''
}
function checkSetupKits(s,t){
 const key=s==='local'?'voice':t==='local'?'mt':t==='gguf'?'teacher':''
 if(!key||available(key)){
   if(s==='local'&&['local','gguf'].includes(t))checkSetupKits('keep',t)
   return
 }
 if($('#setupDetails'))$('#setupDetails').open=true
 throw Error(kits[key].label+'未就绪，请点「离线模型」查看，或改选其他处理方式。')
}
function kitRow(k){
 const m=kits[k],a=inventory[k]||{}
 const ok=a.installed&&a.complete
 const ready=a.installed?`${a.verified?'已校验':'已安装'}`:a.broken?'需修复':a.partial?'已下载 '+Math.floor(a.partial/m.bytes*100)+'%':'未安装'
 const act=ok?'管理':a.broken?'修复':a.partial?'继续下载':'下载'
 const footer=!a.complete?'缺少配套文件，请重新解压主包':k==='teacher'&&ggufCPU===false?'本机不支持此模型':null
 return `<div class="kitRow"><div class="kitDesc"><b>${m.label}</b><span class="kitState ${ok?'on':''}">${ready}</span>
 <small>${m.name}　·　${kitSize(k)}　·　${m.license}</small><p>${footer||m.info}</p></div>
 ${!footer||ok?btn('kitPick',act,'alt',attrs(k)):''}</div>`
}
const kitHost=()=>$('#kitDock')
function renderStore(message=''){
 const host=kitHost()
 if(!host)return
 const inline=!!$('#setup')
 const needed=basePacks.filter(k=>!inventory[k]?.installed&&inventory[k]?.complete)
 const pill=msg=>`<p class="kitNotice" role="status">${esc(msg)}</p>`
 const bulk=needed.length===2?btn('kitPick','下载前两项 · '+bytesLabel(basePacks.reduce((n,k)=>n+kits[k].bytes,0)),'alt',attrs('both')):''
 const closing=inline?btn('hideStore','返回设置','small'):btn('ai','返回助教','small')
 host.hidden=false
 host.innerHTML=`<div class="split kitTop"><strong>按需安装</strong>${closing}</div>
 <p class="hint">跟唱、罗马音、词典和基础句型已内置。模型保存在「存储位置」下的「离线模型」文件夹。</p>
 ${message?pill(message):''}
 ${!modelRuntime?pill('未找到完整的微软 Visual C++ x64 运行库，可能无法使用本机识别和翻译。')+btn('vcHelp','微软运行库说明','small'):''}
 ${kitRow('voice')}${kitRow('mt')}
 <details class="kitMore" ${inventory.teacher?.installed||inventory.teacher?.partial||$('#textProvider')?.value==='gguf'?'open':''}><summary>更多选项 · 离线大模型</summary>${kitRow('teacher')}</details>
 <div class="tools kitBottom">${btn('verifyPacks',ic('Check')+'校验文件','small')}${btn('folderPacks',ic('FolderOpen')+'打开目录','small')}${bulk}</div>`
}
async function readKits(){
 const answer=await processing(job=>job.ask({op:'check',method:'local'},5,96))
 if(answer){updateCatalog(answer);labelKits();renderStore();kitHost()?.scrollIntoView({block:'nearest'})}
}
async function diagnose(){
 show('离线模型',`<div id="kitDock" hidden></div>`+progressBar()+`<div class="tools"><span class="hint">只检查本机文件，不会自动联网或下载。</span>${btn('close','完成','solid')}</div>`)
 await readKits()
}
async function modelsHere(){
 if($('#setupDetails'))$('#setupDetails').open=true
 await readKits()
}
function hideStore(){
 if(kitHost()){kitHost().hidden=true;kitHost().replaceChildren()}
 $('#setup')?.scrollIntoView({block:'nearest'})
}
function kitPick(_,el){
 const key=el.dataset.n,keys=key==='both'?basePacks:[key]
 const host=kitHost()
 if(!host||!keys.every(k=>Object.hasOwn(kits,k)))return
 const total=keys.reduce((n,k)=>n+kits[k].bytes,0)
 const installed=keys.length===1&&inventory[key]?.installed
 const files=keys.map(k=>`<div class="kitFile">${kits[k].label}　·　${kitSize(k)}<small>离线模型\\${esc(kits[k].path)}</small></div>`).join('')
 const header=`<div class="split kitTop"><strong>${installed?'管理模型':'确认下载'}</strong>${btn('kitBack','返回列表','small')}</div>${files}`
 if(installed){
    host.innerHTML=header+`<p class="hint">移除前会先校验文件。移除后可重新下载，已生成的练习、音频、笔记和收藏会保留。</p>
    <div class="tools">${btn('folderPacks','打开目录','small')}${btn('kitRemove','移除模型','alt',attrs(key))}</div>`
 }else{
    const sources=[...new Set(keys.flatMap(k=>kits[k].source.split('、')))].join('、')
    const partial=keys.some(k=>inventory[k]?.partial)
    const broken=keys.some(k=>inventory[k]?.broken)
    const large=key==='teacher'?'建议至少 8 GB 内存并留足空间。需要 AVX2、BMI2、FMA、F16C，CPU 生成较慢。':''
    host.innerHTML=header+`<p class="hint">由 ${sources} 提供模型文件。会校验 SHA-256，支持断点续传。仅下载公开数据，不上传音频、歌词或密钥。${large}${broken?'原有异常文件会备份。':''}</p>
    <label class="tick confirmKit"><input type="checkbox" id="agreeKit">允许本次联网下载，不开启歌曲联网处理</label>
    <div class="tools">${partial&&keys.length===1?btn('kitClear','清除未完成的下载','small',attrs(key)):''}${btn('kitDownload',ic('Download')+(partial?'继续下载':'开始下载')+' · '+bytesLabel(total),'solid',attrs(key))}</div>`
 }
 host.scrollIntoView({block:'nearest'})
}
function kitBack(){$('.error').textContent='';renderStore();kitHost()?.scrollIntoView({block:'nearest'})}
async function verifyPacks(){
 const keys=Object.keys(kits).filter(k=>inventory[k]?.installed||inventory[k]?.broken)
 if(!keys.length){await readKits();if(!Object.values(inventory).some(x=>x.installed||x.broken))renderStore('还没有安装可选模型。');else await verifyPacks();return}
 const answer=await processing(job=>job.ask({op:'verify',method:'local',packs:keys},5,95))
 if(!answer)return
 updateCatalog(answer);labelKits()
 const bad=keys.filter(k=>!inventory[k]?.verified)
 renderStore(bad.length?bad.map(k=>kits[k].label).join('、')+'校验未通过，请选择修复。':'已安装的模型均通过 SHA-256 校验。')
 kitHost()?.scrollIntoView({block:'nearest'})
}
function askRemove(partial,el){
 const key=el.dataset.n
 if(!Object.hasOwn(kits,key))return
 kitHost().innerHTML=`<div class="kitFile">${kits[key].label}</div><p>${partial?'确定清除这项未完成的下载？下次将从头下载。':'确定移除这个模型？将释放约 '+kitSize(key)+'，原来的练习会保留。'}</p>
 <div class="tools">${btn('kitBack','取消','alt')}${btn(partial?'deletePart':'deleteKit','确认移除','solid',attrs(key))}</div>`
}
async function transfer(el,action){
 const key=el.dataset.n
 const keys=key==='both'?basePacks:[key]
 if(!kitHost()||!keys.every(k=>Object.hasOwn(kits,k)))return
 const download=action==='download'
 if(download&&!$('#agreeKit')?.checked)throw Error('请先确认本次联网下载。')
 const msg=download?'模型已就绪。':'已移除，原有练习不受影响。'
 const params=download?{op:'download',online:true}:{op:'uninstall',confirm:true,partial:action==='partial'}
 let answer,exception
 try{
   answer=await processing(job=>{
     job.kind=download?'download':'uninstall'
     $('#cancelAI').textContent=download?'暂停下载':'移除中'
     if(!download){job.finalizing=true;$('#cancelAI').disabled=true}
     return job.ask({...params,packs:keys,method:'local'},1,99)
   })
 }catch(e){exception=e}
 if(!answer){
   const refreshed=await processing(job=>job.ask({op:'inventory',method:'local'},1,95))
   if(refreshed)updateCatalog(refreshed)
 }else updateCatalog(answer)
 labelKits()
 const setup=$('#setup')
 if(setup){
   const s=$('#speechProvider'),t=$('#textProvider')
   if(available('voice')&&keys.includes('voice')&&download&&s.value==='quick')s.value='local'
   if(available('mt')&&keys.includes('mt')&&download&&t.value==='off')t.value='local'
   if(!available('voice')&&s.value==='local')s.value='quick'
   if(!available('mt')&&t.value==='local'||!available('teacher')&&t.value==='gguf')t.value='off'
   s.dispatchEvent(new Event('change'))
 }
 if(!answer||!setup){
    renderStore(exception?exception.message:answer?msg:'下载已暂停，点「继续下载」即可接着下载。')
    kitHost()?.scrollIntoView({block:'nearest'})
 }else{hideStore();toast(msg)}
}
