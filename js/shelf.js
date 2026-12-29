// The shelf: every notebook and PDF on this device.
import*as db from'./store.js';
import{cfg,setCfg,now,fail,isDark}from'./state.js';
import{createNotebook,importPdf,deleteDoc,duplicateDoc,TEMPLATES}from'./model.js';
import{backupAll,buildBackup,restore,save}from'./backup.js';
import{drawTemplate}from'./render.js';
import{settings}from'./settings.js';
import{h,ib,btn,menu,ask,toast,ago,icon}from'./ui.js';
const COVERS=[['#1F3FBF','#5C78E0','#fff'],['#1E5A4E','#4C8A7C','#fff'],['#EDB01F','#B97F00','#14213D'],['#A63A2B','#D0705F','#fff'],['#C9DCEB','#8BAEC9','#14213D'],['#5B2A5E','#92609A','#fff']];
/** Birch-bark cover: rows of short dashes, different for every notebook. */
export function bark(id,k){
  const[bg,ink]=COVERS[k%6];let r=[...id].reduce((a,c)=>(a*31+c.charCodeAt(0))%2147483647,7)||1;const R=()=>(r=(r*16807)%2147483647)/2147483647;let d='',f='';
  for(let y=8;y<400;y+=7+R()*13)for(let x=-20+R()*90;x<300;x+=40+R()*130){const l=8+R()*R()*88,w=1+R()*2.6;
    if(R()<.12){const m=5+R()*7;f+=`<path d="M${x.toFixed(0)} ${y.toFixed(0)}q${(l/2).toFixed(0)}-${m.toFixed(0)} ${l.toFixed(0)} 0q-${(l/2).toFixed(0)} ${m.toFixed(0)}-${l.toFixed(0)} 0"/>`;}else d+=`<path stroke-width="${w.toFixed(1)}" d="M${x.toFixed(0)} ${y.toFixed(0)}h${l.toFixed(0)}"/>`;}
  return`<svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="300" height="400" fill="${bg}"/><g stroke="${ink}" stroke-linecap="round" opacity=".62">${d}</g><g fill="${ink}" opacity=".8">${f}</g><rect x="24" y="36" width="276" height="150" fill="${bg}"/><rect width="13" height="400" fill="#000" opacity=".16"/></svg>`;
}
let root,q='';
export async function mountShelf(app){
  root=h('main.shelf');app.replaceChildren(root);
  root.addEventListener('dragover',e=>{e.preventDefault();root.classList.add('dropping');});root.addEventListener('dragleave',e=>{if(e.target===root||!root.contains(e.relatedTarget))root.classList.remove('dropping');});
  root.addEventListener('drop',e=>{e.preventDefault();root.classList.remove('dropping');take([...e.dataTransfer.files]);});await fill();
}
async function fill(){
  const[docs,thumbs]=await Promise.all([db.all('docs'),db.all('thumbs')]);if(!root.isConnected)return;const th=new Map(thumbs.map(t=>[t.docId,t.url]));
  const grid=h('div.grid'),paint=()=>{
    const l=docs.filter(d=>d.title.toLowerCase().includes(q.toLowerCase())).sort(cfg.sort==='name'?(a,b)=>a.title.localeCompare(b.title,undefined,{numeric:true}):(a,b)=>b.updatedAt-a.updatedAt);
    grid.replaceChildren(...l.map((d,i)=>card(d,th.get(d.id),i)));
    if(!l.length)grid.replaceChildren(h('p.none',{style:'grid-column:1/-1'},docs.length?`Nothing on the shelf is called “${q}”.`:'The shelf is empty. Start a notebook, or add a PDF to write over.'));};
  const due=docs.length>1&&(Date.now()-(cfg.lastBackup||cfg.firstRun)>6048e5||cfg.strokesSince>500);
  root.replaceChildren(h('header.mast',{},h('h1',{},'Bhurja'),h('span.dev',{lang:'hi'},'भूर्ज'),h('div.tools',{},h('label.find',{html:icon('search',22)},h('input',{type:'search',placeholder:'Find on the shelf','aria-label':'Find on the shelf',value:q,oninput:e=>{q=e.target.value;paint();}})),ib('settings','Settings',settings),
      ib('more','More',e=>menu(e.currentTarget,[{icon:cfg.sort==='name'?'rewind':'text',label:cfg.sort==='name'?'Sort by last used':'Sort by name',run(){setCfg('sort',cfg.sort==='name'?'recent':'name');paint();}},'-',{icon:'download',label:'Back up everything',run:()=>backupAll().catch(fail)},{icon:'upload',label:'Restore a backup',run:()=>pick('.bhurja,application/zip,application/octet-stream')}])))),
    due?h('div.note',{},h('span',{},'Your notes live only on this device. Keep a backup file somewhere safe.'),btn('Back up now',()=>backupAll().then(fill).catch(fail),'main')):'',grid,
    h('div.add',{},btn('Add PDF',()=>pick('application/pdf,.pdf'),'','page'),btn('New notebook',newBook,'main','plus')));paint();
}
const open=d=>location.hash='#/doc/'+d.id;
function card(d,url,i){
  const k=d.cover??0,c=d.kind==='pdf'?h('button.cover.pdf',{type:'button','aria-label':'Open '+d.title,onclick:()=>open(d)},url?h('img',{src:url,alt:''}):''):h('button.cover',{type:'button','aria-label':'Open '+d.title,onclick:()=>open(d),html:bark(d.id,k)},h('strong',{style:`color:${COVERS[k%6][2]}`},d.title));
  return h('article.card',{style:`--i:${Math.min(i,14)}`},c,h('div.meta',{},h('div',{},h('b',{},d.title),h('small',{},`${d.pageCount} ${d.pageCount===1?'page':'pages'}, ${ago(d.updatedAt)}`)),ib('more','Options for '+d.title,e=>menu(e.currentTarget,[
    {icon:'edit',label:'Rename',async run(){const t=await ask('Rename',{value:d.title,ok:'Save'});if(t){d.title=t;await db.put('docs',d);fill();}}},
    d.kind!=='pdf'&&{icon:'marker',label:'Change cover colour',async run(){d.cover=(k+1)%6;await db.put('docs',d);fill();}},
    {icon:'copy',label:'Duplicate',async run(){await duplicateDoc(d).catch(fail);fill();}},{icon:'download',label:'Back up this one',async run(){save(await buildBackup([d.id]),d.title.replace(/[\\/:*?"<>|]/g,' ')+'.bhurja').catch(fail);}},'-',
    {icon:'trash',label:'Delete',danger:true,async run(){if(await ask(`Delete “${d.title}”?`,{text:'The pages and all ink on them will be removed from this device. This cannot be undone.',ok:'Delete',danger:true})){await deleteDoc(d).catch(fail);fill();}}}]))));
}
async function newBook(){
  let t=cfg.lastTemplate||'ruled';const n=(await db.all('docs')).length,box=h('div.papers',{role:'group','aria-label':'Paper'});
  const paint=()=>box.replaceChildren(...TEMPLATES.map(([id,l])=>{const c=h('canvas',{width:210,height:280,'aria-hidden':'true'}),x=c.getContext('2d');x.scale(.62,.62);drawTemplate(x,{template:id,h:452},339,isDark());return h('button'+(t===id?'.on':''),{type:'button','aria-pressed':t===id,onclick:()=>{t=id;paint();}},c,h('span',{},l));}));paint();
  const title=await ask('New notebook',{value:'Untitled notebook',ok:'Create',extra:box});if(!title)return;setCfg('lastTemplate',t);
  const{doc}=await createNotebook(title,t,1,['My notes'],n%6);open(doc);
}
function pick(accept){const i=h('input',{type:'file',accept,multiple:true,onchange:()=>take([...i.files])});i.click();}
async function take(files){
  let last;
  for(const f of files){
    try{
      if(/\.pdf$/i.test(f.name)||f.type==='application/pdf'){toast(`Adding ${f.name}…`);last=await importPdf(f);}
      else if(/\.(bhurja|zip)$/i.test(f.name)){const n=await restore(await f.arrayBuffer());toast(`Restored ${n} ${n===1?'document':'documents'}.`);}
      else toast(`${f.name} is not a PDF or a Bhurja backup.`);
    }catch(e){console.error(e);toast(e.message||'That file could not be added.');}
  }
  if(files.length===1&&last)open(last);else fill();
}
