// Small DOM helpers: elements, toasts, popovers, panels, questions.
import{icon}from'./icons.js';
export function h(sel,props={},...kids){
  const[tag,...cls]=sel.split('.'),e=document.createElement(tag||'div');if(cls.length)e.className=cls.join(' ');
  for(const[k,v]of Object.entries(props)){
    if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='html')e.innerHTML=v;else if(k==='style')e.style.cssText=v;
    else if(k in e&&!k.includes('-')&&k!=='list')e[k]=v;else e.setAttribute(k,v);
  }
  e.append(...kids.flat().filter(k=>k!==null&&k!==undefined&&k!==false));return e;
}
export const ib=(ic,label,onclick,cls='')=>h('button.ib'+(cls&&'.'+cls),{type:'button','aria-label':label,title:label,onclick,html:icon(ic)});
export const btn=(label,onclick,cls='',ic)=>h('button.btn'+(cls&&'.'+cls),{type:'button',onclick,html:(ic?icon(ic,20):'')},h('span',{},label));
let tT;
export function toast(msg,action,fn){
  document.querySelector('.toast')?.remove();
  const t=h('div.toast',{role:'status'},h('span',{},msg));if(action)t.append(h('button',{type:'button',onclick:()=>{t.remove();fn();}},action));
  document.body.append(t);clearTimeout(tT);tT=setTimeout(()=>t.remove(),action?6000:3200);
}
let openPop=null;
export function closePop(){openPop?.();}
export function popover(anchor,content,cls=''){
  if(openPop){const same=openPop.anchor===anchor;openPop();if(same)return null;}
  const p=h('div.pop'+(cls&&'.'+cls),{role:'dialog'},content),back=h('div.popback',{onpointerdown:e=>{e.stopPropagation();e.preventDefault();close();}});
  const close=()=>{p.remove();back.remove();openPop=null;removeEventListener('keydown',esc,true);if(anchor.isConnected&&!matchMedia('(pointer:coarse)').matches)anchor.focus?.({preventScroll:true});};
  const esc=e=>{if(e.key==='Escape'){e.stopPropagation();close();}};
  document.body.append(back,p);addEventListener('keydown',esc,true);
  const a=anchor.getBoundingClientRect(),w=p.offsetWidth,ht=p.offsetHeight,W=innerWidth,H=innerHeight;
  let x=Math.max(8,Math.min(W-w-8,a.left+a.width/2-w/2)),y=a.bottom+8;if(y+ht>H-8)y=a.top-ht-8;if(y<8)y=Math.max(8,H-ht-8);
  p.style.left=x+'px';p.style.top=y+'px';close.anchor=anchor;close.el=p;openPop=close;
  p.querySelector('button,input')?.focus({preventScroll:true});return close;
}
export function menu(anchor,items){
  popover(anchor,h('div.menu',{role:'menu'},items.filter(Boolean).map(i=>i==='-'?h('hr'):h('button'+(i.danger?'.danger':''),{type:'button',role:'menuitem',disabled:!!i.off,onclick:()=>{closePop();i.run();},html:icon(i.icon,22)},h('span',{},i.label),i.note?h('small',{},i.note):null))));
}
let panelOpen=null;
export function closePanel(){panelOpen?.();}
export function panel(id,title,body,onclose){
  if(panelOpen){const same=panelOpen.id===id;panelOpen();if(same)return null;}
  const el=h('aside.panel',{'aria-label':title},h('header',{},h('h2',{},title),ib('close','Close',()=>close())),h('div.pbody',{},body));
  const close=()=>{panelOpen=null;el.classList.add('out');setTimeout(()=>el.remove(),220);onclose?.();};
  close.id=id;close.el=el;panelOpen=close;document.body.append(el);return close;
}
export function ask(title,{text,value,ok='OK',danger,extra}={}){
  return new Promise(done=>{
    const inp=value!==undefined?h('input',{value,'aria-label':title,maxLength:120,enterKeyHint:'done'}):null;let res=null;
    const d=h('dialog.ask',{onclose:()=>{d.remove();done(res);}},h('form',{method:'dialog',onsubmit:e=>{e.preventDefault();res=inp?inp.value.trim()||value:true;d.close();}},
      h('h2',{},title),text?h('p',{},text):null,inp,extra||null,h('div.row.end',{},h('button.btn',{type:'button',onclick:()=>d.close()},'Cancel'),h('button.btn.'+(danger?'bad':'main'),{type:'submit'},ok))));
    document.body.append(d);d.showModal();inp?.select();
  });
}
export const ago=t=>{const s=(Date.now()-t)/1000;if(s<60)return'just now';if(s<3600)return Math.floor(s/60)+' min ago';if(s<86400)return Math.floor(s/3600)+' h ago';if(s<6048e2)return Math.floor(s/86400)+' d ago';return new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});};
export{icon};
