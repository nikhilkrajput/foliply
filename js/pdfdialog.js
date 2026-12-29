// Save as PDF: which pages, which sheets, veils or not.
import{S,orderedSheets,fail}from'./state.js';
import{currentPage}from'./view.js';
import{commitText,clearSel}from'./tools.js';
import{vectorPdf}from'./pdfout.js';
import{pdfOf,save,safe}from'./backup.js';
import{h,btn,toast,closePop,closePanel}from'./ui.js';
export function savePdf(){
  if(!S.doc||document.querySelector('dialog[open]'))return;commitText();clearSel();closePop();closePanel();
  let all=true,solid=false,stop=false,busy=false;const list=orderedSheets().slice().reverse(),on=new Set(list.filter(s=>s.visible).map(s=>s.id)),pg=S.pages[currentPage()],veils=[...S.strokes.values()].flat().some(s=>s.tool==='veil'&&!s.deletedAt);
  const seg=h('div.seg',{role:'group','aria-label':'Pages'}),checks=h('div.checks'),name=h('input',{value:S.doc.title,'aria-label':'File name',maxLength:80}),go=btn('Save PDF',()=>run(),'main','download'),no=btn('Cancel',()=>d.close());
  const paint=()=>{seg.replaceChildren(...[[false,`This page (${currentPage()+1})`],[true,`All ${S.pages.length} pages`]].map(([v,t])=>h('button'+(all===v?'.on':''),{type:'button','aria-pressed':all===v,onclick:()=>{all=v;paint();}},t)));
    checks.replaceChildren(...list.map(s=>h('label',{style:`--t:${s.tint}`},h('input',{type:'checkbox',checked:on.has(s.id),onchange:e=>e.target.checked?on.add(s.id):on.delete(s.id)}),h('i'),s.name)));};
  const pick=v=>()=>{on.clear();if(v)list.forEach(s=>on.add(s.id));paint();};
  const d=h('dialog',{onclose:()=>{stop=true;d.remove();}},h('div',{style:'display:grid;gap:16px'},h('h2',{},'Save as PDF'),S.pages.length>1?seg:null,
    h('div',{},h('div.dh',{},h('span',{},'Sheets'),h('button.lnk',{type:'button',onclick:pick(true)},'All'),h('button.lnk',{type:'button',onclick:pick(false)},'None')),checks,h('p.hint',{},'Each sheet becomes a layer you can switch on and off in PDF readers that show layers.')),
    veils?h('label.sw2',{},h('span',{},'Keep veils',h('div.hint',{},'Solid bars cover the answers on the page. The words beneath stay inside the file.')),h('input',{type:'checkbox',onchange:e=>solid=e.target.checked})):null,
    h('label',{},h('div.hint',{style:'margin-bottom:6px'},'File name'),name),h('div.row.end',{},no,go)));
  async function run(){
    if(busy)return;busy=true;go.disabled=true;const lab=go.querySelector('span'),pages=all?S.pages:[pg],o={pages,sheets:on,veils:solid?'solid':'none'},tick=n=>{if(stop)throw new DOMException('','AbortError');lab.textContent=pages.length>1?`Page ${n} of ${pages.length}`:'Saving…';};let blob;
    lab.textContent='Saving…';await new Promise(r=>setTimeout(r,30));
    try{
      try{blob=await vectorPdf({...o,progress:tick});}
      catch(e){if(e.name==='AbortError')throw e;console.warn('Vector export failed, saving pictures of the pages',e);blob=await pdfOf(tick,o);toast('This PDF cannot be edited, so its pages were saved as sharp pictures.');}
      const n=safe(name.value||S.doc.title)+'.pdf';d.close();await save(blob,n);
    }catch(e){if(e.name!=='AbortError')fail(e);d.close();}
  }
  paint();document.body.append(d);d.showModal();
}
