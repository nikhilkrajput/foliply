// Study run: veils go solid, tap to lift, then say whether you knew it.
import{S,emit,itemsAt,fail}from'./state.js';
import*as db from'./store.js';
import{redraw,reveal}from'./view.js';
import{h,btn,toast}from'./ui.js';
import{distToSeg}from'./geometry.js';
let bar,queue=[],score;
export function toggleStudy(root,{setTool,clearSel}={}){
  if(S.study)return endStudy();clearSel?.();
  queue=S.pages.flatMap(p=>itemsAt(p).filter(s=>s.tool==='veil').map(s=>({p,s})));
  if(!queue.length){toast('Nothing to test yet. Paint a veil over an answer first.','Get the veil',()=>setTool?.('veil'));return;}
  // missed ones first, then the ones not seen for longest
  queue.sort((a,b)=>(b.s.missed-b.s.knew)-(a.s.missed-a.s.knew)||(a.s.lastSeen||0)-(b.s.lastSeen||0)||a.p.index-b.p.index||a.s.bbox[1]-b.s.bbox[1]);
  S.study={lifted:new Set,current:null,total:queue.length};score={knew:0,missed:[]};bar=h('div.sbar',{'data-hit':'1',role:'region','aria-label':'Study'});root.append(bar);document.body.classList.add('studying');next();
}
const cur=()=>queue[0];
function next(){
  if(!queue.length)return summary();S.study.current=cur().s.id;reveal(cur().p,cur().s.bbox);redraw();show();
}
function show(){
  const up=S.study.lifted.has(cur().s.id),n=S.study.total-queue.length;
  bar.replaceChildren(h('div.sprog',{style:`--p:${n/S.study.total*100}%`}),h('span.scount',{},`${queue.length} left`),
    ...(up?[btn('Missed',()=>mark(false),'bad'),btn('Knew it',()=>mark(true),'main','check')]:[btn('Skip',()=>{queue.push(queue.shift());next();}),btn('Lift the veil',lift,'main','eye')]),btn('Done',endStudy));
}
function lift(){S.study.lifted.add(cur().s.id);redraw();show();}
function mark(k){
  const{s}=queue.shift();s[k?'knew':'missed']=(s[k?'knew':'missed']||0)+1;s.lastSeen=Date.now();if(k)score.knew++;else score.missed.push(s);db.put('strokes',s).catch(fail);next();
}
export function tapVeil({page,x,y}){
  const s=itemsAt(page).reverse().find(s=>{if(s.tool!=='veil')return false;const a=s.pts;for(let i=4;i<a.length;i+=4)if(distToSeg(x,y,a[i-4],a[i-3],a[i],a[i+1])<s.size/2+4)return true;});
  if(!s)return;const i=queue.findIndex(q=>q.s===s);
  if(i>=0){queue.unshift(...queue.splice(i,1));S.study.current=s.id;S.study.lifted.has(s.id)?S.study.lifted.delete(s.id):S.study.lifted.add(s.id);redraw();show();}
}
function summary(){
  const t=score.knew+score.missed.length;S.study.current=null;redraw();
  bar.replaceChildren(h('div.sprog',{style:'--p:100%'}),h('span.scount',{},`You knew ${score.knew} of ${t}`),
    score.missed.length?btn(`Try the ${score.missed.length} missed again`,()=>{const m=new Set(score.missed.map(s=>s.id));queue=S.pages.flatMap(p=>itemsAt(p).filter(s=>m.has(s.id)).map(s=>({p,s})));m.forEach(i=>S.study.lifted.delete(i));S.study.total=queue.length;score={knew:0,missed:[]};next();},'main'):null||'',btn('Done',endStudy));
}
export function endStudy(){if(!S.study)return;S.study=null;bar.remove();document.body.classList.remove('studying');redraw();emit('tool');}
