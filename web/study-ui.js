function showParticles(){
 settings.allWords=!settings.allWords
 put('.prefs',settings);renderLearn()
}
const shortTag=x=>x.replace('体（丁寧語）','体').replace('（郑重语）','').replace('られる · 多义','られる多义')
function studyLabel(t){
 const m=t.m
 if(!m?.cat)return ''
 const key=m.tags.find(x=>/尊敬|谦让|多义|被动|自发|使役/.test(x))||
  (m.tags.includes('过去形')&&m.tags.includes('否定')?'过去否定':m.tags.find(x=>/请求|缩约|可能形|否定|愿望/.test(x)))||
  m.tags.find(x=>/过去形$/.test(x)&&x!=='非过去形')||m.tags.find(x=>!/普通形|非过去形/.test(x))
 return m.cat+(key?' · '+shortTag(key):'')
}
function usageCard(l){
 const u=l.usage
 if(!u||!l.tokens[u.at]?.m)return ''
 return btn('word',`<span class="usageTitle"><b>${esc(u.kind)}</b><span lang="ja">${esc(u.form)}</span>${ic('ChevronRight')}</span><span class="usageWhy">${esc(u.note)}</span>`,'usageCard',attrs(u.at)+' title="查看相关词形"')
}
function compareWord(t){
 const forms=window.jpStudy.paradigm(t)
 if(!forms)return ''
 const cell=f=>{
   const hint=spell(f)
   return `<td${t.s===f.s?' class="matched"':''} lang="ja">${hint?`<small>${esc(hint)}</small>`:''}<span>${esc(f.s)}</span></td>`
 }
 const rows=['非过去肯定','非过去否定','过去肯定','过去否定'].map((label,i)=>`<tr><th scope="row">${label}</th>${cell(forms[i*2])}${cell(forms[i*2+1])}</tr>`).join('')
 const match=forms.some(f=>t.s===f.s)
 const note=t.m.conj[0]==='i'?'「～くありません」也常说成「～くないです」。':t.m.conj[0]==='na'?'口语中常把「では」缩成「じゃ」。':t.b==='食う'?'「食う」较随意。正式场合常换用「食べる」。':'非过去形可说习惯、当前状态或将来的事。'
 return `<details class="compareForms"><summary>「${esc(t.b)}」的词形对照</summary>
 <table aria-label="普通体和礼貌体的肯定、否定与过去形"><thead><tr><th scope="col">词形</th><th scope="col">普通体</th><th scope="col">礼貌体</th></tr></thead><tbody>${rows}</tbody></table>
 <p>${match?'高亮格与原句写法相同。':'此表只列基本变化。原句还可能含其他词尾或缩约。'}${note}</p></details>`
}
function explainWord(t){
 const {m,n,b,s}=t
 if(!m)return `<div class="note">${b&&b!==s?`<b>原形　${esc(b)}</b>　`:''}${esc(n||t.pos||'')}</div>`
 const root=m.lemma||b||s
 const header=`<div class="lemma"><span>${m.whole?'整词':m.cat==='名词'&&m.tags.includes('名词化')?'来源':'原形'}</span><b lang="ja">${esc(m.whole||root)}</b>${m.reading?`<small lang="ja">${esc(m.reading)}</small>`:''}<span class="className">${esc([m.cat,m.valency].filter(Boolean).join(' · '))}</span></div>`
 const basic=m.basic&&m.basic!==t.g?`<div class="baseGloss">基本义　${esc(m.basic)}</div>`:''
 const hint=m.contextual&&m.contextual!==t.g&&m.contextual!==m.basic?`<div class="baseGloss">结合整句　${esc(m.contextual)}</div>`:''
 const path=m.path?.length>1?`<div class="wordPath" lang="ja">${m.path.map((s,i)=>`<span${i===m.path.length-1?' class="now"':''}>${esc(s)}</span>`).join('<i>→</i>')}</div>`:''
 const tone=x=>/尊敬|谦让|礼貌|美化|郑重|丁寧/.test(x)?'polite':/多义|需核对|疑问|请求|说明|征求|邀请|确认|自问|提议/.test(x)?'usage':''
 const tags=m.tags.length?`<div class="shapeTags">${m.tags.map(x=>`<span class="${tone(x)}">${esc(x)}</span>`).join('')}</div>`:''
 const notes=[...new Set([n,...m.notes].filter(Boolean))]
 const primary=notes.filter(x=>!/^(?:可表示当前状态|「た／だ」可以表示|「です／ます」让|接「て／た」一类)/.test(x))
 const visible=primary.length?primary.slice(0,2):notes.slice(0,1)
 const rest=notes.filter(x=>!visible.includes(x))
 const pieces=(m.parts||[]).map(([x,label])=>`<div><b lang="ja">${esc(x)}</b><span>${esc(label)}</span></div>`).join('')
 const more=pieces||rest.length?`<details class="wordParts"><summary>${pieces?'分步看词尾':'更多说明'}</summary>${pieces?`<div class="pieceList">${pieces}</div>`:''}${rest.map(x=>`<p>${esc(x)}</p>`).join('')}</details>`:''
 return `<div class="wordStudy">${header}${basic}${hint}${path}${tags}${visible.map(x=>`<p>${esc(x)}</p>`).join('')}${more}${compareWord(t)}</div>`
}
function renderStudy(l,rule,why,example){
 const words=l.tokens.map((t,i)=>({...t,i})).filter(t=>t.g||t.k||t.r||t.m?.cat==='未登录词')
 // The same spelling can serve different functions within one line.
 const seen=new Set(),ordered=words.filter(t=>{
   const key=JSON.stringify([t.s,t.b,t.g,t.m?.cat,t.m?.tags])
   if(seen.has(key))return false;seen.add(key);return true
 })
 const main=ordered.filter(t=>t.i===l.usage?.at||t.m?.cat==='终助词'||!['助詞','助動詞','記号'].includes(t.pos))
 const canFilter=main.length>=2&&main.length!==ordered.length
 let visible=canFilter&&!settings.allWords?main:ordered
 if(hot!==-1&&words.some(t=>t.i===hot)&&!visible.some(t=>t.i===hot))visible=words.filter(t=>t.i===hot||visible.some(u=>u.i===t.i))
 const heading=`<div class="blocktitle wordTitle">${ic('Languages')}词语拆解<small>${pad(visible.length)}</small><span></span>`+
 (canFilter?btn('showParticles',settings.allWords?'看重点':'含助词','filterWords','aria-pressed="'+!!settings.allWords+'"'):'')+
 btn('studyHelp',ic('Info'),'studyHelp','title="词形和敬语标注说明" aria-label="词形和敬语标注说明"')+'</div>'
 const rows=visible.map(t=>{
  const {i,s,k,g,r,pos}=t,saved=isFav(t),expanded=hot===i
  const sub=[k&&k!==s?k:'',r].filter(Boolean).join('  ·  ')||k||pos||''
  const category=studyLabel(t)
  return `<div class="wordrow ${expanded?'hot':''}" data-key="${i}"><div class="wordhead">`+
    btn('word',`<span class="term"><strong lang="ja">${esc(s)}</strong><small>${esc(sub)}</small></span><span class="gloss">${esc(g||'释义待核对')}${category?`<small>${esc(category)}</small>`:''}</span>`,'worddetail',attrs(i)+' aria-expanded="'+expanded+'"')+
    btn('bookmark',ic('Bookmark',true),'icon'+(saved?' on':''),attrs(i)+` title="${saved?'移出生词本':'加入生词本'}"`)+'</div>'+
    (expanded?explainWord(t):'')+'</div>'
 }).join('')
 const explanation=`<div class="blocktitle">${ic('Layers')}句型笔记</div><div class="grammar"><strong lang="ja">${esc(rule)}</strong><p>${esc(why)}</p>${example?`<div class="example">${esc(example)}</div>`:''}</div>`
 const empty='<p class="hint">暂时没有可确认的日语词条，可以点右上角的铅笔补充读音。</p>'
 $('#learn').innerHTML=usageCard(l)+lessonExtra(l)+heading+'<div>'+(rows||empty)+'</div>'+explanation
}
function studySample(){
 importer()
 $('#inputTitle').value='词形和敬语练习'
 $('#inputText').value=PACK.studySample
 $('#pickedText').textContent='20 句示例 · 日中对照'
 $('label[for=textIn]').classList.add('chosen')
 $('#textProvider').value='off'
 preview()
}
function studyHelp(){
 show('怎么看词形和敬语',`<div class="readHelp">
  <p>点日文或词条看原形、变化顺序和语气。展开「分步看词尾」可以查每一部分的作用。有可靠词形的动词或形容词还可以展开「词形对照」，对比普通体和礼貌体。表里读音跟随播放器的罗马音、假名或原文选择。点「含助词」可把省略的小词列出来。</p>
  <div class="tools">${btn('studySample',ic('BookOpen')+'试试 20 句对照练习','alt')}</div>
  <p class="hint">示例自带直译，点「生成练习」即可无声学习，无需模型，也不会改动当前歌曲。</p>
  <h3 lang="ja">食べませんか</h3>
  <p>「食べる」是一段动词，先变为「食べます」，礼貌否定是「食べません」，再接句末的「か」。形式是疑问，和朋友约饭时常理解为“要不要一起吃？”</p>
  <h3>时间、状态、语气分开看</h3>
  <p>「食べた」是过去形，也可表示已经完成。「食べている」可以表示正在吃或经常吃。「食べていた」把时间放到过去。非过去形可以说习惯、当前状态或将来的事。</p>
  <h3>动词作用在谁身上</h3>
  <p>「窓が開いている」说窗户开着，「開く（あく）」是自动词。「窓を開ける」说有人把窗户打开，「開ける（あける）」是他动词。有些词在词典里两种用法都有，句子里要结合主语和对象来辨认。标注以原形的用法为准。</p>
  <p>词条优先显示能确定的句中义，展开可对照基本义。碰到多义或省略时，保留可能的用法。日语用非过去形表示许多将来的事。</p>
  <h3>敬语看的是对谁表达敬意</h3>
  <dl><dt>礼貌语（丁寧語）</dt><dd>「行きます」对听者说得客气。</dd>
  <dt>尊敬语</dt><dd>「いらっしゃる」抬高去、来或在场的人。</dd>
  <dt>谦让语Ⅰ</dt><dd>「伺う」用我方的拜访、请教等动作来尊重动作指向的人。</dd>
  <dt>谦让语Ⅱ（丁重語）</dt><dd>「申す」向听者郑重叙述自己一方的行为。</dd>
  <dt>美化语</dt><dd>「お茶」的「お」常让说法更文雅。</dd></dl>
  <p>一种说法里可以有两层敬意。比如「いらっしゃいます」既用尊敬动词指对方，也用「ます」对听者表达礼貌。</p>
  <p class="hint">词形来自本机 IPADIC 分词和语法规则，释义参考本机日中词典。敬语分类参考日本文化厅《敬語の指針》。歌里可能有省略、特殊读音或跨行句子，语气判断需要结合上下文和演唱。助教生成的笔记单独标来源，可自行校对。</p>
 </div>`)
}
