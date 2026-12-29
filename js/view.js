// Viewport: page layout, scrolling, zooming, canvases for the pages on screen.
import{S,on,emit,darkPaper}from'./state.js';
import{renderPdf}from'./pdf.js';
import{drawTemplate,drawInk}from'./render.js';
const GAP=22,dpr=()=>Math.min(window.devicePixelRatio||1,3);
const CAP=Math.min(screen.width,screen.height)<600?4.5e6:8e6; // canvas pixels; iPadOS limits are per canvas and in total
export const V={x:0,y:0,z:1,zr:1,w:0,h:0,W:0,H:0,pdf:null,el:null,world:null,wet:null,top:60,bottom:110};
const live=new Map();let timer,raf,fling;
export const pageW=p=>p.w*(1+(S.doc?.margin||0));
export function initView(stage){
  V.el=stage;V.world=stage.querySelector('.world');V.wet=stage.querySelector('.wet');V.wx=V.wet.getContext('2d');
  new ResizeObserver(()=>resize()).observe(stage);
  on('layout',()=>{layout();clamp();dropAll();paint();settle(0);});
  on('ink',pg=>redraw(pg));on('base',pg=>{for(const[k,r]of live)if(!pg||k===pg)r.stale=true;redraw();settle(0);});
}
function resize(){
  const r=V.el.getBoundingClientRect();if(!r.width||(r.width===V.w&&r.height===V.h))return;
  const c=V.w?at(V.w/2,V.h/3):null;V.w=r.width;V.h=r.height;V.bottom=V.w<700?372:120; // room for “Add page” clear of the tools
  V.wet.width=V.w*dpr();V.wet.height=V.h*dpr();clearWet();
  if(!S.doc)return;
  if(c){V.x=c.x-V.w/2/V.z;V.y=c.y-V.h/3/V.z;}
  clamp();paint();settle(60);
}
const at=(sx,sy)=>({x:V.x+sx/V.z,y:V.y+sy/V.z});
function layout(){
  V.W=Math.max(...S.pages.map(pageW));let y=0;
  for(const p of S.pages){p._x=(V.W-pageW(p))/2;p._y=y;y+=p.h+GAP;}
  V.H=y-GAP;
}
export const fitZoom=()=>Math.min((V.w-(V.w<700?12:96))/V.W,V.w<700?9:1.7);
export const minZoom=()=>Math.min(.5,fitZoom()*.6);
export function show(pdf,pageIdx=0){
  V.pdf=pdf;const r=V.el.getBoundingClientRect();V.w=r.width;V.h=r.height;V.bottom=V.w<700?372:120;V.wet.width=V.w*dpr();V.wet.height=V.h*dpr();
  dropAll();layout();V.z=V.zr=fitZoom();goPage(pageIdx,false);settle(0);
}
export function close(){stopFling();cancelAnimationFrame(raf);clearTimeout(timer);dropAll();V.pdf?.loadingTask?.destroy();V.pdf=null;}
function clamp(){
  const w=V.w/V.z,h=V.h/V.z,t=V.top/V.z,b=V.bottom/V.z,m=24/V.z;
  V.x=V.W<=w?(V.W-w)/2:Math.max(-m,Math.min(V.W+m-w,V.x));
  V.y=V.H+t+b<=h?-t:Math.max(-t,Math.min(V.H+b-h,V.y));
}
export function pan(dx,dy){V.x-=dx/V.z;V.y-=dy/V.z;clamp();req();settle();}
export function zoomAt(sx,sy,k){
  const c=at(sx,sy);V.z=Math.max(minZoom(),Math.min(7,V.z*k));V.x=c.x-sx/V.z;V.y=c.y-sy/V.z;clamp();req();settle();
}
export function stopFling(){cancelAnimationFrame(fling);}
export function flingBy(vx,vy){
  stopFling();if(Math.abs(vx)<.4)vx=0;let t=performance.now();
  const f=n=>{const d=Math.min(40,n-t);t=n;pan(vx*d,vy*d);const k=Math.exp(-d/320);vx*=k;vy*=k;if(Math.hypot(vx,vy)>.03)fling=requestAnimationFrame(f);};
  if(Math.hypot(vx,vy)>.15)fling=requestAnimationFrame(f);
}
export function animateTo(x,y,z=V.z,ms=320){
  stopFling();const a=[V.x,V.y,V.z],t0=performance.now();
  if(matchMedia('(prefers-reduced-motion:reduce)').matches||document.hidden)ms=0;
  const f=n=>{const t=ms?Math.min(1,(n-t0)/ms):1,k=1-Math.pow(1-t,3);V.x=a[0]+(x-a[0])*k;V.y=a[1]+(y-a[1])*k;V.z=a[2]+(z-a[2])*k;clamp();paint();if(t<1)fling=requestAnimationFrame(f);else settle(0);};
  f(t0);
}
export function goPage(i,smooth=true){
  stopFling();
  const p=S.pages[Math.max(0,Math.min(S.pages.length-1,i))],y=p._y-(V.top+8)/V.z;
  if(smooth)animateTo(V.x,y);else{V.y=y;clamp();paint();settle();}
}
export function reveal(pg,b){animateTo(pg._x+(b[0]+b[2])/2-V.w/2/V.z,pg._y+(b[1]+b[3])/2-V.h*.42/V.z);}
export function currentPage(){const y=V.y+V.h*.42/V.z;let i=S.pages.findIndex(p=>y<p._y+p.h+GAP);return i<0?S.pages.length-1:i;}
/** Screen point -> {page,x,y}; page is the one under the point, else null. */
export function toPage(sx,sy,lock){
  const c=at(sx,sy),p=lock||S.pages.find(p=>c.y>=p._y&&c.y<=p._y+p.h&&c.x>=p._x&&c.x<=p._x+pageW(p));
  return p?{page:p,x:c.x-p._x,y:c.y-p._y}:null;
}
export const toScreen=(p,x,y)=>({x:(p._x+x-V.x)*V.z,y:(p._y+y-V.y)*V.z});
const req=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(paint);};
function paint(){
  if(!S.doc)return;
  V.world.style.transform=`translate3d(${-V.x*V.z}px,${-V.y*V.z}px,0) scale(${V.z/V.zr})`;
  const a=V.y-V.h*.6/V.z,b=V.y+V.h*1.6/V.z;
  for(const p of S.pages){const vis=p._y<b&&p._y+p.h>a;if(vis&&!live.has(p))mount(p);else if(!vis&&live.has(p))drop(p);}
  emit('view');
}
export function settle(ms=150){clearTimeout(timer);timer=setTimeout(()=>{if(!S.doc)return;V.zr=V.z;for(const[p,r]of live){place(p,r.el);plates(p,r);}paint();emit('settle');},ms);}
function mount(p){
  const el=document.createElement('div');el.className='page';el.innerHTML='<div class="chips"></div>';el._page=p;
  const r={el,full:null,crop:null};live.set(p,r);V.world.append(el);place(p,el);emit('mount',p,el);queueMicrotask(()=>live.get(p)===r&&plates(p,r));
}
function place(p,el){const z=V.zr;el.style.cssText=`left:${p._x*z}px;top:${p._y*z}px;width:${pageW(p)*z}px;height:${p.h*z}px;--z:${z}`;el.classList.toggle('dark',darkPaper(p));}
const kill=pl=>{pl?.task?.cancel();pl?.el.querySelectorAll('canvas').forEach(c=>c.width=c.height=0);pl?.el.remove();};
function drop(p){const r=live.get(p);kill(r.full);kill(r.crop);r.el.remove();live.delete(p);}
const dropAll=()=>[...live.keys()].forEach(drop);
export const pageEl=p=>live.get(p)?.el;
// A plate is one set of canvases (paper, highlighter, ink) covering a region of a page.
function plates(p,r){
  const w=pageW(p),want=V.zr*dpr(),cap=Math.sqrt(CAP/(w*p.h)),s=Math.min(want,cap);
  if(!r.full||r.stale||r.full.s<s*.8||r.full.s>s*1.9&&want<cap)swap(p,r,'full',s,[0,0,w,p.h]);
  if(want<=cap*1.15){kill(r.crop);r.crop=null;}
  else{
    const x0=Math.max(0,V.x-p._x),y0=Math.max(0,V.y-p._y),x1=Math.min(w,V.x-p._x+V.w/V.z),y1=Math.min(p.h,V.y-p._y+V.h/V.z);
    if(x1<=x0||y1<=y0){kill(r.crop);r.crop=null;}
    else{
      const c=r.crop?.reg,ok=c&&!r.stale&&Math.abs(r.crop.s/want-1)<.12&&c[0]<=x0+.5&&c[1]<=y0+.5&&c[0]+c[2]>=x1-.5&&c[1]+c[3]>=y1-.5;
      if(!ok){const mx=(x1-x0)*.25,my=(y1-y0)*.25,a=Math.max(0,x0-mx),b=Math.max(0,y0-my),rw=Math.min(w,x1+mx)-a,rh=Math.min(p.h,y1+my)-b;
        swap(p,r,'crop',Math.min(want,Math.sqrt(CAP*1.5/(rw*rh))),[a,b,rw,rh]);}
    }
  }
  r.stale=false;
}
function swap(p,r,kind,s,reg){
  const old=r[kind],W=pageW(p),el=document.createElement('div');el.className='plate '+kind;
  const pc=(v,t)=>v/t*100+'%';el.style.cssText=`left:${pc(reg[0],W)};top:${pc(reg[1],p.h)};width:${pc(reg[2],W)};height:${pc(reg[3],p.h)}`;
  const pl=r[kind]={el,s,reg,hl:null,ink:null};
  const mk=c=>{const k=document.createElement('canvas');k.className=c;k.width=Math.round(reg[2]*s);k.height=Math.round(reg[3]*s);el.append(k);return k;};
  const base=mk('base'),x=base.getContext('2d',{alpha:false});x.setTransform(s,0,0,s,-reg[0]*s,-reg[1]*s);
  const finish=()=>{old&&kill(old);};
  if(p.source==='pdf'&&V.pdf){
    x.fillStyle='#fff';x.fillRect(0,0,W,p.h);
    if(W>p.w){x.fillStyle='#F3F6F9';x.fillRect(p.w,0,W-p.w,p.h);x.fillStyle='#C3CEDC';for(let y=24;y<p.h;y+=18)for(let q=p.w+16;q<W;q+=18)x.fillRect(q,y,1,1);x.fillRect(p.w,0,.7,p.h);}
    const cw=Math.min(reg[2],p.w-reg[0]);
    if(cw>0){const t=pl.task=renderPdf(V.pdf,p.pdfPage,s,[reg[0],reg[1],cw,reg[3]]);
      t.promise.then(()=>{if(r[kind]!==pl)return;x.setTransform(1,0,0,1,0,0);x.drawImage(t.canvas,0,0);t.canvas.width=0;pl.task=null;finish();}).catch(e=>{if(e?.name!=='RenderingCancelledException'){console.warn(e);finish();}});
      if(old){old.el.style.zIndex=1;}
    }else finish();
  }else{drawTemplate(x,p,W,true);finish();}
  inkPlate(p,pl);
  if(kind==='full')r.el.prepend(el);else r.el.insertBefore(el,r.el.querySelector('.chips'));
  if(old&&old.el.isConnected)r.el.insertBefore(old.el,kind==='full'?el.nextSibling:r.el.querySelector('.chips'));
}
function inkPlate(p,pl,rect){
  const g=c=>{let k=pl[c];if(!k){k=pl[c]=document.createElement('canvas');k.className=c;k.width=Math.round(pl.reg[2]*pl.s);k.height=Math.round(pl.reg[3]*pl.s);if(c==='hl')pl.el.insertBefore(k,pl.ink||null);else pl.el.append(k);}
    const x=k.getContext('2d');x.setTransform(1,0,0,1,0,0);if(!rect)x.clearRect(0,0,k.width,k.height);x.setTransform(pl.s,0,0,pl.s,-pl.reg[0]*pl.s,-pl.reg[1]*pl.s);
    if(rect){x.save();x.beginPath();x.rect(rect[0],rect[1],rect[2]-rect[0],rect[3]-rect[1]);x.clip();x.clearRect(rect[0],rect[1],rect[2]-rect[0],rect[3]-rect[1]);}return x;};
  const ink=g('ink'),need=pl.hl||(S.strokes.get(p.id)||[]).some(s=>s.tool==='marker');
  const hl=need?g('hl'):null;drawInk(p,hl,ink,{rect});if(rect){ink.restore();hl?.restore();}
}
/** Redraw ink. rect (page units) limits the work to one area. */
export function redraw(pg,rect){for(const[p,r]of live)if(!pg||p===pg){if(r.full)inkPlate(p,r.full,rect);if(r.crop)inkPlate(p,r.crop,rect);}}
// ---- wet layer (the stroke being drawn)
export function clearWet(){V.wx.setTransform(1,0,0,1,0,0);V.wx.clearRect(0,0,V.wet.width,V.wet.height);}
export function wetTo(p){const d=dpr(),z=V.z*d;V.wx.setTransform(z,0,0,z,(p._x-V.x)*z,(p._y-V.y)*z);return V.wx;}
export function wetScreen(){V.wx.setTransform(dpr(),0,0,dpr(),0,0);return V.wx;}
// ---- composite one page into a canvas, for thumbnails and export
export async function composite(p,scale,{pdf=V.pdf,dark=false,items}={}){
  const w=pageW(p),c=document.createElement('canvas');c.width=Math.round(w*scale);c.height=Math.round(p.h*scale);
  const x=c.getContext('2d',{alpha:false});x.scale(scale,scale);x.fillStyle='#fff';x.fillRect(0,0,w,p.h);
  if(p.source==='pdf'&&pdf){const t=renderPdf(pdf,p.pdfPage,scale,[0,0,p.w,p.h]);await t.promise;x.drawImage(t.canvas,0,0,p.w,p.h);t.canvas.width=0;}
  else drawTemplate(x,p,w,dark);
  dark=dark||p.template==='slate';
  const h=document.createElement('canvas');h.width=c.width;h.height=c.height;const hx=h.getContext('2d');hx.scale(scale,scale);
  drawInk(p,hx,null,{dark,items,study:false});x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation=dark?'source-over':'multiply';x.drawImage(h,0,0);h.width=0;
  x.globalCompositeOperation='source-over';x.scale(scale,scale);drawInk(p,null,x,{dark,items,study:false});return c;
}

/** Add one finished item without redrawing the whole page. */
export function drawOne(pg,s){
  const r=live.get(pg);if(!r)return;
  for(const pl of[r.full,r.crop])if(pl){
    if(s.tool==='marker'&&!pl.hl){inkPlate(pg,pl);continue;}
    const x=pl[s.tool==='marker'?'hl':'ink'].getContext('2d');x.setTransform(pl.s,0,0,pl.s,-pl.reg[0]*pl.s,-pl.reg[1]*pl.s);
    drawInk(pg,s.tool==='marker'?x:null,s.tool==='marker'?null:x,{items:[s]});
  }
}
