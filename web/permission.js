const consentKey='.community-license'
function licenseText(){
 return `<details><summary>歌灯非商业协作许可 · 1.0</summary><pre>${esc(PACK.terms)}</pre></details>
 <details><summary>数据与联网说明</summary><pre>${esc(PACK.privacy)}</pre></details>`
}
function licenseView(){
 const cons=get(consentKey,{})
 show('使用许可与隐私',`<p class="hint">歌灯 2.2.1-dev 非官方构建 · 禁止商用<br>${cons?.version===PACK.revision&&Number.isFinite(cons?.time)?'本机确认时间　'+esc(new Date(cons.time).toLocaleString('zh-CN')):'本次确认未持久保存'}</p>
 <div class="termsRead">${licenseText()}</div><div class="tools">${btn('lexicon','导出开放词典','alt')}${btn('about','查看组件来源','alt')}</div>`)
}
function openWithConsent(){
 const previous=get(consentKey,null)
 if(previous?.version===PACK.revision&&Number.isFinite(previous.time)){init().catch(error);return}
 const el=document.createElement('dialog')
 el.id='welcomeFree'
 el.setAttribute('aria-labelledby','welcomeTitle')
 el.innerHTML=`<div class="welcomeInner">
 <div class="freeTag">歌灯　 /　非官方构建　2.2.1-dev</div>
 <h2 id="welcomeTitle">先听一句，再跟着唱。</h2>
 <p class="freeIntro">导入日语音频和词本，也可以先用自带的《数灯》熟悉跟练。</p>
 <div class="freeScope"><strong>允许署名免费改版 · 禁止商用</strong>
 <p>基于 yuxiandaren-eng/Gedeng。可编译、改进并免费分享。分发须保留署名和许可，标明非官方版本、发布者与改动。第三方组件适用各自许可。</p></div>
 <p class="freeInfo">曲库保存在本机。离线模型按需下载。在线分析默认关闭，另行确认后才会提交内容，第三方服务可能收费。</p>
 <div class="termsRead">${licenseText()}</div>
 <button id="freeLex" type="button">导出开放日中词典 · CC BY-SA 4.0</button>
 <label class="freeAgree"><input id="freeCheck" type="checkbox"><span>我已阅读并同意《歌灯非商业协作许可》，已了解数据与联网说明。</span></label>
 <div class="freeButtons"><button id="decline" type="button" class="alt">不同意并退出</button><button id="consent" type="button" class="solid" disabled>进入歌灯</button></div></div>`
 document.body.append(el)
 el.addEventListener('cancel',e=>e.preventDefault())
 const yes=$('#consent'),tick=$('#freeCheck')
 $('#freeLex').onclick=()=>actions.lexicon()
 tick.onchange=()=>{yes.disabled=!tick.checked}
 $('#decline').onclick=()=>{if(native)native.postMessage('license-decline');else{el.innerHTML='<p>已退出本次试用，可关闭页面。</p>'}}
 yes.onclick=()=>{
  if(!tick.checked||yes.disabled)return
  yes.disabled=true
  put(consentKey,{version:PACK.revision,time:Date.now()})
  el.close();el.remove();init().catch(error)
 }
 el.showModal();el.scrollTop=0
}
