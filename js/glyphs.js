// Margin marks: ★ ? ! ✓ (template matching in the style of the published $1 recogniser, plus plain geometry).
import{resample,bounds,dist,distToSeg,pathLen,rdp}from'./geometry.js';
const N=40;
const norm=pts=>{
  const r=resample(pts,N),[x0,y0,x1,y1]=bounds(r),s=Math.max(x1-x0,y1-y0)||1;
  let cx=0,cy=0;r.forEach(p=>{cx+=p.x/N;cy+=p.y/N;});
  return r.map(p=>({x:(p.x-cx)/s,y:(p.y-cy)/s}));
};
const diff=(a,b)=>a.reduce((s,p,i)=>s+dist(p,b[i]),0)/N;
const V=s=>s.split(' ').map(q=>{const[x,y]=q.split(',');return{x:+x,y:+y};});
const star=[];
for(let k=0;k<5;k++)for(const d of[1,-1]){
  star.push(norm(Array.from({length:6},(_,i)=>{const g=-Math.PI/2+(k+d*i*2)*Math.PI*2/5;return{x:Math.cos(g),y:Math.sin(g)};})));
}
const hooks=['0,3 1,1 3,0 5,1 6,3 5,5 3,6 3,9','0,2 2,0 5,0 6,2 5,4 3,5 3,8','0,2 1,0 4,0 5,2 4,4 2,6 2,9','1,2 3,0 6,1 6,4 3,6 3,7 3,10'].map(s=>norm(V(s)));
const notHook=['3,0 0,2 0,5 3,7','0,0 5,0 0,7 5,7','0,2 2,0 4,1 4,3 0,7 5,7','0,0 0,8','0,0 4,3 0,7','4,0 0,2 4,5 0,7','0,0 5,0 2,8','0,0 0,6 3,8 5,6 5,0'].map(s=>norm(V(s)));
const best=(q,set)=>Math.min(...set.map(t=>diff(q,t)));
export function isStar(pts){
  const[x0,y0,x1,y1]=bounds(pts),w=x1-x0,h=y1-y0;
  if(w<8||h<8||w>90||h>90||w/h>1.8||h/w>1.8)return false;
  const L=pathLen(pts)/Math.max(w,h);
  return L>3.6&&L<6.4&&best(norm(pts),star)<.17;
}
export function isTick(pts){
  const[x0,y0,x1,y1]=bounds(pts),D=Math.hypot(x1-x0,y1-y0);
  if(D<10||D>90)return false;
  let k=0;pts.forEach((p,i)=>{if(p.y>pts[k].y)k=i;});
  if(k<1||k>pts.length-2)return false;
  const a=pts[0],b=pts[k],c=pts[pts.length-1],l1=dist(a,b),l2=dist(b,c);
  if(l1<3||l2<l1*1.6||c.x<=b.x+l2*.25||b.x<a.x-1||b.y-c.y<l2*.45)return false;
  const dev=(i,j)=>{let m=0;for(let q=i;q<=j;q++)m=Math.max(m,distToSeg(pts[q].x,pts[q].y,pts[i].x,pts[i].y,pts[j].x,pts[j].y));return m;};
  return dev(0,k)<l1*.32+.8&&dev(k,pts.length-1)<l2*.14+.8;
}
const isDot=pts=>{const[x0,y0,x1,y1]=bounds(pts);return Math.max(x1-x0,y1-y0)<5.5;};
/** last: points of the newest stroke; prev: points of the one just before it (or null). */
export function recognise(last,prev=null){
  if(isDot(last)){
    if(!prev||isDot(prev))return null;
    const[x0,y0,x1,y1]=bounds(prev),h=y1-y0,d=last[0],end=prev[prev.length-1];
    if(h<9||h>80||d.y<y1-1||d.y>y1+h*.8||Math.abs(d.x-end.x)>Math.max(5,h*.35))return null;
    const s=rdp(prev,h*.09);
    if(s.length===2&&x1-x0<h*.35)return'!';
    const q=norm(prev),g=best(q,hooks);
    return g<.2&&g<best(q,notHook)?'?':null;
  }
  if(last.length<4)return null;
  return isStar(last)?'★':isTick(last)?'✓':null;
}
