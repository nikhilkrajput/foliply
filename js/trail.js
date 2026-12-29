// Margin marks: chips on the page, and the Trail, a fixed list in page order.
import{S,on,emit,itemsAt,sheet,fail}from'./state.js';
import*as db from'./store.js';
import{reveal,pageEl,pageW}from'./view.js';
import{h,panel,toast,ago}from'./ui.js';
const NAMES={'★':'Important','?':'Question','!':'Watch out','✓':'Done'};
let body,filter=null;
export function mountTrail(){
  on('mount',(p,el)=>chips(p,el));on('items',()=>{S.pages.forEach(p=>{const e=pageEl(p);if(e)chips(p,e);});if(body)list();});
  on('time',()=>S.pages.forEach(p=>{const e=pageEl(p);if(e)chips(p,e);}));
  on('marked',s=>{const p=S.pages.find(p=>p.id===s.pageId);pop(p,s);toast(`Marked as ${NAMES[s.mark].toLowerCase()}.`,'Undo',()=>unmark(s));});
}
const pop=(p,s)=>pageEl(p)?.querySelector(`[data-id="${s.id}"]`)?.classList.add('new');
function unmark(s){s.mark=null;db.put('strokes',s).catch(fail);emit('items');}
function chips(p,el){
  const box=el.querySelector('.chips');if(!box)return;const W=pageW(p);
  box.replaceChildren(...itemsAt(p).filter(s=>s.mark).map(s=>{const b=s.markBox||s.bbox;return h('span.chip',{'data-id':s.id,title:NAMES[s.mark],style:`left:${b[2]/W*100}%;top:${b[1]/p.h*100}%`},s.mark);}));
}
export function toggleTrail(){filter=null;body=h('div.trail');if(!panel('trail','Trail',body,()=>body=null))body=null;else list();}
function list(){
  const all=S.pages.flatMap(p=>itemsAt(p).filter(s=>s.mark).map(s=>({p,s}))).sort((a,b)=>a.p.index-b.p.index||a.s.bbox[1]-b.s.bbox[1]),cnt=m=>all.filter(x=>x.s.mark===m).length;
  const rows=all.filter(x=>!filter||x.s.mark===filter);
  body.replaceChildren(h('div.filters',{},Object.entries(NAMES).map(([m,n])=>h('button.fchip'+(filter===m?'.on':''),{type:'button','aria-pressed':filter===m,onclick:()=>{filter=filter===m?null:m;list();}},h('b',{},m),h('span',{},n),h('small',{},String(cnt(m)))))),
    rows.length?h('ol.marks',{},rows.map(({p,s})=>h('li',{},h('button',{type:'button',onclick:()=>reveal(p,s.bbox)},h('b',{},s.mark),h('span',{},`Page ${p.index+1}`),h('small',{},`${sheet(s.sheetId)?.name||''}, ${ago(s.createdAt)}`)),h('button.x',{type:'button','aria-label':`Remove mark on page ${p.index+1}`,onclick:()=>unmark(s)},'×')))):
    h('div.empty',{},h('div.demo',{'aria-hidden':'true'},'★ ? ! ✓'),h('p',{},all.length?'No marks of this kind.':'Draw a star anywhere, or a ?, ! or ✓ in the page margin. Your ink becomes a mark and is listed here.')));
}
