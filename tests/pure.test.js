import assert from'node:assert/strict';
import{inPoly,fitShape,rdp}from'../js/geometry.js';
import{buildOutline,simplify,packPts,SvgPath,tracePath}from'../js/stroke.js';
import{recognise,isStar,isTick}from'../js/glyphs.js';
import{zip,unzip,crc32}from'../js/zip.js';
let n=0;const t=async(name,f)=>{try{await f();n++;console.log('ok  ',name);}catch(e){console.log('FAIL',name,'\n',e.message);process.exitCode=1;}};
let seed=5;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,j=a=>(R()-.5)*2*a;
const poly=(v,steps=14,a=1)=>v.slice(1).flatMap((q,i)=>Array.from({length:steps},(_,k)=>({x:v[i][0]+(q[0]-v[i][0])*k/steps+j(a),y:v[i][1]+(q[1]-v[i][1])*k/steps+j(a)}))).concat({x:v.at(-1)[0],y:v.at(-1)[1]});
const inkP=p=>p.map((q,i)=>({...q,p:.5,t:i*8}));
await t('outline has no NaN, dot is a circle',()=>{for(const p of[[[0,0],[10,4],[20,0]],[[0,0],[30,0],[0,.5]],[[0,0],[0,0],[0,0]]]){const o=buildOutline(packPts(p.map(([x,y])=>({x,y}))),'fountain',3);assert(o.length>8&&o.flat().every(Number.isFinite));}
  assert.equal(buildOutline(packPts([{x:1,y:1}]),'ball',2).length,16);});
await t('simplify keeps the ends',()=>{const p=inkP(poly([[0,0],[80,20],[90,90]])),s=simplify(p);assert.equal(s[0],Math.fround(p[0].x));assert.equal(s.at(-4),Math.fround(p.at(-1).x));assert(s.length/4<p.length);});
await t('svg path is well formed',()=>{const P=new SvgPath;tracePath(P,{tool:'fountain',size:3,pts:packPts([{x:0,y:0},{x:9,y:9},{x:20,y:4}])});assert.match(P.d,/^M.*Z$/);assert(!P.d.includes('NaN'));});
await t('point in square and concave L',()=>{const L=[[0,0],[10,0],[10,4],[4,4],[4,10],[0,10]].map(([x,y])=>({x,y}));assert(inPoly(2,8,L)&&inPoly(8,2,L)&&!inPoly(8,8,L)&&!inPoly(-1,1,L));});
await t('shapes from shaky input',()=>{
  const c=(k=1)=>Array.from({length:50},(_,i)=>({x:100+60*Math.cos(i/49*6.28)+j(1.5),y:100+60*k*Math.sin(i/49*6.28)+j(1.5)}));let bad=[];
  for(let i=0;i<20;i++){const T={line:poly([[0,0],[150,40]],40,1.5),rectangle:poly([[0,0],[120,2],[121,80],[1,79],[0,1]],14,1.5),triangle:poly([[0,90],[60,0],[120,92],[1,90]],14,1.5),ellipse:c(i%2?1:.6),arrow:poly([[0,0],[140,2],[122,-12],[140,2],[124,15]],16,.8)};
    for(const[k,v]of Object.entries(T)){const g=fitShape(v)?.kind;if(g!==k)bad.push(k+'→'+g);}}
  assert(bad.length<=3,bad.join(' '));});
const STAR=(d=1,r=14)=>poly(Array.from({length:6},(_,i)=>{const g=-Math.PI/2+(d>0?0:2)*Math.PI*2/5+d*i*4*Math.PI/5;return[r*Math.cos(g),r*Math.sin(g)];}),10,.6);
await t('stars and ticks are recognised',()=>{let a=0,b=0;for(let i=0;i<20;i++){a+=recognise(STAR(i%2?1:-1,10+i))==='★';b+=recognise(poly([[0,8],[5,15],[22+i/3,-8]],10,.5))==='✓';}assert(a>=18,'stars '+a);assert(b>=18,'ticks '+b);});
await t('question and exclamation marks',()=>{let a=0,b=0;for(let i=0;i<20;i++){
  a+=recognise([{x:7+j(1),y:27+j(1)}],poly([[0,5],[2,1],[7,0],[12,3],[11,8],[7,12],[7,19]],7,.4))==='?';b+=recognise([{x:.5+j(1),y:27}],poly([[0,0],[1,20]],10,.4))==='!';}assert(a>=18,'? '+a);assert(b>=18,'! '+b);});
await t('letters and scribbles are not marks',()=>{const L=[[[0,0],[5,14],[10,0]],[[0,14],[0,0],[6,0],[9,3]],[[0,0],[0,14],[8,14],[8,0]],[[10,2],[3,0],[0,7],[3,14],[10,12]],[[0,0],[12,0],[0,14],[12,14]],[[0,0],[4,14],[8,2],[12,14],[16,0]],[[8,0],[0,3],[8,10],[0,14]],[[0,0],[30,4],[2,8],[31,12],[3,16],[30,20]],[[0,0],[0,20]],[[5,0],[0,7],[5,14],[10,7],[5,0]]];
  const w=L.filter(l=>{const p=poly(l,10,.4);return recognise(p)||isStar(p)||isTick(p);}).length;assert.equal(w,0);assert.equal(recognise([{x:1,y:-6}],poly([[0,0],[1,14]])),null);});
await t('zip round trip and damage check',async()=>{assert.equal(crc32(new TextEncoder().encode('123456789')),0xCBF43926);const d=crypto.getRandomValues(new Uint8Array(9000)),b=await zip([{name:'a/ह.bin',data:d},{name:'e',data:new Uint8Array}]).arrayBuffer(),z=unzip(b);assert.deepEqual(z.get('a/ह.bin'),d);assert.equal(z.size,2);new Uint8Array(b)[300]^=1;assert.throws(()=>unzip(b),/damaged/);});
console.log(n,'passed');
