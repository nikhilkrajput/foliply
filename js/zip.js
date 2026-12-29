// Store-only ZIP, enough for backups. entries: [{name, data:Uint8Array}]
const T=new Uint32Array(256).map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n;});
export function crc32(b){let c=~0;for(let i=0;i<b.length;i++)c=T[(c^b[i])&255]^(c>>>8);return~c>>>0;}
export function zip(entries){
  const enc=new TextEncoder(),parts=[],cen=[];let off=0,cs=0;
  for(const{name,data}of entries){
    const n=enc.encode(name),c=crc32(data);
    const mk=(sig,len)=>{const v=new DataView(new ArrayBuffer(len));v.setUint32(0,sig,true);return v;};
    const common=(v,o)=>{v.setUint16(o,20,true);v.setUint16(o+2,0x800,true);v.setUint16(o+4,0,true);v.setUint16(o+6,0,true);v.setUint16(o+8,0x21,true);
      v.setUint32(o+10,c,true);v.setUint32(o+14,data.length,true);v.setUint32(o+18,data.length,true);v.setUint16(o+22,n.length,true);};
    const l=mk(0x04034b50,30);common(l,4);parts.push(new Uint8Array(l.buffer),n,data);
    const d=mk(0x02014b50,46);d.setUint16(4,20,true);common(d,6);d.setUint32(42,off,true);cen.push(new Uint8Array(d.buffer),n);
    off+=30+n.length+data.length;cs+=46+n.length;
  }
  const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);
  e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:'application/zip'});
}
export function unzip(buf){
  const u=new Uint8Array(buf),v=new DataView(buf),dec=new TextDecoder(),out=new Map();
  let e=u.length-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw new Error('This is not a Foliply backup file.');
  let p=v.getUint32(e+16,true);
  for(let i=v.getUint16(e+10,true);i--;){
    if(v.getUint32(p,true)!==0x02014b50)throw new Error('The backup file is damaged.');
    const crc=v.getUint32(p+16,true),len=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),lo=v.getUint32(p+42,true);
    if(v.getUint16(p+10,true))throw new Error('This backup was re-compressed by another program.');
    const name=dec.decode(u.subarray(p+46,p+46+nl)),s=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true),data=u.slice(s,s+len);
    if(crc32(data)!==crc)throw new Error('The backup file is damaged: '+name);
    out.set(name,data);p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  }
  return out;
}
