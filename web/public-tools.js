function stylePreview(){
 return `<details class="stylePreview"><summary>看译文示例 · 无需联网</summary><p lang="ja">風が吹いたら　名前を呼んで</p><div><b>白话直译</b>要是起风了，就叫我的名字。</div><div><b>文艺意译</b>等风起时，唤一声我的名字。</div><small>选自歌灯原创练习《数灯》。仅供对比两种译文风格。</small></details>`
}
function chooseTranslation(){
 const have=song.lines.some(l=>l.alternate)
 show('选择译文',`<p class="hint">练习、歌词、打印和 LRC 导出使用同一版中文。没有该版本的句子会回到已有中文。</p>`+
 item('setVersion','BookOpen',have?'原有中文':'原有中文 / 直译','保留导入时或第一次生成的中文','0',!song.preferPoem&&!song.preferAlternate)+
 (have?item('setVersion','Languages','白话直译','尽量逐句对应，方便核对词义','1',!song.preferPoem&&song.preferAlternate):'')+
 item('setVersion','Sparkles','文艺意译','兼顾画面和语气，可在笔记区对照直译','2',song.preferPoem))
}
async function setVersion(n){
 song.preferPoem=n===2;song.preferAlternate=n===1
 settings.zh=true
 closeDlg();refreshPrefs()
 if(await save())toast('已切换中文译文')
}
async function dataPlace(action='info'){
 if(typeof action!=='string')action='info'
 show('存储位置',`<div id="dataInfo" class="hint">正在检查本机目录…</div>${progressBar()}`)
 const v=await processing(job=>job.ask({op:'storage',action,method:'local',confirm:action==='plan'},0,98))
 if(!v)return
 const size=n=>n<1e6?Math.ceil(n/1000)+' KB':bytesLabel(n)
 $('#dataInfo').innerHTML=`<strong>当前数据文件夹</strong><p class="dataPath">${esc(v.path)}</p>
 <div class="stats">${[['曲库和音频',v.library],['离线模型',v.weights],['其他数据和缓存',Math.max(0,v.web-v.library)],['磁盘可用',v.free]].map(([k,n])=>`<div><span>${k}</span><b>${size(n)}</b></div>`).join('')}</div>
 ${v.pending?`<div class="gptStatus">重启后将复制并校验数据到<p class="dataPath">${esc(v.pending)}</p>核验后才会切换，原目录会保留。${btn('cancelMove','撤销本次迁移','small')}</div>`:''}
 ${v.previous?`<p>上一次迁移的备份目录</p><p class="dataPath">${esc(v.previous)}</p>`:''}
 <p>选择一个本机文件夹，歌灯将在其中建立专用目录。下次启动时复制曲库、设置和模型，并重新建立缓存。原目录留作备份。</p>
 <p>位置记录由当前 Windows 账号在系统盘单独保存。请勿把数据目录发给别人。</p>
 <div class="tools">${btn('dataOpen','打开文件夹','alt')}${btn('dataChoose','更换存储位置','solid')}</div>`
}
native?.addEventListener('message',ev=>{
 if(ev.data?.type==='libraryChosen'&&$('#dataInfo')&&!busy)dataPlace('plan').catch(error)
})
const publicActions={
 chooseTranslation,setVersion,dataPlace,licenseView,openGPTSite:()=>native?.postMessage('open-chat-website'),
 cancelMove:()=>dataPlace('cancel'),dataOpen:()=>native?.postMessage('data-folder'),dataChoose:()=>native?.postMessage('data-choose'),
 takeSuggestion:()=>{const t=song.lines[verification.ix]?.suggestion;if(t){$('#checkJP').value=t.jp;$('#checkJP').focus()}},
 restoreDraft:()=>{const t=song.lines[verification.ix]?.heardJP;if(t){$('#checkJP').value=t;$('#checkJP').focus()}}
}
