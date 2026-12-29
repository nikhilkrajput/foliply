// Vector PDF: original pages kept, ink as real curves, every Sheet a layer that PDF readers can switch on and off.
import*as db from'./store.js';
import{S,itemsAt,orderedSheets,inkOn}from'./state.js';
import{pageW}from'./view.js';
import{PENS,tracePath}from'./stroke.js';
import{drawTemplate,drawItem,layoutText}from'./render.js';
import{openPdf}from'./pdf.js';
const rgb=c=>{let m=/^#(..)(..)(..)$/.exec(c);if(m)return[...m.slice(1).map(h=>parseInt(h,16)/255),1];m=c.match(/[\d.]+/g).map(Number);return[m[0]/255,m[1]/255,m[2]/255,m[3]??1];};
/** The small part of the canvas interface that our drawing code needs, writing PDF operators. */
class Pen{
  constructor(L,gs){Object.assign(this,{L,gs,ops:[],p:[],lineWidth:1,lineCap:'butt',lineJoin:'round',fillStyle:'#000000',strokeStyle:'#000000',globalAlpha:1,blend:'Normal'});}
  add(n,...a){this.ops.push(this.L.PDFOperator.of(n,a.map(v=>typeof v==='number'?this.L.PDFNumber.of(Math.round(v*1000)/1000):v)));}
  beginPath(){this.p=[];}moveTo(x,y){this.p.push(['m',x,y]);this.x=x;this.y=y;}lineTo(x,y){this.p.push(['l',x,y]);this.x=x;this.y=y;}closePath(){this.p.push(['h']);}
  quadraticCurveTo(a,b,x,y){const X=this.x,Y=this.y;this.p.push(['c',X+(a-X)*2/3,Y+(b-Y)*2/3,x+(a-x)*2/3,y+(b-y)*2/3,x,y]);this.x=x;this.y=y;}
  arc(x,y,r){const k=r*.5523;this.p.push(['m',x+r,y],['c',x+r,y+k,x+k,y+r,x,y+r],['c',x-k,y+r,x-r,y+k,x-r,y],['c',x-r,y-k,x-k,y-r,x,y-r],['c',x+k,y-r,x+r,y-k,x+r,y],['h']);}
  put(op,style,up){const[r,g,b,a]=rgb(style);this.add('gs',this.gs(a*this.globalAlpha,this.blend));this.add(up?'RG':'rg',r,g,b);if(up){this.add('w',this.lineWidth);this.add('J',this.lineCap==='round'?1:0);this.add('j',1);}for(const q of this.p)this.add(...q);this.add(op);}
  fill(){this.put('f',this.fillStyle);}stroke(){this.put('S',this.strokeStyle,true);}
  fillRect(x,y,w,h){this.p=[['re',x,y,w,h]];this.fill();}
}
const inv=([a,b,c,d,e,f])=>{const k=a*d-b*c;return[d/k,-b/k,-c/k,a/k,(c*f-d*e)/k,(b*e-a*f)/k];};
/** opts: pages (default all), sheets (Set of ids), veils: 'solid' | 'tint' | 'none' */
export async function vectorPdf({pages=S.pages,sheets=new Set(orderedSheets().filter(s=>s.visible).map(s=>s.id)),veils='tint',progress}={}){
  const L=await import('../vendor/pdf-lib/pdf-lib.esm.min.js'),N=L.PDFName.of.bind(L.PDFName);let src=null,js=null,out;
  if(S.doc.blobId){const b=(await db.get('blobs',S.doc.blobId)).bytes;src=await L.PDFDocument.load(b.slice(0),{updateMetadata:false});js=await openPdf(b.slice(0));}
  // Keep the original file, with its bookmarks and links, when its pages are all there in order.
  const own=pages.filter(p=>p.source==='pdf').map(p=>p.pdfPage-1),whole=src&&own.length===src.getPageCount()&&own.every((v,i)=>v===i);
  out=whole?src:await L.PDFDocument.create();const copies=src&&!whole&&own.length?await out.copyPages(src,own):[];
  out.setTitle(S.doc.title,{showInWindowTitleBar:true});out.setProducer('Foliply');out.setCreator('Foliply');
  const cx=out.context,gsRef=new Map(),paper=new Map(),pics=new Map(),font=await out.embedFont(L.StandardFonts.Helvetica);
  const layers=orderedSheets().filter(s=>sheets.has(s.id)).map(s=>({s,ref:cx.register(cx.obj({Type:'OCG',Name:L.PDFHexString.fromText(s.name)}))}));let ci=0,k=0;
  for(const[i,p]of pages.entries()){
    const W=pageW(p);let page,M=[1,0,0,-1,0,p.h];
    if(p.source==='pdf'){
      page=whole?out.getPage(i):out.addPage(copies[ci++]);M=inv((await js.getPage(p.pdfPage)).getViewport({scale:1}).transform);
      if(W>p.w){const c=[[0,0],[W,p.h]].map(([x,y])=>[M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]]),x=Math.min(c[0][0],c[1][0]),y=Math.min(c[0][1],c[1][1]),w=Math.abs(c[0][0]-c[1][0]),h=Math.abs(c[0][1]-c[1][1]);page.setMediaBox(x,y,w,h);page.setCropBox(x,y,w,h);}
    }else page=whole?out.insertPage(i,[W,p.h]):out.addPage([W,p.h]);
    page.getContentStream();const names=new Map(),gs=(a,b)=>{const q=a.toFixed(2)+b;if(!gsRef.has(q))gsRef.set(q,cx.register(cx.obj({Type:'ExtGState',ca:a,CA:a,BM:b})));if(!names.has(q))names.set(q,page.node.newExtGState('Fg',gsRef.get(q)));return names.get(q);};
    const pen=new Pen(L,gs),dark=p.template==='slate';pen.add('q');pen.add('cm',...M);
    if(p.source!=='pdf'){
      const q=[p.template,W,p.h].join();if(!paper.has(q)){const t=new Pen(L,a=>N('A'+Math.round(a*1000)));const al={};const g0=t.gs;t.gs=a=>{al['A'+Math.round(a*1000)]=cx.obj({Type:'ExtGState',ca:a,CA:a});return g0(a);};drawTemplate(t,p,W,false);paper.set(q,cx.register(cx.formXObject(t.ops,{BBox:cx.obj([0,0,W,p.h]),Resources:cx.obj({ExtGState:al})})));}
      pen.add('Do',page.node.newXObject('Paper',paper.get(q)));
    }
    const all=itemsAt(p,null,sheets);
    for(const{s,ref}of layers){
      const it=all.filter(x=>x.sheetId===s.id);if(!it.length)continue;
      const res=page.node.normalizedEntries().Resources;let pr=res.lookupMaybe(N('Properties'),L.PDFDict);if(!pr)res.set(N('Properties'),pr=cx.obj({}));const key='Sheet'+(k++);pr.set(N(key),ref);
      pen.add('BDC',N('OC'),N(key));
      for(const x of[...it.filter(x=>x.tool==='marker'),...it.filter(x=>x.tool!=='marker')]){
        if(x.tool==='veil'&&veils==='none')continue;
        if(x.text||x.blobId){await pic(x,pen,page,dark);continue;}
        const P=PENS[x.tool]||PENS.ball,c=x.tool==='marker'?x.color:x.tool==='veil'?'#F2A900':inkOn(x.color,dark);pen.beginPath();const line=tracePath(pen,x);
        pen.globalAlpha=x.tool==='marker'?.55:x.tool==='veil'?(veils==='solid'?1:.38):P.alpha||1;pen.blend=x.tool==='marker'&&!dark?'Multiply':'Normal';pen.lineCap=P.flat?'butt':'round';pen.lineWidth=P.flat?x.size:x.size*.8;
        if(line){pen.strokeStyle=c;pen.stroke();}else{pen.fillStyle=c;pen.fill();}pen.blend='Normal';pen.globalAlpha=1;
      }
      pen.add('EMC');
    }
    pen.add('Q');page.pushOperators(...pen.ops);progress?.(i+1);if(i%8===7)await new Promise(r=>setTimeout(r));
  }
  if(layers.length){const r=cx.obj(layers.map(l=>l.ref).reverse());
    const old=out.catalog.lookupMaybe(N('OCProperties'),L.PDFDict);
    if(old){const g=old.lookupMaybe(N('OCGs'),L.PDFArray),d=old.lookupMaybe(N('D'),L.PDFDict);layers.forEach(l=>g?.push(l.ref));const o=d?.lookupMaybe(N('Order'),L.PDFArray);if(o)layers.forEach(l=>o.push(l.ref));}
    else out.catalog.set(N('OCProperties'),cx.obj({OCGs:layers.map(l=>l.ref),D:{Order:r,ON:layers.map(l=>l.ref),Name:L.PDFString.of('Sheets')}}));}
  js?.loadingTask.destroy();return new Blob([await out.save()],{type:'application/pdf'});
  function words(x,pen,page){
    const f=page.node.newFontDictionary('Ff',font.ref);
    layoutText(x.text,x.size,x.w).forEach((l,i)=>{let t;try{t=font.encodeText(l.trimEnd());}catch{return;}pen.add('BT');pen.add('Tf',f,x.size);pen.add('Tr',3);pen.add('Tm',1,0,0,-1,x.pts[0],x.pts[1]+x.size*(1+i*1.35));pen.add('Tj',t);pen.add('ET');});
  }
  async function pic(x,pen,page,dark){
    let im,[X,Y]=x.pts,w=x.w,h=x.h;
    if(x.text){ // drawn from the screen font at high resolution, so every script looks right
      const b=x.bbox,z=6,c=document.createElement('canvas');w=b[2]-b[0]+4;h=b[3]-b[1]+x.size*.4;c.width=Math.ceil(w*z);c.height=Math.ceil(h*z);const g=c.getContext('2d');g.scale(z,z);g.translate(-X,-Y);drawItem(g,x,dark);
      im=await out.embedPng(await(await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer());c.width=0;
    }else{if(!pics.has(x.blobId)){const b=await db.get('blobs',x.blobId);pics.set(x.blobId,b?await(b.mime==='image/png'?out.embedPng(b.bytes):out.embedJpg(b.bytes)):null);}im=pics.get(x.blobId);if(!im)return;}
    pen.add('gs',pen.gs(1,'Normal'));pen.add('q');pen.add('cm',w,0,0,-h,X,Y+h);pen.add('Do',page.node.newXObject('Pic',im.ref));pen.add('Q');if(x.text)words(x,pen,page);
  }
}
