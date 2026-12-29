// Drawing of ink, text, pictures, paper templates.
import{S,look,inkOn,itemsAt,darkPaper,emit}from'./state.js';
import{PENS,tracePath}from'./stroke.js';
import*as db from'./store.js';
const cache=new WeakMap,imgs=new Map,pats=new Map;
export const invalidate=s=>cache.delete(s);
function path(s){
  let c=cache.get(s);
  if(!c||c.pts!==s.pts){const p=new Path2D;c={pts:s.pts,p,stroke:tracePath(p,s)};cache.set(s,c);}
  return c;
}
function grain(color,kind){
  const k=color+kind;if(pats.has(k))return pats.get(k);
  const n=kind==='coarse'?96:64,c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d');
  x.fillStyle=color;x.fillRect(0,0,n,n);const d=x.getImageData(0,0,n,n);let r=7;
  const rnd=()=>(r=(r*16807)%2147483647)/2147483647;
  for(let i=3;i<d.data.length;i+=4){const v=rnd();d.data[i]=kind==='coarse'?(v<.2?40+v*300:255-v*70):(v<.3?90:255-v*90);}
  x.putImageData(d,0,0);const p=x.createPattern(c,'repeat');p.setTransform(new DOMMatrix().scale(kind==='coarse'?.55:.42));
  if(pats.size>60)pats.clear();pats.set(k,p);return p;
}
export function image(blobId){
  let i=imgs.get(blobId);
  if(!i){i=new Image;imgs.set(blobId,i);db.get('blobs',blobId).then(b=>{if(b){i.onload=()=>emit('ink');i.src=URL.createObjectURL(new Blob([b.bytes],{type:b.mime}));}});}
  return i;
}
export const imageReady=id=>new Promise(ok=>{const i=image(id);if(i.complete&&i.naturalWidth)return ok();i.addEventListener('load',ok);i.addEventListener('error',ok);setTimeout(ok,4000);});
const meas=document.createElement('canvas').getContext('2d');
export const FONT='"Atkinson Hyperlegible Next","Anek Devanagari",system-ui,sans-serif';
export function layoutText(t,size,width){
  meas.font=`${size}px ${FONT}`;const out=[];
  for(const para of t.split('\n')){
    let l='';
    for(const w of para.split(/(?<=\s)/)){if(l&&meas.measureText(l+w).width>width){out.push(l);l=w;}else l+=w;}
    out.push(l);
  }
  return out;
}
/** Draw one item. ctx is already in page units. */
export function drawItem(ctx,s,dark,o={}){
  const col=inkOn(s.color||'#14213D',dark);
  ctx.globalAlpha=1;
  if(s.tool==='text'){
    ctx.fillStyle=col;ctx.font=`${s.size}px ${FONT}`;ctx.textBaseline='alphabetic';
    layoutText(s.text,s.size,s.w).forEach((l,i)=>ctx.fillText(l,s.pts[0],s.pts[1]+s.size*(1+i*1.35)));return;
  }
  if(s.tool==='image'){const i=image(s.blobId);if(i.complete&&i.naturalWidth)ctx.drawImage(i,s.pts[0],s.pts[1],s.w,s.h);return;}
  const P=PENS[s.tool]||PENS.ball,c=path(s);
  if(o.litho&&(s.tool==='marker'||s.tool==='veil')){ // e-ink: underline instead of a tint, solid veils
    const v=s.tool==='veil',up=v&&o.study&&o.lifted?.has(s.id);ctx.save();ctx.strokeStyle='#000';ctx.lineCap='butt';ctx.lineWidth=v&&!up?s.size:up?1:3;if(!v||up)ctx.translate(0,s.size/2-1);ctx.stroke(c.p);
    if(v&&o.study&&!up&&o.current===s.id){ctx.lineWidth=1.5;const b=s.bbox;ctx.strokeRect(b[0]-4,b[1]-4,b[2]-b[0]+8,b[3]-b[1]+8);}ctx.restore();return;
  }
  if(s.tool==='veil'){
    const lifted=o.lifted?.has(s.id),mari=dark?'#FFC247':'#F2A900';
    ctx.lineCap='butt';ctx.lineJoin='round';ctx.lineWidth=s.size;ctx.strokeStyle=mari;
    ctx.globalAlpha=o.study?(lifted?.12:1):.38;ctx.stroke(c.p);
    if(o.study&&!lifted&&o.current===s.id){ctx.globalAlpha=1;ctx.strokeStyle='#14213D';ctx.lineWidth=2;ctx.setLineDash([5,4]);const b=s.bbox;ctx.strokeRect(b[0]-3,b[1]-3,b[2]-b[0]+6,b[3]-b[1]+6);ctx.setLineDash([]);}
    ctx.globalAlpha=1;return;
  }
  ctx.globalAlpha=s.tool==='marker'?(dark?.4:.55):P.alpha||1;
  const ink=s.tool==='marker'?s.color:P.grain&&!o.litho?grain(col,P.grain):col;
  if(c.stroke){
    ctx.strokeStyle=ink;ctx.lineJoin='round';ctx.lineCap=P.flat?'butt':'round';ctx.lineWidth=P.flat?s.size:s.size*.8;ctx.stroke(c.p);
  }else{ctx.fillStyle=ink;ctx.fill(c.p);}
  ctx.globalAlpha=1;
}
/** Draw all items of a page into two contexts: hl (highlighter, blended) and ink. */
export function drawInk(pg,hl,ink,opt={}){
  const dark=opt.dark??darkPaper(pg),st=opt.study??S.study,o={study:!!st,lifted:st?.lifted,current:st?.current,litho:opt.dark===undefined&&look()==='litho'};
  for(let s of opt.items||itemsAt(pg)){
    if(S.hidden.has(s.id)&&!opt.items)continue;
    const R=opt.rect,b=s.bbox;if(R&&(b[0]>R[2]||b[2]<R[0]||b[1]>R[3]||b[3]<R[1]))continue;
    if(!opt.items&&S.partial&&S.partial.id===s.id&&!s.text&&!s.blobId)s={...s,pts:cut(s.pts,S.partial.t)};
    if(s.tool==='marker')hl&&drawItem(hl,s,dark,o);else ink&&drawItem(ink,s,dark,o);
  }
}
const cut=(a,t)=>{let n=1;while(n*4<a.length&&a[n*4+3]<=t)n++;return a.subarray(0,n*4);};

const C={light:{paper:'#FCFCFA',line:'#C3CEDC',strong:'#E08A8A',faint:'#DCE3EB'},dark:{paper:'#213832',line:'#41635B',strong:'#B08A4A',faint:'#31504A'},
 carbon:{paper:'#24262D',line:'#484C57',strong:'#A07A4A',faint:'#383B45'},blueprint:{paper:'#1A4079',line:'#496896',strong:'#7FA3DC',faint:'#33558A'},litho:{paper:'#fff',line:'#000',strong:'#000',faint:'#000'},
 board:{paper:'#1F3A34',line:'#41635B',strong:'#B08A4A',faint:'#31504A'}};
/** on: true for the paper of the present look, false for plain light paper (export). */
export function drawTemplate(ctx,pg,W,on){
  const k0=on?look():'',c=pg.template==='slate'?C.board:C[k0]||(k0==='slate'?C.dark:C.light),{h}=pg,t=pg.template,ln=(x1,y1,x2,y2,k='line',w=.7)=>{ctx.strokeStyle=c[k];ctx.lineWidth=k0==='litho'?.5:w;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
  ctx.fillStyle=c.paper;ctx.fillRect(0,0,W,h);
  if(t==='ruled'){for(let y=92;y<h-30;y+=24)ln(0,y,W,y);ln(68,0,68,h,'strong');}
  if(t==='grid'){for(let y=17;y<h;y+=17)ln(0,y,W,y,'faint',.6);for(let x=17;x<W;x+=17)ln(x,0,x,h,'faint',.6);}
  if(t==='dot'){ctx.fillStyle=c.line;for(let y=20;y<h;y+=18)for(let x=20;x<W;x+=18){ctx.beginPath();ctx.arc(x,y,.9,0,7);ctx.fill();}}
  if(t==='cornell'){for(let y=112;y<h-170;y+=24)ln(170,y,W,y,'faint');ln(170,84,170,h-150,'strong');ln(0,84,W,84,'strong');ln(0,h-150,W,h-150,'strong');}
  if(t==='english4')for(let y=70;y<h-60;y+=62){ln(40,y,W-40,y,'strong');ln(40,y+13,W-40,y+13);ln(40,y+27,W-40,y+27);ln(40,y+40,W-40,y+40,'strong');}
  if(t==='hindi')for(let y=80;y<h-50;y+=50){ln(40,y,W-40,y,'strong',1.2);ln(40,y+22,W-40,y+22,'faint');}
  if(t==='music')for(let y=80;y<h-60;y+=84)for(let i=0;i<5;i++)ln(40,y+i*9,W-40,y+i*9);
  if(t==='slate'){let r=11;const R=()=>(r=(r*16807)%2147483647)/2147483647;ctx.lineCap='round';
    for(let i=0;i<26;i++){ctx.strokeStyle=`rgba(238,243,236,${.008+R()*.014})`;ctx.lineWidth=20+R()*46;const x=R()*W,y=R()*h;ctx.beginPath();ctx.moveTo(x-140,y+40*R());ctx.quadraticCurveTo(x,y-50*R(),x+160,y+30*R());ctx.stroke();}ctx.lineCap='butt';}
}
