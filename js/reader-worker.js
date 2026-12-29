// Runs the handwriting reader off the main thread. Nothing leaves the device.
import*as ort from'../vendor/ort/ort.wasm.min.mjs';
let s,ids,chars,N;
onmessage=async({data:m})=>{
  try{
    if(m.init){
      Object.assign(ort.env.wasm,{numThreads:1,wasmPaths:new URL('../vendor/ort/',import.meta.url).href,wasmBinary:m.wasm});ort.env.logLevel='error';
      s=await ort.InferenceSession.create(new Uint8Array(m.model),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
      N=m.n;ids=[0,...m.chars.map(c=>c[0]),N-1];chars=['',...m.chars.map(c=>c[1]),' '];postMessage({id:m.id});return;
    }
    const r=await s.run({[s.inputNames[0]]:new ort.Tensor('float32',m.data,[1,3,48,m.w])}),o=r[s.outputNames[0]],[,T,C]=o.dims,d=o.data,out=[];let last=0;
    for(let t=0;t<T;t++){ // best allowed letter at each step, repeats merged
      let b=0,p=-1;for(let k=0;k<ids.length;k++){const v=d[t*C+ids[k]];if(v>p){p=v;b=k;}}
      if(b&&b!==last)out.push({c:chars[b],p,x:(t+.5)/T});else if(b&&out.length)out.at(-1).p=Math.max(out.at(-1).p,p);last=b;
    }
    postMessage({id:m.id,out});
  }catch(e){postMessage({id:m.id,error:String(e?.message||e)});}
};
