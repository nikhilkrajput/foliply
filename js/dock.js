// The Crescent: a quarter-circle of tools under the resting thumb.
import{S,cfg,setCfg,on,INKS,MARKERS,isDark,inkOn,darkPaper,inkColour}from'./state.js';
import{PENS,packPts}from'./stroke.js';
import{drawItem}from'./render.js';
import{setTool,penKey,style}from'./tools.js';
import{undo,redo,canUndo,canRedo}from'./history.js';
import{currentPage}from'./view.js';
import{h,ib,popover,icon,closePop}from'./ui.js';
const TOOLS=[['pen','pen','Pen'],['marker','marker','Highlighter'],['veil','veil','Veil: hide parts to test yourself'],['eraser','eraser','Eraser'],['lasso','lasso','Select'],['more','shape','More tools']];
const EXTRA=[['shape','Shapes'],['text','Type text'],['laser','Laser pointer']];
// thin, medium, thick for each tool; medium is the starting size
const SIZES={fountain:[1.4,2.6,5],ball:[.8,1.6,3.4],pencil:[1.6,2.8,5],chalk:[3,5,9],marker:[8,13,22],veil:[12,20,32],shape:[1,1.6,3.5],text:[12,16,24]};
let el,held=false,late=false,was=false;
const dark=()=>S.doc?darkPaper(S.pages[currentPage()]||S.pages[0]):isDark();
export function mountDock(root){
  el=h('nav.dock',{'aria-label':'Drawing tools','data-hit':'1'});root.append(el);
  ['tool','history','pen'].forEach(e=>on(e,draw));on('cfg',k=>{if(['pens','pen','recent','hand','dockOpen','look'].includes(k))draw();});
  // never rebuild the buttons while a finger is on one, or the tap would be lost
  el.addEventListener('pointerdown',()=>{held=true;});el.addEventListener('click',()=>{held=false;},true);for(const n of['pointerup','pointercancel'])addEventListener(n,()=>{if(held)setTimeout(()=>{held=false;if(late){late=false;draw();}},150);});
  on('settle',()=>{const d=dark();if(d!==el._d)draw();});
  on('drawing',v=>el.classList.toggle('faint',v));draw();
}
const setStyle=(k,v)=>{const key=penKey();held=false;if(k==='color'&&!['marker','veil'].includes(key)){inkColour(v);setCfg('pens',{...cfg.pens});}else setCfg('pens',{...cfg.pens,[key]:{...cfg.pens[key],[k]:v}});if(k==='color'&&S.tool!=='marker'&&!cfg.recent.includes(v))setCfg('recent',[v,...cfg.recent].slice(0,4));};
function draw(){
  if(!el)return;if(held){late=true;return;}const d=el._d=dark(),small=innerWidth<700,R=small?[60,112,166]:[66,122,182],open=cfg.dockOpen,left=cfg.hand==='right';
  el.className=`dock ${left?'left':'right'} ${open?'open':'shut'} ${small?'small':''} ${open&&!was?'fresh':''}`;was=open;el.style.setProperty('--r',R[2]+34+'px');
  const at=(r,g)=>`--x:${(left?1:-1)*r*Math.cos(g)}px;--y:${-r*Math.sin(g)}px`,kids=[h('div.disc',{'aria-hidden':'true'},h('i',{style:`--q:${R[1]+27}px`}),h('i',{style:`--q:${R[0]+26}px`}))];
  const xt=EXTRA.find(x=>x[0]===S.tool),st=style(),paint=['pen','marker','shape','text'].includes(S.tool);
  if(open){
    TOOLS.forEach(([id,ic,label],i)=>{
      const cur=id==='more'?!!xt:S.tool===id,b=ib(id==='more'&&xt?xt[0]:id==='pen'?S.pen:ic,id==='more'&&xt?xt[1]:id==='pen'?PENS[S.pen].name:label,()=>{if(id==='more')return extra(b);if(cur&&['pen','marker','veil'].includes(id))penCase(b);else{held=false;setTool(id);}},'tool'+(cur?'.on':''));
      b.style.cssText=at(R[2],(3+i*84/5)*Math.PI/180)+`;--i:${i}`;b.setAttribute('aria-pressed',cur);if(id==='pen'){b.style.setProperty('--ink',inkOn(cfg.pens[S.pen].color,d));b.classList.add('inked');}kids.push(b);
    });
    const list=S.tool==='marker'?MARKERS.slice(0,4).map(m=>m[1]):cfg.recent;
    list.forEach((c,i)=>{const n=[...INKS,...MARKERS].find(x=>x[1]===c)?.[0]||'Custom colour',b=h('button.dot'+(paint&&st.color===c?'.on':''),{type:'button','aria-label':n,title:n,disabled:!paint,onclick:()=>setStyle('color',c),style:at(R[1],(4+i*82/4)*Math.PI/180)+`;--c:${S.tool==='marker'?c:inkOn(c,d)};--i:${i}`});kids.push(b);});
    const z=h('button.dot.size',{type:'button','aria-label':'Pens, thickness and colours',title:'Pens, thickness and colours',onclick:e=>penCase(e.currentTarget),disabled:['eraser','lasso','laser'].includes(S.tool),style:at(R[1],86*Math.PI/180)+`;--c:var(--text);--s:${Math.max(5,Math.min(20,st.size*(PENS[penKey()]?.flat?.7:3)))}px;--i:4`});kids.push(z);
    const u=ib('undo','Undo',undo,'mini'),r=ib('redo','Redo',redo,'mini');u.disabled=!canUndo();r.disabled=!canRedo();u.style.cssText=at(R[0],72*Math.PI/180);r.style.cssText=at(R[0],16*Math.PI/180);kids.push(u,r);
    const sz=SIZES[penKey()];if(sz)kids.push(h('div.sizes',{role:'group','aria-label':'Thickness',style:`--x:${left?32:-32}px;--y:${-(R[2]+68)}px`},sz.map((v,i)=>{const n=(S.tool==='text'?['Small text','Medium text','Large text']:['Thin','Medium','Thick'])[i],on=Math.abs(st.size-v)<.05;return h('button'+(on?'.on':''),{type:'button','aria-label':n,title:n,'aria-pressed':on,onclick:()=>setStyle('size',v)},h('i',{style:`height:${[2,5,10][i]}px`}));})));
  }
  const p=h('button.puck',{type:'button','aria-label':open?'Fold the tools away':'Open the tools','aria-expanded':open,onclick:()=>setCfg('dockOpen',!cfg.dockOpen),html:icon(xt?.[0]||(S.tool==='pen'?S.pen:S.tool),26),style:`--ink:${S.tool==='veil'?'var(--mark)':S.tool==='marker'?st.color:paint?inkOn(st.color,d):'var(--text)'}`});
  kids.push(p);el.replaceChildren(...kids);
}
function extra(b){popover(b,h('div.menu',{},EXTRA.map(([t,l])=>h('button'+(S.tool===t?'.on':''),{type:'button',onclick:()=>{closePop();setTool(t);},html:icon(t,22)},h('span',{},l)))));}
/** Pen case: every swatch is drawn by the real ink engine. */
function penCase(b){
  const body=h('div.case'),d=dark();
  const wave=Array.from({length:26},(_,i)=>({x:8+i*3.3,y:21+Math.sin(i/3.6)*9,p:.25+.6*Math.abs(Math.sin(i/5)),t:i*8}));
  const sw=(k,o,w=100,ht=42)=>{const c=h('canvas',{width:w*2,height:ht*2,'aria-hidden':'true'}),x=c.getContext('2d');x.scale(2,2);drawItem(x,{tool:k,pts:packPts(PENS[k].flat?[{x:8,y:21},{x:92,y:21}]:wave),...o},d);return c;};
  const fill=()=>{
    const key=penKey(),st=style(),P=PENS[key],marker=key==='marker',veil=key==='veil',items=[];
    if(S.tool==='pen')items.push(h('div.pens',{},['fountain','ball','pencil','chalk'].map(k=>h('button.penb'+(S.pen===k?'.on':''),{type:'button','aria-pressed':S.pen===k,onclick:()=>{S.pen=k;setCfg('pen',k);fill();}},sw(k,cfg.pens[k]),h('span',{},PENS[k].name)))));
    const[mn,mx,step]=S.tool==='text'?[10,48,1]:P?.flat?[5,44,1]:[.6,14,.2],out=h('output',{},st.size.toFixed(step<1?1:0));
    items.push(h('label.slide',{},h('span',{},S.tool==='text'?'Text size':'Thickness'),h('input',{type:'range',min:mn,max:mx,step,value:st.size,oninput:e=>{out.value=(+e.target.value).toFixed(step<1?1:0);},onchange:e=>{setStyle('size',+e.target.value);fill();}}),out));
    if(!veil){
      items.push(h('div.swatches',{},(marker?MARKERS:INKS).map(([n,c])=>h('button.sw'+(st.color===c?'.on':''),{type:'button','aria-label':n,title:n,style:`--c:${marker?c:inkOn(c,d)}`,onclick:()=>{setStyle('color',c);fill();}})),
        h('label.sw.custom',{title:'Any colour'},h('input',{type:'color','aria-label':'Any colour',value:st.color,onchange:e=>{setStyle('color',e.target.value);fill();}}))));
      if(d&&!marker)items.push(h('p.hint',{},'On dark paper each ink turns into its chalk twin.'));
    }else items.push(h('p.hint',{},'Paint a veil over an answer, then press Study to test yourself.'));
    body.replaceChildren(...items);
  };
  fill();popover(b,body);
}
