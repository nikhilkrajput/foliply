// Sheets: thin named ink layers over the whole document, and the Fan that spreads them out.
import{S,on,emit,orderedSheets,activeSheet,pageItems,darkPaper}from'./state.js';
import{addSheet,saveSheet,deleteSheet,saveDoc}from'./model.js';
import{V,redraw,currentPage,toScreen,pageW,composite}from'./view.js';
import{drawInk}from'./render.js';
import{clearSel,commitText}from'./tools.js';
import{plies}from'./looks.js';
import{h,ib,btn,menu,ask,toast,icon,closePanel,closePop}from'./ui.js';
let tabs;
export function mountSheets(root){
  tabs=h('div.tabs',{'aria-label':'Sheets','data-hit':'1'});root.append(tabs);
  on('sheets',()=>{redraw();draw();emit('items');});on('sheetflag',s=>saveSheet(s));on('view',place);on('drawing',v=>tabs.classList.toggle('faint',v));
}
export function draw(){
  if(!S.doc)return;const a=activeSheet();
  tabs.replaceChildren(...orderedSheets().slice().reverse().map(s=>h('button.tab'+(s===a?'.on':'')+(s.visible?'':'.off'),{type:'button',style:`--t:${s.tint}`,'aria-pressed':s===a,title:s===a?`Writing on “${s.name}”. Press for options.`:`Write on “${s.name}”`,
    onclick:e=>s===a?opts(e.currentTarget,s):use(s)},h('i'),h('span',{},s.name),s.locked?h('b',{html:icon('lock',14)}):!s.visible?h('b',{html:icon('eyeoff',14)}):null)));
  place();
}
function place(){
  if(!tabs||!S.doc)return;const p=S.pages[currentPage()];if(!p)return;
  const x=toScreen(p,pageW(p),0).x,room=V.w-x;tabs.style.left=(room>46?x:V.w-(V.w<700?34:42))+'px';tabs.classList.toggle('float',room<=46);
}
function use(s){clearSel();commitText();S.doc.activeSheetId=s.id;if(!s.visible)s.visible=true;saveSheet(s);toast(`Writing on “${s.name}”.`);}
const rename=async s=>{const n=await ask('Name this sheet',{value:s.name,ok:'Save'});if(n){s.name=n;saveSheet(s);}};
const remove=async s=>{const n=[...S.strokes.values()].flat().filter(x=>x.sheetId===s.id&&!x.deletedAt).length;if(await ask(`Delete “${s.name}”?`,{text:`${n} ${n===1?'item':'items'} on this sheet will be deleted from every page. This cannot be undone.`,ok:'Delete sheet',danger:true})){clearSel();(await import('./history.js')).resetHistory();await deleteSheet(s);}};
const flip=(s,k)=>{clearSel();s[k]=!s[k];return saveSheet(s);};
const TINTS=['#1F3FBF','#C2272D','#1E7A4C','#7A2E7A','#0E7C86','#C77F00'];
const opts=(a,s)=>menu(a,[{icon:s.visible?'eyeoff':'eye',label:s.visible?'Hide sheet':'Show sheet',run:()=>flip(s,'visible')},{icon:'lock',label:s.locked?'Unlock':'Lock',run:()=>flip(s,'locked')},{icon:'edit',label:'Rename',run:()=>rename(s)},
  {icon:'marker',label:'Next tab colour',run(){s.tint=TINTS[(TINTS.indexOf(s.tint)+1)%6];saveSheet(s);}},'-',{icon:'plus',label:'New sheet',run:fresh},{icon:'sheets',label:'Fan out all sheets',run:fan},{icon:'trash',label:'Delete sheet',danger:true,off:S.sheets.length<2,run:()=>remove(s)}]);
async function fresh(){const n=await ask('New sheet',{text:'A clear sheet over every page of this document.',value:`Sheet ${S.sheets.length+1}`,ok:'Add sheet'});if(n){clearSel();await addSheet(n);}}

let fanEl=null;
export async function fan(){
  if(fanEl)return closeFan();closePanel();closePop();clearSel();commitText();
  const pg=S.pages[currentPage()],W=pageW(pg),phone=innerWidth<700,k=Math.min(innerWidth*(phone?.58:.4)/W,innerHeight*(phone?.4:.72)/pg.h),d=Math.min(2,devicePixelRatio||1);
  const stage=h('div.fstage',{style:`width:${W*k}px;height:${pg.h*k}px`}),rows=h('div.frows',{role:'list'});
  const el=fanEl=h('div.fan',{role:'dialog','aria-label':'Sheets','data-hit':'1',onclick:e=>{if(e.target===el||e.target.classList.contains('fview'))closeFan();}},h('div.fview',{},stage),
    h('div.fside',{},h('h2',{},'Sheets'),h('p.hint',{},'Top sheet first. Drag to reorder, press to write on it.'),rows,h('div.row',{},btn('New sheet',async()=>{await fresh();if(fanEl)build();},'main','plus'),btn('Done',closeFan))));
  el.insertAdjacentHTML('afterbegin',plies);document.body.append(el);
  const base=h('div.film.basef');stage.append(base);
  composite(pg,k*d,{dark:darkPaper(pg),items:[]}).then(c=>{c.removeAttribute('style');base.append(c);});
  const gap=()=>Math.min(phone?50:86,(phone?180:380)/Math.max(1,S.sheets.length));
  const films=new Map();
  const pose=()=>{const o=orderedSheets(),g=gap();stage.style.setProperty('--lift',-g*o.length/2+'px');o.forEach((s,i)=>{const f=films.get(s.id);if(f){f.style.setProperty('--h',(i+1)*g+'px');f.style.setProperty('--i',i);f.classList.toggle('on',s.id===S.doc.activeSheetId);f.classList.toggle('off',!s.visible);}});};
  function build(){
    for(const[id,f]of films)if(!S.sheets.some(s=>s.id===id)){f.remove();films.delete(id);}
    for(const s of orderedSheets())if(!films.has(s.id)){
      const c=h('canvas',{width:W*k*d,height:pg.h*k*d}),x=c.getContext('2d');x.scale(k*d,k*d);const it=pageItems(pg).filter(i=>i.sheetId===s.id&&!i.deletedAt);drawInk(pg,x,x,{items:it,study:false});
      const f=h('button.film',{type:'button','aria-label':`Write on ${s.name}`,style:`--t:${s.tint}`,onclick:()=>{use(s);closeFan();}},c,h('em',{},s.name));films.set(s.id,f);stage.append(f);
    }
    rows.replaceChildren(...orderedSheets().slice().reverse().map(s=>{
      const n=[...S.strokes.values()].flat().filter(x=>x.sheetId===s.id&&!x.deletedAt).length;
      const r=h('div.frow'+(s.id===S.doc.activeSheetId?'.on':''),{role:'listitem',style:`--t:${s.tint}`},h('button.fgrip',{type:'button','aria-label':`Move ${s.name}. Use the arrow keys.`,html:icon('grip',20),onpointerdown:e=>drag(e,r,s),onkeydown:e=>{const m={ArrowUp:1,ArrowDown:-1}[e.key];if(m){e.preventDefault();shift(s,m);}}}),
        h('button.fname',{type:'button',onclick:()=>{use(s);closeFan();}},h('span',{},s.name),h('small',{},`${n} ${n===1?'mark':'marks'} in all`)),ib(s.visible?'eye':'eyeoff',s.visible?'Hide':'Show',async()=>{await flip(s,'visible');build();}),ib('more','Options',e=>menu(e.currentTarget,[{icon:'edit',label:'Rename',run:async()=>{await rename(s);build();}},{icon:'lock',label:s.locked?'Unlock':'Lock',run:async()=>{await flip(s,'locked');build();}},{icon:'trash',label:'Delete sheet',danger:true,off:S.sheets.length<2,run:async()=>{await remove(s);if(fanEl)build();}}])));
      r._id=s.id;return r;}));
    pose();
  }
  const save=()=>{redraw();saveDoc();draw();};
  const shift=(s,m)=>{const o=S.doc.sheetOrder,i=o.indexOf(s.id),j=i+m;if(j<0||j>=o.length)return;[o[i],o[j]]=[o[j],o[i]];save();build();rows.querySelectorAll('.fgrip')[o.length-1-j]?.focus();};
  function drag(e,row,s){
    e.preventDefault();const t=e.currentTarget;t.setPointerCapture(e.pointerId);row.classList.add('drag');let y0=e.clientY;
    const mv=v=>{const dy=v.clientY-y0;row.style.transform=`translateY(${dy}px)`;const nb=dy<0?row.previousElementSibling:row.nextElementSibling;
      if(nb&&Math.abs(dy)>nb.offsetHeight*.6){dy<0?nb.before(row):nb.after(row);y0+=Math.sign(dy)*(nb.offsetHeight+6);row.style.transform=`translateY(${v.clientY-y0}px)`;S.doc.sheetOrder=[...rows.children].map(r=>r._id).reverse();pose();try{t.setPointerCapture(v.pointerId);}catch{}}};
    const up=()=>{t.removeEventListener('pointermove',mv);t.removeEventListener('pointerup',up);t.removeEventListener('pointercancel',up);row.classList.remove('drag');row.style.transform='';save();};
    t.addEventListener('pointermove',mv);t.addEventListener('pointerup',up);t.addEventListener('pointercancel',up);
  }
  build();requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('in')));
  addEventListener('keydown',esc);
}
const esc=e=>{if(e.key==='Escape'&&!document.querySelector('.pop,dialog[open]'))closeFan();};
export function closeFan(){if(!fanEl)return;const e=fanEl;fanEl=null;removeEventListener('keydown',esc);e.classList.remove('in');e.classList.add('out');setTimeout(()=>e.remove(),380);}
