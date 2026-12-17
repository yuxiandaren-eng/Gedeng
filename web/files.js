// Local-only text decoders and Word processing. Only word/document.xml is read.
// Attachments, linked objects, macros and external document resources never run.
const textTypes=/\.(txt|lrc|srt|vtt|docx)$/i
const audioTypes=/\.(mp3|m4a|aac|wav|mp4|ogg|oga|flac|opus|webm|weba)$/i
let wordHints=new Map(),sourceText=null,importTrackName='',pendingBook=0
function decodeText(bytes,encoding='auto'){
 if(encoding!=='auto')return {text:new TextDecoder(encoding).decode(bytes),encoding}
 if(bytes[0]===0xff&&bytes[1]===0xfe)return decodeText(bytes,'utf-16le')
 if(bytes[0]===0xfe&&bytes[1]===0xff)return decodeText(bytes,'utf-16be')
 for(const enc of ['utf-8']){
  try{return {text:new TextDecoder(enc,{fatal:true}).decode(bytes),encoding:enc}}catch{}
 }
 const results=['gb18030','shift_jis','big5'].map(enc=>{
  const item=decodeText(bytes,enc)
  const count=re=>(item.text.match(re)||[]).length
  item.score=5*count(/[ぁ-ゖ]/g)+2*count(/[ァ-ヶ]/g)+2*count(/[我是了爱这的没们你他说着在上地有去过让也想远见风和来]/g)+.2*count(/[一-龯]/g)-10*count(/[�\x00-\x08\ue000-\uf8ff]/g)-1.6*count(/[｡-ﾟ]/g)
  return item
 })
 return results.sort((a,b)=>b.score-a.score)[0]
}
async function readDocumentXML(file){
 if(file.size>32*1024*1024)throw Error('词本超过 32 MB。请去掉大图，或另存为纯文本再试。')
 const bytes=new Uint8Array(await file.arrayBuffer())
 const view=new DataView(bytes.buffer),u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
 const bad=()=>{throw Error('这份文件无法作为 Word 词本读取。请用 Word 或 WPS 另存为未加密的 .docx。')}
 let eocd=bytes.length-22
 while(eocd>=Math.max(0,bytes.length-65557)&&u32(eocd)!==0x06054b50)eocd--
 if(eocd<0||u32(eocd)!==0x06054b50||u16(eocd+8)!==u16(eocd+10))bad()
 let pos=u32(eocd+16)
 for(let i=0;i<u16(eocd+10);i++){
  if(pos+46>eocd||u32(pos)!==0x02014b50)bad()
  const n=u16(pos+28),name=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+n))
  if(name!=='word/document.xml'){pos+=46+n+u16(pos+30)+u16(pos+32);continue}
  const method=u16(pos+10),size=u32(pos+20),full=u32(pos+24),local=u32(pos+42)
  if((u16(pos+8)&1)||local+30>bytes.length||u32(local)!==0x04034b50||![0,8].includes(method))bad()
  if(full>12*1024*1024)throw Error('文档正文过长，请仅保留歌词或分开导入。')
  const start=local+30+u16(local+26)+u16(local+28)
  if(start+size>bytes.length)bad()
  const part=bytes.subarray(start,start+size)
  let xml
  if(method===0)xml=new TextDecoder().decode(part)
  else{
   const reader=new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
   const dec=new TextDecoder()
   let length=0;xml=''
   for(;;){
    const {done,value}=await reader.read();if(done)break
    length+=value.byteLength
    if(length>full){await reader.cancel();bad()}
    xml+=dec.decode(value,{stream:true})
   }
   if(length!==full)bad()
   xml+=dec.decode()
  }
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))bad()
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  if(doc.getElementsByTagName('parsererror').length||!doc.getElementsByTagNameNS('*','body').length)bad()
  return doc
 }
 bad()
}
const desc=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag))
const children=(node,tag)=>Array.from(node.children).filter(x=>x.localName===tag)
const textOf=node=>desc(node,'t').map(t=>t.textContent).join('')
const singer=/^(女声插句|男声插句|男声说唱|女声说唱|男声|女声|合唱|对唱|男生|女生)(?:[　\s：:]+|$)/
function wordContent(node){
 const readings=[]
 function collect(el){
  switch(el.localName){
   case 'del':case 'rt':case 'pPr':case 'rPr':case 'instrText':case 'drawing':case 'moveFrom':return ''
   case 't':return el.textContent
   case 'br':case 'cr':return '\n'
   case 'tab':return '\t'
   case 'ruby':{
    const base=desc(el,'rubyBase')[0],rt=desc(el,'rt')[0]
    const s=base?textOf(base):'',r=rt?textOf(rt).trim():''
    if(s&&r)readings.push({s,r})
    return s
   }
   default:return Array.from(el.children,collect).join('')+(el.localName==='p'?'\n':'')
  }
 }
 const collected=collect(node).trim()
 return {text:collected.replace(singer,'').trim(),voice:collected.match(singer)?.[1],readings}
}
function parseWordBook(doc){
 const body=desc(doc,'body')[0],tables=desc(body,'tbl'),lines=[],hints=new Map()
 let title='',hasRows=false
 const simple=(s)=>s.replace(/[\t\r\n]+/g,' ').trim()
 function add(orig,tr='',meta={}) {
   const jp=simple(orig),zh=simple(tr)
   if(!jp||/^(副歌|间奏|主歌|尾声|桥段|前奏|日文|原文|日文原词|日语歌词|日文歌词|日本語|歌詞)$/i.test(jp))return
   lines.push(jp+(zh?' | '+zh:''))
   if(meta.readings?.length||meta.voice)hints.set(jp,{voice:meta.voice,readings:meta.readings||[]})
 }
 for(const table of tables){
  let ja=0,zh=1
  for(const row of children(table,'tr')){
   const cells=children(row,'tc').map(wordContent)
   if(!cells.length)continue
   const cols=cells.map(c=>simple(c.text))
   const j=cols.findIndex(t=>/^(?:日文|日语|日本語|原文|原词|歌詞|歌词|原曲|日中对照)/.test(t)&&t.length<24)
   const c=cols.findIndex(t=>/^(?:中文|中国語|中译|翻译|译文|直译|汉语)/.test(t)&&t.length<20)
   if(j>=0&&(c>=0||cols.some(t=>/罗马音|ローマ字/.test(t)))){ja=j;zh=c;continue}
   if(cols.length>=2){
    if(/^\s*\d{1,4}[.、]?\s*$/.test(cols[0])&&cols.length>=3&&ja===0){ja=1;zh=2}
    const src=cells[ja]
    if(!src?.text)continue
    let tr=cells[zh]?.text||''
    if(cols.length>=3&&zh===1&&/^[a-zA-ZāīūēōĀĪŪĒŌà-ž\s'.?!()-]+$/i.test(tr)&&/[一-龯]/.test(cols[2]))tr=cols[2]
    const chunk=src.text.split(/\r?\n/).filter(Boolean),translated=tr.split(/\r?\n/).filter(Boolean)
    if(chunk.length>1&&chunk.length===translated.length)chunk.forEach((part,i)=>add(part,translated[i]))
    else add(src.text,tr,src)
    hasRows=true
   }else if(cells[0].text){
     cells[0].text.split(/\r?\n/).filter(Boolean).forEach(s=>add(s,'',cells[0]))
   }
  }
 }
 const paragraphs=children(body,'p').map(wordContent).filter(p=>p.text)
 if(hasRows&&paragraphs.length&&paragraphs[0].text.length<60)title=simple(paragraphs[0].text)
 if(!lines.length){
  for(const paragraph of paragraphs){
   const parts=paragraph.text.split(/\r?\n/).filter(Boolean)
   for(const s of parts){
    const pair=s.split(/\t+/);add(pair[0],pair.at(-1)!==pair[0]?pair.at(-1):'',paragraph)
   }
  }
 }
 if(!lines.length)throw Error('未找到歌词。可将日文或中日对照文字粘贴到输入框。')
 return {text:lines.join('\n'),title,hints}
}
function preserveReadings(line){
 const meta=wordHints.get(line.jp)
 if(!meta)return line
 if(meta.voice)line.voice=meta.voice
 const spans=[];let start=0
 for(const token of line.tokens){spans.push({start,end:start+token.s.length,token});start+=token.s.length}
 let previous=0
 for(const {s,r} of meta.readings){
  const a=line.jp.indexOf(s,previous),b=a+s.length
  if(a<0)continue
  previous=b
  const first=spans.find(q=>q.start===a),last=spans.find(q=>q.end===b)
  if(!first||!last)continue
  const group=spans.filter(q=>q.start>=a&&q.end<=b)
  if(/^[ぁ-ヿ]+$/u.test(r)&&group.length===1){first.token.k=r;continue}
  if(!/[A-Za-zāīūēō]/i.test(r))continue
  const words=r.split(/\s+/)
  if(group.length===1)first.token.r=r
  else if(words.length===group.length)group.forEach((x,i)=>x.token.r=words[i])
  else {
    const joined=group.map(q=>q.token.r).join('')
    if(joined.toLowerCase().replace(/[' -]/g,'')!==r.toLowerCase().replace(/[' -]/g,'')){
     first.token.r=r
     group.slice(1).forEach(x=>x.token.r='')
    }
  }
 }
 return line
}
async function acceptFiles(list){
 const files=Array.from(list||[])
 if(!files.length)return
 const docs=files.filter(f=>textTypes.test(f.name)),audio=files.filter(f=>!textTypes.test(f.name)&&(audioTypes.test(f.name)||f.type.startsWith('audio/')))
 if(docs.length+audio.length!==files.length)throw Error('请选择音频，或 LRC、TXT、SRT、VTT、DOCX 词本。旧版 .doc 请先另存为 .docx。')
 if(docs.length>1||audio.length>1)throw Error('一次请选择一首歌曲与一份词本。')
 if(audio[0])loadAudio(audio[0])
 if(docs[0])await loadText(docs[0])
}
