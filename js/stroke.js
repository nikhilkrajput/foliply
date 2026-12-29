// Ink maths: pens, smoothing, variable-width outlines. Pure (no DOM apart from Path2D).
import{rdp}from'./geometry.js';
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
export const PENS={
  fountain:{name:'Fountain pen',r:(w,p)=>w/2*(.3+.95*Math.pow(p,.7)),taper:1,nib:1,sizes:[1.6,2.6,4.2]},
  ball:{name:'Ballpoint',r:w=>w/2*.95,taper:0,sizes:[1,1.6,2.6]},
  pencil:{name:'Pencil',r:(w,p)=>w/2*(.75+.5*p),taper:0,alpha:.8,grain:'fine',sizes:[1.4,2.4,5]},
  chalk:{name:'Chalk',r:(w,p)=>w/2*(.8+.25*p),taper:0,alpha:.95,grain:'coarse',sizes:[3,5,9]},
  marker:{name:'Highlighter',flat:1,alpha:.45,sizes:[8,13,20]},
  veil:{name:'Veil',flat:1,sizes:[14,20,30]},
};
/** Pressure from a real pen, or from speed when there is none. */
export function pressureOf(type,raw,speed,prev){
  if(type==='pen'&&raw!==0&&raw!==.5)return raw;
  const p=clamp(1-speed/2.2,.2,1)*.75;
  return prev===undefined?p:prev+(p-prev)*.3;
}
/** pts: [{x,y,p,t}] -> packed Float32Array x,y,p,dt */
export function simplify(pts,size=2){
  const q=rdp(pts.map(p=>({...p,w:p.p*size*.5})),.14),o=new Float32Array(q.length*4);
  q.forEach((p,i)=>o.set([p.x,p.y,p.p,p.t],i*4));return o;
}
export const packPts=pts=>{const o=new Float32Array(pts.length*4);pts.forEach((p,i)=>o.set([p.x,p.y,p.p??.5,p.t??i*8],i*4));return o;};
export function bboxOf(a,pad=0){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(let i=0;i<a.length;i+=4){x0=Math.min(x0,a[i]);x1=Math.max(x1,a[i]);y0=Math.min(y0,a[i+1]);y1=Math.max(y1,a[i+1]);}
  return[x0-pad,y0-pad,x1+pad,y1+pad];
}
// Catmull-Rom resampling with radius
function samples(a,tool,size){
  const n=a.length/4,P=PENS[tool]||PENS.ball,o=[],r=i=>P.r(size,a[i*4+2]);
  if(n===1)return[{x:a[0],y:a[1],r:Math.max(r(0),size*.45)}];
  for(let i=0;i<n-1;i++){
    const i0=Math.max(0,i-1)*4,i1=i*4,i2=(i+1)*4,i3=Math.min(n-1,i+2)*4;
    const x1=a[i1],y1=a[i1+1],x2=a[i2],y2=a[i2+1],d=Math.hypot(x2-x1,y2-y1);
    const k=Math.max(1,Math.min(24,Math.round(d/2.4))),r1=r(i),r2=r(i+1);
    for(let j=0;j<k;j++){
      const t=j/k,t2=t*t,t3=t2*t;
      const f=(p0,p1,p2,p3)=>.5*(2*p1+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t2+(3*p1-p0-3*p2+p3)*t3);
      // very uneven spacing makes Catmull-Rom overshoot: limit the outer handles
      const lim=(px,py,qx,qy)=>{const l=Math.hypot(px-qx,py-qy);return l>d*3?d*3/l:1;};
      const s0=lim(a[i0],a[i0+1],x1,y1),s3=lim(a[i3],a[i3+1],x2,y2);
      o.push({x:f(x1+(a[i0]-x1)*s0,x1,x2,x2+(a[i3]-x2)*s3),y:f(y1+(a[i0+1]-y1)*s0,y1,y2,y2+(a[i3+1]-y2)*s3),r:r1+(r2-r1)*t});
    }
  }
  o.push({x:a[(n-1)*4],y:a[(n-1)*4+1],r:r(n-1)});
  // a broad nib held at 45 degrees: thick one way, thin the other
  if(P.nib&&o.length>2){const g=o.map((q,i)=>{const a=o[Math.max(0,i-2)],b=o[Math.min(o.length-1,i+2)];return .68+.6*Math.abs(Math.sin(Math.atan2(b.y-a.y,b.x-a.x)+Math.PI/4));});o.forEach((q,i)=>q.r*=(g[Math.max(0,i-1)]+g[i]+g[Math.min(o.length-1,i+1)])/3);}
  if(P.taper&&o.length>4){
    let l=0;const T=Math.max(4,size*2.2);
    for(let i=0;i<o.length&&l<T;i++){if(i)l+=Math.hypot(o[i].x-o[i-1].x,o[i].y-o[i-1].y);o[i].r*=.4+.6*Math.min(1,l/T);}
    l=0;for(let i=o.length-1;i>=0&&l<T;i--){if(i<o.length-1)l+=Math.hypot(o[i].x-o[i+1].x,o[i].y-o[i+1].y);o[i].r*=.35+.65*Math.min(1,l/T);}
  }
  return o;
}
/** Closed polygon [[x,y],...] around a stroke. */
export function buildOutline(a,tool,size){
  const s=samples(a,tool,size),L=[],R=[];
  const arc=(o,c,from,sweep,n)=>{for(let i=0;i<=n;i++){const g=from+sweep*i/n;o.push([c.x+c.r*Math.cos(g),c.y+c.r*Math.sin(g)]);}};
  if(s.length===1){arc(L,s[0],0,Math.PI*2*15/16,15);return L;}
  const dir=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x);
  let last=dir(s[0],s.find(p=>Math.hypot(p.x-s[0].x,p.y-s[0].y)>.01)||{x:s[0].x+1,y:s[0].y});
  const first=last;
  for(let i=0;i<s.length;i++){
    const p=s[i],n=s[i+1];
    let g=last;
    if(n&&Math.hypot(n.x-p.x,n.y-p.y)>.01)g=dir(p,n);
    let d=g-last;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;
    if(i&&Math.abs(d)>1.2){ // sharp turn: round it on the outer side
      if(d>0){arc(L,p,last-Math.PI/2,d,5);R.push([p.x,p.y]);}
      else{arc(R,p,last+Math.PI/2,d,5);L.push([p.x,p.y]);}
    }else{
      const m=last+d/2,c=Math.cos(m),k=Math.sin(m);
      L.push([p.x+k*p.r,p.y-c*p.r]);R.push([p.x-k*p.r,p.y+c*p.r]);
    }
    last=g;
  }
  const out=[],e=s[s.length-1];
  arc(out,s[0],first+Math.PI/2,Math.PI,6);
  out.push(...L);arc(out,e,last-Math.PI/2,Math.PI,6);out.push(...R.reverse());
  return out;
}
const f2=n=>Math.round(n*100)/100;
/** SVG path recorder with the same interface as Path2D. */
export class SvgPath{constructor(){this.d='';}
  moveTo(x,y){this.d+=`M${f2(x)} ${f2(y)}`;}lineTo(x,y){this.d+=`L${f2(x)} ${f2(y)}`;}
  quadraticCurveTo(a,b,c,d){this.d+=`Q${f2(a)} ${f2(b)} ${f2(c)} ${f2(d)}`;}closePath(){this.d+='Z';}}
/** Draw stroke geometry into a Path2D-like target. Returns true when it must be stroked, not filled. */
export function tracePath(P,s){
  const a=s.pts,flat=s.shape||PENS[s.tool]?.flat;
  if(flat){
    P.moveTo(a[0],a[1]);
    if(a.length===4)P.lineTo(a[0]+.1,a[1]);
    else if(s.shape)for(let i=4;i<a.length;i+=4)P.lineTo(a[i],a[i+1]);
    else{for(let i=4;i<a.length-4;i+=4)P.quadraticCurveTo(a[i],a[i+1],(a[i]+a[i+4])/2,(a[i+1]+a[i+5])/2);P.lineTo(a[a.length-4],a[a.length-3]);}
    return true;
  }
  const o=buildOutline(a,s.tool,s.size),n=o.length,m=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
  let k=m(o[n-1],o[0]);P.moveTo(k[0],k[1]);
  for(let i=0;i<n;i++){k=m(o[i],o[(i+1)%n]);P.quadraticCurveTo(o[i][0],o[i][1],k[0],k[1]);}
  P.closePath();return false;
}
