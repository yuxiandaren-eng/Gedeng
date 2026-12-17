// Contextual learner glosses for high-confidence uses only. Keep the dictionary
// meaning available and never prefix arbitrary translations with a negation.
;(()=>{
'use strict'
const actions={
 '食べる':'吃','食う':'吃','見る':'看','飲む':'喝','読む':'读','書く':'写','聞く':'听','歌う':'唱','言う':'说','話す':'说话','伝える':'告诉对方','歩く':'走','待つ':'等','会う':'见面','逢う':'见面',
 '行く':'去','いく':'去','来る':'来','くる':'来','帰る':'回去','買う':'买','する':'做','取る':'拿','作る':'做','使う':'用','学ぶ':'学','勉強する':'学习','練習する':'练习','連絡する':'联系','出かける':'出门',
 '休む':'休息','眠る':'睡','寝る':'睡觉','起きる':'起床','働く':'工作','聞き取る':'听懂','探す':'找','送る':'送','見つける':'找到','助ける':'帮忙','遊ぶ':'玩','教える':'教','思い出す':'想起','続ける':'继续','変わる':'改变','変える':'改变','笑う':'笑','飛ぶ':'飞','泣く':'哭','走る':'跑','踊る':'跳舞','考える':'考虑','抱きしめる':'抱紧','戻る':'回去','開ける':'打开','閉める':'关上'
}
const unable={'使える':'不能用','戻せる':'没法复原','言える':'说不出口','会える':'见不到','話せる':'说不了','食べられる':'吃不了','いける':'去不了','行ける':'去不了','眠れる':'睡不着','読める':'读不了','覚えられる':'记不住','思い出せる':'想不起来','歌える':'唱不了','隠せる':'藏不住','かくせる':'掩饰不住','終われる':'没法结束','聞き取れる':'听不清','できる':'做不到','出来る':'做不到'}
const no={'変わる':'不会改变','わかる':'不明白','分かる':'不明白','終わる':'还没结束','終わらせる':'不让它结束','忘れる':'不忘记','知る':'不知道','見える':'看不见','聞こえる':'听不见','思う':'不这样想','ある':'没有','要る':'不需要','構う':'不介意、没关系','かまう':'不介意、没关系','悲しむ':'不再难过','心配する':'不担心','止まる':'不停','変える':'不改变'}
function context(line,tokens,groups,focus){
 const entries=tokens.map((t,i)=>({t,g:groups[i],i})).filter(x=>x.t.m)
 const text=line.replace(/[\s　]/gu,'')
 for(let j=0;j<entries.length;j++){
  const {t,g,i}=entries[j],m=t.m,v=t.b,s=t.s
  if(!m||g.head.unknown)continue
  const p=entries[j-1]?.t,n=entries[j+1]?.t,p2=entries[j-2]?.t
  const pre=p?.s||'',after=n?.s||'',tags=m.tags,has=x=>tags.includes(x)
  const memo=why=>{if(why&&!m.notes.includes(why))m.notes.unshift(why)}
  const show=(meaning,why)=>{
   if(meaning&&meaning!==t.g){
    if(t.g&&!m.basic)m.basic=t.g
    t.g=meaning
   }
   memo(why)
  }
  const use=(meaning,why)=>{t.g=meaning;memo(why)}
  if(s==='はっと'&&t.pos==='副詞')use('猛地、突然一惊','「はっと」常用来描写受惊或忽然注意到什么时的反应。')
  if(s==='やっぱ'||s==='やっぱり')use('果然、还是','「やっぱ」是「やっぱり」的口语短形。')
  if(s==='だれ'&&after==='も'&&entries[j+2]?.t.s==='が')use('和「もが」合用，指每个人')
  if(s==='あと'&&/^(何度|何回|もう|少し|一度)/.test(after))use('还、再')
  if(s==='の'&&g.head.sub==='非自立'&&/^(が|は|を|も)$/.test(after))use('把前面的事或人当作名词','「～のは」可以提出话题，例如「歌うのは」表示“唱歌这件事”。')
  if(v==='そう'&&/^(言|思|話)/.test(after))use('这样、那么')
  if(v==='そう'&&has('样态'))m.cat='样态助动词'
  if(v==='そう'&&has('传闻'))m.cat='传闻助动词'
  if(v==='裏'&&pre==='路地')use('小巷深处、背街','和前面的「路地」合在一起读「路地裏（ろじうら）」，指背街小巷。')
  if(v==='早い'&&/(?:朝|夜|時間|出発|起きる|起きるの)(?:が|は|も)?早/.test(text))use('（时间）早')
  if(v==='けむる'&&/雨|霧|霞/.test(text))use('朦胧、模糊','「雨にけむる」形容被雨笼罩，看不清楚的样子。')
  if(v==='シャツ')use('衬衫、上衣')
  if(v==='改札'&&/改札を出/.test(text))use('检票口、闸机口')
  if(v==='争う'&&/夜|二人|君と|きみと|けんか/.test(text))use('争执、争吵')
  if(v==='閉じる'&&/目を閉/.test(text))use('闭上（眼睛）')
  if(v==='伸ばす'&&/手を伸/.test(text))use('伸出（手）')
  if(v==='飲む'&&/息を飲/.test(text)&&p2?.s==='息')use('屏住呼吸','「息を飲む」形容吃惊、紧张或看得入神而屏息。这里的「飲む」不按喝东西理解。')
  if(v==='解かす'&&/心を解/.test(text))use('解开、化解（心结）','这里用把纠结解开的意象来写心情。也可能与「溶かす」的读音相呼应。')
  if(v==='返す'&&pre==='寄り'&&/波|海/.test(text))use('再涌来、反复涌来','和前面的「寄り」一起读，描写波浪反复靠近。')
  if(v==='胸'&&/心|思い|住ん|残/.test(text))use('胸口、心里')
  if(v==='瞳')use('眼眸、瞳孔')
  if(v==='すく'&&/駅|電車|車内|店|道/.test(after))use('人少、空荡')
  if(v==='つく'&&/^ついて(?:く|いく|行く)$/.test(s+after)&&!/電気|火|明かり|灯り/.test(text))use('跟随、跟上','「ついていく」表示跟着前面的人走。「ついてく」常省略「い」。')
  if(v==='みせる'&&p?.pos==='形容詞'&&pre.endsWith('く'))use('表现出……的样子','前面的形容词用「く」形，说明表现出来的样子。')
  if(v==='済む'&&/ずに$/.test(pre))use('免于……、不用……也行','「～ずに済む」表示避免了某种结果，或无需做某事。')
  if(/^(?:だす|出す|すぎる|過ぎる)$/.test(v)&&p?.pos==='動詞'&&p.m.tags.includes('连用形')){
    const excess=v.endsWith('ぎる')
    use(excess?'过于……、……过头了':'开始……、突然……起来',excess?'动词连用形接「すぎる」，表示超过适度的范围。':'接在动词连用形后，表示某个动作开始发生。')
    m.cat='复合动词后项';delete m.valency
  }
  if(v==='てる'&&t.pos==='動詞'&&g.head.sub==='非自立')delete m.valency
  if(v==='ご存じ'||v==='ご存知')use('知道、了解（尊敬说法）')
  if(v==='名前'&&pre==='お'&&/お名前を伺/.test(text))use('名字、姓名','询问对方的名字时，用接头词「お」表达敬意。')
  if(v==='伺う'&&/名前|意見|質問|一つ|お話/.test(text))use('请教、询问或听取')
  if(v==='すみません'&&g.head.pos==='感動詞'){
   use('对不起、劳驾、谢谢','可道歉、引起别人注意，也可在受帮助时表达过意不去。')
   window.jpStudy.setForm(m,'礼貌表达','这是固定寒暄语，通常直接作为一个整体理解。')
  }
  if(focus?.at===i&&has('请求')&&focus.kind==='礼貌请求'&&/いただけ|頂け|もらえ|くれ|ください/.test(s)){
    show(/ないで/.test(focus.form)?'请不要……':s==='ください'?'请……':'能请您……吗','这里用来向对方提出请求。'+(has('否定')?'「ませんか」或「ないでしょうか」能让请求听起来更委婉。':''))
    continue
  }
  if(has('られる · 多义')||has('被动或尊敬')||has('自发或被动')){
   if(/^(先生|部長|社長|お客様|お客さま|お父様|お母様)$/.test(p2?.s)&&/^(が|は)$/.test(pre))memo('前面提到受尊重的人，可先考虑尊敬用法。仍需看句子的其他成分。')
   if(/^(に|から)$/.test(pre)&&/^(叱る|褒める|呼ぶ|怒る|笑う|助ける|殴る|追う)$/.test(v))memo('「に／から」前若是做动作的人，这里优先考虑被动。')
   if(['見る','来る','食べる'].includes(v)&&focus?.at===i&&/自问|问句/.test(focus.kind)){
    const base={'見る':'看','来る':'来','食べる':'吃'}[v]
    memo('如果在谈条件是否允许，可以理解为“能'+base+'吗”。若在谈某位长辈的行为，还需考虑尊敬用法。')
   }
   continue
  }
  if(has('使役')||has('使役被动'))continue
  if(has('なら条件')&&['君','きみ','あなた'].includes(v))show('如果是你')
  if(has('否定')&&/^(君|きみ|あなた|僕|ぼく|私)$/.test(v)&&/じゃ|では/.test(s))show('不是'+t.g.split(/[（；、]/)[0])
  if(t.pos!=='動詞')continue
  const past=has('过去形'),neg=has('否定'),wish=has('愿望')
  const a=Object.hasOwn(actions,v)?actions[v]:''
  const state=has('持续')||has('进行或持续')||has('状态持续')||has('反复或习惯')
  if(focus?.at===i&&focus.kind==='礼貌邀请'&&a){
    show('要不要一起'+a+'？','「ません」在这个邀请里与「か」一起理解，不能只看否定词尾。')
  }else if(wish&&a)show((past?'当时':'')+(neg?'不想':'想')+a)
  else if(wish&&v==='やる'&&/[てで]$/.test(pre))show('想为对方做……')
  else if(wish&&v==='合う'&&p?.pos==='動詞')show('想互相……')
  else if(has('ないで')&&(!after||/^(よ|ね|ください|くれ|ほしい|欲しい|そう)$/.test(after)||after===s||focus?.at===i||/離さないで[（(]離れないで/.test(text))){
    const want=/^(ほしい|欲しい)$/.test(after)
    const avoid={'行く':'走、别去','いく':'走、别去','離す':'放开','離れる':'离开','忘れる':'忘记','泣く':'哭','急ぐ':'着急','言う':'说','心配する':'担心'}[v]||a
    if(avoid)show((want?'希望别':'别')+avoid)
  }else if(has('ないで')){
    if(a)show('没'+a+'就……')
  }else if(neg&&has('否定连接')){
    if(v==='できる'&&/言葉にでき/.test(text))show('没法用言语表达','「言葉にする」表示说出来。「言葉にできず」说的是没能把感受说出来。')
    else if(v==='さす'&&/傘/.test(text))show('没撑伞就……')
    else if(v==='いく'||v==='行く')show(/どこも/.test(text)?'哪儿也不去':'不去……')
    else if(v==='変わる')show('仍旧不变')
    else if(Object.hasOwn(unable,v))show(unable[v])
    else if(Object.hasOwn(no,v))show(no[v])
    else if(a)show('不'+a+'就……')
  }else if(neg&&has('て形')&&/^(いい|良い|大丈夫|も)$/.test(after)&&/なくても?(?:いい|良い|大丈夫)/.test(text)){
    const work=v==='心配する'?'担心':a
    if(work)show('不用'+work,'和后面的「いい」等一起理解，表示没有必要去做。')
  }else if(neg&&has('否定疑问')&&focus?.kind==='礼貌邀请或询问'){
    memo('形式上是否定疑问。仅凭这个词还不足以确定在问情况还是在邀请。')
  }else if(neg&&!has('请求')&&!has('ば形')&&!has('たら形')&&!has('条件')&&!has('推测或确认')){
    if(v==='いる'&&g.head.type.startsWith('五段'))show('不需要','这里的「いる」是五段动词「要る」。表示人或动物在某处的「いる」是一段动词，否定形为「いない」。')
    else if(v==='いる')show(past?'当时不在':'不在、没有')
    else if(Object.hasOwn(unable,v))show((past?'当时':'')+unable[v])
    else if(Object.hasOwn(no,v))show((past?'当时':'')+no[v])
    else if(a&&has('进行或持续'))show((past?'当时':'')+'没在'+a)
    else if(a)show((past?'没':'不')+a)
  }else if(!neg&&state&&!has('意向形')&&!has('て形')){
    if(v==='待つ')show(past?'当时一直在等':'一直在等')
    if(v==='見つめる'||v==='見る')show(past?'当时在看':'在看')
    if(v==='泣く')show(past?'当时在哭':'在哭')
    if(v==='逃げる')show(past?'那时在逃避或逃跑':'在逃避或逃跑')
    if(v==='開く'&&m.valency==='自动词')show(past?'当时开着':'开着','说的是打开之后保持的状态。')
    if(v==='食う')show('在吃、平时吃（随意）','可以问对方现在有没有在吃，也可能关心对方近来是否正常吃饭。')
    if(v==='食べる')show(has('反复或习惯')?'经常吃':past?'当时在吃':'在吃、平时吃')
    if(v==='知る')show(past?'当时知道':'知道、了解')
    if(v==='続ける'&&p?.pos==='動詞')show(past?'那时一直……':'一直在……')
    if(v==='歌う')show(past?'当时在唱':has('反复或习惯')?'经常唱':'在唱')
  }
 }
}
window.jpStudy.context=context
})();
