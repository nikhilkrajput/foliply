// Handwriting to text: read on the device, checked by the person, then placed as type.
import{S,cfg,setCfg,fail,sheet,activeSheet,now,inkOn}from'./state.js';
import{addSheet,makeItem,saveSheet}from'./model.js';
import{addItems,replaceItems}from'./history.js';
import{layoutText,FONT}from'./render.js';
import{pageW}from'./view.js';
import{READERS,hasReader,loadReader,linesOf,readLine,isWriting}from'./reader.js';
import{save,safe}from'./backup.js';
import{h,btn,ask,toast,panel,closePanel}from'./ui.js';
const DOUBT=.88,med=a=>[...a].sort((x,y)=>x-y)[a.length>>1]||0;
let busy=false;
const langs=(on)=>h('div.seg',{role:'group','aria-label':'Language'},Object.entries(READERS).map(([k,r])=>h('button'+(cfg.readLang===k?'.on':''),{type:'button','aria-pressed':cfg.readLang===k,onclick:()=>{if(cfg.readLang!==k){setCfg('readLang',k);on();}}},r.short)));
export async function turnIntoText(pg,items){
  if(busy)return;const ink=items.filter(isWriting);if(!ink.length)return toast('No writing found here. Try a tighter lasso.');
  busy=true;try{await run(pg,ink);}catch(e){if(e.name!=='AbortError'){console.error(e);toast(e.message||'The writing could not be read.');}}finally{busy=false;document.querySelector('.strip')?.remove();}
}
/** Ask before the first download, and show how far it is. */
async function ready(){
  if(!await hasReader(cfg.readLang)){
    const box=h('div'),fill=()=>box.replaceChildren(langs(fill),h('p',{style:'margin-top:16px'},`Reading handwriting needs a one-time download of about ${READERS[cfg.readLang].mb} MB. It stays on this device. Your pages are never sent anywhere.`),READERS[cfg.readLang].note?h('p.hint',{style:'margin-top:8px'},READERS[cfg.readLang].note):'');fill();
    if(!await ask('Turn handwriting into text',{extra:box,ok:'Download'}))return false;
  }
  const stop=new AbortController,bar=h('progress',{max:1,value:0}),lab=h('p.hint',{role:'status'},'Starting the reader…'),mb=READERS[cfg.readLang].mb;
  const d=h('dialog',{oncancel:()=>stop.abort()},h('div',{style:'display:grid;gap:16px'},h('h2',{},'Getting the reader ready'),bar,lab,h('div.row.end',{},btn('Cancel',()=>stop.abort()))));
  document.body.append(d);const slow=setTimeout(()=>d.isConnected&&d.showModal(),250);
  try{await Promise.race([loadReader(cfg.readLang,k=>{bar.value=k;lab.textContent=`${(k*mb).toFixed(0)} of ${mb} MB`;},stop.signal),new Promise((_,no)=>stop.signal.addEventListener('abort',()=>no(new DOMException('','AbortError'))))]);}finally{clearTimeout(slow);d.remove();}
  return true;
}
async function run(pg,ink){
  if(!await ready())return;
  const lines=linesOf(ink),out=[];let off=false;const lab=h('span',{role:'status'}),st=h('div.strip',{},lab,h('button',{type:'button',onclick:()=>off=true},'Cancel'));document.body.append(st);
  for(const[i,l]of lines.entries()){lab.textContent=`Reading line ${i+1} of ${lines.length}`;const r=await readLine(l);if(off||!S.pages.includes(pg))return;if(r.text)out.push(r);}
  st.remove();if(!out.length)return toast('No writing found here. Try a tighter lasso.');review(pg,ink,blocks(out));
}
/** Lines that follow one another at the same left edge become one paragraph box. Pure. */
export function blocks(lines){
  const B=[];for(const l of lines){const b=B.findLast(b=>{const q=b.at(-1);return Math.abs(b[0].bbox[0]-l.bbox[0])<l.H*2.5&&l.bbox[1]>q.bbox[1]&&(l.bbox[1]+l.bbox[3]-q.bbox[1]-q.bbox[3])/2<Math.max(l.H*5,(q.bbox[3]-q.bbox[1])*2);});b?b.push(l):B.push([l]);}return B;
}
function review(pg,ink,B){
  const all=B.flat().flatMap(l=>l.words),bad=new Set(all.filter(w=>w.p<DOUBT).map(w=>w.t)),many=all.filter(w=>w.p<DOUBT).length>all.length*.4;
  const ta=h('textarea',{value:B.map(b=>b.map(l=>l.text).join('\n')).join('\n\n'),'aria-label':'Recognised text',spellcheck:true}),under=h('pre',{'aria-hidden':'true'}),count=h('p.hint',{role:'status'});
  const paint=()=>{let n=0;under.replaceChildren(...ta.value.split(/(\s+)/).map(w=>bad.has(w)?(n++,h('mark',{},w)):w),'\n');count.textContent=n?`${n} ${n===1?'word':'words'} to check, dotted below. Correct them here.`:'Check the text, then place it.';ta.style.height='0';ta.style.height=ta.scrollHeight+'px';};ta.oninput=paint;
  const free=ink.every(s=>!sheet(s.sheetId)?.locked);
  const put=async keep=>{
    const text=ta.value.trim();if(!text)return toast('There is no text to place.');closePanel();
    if(!S.pages.includes(pg))return;
    let id=ink[0].sheetId;if(keep){let t=S.sheets.find(s=>s.name==='Typed'&&!s.locked);if(!t){const a=S.doc.activeSheetId;t=await addSheet('Typed');S.doc.activeSheetId=a;}if(!t.visible)t.visible=true;await saveSheet(t);id=t.id;}
    const items=fit(pg,text,B,ink).map(o=>({...makeItem(pg,o),sheetId:id,createdAt:now()}));
    if(keep){addItems(items);const src=[...new Set(ink.map(s=>sheet(s.sheetId)))].filter(s=>s&&s.id!==id);toast('Placed on the “Typed” sheet, over your ink.',src.length?'Hide ink':null,()=>{src.forEach(s=>{s.visible=false;saveSheet(s);});});}
    else{replaceItems(ink,items);toast('Your writing is now text. Undo brings the ink back.');}
  };
  const p=panel('typed','Check the text',h('div.twin',{},langs(()=>{closePanel();turnIntoText(pg,ink);}),many?h('p.warn',{},'Much of this is uncertain. Check it before placing.'):null,count,h('div.twbox',{},under,ta),
    h('div.two',{},btn('Keep both',()=>put(true).catch(fail)),free?btn('Replace ink',()=>put(false).catch(fail),'main'):null),
    h('div.two',{},btn('Copy',()=>navigator.clipboard.writeText(ta.value).then(()=>toast('Copied.')).catch(()=>{ta.select();toast('Press copy on your keyboard.');}),'','copy'),btn('Save .txt',()=>save(new Blob([ta.value],{type:'text/plain'}),safe(S.doc.title)+'.txt').catch(fail),'','download')),
    h('p.hint',{},'Keep both puts the text on its own sheet, so you can show either one.')));
  p?.el.classList.add('typedp');paint();document.fonts?.ready.then(paint);
}
/** Text boxes where the writing was. If the person changed the number of paragraphs, one box holds everything. */
export function fit(pg,text,B,ink){
  const m=document.createElement('canvas').getContext('2d');m.font=`100px ${FONT}`;const wide=t=>Math.max(1,...t.split('\n').map(l=>m.measureText(l).width/100)),parts=text.split(/\n\s*\n/),same=parts.length===B.length;
  const box=b=>[Math.min(...b.map(l=>l.bbox[0])),Math.min(...b.map(l=>l.bbox[1])),Math.max(...b.map(l=>l.bbox[2])),Math.max(...b.map(l=>l.bbox[3]))],color=(k=>[...k].sort((a,b)=>b[1]-a[1])[0][0])(ink.reduce((k,s)=>k.set(s.color,(k.get(s.color)||0)+1),new Map));
  return(same?B.map((b,i)=>[b,parts[i]]):[[B.flat(),text]]).map(([b,t])=>{
    const[x,y,r]=box(b),gaps=b.slice(1).map((l,i)=>(l.bbox[1]+l.bbox[3]-b[i].bbox[1]-b[i].bbox[3])/2).filter(g=>g>4),natural=med(b.map(l=>(l.bbox[2]-l.bbox[0])/wide(l.text)));
    const size=Math.round(Math.max(8,Math.min(72,natural*1.05,gaps.length?med(gaps)/1.35:99))*2)/2,w=Math.min(pageW(pg)-x-6,Math.max(r-x,wide(t)*size)+6);
    return{tool:'text',text:t,color,size,w,pts:new Float32Array([x,y,.5,0]),bbox:[x,y,x+w,y+layoutText(t,size,w).length*size*1.35]};
  });
}
