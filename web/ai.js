// Shared import and per-course model setup. Credentials exist only in the open
// dialog. Local providers are explicitly selected and limited to loopback.
const providers={
 local:['内置翻译',''],gguf:['离线千问',''],off:['不补译',''],qwen:['千问翻译','qwen-mt-flash'],tutor:['千问','qwen-plus'],
 deepseek:['DeepSeek','deepseek-flash'],openai:['OpenAI','gpt-5.4-mini'],ollama:['Ollama',''],lmstudio:['LM Studio','']
}
const providerName=k=>providers[k]?.[0]||'本机'
const isRemote=k=>['qwen','tutor','deepseek','openai'].includes(k)
const isTutor=k=>['gguf','tutor','deepseek','openai','ollama','lmstudio'].includes(k)
const isLoopback=k=>k==='ollama'||k==='lmstudio'
function setupPanel(scope,keep=false){
 const speech=scope!=='text',text=scope!=='speech'
 return `<div id="setup" data-scope="${scope}">
 <div class="linkbar"><span>${ic('HardDrive')}<b id="linkStatus">本机处理</b></span>
 <label class="switchLabel" ${text?'':'hidden'}><input id="cloudSwitch" type="checkbox" role="switch"><i></i>允许本次联网</label></div>
 <div class="serviceGrid">
 <label ${speech?'':'hidden'}>日语识别与对时<select id="speechProvider">${keep?'<option value="keep">沿用现有时间</option>':''}<option value="local">本机 AI · 自动对时 / 听写</option><option value="quick">快速估时 · 需要词本</option></select></label>
 <label ${text?'':'hidden'}>翻译与讲解<select id="textProvider">
 <option value="local">本机翻译 · 补空白</option><option value="off">${scope==='text'?'请选择翻译方式':'保留原文 · 不补译'}</option>
 <option value="gguf">离线千问 · 需助教包</option><option value="ollama">本地大模型 · Ollama</option><option value="lmstudio">本地大模型 · LM Studio</option></select></label>
 <label id="scopeBox" hidden>讲解范围<select id="part"><option value="one">当前这一句</option><option value="five">从当前句起，最多 5 句</option><option value="all">整首歌曲</option></select></label>
 </div>
 <label class="tick" id="voiceRow" ${speech?'':'hidden'}><input type="checkbox" id="vocals" checked>减弱立体声两侧伴奏，仅用于分析</label>
 <div class="modelInfo" id="packHint" hidden><span class="hint">选装模型约 2.50 GB。由本机 CPU 生成，速度较慢，可先试一句。</span></div>
 <div class="serviceGrid modelFields">
 <div id="modelBox" hidden><label class="modelCaption" for="modelName">模型名</label><div class="modelBox"><input id="modelName" maxlength="160" autocomplete="off" list="localPick" placeholder="输入完整模型名"><datalist id="localPick"></datalist>${btn('localModels','读取本机列表','alt','id="fetchLocal" hidden')}</div>
 <span class="hint" id="modelHelp"></span></div>
 <div id="textKeyBox" hidden>
 <label><span id="serviceName"></span> API Key<input id="textKey" type="password" autocomplete="off" maxlength="512" placeholder="密钥不保存，切换服务时清空"></label>
 <label id="workspaceBox" hidden>北京业务空间 ID<input id="workspace" maxlength="62" autocomplete="off" placeholder="使用旧版通用域名可留空"></label>
 </div>
 </div>
 <div id="enhanceBox" hidden>
 <label class="tick"><input type="checkbox" id="artistic">同时生成文艺意译，保留白话直译</label>
 <label class="tick" id="proofRow"><input type="checkbox" id="proof" checked>听写稿请模型标出疑似错词，待我复听确认</label>
 <p class="hint">模型只根据文字给出建议。歌灯用音频对时，时间修改由你确认。</p></div>
 <div class="terms" id="terms" hidden><strong>歌灯不收费</strong>　<span id="fees">服务商可能按用量从你的 API 账户扣费。</span><div id="shareInfo"></div><label class="tick"><input type="checkbox" id="agree"><span id="agreeText">我有权处理这些内容，同意本次发送并知悉可能的服务商费用</span></label></div>
 <div class="hint modelInfo" id="intent"></div>
 ${scope==='import'?'':'<div class="kitOffer" id="kitOffer" hidden></div>'}
 <div id="kitDock" hidden></div>
 </div>`
}
function disclosure(speechEnabled,textEnabled,rows=null){
 const m=$('#textProvider').value
 const text=textEnabled&&isRemote(m)
 const online=text,cloud=$('#cloudSwitch').checked
 $('#linkStatus').textContent=online?'使用自己的 API 账户':textEnabled&&isLoopback(m)?'只连接本机服务':cloud?'可选联网服务':'本机处理'
 $('#setup').classList.toggle('remote',online)
 $('#textKeyBox').hidden=!text
 $('#workspaceBox').hidden=!['tutor','qwen'].includes(m)
 $('#serviceName').textContent=providerName(m)
 $('#terms').hidden=!online
 if($('#fees'))$('#fees').textContent='服务商可能按用量从你的 API 账户扣费。'
 if($('#agreeText'))$('#agreeText').textContent='我有权处理这些内容，同意本次发送并知悉可能的服务商费用'
 const unit=$('#setup').dataset.scope==='text'?$('#part').value:'all'
 const portion=unit==='one'?'当前一句及前后各最多两句':unit==='five'?'所选至多五句及前后各最多两句':'整首日文原文及上下句'
 const source=rows||($('#setup').dataset.scope==='text'?song.lines:null)
 let volume=''
 if(text&&source?.length){
  const count=m==='qwen'?new Set(source.filter(l=>!l.zh).map(l=>l.jp)).size:noteRange(source,unit).selected.length
  const calls=m==='qwen'?count:Math.ceil(count/10)
  volume=count?'预计处理 '+count+' 句，约 '+calls+' 次文字请求。':'没有待补译的原句，不会提交。'
 }else if(text)volume='听写后将整首分批提交。若想控制用量，可先不补译，生成后再试单句。'
 $('#shareInfo').textContent=[
  text?(m==='qwen'?'千问只收到缺少译文的原文。':providerName(m)+' 会收到'+portion+'。'):'',
  volume,text?'音频留在本机。':'','密钥不保存。取消无法撤回已提交的请求。'].filter(Boolean).join(' ')
}
function bindSetup(){
 initKits()
 const box=$('#setup'),scope=box.dataset.scope,speech=$('#speechProvider'),text=$('#textProvider')
 const cloud=$('#cloudSwitch'),agree=$('#agree')
 const refresh=(changed='')=>{
  agree.checked=false
  if(changed==='switch'){
   const resetAudio=isRemote(speech.value),resetText=isRemote(text.value)
   for(const el of $$('#setup option[data-online]'))el.remove()
   if(resetAudio&&!available('voice'))speech.value=speech.querySelector('[value=keep]')?'keep':'quick'
   if(resetText&&!available('mt'))text.value='off'
   if(cloud.checked){
    for(const [where,key,title] of [[text,'tutor','千问 · 直译与讲解'],[text,'deepseek','DeepSeek · 直译与讲解'],[text,'openai','OpenAI GPT · 自备 API Key'],[text,'qwen','千问翻译 · 补空白']]){
     const option=new Option(title,key);option.dataset.online='1';where.add(option)
    }
   }
  }
  const a=speech.value,m=text.value,loop=isLoopback(m),sendsText=isRemote(m)
  if(changed==='text'||changed==='switch'||changed===''){
    $('#modelName').value=providers[m]?.[1]||''
    $('#localPick').innerHTML=''
    $('#textKey').value='';$('#workspace').value=''
  }
  const range=scope==='text'&&isTutor(m)?noteRange(song.lines,$('#part').value):null
  const extra=['tutor','deepseek','openai','ollama','lmstudio'].includes(m)
  $('#enhanceBox').hidden=!extra
  $('#proofRow').hidden=scope==='text'&&!['heard','cloud-speech'].includes(song.origin||song.kind)
  const locked=!!range?.locked&&!(extra&&$('#artistic').checked)
  const nothingToFill=scope==='text'&&m==='qwen'&&song.lines.every(l=>l.zh)
  $('#voiceRow').hidden=scope==='text'||a!=='local'
  $('#modelBox').hidden=locked||!isTutor(m)||m==='gguf'
  $('#packHint').hidden=locked||m!=='gguf'
  $('#scopeBox').hidden=scope!=='text'||!isTutor(m)
  $('#modelName').placeholder=loop?'已安装的本地模型名':'输入服务支持的模型名'
  $('#fetchLocal').hidden=!loop
  $('#modelHelp').textContent=loop?`请先启动 ${providerName(m)} 的本地服务（端口 ${m==='ollama'?'11434':'1234'}）。只选择已下载的离线模型。`:'可改成同一服务中支持结构化输出的对话模型。'
  disclosure(scope!=='text',scope!=='speech'&&(!locked)&&!nothingToFill)
  const what=[]
  if(scope!=='text'&&a==='quick')what.push('按字数和停顿估算，精度有限。')
  if(scope!=='speech')what.push(isTutor(m)?'结合前后句生成中文直译和讲解，已有译文与自编笔记保留供对照。':m==='off'?(scope==='text'?'想联网翻译，请打开右上角的开关，再选择平台。也可以手动对接聊天助手。':'只使用已有译文，保留离线注音、查词和句型。'):'只补缺少的中文。罗马音、词义和基础句型来自本机词库与规则。')
  if(cloud.checked&&!sendsText)what.push('请在上方选择联网服务。')
  if(locked){
   $('#linkStatus').textContent='无需提交'
   $('#intent').textContent='所选直译和助教笔记均已手动校对，不会调用模型。要重新生成，请先在编辑中清空需要替换的内容。'
  }else if(nothingToFill){
   $('#linkStatus').textContent='无需提交'
   $('#intent').textContent='这首歌的中文已完整，不会提交。要增加直译对照，请改选「直译与讲解」。'
  }else{
   if(range?.revised)what.push('所选范围有 '+range.revised+' 句已手动校对，改过的部分会保留。')
   $('#intent').textContent=what.join('')
  }
  if(scope==='import')preview()
  else setupHints(scope!=='text',scope!=='speech'&&!locked&&!nothingToFill)
  if(scope==='text'){
    const canStart=m!=='off'&&(m!=='local'||available('mt'))&&(m!=='gguf'||available('teacher'))
    $('#mt').textContent=locked?'编辑当前句':nothingToFill?'选择其他方式':canStart?'开始生成':m==='off'?'选择翻译方式':'查看离线模型'
    $('#mt').hidden=false
  }
 }
 cloud.onchange=()=>refresh('switch')
 speech.onchange=()=>refresh('speech')
 text.onchange=()=>refresh('text')
 $('#part').onchange=()=>refresh('part')
 $('#artistic').onchange=()=>refresh('style')
 $('#proof').onchange=()=>refresh('proof')
 for(const id of ['modelName','textKey','workspace'])$('#'+id).oninput=()=>agree.checked=false
 refresh()
}
function readOptions({needSpeech=false,needText=false}={}){
 const speech=needSpeech?$('#speechProvider').value:'keep'
 const text=needText?$('#textProvider').value:'off'
 checkSetupKits(speech,text)
 const model=$('#modelName').value.trim()
 const workspace=$('#workspace').value.trim()
 const online=$('#cloudSwitch').checked&&$('#agree').checked
 const textKey=$('#textKey').value.trim()
 const fail=(msg,where)=>{
  const box=$('#setupDetails')
  if(box)box.open=true
  $('#'+where)?.focus()
  throw Error(msg)
 }
 const keyOK=s=>/^[!-~]{6,512}$/.test(s)
 if(isRemote(text)&&!keyOK(textKey))fail('请填写所选服务的密钥，或改回本机翻译。','textKey')
 if(['tutor','qwen'].includes(text)&&workspace&&!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}$/.test(workspace))fail('请填写北京地域的业务空间 ID，不要填入网址。','workspace')
 if(isTutor(text)&&text!=='gguf'&&!/^[-0-9a-zA-Z._:/@+]{1,160}$/.test(model))fail('请填写完整模型名，或点击读取本机列表。','modelName')
 if((isRemote(speech)||isRemote(text))&&!online)fail('请先确认本次将发送的内容，或关闭联网。','agree')
 const part=$('#setup').dataset.scope==='text'&&isTutor(text)?$('#part').value:'all'
 return {speech,text,part,vocals:$('#vocals').checked,model,workspace,online,textKey,proof:!$('#enhanceBox').hidden&&$('#proof').checked,artistic:!$('#enhanceBox').hidden&&$('#artistic').checked}
}
async function localModels(){
 const method=$('#textProvider').value
 if(!isLoopback(method))return
 const answer=await processing(async job=>{
   job.progress(10,'检查本机服务')
   return job.ask({op:'models',method},15,90)
 })
 if(!answer)return
 $('#localPick').innerHTML=answer.models.map(v=>`<option value="${esc(v)}"></option>`).join('')
 if(!answer.models.includes($('#modelName').value))$('#modelName').value=answer.models[0]
 $('#modelHelp').textContent=`已找到 ${answer.models.length} 个模型。可从输入框右侧列表切换。`
}
function statusMessage(item,persisted,warn=''){
 if(!persisted)return '本机保存失败，当前练习仍可使用，请导出备份。'
 const n=issues(item).length
 if(warn)return '练习已保留。'+warn
 if(item.kind==='estimated')return '已快速估时。需要更精确的时间时，点「AI 助教」重新对时。'
 if(n)return `已生成练习，建议重点检查 ${n} 句。`
 if(['heard','cloud-speech'].includes(item.kind))return '听写初稿已生成，可点歌名下的「校对」边听边改。'
 return '练习已保存到本机'
}
async function announce(result,openAt,keep=false){
 if(!result)return
 const {item,persisted,warn}=result
 closeDlg()
 if(!keep)tabTo('learn')
 await selectSong(item.id,openAt,keep)
 const message=statusMessage(item,persisted,warn)
 const unsure=item.lines.filter(l=>l.why).length
 if(warn)show('已保留练习',`<p>${esc(message)}</p><p class="hint">可以从「AI 助教」继续补译，无需重新识别歌曲。</p><div class="tools">${btn('translation','补译与讲解','alt')}${btn('close','先开始练习','solid')}</div>`)
 else if(!keep&&item.kind==='heard'&&unsure>=2&&unsure*2>=item.lines.length)
  show('这段歌声不太好辨认',`<p>听写出的 ${item.lines.length} 句中有 ${unsure} 句需要复核。${persisted?'初稿已保存。':'初稿暂未保存，请先导出备份。'}</p>
   <p class="hint">如果手里有日文原词，直接贴上整份词本即可重新对时，不需要逐句打点。也可以先对照原声校对听写。</p>
   <div class="tools">${btn('checkLines','边听边校对','alt')}${btn('rebook','配原词重新对时','solid')}</div>`)
 else toast(message)
}
function assistantMenu(){
 const n=issues(song).length
 const kind=kindLabel(song),missing=song.lines.filter(l=>!l.zh).length
 show('AI 助教',`<div class="assistantHead"><div class="aiEmblem">${ic('Sparkles')}</div><div><strong>${esc(song.title)}</strong><small>${esc(kind)}　·　${song.lines.length} 句　·　${missing?'待补译 '+missing+' 句':'已配中文'}</small></div></div>`+
 item('translation','Languages','补译与讲解','选用本机翻译，或接入本地、在线大模型')+
 item('diagnose','HardDrive','离线模型','按需下载、校验或移除模型')+
 (song.lines.some(l=>l.lyric)?item('chooseTranslation','Layers','选择译文','原有中文、白话直译和文艺意译，可随时切换'):song.lines.some(l=>l.alternate)?item('alternate','Layers',song.preferAlternate?'切换到原译文':'切换到直译','当前句、歌词列表、打印和导出一起切换，保留两版译文'):'')+
 item('checkLines','ListMusic',n?`重点校对 ${n} 句`:'逐句校对','对照时间试听，修改原词和中文')+
 (hasLocalSong()?item('rebook','BookOpen','配新词本生成副本','直接使用这首歌的音频，原练习保留'):'')+
 (hasLocalSong()?item('realign','AudioLines','AI 重新对时','保留原词、译文和笔记，重新匹配本机音频'):silent(song)?item('replace','FileAudio2','配上音频','上传歌曲后可直接对时'):'')+
 (song.backup?item('restoreClock','RotateCcw','恢复上次对时前的时间','保留后来修改的歌词和笔记'):'')+
 item('exchange','Files','ChatGPT 网页与手动导入','复制提问，粘回译文与校对建议 · 无需 API Key')+
 `<p class="hint">联网默认关闭。听写和机器翻译是学习初稿，遇到连读、反复或人声较弱时，建议结合原音检查。</p>`+item('modelHelp','Info','如何接入模型','本机、联网和免密钥方式的区别'))
}
function hasLocalSong(){return !!song.fileName&&!silent(song)}
async function rebook(){
 if(!hasLocalSong())throw Error('本机曲库中没有这首歌的音频。')
 const ref=song,marker=$('#dialogTitle').textContent
 const file=media.get(ref.id)||await dbRead('files',ref.id)
 if(!modal.open||song!==ref||$('#dialogTitle').textContent!==marker)return
 if(!file)throw Error('未找到本机音频。请通过导入歌曲重新选择。')
 importer()
 loadAudio(file)
 $('#inputTitle').value=(ref.title+' · 对词版').slice(0,100)
 $('#inputText').placeholder='本次沿用当前歌曲的音频。请粘贴或选择新的词本，原练习保持不变。'
 $('#inputText').dataset.needsBook='yes'
 $('#dialogTitle').textContent='用新词本生成副本'
 $('#inputText').focus()
 preview()
}
function modelHelp(){
 show('模型接入说明',`<h3>直接使用</h3><p class="hint">直接导入音频和双语词本就能练习。注音、查词和快速估时已内置。到「离线模型」选装听写与对时或日中翻译，下载完成即可断网使用。语言模型用于理解文字。</p>
 <h3>不使用 API 的离线千问</h3><p class="hint">在「离线模型」展开更多选项，按需下载约 2.50 GB 的千问模型。选「离线千问」即可在本机生成日文直译和讲解，可先试当前一句。</p>
 <h3>调用本机大模型</h3><p class="hint">在电脑上启动 Ollama 或 LM Studio，下载并加载支持日中双语的本地对话模型。进入「补译与讲解」，在下拉菜单中选服务，点击「读取本机列表」。只连接 127.0.0.1，模型服务请设为离线模式。</p>
 <h3>用自己的 API Key 联网</h3><p class="hint">打开「允许本次联网」，选择千问、DeepSeek 或 OpenAI GPT，填入相应平台的密钥和可用模型名。千问使用北京地域，可填业务空间 ID。音频只在本机处理，发送前请确认文字内容。歌灯不收费，第三方服务商可能从你的 API 账户扣费。密钥只用于这次请求，不存到曲库。</p>
 <h3>只用网页版聊天</h3><p class="hint">用「手动对接聊天助手」复制一批原句和提问，粘贴到你选的聊天工具，再把回答粘回。无需向歌灯提供登录信息或密钥。请先确认内容授权和对方的隐私条款。</p>
 <div class="tools">${btn('ai','返回','alt')}${btn('translation','选择模型','solid')}</div>`)
}
function translation(){
 const missing=song.lines.filter(l=>!l.zh).length
 show('补译与讲解',`<p class="hint" id="introHint">${missing?'缺少 '+missing+' 句译文，日中翻译只补空白。':'已有完整中文，选择大模型可增加直译对照和讲解。'}</p>`+setupPanel('text')+progressBar()+
 `<div class="tools aiButtons">${btn('exchange','免密钥手动对接','small')}${btn('translate',ic('Sparkles')+'开始生成','solid','id="mt"')}</div>`)
 bindSetup()
}
async function translate(){
 const method=$('#textProvider').value
 if(isTutor(method)&&noteRange(song.lines,$('#part').value).locked&&!(!$('#enhanceBox').hidden&&$('#artistic').checked))return edit()
 if(method==='off'||method==='qwen'&&song.lines.every(l=>l.zh)){
   const pick=$('#textProvider')
   pick.focus()
   if(pick.showPicker)try{pick.showPicker()}catch{}
   return
 }
 if(method==='local'&&!available('mt')||method==='gguf'&&!available('teacher'))return modelsHere()
 const opts=readOptions({needText:true})
 if(!isTutor(opts.text)&&song.lines.every(l=>l.zh))throw Error('这首歌的中文已完整保留。要增加直译对照，请改选大模型。')
 const answer=await processing(async job=>{
  const item=structuredClone(song)
  const heard=['heard','cloud-speech'].includes(item.origin||item.kind)
  const warn=await enrich(item.lines,{...opts,onlyText:true,heard},job,3,96)
  if(opts.artistic||isTutor(opts.text)&&!warn){
   item.preferPoem=opts.artistic&&item.lines.some(l=>l.lyric)
   item.preferAlternate=true
   if(!settings.zh){settings.zh=true;put('.prefs',settings)}
  }
  job.commit()
  return {item,warn,persisted:await save(item)}
 })
 await announce(answer,idx,true)
}
async function alternate(){
 song.preferPoem=false
 song.preferAlternate=!song.preferAlternate
 if(!settings.zh)settings.zh=true
 closeDlg()
 refreshPrefs()
 if(await save())toast(song.preferAlternate?'有直译的句子优先显示直译':'已切回原译文')
}
