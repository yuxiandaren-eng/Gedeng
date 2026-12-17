function item(action,icon,title,detail='',n='',on=false){
 return btn(action,ic(icon)+`<span><strong>${esc(title)}</strong><small>${esc(detail)}</small></span>`+`<span class="push">${ic(on?'Check':'ChevronRight')}</span>`,'item'+(on?' active':''),attrs(n))
}
function library(){
 show('我的曲库',collection().map(s=>item('openSong',s.id==='original'?'AudioLines':'Music2',s.title,[s.artist,s.lines.length+' 句',kindLabel(s)].filter(Boolean).join('  ·  '),s.id,s.id===song.id)).join('')+`<div class="tools"><span class="hint">本机曲库  ·  Ctrl + O 导入</span>${btn('import',ic('Plus')+'导入歌曲','solid')}</div>`)
}
function wordsBook(){
 const pages=collection()
 show('生词本',favorites.length?`<div class="hint">点击词语，回到收藏它的那一句。</div>`+favorites.map((t,i)=>{
  const exists=pages.some(p=>p.id===t.id)
  return `<div class="stack">${btn('review',`<span><strong lang="ja">${esc(t.s)}</strong>　${esc(t.r)}　${esc(t.g)}<small>${esc(t.title)} · ${esc(t.line)}</small></span>`,'item',attrs(i)+(exists?'':' disabled'))}${btn('unbookmark',ic('BookmarkMinus'),'icon',attrs(i)+' title="取消收藏"')}</div>`
 }).join(''):'<p class="hint">点词语旁的书签，把想多练几遍的词放在这里。收藏时会一起保存例句，方便随时回听。</p>'+btn('close','回到练习','solid'))
}
function remember(i){
 const t=current().tokens[i]
 if(isFav(t))favorites=favorites.filter(x=>!(x.s===t.s&&x.k===t.k&&x.g===t.g))
 else {
  favorites.unshift({...t,id:song.id,index:idx,title:song.title,line:current().jp})
  toast(settings.mask!==false?'已收藏。开启接唱，轮到你时这个词会被遮住。':'已加入生词本')
 }
 put('.words',favorites);renderLearn()
}
function sources(){
 const id=song.id
 show('练习音频',`<div class="hint">${esc(song.fileName||song.title)}  ·  ${kindLabel(song)}</div>`+
 (id==='original'?item('useMusic','Piano','原创伴奏','40 秒 · 电钢琴、拨弦与轻鼓，按旋律逐词跟唱','',song.kind==='music'):'')+
 (PACK.spoken[id]?item('useVoice','AudioLines','日语朗读','合成语音逐句示范发音，不含原唱','',song.kind==='spoken'):'')+
 item('replace','FolderOpen',song.fileName?'更换本地音频':'选择本地音频',song.fileName?'替换当前曲目的音频，重新匹配时间轴':'支持 MP3、WAV、M4A 等浏览器可播放格式')+
 (id!=='original'&&preset(id)?item('usePreview','FileMusic','原曲时间轴','无声预览，适合对照你自己的录音','',song.kind==='preset'):'')+
 '<p class="hint">切换音频会重置时间校准，并替换这首歌原先保存的本地音频。原文件不受影响。</p>')
}
async function useSource(kind){
 if(song.kind===kind){closeDlg();return}
 builtinAudio(song,kind);await save(song,null);closeDlg();await selectSong(song.id,idx,true)
}
function altField(l){
 return (l.alternate?`<label>直译对照${song.preferAlternate&&!song.preferPoem?' · 当前显示':''}<input id="altEdit" value="${esc(l.alternate)}" maxlength="260" placeholder="留空可移除直译对照"></label>`:'')+
 (l.lyric?`<label>文艺意译${song.preferPoem?' · 当前显示':''}<input id="poemEdit" value="${esc(l.lyric)}" maxlength="260" placeholder="留空可移除意译"></label>`:'')
}
function applyTranslation(l,zh){
 const alt=$('#altEdit')?.value.trim()||''
 if($('#poemEdit')){
  const poem=$('#poemEdit').value.trim()
  if(!poem){delete l.lyric;delete l.lyricBy}
  else if(poem!==l.lyric){l.lyric=poem;l.lyricBy='个人校对'}
 }
 if(l.zh!==zh){delete l.translatedBy;delete l.textIssue}
 if(alt&&zh&&alt!==zh){
  if(alt!==l.alternate){l.alternateBy='个人校对';delete l.textIssue}
  l.alternate=alt
 }else{
  if(!zh&&alt&&alt===l.alternate)l.translatedBy=l.alternateBy
  delete l.alternate;delete l.alternateBy
 }
 l.zh=zh||alt
}
function edit(){
 const l=current()
 show('编辑第 '+(idx+1)+' 句',`<label>日文原句<input id="jpEdit" value="${esc(l.jp)}" maxlength="100"></label><label>中文译文<input id="zhEdit" maxlength="260" value="${esc(l.zh)}"></label>
 <div id="edWords">${altField(l)}
 ${l.tutor?`<details class="tutorEdit"><summary>修订助教笔记</summary>
 <label>词组或句型<input id="tutorPhrase" value="${esc(l.tutor.grammar[0])}" maxlength="80"></label>
 <label>助教讲解<textarea id="tutorDetails" maxlength="280" placeholder="留空可移除本句助教笔记">${esc(l.tutor.grammar[1])}</textarea></label>
 <label>跟唱提示<input id="tutorTip" value="${esc(l.tutor.grammar[2])}" maxlength="130"></label></details>`:''}
 <h3>逐词读音和释义</h3>
 <div class="editrow muted"><span>原文</span><span>罗马音</span><span>假名</span><span>中文</span></div>
 ${l.tokens.map((t,i)=>t.s.trim()?`<div class="editrow"><span>${esc(t.s)}</span>`+['r','k','g'].map(k=>`<input class="ted" data-i="${i}" data-k="${k}" aria-label="${esc(t.s)} ${k}" value="${esc(t[k])}" maxlength="${k==='g'?80:48}">`).join('')+'</div>':'').join('')}
 <label>句型<input id="rule" value="${esc(l.grammar[0])}" maxlength="80"></label>
 <label>讲解<textarea id="detail" maxlength="360">${esc(l.grammar[1])}</textarea></label>
 <label>例句或提示<input id="sample" value="${esc(l.grammar[2])}" maxlength="250"></label></div>
 <div class="tools"><span class="hint" id="editHint">仅修改当前一句。</span>${btn('applyEdit','保存本句','solid')}</div>`)
 $('#jpEdit').oninput=()=>{const changed=$('#jpEdit').value.trim()!==l.jp;$('#edWords').hidden=changed;$('#editHint').textContent=changed?'日文有改动，保存后会重新分词并生成讲解。':'仅修改当前一句。'}
}
async function applyEdit(){
 let l=current()
 const jp=$('#jpEdit').value.trim(),zh=$('#zhEdit').value.trim()
 if(!jp)throw Error('请填写日文原句。')
 lock(true)
 try{
  if(jp!==l.jp){
    const revised=await lesson({jp,zh,t:l.t,end:l.end,autoEnd:l.autoEnd})
    if(l.heardJP||['heard','cloud-speech'].includes(song.origin||song.kind))revised.heardJP=l.heardJP||l.jp
    revised.jpVerified=true
    song.lines[idx]=revised
  }
  else{
    applyTranslation(l,zh)
    if(l.tutor){
     const grammar=['tutorPhrase','tutorDetails','tutorTip'].map(id=>$('#'+id).value.trim())
     if(!grammar[1])delete l.tutor
     else if(grammar.some((x,k)=>x!==(l.tutor.grammar[k]||'')))l.tutor={grammar,by:'个人校对'}
    }
     for(const el of $$('.ted')){
       const token=l.tokens[+el.dataset.i],value=el.value.trim()
       if(el.dataset.k==='g'&&token.g!==value){
         token.customGloss=true
         if(token.m)delete token.m.contextual
       }
       token[el.dataset.k]=value
     }
    l.grammar=[$('#rule').value,$('#detail').value,$('#sample').value]
  }
  const ok=await save();lock(false);closeDlg();displayLine(idx);lyricList();reviewBadge();update()
  if(ok)toast('已保存本句')
 }finally{lock(false)}
}
function more(){
 const built=!!preset(song.id)
 show('课程操作',item('mode','Headphones','选择音频',kindLabel(song))+item('edit','Pencil','编辑本句','校对读音、中文释义和句型笔记')+
 item('download','Download','导出双语 LRC','保存每句起唱时间、日文原句和中文译文')+
 item('print','Printer','打印跟唱谱','罗马音在日文上方，可选择另存为 PDF')+
 item('ai','Sparkles','AI 助教','重新对时、补全翻译或生成上下文讲解')+
 item('wordDownload','FileMusic','导出逐词 LRC','保留已有逐词时间与句尾，供歌灯再次导入')+
 (built&&!records.has(song.id)?'':btn('removeAsk',built?'还原预置课程':'删除本地课程','small')))
}
function wordDownload(){download(true)}
function download(enhanced=false){
 const text=song.lines.map(l=>{
  let part=l.jp
  if(enhanced===true){
    for(const w of [...l.words||[]].reverse())if(w.at>=l.t&&w.at<l.end)part=part.slice(0,w.offset)+'<'+stamp(w.at)+'>'+part.slice(w.offset)
    part+='<'+stamp(l.end)+'>'
  }
  return `[${stamp(l.t)}]${part}${translationOf(l)?' | '+translationOf(l):''}`
 }).join('\r\n')
 saveFile(song.title+(enhanced===true?' · 逐词':'')+'.lrc','\uFEFF'+text);closeDlg()
}
function printSheet(){
 closeDlg()
 const sheet=$('#sheet')||document.body.appendChild(document.createElement('article'))
 sheet.id='sheet'
 sheet.innerHTML=`<h1>${esc(song.title)}</h1><p>${esc(song.artist)}</p>`+song.lines.map(l=>`<section lang="ja">${l.tokens.map(t=>t.r?`<ruby>${esc(t.s)}<rt>${esc(t.r)}</rt></ruby>`:esc(t.s)).join('')}<div lang="zh-CN">${esc(translationOf(l))}</div></section>`).join('')
 window.print()
 sheet.remove()
}
function practiceOptions(){
 const wasPlaying=playing
 const pick=(name,title,items,active)=>`<div class="practiceField"><h3>${title}</h3>
   <div class="ctrlrow" data-field="${name}" role="group" aria-label="${title}">${items.map(([n,label])=>
    btn('selectPractice',label,n===active?'active':'',`${attrs(n)} aria-pressed="${n===active}"`)).join('')}</div></div>`
 show('练习节奏',`<div id="drillPanel">
  ${pick('rounds','每句练几轮',[[1,'1 轮'],[2,'2 轮'],[3,'3 轮'],[5,'5 轮'],[0,'一直循环']],drill.rounds)}
  <p class="hint" id="repeatHint"></p>
  ${pick('gap','换气间隔',[[0,'不停顿'],[.5,'0.5 秒'],[1,'1 秒'],[2,'2 秒']],gapSeconds())}
  ${pick('guide','跟练时的原声音量',[[.3,'30%'],[.6,'60%'],[.8,'80%'],[1,'100%']],backing())}
  <p class="hint">只调整跟练第二遍的音量。第一遍按正常音量示范，接唱第二遍始终静音。</p>
  <div class="tools"><span class="hint">按 L 可随时开关单句循环</span>${btn('applyPractice','应用','solid')}</div></div>`)
 practiceHint()
 closeHook=()=>{if(wasPlaying)play()}
}
function choice(name){return Number($('[data-field="'+name+'"] .active').dataset.n)}
function practiceHint(){
 const n=choice('rounds')
 const unit=drill.mode==='normal'?'连播时，每轮播放一次原声。':drill.mode==='follow'?'跟练时，听一遍再跟原声唱一遍，算一轮。':'接唱时，听一遍再自己唱一遍，算一轮。'
 $('#repeatHint').textContent=unit+(n?'练完 '+n+' 轮自动进入下一句。':'一直练当前句，用左右方向键换句。')
}
function selectPractice(n,button){
 for(const el of button.parentElement.querySelectorAll('button')){
  el.classList.toggle('active',el===button);el.setAttribute('aria-pressed',String(el===button))
 }
 practiceHint()
}
function applyPractice(){
 const rounds=choice('rounds'),gap=choice('gap')
 settings.guide=choice('guide');settings.gap=gap;put('.prefs',settings)
 if(drill.rest>0)drill.rest=Math.min(drill.rest,gap)
 closeDlg();setPractice(drill.mode,rounds)
}
function options(){
 show('显示与练习',`<label>日文上方的注音</label><div class="ctrlrow">${['罗马音','假名','关闭注音'].map((x,i)=>btn('setReading',x,settings.reading===i?'active':'',attrs(i))).join('')}</div>
 <label class="tick"><input type="checkbox" id="showZh" ${settings.zh?'checked':''}>显示中文译文</label>
 <h3>逐句练习</h3><p class="hint">跟练时，先听原声，再跟同一句原声唱。接唱时，第二遍静音给你自己唱。两种方式都能开启单句循环，无需麦克风。</p>
 ${item('practice','Repeat1','练习节奏','设置每句轮数、换气间隔和跟练音量')}
 <label class="tick"><input type="checkbox" id="cover" ${settings.mask!==false?'checked':''}>轮到我唱时遮住已收藏的词</label>
 <h3>键盘快捷键</h3><p class="hint">空格　播放 / 暂停　　← →　切换唱句<br>G　跟练　　E　接唱　　L　单句循环<br>R　重听本句　　F　沉浸</p>
 ${item('ai','Sparkles','AI 助教','本机识别与翻译、可选联网模型')}
 ${item('licenseView','BookOpen','使用许可与隐私','允许署名免费改版 · 禁止商用')}
 ${item('dataPlace','HardDrive','存储位置','查看曲库、离线模型与缓存占用，或迁移到其他磁盘')}
 ${item('about','Info','关于歌灯','本地数据、作品来源与开放许可')}`)
 $('#showZh').onchange=()=>{settings.zh=$('#showZh').checked;refreshPrefs()}
 $('#cover').onchange=()=>{settings.mask=$('#cover').checked;refreshPrefs()}
}
function about(){
 show('关于歌灯',`<h3>歌灯 · 非官方构建 2.2.1-dev</h3><p>原项目 © 2026 yuxiandaren-eng<br>https://github.com/yuxiandaren-eng/Gedeng</p>
 <p class="hint">练习曲《数灯》使用为本项目创作的歌词和程序合成伴奏。海岸烟花插画由 AI 生成，示范朗读使用合成语音。</p>
 <p class="hint">曲库、收藏和模型在「设置 → 存储位置」所示目录。本版使用单独的本机曲库。移动程序本身不会移动曲库。请妥善保存原件，定期导出 LRC。</p>
 <p class="hint">日文分词、词典及常见句型匹配均可离线使用。自动注音和释义可能读错多音字或选错词义。无逐词时间时，亮字速度按读音长度估算。建议核对后使用。</p>
 <p class="hint">听写与日中翻译模型可按需下载，安装后可离线运行。联网每次默认关闭，未经选择和确认不会将内容发给外部模型。组件来源、版本和许可证见程序目录的「许可」文件夹。</p>
  <div class="tools">${btn('lexicon','导出开放词典数据','alt')}${btn('diagnose','离线模型','alt')}</div>
 <details><summary>开源组件、词典与音频署名</summary><pre>${esc(PACK.credits)}</pre></details>`)
}
function refreshPrefs(){put('.prefs',settings);displayLine(idx);lyricList();update()}
function setReading(n){settings.reading=n;refreshPrefs();if(modal.open)options()}
function rates(){
 show('练习速度',`<div class="ctrlrow">${[.5,.65,.75,.85,.9,1,1.15,1.25,1.5].map(n=>btn('newRate',n+'×',n===settings.speed?'active':'',attrs(n))).join('')}</div><p class="hint">慢速听清发音，再逐步调回 1×。接唱时，留给你的时间也会一起改变。</p>`,false)
}
let draft=null,pin=0
function sync(){
 const savedMode={mode:drill.mode,rounds:drill.rounds}
 pause();clearPass(true);playerButtons();makeTimings();statusLabel()
 draft=structuredClone(song.lines);pin=idx
 show('校准歌词',`${hasLocalSong()?item('realign','AudioLines','AI 重新对时','一次匹配整首，不用逐句标记'):''}<div class="hint">整首歌词都偏了，可整体提前或推后。只错几句时，在下面选中一句，播放到开口瞬间点「记下起点」。</div>
 <div class="ctrlrow">${[-1,-.1,.1,1].map(v=>btn('offset',(v>0?'+':'')+v+' 秒','',attrs(v))).join('')}</div>
 <div class="ctrlrow">${btn('syncPlay','播放','alt','id="syncPlay"')}<time id="syncNow">${stamp(pos)}</time><input aria-label="试听进度" id="syncSeek" type="range" min="0" max="${song.duration}" value="${pos}" step=".01"></div>
 <label>要校准的唱句</label><select id="pin"></select>
 <div class="ctrlrow">${btn('hear','试听这句')}${btn('pin','记下起点 →','solid')}</div>
 <p id="tip" class="hint">录入后自动选中下一句。按空格播放或暂停，按回车记下起点。改动在保存后生效。</p>
 <div class="tools">${btn('close','取消','alt')}${btn('syncSave','保存校准','solid')}</div>`)
 closeHook=()=>{
   pause();draft=null;Object.assign(drill,savedMode)
   if(practicing())jump(idx)
   playerButtons();makeTimings();update();fit()
 }
 $('#pin').onchange=e=>pin=+e.target.value
 $('#syncSeek').oninput=e=>seekTo(+e.target.value)
 pinList()
}
function pinList(){
 $('#pin').innerHTML=draft.map((l,i)=>`<option value="${i}">${pad(i+1)}　${stamp(l.t)}　${esc(l.jp)}</option>`).join('')
 $('#pin').value=pin
}
function adjust(l,start,end){
 const ratio=(end-start)/(l.end-l.t)
 if(l.words)l.words=l.words.map(m=>({...m,at:start+(m.at-l.t)*ratio}))
 l.t=start;l.end=end
}
function offset(v){
 if(draft[0].t+v<-.00001||draft.at(-1).t+v>=song.duration-.01)throw Error('整首移动会超出音频范围。可改为单句校准。')
 draft.forEach(l=>adjust(l,Math.max(0,l.t+v),Math.min(song.duration,l.end+v)))
 pinList();$('.error').textContent='';$('#tip').textContent='已整体'+(v<0?'提前':'推后')+Math.abs(v)+' 秒。保存后应用。'
}
function markStart(){
 const line=draft[pin],prev=draft[pin-1],nxt=draft[pin+1]
 if((prev&&pos<=prev.t+.02)||pos>=song.duration-.05)throw Error('起点应晚于上一句，并且在音频结束前。')
 if(prev&&prev.end>pos)adjust(prev,prev.t,pos)
 if(nxt&&nxt.t<=pos+.05){
  const ratio=(song.duration-pos)/(song.duration-line.t)
  for(let j=pin+1;j<draft.length;j++){
   const l=draft[j];adjust(l,pos+(l.t-line.t)*ratio,pos+(l.end-line.t)*ratio)
  }
 }
 adjust(line,pos,Math.min(nxt?.t??song.duration,pos+(line.end-line.t)))
 $('.error').textContent='';$('#tip').textContent=`已把第 ${pin+1} 句的起点记在 ${stamp(pos)}。`+(nxt?'可以继续打点。':'已到最后一句。')
 if(nxt)pin++;else pause()
 pinList()
}
function syncSave(){
 song.lines=draft;song.stamped=true;closeDlg();save();lyricList();displayLine(idx);update();toast('歌词时间已更新')
}
