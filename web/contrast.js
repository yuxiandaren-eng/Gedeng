// A learner paradigm belongs to the dictionary head, not to the entire
// surface string. No projection of tense from an embedded or quoted clause.
;(()=>{
'use strict'
const E=window.kanaEngine
const baseKana=/^[ぁ-ゖー]+$/u
const godan={
  'う':['わ','い','った'],'つ':['た','ち','った'],'る':['ら','り','った'],
  'む':['ま','み','んだ'],'ぬ':['な','に','んだ'],'ぶ':['ば','び','んだ'],
  'く':['か','き','いた'],'ぐ':['が','ぎ','いだ'],'す':['さ','し','した']
}
const phonetic=s=>s.replace(/[ァ-ヶ]/g,x=>String.fromCharCode(x.charCodeAt(0)-96))
function identify(t,g){
 const h=g.head,root=t.b
 if(!t.m||!root||!h||h.unknown||h.sub==='接尾'||g.nominalized||t.m.whole||t.m.lemma||root!==g.root)return
 const kind=({'五段动词':'5','一段动词':'1','サ变动词':'s','カ变动词':'k','い形容词':'i','な形容词':'na'})[t.m.cat]
 if(!kind||root.length>14||/[_*！？、。]/.test(root)||t.m.cat==='说明表达')return
 if(kind==='s'&&!root.endsWith('する')||kind==='k'&&!['来る','くる'].includes(root))return
 if(kind==='1'&&!root.endsWith('る')||kind==='5'&&!godan[root.at(-1)]||kind==='i'&&!root.endsWith('い'))return
 if(kind==='5'&&(/(?:ござる|問う|乞う|請う|厭う|のたまう|給う|賜う|来る|くる|する)$/.test(root)||/行ウ音便/.test(h.type)))return
 if(t.m.tags.includes('尊敬语')&&root==='なる'||t.m.tags.includes('谦让语Ⅰ')&&root==='する')return
 if(kind==='i'&&/^(?:無い|ない|よろし|いない)$/.test(root))return
 if(kind==='s'&&h.type!=='サ変・スル'||kind==='1'&&/^(?:てる|でる|うる|得る)$/.test(root))return
 if(kind==='na'&&/^(?:そう|よう|みたい|はず|大|無|同じ)$/.test(root))return
 let read=''
 if(g.compound)read=E.hiragana(g.parts[0].reading||'')+'する'
 else if(h.text===root)read=E.hiragana(h.reading||'')
 else if(kind==='k')read='くる'
 else if(kind==='s'&&root==='する')read='する'
 else if(kind==='na')read=E.hiragana(h.reading||'')
 else if(baseKana.test(root))read=root
 else {
   const stem=root.slice(0,-1)
   if(stem&&h.text.startsWith(stem)&&h.reading){
    const cut=h.text.length-stem.length
    read=E.hiragana(cut?h.reading.slice(0,-cut):h.reading)+root.slice(-1)
   }else read=t.m.reading||''
 }
 if(!baseKana.test(read)||kind==='5'&&root.at(-1)!==read.at(-1))return
 if(kind==='5'&&root==='行く'&&read==='ゆく')return
 // Leave irregular or conflicting dictionary readings for manual review.
 if(kind==='1'&&!read.endsWith('る')||kind==='s'&&!read.endsWith('する')||kind==='i'&&!read.endsWith('い'))return
 let sound=read
 const from=E.hiragana(h.reading||''),say=phonetic(h.sound||'')
 if(g.compound)sound=phonetic(g.parts[0].sound||g.parts[0].reading||'')+'する'
 else if(from&&say&&from.length===say.length){
   let n=0;while(n<read.length&&n<from.length&&read[n]===from[n])n++
   if(n)sound=say.slice(0,n)+read.slice(n)
 }
 if(!baseKana.test(sound)||read.at(-1)!==sound.at(-1)&&kind!=='na')sound=read
 return [kind,read,sound]
}
function endings(base,kind,word){
 let stem=base.slice(0,-1),a,i,p
 if(kind==='5'){
   if(word==='ある'||word==='有る'||word==='在る'){
    return [base,'あります','ない','ありません',base==='ある'?'あった':stem+'った','ありました','なかった','ありませんでした']
   }
   const [na,mi,ta]=godan[word.at(-1)]||[]
   if(!na)return
   a=stem+na;i=stem+mi;p=stem+ta
   if(['いく','逝く'].includes(word)||word.endsWith('行く'))p=stem+'った'
   if(/(?:いらっしゃる|おっしゃる|仰る|くださる|下さる|なさる|為さる)$/.test(word))i=stem+'い'
 }else if(kind==='1'){a=i=stem;p=stem+'た'}
 else if(kind==='s'){a=i=base.slice(0,-2)+'し';p=i+'た'}
 else if(kind==='k'){a=base==='来る'?'来':'こ';i=base==='来る'?'来':'き';p=i+'た'}
 else if(kind==='i'){
   if(word==='いい')stem='よ'
   return [base,base+'です',stem+'くない',stem+'くありません',stem+'かった',stem+'かったです',stem+'くなかった',stem+'くありませんでした']
 }else if(kind==='na'){
   return ['だ','です','ではない','ではありません','だった','でした','ではなかった','ではありませんでした'].map(s=>base+s)
 }else return
 return [base,i+'ます',a+'ない',i+'ません',p,i+'ました',a+'なかった',i+'ませんでした']
}
function paradigm(t){
 const seed=t.m?.conj
 if(!Array.isArray(seed)||seed.length!==3||!t.b||t.m.lemma&&t.m.lemma!==t.b)return
 const [kind,read,sound]=seed
 const words=endings(t.b,kind,t.b),kana=endings(read,kind,t.b),pron=endings(sound,kind,t.b)
 if(!words||!kana||!pron)return
 return words.map((s,i)=>{
   const sound=kind==='na'?pron[i].replace(/では(ない|ありません|なかった|ありませんでした)$/,'でわ$1'):pron[i]
   return {s,k:kana[i],r:E.romanize(sound)}
 })
}
window.jpStudy.identify=identify
window.jpStudy.paradigm=paradigm
})();
