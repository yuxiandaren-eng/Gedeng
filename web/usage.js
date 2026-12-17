// Interpret speech acts separately from word endings. A question mark is
// evidence for intonation, not proof of a speaker's status or intent.
;(()=>{
'use strict'
const {setForm}=window.jpStudy
const polite='礼貌体（丁寧語）',respect='尊敬语',humble='谦让语Ⅰ',solemn='谦让语Ⅱ（郑重语）'
const honor={
 'いらっしゃる':[respect,'「行く・来る・いる」的尊敬说法，抬高移动或在场的人。'],
 'おっしゃる':[respect,'「言う」的尊敬说法，表示受尊重的人说话。'],
 '召し上がる':[respect,'「食べる・飲む」的尊敬说法，用在受尊重的人的动作上。'],
 'なさる':[respect,'「する」的尊敬说法。'],
 'くださる':[respect,'「くれる」的尊敬说法，抬高为我方做事或给我方东西的人。'],
 'ご存じ':[respect,'「知っている」的尊敬说法。'], 'ご存知':[respect,'「知っている」的尊敬说法。'],
 '伺う':[humble,'用「伺う」说自己一方去拜访、询问或听取，借此尊重动作指向的人。'],
 '拝見する':[humble,'「見る」的谦让说法。以自己一方看对方的作品、资料等来表达敬意。'],
 '拝見':[humble,'与「する」等合用，是「見る」的谦让表达。'],
 '拝聴する':[humble,'谦称自己听取了受尊重者的发言或演奏。'],
 '差し上げる':[humble,'「あげる」的谦让说法，抬高接受一方。'],
 '申し上げる':[humble,'向受尊重的人说，是「言う」的谦让说法。'],
 'お目にかかる':[humble,'「会う」的谦让说法，表示自己有机会拜见对方。'],
 '申す':[solemn,'郑重地说自己一方说了什么、叫什么名字。'],
 'いたす':[solemn,'「する」的郑重说法，用来向听者郑重叙述自己一方的动作。'],
 '致す':[solemn,'作「する」的郑重说法时，叙述自己一方的动作。'],
 '参る':[solemn,'表示来、去时，是面向听者的郑重说法。另有“吃不消”等普通用法。'],
 '存じる':[solemn,'「思う・知る」的郑重说法。'],
 'ござる':['丁寧語','「あります／です」可分别郑重地说成「ございます／でございます」。']
}
const derived={'歌える':'歌う','会える':'会う','逢える':'逢う','言える':'言う','行ける':'行く','書ける':'書く','読める':'読む','飲める':'飲む','歩ける':'歩く','話せる':'話す','走れる':'走る','聞ける':'聞く','泳げる':'泳ぐ','戻せる':'戻す','隠せる':'隠す','かくせる':'かくす','終われる':'終わる','笑える':'笑う','呼べる':'呼ぶ','帰れる':'帰る','飛べる':'飛ぶ','待てる':'待つ','使える':'使う','思い出せる':'思い出す'}
const stems={'読み':'読む','書き':'書く','帰り':'帰る','待ち':'待つ','会い':'会う','聞き':'聞く','越し':'来る','話し':'話す','伝え':'伝える','入り':'入る','使い':'使う','持ち':'持つ','召し':'召す','渡し':'渡す','かけ':'かける','尋ね':'尋ねる','迎え':'迎える','送り':'送る','見せ':'見せる','願い':'願う','呼び':'呼ぶ','急ぎ':'急ぐ','休み':'休む','教え':'教える','分かり':'分かる'}
Object.assign(derived,{'譲れる':'譲る','眠れる':'眠る','頼める':'頼む','弾ける':'弾く','話し合える':'話し合う','聞き取れる':'聞き取る','探せる':'探す','踊れる':'踊る','遊べる':'遊ぶ','言い出せる':'言い出す'})
function features(entries,line){
 const flag=(t,tag,hint)=>{if(t?.m)setForm(t.m,tag,hint)}
 for(let i=0;i<entries.length;i++){
  const {t,g}=entries[i],prev=entries[i-1]?.t,n=entries[i+1]?.t,n2=entries[i+2]?.t
  const v=t.b,s=t.s,after=n?.s||'',pre=prev?.s||''
  if(!t.m||g.first.unknown)continue
  if((v==='かかる'||v==='かかれる')&&pre==='に'&&entries[i-2]?.t.s==='目'&&entries[i-3]?.t.s==='お'){
    t.g='拜见、见面'
    flag(t,humble,'「お目にかかる」整体是「会う」的谦让表达，意思是拜见对方。')
    t.m.lemma='お目にかかる'
    delete t.m.valency
  }
  if(s==='なさい'&&/お(?:やすみ|休み)なさい/.test(line)){
   t.g='与前词合用，表示晚安'
   t.m.tags=[];t.m.notes=[];flag(t,'固定问候','「おやすみなさい」作为晚安问候时，通常整体理解。')
  }else if(v==='なさる'&&s==='なさい'&&prev?.pos==='動詞'&&prev.m.tags.includes('连用形')){
   t.g='要求对方做……'
   flag(t,'指示','「なさい」来自「なさる」，接在动词连用形后常用于长辈、老师等对晚辈的指示。')
  }else if(Object.hasOwn(honor,v)){
   let [tag,note]=honor[v]
   if(v==='くださる'&&/^(?:ください|下さい)$/.test(s)&&g.head.form?.startsWith('命令')){
    note='「くださる」的命令形。用于「～てください」等请求时，表达的是礼貌的“请……”。'
   }
   flag(t,tag,note)
  }
  if((v==='いただく'||v==='頂く'||v==='いただける'||v==='頂ける')&&g.head.pos==='動詞'){
   const favor=/[てで]$/.test(pre)&&prev.pos==='動詞'
   const pref=/[おご御][一-龯ぁ-ん]{1,6}(?:を)?(?:いただけ|頂け)/.test(line)
   if(favor&&prev.m.tags.includes('使役')){
    t.g='承蒙允许，由我方做……'
    flag(t,humble,'「～（さ）せていただく」从受益方来讲自己获得允许，实际做事的是我方。是否合适要看场景。')
    flag(t,'得到许可','与「～ていただく」对照，后者通常是请别人为我方做事。')
   }else if(favor||pref)flag(t,humble,favor?'「～ていただく」从我方受益的角度说请别人做事，表达对做事者的敬意。':'「お／ご～いただく」把对方的帮助说成自己接受的好意，借此表达敬意。')
   else if(/お茶|ご飯|食事|コーヒー|菓子|ケーキ/.test(line)||/^いただきます$/.test(line)){
    flag(t,'谦让表达','可指恭敬地接受，也常用于吃、喝。用餐前的「いただきます」是固定问候语。')
   }else flag(t,humble,'作「もらう」的谦让说法是接受、领受。也有吃、喝的用法，需要结合宾语判断。')
   if(v.endsWith('ける')){
    flag(t,'可能形','「いただける」是「いただく」的可能形式，常用于委婉地请求帮助。')
    if(!t.m.path.length)t.m.path=[v]
    t.m.path.unshift(v.slice(0,-2)+'く')
   }
  }
  if(v==='おる'&&/おります|おりました|おりません/.test(s))flag(t,solemn,'用「おる」郑重地说明自己一方在某处。')
  if(v==='お前')flag(t,'随意称呼','可用于非常熟悉的人，有时显得粗鲁。对陌生人或长辈应谨慎使用。')
  if(['俺','あたし','僕','ぼく'].includes(v))flag(t,'人称','第一人称。选择哪一种说法和人物、关系、场合有关。')
  if(t.pos==='動詞'&&(g.head.potentialSource||Object.hasOwn(derived,v))&&!(v==='弾ける'&&t.k.startsWith('はじ'))){
    const from=g.head.potentialSource||derived[v]
    if(from==='譲る'&&v==='譲れる'){
      t.g=t.m.tags.includes('否定')?'不能让步、不能割舍':'能让出、可以让步'
      t.m.notes.push('「譲る」本义为让出。用在原则或心意上，「譲れない」常表示无法让步或不愿放弃。')
    }
    flag(t,'可能形','「'+v+'」常作「'+from+'」的可能形式，表示能力或条件是否允许。')
    if(!t.m.path.length)t.m.path=[v]
    if(t.m.path[0]!==from)t.m.path.unshift(from)
  }
  if((v==='く'||v==='いく'||v==='行く')&&/[てで]$/.test(pre)&&g.head.sub==='非自立'){
    if(v==='く'){
     t.g='逐渐……、继续……';t.b='いく';t.m.cat='补助动词'
     t.m.path=[pre+'いく',pre+'く']
     flag(t,'口语缩约','「～ていく」常省掉「い」。可表示动作远离说话人，或某种变化向后延续。')
    }else flag(t,'补助用法','接在て形后，可表示动作逐渐远离或状态继续变化。')
  }
  if((v==='くる'||v==='来る')&&/[てで]$/.test(pre)&&g.head.sub==='非自立')flag(t,'补助用法','表示动作朝说话人而来，或某种变化逐渐显现。')
  if(v==='くれる'&&/[てで]$/.test(pre))flag(t,'为我方做','「～てくれる」从说话人受益的角度看对方的动作。')
  if(v==='みる'&&/[てで]$/.test(pre)&&g.head.sub==='非自立'){
    t.g=t.m.tags.includes('愿望')?'想试着……':'试着……'
    flag(t,'尝试','接在动词て形后，「みる」表示先试着做，再看会怎样。')
  }
  if(v==='おく'&&/[てで]$/.test(pre)&&g.head.sub==='非自立'){
    t.g='预先……、保持……'
    flag(t,'准备或保留','「～ておく」可表示为之后做准备，或让某种状态保持下去。')
  }
  if(v==='する'&&pre==='と'&&entries[i-2]?.t.m?.tags.includes('意向形'))flag(t,'正要或试图','前面是意向形。「～ようとする」表示正要做或试着做。')
  if(/^(欲しい|ほしい)$/.test(v)&&/[てで]$/.test(pre)&&t.m.tags.includes('过去形'))t.g='当时希望……'
  if(v==='やる'&&/[てで]$/.test(pre)){
    t.g='为对方做……';flag(t,'授受表达','「～てやる」可以表示为对方做某事，语气较随意，也可能显得居高临下。')
  }
  if(v==='合う'&&entries[i-1]?.g.head.form?.startsWith('連用')){t.g='互相……';flag(t,'复合动词','前接动词连用形，表示双方互相做前面的动作。')}
  if(v==='きれる'&&entries[i-1]?.g.head.form?.startsWith('連用')&&t.m.tags.includes('否定')){t.g='无法彻底……';flag(t,'复合动词','「～きれない」表示没法做完、做尽或完全做到。')}
  if(v==='そう'&&prev&&['接尾','特殊'].includes(g.head.sub)){
   const before=entries[i-1].g
   const stem=before.parts.at(-1)?.form?.startsWith('連用')
   if(before.head.pos==='動詞'&&stem){t.g='眼看就要……';flag(t,'样态','接动词连用形，可以从迹象推断某事就要发生，也能描述看上去的状态。')}
   else if(prev.m.tags.includes('词干')||before.head.sub==='形容動詞語幹'&&prev.b===prev.s){
    t.g='看起来……';flag(t,'样态','接形容词词干，说明从外表或迹象得到的印象。')
   }else if(/^そう(?:だ|です)/.test(s)&&prev.m?.tags.includes('普通形')){t.g='听说……';flag(t,'传闻','接完整的普通形，表示转述所听到的消息。')}
  }
  if(t.s==='て'||t.s==='で')continue
  const stem=v.replace(/^[おご御]/,'')
  const precedingPrefix=/^[おご御]$/.test(pre)&&prev?.pos==='接頭詞'
  const prefixed=precedingPrefix||/^[おご御].+/.test(v)
  if(prefixed&&v.length&&(!/^お前|^ごめん/.test(v))){
    const eligible=precedingPrefix&&(g.head.pos==='動詞'&&g.head.form?.startsWith('連用')||g.head.sub==='サ変接続'||stems[stem])||
      ['ご覧','お越し','お待ち','お帰り','お願い','ご利用','ご連絡','ご案内','お話','お話し','お知らせ','お手伝い','お届け','お持ち','お迎え'].includes(v)
    const directed='对自己一方朝向对方的动作使用这种说法，表达对对方的敬意。'
    const act=v==='ご覧'?'見る':stems[t.s]||stems[stem]||(g.head.pos==='動詞'?v:stem+'する')
    if(eligible&&after==='に'&&n2?.b==='なる'){
      const msg='「'+(precedingPrefix?pre:'')+s+'になる」是「'+act+'」的尊敬表达，抬高做动作的人。'
      flag(t,respect,msg);flag(n2,respect,msg)
      n2.g='与前文合用，尊敬做动作的人'
      delete n2.m.valency
      n.g='连接「お／ご～」与「なる」'
      if(precedingPrefix&&stems[s]&&g.head.pos==='名詞'){
       t.m.lemma=act;t.m.cat='动词连用形';t.m.path=[act,s];delete t.m.reading
       const verbGloss={'読み':'读、阅读','書き':'写','話し':'说、讲','持ち':'拿、持有','待ち':'等候','帰り':'回来、回去','聞き':'听、问','入り':'进入','伝え':'传达'}
       if(verbGloss[s])t.g=verbGloss[s]
      }
      const base=(precedingPrefix?pre:'')+s+'に'
      n2.m.path=Array.from(new Set([act,base+'なる',...n2.m.path.slice(1).map(x=>base+x)]))
      if(v==='ご覧')t.g='看（尊敬说法）'
    }else if(eligible&&n?.b==='くださる'){
      const msg='「お／ご～ください」礼貌地请对方做某事。这里对应「'+act+'」。'
      flag(t,respect,msg)
    }else if(eligible&&['する','いたす','致す'].includes(n?.b)){
      const msg='「お／ご～'+n.b+'」是谦让表达。'+directed
      flag(t,humble,msg);flag(n,humble,msg)
      n.g='与前文合用，谦称我方的动作'
      delete n.m.valency
    }else if(eligible&&precedingPrefix&&s.endsWith('です')&&/お帰りです|お出かけです/.test(line)){
      flag(t,respect,'用「お～です」礼貌地说受尊重者的动作。')
    }
  }
  if(['お茶','お酒','お料理','お菓子'].includes(v))flag(t,'美化语','这里的「お」常使说法更文雅，单凭这个前缀无法判断在尊敬谁。')
  if(v==='お'||v==='ご'||v==='御'){
    if(t.pos==='接頭詞'){t.g='礼貌前缀';flag(t,'','可能表达尊敬、谦让或美化。请和后面的词或句型一起看。')}
  }
 }
}

function usage(text,tokens,groups){
 const entries=tokens.map((t,i)=>({t,g:groups[i]})).filter(x=>x.t.m)
 if(!entries.length)return null
 const line=text.replace(/[ 　\t♪]+/g,'')
 features(entries,line)
 // A quotation may close with 「～かな」って. Treat the question as quoted.
 const terminal=/[?？]/.test(line)
 const prefix=terminal?line.split(/[?？]/)[0]:line
 const end=prefix.replace(/[。！!、，…~〜～.]+$/u,'').replace(/[」』](?:って|と)?$/,'').replace(/[）)]+$/,'')
 let consumed=0,index=-1
 for(let i=0;i<tokens.length;i++){
   const t=tokens[i]
   consumed+=t.s.replace(/[ 　\t♪]+/g,'').length
   if(consumed>end.length)break
   if(t.m)index=i
 }
 const last=tokens[index],bs=tokens.slice(0,index+1).filter(t=>t.m)
 const prev=bs.at(-2),third=bs.at(-3)
 if(!last)return null
 const endingQ=last.s==='か'&&last.pos==='助詞'&&last.m.cat!=='副助词'
 const action=endingQ?(prev||last):last
 const tgs=action.m.tags
 const formality=tgs.includes(polite)
 const politeQuestion=formality||/(?:です|ます|ません|ました|でした|でしょう)か$/.test(end)
 const negative=tgs.includes('否定')
 const note=(kind,form,explanation,who=action,tag='')=>{
   if(tag&&who?.m)setForm(who.m,tag,'')
   return {kind,form,note:explanation,at:tokens.indexOf(who)}
 }
 if(tgs.includes('得到许可'))return note(endingQ?'请求许可':'承蒙允许','～（さ）せていただく','说话人把自己要做的事表述为得到他人许可，并从中受益。'+(endingQ?'常相当于“能允许我……吗？”':'这层关系是否成立，要看具体场合。'))
 if(tgs.includes('指示'))return note('指示','动词连用形＋なさい','常用来直接要求对方做事。即便来源于尊敬动词，也不宜直接当作对上级的礼貌请求。')
 if(last.s==='な'&&prev?.pos==='動詞'&&prev.s===prev.b){
   last.g='禁止或感叹'
   return note('禁止或感叹','动词辞书形＋な','常见的直接制止说法，相当于“别……”。拖长语调或自言自语时，也可能是在感叹。')
 }
 if(endingQ&&/そうですか$/.test(end)&&(action.b==='そう'||action.s==='です'&&third?.s==='そう')&&!tgs.some(x=>x==='样态'||x==='传闻')){
   last.g='疑问或回应'
   return note('询问或回应','そうですか','升调常是在问“是这样吗？”。降调也常是回应对方，表示“原来如此”。')
 }
 if(endingQ&&/(?:では|じゃ)ないですか$/.test(end)){
   return note('求证或提醒','～じゃないですか','可以问“不是……吗？”，也常用来请对方认同、提醒对方或表达惊讶。需结合语调判断。',action,'否定疑问')
 }
 const favor=end.match(/(て|で)(いただけ|頂け|もらえ|くれ|ください|下さ[いら])(?:(?:ます|ません)(?:でしょう)?|ないでしょう)か$/)
 const nominalFavor=end.match(/([おご御])([一-龯ぁ-ゖ]{1,7}?)(いただけ|頂け|ください|下さ[いら])(?:(?:ます|ません)(?:でしょう)?|ないでしょう)か$/)
 if(favor||nominalFavor){
   const hum=/(?:いただけ|頂け)/.test(end),give=/くださ|下さ/.test(end)
   const pattern=favor?'～'+favor[0]:nominalFavor[1]+'～'+nominalFavor[0].slice(1+nominalFavor[2].length)
   return note('礼貌请求',pattern,
    (hum?'从接受帮助的一方来说，请对方帮忙。':give?'对对方的动作表示尊敬，同时请对方帮忙。':'用问句请对方帮忙。')+'可以理解为“能麻烦您……吗？”',action,'请求')
 }
 if(terminal&&/[てで](?:くれない|もらえない|くれる|もらえる)$/.test(end)){
   return note('口语请求','～てくれる？／～てくれない？','可以借问句请对方帮忙。熟人之间常用，也可能真在询问对方的意愿。',action,'请求')
 }
 if(/[てで]も(?:いい|良い|よろしい|宜しい)(?:です|でしょう)?か$/.test(end)){
   return note('征求许可','～てもいいですか／よろしいでしょうか','在确认自己做某事是否可以。「よろしいでしょうか」语气更加郑重。',action,'征求许可')
 }
 if(/[てで]は(?:いけません|いけない|だめです|駄目です)$/.test(end)){
   return note('禁止','～てはいけない','表示不允许做某事。这里说明规则或限制。')
 }
 if(/(?:なくて(?:も)?(?:いい|良い|大丈夫)|なくてかまわない)(?:んだ|のだ|です|んです)?(?:よ|ね)?$/.test(end)){
   return note('没有必要','～なくて（も）いい','表示不用做也可以，可以用来让对方放心。')
 }
 if(/(?:なければ|なくては|なきゃ|なくちゃ)(?:いけない|ならない|いけません|なりません)(?:んだ|のだ|よ|ね)?$/.test(end)){
   return note('义务','～なければならない 等','两个否定合起来，表达非做不可的意思。')
 }
 if(/ないで(?:ください|下さい|くれ|ほしい|欲しい|ね|よ)?$/.test(end)&&bs.slice(-3).some(t=>t.m.tags.includes('ないで'))){
  if(/ほしい|欲しい/.test(end))return note('希望对方别做','～ないでほしい','说话人表达自己不希望对方做某事。')
  const politeRequest=/(?:ください|下さい)$/.test(end)
  return note(politeRequest?'礼貌请求':'否定请求',politeRequest?'～ないでください':'～ないで',
    politeRequest?'礼貌地请对方别做某事。':'放在句末常表示“别……”。没有后文时要留意，歌词也可能在下一行接出另一个动作。',bs.slice(-3).find(t=>t.m.tags.includes('ないで')),'请求')
 }
 if(/(?:[てで]ください|[てで]下さい|[おご御][^。、]{1,8}ください)$/.test(end)&&last.b==='くださる')return note('礼貌请求',/[てで](?:ください|下さい)$/.test(end)?'～てください':'お／ご～ください','请对方做前面的动作。这里的「ください」形态上来自动词命令形，却可用于礼貌请求。',last,'请求')
 if(/ましょうか$/.test(end))return note('提议或主动帮忙','～ましょうか','「ましょう」是礼貌意向形。加「か」后，可以商量一起做，也可能是问“我来做吧？”',action,'提议')
 if(/ましょう(?:よ|ね)?$/.test(end))return note('礼貌提议','～ましょう','常邀请对方一起做某件事，也可说明接下来要做的事。')
 if(/(?:の|ん)ですか$/.test(end)&&endingQ&&action.m.cat==='说明表达')return note('询问缘由或情况','～んですか／のですか','在已有线索的基础上，请对方说明情况或确认推测。「ん」是「の」的口语形式。',action,'询问')
 if(/(?:でしょう|でしょ)か$/.test(end)&&endingQ)return note('委婉发问','～でしょうか','用推测的形式把问题问得更委婉。礼貌程度和对动作主体的尊敬是两回事。',action,'疑问')
 if(/だろうか$/.test(end)&&endingQ)return note('推想或自问','～だろうか','相当于“会……吗、究竟……呢”。可能是在自言自语，也可能向别人发问。',action,'自问或疑问')
 if(/(?:でしょ|でしょう|だろう|だろ)$/.test(end)&&tgs.includes('推测或确认')){
   if(terminal)return note('寻求确认','～でしょ？／～だろう？','倾向于请对方认同，接近“……对吧？”「でしょ」是「でしょう」的口语短形。',action,'求确认')
   return note('推测或确认','～だろう／でしょう','语调平缓时常表示推测，上扬时也可向对方求证。')
 }
 if(end.endsWith('かな')&&last.s==='な'&&prev?.s==='か'&&prev.pos==='助詞'){
   last.g='和「か」合起来表示疑惑'
   prev.g='和「な」组成「かな」'
   return note('自问或轻声询问','～かな','常带“不知道会不会……”的语气。可能在想自己的问题，也可能轻声问对方。',third||prev,'自问或疑问')
 }
 if(endingQ&&end.endsWith('ませんか')){
   if(tgs.includes('尝试'))return note('礼貌邀请','～てみませんか','建议对方试做某事，或邀请对方一起试一试。「みる」在这里表示尝试。',action,'否定疑问')
   const stative=['ある','いる','おる','ござる','知る','分かる','わかる','できる','思う','見える','聞こえる','構う','かまう','違う','感じる','要る','降る','鳴る'].includes(action.b)||/(?:ありません|ございません|ていません|でいません)か$/.test(end)||/が[^。、]*ませんか$/.test(end)
   if(!stative&&action.pos==='動詞'&&!tgs.some(v=>/可能形|られる|被动|尊敬|谦让|进行|状态/.test(v))){
     return note(/一緒に|いっしょに|よかったら|よければ/.test(end)?'礼貌邀请':'礼貌邀请或询问','动词＋ませんか',
     '形式是「ます」的否定「ません」加疑问助词「か」。邀请时相当于“要不要一起……？”也可依语境询问是否不做。',action,'否定疑问')
   }
   return note('礼貌问句','～ませんか','否定疑问形式，可能是在确认情况或征求认同。具体含义取决于动词和说话场景。',action,'否定疑问')
 }
 if(/かどうか$/.test(end))return note('间接疑问','～かどうか','把“是否……”作为一个整体。歌词里的后续动作可能写在下一句。')
 if(endingQ&&tgs.includes('意向形'))return note('提议或自问','意向形＋か','可以提出一起做的建议，也可以表示说话人还在考虑怎么做。')
 if(endingQ){
   const courtesy=politeQuestion?'礼貌':'普通体'
   const message=/(?:ました|でした)か$/.test(end)?'询问过去或已经完成的事。':(politeQuestion?'用礼貌的句尾向听者提问。':'句尾的「か」表示提问，普通体加「か」有时听起来比较直接。')
   return note(courtesy+'问句',politeQuestion?(end.endsWith('ですか')?'～ですか':end.endsWith('ましたか')?'～ましたか':end.endsWith('でしたか')?'～でしたか':'～ますか'):'普通体＋か',
    message+(negative?'这里还含否定，可以问“没有……吗？”':'')+(tgs.includes(respect)?'动词本身还有尊敬用法。':''),action,negative?'否定疑问':'疑问')
 }
 if(terminal){
   if(last.s==='の'&&last.pos==='助詞')return note('口语问句','～の？','句尾的「の」结合问号，常用来探问或确认对方的情况。',last,'疑问')
   if(last.s==='か'&&last.m.cat==='副助词')return note('省略问句','疑问词＋か？','这里也可能是在重复或确认一个不确定的人或事物，需听语气。')
   return note(formality?'礼貌问句':'口语问句','句末疑问语调','原句带问号，可能借上扬语调发问。没有「か」也可以提问。',last,'疑问')
 }
 if(end.endsWith('ね')&&last.s==='ね')return note('征求认同或缓和语气','～ね','可以邀请听者认同，也可以让话语听起来柔和。是否真在提问，需要听语调。')
 if(end.endsWith('の')&&last.s==='の'&&last.pos==='助詞'&&last.m.cat==='终助词')return note('说明或询问','句末的「の」','落调时可说明自己的想法或情况。上扬时也可能在问对方，文字本身不足以确定。')
 if(/(?:ん|の)(?:だ|です)(?:よ|ね)?$/.test(end)&&bs.slice(-2).some(t=>t.m.cat==='说明表达'))return note('说明语气','～んだ／～んです','用于补充缘由、说明情况或强调感受。口语里常用「ん」代替「の」。')
 if(end.includes('かどうか'))return note('间接疑问','～かどうか','把“是否……”作为后面动词的内容，整句不一定是在提问。')
 if(/[てで](?:欲しかった|ほしかった)$/.test(end)&&tgs.includes('过去形'))return note('回顾当时的愿望','～てほしかった','表示那时希望某事发生或希望对方做某事。是否实现要看上下文。')
 if(/[てで](?:欲しい|ほしい)(?:です)?$/.test(end)&&tgs.includes('愿望'))return note('希望对方做','～てほしい','说明说话人希望对方采取某个行动，或希望某件事发生。直接对别人说时，有时显得要求较强。')
 const honorWord=bs.find(t=>t.m.tags.some(x=>[respect,humble,solemn].includes(x)))
 if(honorWord){
   const kind=honorWord.m.tags.find(x=>[respect,humble,solemn].includes(x))
   return note(kind,honorWord.s,kind===respect?'抬高做动作或处于这种状态的人。':kind===humble?'用我方朝向对方的动作来表达对对方的敬意。':'向听者郑重叙述自己一方的行为或情况。',honorWord)
 }
 return null
}
window.jpStudy.usage=usage
})();
