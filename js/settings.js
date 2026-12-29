import{cfg,setCfg}from'./state.js';
import{looksPanel,lookName}from'./looks.js';
import{h,panel,icon}from'./ui.js';
export function settings(){
  const body=h('div.set'),seg=(l,k,o)=>h('fieldset',{},h('legend',{},l),h('div.seg',{},o.map(([v,t])=>h('button'+(cfg[k]===v?'.on':''),{type:'button','aria-pressed':cfg[k]===v,onclick:()=>{setCfg(k,v);fill();}},t)))),
  sw=(l,k,note)=>h('label.sw2',{},h('span',{},l,note?h('div.hint',{},note):null),h('input',{type:'checkbox',checked:cfg[k],onchange:e=>setCfg(k,e.target.checked)}));
  const fill=()=>body.replaceChildren(h('button.go',{type:'button',onclick:looksPanel,html:icon('look',24)},h('span',{},'Look and accent',h('small',{},lookName())),h('b',{html:icon('back',18),style:'transform:scaleX(-1)'})),seg('I write with my','hand',[['right','Right hand'],['left','Left hand']]),
    seg('A finger','fingerDraw',[['auto','Auto'],['on','Draws'],['off','Scrolls']]),h('p.hint',{style:'margin-top:-14px'},'Auto: a finger draws until you use a pen, then it scrolls.'),
    sw('Margin marks','marks','Turn a drawn ★ ? ! ✓ into a mark.'),
    h('p.hint',{},'Foliply keeps everything on this device. It has no account and sends nothing anywhere.'));
  fill();panel('settings','Settings',body);
}
