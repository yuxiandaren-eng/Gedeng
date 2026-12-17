const actions={
 ...publicActions,
 library,favorites:wordsBook,import:importer,options,about,edit,applyEdit,more,play:togglePlay,focus:toggleFocus,reveal,studyHelp,studySample,showParticles,
 close:closeDlg,mode:sources,echo:()=>switchPractice('echo'),follow:()=>switchPractice('follow'),normal:()=>setPractice('normal'),
 practice:practiceOptions,applyPractice,selectPractice,sync,syncSave,pin:markStart,offset,generate,clearAudio,rate:rates,download,print:printSheet,
 useMusic:()=>useSource('music'),useVoice:()=>useSource('spoken'),usePreview:()=>useSource('preset'),
 replace:()=>$('#replace').click(),translate,
 translation,ai:assistantMenu,modelHelp,localModels,clearText,trySample,realign,runMatch,restoreClock,exchange,copyPrompt,pasteNotes,wordDownload,rebook,
 diagnose,alternate,modelsHere,hideStore,kitPick,kitBack,verifyPacks,
 kitDownload:(_,e)=>transfer(e,'download'),deleteKit:(_,e)=>transfer(e,'remove'),deletePart:(_,e)=>transfer(e,'partial'),
 kitClear:(_,e)=>askRemove(true,e),kitRemove:(_,e)=>askRemove(false,e),folderPacks:()=>native?.postMessage('model-folder'),
 vcHelp:()=>native?.postMessage('runtime-help'),checkLines,checkCurrent:()=>checkLines(true),nudge,listenCheck,goCheck,saveCheck,
 lexicon:()=>saveFile('lexicon.json.gz',bytes(PACK.lex),'application/gzip'),
 removeAsk:()=>show('确认操作',`<p>将清除「${esc(song.title)}」在当前浏览器保存的歌词更改和配套音频。${preset(song.id)?'预置版本会恢复。':'本机曲库将不再显示这首歌。'}磁盘上的原文件不受影响。</p><div class="tools">${btn('close','取消','alt')}${btn('remove','确认清除','solid')}</div>`),
 remove:async()=>{const id=song.id;await save(song,null,true);closeDlg();await selectSong(preset(id)?id:'original')},
 syncPlay:togglePlay,hear:()=>{seekTo(draft[pin].t);if(!playing)play()},
 newRate:n=>{settings.speed=n;put('.prefs',settings);playerButtons();closeDlg()},
 openSong:async(_,el)=>{closeDlg();await selectSong(el.dataset.n)},
 learn:()=>tabTo('learn'),lyrics:()=>tabTo('lyrics'),jump,word:selectToken,bookmark:remember,
 unbookmark:n=>{favorites.splice(n,1);put('.words',favorites);wordsBook();renderLearn()},
 review:async n=>{const t=favorites[n];closeDlg();await selectSong(t.id,t.index);tabTo('learn');const i=current().tokens.findIndex(x=>x.s===t.s);if(i>=0)selectToken(i)},
 loop:toggleRepeat,
 previous:()=>jump(idx-1),next:()=>jump(idx+1),replay:()=>{jump(idx);if(!playing)play()},
 reading:()=>setReading((settings.reading+1)%3),setReading,meaning:()=>{settings.zh=!settings.zh;refreshPrefs()},
 mute:()=>{mute=!mute;if(settings.vol===0){mute=false;settings.vol=.8}playerButtons()}
}
for(const x of $$('i[data-icon]'))x.outerHTML=ic(x.dataset.icon)
for(const x of $$('nav button'))if(!x.title)x.title=x.innerText.trim()
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-do]')
 if(!button||busy||loading||!song)return
 const {do:key,n}=button.dataset
 try{await actions[key](Number(n),button)}catch(e){error(e)}
})
document.addEventListener('keydown',e=>{
 if(busy||!song||loading)return
 if(modal.open){
  if(draft&&e.key!=='Escape'&&e.target.tagName!=='SELECT'){
   if(e.key===' '){e.preventDefault();togglePlay()}
   else if(e.key==='Enter'){e.preventDefault();try{markStart()}catch(e){error(e)}}
  }
  return
 }
 if(e.ctrlKey&&e.key.toLowerCase()==='o'){e.preventDefault();importer();return}
 if(e.altKey||e.ctrlKey||e.metaKey)return
 const key=({' ':'play',arrowleft:'previous',arrowright:'next',l:'loop',e:'echo',g:'follow',r:'replay',f:'focus'})[e.key.toLowerCase()]
 if(key){e.preventDefault();if(!e.repeat||key==='previous'||key==='next')actions[key]()}
 if(e.key==='Escape'&&document.body.classList.contains('focus'))toggleFocus()
})
modal.addEventListener('cancel',e=>{e.preventDefault();if(taskNow)cancelWork();else closeDlg()})
modal.addEventListener('click',e=>{if(e.target===modal&&!$('#inputText')&&!$('#jpEdit')&&!$('#setup')&&!$('#checkEditor')&&!$('#answer')&&!draft)closeDlg()})
seek.oninput=()=>seekTo(+seek.value)
$('#volume').oninput=e=>{mute=false;settings.vol=+e.target.value;playerButtons();put('.prefs',settings)}
$('#replace').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)attach(f)}
function fileGlow(on){for(const box of $$('.drop'))box.classList.toggle('drag',on);document.body.classList.toggle('dropReady',on&&!modal.open)}
window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();fileGlow(true)}})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)fileGlow(false)})
window.addEventListener('drop',async e=>{
 e.preventDefault()
 fileGlow(false)
 if(busy||!song||!e.dataTransfer.files.length||modal.open&&!$('#inputText'))return
 if(!modal.open)importer()
 try{await acceptFiles(e.dataTransfer.files)}catch(e){error(e)}
})
window.addEventListener('resize',()=>{if(song){fit();waveSetup(song.peaks)}})
async function init(){
 const ready=inventoryAtLaunch()
 try{for(const item of await dbRead('lessons')||[])records.set(item.id,item)}catch{toast('未能读取本机曲库。')}
 await ready
 const last=get('.last','original')
 await selectSong(preset(last)||records.has(last)?last:'original')
}
openWithConsent()
