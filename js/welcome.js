// The first notebook: explains itself, and gives every feature something to act on.
import{createNotebook,newSession}from'./model.js';
import{uid}from'./state.js';
import{simplify,packPts,bboxOf}from'./stroke.js';
import{layoutText}from'./render.js';
import*as db from'./store.js';
export async function makeWelcome(){
  const{doc,sheets,pages}=await createNotebook('Start here','dot',2,['Lesson','Answers'],1),ses=[newSession(doc.id),newSession(doc.id)],out=[];
  let t=Date.now()-864e5;const T0=t;
  const add=(pg,sh,o,gap=350)=>{t+=gap;const s={id:uid(),docId:doc.id,pageId:pages[pg].id,sheetId:sheets[sh].id,createdAt:t,deletedAt:null,sessionId:ses[t-T0>4e7?1:0].id,shape:null,mark:null,color:'#14213D',size:2.6,tool:'fountain',...o};s.bbox??=bboxOf(s.pts,s.size/2);out.push(s);return s;};
  const txt=(pg,sh,x,y,text,size=15,w=430,color='#14213D')=>add(pg,sh,{tool:'text',text,size,w,color,pts:new Float32Array([x,y,.5,0]),bbox:[x,y,x+w,y+layoutText(text,size,w).length*size*1.35]});
  const line=(f,n,dt=9)=>Array.from({length:n},(_,i)=>{const[x,y,p=.5]=f(i/(n-1));return{x,y,p,t:i*dt};});
  const ink=(pg,sh,f,n,o={})=>{const p=line(f,n);return add(pg,sh,{pts:simplify(p,o.size||2.6),...o});};
  const seg=(pg,sh,x1,y1,x2,y2,o={})=>ink(pg,sh,k=>[x1+(x2-x1)*k,y1+(y2-y1)*k+Math.sin(k*3.1)*.8,.45+.3*Math.sin(k*3.1)],14,o);
  txt(0,0,64,56,'A page that remembers',30,480,'#1F3FBF');
  ink(0,0,k=>[64+318*k,101+Math.sin(k*9)*2.6,.3+.6*Math.sin(k*3.1)],60,{size:4.2,color:'#C77F00'});
  txt(0,0,64,124,'Write anywhere with a pen or a finger. Two fingers move and zoom the page. Tap with two fingers to undo.',15,440);
  // a right triangle, drawn stroke by stroke
  const N={color:'#1F3FBF'};seg(0,0,110,420,330,420,N);seg(0,0,110,420,110,262,N);seg(0,0,110,262,330,420,N);seg(0,0,110,404,126,404,{...N,size:1.8});seg(0,0,126,404,126,420,{...N,size:1.8});
  txt(0,0,210,426,'b',18,30,'#1F3FBF');txt(0,0,88,330,'a',18,20,'#1F3FBF');txt(0,0,230,316,'c',18,20,'#1F3FBF');
  txt(0,0,64,206,'What is the longest side, c, when a = 3 and b = 4?',17,440);
  add(0,0,{tool:'marker',color:'#FFD84A',size:17,pts:packPts([{x:62,y:218},{x:265,y:218}]),bbox:[62,209,265,227]});
  const star=Array.from({length:6},(_,i)=>{const g=-Math.PI/2+i*4*Math.PI/5;return[548+13*Math.cos(g),222+13*Math.sin(g)];});
  add(0,0,{pts:simplify(line(k=>{const q=Math.min(4.999,k*5),i=Math.floor(q),f=q-i;return[star[i][0]+(star[i+1][0]-star[i][0])*f,star[i][1]+(star[i+1][1]-star[i][1])*f,.5];},60)),color:'#C2272D',mark:'★'});
  t+=5e7; // the second sitting
  txt(0,1,372,292,'c² = a² + b²',19,190,'#1E7A4C');txt(0,1,372,326,'c² = 9 + 16 = 25',19,190,'#1E7A4C');txt(0,1,372,360,'c = 5',19,190,'#1E7A4C');
  add(0,1,{tool:'veil',color:'#F2A900',size:30,pts:packPts([{x:366,y:340},{x:532,y:340}]),bbox:[366,325,532,355],knew:0,missed:0,lastSeen:null});
  add(0,1,{tool:'veil',color:'#F2A900',size:30,pts:packPts([{x:366,y:373},{x:436,y:373}]),bbox:[366,358,436,388],knew:0,missed:0,lastSeen:null});
  txt(0,0,64,478,'Try these',22,300,'#1F3FBF');
  txt(0,0,64,516,'Sheets: the answers are on their own clear sheet. Press “Sheets” to fan them out, or hide one.',15,440);
  txt(0,0,64,574,'Rewind: drag through time, or press play to watch this page being written.',15,440);
  txt(0,0,64,632,'Study: the marigold veils turn solid. Recall, lift, and say if you knew it.',15,440);
  txt(0,0,64,690,'Marks: draw a star anywhere, or ? ! ✓ in the margin. The Trail lists them.',15,440);
  txt(1,0,64,56,'Your turn',30,400,'#1F3FBF');txt(1,0,64,104,'This page is empty. Everything you write stays on this device.',15,440);
  ses.forEach((s,i)=>{const l=out.filter(o=>o.sessionId===s.id);s.startedAt=l[0].createdAt;s.endedAt=l.at(-1).createdAt;s.strokeCount=l.length;});
  await db.tx({strokes:{put:out},sessions:{put:ses}});return doc;
}
