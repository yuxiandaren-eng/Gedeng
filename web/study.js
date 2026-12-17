// Study metadata is derived locally. Older courses keep their exact token
// boundaries, lyric clocks, hand-entered readings, notes and translations.
const studyEdition=4
const localFocusExamples={
 '礼貌邀请':['～ませんか','「ます」变成「ません」，再接「か」。用问句邀请，给对方留出选择的余地。','一緒に歩きませんか → 要不要一起散步？'],
 '礼貌邀请或询问':['邀请和否定疑问','同样的词尾可以是邀请，也可能是在核实一个否定的事实。留意「一緒に」「よかったら」等邀请线索。','よかったら、明日も来ませんか → 方便的话，明天也来吗？'],
 '礼貌问句':['丁寧語＋か','「です／ます」体现对听者的礼貌。「か」放在句末表示询问，时态和肯定、否定要看它前面的词尾。','来ましたか → 来了吗？　来ませんでしたか → 没来吗？'],
 '普通体问句':['普通体＋か','接在普通形后面可以直接发问。名词和な形容词在这个位置一般省去判断词「だ」。','元気か → 还好吗？　元気ですか → 您还好吗？'],
 '口语问句':['用语调提问','熟人交谈时可以省掉「か」，靠语调表示疑问。歌词里的旋律未必和说话时的语调相同。','明日も来る？ → 明天也来吗？'],
 '自问或轻声询问':['～かな','「か」后加「な」，常用来表达自己还拿不准的事情。','明日も会えるかな → 不知道明天还能不能见面。'],
 '推想或自问':['～だろうか','把推测和疑问结合起来，可以直接发问，也可以是在心里想。','間に合うだろうか → 能赶得上吗？'],
 '寻求确认':['～でしょ？','如果说话人觉得对方也知道答案，就可能用这种问法求证。','この歌、知ってるでしょ？ → 这首歌你知道的吧？'],
 '委婉发问':['～でしょうか','口气比直接用「ですか」更委婉。说话人不一定是在作推测。','何時からでしょうか → 请问几点开始？'],
 '询问缘由或情况':['～のですか／～んですか','说明表达加上「か」，可以表示对已有线索感到好奇，想知道更多。','どうしたんですか → 怎么了？'],
 '提议或主动帮忙':['～ましょうか','说话人可以提出要一起做的事，也可以主动承担某件事。','荷物を持ちましょうか → 我来帮你拿行李吧？'],
 '礼貌提议':['～ましょう','把「ます」换成「ましょう」构成礼貌意向形，常用来邀请或提议。','一緒に歌いましょう → 一起唱吧。'],
 '间接疑问':['～かどうか','把两种可能性放在一起，后面常接知道、询问、确认等动词。','行くかどうか決めていない → 还没决定去不去。'],
 '征求许可':['～てもいいですか','动词て形接「もいい」，再用问句征求许可。','ここに座ってもいいですか → 我可以坐在这里吗？'],
 '否定请求':['～ないで','动词ない形接「で」。独立成句时常用来请对方别做。','急がないで → 别着急。'],
 '回顾当时的愿望':['～てほしかった','愿望的时间由「ほしい」的过去形「ほしかった」表示，前面的て形说明希望发生什么。','そばにいてほしかった → 当时希望你陪着我。']
}
function defaultGrammar(line,result){
 const {tokens,focus}=result
 const raw=tokens.map(t=>({text:t.s,pos:t.pos,base:t.b}))
 const first=window.explainLine(line,raw)
 const example=localFocusExamples[focus?.kind]
 if(focus?.form==='～てみませんか')return ['～てみませんか','把表示尝试的「～てみる」换成礼貌的邀请形式。','一緒に歌ってみませんか → 要不要一起试着唱一唱？']
 if(focus?.kind==='请求许可'||focus?.kind==='承蒙允许')return [focus.form,'得到对方或第三方的允许，对自己一方有益，实际行动的是自己一方。是否适合这样说，要看真实的许可和受益关系。','私から説明させていただきます → 请允许我来说明。']
 if(focus?.kind==='指示')return [focus.form,'是较直接的指示，常见于家长、教师等对晚辈说话。','早く寝なさい → 早点睡。']
 if(focus?.kind==='询问或回应')return ['そうですか','说话时的升降调会让听者理解成确认信息或接受信息。','そうですか ↗ 是吗？　そうですか ↘ 原来如此。']
 if(focus?.kind==='求证或提醒')return ['～じゃないですか','否定疑问的形式可以用来让对方注意或认同某件事。','もう春じゃないですか → 这不都春天了吗？']
 if(focus?.kind==='口语请求')return [focus.form,'亲近的人之间，可以用普通形问句请求对方做事。','少し待ってくれない？ → 能等我一下吗？']
 if(example)return [...example]
 if(focus?.kind==='礼貌请求'){
   if(/^[おご御]/.test(focus.form)&&/いただけ|頂け/.test(focus.form))return [focus.form,'把对方的帮助看作我方接受的好意，借此委婉提出请求。','ご連絡いただけますか → 可以请您联系我吗？']
   if(/いただけ/.test(focus.form))return ['请求对方帮忙','动词て形接「いただけませんか」，从受惠一方的角度提出请求。','もう一度教えていただけませんか → 能麻烦您再教我一遍吗？']
   if(/ないで/.test(focus.form))return ['～ないでください','动词ない形加「でください」，用来请对方不要做某事。','ここで走らないでください → 请不要在这里跑。']
   return [focus.form,'向对方提出请求时，选用的句式和双方的关系、场合有关。','もう一度言ってください → 请再说一遍。']
 }
 if(focus?.kind==='说明语气')return ['～んだ／～のだ','用来交代情况、补充缘由或强调发现。接名词、な形容词时，常加「な」。','今は休みなんだ → 现在正在休息呢。']
 if(focus?.kind==='说明或询问')return ['句末的「の」','语调和前后句会影响用途。陈述自己的情况时，句尾的「の」还能使话听起来柔和。','もう帰るの？ → 已经要回去了吗？']
 if(focus?.kind==='没有必要')return ['～なくて（も）いい','动词ない形去掉「い」，接「くて（も）いい」，表示不必做。','無理しなくていいよ → 不用勉强自己。']
 if(focus?.kind==='义务')return ['～なければならない','这种双重否定形式表示必须做前面的动作。','もう出なければならない → 得出发了。']
 if(focus?.kind==='征求认同或缓和语气'&&/原形|分词练习|～[はがにをよね]$/.test(first[0]))return ['～ね','在句末常用来分享感受、征求认同或让语气柔和。','いい天気ですね → 天气真好啊。']
 if(tokens.some(t=>t.m?.tags.includes('たら形')))return ['～たら／～だら','动词、形容词等的た形接「ら」，可表示假设条件或先后关系。「たら」不必然表示过去。','雨が降ったら帰ろう → 下雨的话就回去吧。']
 const verb=tokens.findLast(t=>t.m?.tags?.length&&['動詞','形容詞','名詞'].includes(t.pos))
 const tags=verb?.m?.tags||[]
 if(focus&&['谦让语Ⅰ','谦让语Ⅱ（郑重语）','尊敬语'].includes(focus.kind)){
   const source=tokens[focus.at]
   if(focus.kind==='尊敬语')return ['尊敬语与礼貌语','用尊敬语来抬高做动作的人。再接「ます」时，还向听者表达礼貌。','先生がおっしゃいました → 老师说了。']
   if(/いただ|頂/.test(source?.s)&&/[てで](?:いただ|頂)/.test(line))return ['～ていただく','把对方做的事说成自己接受的帮助。','先生に教えていただきました → 老师教了我。']
   if(focus.kind==='谦让语Ⅰ')return ['谦让语Ⅰ','叙述自己一方朝向对方的动作，借此对动作所指向的人表示敬意。','明日、先生の研究室に伺います → 明天去老师的研究室拜访。']
   return ['谦让语Ⅱ（丁重語）','向听者郑重说明自己一方的动作或情况。','林と申します → 我姓林。']
 }
 if(tags.includes('结果状态'))return ['～てある','有人预先做过某个动作，结果保持到现在或所说的时间。','机に紙が置いてある → 桌上放着纸。']
 if(verb?.m.cat==='な形容词'&&/です|だっ|では|じゃ/.test(verb.s)){
  return ['な形容词作谓语','礼貌说法可以接「です」。过去用「でした」，否定可用「ではありません」。描述名词才常接「な」。','静かな部屋 → 安静的房间　部屋は静かです → 房间很安静。']
 }
 if(verb?.m.cat==='い形容词'&&(tags.includes('过去形')||tags.includes('否定'))&&!tags.includes('愿望')){
  return ['い形容词的变化','去掉「い」，接「かった」表示过去，接「くない」表示否定，接「くなかった」表示过去否定。','寒い → 寒かった → 寒くなかった（过去不冷）']
 }
 if(tags.includes('传闻'))return ['传闻的「そうだ」','接普通形，转述从别人那里听到的消息。','雨が降るそうだ → 听说会下雨。']
 if(tags.includes('样态'))return ['样态的「そうだ」','接动词连用形或形容词词干，表示根据迹象推测或描述印象。','雨が降りそうだ → 看样子要下雨了。']
 if(tags.includes('尝试'))return ['～てみる','用动词て形接「みる」，表示试着做，看看结果如何。','自分で歌ってみる → 我自己试着唱唱。']
 if(tags.includes('状态持续')&&!/ようと|ろうと|こうと/.test(line))return ['～ている · 状态','变化发生后，结果还维持着。这个用法要结合动词的意义来判断。','窓が開いている → 窗户开着。']
 if(tags.includes('使役被动'))return ['使役被动','强调自己受别人安排或要求去做某事。','手紙を読まされた → 被要求读了信。']
 if(tags.includes('使役'))return ['使役形','五段动词常接「せる」，一段动词常接「させる」。依场景可表示要求或允许。','子どもに選ばせる → 让孩子选。']
 if(tags.includes('られる · 多义')||tags.includes('被动或尊敬'))return ['～れる／～られる','先找做动作的人和受影响的人。对于一段动词，可能和被动形式相同，有些场景还表示尊敬。','食べられる → 能吃、被吃，或尊敬地说某人吃。']
 if(tags.includes('可能形'))return ['可能形','表示能力或条件允许。五段动词常把末尾改为同一行的え段假名，再加「る」。','書く → 書ける → 書けない（不能写）']
 if(tags.includes('列举'))return ['～たり～たりする','从多种活动或状态中选出有代表性的几项，用「たり／だり」列举。','読んだり書いたりする → 读读写写。']
 if(tags.includes('条件')&&/なきゃ/.test(verb.s))return ['～なきゃ','「なければ」的口语缩约。用在句尾时常省略「いけない」等后半部分。','もう帰らなきゃ → 得回去了。']
 if(tags.includes('ば形'))return ['～ば','以假定形接「ば」表示条件。想知道结果，要继续看后面的内容。','時間があれば行く → 有时间就去。']
 if(tags.includes('口语缩约')&&/てた|でた/.test(verb.s))return ['～ていた／～でいた','口语省去「い」，说的是过去正在进行的动作或一直维持的状态。','ずっと待ってた → 当时一直在等。']
 if(tags.includes('意向形')&&!/ようと|ろうと|こうと/.test(line))return ['意向形','可以表示说话人的打算或向对方发出邀请。','そろそろ帰ろう → 差不多该回去了。']
 if(tags.includes('愿望')&&/たい|たく|たかっ/.test(verb.s))return ['～たい','动词连用形加「たい」表达愿望。「たくない」是不想，「たかった」是当时想。','もう一度会いたい → 想再见一次。']
 if(tags.includes('否定')&&tags.includes('过去形')&&/原形|分词练习|動詞のた形|～[はがにを]$/.test(first[0]))return ['过去的否定','动词普通体常用「～なかった」，礼貌体常用「～ませんでした」。','見なかった／見ませんでした → 没看。']
 if(first[0].includes('原形')&&verb?.m?.path?.length)return [verb.m.cat+'的变化','点开上面的词条，可以对照原形、接续和词尾的作用。',verb.m.path.join(' → ')]
 return first
}
async function analyzeLesson(jp){
 const [d,parts]=await Promise.all([lexicon(),window.kanaEngine.morphemes(jp)])
 const result=window.jpStudy.analyze(jp,parts,d)
 return {tokens:result.tokens,usage:result.focus,grammar:defaultGrammar(jp,result),studyEdition}
}
function keepExisting(line,auto){
 const old=line.tokens
 if(!old?.length||old.map(x=>x.s).join('')!==line.jp)return
 let offset=0
 const spans=auto.tokens.map(t=>{const a=offset;offset+=t.s.length;return {a,b:offset,t}})
 const goal=spans[auto.usage?.at]
 let i=0
 offset=0
 for(let j=0;j<old.length;j++){
   const t=old[j],a=offset,b=offset+t.s.length;offset=b
   while(i<spans.length-1&&spans[i].b<=a)i++
   const fresh=spans[i]
   if(goal&&a<=goal.a&&b>goal.a)line.usage={...auto.usage,at:j}
   if(!fresh||!fresh.t.m||fresh.a>a||fresh.b<b)continue
   t.pos||=fresh.t.pos
   t.m=structuredClone(fresh.t.m)
   if(fresh.t.s!==t.s||t.b&&t.b!==t.s&&t.b!==fresh.t.b)delete t.m.conj
   if(fresh.t.g&&fresh.t.g!==t.g&&!t.customGloss)t.m.contextual=fresh.t.g
   if(fresh.t.s!==t.s){t.m.whole=fresh.t.s;t.m.lemma=fresh.t.b}
   else if(!t.b||t.b===t.s)t.b=fresh.t.b
 }
 line.studyEdition=studyEdition
}
async function prepareStudy(s,stillCurrent){
 const memo=new Map()
 for(const l of s.lines){
  if(l.studyEdition===studyEdition||!l.jp)continue
  if(!stillCurrent())return
  if(!memo.has(l.jp)){
    if(memo.size%40===39)await wait(0)
    memo.set(l.jp,await analyzeLesson(l.jp))
  }
  keepExisting(l,memo.get(l.jp))
 }
}
