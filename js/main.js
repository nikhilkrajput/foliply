// Start-up, routing, theme, offline.
import*as db from'./store.js';
import{S,cfg,loadCfg,setCfg,on,emit,isDark,look}from'./state.js';
import{mountShelf}from'./shelf.js';
import{buildDesk,openDesk,leaveDesk}from'./desk.js';
import{flush}from'./history.js';
import{commitText}from'./tools.js';
import{makeWelcome}from'./welcome.js';
import{toast,h,closePanel}from'./ui.js';
import{plies}from'./looks.js';
const app=document.getElementById('app');
function theme(){
  const d=isDark(),l=look(),R=document.documentElement,mq=q=>matchMedia(q).matches;R.dataset.theme=d?'dark':'light';R.dataset.look=l;R.dataset.accent=cfg.accent;
  const glass=['vellum','carbon'].includes(l)&&!cfg.solid&&(CSS.supports('backdrop-filter','blur(1px)')||CSS.supports('-webkit-backdrop-filter','blur(1px)'))&&!mq('(prefers-reduced-transparency:reduce)')&&!mq('(prefers-contrast:more)');R.toggleAttribute('data-glass',glass);document.body.classList.toggle('dim',d&&cfg.dimPdf);document.body.classList.toggle('handleft',cfg.hand==='left');
  document.querySelector('meta[name=theme-color]').content=getComputedStyle(R).getPropertyValue('--surface').trim();
}
const retheme=()=>{theme();if(S.doc)emit('base');};
let going=Promise.resolve();
const route=()=>going=going.then(async()=>{
  const m=location.hash.match(/^#\/doc\/([\w-]+)/);await leaveDesk();closePanel();S.doc=null;
  try{if(m)await openDesk(app,m[1]);else await mountShelf(app);}
  catch(e){console.error(e);toast(e.message||'That could not be opened.');if(m)location.hash='#/shelf';}
});
export async function boot(){
  on('error',e=>toast(e?.name==='QuotaExceededError'?'This device is out of space. Your last change was not saved. Back up and delete something.':'Something went wrong: '+(e?.message||e)));
  try{await db.open(location.search.includes('test')?'bhurja-test':'bhurja'/* first name of the app; kept so old notes stay */);}catch(e){app.replaceChildren(h('p.none',{style:'padding:12vh 24px'},'Foliply cannot store notes in this browser. Private windows often block storage. Open it in a normal window.'));console.error(e);return;}
  await loadCfg();theme();on('cfg',k=>{if(['look','accent','solid','dimPdf','hand'].includes(k))retheme();});for(const q of['(prefers-color-scheme:dark)','(prefers-reduced-transparency:reduce)','(prefers-contrast:more)'])matchMedia(q).addEventListener('change',retheme);
  document.body.insertAdjacentHTML('afterbegin',plies);
  if(!cfg.firstRun){await document.fonts?.load('16px "Atkinson Hyperlegible Next"').catch(()=>{});await makeWelcome();setCfg('firstRun',Date.now());}
  document.fonts?.load('16px "Atkinson Hyperlegible Next"').then(()=>S.doc&&emit('ink')).catch(()=>{});
  buildDesk(theme);addEventListener('hashchange',route);await route();
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&S.doc){commitText();flush();}});addEventListener('pagehide',()=>S.doc&&flush());
  addEventListener('pointerdown',()=>navigator.storage?.persist?.(),{once:true});
  const local=['localhost','127.0.0.1'].includes(location.hostname);
  if('serviceWorker'in navigator&&isSecureContext&&(!local||location.search.includes('sw')))navigator.serviceWorker.register('sw.js').then(r=>r.addEventListener('updatefound',()=>{const w=r.installing;w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)toast('A new version is ready.','Reload',()=>{w.postMessage('go');navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});});});})).catch(console.warn);
}
boot();
