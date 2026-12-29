// Looks: six complete appearances, five accents.
import{cfg,setCfg,look,DARK}from'./state.js';
import{h,panel,icon}from'./ui.js';
export const LOOKS=[['paper','Paper','Daylight and blue ink'],['slate','Slate','Green board and chalk'],['vellum','Vellum','Light glass over paper'],['carbon','Carbon','Dark glass over dyed sheets'],['blueprint','Blueprint','Drafting-room blue'],['litho','Litho','Pure black and white, for e-ink']];
const ACC=[['neel','Neel','#1F3FBF','#9DBDFF'],['peacock','Peacock','#0A5E66','#7BD8DF'],['rani','Rani','#A81E52','#FFA6C5'],['leaf','Leaf','#1A6540','#8ADBAC'],['jamun','Jamun','#6A2877','#E6AAE3']];
// each ply carries its own ruling, like real stationery
const rule=(i,x,y,w,t)=>{let d='';if(i===0||i===3)for(let v=y+60;v<y+t-20;v+=22)d+=`M${x+18} ${v}h${w-36}`;if(i===1)for(let v=y+30;v<y+t;v+=20)d+=`M${x+16} ${v}h${w-32}`;if(i===2){for(let v=y+20;v<y+t;v+=20)d+=`M${x} ${v}h${w}`;for(let v=x+20;v<x+w;v+=20)d+=`M${v} ${y}v${t}`;}return d;};
export const plies='<svg class="plies" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+[[-120,-80,620,760,-9],[380,-160,700,560,6],[560,300,600,820,-4],[-200,520,720,640,11],[600,190,360,500,3]].map(([x,y,w,t,a],i)=>`<g transform="rotate(${a} ${x+w/2} ${y+t/2})">${[26,17,10,5,2].map(d=>`<rect class="sh" x="${x-d/3}" y="${y+d/2}" width="${w+d*.66}" height="${t+d/2}" rx="${3+d/3}"/>`).join('')}<rect x="${x}" y="${y}" width="${w}" height="${t}" rx="3" style="fill:var(--p${i+1})"/><path class="ru" d="${rule(i,x,y,w,t)}"/></g>`).join('')+'</svg>';
const mini=k=>{const g=['vellum','carbon'].includes(k)?' ply':'';return h('span.mini2',{'data-look':k,'aria-hidden':'true',html:(g?plies:'')+`<span class="mp"><svg viewBox="0 0 90 90"><path stroke="var(--i1)" d="M12 22c5-9 8-7 7 0s4 5 7-1 7-5 7 1 5 5 9-1 6-5 9 0 8 3 12-2"/><path stroke="var(--i2)" d="M12 42c8 3 24-3 44 0"/><path stroke="var(--i3)" d="M14 62l7 7 12-15M42 63c6-6 9 4 14-1s8 2 14-2"/></svg></span><span class="mt"></span><span class="mb${g}"></span><span class="mq${g}"></span><span class="mk"></span>`});};
export function looksPanel(){
  const body=h('div.set'),fill=()=>{
    const now=look(),dark=DARK.includes(now),lit=now==='litho';
    body.replaceChildren(
      h('label.sw2',{},h('span',{},'Match this device',h('div.hint',{},'Paper by day, Slate at night.')),h('input',{type:'checkbox',checked:cfg.look==='auto',onchange:e=>{setCfg('look',e.target.checked?'auto':now);fill();}})),
      h('div.looks',{role:'group','aria-label':'Look'},LOOKS.map(([k,n,m])=>h('button.lookc',{type:'button','aria-pressed':now===k,onclick:()=>{setCfg('look',k);fill();}},mini(k),h('b',{},n),h('small',{},m),now===k?h('span.tick',{html:icon('check',16)}):null))),
      h('fieldset',{},h('legend',{},'Accent'),h('div.accs',{},ACC.map(([k,n,l,d])=>h('button',{type:'button',disabled:lit,'aria-pressed':cfg.accent===k,style:`--c:${dark?d:l}`,onclick:()=>{setCfg('accent',k);fill();}},h('i'),n))),lit?h('p.hint',{},'Litho is black only.'):null),
      ['vellum','carbon'].includes(now)?h('label.sw2',{},h('span',{},'Solid panels',h('div.hint',{},'Turns the see-through effect off.')),h('input',{type:'checkbox',checked:cfg.solid,onchange:e=>setCfg('solid',e.target.checked)})):'',
      dark?h('label.sw2',{},h('span',{},'Dim PDFs',h('div.hint',{},'Softens white pages.')),h('input',{type:'checkbox',checked:cfg.dimPdf,onchange:e=>setCfg('dimPdf',e.target.checked)})):'');
  };
  fill();panel('looks','Look',body);
}
export const lookName=()=>cfg.look==='auto'?'Matches this device':LOOKS.find(l=>l[0]===cfg.look)?.[1];
