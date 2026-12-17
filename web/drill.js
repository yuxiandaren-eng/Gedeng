// A round is either one pass of the audio, or a demonstration and an answer
// on the same line. Only this transition chooses the next automatic target.
function nextPass(state, index, count) {
 if(state.mode!=='normal'&&!state.second)
   return {index,round:state.round,second:true}
 if(!state.rounds||state.round<state.rounds)
   return {index,round:state.round+1,second:false}
 if(index+1<count)return {index:index+1,round:1,second:false}
 return null
}
function lineStop(line,following,duration){
 let end=Math.min(line.end,following?.t??duration,duration)
 // Earlier versions estimated an end for start-only LRC. A held syllable can
 // outlast that estimate. Keep explicit word/subtitle stops and long interludes.
 const oldGuess=line.t+Math.min(7.5,Math.max(2.2,line.jp.length*.39))
 const inferred=line.autoEnd??(!line.words?.length&&Math.abs(oldGuess-end)<.0005)
 if(inferred){
   const limit=Math.min(following?.t??duration,duration)
   if(limit-end<=2.35&&limit-line.t<=10)end=limit
 }
 return end
}
const drill={mode:'normal',rounds:1,round:1,second:false,rest:0}
const practicing=()=>drill.mode!=='normal'||drill.rounds!==1
const myTurn=()=>drill.mode==='echo'&&drill.second&&drill.rest===0
const guided=()=>drill.mode==='follow'&&drill.second&&drill.rest===0
const gapSeconds=()=>[0,.5,1,2].includes(settings.gap)?settings.gap:.5
const backing=()=>[.3,.6,.8,1].includes(settings.guide)?settings.guide:.6
function clearPass(clearMode=false){
 drill.round=1;drill.second=false;drill.rest=0
 if(clearMode){drill.mode='normal';drill.rounds=1}
}
function drillStop(){
 return lineStop(current(),song.lines[idx+1],song.duration)
}
function passLabel(){
 if(!practicing())return ''
 if(!playing&&pos>=song.duration-.001)return '练习完成'
 if(drill.rest>0)return drill.second?(drill.mode==='follow'?'准备跟唱':'准备接唱'):'准备开始'
 if(myTurn())return hiddenWords.length?'生词接唱 · 点空白揭晓':'轮到你唱'
 if(guided())return url?'跟着原声唱':'跟着亮字唱'
 if(drill.mode!=='normal')return url?'先听一句':'先看一句'
 return '单句循环'
}
function roundLabel(){
 if(drill.rounds===1||(!playing&&pos>=song.duration-.001))return ''
 return drill.rounds===0?'第 '+drill.round+' 轮':'第 '+drill.round+' / '+drill.rounds+' 轮'
}
let lastSteps=''
function drawSteps(){
 const el=$('#steps'),enabled=practicing()
 el.hidden=!enabled;$('#nextline').hidden=enabled
 if(!enabled){lastSteps='';return}
 const fp=[drill.mode,drill.second,drill.round,!!drill.rest,drill.rounds,!!url,backing(),!!mute,settings.vol===0].join(':')
 if(lastSteps!==fp){
  lastSteps=fp
  const listen=url?'听原声':'看原句',vol=mute||!settings.vol?'已静音':Math.round(backing()*100)+'%'
  const answer=drill.mode==='follow'?(url?'跟唱 · 原声 '+vol:'跟着亮字唱'):'自己唱'
  const prompt=drill.mode==='normal'
   ?`<span class="step chosen">${ic('Repeat1')}${drill.rounds?'本句练 '+drill.rounds+' 轮':'本句一直循环'}</span>`
   :`<span class="step ${drill.second?'':'chosen'}">${ic('Headphones')}${listen}</span><i></i><span class="step ${drill.second?'chosen':''}">${ic(drill.mode==='follow'?'AudioLines':'MicVocal')}${answer}</span>`
  el.innerHTML=prompt+'<div class="restbar"><b></b></div>'
  el.classList.toggle('waiting',drill.rest>0)
 }
 if(drill.rest>0)el.style.setProperty('--rest',bound(1-drill.rest/Math.max(.01,gapSeconds()),0,1))
}
