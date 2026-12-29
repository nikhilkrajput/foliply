// Rewind: silent replay of the ink on this page. Ink from after the chosen moment is simply not there.
import{S,on,emit,pageItems,orderedSheets,inkOn}from'./state.js';
import{redraw,currentPage}from'./view.js';
import{clearSel,commitText}from'./tools.js';
import{h,ib}from'./ui.js';
let el,cv,ev=[],pos=1,play=null,speed=4,pg,bPlay,lab;
export const rewindOpen=()=>!!el;
export function toggleRewind(root){
  if(el)return closeRewind();clearSel();commitText();
  cv=h('canvas',{'aria-hidden':'true'});lab=h('span.rlabel');
  bPlay=ib('play','Replay the writing',toggle);const sp=h('button.speed',{type:'button','aria-label':'Replay speed',onclick:()=>{speed={1:4,4:16,16:1}[speed];sp.textContent=speed+'×';}},speed+'×');
  const tr=h('div.rtrack',{role:'slider',tabIndex:0,'aria-label':'Moment in time','aria-valuemin':'0','aria-valuemax':'100',onkeydown:e=>{const m={ArrowLeft:-1,ArrowRight:1,Home:-1e9,End:1e9}[e.key];if(m){e.preventDefault();e.stopPropagation();stop();const n=ev.length;set(Math.max(0,Math.min(n,Math.round(pos*n)+m))/(n||1));}}},cv,h('i.rhandle'));
  const mv=e=>{const r=tr.getBoundingClientRect();set(Math.max(0,Math.min(1,(e.clientX-r.left-14)/(r.width-28))));};
  tr.addEventListener('pointerdown',e=>{stop();tr.setPointerCapture(e.pointerId);mv(e);tr.onpointermove=mv;});for(const n of['pointerup','pointercancel'])tr.addEventListener(n,()=>tr.onpointermove=null);
  el=h('div.ribbon',{'data-hit':'1'},bPlay,tr,lab,sp,ib('close','Back to now',closeRewind));el._t=tr;root.append(el);document.body.classList.add('rewinding');load();
}
export function closeRewind(){if(!el)return;stop();el.remove();el=null;S.T=null;S.partial=null;document.body.classList.remove('rewinding');redraw();emit('tool');emit('time');}
function load(){
  pg=S.pages[currentPage()];const vis=new Set(orderedSheets().filter(s=>s.visible).map(s=>s.id));
  ev=pageItems(pg).filter(s=>vis.has(s.sheetId)).flatMap(s=>[{t:s.createdAt,s},...(s.deletedAt?[{t:s.deletedAt,s,del:1}]:[])]).sort((a,b)=>a.t-b.t);
  pos=1;S.T=null;draw();label();
}
function set(p){
  pos=p;const n=Math.round(p*ev.length);S.partial=null;S.T=n>=ev.length?null:n?ev[n-1].t:0;redraw(pg);draw();label(n);emit('time');
}
function label(n=ev.length){
  const e=ev[Math.max(0,n-1)];lab.textContent=!ev.length?'No ink on this page yet':n>=ev.length?'Now':n?new Date(e.t).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Before you began';
  el._t.setAttribute('aria-valuenow',Math.round(pos*100));el._t.setAttribute('aria-valuetext',lab.textContent);
}
function draw(){
  const t=el._t,w=t.clientWidth,ht=t.clientHeight,d=devicePixelRatio||1,W=w-28,dark=document.documentElement.dataset.theme==='dark',cs=getComputedStyle(document.body);
  if(cv.width!==Math.round(w*d)){cv.width=Math.round(w*d);cv.height=Math.round(ht*d);cv.style.cssText=`width:${w}px;height:${ht}px`;}
  const x=cv.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,ht);x.lineCap='round';
  x.strokeStyle=cs.getPropertyValue('--line');x.lineWidth=1;x.beginPath();x.moveTo(14,ht/2);x.lineTo(w-14,ht/2);x.stroke();
  // each stroke is a small dash, like the marks on birch bark
  const n=ev.length;ev.forEach((e,i)=>{const X=14+W*(i+.5)/n,l=e.del?3:4+Math.min(13,(e.s.pts.length/4)*.35),past=(i+.5)/n<=pos;
    x.globalAlpha=past?1:.28;x.strokeStyle=e.del?cs.getPropertyValue('--danger'):e.s.tool==='veil'?cs.getPropertyValue('--mark'):inkOn(e.s.color||'#14213D',dark);x.lineWidth=Math.max(1.2,Math.min(4,W/n*.55));x.beginPath();x.moveTo(X,ht/2-l);x.lineTo(X,ht/2+l);x.stroke();});
  x.globalAlpha=1;x.fillStyle=cs.getPropertyValue('--text');let last=0;
  ev.forEach((e,i)=>{if(e.t-last>3e5){x.beginPath();x.arc(14+W*i/n,ht-5,3,0,7);x.fill();}last=e.t;});
  t.querySelector('.rhandle').style.left=14+W*pos+'px';
}
const stop=()=>{if(play){cancelAnimationFrame(play.raf);play=null;bPlay.replaceWith(bPlay=ib('play','Replay the writing',toggle));}};
function toggle(){
  if(play){stop();return;}if(!ev.length)return;
  let i=pos>=1?0:Math.round(pos*ev.length);const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  bPlay.replaceWith(bPlay=ib('pause','Pause',toggle));play={raf:0};let t0=performance.now();
  const step=n=>{
    if(!play)return;
    for(let guard=0;guard<40;guard++){
      if(i>=ev.length){stop();set(1);return;}
      const e=ev[i],a=e.s.pts,dur=e.del||still?90:Math.min(6000,Math.max(60,a[a.length-1]))+60,k=(n-t0)*speed;
      S.T=e.t;S.partial=e.del?null:{id:e.s.id,t:k};
      if(k<dur)break;t0+=dur/speed;i++;S.partial=null;
    }
    pos=Math.min(1,(i+.5)/ev.length);redraw(pg);draw();label(i+1);emit('time');play.raf=requestAnimationFrame(step);
  };
  play.raf=requestAnimationFrame(step);
}
on('now',()=>closeRewind());on('view',()=>{if(el&&!play&&S.pages[currentPage()]!==pg){const p=pg;load();redraw(p);redraw(pg);}});
on('items',()=>{if(el&&S.T===null&&!play)load();});addEventListener('resize',()=>el&&draw());
