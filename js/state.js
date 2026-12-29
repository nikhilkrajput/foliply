// Shared state, events, settings and colours.
import*as db from'./store.js';
import{newSession}from'./model.js';
export const uid=()=>crypto.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g,()=>(crypto.getRandomValues(new Uint8Array(1))[0]&15).toString(16));
let lastT=0;export const now=()=>(lastT=Math.max(Date.now(),lastT+1));
const L={};
export const on=(e,f)=>((L[e]??=new Set).add(f),()=>L[e].delete(f));
export const emit=(e,...a)=>L[e]?.forEach(f=>f(...a));
export const S={
  doc:null,pages:[],sheets:[],strokes:new Map(),sessions:[],session:null,
  T:null,partial:null,study:null,board:false,hidden:new Set(),
  tool:'pen',pen:'fountain',penSeen:false,
};
export const defaults={
  look:'auto',accent:'neel',solid:false,readLang:'latin',hand:'right',fingerDraw:'auto',marks:true,dimPdf:true,dockOpen:true,
  pens:{fountain:{color:'#1F3FBF',size:2.6},ball:{color:'#14213D',size:1.6},pencil:{color:'#14213D',size:2.4},chalk:{color:'#EEF3EC',size:5},
    marker:{color:'#FFD84A',size:13},veil:{color:'#F2A900',size:20},shape:{color:'#1F3FBF',size:1.6},text:{color:'#14213D',size:16}},
  recent:['#14213D','#1F3FBF','#C2272D','#1E7A4C'],sort:'recent',lastTemplate:'ruled',lastBackup:0,strokesSince:0,firstRun:0,pen:'fountain',
};
export const cfg=structuredClone(defaults);
export async function loadCfg(){
  for(const{key,value}of await db.all('settings'))if(key==='theme'&&cfg.look==='auto')cfg.look={light:'paper',dark:'slate'}[value]||'auto';else if(key in cfg)cfg[key]=key==='pens'?{...cfg.pens,...value}:value;
  S.pen=cfg.pen;inkColour(cfg.pens[S.pen].color);
}
/** One ink colour for every pen, shape and typed text. Highlighter and veil keep their own. */
export function inkColour(c){for(const k of['fountain','ball','pencil','chalk','shape','text'])cfg.pens[k]={...cfg.pens[k],color:c};}
export function setCfg(k,v){cfg[k]=v;db.put('settings',{key:k,value:v}).catch(fail);emit('cfg',k);}
export const fail=e=>{console.error(e);emit('error',e);};

// ---- colours. Each ink has a twin that reads well on dark paper: ink becomes chalk.
export const INKS=[['Blue-black','#14213D','#EEF3EC'],['Neel blue','#1F3FBF','#8FB4FF'],['Red','#C2272D','#FF8A80'],['Green','#1E7A4C','#7FD6A4'],
 ['Marigold','#C77F00','#FFC247'],['Plum','#7A2E7A','#E3A0E0'],['Teal','#0E7C86','#6FD3DB'],['Earth','#7A4A21','#D9A877'],['Grey','#68738A','#B4C2BC'],['Rani pink','#D6336C','#FF9DBF']];
export const MARKERS=[['Yellow','#FFD84A'],['Mint','#8EE6A0'],['Sky','#8FD0FF'],['Rose','#FFA8C5'],['Orange','#FFB86B']];
const toDark=new Map(INKS.map(i=>[i[1],i[2]])),toLight=new Map(INKS.map(i=>[i[2],i[1]]));
const lum=h=>{const n=parseInt(h.slice(1),16);return(.3*(n>>16)+.59*(n>>8&255)+.11*(n&255))/255;};
const mix=(h,t,k)=>'#'+[16,8,0].map(s=>Math.round((parseInt(h.slice(1),16)>>s&255)*(1-k)+t*k).toString(16).padStart(2,'0')).join('');
export function inkOn(color,dark){
  if(dark)return toDark.get(color)||(lum(color)<.5?mix(color,255,.6):color);
  return toLight.get(color)||(lum(color)>.8?mix(color,0,.55):color);
}
/** Looks. The teaching board is always slate. */
export const DARK=['slate','carbon','blueprint'];
export const look=()=>S.board?'slate':cfg.look==='auto'?(matchMedia('(prefers-color-scheme:dark)').matches?'slate':'paper'):cfg.look;
export const isDark=()=>DARK.includes(look());
export const darkPaper=pg=>pg.source==='blank'&&(pg.template==='slate'||isDark());

// ---- documents in memory
export const pageItems=p=>S.strokes.get(p.id)||[];
export const sheet=id=>S.sheets.find(s=>s.id===id);
export const activeSheet=()=>sheet(S.doc.activeSheetId)||S.sheets[0];
export const orderedSheets=()=>S.doc.sheetOrder.map(sheet).filter(Boolean);
/** Items to show, in drawing order. vis: Set of sheet ids to use instead of the visible ones. */
export function itemsAt(p,T=S.T,vis){
  const ord=new Map(orderedSheets().map((s,i)=>[s.id,(vis?vis.has(s.id):s.visible)?i:-1]));
  const l=pageItems(p).filter(s=>(ord.get(s.sheetId)??-1)>=0&&(T===null?!s.deletedAt:s.createdAt<=T&&(!s.deletedAt||s.deletedAt>T)));
  return l
    .sort((a,b)=>ord.get(a.sheetId)-ord.get(b.sheetId)||a.createdAt-b.createdAt);
}
export function touchSession(){
  const t=Date.now();
  if(!S.session||t-S.session.endedAt>3e5){S.session=newSession(S.doc.id);S.sessions.push(S.session);}
  S.session.endedAt=t;return S.session;
}
