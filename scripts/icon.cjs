// Draw the five strokes of the wordmark at each Windows icon size.
// Uses only Node's standard library. Icon pixels are stored as lossless PNG.
const fs=require('node:fs'),zlib=require('node:zlib')
function be(n){const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b}
function pack(name,bytes){
 const payload=Buffer.concat([Buffer.from(name),bytes])
 let c=0xffffffff
 for(const x of payload){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}
 return Buffer.concat([be(bytes.length),payload,be(~c)])
}
function make(n){
 const data=Buffer.alloc(n*(1+n*4)),ss=n<64?5:3
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  let red=0,green=0,blue=0,a=0
  for(let u=0;u<ss;u++)for(let v=0;v<ss;v++){
   const dx=2*((x+(u+.5)/ss)/n-.5),dy=2*((y+(v+.5)/ss)/n-.5)
   const edge=Math.hypot(Math.max(0,Math.abs(dx)-.51),Math.max(0,Math.abs(dy)-.51))
   if(edge>.445)continue
   const radial=Math.max(0,1-Math.hypot(dx-.62,dy+.96)/1.86),shine=Math.max(0,1-Math.hypot(dx+.7,dy-.94)/1.75)
   let r=19+radial*75+shine*42,g=21+radial*39+shine*17,b=42+radial*75+shine*32
   if(edge>.418){r+=24;g+=19;b+=25}
   for(const [i,h] of [.14,.33,.55,.29,.1].entries()){
    const px=(i-2)*.276,yy=dy+.032*(i-2),v=Math.min(h,Math.max(-h,yy))
    if(Math.hypot(dx-px+v*.19,yy-v)<.083){
     r=255;g=196-38*dy+5*(i-2);b=145-55*dy+6*(i-2)
    }
   }
   const sx=Math.abs(dx-.53),sy=Math.abs(dy+.55)
   if((Math.sqrt(sx)+Math.sqrt(sy))<.396){r=255;g=225;b=182}
   red+=r;green+=g;blue+=b;a++
  }
  const off=y*(1+n*4)+x*4+1
  if(a){data[off]=red/a;data[off+1]=green/a;data[off+2]=blue/a;data[off+3]=Math.round(255*a/ss/ss)}
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),pack('IHDR',Buffer.concat([be(n),be(n),Buffer.from([8,6,0,0,0])])),pack('IDAT',zlib.deflateSync(data)),pack('IEND',Buffer.alloc(0))])
}
const sizes=[16,20,24,32,40,48,64,96,128,256],images=sizes.map(make)
const dir=Buffer.alloc(6+16*sizes.length)
dir.writeUInt16LE(1,2);dir.writeUInt16LE(sizes.length,4)
let offset=dir.length
for(const [i,n] of sizes.entries()){
 const p=6+i*16
 dir[p]=dir[p+1]=n&255
 dir.writeUInt16LE(1,p+4);dir.writeUInt16LE(32,p+6);dir.writeUInt32LE(images[i].length,p+8);dir.writeUInt32LE(offset,p+12)
 offset+=images[i].length
}
fs.writeFileSync('build/GeDeng.ico',Buffer.concat([dir,...images]));fs.writeFileSync('build/icon.png',images.at(-1))
