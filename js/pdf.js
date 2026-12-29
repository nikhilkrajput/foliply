// pdf.js wrapper. The library is loaded only when a PDF is opened.
const root=new URL('../vendor/pdfjs/',import.meta.url).href;let lib;
const load=()=>lib??=import(root+'pdf.min.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc=root+'pdf.worker.min.mjs';return m;});
export async function openPdf(data){
  const m=await load();
  try{return await m.getDocument({data,cMapUrl:root+'cmaps/',cMapPacked:true,standardFontDataUrl:root+'standard_fonts/',isEvalSupported:false}).promise;}
  catch(e){throw new Error(e?.name==='PasswordException'?'This PDF is locked with a password. Remove the password and import it again.':'This file could not be read as a PDF.');}
}
export async function pageSizes(pdf){
  const o=[];for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),v=p.getViewport({scale:1});o.push([v.width,v.height]);p.cleanup();}return o;
}
/** Render region [x,y,w,h] (page units) at scale s into a new canvas. Returns {canvas,promise,cancel}. */
export function renderPdf(pdf,n,s,[x,y,w,h]){
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*s));canvas.height=Math.max(1,Math.round(h*s));
  let task,stop=false;
  const promise=pdf.getPage(n).then(p=>{
    if(stop)return;
    const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    task=p.render({canvasContext:ctx,viewport:p.getViewport({scale:s,offsetX:-x*s,offsetY:-y*s})});return task.promise;
  });
  return{canvas,promise,cancel(){stop=true;task?.cancel();}};
}
export async function pageText(pdf,n){
  const p=await pdf.getPage(n),v=p.getViewport({scale:1}),t=await p.getTextContent();
  return t.items.filter(i=>i.str).map(i=>{
    const[a,b,,,e,f]=i.transform,h=i.height||Math.hypot(a,b),[x,y]=v.convertToViewportPoint(e,f);
    return{str:i.str,x,y:y-h,w:i.width,h:h*1.2};
  });
}
