// What a pen, finger or mouse does on the paper.
import{S,cfg,look,now,on,emit,activeSheet,itemsAt,darkPaper,INKS,orderedSheets,uid,inkOn}from'./state.js';
import{PENS,pressureOf,simplify,packPts,bboxOf}from'./stroke.js';
import{inPoly,distToSeg,fitShape,bounds}from'./geometry.js';
import{recognise}from'./glyphs.js';
import{V,toPage,toScreen,clearWet,wetTo,wetScreen,pageW,pageEl,redraw}from'./view.js';
import{addItems,eraseItems,changeItems,changed}from'./history.js';
import{drawItem,layoutText,FONT}from'./render.js';
import{makeItem}from'./model.js';
import{h,ib,toast,popover,closePop,menu}from'./ui.js';
import{tapVeil}from'./study.js';
import{isWriting}from'./reader.js';
import{turnIntoText}from'./typed.js';
export const penKey=()=>S.tool==='pen'?S.pen:S.tool;
export const style=()=>cfg.pens[penKey()]||cfg.pens.ball;
export function setTool(t){if(S.tool!==t){clearSel();commitText();S.tool=t;}emit('tool');}
let cur=null;
function writable(){
  if(S.T!==null){toast('You are looking at the past. Return to now to write.','Now',()=>emit('now'));return false;}
  const s=activeSheet();
  if(s.locked){toast(`“${s.name}” is locked.`);return false;}
  if(!s.visible){toast(`“${s.name}” is hidden.`,'Show it',()=>{s.visible=true;emit('sheetflag',s);});return false;}
  return true;
}
const near=(s,x,y,r)=>{
  const b=s.bbox,w=PENS[s.tool]?.flat?s.size/2:s.size/3;r+=w;
  if(x<b[0]-r||x>b[2]+r||y<b[1]-r||y>b[3]+r)return false;
  if(s.text||s.blobId)return x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3];
  const a=s.pts;if(a.length===4)return Math.hypot(x-a[0],y-a[1])<r;
  for(let i=4;i<a.length;i+=4)if(distToSeg(x,y,a[i-4],a[i-3],a[i],a[i+1])<r)return true;return false;
};
export const hitItem=(pg,x,y,r,f=()=>true)=>itemsAt(pg).reverse().find(s=>f(s)&&near(s,x,y,r));

// ---- pens, highlighter, veil, shapes
const penTool={
  start(q){
    if(!writable())return false;const l=toPage(q.x,q.y);if(!l)return false;
    const st=style(),tool=S.tool==='shape'?'ball':penKey();
    cur={pg:l.page,tool,color:st.color,size:st.size,pts:[],t0:q.t,type:q.type,created:now(),dark:darkPaper(l.page)};
    V.wet.classList.toggle('blend',tool==='marker'&&!cur.dark);
    push(q,true);drawWet([]);
  },
  move(pts,pred){pts.forEach(p=>push(p));drawWet(pred);},
  end(){
    const c=cur;cur=null;if(!c)return;
    if(c.last){const l=c.pts.at(-1);if(Math.hypot(l.x-c.last.x,l.y-c.last.y)>.2)c.pts.push({...c.last,p:l.p*.9});}
    let shape=null,pts=c.pts;
    if(S.tool==='shape'){
      const f=fitShape(pts);if(f){shape=f.kind;pts=f.pts.map((p,i)=>({...p,p:.5,t:i*6}));}else toast('No clear shape there, so your line was kept.');
    }else if(PENS[c.tool].flat&&pts.length>1)pts=level(pts);
    if(PENS[c.tool].flat&&pts.length<2){clearWet();return;}
    const a=shape?packPts(pts):simplify(pts,c.size);
    const s=makeItem(c.pg,{tool:c.tool,color:c.color,size:c.size,pts:a,shape,bbox:bboxOf(a,PENS[c.tool].flat?0:c.size/2)});s.createdAt=c.created;
    if(c.tool==='veil')Object.assign(s,{knew:0,missed:0,lastSeen:null,bbox:bboxOf(a,c.size/2)});
    addItems([s]);clearWet();V.wet.classList.remove('blend');
    if(cfg.marks&&S.tool==='pen')mark(s,c);
  },
  cancel(){cur=null;clearWet();V.wet.classList.remove('blend');}
};
function push(q,first){
  const l=toPage(q.x,q.y,cur.pg),L=cur.pts.at(-1);
  if(first){cur.pts.push({x:l.x,y:l.y,p:pressureOf(q.type,q.p,1),t:0});cur.rx=l.x;cur.ry=l.y;cur.rt=q.t;return;}
  const dt=Math.max(.5,q.t-cur.rt),v=Math.hypot(l.x-cur.rx,l.y-cur.ry)*V.z/dt;cur.rx=l.x;cur.ry=l.y;cur.rt=q.t;
  // time-based smoothing: the same feel at 60, 120 and 240 samples a second
  const k=1-Math.exp(-dt/(q.type==='pen'?5:11)),x=L.x+(l.x-L.x)*k,y=L.y+(l.y-L.y)*k;cur.last={x:l.x,y:l.y,t:q.t-cur.t0};
  if(Math.hypot(x-L.x,y-L.y)*V.z<.5)return;
  cur.pts.push({x,y,p:pressureOf(q.type,q.p,v,L.p),t:q.t-cur.t0});
}
function drawWet(pred){
  if(!cur)return;clearWet();const l=cur.pts.at(-1),pts=[...cur.pts];if(cur.last)pts.push({...cur.last,p:l.p});
  for(const q of pred){const c=toPage(q.x,q.y,cur.pg);pts.push({x:c.x,y:c.y,p:l.p,t:l.t});}
  const x=wetTo(cur.pg);x.save();x.beginPath();x.rect(0,0,pageW(cur.pg),cur.pg.h);x.clip();
  drawItem(x,{tool:cur.tool,color:cur.color,size:cur.size,pts:packPts(pts)},cur.dark,{litho:look()==='litho'});x.restore();
}
// Highlighter and veil lines that are almost level become level.
function level(pts){
  const[x0,y0,x1,y1]=bounds(pts);if(x1-x0<16||(y1-y0)/(x1-x0)>.14)return pts;
  const y=pts.reduce((s,p)=>s+p.y,0)/pts.length,f=pts[0],l=pts.at(-1);return[{...f,y},{...l,y}];
}
// ---- margin marks
let prev=null;
const xy=a=>{const o=[];for(let i=0;i<a.length;i+=4)o.push({x:a[i],y:a[i+1]});return o;};
function mark(s,c){
  const p=prev&&prev.s.pageId===s.pageId&&!prev.s.deletedAt&&s.createdAt-prev.end<1300?prev.s:null;prev={s,end:Date.now()};
  const m=recognise(xy(s.pts),p&&xy(p.pts));if(!m)return;
  const b=s.bbox,x=(b[0]+b[2])/2,W=c.pg.w,inMargin=x<W*.14||x>W*.86;
  if(m!=='★'&&!inMargin)return;
  s.mark=m;if(m==='?'||m==='!')s.markBox=bboxOf(new Float32Array([...s.pts,...p.pts]));
  changeQuiet(s);emit('marked',s);
}
async function changeQuiet(s){const db=await import('./store.js');await db.put('strokes',s);changed();}

// ---- eraser: only touches the active sheet
const eraser={
  start(q){if(!writable())return false;cur={hit:[],pages:new Map,q};this.move([q]);},
  move(pts){
    const r=11,id=activeSheet().id;
    // fill the gaps between samples so a fast sweep misses nothing
    pts=pts.flatMap(q=>{const a=cur.q,n=Math.max(1,Math.ceil(Math.hypot(q.x-a.x,q.y-a.y)/8));cur.q=q;return Array.from({length:n},(_,i)=>({x:a.x+(q.x-a.x)*(i+1)/n,y:a.y+(q.y-a.y)*(i+1)/n}));});
    for(const q of pts){const l=toPage(q.x,q.y);if(!l)continue;
      for(const s of itemsAt(l.page))if(s.sheetId===id&&near(s,l.x,l.y,r/V.z)){s.deletedAt=Date.now();cur.hit.push(s);const b=s.bbox,o=cur.pages.get(l.page)||[1e9,1e9,-1e9,-1e9];cur.pages.set(l.page,[Math.min(o[0],b[0]-3),Math.min(o[1],b[1]-3),Math.max(o[2],b[2]+3),Math.max(o[3],b[3]+3)]);}}
    cur.pages.forEach((r,p)=>redraw(p,r));cur.pages.clear();
    clearWet();const x=wetScreen(),l=pts.at(-1);x.strokeStyle=getComputedStyle(document.body).getPropertyValue('--text');x.globalAlpha=.6;x.lineWidth=1.5;x.beginPath();x.arc(l.x,l.y,r,0,7);x.stroke();x.globalAlpha=1;
  },
  end(){clearWet();if(cur?.hit.length)eraseItems(cur.hit,true);cur=null;},
  cancel(){clearWet();if(cur){const p=new Set;cur.hit.forEach(s=>{s.deletedAt=null;p.add(S.pages.find(q=>q.id===s.pageId));});p.forEach(x=>redraw(x));}cur=null;}
};
// ---- lasso and selection
let sel=null;
const lasso={
  start(q){clearSel();if(!writable())return false;const l=toPage(q.x,q.y);if(!l)return false;cur={pg:l.page,pts:[l]};},
  move(pts){
    for(const q of pts)cur.pts.push(toPage(q.x,q.y,cur.pg));
    clearWet();const x=wetTo(cur.pg);x.strokeStyle=darkPaper(cur.pg)?'#8FB4FF':'#1F3FBF';x.lineWidth=1.8/V.z;x.setLineDash([7/V.z,5/V.z]);x.beginPath();cur.pts.forEach((p,i)=>i?x.lineTo(p.x,p.y):x.moveTo(p.x,p.y));x.stroke();
    x.globalAlpha=.07;x.fillStyle=x.strokeStyle;x.fill();x.globalAlpha=1;x.setLineDash([]);
  },
  end(){
    const{pg,pts}=cur;cur=null;clearWet();const id=activeSheet().id,mine=itemsAt(pg).filter(s=>s.sheetId===id),[a,b,c,d]=bounds(pts);let got;
    if(Math.max(c-a,d-b)<8/V.z){const s=mine.reverse().find(s=>near(s,pts[0].x,pts[0].y,12/V.z));got=s?[s]:[];}
    else got=mine.filter(s=>{
      if(s.text||s.blobId){const q=s.bbox;return inPoly((q[0]+q[2])/2,(q[1]+q[3])/2,pts);}
      let n=0;for(let i=0;i<s.pts.length;i+=4)if(inPoly(s.pts[i],s.pts[i+1],pts))n++;return n/(s.pts.length/4)>=.6;});
    if(got.length)select(pg,got);else toast(`Nothing selected on “${activeSheet().name}”.`);
  },
  cancel(){cur=null;clearWet();}
};
export function clearSel(){if(!sel)return;const s=sel;sel=null;s.el.remove();if(s.hidden){S.hidden=new Set;redraw(s.pg);clearWet();}}
export function select(pg,items){
  clearSel();const host=pageEl(pg);if(!host)return;
  const b=items.reduce((a,s)=>[Math.min(a[0],s.bbox[0]),Math.min(a[1],s.bbox[1]),Math.max(a[2],s.bbox[2]),Math.max(a[3],s.bbox[3])],[1e9,1e9,-1e9,-1e9]);
  const bar=h('div.selbar',{},ib('edit','Colour',e=>colours(e.currentTarget)),ib('copy','Duplicate',dup),ib('sheets','Send to another sheet',e=>send(e.currentTarget)),
    items.some(isWriting)?ib('type','Turn into text',()=>{const i=sel.items;clearSel();turnIntoText(pg,i);}):null,
    items.length===1&&items[0].text?ib('text','Edit text',()=>{const t=items[0];clearSel();editText(pg,t.pts[0],t.pts[1],t);}):null,ib('trash','Delete',()=>{const i=sel.items;clearSel();eraseItems(i);}));
  const grip=h('div.grip',{role:'button','aria-label':'Resize'}),el=h('div.sel',{'data-hit':'1',tabIndex:-1},bar,grip);
  sel={pg,items,b,el,m:{dx:0,dy:0,k:1}};placeSel();host.append(el);
  const drag=(e,k)=>{
    e.stopPropagation();e.preventDefault();const x=e.clientX,y=e.clientY,t=e.currentTarget;t.setPointerCapture(e.pointerId);
    if(!sel.hidden){sel.hidden=true;S.hidden=new Set(items.map(s=>s.id));redraw(pg);}ghost();
    const mv=v=>{const dx=(v.clientX-x)/V.z,dy=(v.clientY-y)/V.z,w=b[2]-b[0],ht=b[3]-b[1];
      sel.m=k?{dx:0,dy:0,k:Math.max(.15,Math.min(8,1+(dx*w+dy*ht)/(w*w+ht*ht||1)))}:{dx,dy,k:1};placeSel();ghost();};
    const up=()=>{t.removeEventListener('pointermove',mv);t.removeEventListener('pointerup',up);t.removeEventListener('pointercancel',up);if(sel)commit();};
    t.addEventListener('pointermove',mv);t.addEventListener('pointerup',up);t.addEventListener('pointercancel',up);
  };
  el.addEventListener('pointerdown',e=>{if(e.target===el)drag(e,false);});grip.addEventListener('pointerdown',e=>drag(e,true));
}
const mapped=(s,b,m)=>{
  const f=(v,o,d)=>o+(v-o)*m.k+d,pts=new Float32Array(s.pts);for(let i=0;i<pts.length;i+=4){pts[i]=f(pts[i],b[0],m.dx);pts[i+1]=f(pts[i+1],b[1],m.dy);}
  const o={pts,bbox:[f(s.bbox[0],b[0],m.dx),f(s.bbox[1],b[1],m.dy),f(s.bbox[2],b[0],m.dx),f(s.bbox[3],b[1],m.dy)]};
  if(m.k!==1){if(s.size)o.size=s.size*m.k;if(s.w)o.w=s.w*m.k;if(s.h)o.h=s.h*m.k;}
  if(s.markBox)o.markBox=[f(s.markBox[0],b[0],m.dx),f(s.markBox[1],b[1],m.dy),f(s.markBox[2],b[0],m.dx),f(s.markBox[3],b[1],m.dy)];return o;
};
function placeSel(){
  const{b,m,pg,el}=sel,W=pageW(pg),p=8/V.z,x=b[0]+m.dx-p,y=b[1]+m.dy-p,w=(b[2]-b[0])*m.k+2*p,t=(b[3]-b[1])*m.k+2*p;
  el.style.cssText=`left:${x/W*100}%;top:${y/pg.h*100}%;width:${w/W*100}%;height:${t/pg.h*100}%`;
  el.classList.toggle('low',toScreen(pg,0,y).y<V.top+60);
}
function ghost(){clearWet();const x=wetTo(sel.pg);for(const s of sel.items)drawItem(x,{...s,...mapped(s,sel.b,sel.m)},darkPaper(sel.pg));}
function commit(){
  const{pg,items,b,m}=sel;clearSel();if(m.dx||m.dy||m.k!==1)changeItems(items,items.map(s=>mapped(s,b,m)));select(pg,items);
}
function dup(){
  const{pg,items}=sel,n=items.map(s=>({...s,...mapped(s,s.bbox,{dx:14,dy:14,k:1}),id:uid(),createdAt:now(),mark:null,markBox:undefined}));clearSel();addItems(n);select(pg,n);
}
function colours(a){popover(a,h('div.swatches',{},INKS.map(([n,c])=>h('button.sw',{type:'button','aria-label':n,style:`--c:${inkOn(c,darkPaper(sel.pg))}`,onclick:()=>{closePop();const{pg,items}=sel;const l=items.filter(s=>s.tool!=='veil'&&s.tool!=='image');changeItems(l,l.map(()=>({color:c})));select(pg,items);}}))));}
function send(a){
  const items=sel.items;menu(a,orderedSheets().filter(s=>s.id!==items[0].sheetId).map(s=>({icon:'sheets',label:s.name,run(){clearSel();changeItems(items,items.map(()=>({sheetId:s.id})));toast(`Moved to “${s.name}”.`);}})).concat(S.sheets.length<2?[{icon:'plus',label:'Add a sheet first',off:true,run(){}}]:[]));
}
// ---- typed text
let edit=null;
const text={
  start(q){if(edit){commitText();return false;}if(!writable())return false;cur=toPage(q.x,q.y);if(!cur)return false;},move(){},
  end(){const c=cur;cur=null;if(!c)return;const s=hitItem(c.page,c.x,c.y,4,s=>s.text&&s.sheetId===S.doc.activeSheetId);editText(c.page,s?s.pts[0]:c.x,s?s.pts[1]:c.y-10,s);},cancel(){cur=null;}
};
export function editText(pg,x,y,item){
  const st=cfg.pens.text,size=item?.size||st.size,color=item?.color||st.color,w=item?.w||Math.max(90,Math.min(380,pageW(pg)-x-24)),z=pageEl(pg);if(!z)return;
  const t=h('textarea.typed',{'data-hit':'1',value:item?.text||'','aria-label':'Text on the page',placeholder:'Type here',spellcheck:true});
  const k=V.zr;t.style.cssText=`left:${x*k}px;top:${y*k-3}px;width:${w*k+8}px;font:${size*k}px/1.35 ${FONT};color:${inkOn(color,darkPaper(pg))}`;
  const grow=()=>{t.style.height='0';t.style.height=t.scrollHeight+6+'px';};t.addEventListener('input',grow);t.addEventListener('blur',()=>setTimeout(commitText));t.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')commitText();});
  z.append(t);if(item){S.hidden=new Set([item.id]);redraw(pg);}edit={t,pg,x,y,w,size,color,item};grow();t.focus({preventScroll:true});
}
export function commitText(){
  if(!edit)return;const{t,pg,x,y,w,size,color,item}=edit,v=t.value.trimEnd();edit=null;t.remove();S.hidden=new Set;
  const bbox=[x,y,x+w,y+layoutText(v||' ',size,w).length*size*1.35];
  if(item){if(!v)eraseItems([item]);else if(v!==item.text)changeItems([item],[{text:v,bbox}]);else redraw(pg);}
  else if(v)addItems([makeItem(pg,{tool:'text',text:v,color,size,w,pts:new Float32Array([x,y,.5,0]),bbox})]);
}
// ---- laser pointer: never saved
let trail=[],lr;
const laser={start(q){trail.push({...q,s:1});glow();},move(p){trail.push(...p);},end(){},cancel(){}};
function glow(){
  cancelAnimationFrame(lr);const n=performance.now();trail=trail.map(p=>({...p,k:p.k||n})).filter(p=>n-p.k<1200);clearWet();if(!trail.length)return;
  const x=wetScreen();x.lineCap='round';
  for(let i=0;i<trail.length;i++){const a=trail[Math.max(0,i-1)],b=trail[i],l=1-(n-b.k)/1200;if(b.s&&i)continue;
    for(const[w,c]of[[14*l,`rgba(255,60,60,${.18*l})`],[4.5*l+.5,`rgba(255,70,60,${l})`]]){x.lineWidth=w;x.strokeStyle=c;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x+.1,b.y);x.stroke();}}
  lr=requestAnimationFrame(glow);
}
const TOOLS={pen:penTool,marker:penTool,veil:penTool,shape:penTool,eraser,lasso,text,laser};
export const handlers={
  start(q){closePop();if(S.study){const l=toPage(q.x,q.y);if(l)tapVeil(l);return false;}if(S.tool!=='lasso')clearSel();const t=TOOLS[S.tool];const r=t.start(q);if(r!==false)emit('drawing',true);return r;},
  move(p,pr){TOOLS[S.tool].move(p,pr);},end(){try{TOOLS[S.tool].end();}finally{emit('drawing',false);}},cancel(){try{TOOLS[S.tool].cancel();}finally{emit('drawing',false);}},
  tap(q){if(S.study){const l=toPage(q.x,q.y);if(l)tapVeil(l);}else if(S.tool==='text'||S.tool==='lasso'){if(TOOLS[S.tool].start(q)!==false)TOOLS[S.tool].end();}},
};
on('view',()=>{if(sel)placeSel();});on('settle',()=>{if(sel){if(!sel.el.isConnected)clearSel();else placeSel();}if(edit&&edit.t.isConnected){const k=V.zr;Object.assign(edit.t.style,{left:edit.x*k+'px',top:edit.y*k-3+'px',width:edit.w*k+8+'px',font:`${edit.size*k}px/1.35 ${FONT}`});}else if(edit)commitText();});
