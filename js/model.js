// Create, load, duplicate and delete documents.
import*as db from'./store.js';
import{S,uid,now,touchSession,emit}from'./state.js';
import{openPdf,pageSizes}from'./pdf.js';
export const A4=[595,842];
export const TEMPLATES=[['plain','Plain'],['ruled','Ruled'],['grid','Grid'],['dot','Dots'],['cornell','Cornell'],['english4','English 4-line'],['hindi','हिन्दी'],['music','Music staves'],['slate','Slate']];
const SHEET_TINTS=['#1F3FBF','#C2272D','#1E7A4C','#7A2E7A','#0E7C86','#C77F00'];
const mkSheet=(docId,name,i)=>({id:uid(),docId,name,tint:SHEET_TINTS[i%6],visible:true,locked:false,createdAt:now()});
const mkPage=(docId,index,o={})=>({id:uid(),docId,index,w:A4[0],h:A4[1],source:'blank',pdfPage:null,template:'plain',...o});
export const newSession=docId=>({id:uid(),docId,startedAt:Date.now(),endedAt:Date.now(),strokeCount:0});
function mkDoc(o,sheets){
  const t=now();return{id:o.id,title:'Untitled',kind:'notebook',blobId:null,pageCount:1,template:'plain',createdAt:t,updatedAt:t,lastPage:0,margin:0,activeSheetId:sheets[0].id,sheetOrder:sheets.map(s=>s.id),...o};
}
export async function createNotebook(title,template='ruled',n=1,names=['My notes'],cover=0){
  const id=uid(),sheets=names.map((x,i)=>mkSheet(id,x,i)),pages=Array.from({length:n},(_,i)=>mkPage(id,i,{template}));
  const doc=mkDoc({id,title,template,pageCount:n,cover},sheets);
  await db.tx({docs:{put:[doc]},sheets:{put:sheets},pages:{put:pages}});return{doc,sheets,pages};
}
export async function importPdf(file){
  const bytes=await file.arrayBuffer(),blobId=uid(),id=uid();
  const pdf=await openPdf(bytes.slice(0)),sz=await pageSizes(pdf);
  const sheets=[mkSheet(id,'First read',0)];
  const doc=mkDoc({id,title:file.name.replace(/\.pdf$/i,''),kind:'pdf',blobId,pageCount:sz.length},sheets);
  const pages=sz.map(([w,h],i)=>mkPage(id,i,{w,h,source:'pdf',pdfPage:i+1}));
  await db.tx({docs:{put:[doc]},sheets:{put:sheets},pages:{put:pages},blobs:{put:[{id:blobId,bytes,mime:'application/pdf',size:bytes.byteLength}]}});
  pdf.loadingTask.destroy();return doc;
}
export async function loadDoc(id){
  const doc=await db.get('docs',id);if(!doc)throw new Error('This notebook is no longer on this device.');
  const[pages,sheets,strokes,sessions]=await Promise.all(['pages','sheets','strokes','sessions'].map(s=>db.byDoc(s,id)));
  const old=Date.now()-30*864e5,dead=strokes.filter(s=>s.deletedAt&&s.deletedAt<old);
  if(dead.length)db.del('strokes',...dead.map(s=>s.id));
  const map=new Map();
  for(const s of strokes)if(!dead.includes(s))(map.get(s.pageId)||map.set(s.pageId,[]).get(s.pageId)).push(s);
  for(const l of map.values())l.sort((a,b)=>a.createdAt-b.createdAt);
  Object.assign(S,{doc,pages:pages.sort((a,b)=>a.index-b.index),sheets,strokes:map,sessions,session:null,T:null,partial:null,study:null,hidden:new Set()});
  return doc;
}
export const saveDoc=()=>{if(S.doc){S.doc.updatedAt=Date.now();return db.put('docs',{...S.doc,sheetOrder:[...S.doc.sheetOrder]});}};
export async function addPage(after){
  const ref=S.pages[after],pg=mkPage(S.doc.id,after+1,{template:ref?.source==='blank'?ref.template:'ruled',w:ref?.w||A4[0],h:ref?.h||A4[1]});
  S.pages.splice(after+1,0,pg);S.pages.forEach((p,i)=>p.index=i);S.doc.pageCount=S.pages.length;
  await db.put('pages',...S.pages);await saveDoc();emit('layout');return pg;
}
export async function deletePage(i){
  if(S.pages.length<2)return;
  const[pg]=S.pages.splice(i,1);S.pages.forEach((p,k)=>p.index=k);S.doc.pageCount=S.pages.length;
  const ids=(S.strokes.get(pg.id)||[]).map(s=>s.id);S.strokes.delete(pg.id);
  await db.tx({pages:{put:S.pages,del:[pg.id]},strokes:{del:ids}});await saveDoc();emit('layout');
}
export async function setTemplate(pg,t){pg.template=t;await db.put('pages',pg);emit('base',pg);}
export async function addSheet(name){
  const s=mkSheet(S.doc.id,name||`Sheet ${S.sheets.length+1}`,S.sheets.length);
  S.sheets.push(s);S.doc.sheetOrder.push(s.id);S.doc.activeSheetId=s.id;
  await db.put('sheets',s);await saveDoc();emit('sheets');return s;
}
export async function saveSheet(s){await db.put('sheets',s);await saveDoc();emit('sheets');}
export async function deleteSheet(s){
  if(S.sheets.length<2)return;
  const ids=[];for(const[k,l]of S.strokes){ids.push(...l.filter(x=>x.sheetId===s.id).map(x=>x.id));S.strokes.set(k,l.filter(x=>x.sheetId!==s.id));}
  S.sheets=S.sheets.filter(x=>x!==s);S.doc.sheetOrder=S.doc.sheetOrder.filter(x=>x!==s.id);
  if(S.doc.activeSheetId===s.id)S.doc.activeSheetId=S.doc.sheetOrder.at(-1);
  await db.tx({sheets:{del:[s.id]},strokes:{del:ids}});await saveDoc();emit('sheets');
}
export async function deleteDoc(d){
  const ids=async s=>(await db.byDoc(s,d.id)).map(x=>x.id),st=await db.byDoc('strokes',d.id);
  const others=(await db.all('docs')).filter(x=>x.id!==d.id),blobs=st.filter(s=>s.blobId).map(s=>s.blobId);
  if(d.blobId&&!others.some(o=>o.blobId===d.blobId))blobs.push(d.blobId);
  const ops={docs:{del:[d.id]},thumbs:{del:[d.id]},strokes:{del:st.map(s=>s.id)}};
  for(const s of['pages','sheets','sessions'])ops[s]={del:await ids(s)};
  // pictures can be shared by duplicated notebooks: keep any that another document still uses
  const used=new Set((await db.all('strokes')).filter(s=>s.docId!==d.id&&s.blobId).map(s=>s.blobId));
  ops.blobs={del:blobs.filter(b=>!used.has(b))};await db.tx(ops);
}
export async function duplicateDoc(d){
  const id=uid(),m=new Map(),re=x=>m.get(x)||(m.set(x,uid()),m.get(x));
  const[pages,sheets,strokes,sessions,thumb]=await Promise.all([...['pages','sheets','strokes','sessions'].map(s=>db.byDoc(s,d.id)),db.get('thumbs',d.id)]);
  const c=(l,f=()=>({}))=>({put:l.map(x=>({...x,id:re(x.id),docId:id,...f(x)}))});
  await db.tx({docs:{put:[{...d,id,title:d.title+' (copy)',createdAt:now(),updatedAt:now(),activeSheetId:re(d.activeSheetId),sheetOrder:d.sheetOrder.map(re)}]},
    pages:c(pages),sheets:c(sheets),sessions:c(sessions),strokes:c(strokes,s=>({pageId:re(s.pageId),sheetId:re(s.sheetId),sessionId:re(s.sessionId)})),thumbs:{put:thumb?[{...thumb,docId:id}]:[]}});
}
export function makeItem(pg,o){
  const ses=touchSession();ses.strokeCount++;db.put('sessions',ses);
  return{id:uid(),docId:S.doc.id,pageId:pg.id,sheetId:S.doc.activeSheetId,createdAt:now(),deletedAt:null,sessionId:ses.id,shape:null,mark:null,...o};
}
