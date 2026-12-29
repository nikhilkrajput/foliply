// One pointer pipeline for pens, fingers and mice, with palm rejection.
import{S,cfg,emit}from'./state.js';
/** Batched samples; ignores Safari 18.2 batches that carry a wrong pointerId. */
export function coalesced(e){
  const l=e.getCoalescedEvents?.();
  return l?.length&&l.every(x=>x.pointerId===e.pointerId)?l:[e];
}
export const fingerDraws=()=>cfg.fingerDraw==='on'||cfg.fingerDraw==='auto'&&!S.penSeen;
export function attachInput(el,h){
  const touches=new Map();let draw=null,pinch=null,panning=null,penUp=-1e9,tap=null,space=false,mousePan=null;
  const pos=e=>{const r=el.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
  const free=e=>e.target.closest?.('[data-hit]');
  const vel=a=>{const n=performance.now(),q=a.filter(s=>n-s.t<90);if(q.length<2)return[0,0];const d=q.at(-1).t-q[0].t||1;return[(q.at(-1).x-q[0].x)/d,(q.at(-1).y-q[0].y)/d];};
  const pt=e=>({...pos(e),p:e.pressure,t:e.timeStamp||performance.now(),type:e.pointerType});
  const begin=(e,type)=>{const q=pt(e);draw={id:e.pointerId,type,t:performance.now(),x:q.x,y:q.y,far:0};if(h.start(q)===false)draw=null;};
  const cancelDraw=()=>{if(draw){draw=null;h.cancel();}};
  const startPinch=()=>{const[a,b]=[...touches.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,moved:0,tr:[]};panning=null;};
  el.addEventListener('pointerdown',e=>{
    if(free(e))return;h.touch?.();
    try{el.setPointerCapture(e.pointerId);}catch{}
    if(e.pointerType==='pen'){
      if(!S.penSeen){S.penSeen=true;emit('pen');}
      if(draw)cancelDraw();touches.clear();pinch=panning=tap=null;begin(e,'pen');return;
    }
    if(e.pointerType==='mouse'){
      if(e.button===1||e.button===0&&space)mousePan=pos(e);else if(e.button===0)begin(e,'mouse');return;
    }
    // touch
    if(draw?.type==='pen'||performance.now()-penUp<400||S.penSeen&&Math.max(e.width,e.height)>40)return;
    const q=pos(e);touches.set(e.pointerId,{...q,sx:q.x,sy:q.y});
    if(touches.size===1){
      tap={t:performance.now(),n:1,ok:true};
      if(fingerDraws()&&!h.panOnly?.())begin(e,'touch');else panning={...q,tr:[],moved:0,x0:q.x,y0:q.y};
    }else{
      if(tap)tap.n=Math.max(tap.n,touches.size);
      if(draw?.type==='touch'){if(performance.now()-draw.t<150||draw.far<12)cancelDraw();else{touches.delete(e.pointerId);return;}}
      if(touches.size===2)startPinch();
    }
  });
  el.addEventListener('pointermove',e=>{
    if(draw&&e.pointerId===draw.id){
      const pts=coalesced(e).map(pt),l=pts.at(-1);draw.far=Math.max(draw.far,Math.hypot(l.x-draw.x,l.y-draw.y));
      h.move(pts,(e.getPredictedEvents?.()||[]).slice(0,2).map(pt));
      const f=touches.get(e.pointerId);if(f){f.x=l.x;f.y=l.y;if(draw.far>10&&tap)tap.ok=false;}return;
    }
    if(mousePan&&e.pointerType==='mouse'){const q=pos(e);h.pan(q.x-mousePan.x,q.y-mousePan.y);mousePan=q;return;}
    const f=touches.get(e.pointerId);if(!f){if(!e.buttons)h.hover?.(pos(e),e.pointerType);return;}
    const q=pos(e);f.x=q.x;f.y=q.y;if(tap&&Math.hypot(q.x-f.sx,q.y-f.sy)>10)tap.ok=false;
    if(pinch&&touches.size>=2){
      const[a,b]=[...touches.values()],d=Math.hypot(a.x-b.x,a.y-b.y)||1,cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
      if(tap?.ok&&Math.abs(d-pinch.d)<8)return;
      h.pan(cx-pinch.cx,cy-pinch.cy);h.zoom(cx,cy,d/pinch.d);Object.assign(pinch,{d,cx,cy});pinch.tr.push({x:cx,y:cy,t:performance.now()});
    }else if(panning){
      panning.moved=Math.max(panning.moved,Math.hypot(q.x-panning.x0,q.y-panning.y0));
      if(panning.moved>6){h.pan(q.x-panning.x,q.y-panning.y);panning.tr.push({x:q.x,y:q.y,t:performance.now()});}
      panning.x=q.x;panning.y=q.y;
    }
  });
  const up=(e,cancelled)=>{
    if(e.pointerType==='pen')penUp=performance.now();
    if(e.pointerType==='mouse')mousePan=null;
    if(draw&&e.pointerId===draw.id){draw=null;touches.delete(e.pointerId);cancelled?h.cancel():h.end();if(!touches.size)tap=null;return;}
    if(!touches.delete(e.pointerId))return;
    if(touches.size===0){
      if(tap?.ok&&!cancelled&&performance.now()-tap.t<320){if(tap.n===1)h.tap?.(pos(e));else if(tap.n===2)h.undo();else if(tap.n===3)h.redo();}
      else if(panning){const[a,b]=vel(panning.tr);h.fling(a,b);}
      tap=panning=null;
    }
    if(pinch&&touches.size<2){
      pinch=null;const r=[...touches.values()][0];if(r)panning={x:r.x,y:r.y,x0:r.x,y0:r.y,tr:[],moved:9};
    }
  };
  el.addEventListener('pointerup',e=>up(e,false));el.addEventListener('pointercancel',e=>up(e,true));
  // Stop Safari from scrolling, zooming the page or starting Scribble over the paper.
  for(const n of['touchstart','touchmove'])el.addEventListener(n,e=>{if(!free(e))e.preventDefault();},{passive:false});
  for(const n of['gesturestart','gesturechange'])document.addEventListener(n,e=>e.preventDefault(),{passive:false});
  el.addEventListener('contextmenu',e=>e.preventDefault());
  el.addEventListener('wheel',e=>{
    if(free(e))return;e.preventDefault();const q=pos(e),u=e.deltaMode===1?16:1;h.touch?.();
    if(e.ctrlKey||e.metaKey)h.zoom(q.x,q.y,Math.exp(-e.deltaY*u*.0035));else h.pan(-(e.shiftKey?e.deltaY:e.deltaX)*u,-(e.shiftKey?0:e.deltaY)*u);
  },{passive:false});
  addEventListener('keydown',e=>{if(e.code==='Space'&&!e.target.closest?.('input,textarea,button'))space=true;});
  addEventListener('keyup',e=>{if(e.code==='Space')space=false;});
}
