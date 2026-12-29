// Pure geometry. Points are {x,y}.
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function distToSeg(px,py,ax,ay,bx,by){
  const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;
  const t=l?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/l)):0;
  return Math.hypot(px-ax-t*dx,py-ay-t*dy);
}
export function inPoly(x,y,poly){
  let c=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)c=!c;
  }
  return c;
}
// Ramer-Douglas-Peucker; w is an optional extra dimension (pressure in units).
export function rdp(pts,eps){
  if(pts.length<3)return pts.slice();
  const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;
  const st=[[0,pts.length-1]];
  while(st.length){
    const [a,b]=st.pop();let m=0,k=-1;const A=pts[a],B=pts[b];
    for(let i=a+1;i<b;i++){
      const P=pts[i];let d=distToSeg(P.x,P.y,A.x,A.y,B.x,B.y);
      if(P.w!==undefined){const t=(i-a)/(b-a);d=Math.max(d,Math.abs(P.w-(A.w+(B.w-A.w)*t)));}
      if(d>m){m=d;k=i;}
    }
    if(m>eps){keep[k]=1;st.push([a,k],[k,b]);}
  }
  return pts.filter((_,i)=>keep[i]);
}
export const pathLen=p=>{let l=0;for(let i=1;i<p.length;i++)l+=dist(p[i-1],p[i]);return l;};
export function bounds(pts){
  let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
  for(const p of pts){a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x);d=Math.max(d,p.y);}
  return[a,b,c,d];
}
export function resample(pts,n){
  const L=pathLen(pts);if(!L)return Array.from({length:n},()=>({...pts[0]}));
  const step=L/(n-1),out=[{x:pts[0].x,y:pts[0].y}];let acc=0,prev=pts[0];
  for(let i=1;i<pts.length;i++){
    let d=dist(prev,pts[i]);
    while(acc+d>=step&&out.length<n){
      const t=(step-acc)/d;prev={x:prev.x+t*(pts[i].x-prev.x),y:prev.y+t*(pts[i].y-prev.y)};
      out.push(prev);acc=0;d=dist(prev,pts[i]);
    }
    acc+=d;prev=pts[i];
  }
  while(out.length<n)out.push({...pts[pts.length-1]});
  return out;
}
const angle=(a,b,c)=>{ // interior angle at b, degrees
  const u=Math.atan2(a.y-b.y,a.x-b.x),v=Math.atan2(c.y-b.y,c.x-b.x);
  let d=Math.abs(u-v)*180/Math.PI;return d>180?360-d:d;
};
const area=p=>{let s=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a.x*b.y-b.x*a.y;}return Math.abs(s/2);};
/** Fit a clean shape to a freehand line. Returns {kind,pts} or null. */
export function fitShape(raw){
  if(raw.length<4)return null;
  const pts=resample(raw,96),L=pathLen(pts),[x0,y0,x1,y1]=bounds(pts),D=Math.hypot(x1-x0,y1-y0);
  if(D<8)return null;
  const s=pts[0],e=pts[95];
  const snapLine=(a,b)=>{ // straighten near-horizontal and near-vertical lines
    const g=Math.abs(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI);
    if(g<4||g>176)return{x:b.x,y:a.y};if(Math.abs(g-90)<4)return{x:a.x,y:b.y};return b;
  };
  const straight=(i,j)=>{const l=dist(pts[i],pts[j]);let m=0;for(let k=i;k<=j;k++)m=Math.max(m,distToSeg(pts[k].x,pts[k].y,pts[i].x,pts[i].y,pts[j].x,pts[j].y));return l>0&&m<l*.07+1.5;};
  if(dist(s,e)>L*.2){
    if(straight(0,95))return{kind:'line',pts:[s,snapLine(s,e)]};
    let k=0,m=0;pts.forEach((p,i)=>{const d=dist(p,s);if(d>m)m=d;});k=pts.findIndex(p=>dist(p,s)>m*.97);
    if(k<92&&k>36&&straight(0,k)&&pathLen(pts.slice(k))<m*1.3){
      const tip=snapLine(s,pts[k]),a=Math.atan2(tip.y-s.y,tip.x-s.x),h=Math.min(18,Math.max(8,m*.2));
      const w=g=>({x:tip.x-h*Math.cos(a+g),y:tip.y-h*Math.sin(a+g)});
      return{kind:'arrow',pts:[s,tip,w(.5),tip,w(-.5)]};
    }
    return null;
  }
  // closed: find corners
  let far=0,fm=0;pts.forEach((p,i)=>{const d=dist(p,s);if(d>fm){fm=d;far=i;}});
  let c=[...rdp(pts.slice(0,far+1),D*.06),...rdp(pts.slice(far),D*.06).slice(1)];
  if(dist(c[0],c[c.length-1])<D*.22)c.pop();
  for(let go=true;go&&c.length>3;){go=false;
    for(let i=0;i<c.length;i++){const a=c[(i+c.length-1)%c.length],b=c[i],d=c[(i+1)%c.length];
      if(angle(a,b,d)>148||dist(b,d)<D*.1){c.splice(i,1);go=true;break;}}}
  const fill=area(pts)/((x1-x0)*(y1-y0)||1);
  if(c.length===3&&fill<.68)return{kind:'triangle',pts:[...c,c[0]]};
  if(c.length===4&&(fill>.86||fill<.7)){
    const g=Math.atan2(c[1].y-c[0].y,c[1].x-c[0].x)*180/Math.PI,off=Math.abs(((g%90)+90)%90);
    if(off<13||off>77){const q=[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];return{kind:'rectangle',pts:[...q,q[0]]};}
    return{kind:'quad',pts:[...c,c[0]]};
  }
  const cx=(x0+x1)/2,cy=(y0+y1)/2;let rx=(x1-x0)/2,ry=(y1-y0)/2;
  if(Math.abs(rx-ry)<Math.max(rx,ry)*.1)rx=ry=(rx+ry)/2;
  return{kind:'ellipse',pts:Array.from({length:73},(_,i)=>({x:cx+rx*Math.cos(i*Math.PI/36),y:cy+ry*Math.sin(i*Math.PI/36)}))};
}
