// Handwriting to text: groups strokes into lines, draws each line, and reads it on the device.
import{drawItem}from'./render.js';
export const READERS={latin:{short:'English, European',mb:33},hindi:{short:'हिन्दी',mb:20,note:'Hindi reading is at an early stage. Expect more mistakes than in English.'}};
const STORE='readers-1',root=new URL('../',import.meta.url).href;let w,cur,seq=0;const wait=new Map();
const med=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?b[b.length>>1]:0;},cyOf=s=>(s.bbox[1]+s.bbox[3])/2,cxOf=s=>(s.bbox[0]+s.bbox[2])/2,ht=s=>s.bbox[3]-s.bbox[1];
export const isWriting=s=>['fountain','ball','pencil','chalk'].includes(s.tool)&&!s.shape&&s.mark!=='★';
async function part(url,tick,signal){
  const c=await caches.open(STORE).catch(()=>null),hit=await c?.match(url);if(hit)return hit.arrayBuffer();
  const r=await fetch(url,{signal});if(!r.ok)throw new Error('The reader could not be downloaded.');
  const g=r.body.getReader(),b=[];let n=0;for(;;){const{done,value}=await g.read();if(done)break;b.push(value);tick(value.length);n+=value.length;}
  const blob=new Blob(b);await c?.put(url,new Response(blob,{headers:{'content-length':n}})).catch(()=>{});return blob.arrayBuffer();
}
const urls=l=>[root+`readers/${l}.onnx`,root+'vendor/ort/ort-wasm-simd-threaded.wasm',root+`readers/${l}.json`];
export async function hasReader(l){if(cur===l)return true;try{const c=await caches.open(STORE);return(await Promise.all(urls(l).map(u=>c.match(u)))).every(Boolean);}catch{return false;}}
const send=(m,t=[])=>new Promise((ok,no)=>{m.id=++seq;wait.set(m.id,[ok,no]);w.postMessage(m,t);});
export async function loadReader(l,progress=()=>{},signal){
  if(cur===l)return;const total=READERS[l].mb*1e6;let got=0;
  const[model,wasm,json]=await Promise.all(urls(l).map(u=>part(u,n=>progress(Math.min(.99,(got+=n)/total)),signal)));
  w?.terminate();cur=null;w=new Worker(new URL('./reader-worker.js',import.meta.url),{type:'module'});
  w.onmessage=({data:m})=>{const q=wait.get(m.id);wait.delete(m.id);m.error?q[1](new Error(m.error)):q[0](m.out);};
  w.onerror=e=>{e.preventDefault();for(const q of wait.values())q[1](new Error('The reader could not start in this browser.'));wait.clear();cur=null;};
  const j=JSON.parse(new TextDecoder().decode(json));await send({init:1,model,wasm,n:j.n,chars:j.chars},[model,wasm]);cur=l;
}
/** Group strokes into written lines, top to bottom. Pure. */
export function linesOf(items){
  const ink=items.filter(isWriting),H=Math.max(7,Math.min(70,med(ink.map(ht).filter(h=>h>4))||12)),L=[];
  const local=(l,x)=>{const n=[...l].sort((a,b)=>Math.abs(cxOf(a)-x)-Math.abs(cxOf(b)-x)).slice(0,5);return[med(n.map(cyOf)),Math.min(...n.map(s=>s.bbox[1])),Math.max(...n.map(s=>s.bbox[3]))];};
  const small=ink.filter(s=>ht(s)<H*.45),big=ink.filter(s=>ht(s)>=H*.45).sort((a,b)=>a.createdAt-b.createdAt);
  for(const s of big.length?big:small){
    let best=null,bd=1e9;for(const l of L){const[y,a,b]=local(l,cxOf(s)),d=Math.abs(cyOf(s)-y),ov=(Math.min(b,s.bbox[3])-Math.max(a,s.bbox[1]))/Math.min(ht(s),b-a||1);if((d<H*.8||ov>.62&&d<H*1.3)&&d<bd){bd=d;best=l;}}
    best?best.push(s):L.push([s]);
  }
  for(let i=0;i<L.length;i++)for(let j=L.length-1;j>i;j--){if(Math.abs(med(L[i].map(cyOf))-med(L[j].map(cyOf)))<H*.6){L[i].push(...L[j]);L.splice(j,1);}}
  // dots, commas and bars join the nearest line
  if(big.length)for(const s of small){let best=null,bd=H*2;for(const l of L){const[y,a,b]=local(l,cxOf(s)),x0=Math.min(...l.map(q=>q.bbox[0])),x1=Math.max(...l.map(q=>q.bbox[2])),dx=Math.max(0,x0-cxOf(s),cxOf(s)-x1),d=Math.max(0,a-cyOf(s),cyOf(s)-b)+Math.abs(cyOf(s)-y)*.15+dx*.4;if(d<bd){bd=d;best=l;}}best?.push(s);}
  // wide gaps separate columns and side notes
  const out=[];for(const l of L){l.sort((a,b)=>a.bbox[0]-b.bbox[0]);let c=[],r=-1e9;for(const s of l){if(c.length&&s.bbox[0]-r>H*5.5){out.push(c);c=[];}c.push(s);r=Math.max(c.length>1?r:-1e9,s.bbox[2]);}out.push(c);}
  return out.map(l=>({items:l,H,bbox:[Math.min(...l.map(s=>s.bbox[0])),Math.min(...l.map(s=>s.bbox[1])),Math.max(...l.map(s=>s.bbox[2])),Math.max(...l.map(s=>s.bbox[3]))]})).sort((a,b)=>Math.abs(a.bbox[1]-b.bbox[1])<H*.6?a.bbox[0]-b.bbox[0]:a.bbox[1]-b.bbox[1]);
}
function slope(l){
  const b=l.items.filter(s=>ht(s)>l.H*.45);if(b.length<4||l.bbox[2]-l.bbox[0]<l.H*6)return 0;
  const mx=b.reduce((a,s)=>a+cxOf(s),0)/b.length,my=b.reduce((a,s)=>a+cyOf(s),0)/b.length;let n=0,d=0;for(const s of b){n+=(cxOf(s)-mx)*(cyOf(s)-my);d+=(cxOf(s)-mx)**2;}
  const k=n/(d||1);return Math.abs(k)<.4?Math.atan(k):0;
}
/** Draw one line 48 pixels high, black on white, straightened. */
export function lineCanvas(l){
  const a=slope(l),[x0,y0,x1,y1]=l.bbox,cx=(x0+x1)/2,cy=(y0+y1)/2,cos=Math.cos(-a),sin=Math.sin(-a);let t=1e9,b=-1e9,lx=1e9,rx=-1e9;
  for(const s of l.items)for(let i=0;i<s.pts.length;i+=4){const X=s.pts[i]-cx,Y=s.pts[i+1]-cy,u=X*cos-Y*sin,v=X*sin+Y*cos;t=Math.min(t,v);b=Math.max(b,v);lx=Math.min(lx,u);rx=Math.max(rx,u);}
  const h=Math.max(b-t,l.H*1.25),k=39/h,W=Math.max(48,Math.min(3200,Math.round((rx-lx)*k+18))),c=document.createElement('canvas');c.width=W;c.height=48;
  const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,W,48);x.translate(9-lx*k,24-(t+b)/2*k);x.scale(k,k);x.rotate(-a);x.translate(-cx,-cy);
  for(const s of l.items)drawItem(x,{...s,tool:'ball',color:'#000000',size:3/k},false);return c;
}
export async function readLine(l){
  const c=lineCanvas(l),W=Math.max(320,c.width),d=c.getContext('2d').getImageData(0,0,c.width,48).data,f=new Float32Array(3*48*W).fill(1);
  for(let y=0;y<48;y++)for(let x=0;x<c.width;x++){const v=d[(y*c.width+x)*4]/127.5-1,i=y*W+x;f[i]=f[i+48*W]=f[i+96*W]=v;}
  const o=await send({data:f,w:W},[f.buffer]),words=[];let q=null;
  for(const g of o){if(g.c===' '){q=null;continue;}if(!q)words.push(q={t:'',p:1});q.t+=g.c;q.p=Math.min(q.p,g.p);}
  return{...l,canvas:c,text:words.map(v=>v.t).join(' '),words};
}
/** Baseline of a line: where most letters stand. */
export const baseline=l=>med(l.items.filter(s=>ht(s)>l.H*.45).map(s=>s.bbox[3]))||l.bbox[3];
