// Commands with undo. Erasing keeps a tombstone so Rewind can still show the past.
import{S,emit,fail,cfg,setCfg,activeSheet,orderedSheets,itemsAt}from'./state.js';
import*as db from'./store.js';
import{saveDoc}from'./model.js';
import{redraw,drawOne}from'./view.js';
import{invalidate}from'./render.js';
let done=[],undone=[],saveT,pending=0;
const page=s=>S.pages.find(p=>p.id===s.pageId);
const list=s=>S.strokes.get(s.pageId)||S.strokes.set(s.pageId,[]).get(s.pageId);
export const canUndo=()=>done.length>0,canRedo=()=>undone.length>0;
export function resetHistory(){done=[];undone=[];emit('history');}
function after(items){
  for(const p of new Set(items.map(page)))if(p)redraw(p);
  changed();
}
export function changed(){emit('items');clearTimeout(saveT);saveT=setTimeout(flush,800);}
export function flush(){if(!saveT)return;clearTimeout(saveT);saveT=0;saveDoc()?.catch(fail);emit('thumb');if(pending){setCfg('strokesSince',cfg.strokesSince+pending);pending=0;}}
export function exec(c){c.do();done.push(c);if(done.length>200)done.shift();undone=[];emit('history');}
export function undo(){const c=done.pop();if(!c)return false;c.undo();undone.push(c);emit('history');return true;}
export function redo(){const c=undone.pop();if(!c)return false;c.do();done.push(c);emit('history');return true;}
export function addItems(items){
  let first=true;
  exec({do(){
    for(const s of items){const l=list(s);if(!l.includes(s))l.push(s);}
    db.put('strokes',...items).catch(fail);pending+=items.length;
    const s=items[0],top=orderedSheets().filter(x=>x.visible).at(-1);
    if(first&&items.length===1&&top?.id===s.sheetId){drawOne(page(s),s);changed();}else after(items);first=false;
  },undo(){
    for(const s of items){const l=list(s),i=l.indexOf(s);if(i>=0)l.splice(i,1);}
    db.del('strokes',...items.map(s=>s.id)).catch(fail);after(items);
  }});
}
export function eraseItems(items,already){
  const t=Date.now();
  exec({do(){items.forEach(s=>s.deletedAt=t);db.put('strokes',...items).catch(fail);if(already){already=false;changed();}else after(items);},
    undo(){items.forEach(s=>s.deletedAt=null);db.put('strokes',...items).catch(fail);after(items);}});
}
/** patches: array of partial objects, one per item */
export function changeItems(items,patches){
  const before=items.map((s,i)=>Object.fromEntries(Object.keys(patches[i]).map(k=>[k,s[k]])));
  const set=v=>{items.forEach((s,i)=>{Object.assign(s,v[i]);invalidate(s);});db.put('strokes',...items).catch(fail);after(items);};
  exec({do(){set(patches);},undo(){set(before);}});
}
/** Put new items in place of old ones, as one step for undo. */
export function replaceItems(old,items){
  const t=Date.now();
  exec({do(){old.forEach(s=>s.deletedAt=t);for(const s of items){const l=list(s);if(!l.includes(s))l.push(s);}db.put('strokes',...old,...items).catch(fail);after([...old,...items]);},
    undo(){old.forEach(s=>s.deletedAt=null);for(const s of items){const l=list(s),i=l.indexOf(s);if(i>=0)l.splice(i,1);}db.put('strokes',...old).catch(fail);db.del('strokes',...items.map(s=>s.id)).catch(fail);after([...old,...items]);}});
}
export const strokesAt=(p,T)=>itemsAt(p,T);
export{activeSheet};
