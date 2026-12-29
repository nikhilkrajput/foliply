// Thin IndexedDB wrapper. Everything stays on this device.
let db;
export function open(name='bhurja'){
  return new Promise((ok,no)=>{
    const r=indexedDB.open(name,1);
    r.onupgradeneeded=()=>{const d=r.result,mk=(n,k,...ix)=>{const s=d.createObjectStore(n,{keyPath:k});ix.forEach(i=>s.createIndex(i,i));};
      mk('docs','id','updatedAt');mk('pages','id','docId');mk('sheets','id','docId');mk('strokes','id','docId');
      mk('sessions','id','docId');mk('blobs','id');mk('thumbs','docId');mk('settings','key');};
    r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();ok(db);};
    r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('Foliply is open in another tab with an older version.'));
  });
}
const wrap=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
const os=(s,m)=>db.transaction(s,m).objectStore(s);
export const get=(s,k)=>wrap(os(s).get(k));
export const all=s=>wrap(os(s).getAll());
export const byDoc=(s,id)=>wrap(os(s).index('docId').getAll(id));
/** Write many records at once: tx({strokes:{put:[...],del:[ids]}}) */
export function tx(ops){
  return new Promise((ok,no)=>{
    const names=Object.keys(ops);if(!names.length)return ok();
    const t=db.transaction(names,'readwrite');
    for(const n of names){const s=t.objectStore(n);(ops[n].put||[]).forEach(v=>s.put(v));(ops[n].del||[]).forEach(k=>s.delete(k));}
    t.oncomplete=()=>ok();t.onerror=t.onabort=()=>no(t.error);
  });
}
export const put=(s,...v)=>tx({[s]:{put:v}});
export const del=(s,...k)=>tx({[s]:{del:k}});
