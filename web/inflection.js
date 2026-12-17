// Independent of playback. Group IPADIC morphemes into study units without
// changing the source string. The outer ending sets tense, not every た.
;(()=>{
'use strict'
const E=window.kanaEngine
const sym=/[ぁ-ヿ一-龯々]/u
const isV=t=>t?.pos==='動詞', isA=t=>t?.pos==='形容詞', isNa=t=>t?.sub==='形容動詞語幹'
const aux=t=>t?.pos==='助動詞',particle=t=>t?.pos==='助詞'
const surfaces=parts=>parts.map(t=>t.text).join('')
const classes={'名詞':'名词','副詞':'副词','連体詞':'连体词','接続詞':'连词','感動詞':'感叹词','接頭詞':'接头词','助詞':'助词','助動詞':'助动词','動詞':'动词','形容詞':'い形容词','フィラー':'语气填充词'}
const nounKinds={'代名詞':'代词','サ変接続':'名词 · 可接する','副詞可能':'名词 · 可作副词','数':'数词','固有名詞':'专有名词','接尾':'名词性后缀','形容動詞語幹':'な形容词','非自立':'形式名词'}
const particles={'係助詞':'提示助词','格助詞':'格助词','終助詞':'终助词','連体化':'连体助词','接続助詞':'接续助词','並立助詞':'并列助词','副助詞':'副助词','副詞化':'助词'}
const verbKinds={'五段':'五段动词','一段':'一段动词','サ変':'サ变动词','カ変':'カ变动词'}
function partOf(t){
 if(t.unknown)return '未登录词'
 if(isV(t))return verbKinds[t.type?.slice(0,2)]||'动词'
 if(particle(t))return particles[t.sub]||'助词'
 if(t.pos==='名詞')return nounKinds[t.sub]||'名词'
 return classes[t.pos]||''
}
function fuse(parts,identity,base,reading,pos){
 const p={...identity,text:surfaces(parts),base,reading:reading||parts.map(x=>x.reading||'').join(''),sound:reading||parts.map(x=>x.sound||'').join('')}
 if(pos)p.pos=pos
 return p
}
function normalize(raw){
 const fixed=[]
 const solo=raw.filter(z=>z.pos&&z.pos!=='記号').length===1
 for(let i=0;i<raw.length;i++){
  let t=raw[i]
  const n=raw[i+1],p=fixed.at(-1)
  if(!t.pos){fixed.push(t);continue}
  if(isV(t)&&t.text===t.base&&t.type.startsWith('五段')&&['くる','いる','する'].includes(t.text)&&solo){
   t={...t,type:({'くる':'カ変・クル','いる':'一段','する':'サ変・スル'})[t.text],isolated:true}
  }
  if(isV(t)&&t.text==='いる'&&t.base==='いる'&&p){
   const need=/^(?:お金|金|費用|時間|許可|勇気|資金|切符|予約|資格|努力|準備|免許|証明書)$/.test(fixed.at(-2)?.text)&&/^[がはも]$/.test(p.text)
   const presence=/^(?:に|で|には|にも|ずっと|まだ|いつも|て)$/.test(p.text)||/^(?:君|きみ|彼|彼女|友達|人|先生|猫|犬|子供|子ども|二人|一人|誰か|私|僕|家族)$/.test(fixed.at(-2)?.text)&&/^[がはも]$/.test(p.text)
   if(need)t={...t,type:'五段・ラ行',sub:'自立'}
   else if(presence)t={...t,type:'一段'}
  }
  if(t.base==='ある'&&particle(p)&&/^[てで]$/.test(p.text)&&isV(fixed.at(-2)))t={...t,sub:'非自立'}
  if(t.text==='来たそ'&&t.base==='来たす'&&n?.text==='う'&&/^(?:だ|です)$/.test(raw[i+2]?.base)){
   fixed.push({...t,text:'来',base:'来る',reading:'キ',sound:'キ',form:'連用形',type:'カ変・来ル'})
   fixed.push({text:'た',base:'た',reading:'タ',sound:'タ',type:'特殊・タ',form:'基本形',pos:'助動詞',sub:''})
   t={text:'そう',base:'そう',reading:'ソウ',sound:'ソー',pos:'名詞',type:'',form:'',sub:'特殊'}
   i++;fixed.push(t);continue
  }
  if(t.base==='下さる'&&t.sub==='非自立')t={...t,base:'くださる'}
  // IPADIC also includes archaic 来る (きたる) and 買います-like parses.
  // Keep the source spelling intact when recovering the modern reading.
  if(t.text==='来ら'&&t.base==='来る'&&n?.base==='れる'&&n.sub==='接尾'){
   t={...t,text:'来',reading:'コ',sound:'コ',type:'カ変・来ル'}
   raw[i+1]={...n,text:'ら'+n.text,base:'られる',reading:'ラ'+n.reading,sound:'ラ'+n.sound}
  }
  if(t.text==='かい'&&/^(誰|だれ|どなた)$/.test(p?.text)&&n?.base==='ます'){
   fixed.push({text:'か',base:'か',pos:'助詞',sub:'副助詞',reading:'カ',sound:'カ'})
   t={...t,text:'い',base:'いる',type:'一段',reading:'イ',sound:'イ'}
  }
  if(t.text==='すみ'&&p?.text==='の'&&/^(心|町|街|教室|部屋|道|紙|画面|頭|隅|箱|庭)$/.test(fixed.at(-2)?.text)){
   t={...t,base:'隅',pos:'名詞',type:'',form:'',sub:'一般'}
  }
  if(t.base==='開く'&&p?.text==='が'&&/^(窓|扉|ドア|店|門|蓋|ふた|口|穴|席|鍵|幕|目)$/.test(fixed.at(-2)?.text)){
    t={...t,reading:t.reading.replace(/^ヒラ/,'ア'),sound:t.sound.replace(/^ヒラ/,'ア')}
  }
  if(t.base==='降りる'&&/^降り/.test(t.text)&&/^(?:雨|雪|霧雨|大雨|小雨|粉雪|ひょう)(?:が|の|は|も)?$/.test(surfaces(fixed.slice(-2)))){
    t={...t,base:'降る',type:'五段・ラ行',reading:'フリ',sound:'フリ'}
  }
  // Resolve a common 歌詞 contraction at the boundary of ていた and んだ.
  if(/^[てで]$/.test(p?.text)&&/^(?:いたん|たん)$/.test(t.text)&&/^(?:だ|です)$/.test(n?.base)&&isV(fixed.at(-2))){
   if(t.text==='いたん')fixed.push({...t,text:'い',base:'いる',pos:'動詞',sub:'非自立',type:'一段',form:'連用形',reading:'イ',sound:'イ'})
   fixed.push({...t,text:'た',base:'た',pos:'助動詞',sub:'',type:'特殊・タ',form:'基本形',reading:'タ',sound:'タ'})
   t={...t,text:'ん',base:'の',pos:'名詞',sub:'非自立',type:'',form:'',reading:'ン',sound:'ン'}
   if(n.text==='だ'&&n.type==='特殊・タ')raw[i+1]={...n,type:'特殊・ダ'}
  }
  // 「ていただけませんか」 is sometimes segmented as て・い・た・だけ.
  if(/^[てで]$/.test(p?.text)&&t.text==='い'&&n?.text==='た'&&raw[i+2]?.text==='だけ'&&/^ま[せすし]/.test(raw[i+3]?.text)){
   t={...fuse(raw.slice(i,i+3),t,'いただける','イタダケ','動詞'),type:'一段',sub:'非自立',form:'連用形'}
   i+=2
  }else if(t.text==='何'&&n?.text==='げ'&&raw[i+2]?.text==='ない'){
   t={...fuse(raw.slice(i,i+3),t,'何気ない','ナニゲナイ','形容詞'),type:'形容詞・アウオ段',sub:'自立',form:'基本形'}
   i+=2
  }else if(t.text==='しわ'&&n?.text==='よせ'){
   t={...fuse([t,n],t,'しわ寄せ','シワヨセ','名詞'),sub:'一般'};i++
  }else if(t.text==='ふく'&&p?.text==='口笛'){
   t={...t,pos:'動詞',base:'吹く',type:'五段・カ行イ音便',sub:'自立',form:'基本形'}
  }else if(t.text==='しぶき'&&/^(あげる|上げる)$/.test(n?.base)){
   t={...t,pos:'名詞',base:'しぶき',type:'',form:'',sub:'一般'}
  }else if(t.text==='雑'&&n?.text==='に'){
   t={...t,sub:'形容動詞語幹'}
  }else if(t.text==='ん'&&n?.text==='な'&&raw[i+2]?.pos==='名詞'&&!p?.pos){
   t={...fuse([t,n],t,'そんな','ンナ','連体詞'),sub:'',type:'',form:''};i++
  }else if(isV(t)&&/^五段/.test(t.type)&&t.form.startsWith('命令')&&n?.base==='ない'&&isA(n)){
   t={...t,potentialSource:t.base,base:t.text+'る',type:'一段',form:'未然形'}
   raw[i+1]={...n,pos:'助動詞',type:'特殊・ナイ'}
  }else if(/^[一二]$/.test(t.text)&&n?.text==='人'&&!/[〇零一二三四五六七八九十百千万億兆]$/.test(p?.text||'')){
   t={...fuse([t,n],t,t.text+'人',t.text==='一'?'ヒトリ':'フタリ','名詞'),sub:'一般'};i++
  }else if(/^(?:いつ|今|どこ|どれ|誰|だれ)$/.test(t.text)&&n?.text==='で'&&raw[i+2]?.text==='も'){
   t={...fuse(raw.slice(i,i+3),t,t.text+'でも',null,'副詞'),sub:''};i+=2
  }else if(t.text==='何'&&n?.text==='度'){
   t={...fuse([t,n],t,'何度','ナンド','名詞'),sub:'数'};i++
  }else if(t.text==='雨'&&n?.text==='が'&&raw[i+2]?.text==='降り'&&raw[i+2]?.base==='降りる'){
   raw[i+2]={...raw[i+2],base:'降る',type:'五段・ラ行',reading:'フリ',sound:'フリ'}
  }else if(t.text==='時'&&t.sub==='接尾'&&p?.sub!=='数'&&n?.base==='流れる'){
   t={...t,reading:'トキ',sound:'トキ',sub:'一般'}
  }else if(t.text==='一時'&&/^(?:何げない|何気ない|憩いの|楽しい|楽しかった|あの|その|ひと|短い)$/.test(p?.text||'')&&n?.text!=='間'){
   t={...t,reading:'ヒトトキ',sound:'ヒトトキ',sub:'一般'}
  }else if(t.text==='ん'&&!aux(t)&&/^(?:だ|です)$/.test(n?.base)){
   t={...t,sub:'非自立',base:'の'}
  }else if(t.text==='や'&&aux(t)&&p?.base==='ない'){
   t={...t,pos:'助詞',sub:'終助詞',type:'',form:''}
  }
  fixed.push(t)
 }
 return fixed
}
function makeGroups(raw){
 const input=normalize(raw.slice()),groups=[]
 // Capture suffixes by part of speech. Never infer た just because a noun ends in た.
 for(let i=0;i<input.length;){
  const start=i,first=input[i++]
  let head=first,root=first.base&&first.base!=='*'?first.base:first.text,compound=''
  const n=input[i],prev=input[start-1]
  if(!first.pos){groups.push({first,head,root,parts:[first]});continue}
  if(isA(first)&&first.form==='ガル接続'&&n?.text==='さ'&&n.sub==='接尾'){
   const special=input[i+1]?.text==='そう'&&/^(よい|良い|ない|無い)$/.test(root)
   groups.push({first,head,root,parts:[first,n],nominalized:!special,appearanceStem:special});i++;continue
  }
  if(first.pos==='名詞'&&first.sub==='サ変接続'&&isV(n)&&n.base==='する'&&!/^[おご御]/.test(first.text)&&prev?.pos!=='接頭詞'){
   compound=first.text;root=first.text+'する';head=n;i++
  }
  if(first.pos==='名詞'&&!compound&&/^(?:で|じゃ)$/.test(input[i]?.text)&&
   /^(?:では|じゃ)(?:な[いかくけ]|無[いかくけ]|ありません|ありませ)/.test(surfaces(input.slice(i,i+6)))){
    i+=input[i].text==='で'?2:1
    if(/^(?:ない|無い|ある)$/.test(input[i]?.base))i++
  }
  const conjugates=isV(head)||isA(head)||isNa(first)||first.pos==='名詞'||aux(first)
  if(conjugates&&!first.unknown){
   while(i<input.length&&i-start<15){
    const a=input[i],b=input[i+1],last=input[i-1]
    if(!a.pos||a.unknown)break
    const canAttach=isV(head)||isA(head)||i>start+1
    if(aux(a)){
     // A noun can take the copula. た after a verb and だ after 読ん are past endings.
     if(!canAttach&&first.pos==='名詞'&&!/^特殊・(?:ダ|デス|ヤ|ジャ)$/.test(a.type))break
     if(a.text==='な'&&isNa(first)) {i++;break}
     i++;continue
    }
    if(isV(a)&&isV(head)&&a.sub==='接尾'&&/^(?:れる|られる|せる|させる|しめる)$/.test(a.base)){i++;continue}
    if(isV(a)&&isV(head)&&a.text==='さ'&&a.base==='する'&&b?.base==='れる'&&last.form?.startsWith('未然')){i++;continue}
    if(isV(a)&&isV(head)&&/^(?:てる|でる|ちゃう|じゃう|ちまう|じまう)$/.test(a.base)&&
      (last.form?.startsWith('連用')||/^[てで]$/.test(last.text))){i++;continue}
    if(isV(head)&&/^(て|で)$/.test(last.text)&&particle(last)&&isV(a)&&
       /^(?:いる|おる|ある|しまう)$/.test(a.base)&&a.sub!=='自立'){i++;continue}
    if(isA(a)&&/^(?:無い|ない)$/.test(a.base)&&(isA(head)||last.base==='たい')&&/く$/.test(last.text)){i++;continue}
    if((isA(head)||last.base==='たい')&&last.text.endsWith('く')&&a.base==='ある'&&b?.base==='ます'){i++;continue}
    if(particle(a)&&canAttach){
     if(a.text==='ば'&&last.form?.startsWith('仮定')){i++;break}
     if(/^[ただ]り$/.test(a.text)){i++;break}
     if(a.text==='に'&&last.text==='ず'){i++;break}
     if(a.text==='ちゃ'&&last.text==='なく'){i++;break}
     if(/^[てで]$/.test(a.text)&&(a.sub==='接続助詞'||(last.base==='ない'&&a.text==='で'))){
      i++
      if(last.base==='ない'&&last.text==='ない')break
      continue
     }
     if(a.text==='じゃ'&&b?.text==='う'&&last.form==='連用タ接続'){i+=2;break}
    }
    break
   }
  }
  const parts=input.slice(start,i)
  groups.push({first,head,root,parts,compound,prev})
 }
 // Preserve a geminate with its following syllable (パッと, きっと).
 for(let i=1;i<groups.length;i++){
  const p=groups[i-1],g=groups[i]
  if(!g.first.reading||!p.parts.at(-1).reading?.endsWith('ッ'))continue
  if(p.head.pos==='副詞'&&g.first.text==='と'){
    p.parts.push(...g.parts);p.root=surfaces(p.parts);groups.splice(i--,1)
  }
 }
 return groups
}
const inherent={
 '待つ':'等待','食う':'吃（随意说法）','食べる':'吃','歩く':'走路','わかる':'懂、明白','分かる':'懂、明白','わかん':'明白',
 '常夜灯':'长明灯、常亮的夜灯','かくせる':'能藏住、能掩饰','しわ寄せ':'转嫁来的负担、后果','しぶき':'飞溅的水花',
 '小降り':'雨、雪下得小了','夕凪':'傍晚海边风停的时刻','情動':'情绪、情感波动','もう少し':'再稍微、再一点',
 'だからこそ':'正因为如此','戻せる':'能复原、能让……回去','何気ない':'不经意的、平常的','ねぇ':'喂、听我说',
 '終われる':'能结束','お待ち':'等待','そんな':'那样的','ごめんなさい':'对不起','元気':'健康、有精神',
 '離す':'松开、放开','ふう':'方式、样子','雑':'粗略、草率','あったかい':'温暖的','一緒':'一起、一块儿',
 'ずぶ濡れ':'浑身湿透','ずぶぬれ':'浑身湿透','土砂降り':'倾盆大雨','どしゃぶり':'倾盆大雨',
 'いつでも':'随时、无论何时','何度':'几次、多少次','好き':'喜欢','嫌い':'讨厌、不喜欢',
 'ありがとう':'谢谢','とても':'很、非常','また':'又、再','ちゃんと':'好好地、认真地',
 'あたし':'我（较随意）','僕':'我','ぼく':'我','私':'我','俺':'我（较随意）','きみ':'你','君':'你',
 'お前':'你（语气随意）','なかなか':'颇、相当','でも':'即使、但是','呼ぶ':'叫、呼唤','眠る':'睡觉、沉睡',
 'いらっしゃる':'来、去、在','おっしゃる':'说','召し上がる':'吃、喝','くださる':'给我方','なさる':'做',
 'ご覧':'看、观看','ご存じ':'知道、了解','ご存知':'知道、了解','伺う':'拜访、请教、听',
 '拝見する':'看、拜读','申し上げる':'说、陈述','申す':'说、叫作','参る':'去、来','いたす':'做',
 'いただく':'领受、吃、喝','いただける':'能够得到','かまう':'介意、在意','構う':'介意、在意',
 '言える':'能说、说得出口','会える':'能见到','見える':'看得见','聞こえる':'听得见','話せる':'能说',
 '思い出す':'想起、回忆起','思う':'想、认为','恋しい':'想念、眷恋','寂しい':'寂寞、孤单',
 '後ろ姿':'背影','過ぎ去る':'逝去、过去','心配する':'担心','つかまえる':'抓住',
 '今でも':'现在仍然、直到今天也','どこでも':'无论哪里','どれでも':'哪一个都可以','誰でも':'无论是谁','だれでも':'无论是谁',
 '隅':'角落、一角','する':'做、进行','行く':'去、前往','来る':'来、到来',
 '見る':'看、观看','離れる':'离开、分离','開ける':'打开','閉める':'关上','教える':'教、告诉',
 '行ける':'能去','要る':'需要','歌う':'唱、歌唱','泣く':'哭、流泪','戻る':'回来、恢复','変わる':'改变、变化',
 '思い出':'回忆、往事','続く':'继续、持续','知る':'知道、得知','連絡':'联系、联络','歩ける':'能走',
 '携帯電話':'手机','読む':'读、阅读','話す':'说话、讲','願う':'希望、祈愿','忘れる':'忘记','いらない':'不需要',
 '君たち':'你们','言う':'说','どこ':'哪里','一人':'一个人','二人':'两个人','ふたり':'两个人'
}
function senseFor(head,item,compound){
 if(!item?.[2]||head.unknown)return
 const type=isV(head)?({'五段':'5','一段':'1','カ変':'k','サ変':'s'})[head.type.slice(0,2)]:
    isA(head)?'i':isNa(head)?'a':({'名詞':'n','副詞':'d'})[head.pos]
 if(!type)return
 const candidates=item[2].filter(([,key])=>key[0]===type)
 if(!candidates.length)return
 let read=E.hiragana(head.reading||'')
 if(compound)read=E.hiragana(compound.reading||'')
 else if(head.base!==head.text){
   if(type==='k')read='くる'
   else if(type==='s')read='する'
   else if(type==='5'||type==='1'||type==='i'){
     // Recover the stem from its kana suffix, including 五段 音便.
     const stem=head.base.slice(0,-1)
     if(head.text.startsWith(stem)){
       const delta=head.text.length-stem.length
       read=(delta?read.slice(0,-delta):read)+head.base.slice(-1)
     }
   }
 }
 return candidates.find(([r])=>r===read)
}
function gloss(root,src,d,head,parts,context,prev,next,compound){
 const item=Object.hasOwn(d,root)?d[root]:compound?d[compound]:Object.hasOwn(d,src)?d[src]:null
 const sense=senseFor(head,item,compound&&parts[0])
 const k=parts.map(t=>t.reading||'').join('')
 const kana=k?E.hiragana(k):(item&&root===src?item[0]:'')
 const sound=parts.map((x,i)=>x.text==='う'&&aux(x)&&i&&(
    parts[i-1].form==='未然ウ接続'||/^(だろ|でしょ)$/.test(parts[i-1].text))?'ー':x.sound||'').join('')
 const r=E.romanize(sound||kana)
 const needsVariant=sense&&(sense[0]!==item[0]||item[2].some(x=>x[1][0]!==sense[1][0]))
 let g=(Object.hasOwn(inherent,root)?inherent[root]:'')||(needsVariant&&sense[2])||item?.[1]||(root.endsWith('する')?d[root.slice(0,-2)]?.[1]:'')||''
 let reading=sense?.[0]||item?.[0]||''
 let valency=({I:'自动词',T:'他动词',B:'自他两用'})[sense?.[1]?.[1]]||''
 if(compound)reading=E.hiragana(parts[0].reading||'')+'する'
 if(!isV(head)||head.sub==='非自立'||head.sub==='接尾')valency=''
 if(root==='開く'&&reading==='あく'){g='开着、打开';valency='自动词'}
 if(root==='開ける'&&reading==='あける'&&prev==='を')valency='他动词'
 if(root==='開ける'&&reading!=='あける'&&sense?.[2])g=sense[2]
 if(root==='待つ'&&prev==='を')valency='他动词'
 if(root==='来る')reading='くる'
 if(root==='いる'&&head.type.startsWith('五段')){g='需要（要る）';valency='自动词'}
 if(root==='なる')g='成为、变得'
 if(root==='くる'&&head.type.startsWith('カ変'))g='来、到来'
 if(root==='いる'&&head.type.startsWith('一段')&&head.sub!=='非自立')g='在、有（人或动物）'
 if(root==='わき'&&/(?:道|道路|駅|路|線路|川|池|家|公園|玄関|窓)(?:の)?わき/.test(context))g='旁边、侧边（脇）'
 if(root==='ビラ'&&/わき|道路|張|貼|配|紙|撒|まく|広告|選挙|宣伝/.test(context))g='传单、宣传单'
 if(root==='そば')g=/食べ|うどん|蕎麦|麺|天ぷら|つゆ|おいしい|茹で|ゆで/.test(context)?'荞麦面（蕎麦）':/のそば|そばに|そばで|そばから/.test(context)?'身边、附近（側）':'旁边（側）或荞麦面（蕎麦）'
 if(root==='携帯'&&/握|にぎり|電話|番号|画面|メール|連絡|持|スマホ/.test(context))g='手机（携帯電話）'
 if(/^(?:つく|就く)$/.test(root)&&/眠りに(?:つ|就)/.test(context))g='进入睡眠、睡着'
 if(root==='刻む'&&/言葉|名前|文字|思い出|砂|記憶|心に/.test(context))g='刻下、铭刻'
 if(root==='さす'&&/傘(?:を|も|は|さ)/.test(context)){g='打伞、撑伞（差す）';valency='他动词'}
 if(root==='上がる'&&/雨が上が/.test(context))g='（雨）停'
 if(root==='降る'&&/雨|雪/.test(context))g='下（雨、雪）'
 if(root==='行く'&&head.sub==='非自立')g='逐渐……、继续……'
 if(root==='どんなに')g='无论多么、多么'
 if(root==='いくら'&&/ても|でも|ようと|うと/.test(context))g='无论多么'
 if(root==='わかる'&&src.endsWith('でしょ'))g='明白吧、懂吧'
 if(head.pos==='記号'||!sym.test(src))g=''
 if(root===src&&!head.unknown)reading=kana
 if(root==='今'&&next==='でも')g='现在、此刻'
 if(root==='飯'&&context.includes('飯食'))g='饭、一顿饭'
 if(root==='うち'&&next==='に')g='……期间、趁着'
 if(root==='口笛')g='口哨'
 if(root==='吹く'&&prev==='口笛')g='吹（口哨）'
 if(root==='あげる'&&prev==='しぶき')g='扬起、溅起'
 if(root==='心配する')reading='しんぱいする'
 if(root==='待つ')reading='まつ'
 if(root==='お待ち')g='等候'
 if(root==='何'&&/^何です/.test(src))reading='なん'
 if(root==='おる'&&head.sub==='非自立')g='「いる」的郑重说法'
 if(root==='く'&&head.sub==='非自立'&&/[てで]$/.test(prev))g='「いく」的口语缩约'
 if(root==='時'&&kana==='とき')g='时候、时间'
 if(src==='あの'&&next==='日')g='那、那个'
 if(root==='一時'&&kana==='ひととき')g='片刻、一段时间'
 if(root==='日'&&kana==='ひ')g='日子、一天'
 if(root==='こと'||root==='事'){
   if(prev==='の')g='与前面的人或事有关的方面'
   else if(head.sub==='非自立')g='事、事情（把前文当作一件事）'
 }
 if(root==='ある'&&isV(head)&&head.sub!=='非自立')g='有、存在'
 if(root==='くれる'&&/([てで])$/.test(prev))g='为我方做……'
 if(['いただく','いただける','頂く','頂ける'].includes(root)&&/[てで]$/.test(prev))g='请对方为我方做……'
 if(root==='くださる'&&/^(ください|下さい)$/.test(src))g='请……'
 if(root==='する'&&prev==='と')g='做、打算做'
 if(root==='かまう'||root==='構う')if(/(?:わない|いません)/.test(src))g='不介意、没关系'
 if(/^今(?:でも|も)$/.test(src))g='直到现在也'
 if(head.unknown&&!item&&!inherent[root])g=''
 return {g,k:kana,r,reading,valency}
}

function pushUnique(xs,x){if(x&&!xs.includes(x))xs.push(x)}
function setForm(m,tag,note){
 if(tag)pushUnique(m.tags,tag)
 if(note)pushUnique(m.notes,note)
}
function verbInfo(g,t,m,env){
 const a=g.parts,h=g.head,s=t.s,v=isV(h),ad=isA(h),noun=h.pos==='名詞'
 const tail=a.at(-1)
 const before=i=>surfaces(a.slice(0,i))
 const atAux=(b)=>a.findIndex(x=>x.base===b&&aux(x))
 const step=x=>{if(x&&m.path.at(-1)!==x)m.path.push(x)}
 const tag=(key,note)=>setForm(m,key,note)
 const note=why=>tag('',why)
 const root=g.root,ago=env.prev,after=env.next
 const ending=/^特殊・タ$/.test(tail.type)
 const past=a.some(x=>x.type==='特殊・タ'&&/^[ただ]$/.test(x.text))
 const cond=ending&&/^[ただ]ら$/.test(tail.text)||tail.text==='ば'||tail.text==='なら'&&tail.base==='だ'||/なきゃ$/.test(s)
 const list=/^[ただ]り$/.test(tail.text)&&particle(tail)
 const negAux=a.findIndex((x,i)=>i>0&&(/^(?:ない|無い|ぬ)$/.test(x.base)||(x.text==='ん'&&a[i-1].base==='ます')))
 const copNeg=(noun||isNa(h))&&/^(?:では|じゃ)(?:な|無|ありませ)/.test(s.slice(g.first.text.length))
 const formal=atAux('ます')>=0||atAux('です')>=0
 const negative=negAux>0||copNeg||/^(?:ない|無い)$/.test(root)&&!noun
 const wish=atAux('たい')
 const voice=a.findIndex((x,i)=>i>0&&isV(x)&&/^(?:れる|られる)$/.test(x.base))
 const cause=a.findIndex((x,i)=>i>0&&isV(x)&&(/^(?:せる|させる)$/.test(x.base)||x.text==='さ'&&a[i+1]?.base==='れる'))
 const te=a.findIndex((x,i)=>i>0&&/^[てで]$/.test(x.text)&&particle(x))
 const teAux=a.findIndex((x,i)=>i>0&&isV(x)&&/^(?:てる|でる)$/.test(x.base))
 const ir=a.findIndex((x,i)=>i>0&&isV(x)&&/^(?:いる|おる)$/.test(x.base)&&/^[てで]$/.test(a[i-1].text))
 const shortPast=te>0&&(a[te+1]?.type==='特殊・タ'||a[te+1]?.base==='ます')
 const continuous=teAux>0||ir>0||shortPast
 const done=a.findIndex((x,i)=>i>0&&isV(x)&&/^(?:しまう|ちゃう|じゃう|ちまう|じまう)$/.test(x.base))
 const tentative=/でしょ(?:う)?$|だろ(?:う)?$/.test(s)&&a.some(x=>x.text==='でしょ'||x.text==='だろ')
 const vol=!tentative&&tail.text==='う'&&aux(tail)&&v&&a.at(-2)?.form==='未然ウ接続'
 const politeVol=/ましょう$/.test(s)&&formal
 const request=/ないで$/.test(s)&&negative&&v
 const connective=/^[てで]$/.test(tail.text)&&particle(tail)&&!request
 const deAru=te>0&&a[te+1]?.base==='ある'
 const noPast=cond||list||vol||politeVol||connective||request||tentative||tail.form?.startsWith('連用')||tail.text==='に'&&a.at(-2)?.text==='ず'||tail.text==='ず'||tail.text==='ちゃ'||tail.form?.startsWith('命令')
 if(g.nominalized){
   m.cat='名词';t.pos='名詞'
   m.path=[root,s]
   t.g=({'強さ':'力量、强度','激しさ':'强烈程度、激烈程度','優しさ':'温柔、体贴','寂しさ':'寂寞、孤单','長さ':'长度','高さ':'高度','大きさ':'大小','美しさ':'美丽'})[s]||('表示「'+root+'」的程度或性质')
   tag('名词化','い形容词去掉词尾「い」加「さ」，把性质或程度当作名词来使用。')
   return
 }
 if(ad&&h.form==='ガル接続'){
   m.path=[root,s];tag('词干',g.appearanceStem?'「よい／いい」和「ない」接表示样态的「そう」时，常用「よさそう」「なさそう」等形式。':'い形容词去掉词尾「い」，可以接表示样态的「そう」等。')
   return
 }
 if(tail.text==='な'&&aux(tail)&&noun){
   tag('连体形',/^[んの](?:だ|です)/.test(after)?'名词或な形容词接说明表达「んだ／んです」时，常以「な」连接。':'「な」把前面的表达和它修饰的名词连起来。');m.path=[root,s];return
 }
 if(!(v||ad||isNa(h)||aux(h)||a.length>1&&(formal||copNeg||a.some(x=>aux(x)))))return
 if(v||ad||isNa(h)||formal||copNeg||past||root!==s)step(root)
 if(cause>0&&voice>cause){
   step(before(voice)+a[voice].base)
   tag('使役被动','表示受他人安排或要求去做某事，常译为“被要求……”。部分五段动词有「～される」的缩约形。')
 }else if(cause>0){
   step(before(cause)+a[cause].base)
   tag('使役','「せる／させる」表示让、叫或允许别人做某事。')
 }else if(voice>0){
   const form=a[voice].base
   step(before(voice)+form)
   if(form==='られる'&&/^(?:一段|カ変)/.test(h.type)){
    const likely=/(?:を|が)$/.test(ago)&&/(?:かな|だろう|か$)/.test(env.line)
    tag('られる · 多义',likely?'结合对象和问句，可优先考虑“能不能……”。单看「られる」也可能是被动或尊敬，需确认动作主体。':'这里可能表示能力或条件许可、被动或尊敬。根据谁做动作、谁受影响判断。')
   }else if(/^(?:思う|感じる|偲ぶ|考える|思い出す)$/.test(root)){
    tag('自发或被动','心理动词后还可能表示自然而然地产生某种感受。也有被动或尊敬的用法，需要语境。')
   }else tag('被动或尊敬','「れる／られる」既能表示被动，也能抬高动作主体。要看主语和施事者，不能单凭词尾定为敬语。')
 }
 if(v&&te>0&&!request&&!shortPast&&!/なく[てで]/.test(s))step(before(te+1))
 if(continuous){
   const begin=teAux>0?teAux:te
   const prefix=before(begin),link=teAux>0?a[teAux].text[0]:a[te].text
   const full=prefix+link
   if(teAux>0&&te>0&&teAux===te+1){
    step(before(te+1)+'いて')
    tag('口语缩约','「～ていて／～でいて」省略「い」。在句末多是请对方暂时保持这个状态。')
   }else{
    step(full)
    if(teAux>0||shortPast){
     const expanded=full+'い'+s.slice(full.length)
     if(shortPast&&a[te+1]?.base==='ます')step(full+'いる')
     step(expanded)
     tag('口语缩约','「'+s+'」还原为「'+expanded+'」，唱时省去了「い」。')
    }else if(ir>0)step(full+a[ir].base)
    if(/^(?:知る|結婚する|開く|閉まる|壊れる|住む|着る|消える|残る|疲れる|忘れる|残す|空く|咲く|持つ|死ぬ|離れる|似る|覚える)$/.test(root)){
      tag('状态持续','这里的「～ている」常表示变化后留下的状态，也可以表示一直处于某种状态。')
    }else if(/毎日|いつも|毎朝|毎晩|毎週|たびに/.test(env.line)){
      tag('反复或习惯','结合频率词，可理解为反复做或经常做某事。')
    }else if(root==='待つ')tag('持续','「待っている」表示等待仍在继续。')
    else tag('进行或持续','「～ている」可以表示动作正在进行，也可以表示状态或习惯在延续。')
   }
   if(a[ir]?.base==='おる')tag('谦让语Ⅱ（郑重语）','「～ております」是「～ています」的郑重说法，多用来说明自己一方的情况。')
 }
 if(done>0){
   const d=a[done],prefix=before(done)
   if(d.base!=='しまう'){
    const link=/^[じぢ]/.test(d.text)?'で':'て'
    const replacement=d.text.slice(2)
    const restored=prefix+link+'しま'+replacement+surfaces(a.slice(done+1))
    step(prefix+link);step(restored)
    tag('口语缩约','「'+s+'」对应「'+restored+'」。')
   }
   tag('完成','「～てしまう」可强调动作发生或做完，也可能带遗憾、意外等感受。')
 }
 if(deAru)tag('结果状态','「～てある」常表示有人有意做了某事，结果保留到所说的时间。')
 if(wish>0){
   step(before(wish)+'たい')
   tag('愿望','动词连用形接「たい」表示想做某事，之后像い形容词一样变化。')
 }
 if(atAux('ます')>0&&!politeVol){
   const ix=atAux('ます')
  if(!copNeg&&!/くありません/.test(s)&&!shortPast)step(before(ix)+'ます')
 }
 if(negative){
   if(negAux>0){
    const x=a[negAux]
    if(x.base==='ない'||x.base==='無い'){
      if(!before(negAux).endsWith('て')||teAux<0)step(before(negAux)+x.base)
      if(/^ね[ぇえ]$/.test(x.text))tag('口语缩约','「ねえ／ねぇ」是「ない」的随意说法，语气较粗。')
    }else if(x.text==='ん')step(before(negAux+1))
   }
   if(/ず(?:に)?$/.test(s)){
    tag('否定连接','「ず」相当于「ない」的否定，常以「ずに」表示“不做……就……”。「する」通常变成「せず」。')
   }else if(request){
    step(s.replace(/で$/,''))
    tag('ないで','放在句末常是请对方别做。接另一个动作时，也可表示没做前一件事就做后一件。')
   }else if(!copNeg&&(tail.text==='なきゃ'||s.endsWith('なくちゃ'))){
    tag('口语缩约','「なきゃ／なくちゃ」来自「なければ／なくては」。常省去后面的「いけない」，表示必须做。')
   }
   tag('否定')
 }
 if(cond){
   if(/[ただ]ら$/.test(s))step(s.slice(0,-1))
   tag(tail.text==='ば'?'ば形':tail.text==='なら'?'なら条件':/なきゃ$/.test(s)?'条件':'たら形','这里提出条件或时间先后关系，不单凭这个词尾判断整句的时间。')
 }else if(list)tag('列举','「～たり／～だり」列举有代表性的动作或状态。')
 else if(politeVol||vol){
   if(/^(?:と|って)$/.test(after))tag('意向形',/どんなに|いくら|たとえ/.test(env.line)?'意向形接「と」并与程度词呼应，表示无论怎样。':'接「とする」可表示试图或正要做。接「と思う」可表示打算做。')
   else tag('意向形','可以表示自己的打算，也可以邀请对方一起行动。')
 }else if(connective)tag('て形','可以连接后面的动作或补助表达。用在句末时，也可能是请对方做某事。')
 else if(tentative)tag('推测或确认','「だろう／でしょう」可以推测，也可以征求认同。判断时要看后面的「か」和语调。')
 else if(tail.form?.startsWith('命令'))tag('命令形',/ください|ませ$/.test(s)?'形态上是命令形，这种固定用法可以表达礼貌的请求或招呼。':'直接要求对方行动，语气要结合关系和场合判断。')
 else if(!noPast){
   if(past)tag('过去形','「た／だ」可以表示过去或完成。修饰名词时，还可能描述留下的状态。')
   else if((v||ad||formal||copNeg||aux(tail))&&tail.text!=='な'&&!(noun&&tail===h&&!isNa(h)))tag('非过去形','可表示当前状态、习惯或将来的事，具体时间由上下文决定。')
 }else if(tail.form?.startsWith('連用')&&tail.text!=='ず'&&!continuous){
   if(ad||isNa(h))tag('连用形','用来修饰后面的动作，或接续其他表达。')
   else if(v)tag('连用形',after==='ながら'?'接「ながら」表示两个动作同时进行。':'常接下一部分，也能和后面的动词组成复合表达。')
 }
 if(formal&&tentative&&s.endsWith('でしょ')&&atAux('ます')<0){
   tag('口语短形','「でしょ」来自「でしょう」，朋友间也常用。仅凭这个短形，无法判断说话双方的身份。')
 }else if(formal){
   tag('礼貌体（丁寧語）','「です／ます」让说话人对听者表达礼貌。是否还含尊敬或谦让，要看动词和整个句式。')
 }else if((v||ad||noun&&s!==root)&&!noPast&&!tentative&&!tail.form?.startsWith('未然')&&!s.endsWith('ず'))tag('普通形')
 if(v&&/^(?:五段)/.test(h.type)&&h.form==='連用タ接続'&&h.reading){
  const last=h.text.slice(-1)
  const type={'っ':'促音便','い':'イ音便','ん':'拨音便'}[last]
   if(type)note('接「て／た」一类词尾时发生'+type+'，接续部分是「'+E.hiragana(h.reading)+'」。')
 }
 if(root==='食う')note('「食う」比「食べる」更随意，和不熟悉的人说话时宜换成「食べる」。')
 if(root==='かまう'&&negative||root==='構う'&&negative)note('「かまわない」整体常表示不在意、没关系。')
 if(root==='ある'&&negative)note('这里表达没有或不存在。')
 if(root==='好き')note('「好き」属于な形容词。表示喜欢的对象常用「が」标记。')
 if(/^(欲しい|ほしい)$/.test(root)&&/[てで]$/.test(ago))tag('愿望','接在「～て／～で」后，表示希望别人做某件事，或者希望某种情况发生。')
 if(isV(h)&&root==='続ける'&&env.previous?.head.form?.startsWith('連用'))note('前接动词连用形，表示把前面的动作继续下去。')
 step(s)
 if(m.path.length<2)m.path=[]
}

function particlesInContext(t,g,env){
 const s=t.s,first=g.first,p=env.prev,n=/^[?？、。!！.…」』）)\s]+$/u.test(env.next)?'':env.next
 if(!particle(first))return
 const mark=(cat,meaning,tip)=>{
  t.m.cat=cat;t.g=meaning
  if(tip)setForm(t.m,'',tip)
 }
 if(s==='か'){
  if(n==='どう'||p==='どう'&&env.line.includes('かどうか'))mark('助词','是否','「かどうか」把“是否……”作为后面动词的内容。')
  else if(/^(?:何|なに|どこ|いつ|誰|だれ|どれ|どちら|どの|いくつ|幾つ|どなた)$/.test(p)&&!['どう','な'].includes(n)){
   mark('副助词','某个、某种','疑问词加「か」可以表示不确定的人、事物或地点。')
  }else if(!n||['な','い','ね','しら','よ'].includes(n)){
   mark('终助词','表示提问','用在句末构成问句。问得是否客气，要结合前面的表达判断。')
  }else mark('助词','是否、或者','可以把一个问题嵌入句中，也可在不同选项间表示选择。')
 }else if(s==='を')mark('格助词','动作对象或经过处','这里读 o。「道を歩く」中的「を」标出经过的地方。')
 else if(s==='は'&&/[てで]$/.test(p)&&isV(env.previous?.head))mark('提示助词','与て形连用，提示条件或反复','「～ては」可表示“每当……就……”。接「いけない」等会表示禁止。')
 else if(s==='は')mark('提示助词','提出话题或对比','作助词时写作「は」，读 wa。')
 else if(s==='へ')mark('格助词','向、往','作助词时写作「へ」，读 e。')
 else if(s==='が')mark(first.sub==='接続助詞'?'接续助词':'格助词',first.sub==='接続助詞'?'不过、可是、铺垫下文':'标出主语或对象')
 else if(s==='に'&&isNa(env.previous?.head))mark('助词','使前面的词修饰动作','な形容词常用「～に」修饰动词。')
 else if(s==='じゃ'&&p)mark('助词','「では」的口语缩约','可以提示地点、时间或条件。「今じゃ」即「今では」，意为“如今”。')
 else if(s==='で'&&p==='まま')mark('格助词','保持前面的状态','「このままで」是保持现在的样子。')
 else if(s==='の'){
   if(first.sub==='終助詞')mark('终助词','说明或轻声询问','上扬时常用来问，下落时也可以说明自己的感受。')
   else if(first.sub==='連体化')mark('连体助词','的、与……有关','用前一个词修饰后面的名词。')
   else if(n==='は'||n==='が'||n==='を')mark('助词','把前面的内容当作名词','例如「好きなのは」相当于“喜欢的是……”。')
   else mark('助词','连接、说明')
 }else if(s==='ね')mark('终助词','征求认同、缓和语气')
 else if(s==='よ')mark('终助词','提醒、告诉对方')
 else if(s==='や'&&first.sub==='終助詞')mark('终助词','随口感叹或自言自语')
 else if(s==='って'&&(/言|聞|思/.test(n)||/」|』/.test(p)))mark('引用助词','引用说法或想法','这里的「って」可用较正式的「と」来理解。')
 else if(s==='と'&&/^(?:どんなに|いくら|たとえ)/.test(env.line)&&/う$/.test(p))mark('接续助词','即使……也、无论……都','意向形接「と」可表示让步。这里和表示程度的词呼应。')
 else if(s==='と'&&(/^(?:言|思|聞|話|呼)/.test(n)||!n&&env.previous?.head.pos==='動詞'))mark('格助词','引用内容','常接在说的内容或所想的话后面。歌词里的「言う」有时会在下一行出现。')
 else if(s==='も'&&/[てで]$/.test(p)&&isV(env.previous?.head))mark('提示助词','和て形合用，表示“即使……”等','「～ても」可表示让步。「～てもいい」则表示允许或可以。')
 else if(s==='も'&&/^(?:何|だれ|誰|どこ)$/.test(p)&&/(?:ない|ず|ません)/.test(env.line))mark('提示助词','和否定呼应，表示全都不……')
 else if(s==='ながら')mark('接续助词','一边……一边……','接在动词连用形后，表示两个动作同时进行，也可能表示让步。')
 else if(s==='でも'&&/^(いつ|誰|だれ|どこ|何|何度)$/.test(p))mark('副助词','无论……都……')
 else if(s==='でも'&&/かまわない|構わない/.test(n))mark('助词','即使是……')
 else if(s==='で'&&n==='も'&&/かまわない|構わない/.test(env.line))mark('助词','与「も」连用表示即使')
 else if(s==='な'&&p==='か')mark('终助词','和「か」组成「かな」')
}
function partsForStudy(g){
 if(g.parts.length<2)return []
 let prev
 return g.parts.map((x,i)=>{
  let what=''
  if(i===0&&g.compound)what='名词'
  else if(i===0&&x.pos==='名詞')what=partOf(x)
  else if(i===0&&g.nominalized)what='形容词词干'
  else if(i===0&&x.form?.startsWith('連用'))what=x.form==='連用タ接続'?'连用形 · 接て或た':'连用形'
  else if(i===0&&x.form?.startsWith('未然'))what='未然形'
  else if(i===0&&x.form==='仮定形')what='假定形'
  else if(x.type==='特殊・タ')what=x.text.endsWith('ら')?'条件':'过去或完成'
  else if(x.base==='ます'&&aux(x))what='礼貌助动词ます'
  else if(x.base==='です'&&aux(x))what='礼貌助动词です'
  else if(x.base==='だ'&&aux(x))what=x.text==='な'?'连体接续':x.text==='なら'?'条件':'判断助动词だ'
  else if(x.base==='たい'&&aux(x))what='愿望助动词たい'
  else if(x.base==='ない'&&aux(x)||x.base==='ぬ'&&aux(x)||x.text==='ん'&&prev?.base==='ます')what='否定'
  else if(x.text==='う'&&aux(x))what=/^(だろ|でしょ)$/.test(prev?.text)?'推测或确认':'意向'
  else if(x.text==='さ'&&g.appearanceStem)what='接样态「そう」'
  else if(x.text==='さ'&&g.nominalized)what='名词化后缀'
  else if(x.sub==='接尾'&&['れる','られる','せる','させる'].includes(x.base))what='接续形式「'+x.base+'」'
  else if(particle(x)&&/^[てで]$/.test(x.text)&&(g.parts[i+1]?.type==='特殊・タ'||g.parts[i+1]?.base==='ます'))what='～'+x.text+'いる，省略い'
  else if(isV(x)&&/^[てで]る$/.test(x.base))what='缩约自～'+x.base[0]+'いる'
  else if(isV(x)&&x.sub==='非自立')what='补助表达「'+x.base+'」'
  else if(particle(x)&&x.text==='ば')what='条件'
  else what=partOf(x)
  prev=x
  return [x.text,what]
 })
}
function analyze(line,nodes,d){
 const groups=makeGroups(nodes)
 const surface=groups.map(g=>surfaces(g.parts))
 const text=line.replace(/[\s　。!?？！…、，「」『』（）()…〜~♪]+/gu,'')
 const tokens=groups.map((g,i)=>{
  const {head,parts,root}=g,s=surface[i],pos=head.pos||''
  if(!pos||!sym.test(s))return {s,k:'',r:'',g:'',b:s,n:'',pos}
  const prev=surface[i-1]||'',next=surface[i+1]||''
  const env={line:text,prev,next,previous:groups[i-1],following:groups[i+1]}
  const {g:meaning,k,r,reading,valency}=gloss(root,s,d,head,parts,text,prev,next,g.compound)
  const m={cat:partOf(head),tags:[],notes:[],path:[]}
  if(valency)m.valency=valency
  if(head.isolated)setForm(m,'多种写法',({'いる':'单独写成「いる」时，常指存在（居る，一段），也可能指需要（要る，五段）。这里先按前一种展示。','くる':'这里先按「来る」展示。写成假名时，也可能是「繰る」等其他词。','する':'这里先按表示做事的「する」展示。写成假名时，也可能是「擦る」等其他词。'})[root])
  if(root==='一緒'&&next==='に')m.cat='名词'
  if(reading&&root!==s&&reading!==root&&reading!==k)m.reading=reading
  const t={s,k,r,g:meaning,b:root,n:'',pos,m}
  if(head.unknown){
   if(!meaning)setForm(m,'需核对','离线词典没有可靠分析，可能是人名、特殊写法或口语。请结合原声核对。')
   return t
  }
  particlesInContext(t,g,env)
  verbInfo(g,t,m,env)
  if(parts.length>1&&(isV(head)||isA(head)||isNa(head)||parts.some(x=>aux(x))))m.parts=partsForStudy(g)
  if(head.pos==='名詞'&&head.sub==='非自立'&&/^[んの](?:だ|です|でしょ|だった|じゃない)/.test(s)){
   t.g='说明、强调前面的情况'
   t.m.cat='说明表达'
   m.tags=m.tags.filter(x=>x!=='非过去形')
   m.notes=m.notes.filter(x=>!x.startsWith('可表示当前状态'))
   if(s[0]==='ん'){
     t.m.path=['の'+s.slice(1),s]
     setForm(m,'口语缩约','这里的「ん」来自「の」，用来交代情况或原因。')
   }
  }
  if(s==='で'&&aux(head)&&head.base==='だ'&&(prev==='だけ'||prev==='まま'||next==='も')){
    t.g=next==='も'?'与「も」组成「でも」':prev==='だけ'?'只凭……、只在……':'保持前面的状态'
    m.cat='助动词';m.tags=['连用形'];m.notes=['「だ」的连用形「で」可以连接后文，具体作用要看前后的搭配。']
  }
  if(head.pos==='名詞'&&head.sub==='非自立'&&s==='ん'&&/^(?:だ|です)/.test(next))t.g='「の」的口语形式'
  if(root==='何度'&&!/気温|角度|温度/.test(text))setForm(m,'','「度」常用来计算次数，和「何」合读 なんど。')
  if(g.compound)setForm(m,'','名词「'+g.compound+'」加「する」构成动词，词尾按「する」变化。')
  return t
 })
 if(tokens.map(t=>t.s).join('')!==line)throw Error('分词结果与原句不符，请核对文字。')
 const focus=window.jpStudy.usage?.(line,tokens,groups)||null
 window.jpStudy.context?.(line,tokens,groups,focus)
 if(window.jpStudy.identify)tokens.forEach((t,i)=>{
   const seed=window.jpStudy.identify(t,groups[i])
   if(seed)t.m.conj=seed
 })
 return {tokens,focus}
}
window.jpStudy={analyze,setForm,partOf}
})();
