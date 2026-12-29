// Backup, restore and export. Files go through the share sheet on phones and tablets, else a download.
import*as db from'./store.js';
import{S,setCfg,itemsAt,inkOn}from'./state.js';
import{zip,unzip}from'./zip.js';
import{SvgPath,tracePath,PENS}from'./stroke.js';
import{composite,pageW}from'./view.js';
import{layoutText,imageReady}from'./render.js';
import{toast,h}from'./ui.js';
const enc=new TextEncoder(),dec=new TextDecoder(),J=o=>enc.encode(JSON.stringify(o));
const b64=f=>{const u=new Uint8Array(f.buffer,f.byteOffset,f.byteLength);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s);};
const un64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new Float32Array(u.buffer);};
export const safe=s=>s.replace(/[\\/:*?"<>|]+/g,' ').trim().slice(0,80)||'Foliply';
export async function save(blob,name){
  const f=new File([blob],name,{type:blob.type});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){
    try{await navigator.share({files:[f],title:name});return true;}catch(e){if(e.name==='AbortError')return false;
      // the share sheet needs a fresh tap when the file took long to prepare
      toast(`${name} is ready.`,'Share',()=>navigator.share({files:[f]}).catch(()=>down(blob,name)));return true;}
  }
  down(blob,name);return true;
}
function down(blob,name){const a=h('a',{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);}
export async function buildBackup(ids){
  const docs=(await db.all('docs')).filter(d=>!ids||ids.includes(d.id)),out=[{name:'manifest.json',data:J({format:1,app:'Foliply',exportedAt:Date.now(),docs:docs.map(d=>d.id)})}],blobs=new Set;
  for(const doc of docs){
    const[pages,sheets,sessions,strokes,thumb]=await Promise.all([...['pages','sheets','sessions','strokes'].map(s=>db.byDoc(s,doc.id)),db.get('thumbs',doc.id)]);
    out.push({name:`docs/${doc.id}.json`,data:J({doc,pages,sheets,sessions,thumb})},{name:`strokes/${doc.id}.ndjson`,data:enc.encode(strokes.map(s=>JSON.stringify({...s,pts:b64(s.pts)})).join('\n'))});
    if(doc.blobId)blobs.add(doc.blobId);strokes.forEach(s=>s.blobId&&blobs.add(s.blobId));
  }
  for(const id of blobs){const b=await db.get('blobs',id);if(b)out.push({name:`blobs/${id}`,data:new Uint8Array(b.bytes)},{name:`blobs/${id}.json`,data:J({id,mime:b.mime,size:b.size})});}
  return zip(out);
}
export async function restore(buf){
  const z=unzip(buf),js=n=>JSON.parse(dec.decode(z.get(n))),m=z.has('manifest.json')?js('manifest.json'):null;
  if(!['Foliply','Bhurja'].includes(m?.app))throw new Error('This is not a Foliply backup file.');
  if(m.format>1)throw new Error('This backup comes from a newer version of Foliply.');
  let n=0;
  for(const k of z.keys())if(/^blobs\/[^.]+$/.test(k)){const i=js(k+'.json');if(!await db.get('blobs',i.id))await db.put('blobs',{...i,bytes:z.get(k).slice().buffer});}
  for(const id of m.docs){
    const d=js(`docs/${id}.json`),have=await db.get('docs',id),newer=!have||d.doc.updatedAt>=have.updatedAt;
    const strokes=dec.decode(z.get(`strokes/${id}.ndjson`)).split('\n').filter(Boolean).map(l=>{const s=JSON.parse(l);s.pts=un64(s.pts);return s;});
    // merge: add what is missing, and let the newer copy win for what exists on both sides
    const pick=async(s,l)=>{if(newer)return l;const h=new Set((await db.byDoc(s,id)).map(x=>x.id));return l.filter(x=>!h.has(x.id));};
    const doc=newer?d.doc:have;for(const s of[...(have?.sheetOrder||[]),...d.doc.sheetOrder])if(!doc.sheetOrder.includes(s))doc.sheetOrder.push(s);
    const pages=await pick('pages',d.pages);await db.tx({docs:{put:[doc]},pages:{put:pages},sheets:{put:await pick('sheets',d.sheets)},sessions:{put:await pick('sessions',d.sessions)},strokes:{put:await pick('strokes',strokes)},thumbs:{put:newer&&d.thumb?[d.thumb]:[]}});
    const all=(await db.byDoc('pages',id)).sort((a,b)=>a.index-b.index);all.forEach((p,i)=>p.index=i);doc.pageCount=all.length;await db.tx({pages:{put:all},docs:{put:[doc]}});n++;
  }
  return n;
}
export async function backupAll(){
  toast('Preparing your backup…');const b=await buildBackup();
  if(await save(b,`Foliply backup ${new Date().toISOString().slice(0,10)}.foliply`)){setCfg('lastBackup',Date.now());setCfg('strokesSince',0);}
}
const ready=p=>Promise.all(itemsAt(p).filter(s=>s.blobId).map(s=>imageReady(s.blobId)));
const jpg=(c,t='image/jpeg',q=.9)=>new Promise(r=>c.toBlob(r,t,q));
export async function exportPng(p){await ready(p);await save(await jpg(await composite(p,4),'image/png'),`${safe(S.doc.title)} p${p.index+1}.png`);}
export function svgOf(p){
  const W=pageW(p),dark=p.template==='slate',esc=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);let o='';
  for(const s of itemsAt(p)){
    const c=inkOn(s.color||'#14213D',dark);
    if(s.text){o+=layoutText(s.text,s.size,s.w).map((l,i)=>`<text x="${s.pts[0]}" y="${s.pts[1]+s.size*(1+i*1.35)}" font-size="${s.size}" font-family="sans-serif" fill="${c}">${esc(l)}</text>`).join('');continue;}
    if(s.blobId)continue;const P=new SvgPath,st=tracePath(P,s),k=PENS[s.tool];
    o+=st?`<path d="${P.d}" fill="none" stroke="${s.tool==='veil'?'#F2A900':s.tool==='marker'?s.color:c}" stroke-width="${k.flat?s.size:s.size*.8}" stroke-linejoin="round" stroke-linecap="${k.flat?'butt':'round'}"${s.tool==='marker'?' opacity=".5"':s.tool==='veil'?' opacity=".4"':''}/>`:`<path d="${P.d}" fill="${c}"${k.alpha?` opacity="${k.alpha}"`:''}/>`;
  }
  return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${p.h}" width="${W}" height="${p.h}">${dark?`<rect width="100%" height="100%" fill="#1F3A34"/>`:''}${o}</svg>`;
}
export const exportSvg=p=>save(new Blob([svgOf(p)],{type:'image/svg+xml'}),`${safe(S.doc.title)} p${p.index+1}.svg`);
/** Minimal PDF writer: one JPEG per page. pages: [{w,h,pw,ph,data}] */
export function makePdf(pages,title=''){
  const parts=[],off=[];let len=0;const add=x=>{const u=typeof x==='string'?enc.encode(x):x;parts.push(u);len+=u.length;},obj=(n,s,data)=>{off[n]=len;add(`${n} 0 obj\n${s}\n`);if(data){add('stream\n');add(data);add('\nendstream\n');}add('endobj\n');};
  add('%PDF-1.4\n');add(new Uint8Array([37,226,227,207,211,10]));const n=pages.length;
  obj(1,'<</Type/Catalog/Pages 2 0 R>>');obj(2,`<</Type/Pages/Count ${n}/Kids[${pages.map((_,i)=>`${4+i*3} 0 R`).join(' ')}]>>`);
  obj(3,`<</Title<FEFF${[...title].flatMap(c=>c.length>1?[c.charCodeAt(0),c.charCodeAt(1)]:[c.charCodeAt(0)]).map(c=>c.toString(16).padStart(4,'0')).join('')}>/Producer(Foliply)>>`);
  pages.forEach((p,i)=>{const k=4+i*3,c=enc.encode(`q ${p.w} 0 0 ${p.h} 0 0 cm /I Do Q`);
    obj(k,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${p.w} ${p.h}]/Contents ${k+1} 0 R/Resources<</XObject<</I ${k+2} 0 R>>>>>>`);obj(k+1,`<</Length ${c.length}>>`,c);
    obj(k+2,`<</Type/XObject/Subtype/Image/Width ${p.pw}/Height ${p.ph}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.data.length}>>`,p.data);});
  const x=len,t=3+n*3;add(`xref\n0 ${t+1}\n0000000000 65535 f \n`+Array.from({length:t},(_,i)=>String(off[i+1]).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size ${t+1}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts,{type:'application/pdf'});
}
/** Pages as sharp pictures: used when the original PDF is protected and cannot be edited. */
export async function pdfOf(progress,{pages=S.pages,sheets,veils}={}){
  const out=[];
  for(const p of pages){await ready(p);const items=itemsAt(p,null,sheets).filter(s=>veils!=='none'||s.tool!=='veil'),c=await composite(p,3,{items}),b=await jpg(c,'image/jpeg',.9);out.push({w:pageW(p),h:p.h,pw:c.width,ph:c.height,data:new Uint8Array(await b.arrayBuffer())});c.width=0;progress?.(out.length);}
  return makePdf(out,S.doc.title);
}
export async function thumbnail(){
  if(!S.doc||S.T!==null)return;const d=S.doc,shot=async p=>{await ready(p);if(S.doc!==d)return;const c=await composite(p,600/pageW(p));return c.toDataURL('image/jpeg',.82);};
  const p=S.pages[0],q=S.pages[Math.min(S.pages.length-1,d.lastPage||0)],url=await shot(p),last=q===p?url:await shot(q);if(url&&last)await db.put('thumbs',{docId:d.id,url,last});
}

