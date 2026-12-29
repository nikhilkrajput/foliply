// The desk: one open document with everything around it.
import*as db from'./store.js';
import{S,on,emit,fail,uid,itemsAt}from'./state.js';
import{loadDoc,addPage,deletePage,saveDoc,setTemplate,makeItem,TEMPLATES}from'./model.js';
import{openPdf,pageText}from'./pdf.js';
import*as view from'./view.js';
import{attachInput}from'./input.js';
import{handlers,setTool,clearSel,commitText,select}from'./tools.js';
import{undo,redo,flush,resetHistory,addItems}from'./history.js';
import{mountDock}from'./dock.js';
import{mountSheets,draw as drawTabs,fan,closeFan}from'./sheets.js';
import{toggleRewind,closeRewind,rewindOpen}from'./rewind.js';
import{toggleStudy,endStudy}from'./study.js';
import{mountTrail,toggleTrail}from'./trail.js';
import{savePdf}from'./pdfdialog.js';
import{turnIntoText}from'./typed.js';
import{exportPng,exportSvg,thumbnail}from'./backup.js';
import{imageReady}from'./render.js';
import{settings}from'./settings.js';
import{h,ib,icon,menu,popover,closePop,closePanel,ask,toast}from'./ui.js';
let root,stage,title,pno,bRew,bStudy,texts=null,find=null,applyTheme,lock;
export function buildDesk(theme){
  applyTheme=theme;const tb=(ic,l,f)=>h('button.tb.wide',{type:'button','aria-label':l,title:l,onclick:f,html:icon(ic,22)},h('span',{},l));
  stage=h('div.stage',{},h('div.world'),h('canvas.wet'));title=h('button.title',{type:'button',title:'Rename',onclick:rename});pno=h('button.pno',{type:'button','aria-label':'Pages',onclick:pages});
  bRew=tb('rewind','Rewind',rewind);bStudy=tb('study','Study',study);const bs=tb('sheets','Sheets',fan);bs.classList.remove('wide');
  root=h('div.desk',{},stage,h('header.top',{},ib('back','Back to the shelf',()=>location.hash='#/shelf'),title,tb('search','Find',search),h('i.cut.wide'),bs,bRew,bStudy,h('i.cut.wide'),tb('trail','Trail',trail),tb('board','Board',board),ib('more','More',more)),
    h('button.edge.p',{type:'button','data-hit':'1','aria-label':'Previous page',html:icon('back',30),onclick:()=>view.goPage(view.currentPage()-1)}),h('button.edge.n',{type:'button','data-hit':'1','aria-label':'Next page',html:icon('back',30),onclick:nextBoard}),
    h('button.btn.leave',{type:'button',onclick:board},'Leave board'),pno);
  const addb=h('button.btn.addp',{type:'button','data-hit':'1',html:icon('plus',20),onclick:async()=>{addb.disabled=true;try{clearSel();commitText();const n=S.pages.length;await addPage(n-1);view.goPage(n);}catch(e){fail(e);}finally{addb.disabled=false;}}},h('span',{},'Add page'));stage.append(addb);
  on('view',()=>{const p=S.pages.at(-1);if(!p)return;const q=view.toScreen(p,view.pageW(p)/2,p.h),off=q.y>view.V.h||q.y<-80;addb.style.display=off?'none':'';if(!off)addb.style.transform=`translate(${view.pageW(p)*view.V.z>view.V.w?view.V.w/2:q.x}px,${q.y+16}px) translateX(-50%)`;});
  view.initView(stage);mountSheets(root);mountDock(root);mountTrail();
  attachInput(stage,{...handlers,pan:view.pan,zoom:view.zoomAt,fling:view.flingBy,touch:view.stopFling,panOnly:()=>!!S.study,undo:()=>{if(!S.study){clearSel();undo()&&toast('Undone.');}},redo:()=>{if(!S.study){clearSel();redo()&&toast('Redone.');}}});
  on('view',()=>{const n=`${view.currentPage()+1} / ${S.pages.length}`;if(pno.textContent!==n)pno.textContent=n;});
  on('thumb',()=>thumbnail().catch(console.warn));on('tool',marks);document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&S.board&&board._fs)board();});
  let ink;on('drawing',v=>{clearTimeout(ink);const c=document.documentElement.classList;if(v)c.add('inking');else ink=setTimeout(()=>c.remove('inking'),300);});
  addEventListener('keydown',keys);return root;
}
const marks=()=>{bRew.classList.toggle('on',rewindOpen());bStudy.classList.toggle('on',!!S.study);};
export async function openDesk(app,id){
  const doc=await loadDoc(id);let pdf=null;
  if(doc.blobId){const b=await db.get('blobs',doc.blobId);if(!b)throw new Error('The PDF for this document is missing. Restore it from a backup.');pdf=await openPdf(b.bytes.slice(0));}
  app.replaceChildren(root);title.textContent=doc.title;texts=null;resetHistory();view.show(pdf,doc.lastPage||0);drawTabs();emit('tool');document.title=doc.title+' · Foliply';
}
export function leaveDesk(){
  if(!S.doc)return;commitText();clearSel();closeRewind();endStudy();closeFan();closePanel();closePop();endFind();if(S.board)board();
  S.doc.lastPage=view.currentPage();const u=S.doc.updatedAt;flush();if(S.doc.updatedAt===u)db.put('docs',S.doc);const last=thumbnail().catch(()=>{});view.close();document.title='Foliply';return last.finally(()=>{});
}
async function rename(){const t=await ask('Rename',{value:S.doc.title,ok:'Save'});if(t){S.doc.title=t;title.textContent=t;saveDoc();}}
const rewind=()=>{endStudy();toggleRewind(root);marks();};
const study=()=>{closeRewind();commitText();toggleStudy(root,{setTool,clearSel});marks();};
const trail=()=>{clearSel();toggleTrail();};
async function board(){
  S.board=!S.board;document.body.classList.toggle('boarding',S.board);applyTheme();closePanel();view.V.top=S.board?16:60;emit('layout');
  if(S.board){endStudy();closeRewind();toast('Teaching board. The laser pointer is under the shapes button.');try{await root.requestFullscreen?.();board._fs=!!document.fullscreenElement;}catch{board._fs=false;}lock=await navigator.wakeLock?.request('screen').catch(()=>null);}
  else{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});lock?.release();lock=null;if(S.tool==='laser')setTool('pen');}
}
async function nextBoard(){const i=view.currentPage();if(i===S.pages.length-1&&S.doc.kind==='notebook')await addPage(i);view.goPage(i+1);}
function pages(e){
  const i=view.currentPage(),n=S.pages.length,p=S.pages[i],out=h('output',{},String(i+1));
  popover(e.currentTarget,h('div.case',{},h('label.slide',{},h('span',{},'Page'),h('input',{type:'range',min:1,max:n,value:i+1,oninput:e=>{out.value=e.target.value;view.goPage(e.target.value-1,false);}}),out),
    h('div.menu',{},[['plus','Add a page after this one',async()=>{await addPage(i);view.goPage(i+1);}],p.source==='blank'&&['page','Change the paper',()=>paper(p)],p.source==='blank'&&n>1&&['trash','Delete this page',async()=>{if(await ask(`Delete page ${i+1}?`,{text:'All ink on this page goes with it. This cannot be undone.',ok:'Delete page',danger:true})){clearSel();resetHistory();await deletePage(i);}}]].filter(Boolean).map(([ic,l,f])=>h('button'+(ic==='trash'?'.danger':''),{type:'button',onclick:()=>{closePop();f();},html:icon(ic,22)},h('span',{},l))))));
}
const paper=p=>menu(pno,TEMPLATES.map(([id,l])=>({icon:p.template===id?'check':'page',label:l,run:()=>setTemplate(p,id)})));
function more(e){
  const small=innerWidth<700,p=S.pages[view.currentPage()],go=f=>()=>Promise.resolve(f()).catch(fail);
  menu(e.currentTarget,[...(small?[{icon:'rewind',label:'Rewind',run:rewind},{icon:'study',label:'Study',run:study},{icon:'trail',label:'Trail of marks',run:trail},{icon:'board',label:'Teaching board',run:board},{icon:'search',label:'Find text',run:search},'-']:[]),
    {icon:'type',label:'Turn page into text',run:()=>{clearSel();turnIntoText(p,itemsAt(p));}},{icon:'image',label:'Insert a picture',run:picture},{icon:'margin',label:S.doc.margin?'Remove the wide margin':'Add a wide margin',run(){clearSel();S.doc.margin=S.doc.margin?0:.42;saveDoc();emit('layout');}},'-',
    {icon:'download',label:'Save as PDF',run:savePdf},{icon:'image',label:'Save page as picture',run:go(()=>exportPng(p))},{icon:'pen',label:'Save ink as SVG',run:go(()=>exportSvg(p))},'-',{icon:'settings',label:'Settings',run:settings}]);
}
function picture(){const i=h('input',{type:'file',accept:'image/*',onchange:()=>i.files[0]&&insertImage(i.files[0]).catch(()=>toast('That picture could not be read.'))});i.click();}
export async function insertImage(file){
  const bm=await createImageBitmap(file),k=Math.min(1,1800/Math.max(bm.width,bm.height)),c=h('canvas',{width:bm.width*k,height:bm.height*k});c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,file.type==='image/png'?'image/png':'image/jpeg',.88)),id=uid(),bytes=await b.arrayBuffer();await db.put('blobs',{id,bytes,mime:b.type,size:b.size});
  const pg=S.pages[view.currentPage()],W=Math.min(300,pg.w*.55),H=W*c.height/c.width,o=view.toPage(view.V.w/2,view.V.h*.42,pg),x=Math.max(10,Math.min(pg.w-W-10,o.x-W/2)),y=Math.max(10,Math.min(pg.h-H-10,o.y-H/2));
  await imageReady(id);const s=makeItem(pg,{tool:'image',blobId:id,w:W,h:H,pts:new Float32Array([x,y,.5,0]),bbox:[x,y,x+W,y+H]});addItems([s]);setTool('lasso');select(pg,[s]);
}
// ---- find text: plain next and previous
async function search(){
  if(find)return endFind();const cnt=h('span',{role:'status'}),inp=h('input',{type:'search',placeholder:'Find in this document','aria-label':'Find in this document',oninput:()=>{clearTimeout(find.t);find.t=setTimeout(run,250);},onkeydown:e=>{e.stopPropagation();if(e.key==='Enter')step(e.shiftKey?-1:1);if(e.key==='Escape')endFind();}});
  const el=h('div.fbar',{'data-hit':'1',role:'search'},inp,cnt,ib('up','Previous',()=>step(-1)),ib('down','Next',()=>step(1)),ib('close','Close',endFind));find={el,hits:[],i:-1};root.append(el);inp.focus();
  async function run(){
    const q=inp.value.trim().toLowerCase(),me=find;if(q.length<2){cnt.textContent='';me.hits=[];mark();return;}cnt.textContent='…';
    if(!texts){texts=new Map;for(const p of S.pages)if(p.source==='pdf'){texts.set(p,await pageText(view.V.pdf,p.pdfPage));if(find!==me)return;}}
    if(inp.value.trim().toLowerCase()!==q)return;
    me.hits=S.pages.flatMap(p=>[...(texts.get(p)||[]).filter(t=>t.str.toLowerCase().includes(q)).map(t=>{const w=t.w/t.str.length,k=t.str.toLowerCase().indexOf(q);return{p,b:[t.x+k*w,t.y,t.x+(k+q.length)*w,t.y+t.h]};}),...itemsAt(p).filter(s=>s.text?.toLowerCase().includes(q)).map(s=>({p,b:s.bbox}))].sort((a,b)=>a.b[1]-b.b[1]));
    me.i=-1;if(me.hits.length)step(1);else{cnt.textContent='None';mark();}
  }
  function step(d){const f=find;if(!f?.hits.length)return;f.i=(f.i+d+f.hits.length)%f.hits.length;cnt.textContent=`${f.i+1} of ${f.hits.length}`;const x=f.hits[f.i];view.reveal(x.p,x.b);mark();}
}
function mark(){
  document.querySelectorAll('.hit').forEach(e=>e.remove());const x=find?.hits[find.i];if(!x)return;const el=view.pageEl(x.p);if(!el)return;const W=view.pageW(x.p),b=x.b;
  el.append(h('div.hit',{style:`left:${b[0]/W*100}%;top:${b[1]/x.p.h*100}%;width:${(b[2]-b[0])/W*100}%;height:${(b[3]-b[1])/x.p.h*100}%`}));
}
on('settle',()=>find&&mark());
function endFind(){if(!find)return;find.el.remove();find=null;mark();}
function keys(e){
  if(!root.isConnected||e.target.closest?.('input,textarea,dialog'))return;const c=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
  if(c&&k==='z'){e.preventDefault();if(!S.study){clearSel();e.shiftKey?redo():undo();}}else if(c&&k==='y'){e.preventDefault();clearSel();redo();}else if(c&&k==='f'){e.preventDefault();search();}
  else if(c&&k==='p'){e.preventDefault();savePdf();}else if(c&&(k==='='||k==='+'))e.preventDefault(),view.zoomAt(view.V.w/2,view.V.h/2,1.25);else if(c&&k==='-')e.preventDefault(),view.zoomAt(view.V.w/2,view.V.h/2,.8);
  else if(c&&k==='0'){e.preventDefault();view.zoomAt(view.V.w/2,view.V.h/2,view.fitZoom()/view.V.z);}
  else if(!c&&!e.altKey&&!S.study){const t={p:'pen',h:'marker',v:'veil',e:'eraser',l:'lasso',s:'shape',t:'text'}[k];if(t){e.preventDefault();setTool(t);}else if(e.key==='PageDown'||e.key==='ArrowRight'&&S.board)S.board?nextBoard():view.goPage(view.currentPage()+1);else if(e.key==='PageUp'||e.key==='ArrowLeft'&&S.board)view.goPage(view.currentPage()-1);else if(e.key==='Escape'){if(S.board)board();else clearSel();}}
}
