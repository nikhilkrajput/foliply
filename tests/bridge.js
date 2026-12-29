// Lets the test page reach the modules inside the app frame.
const n=['state','view','history','model','backup','store','tools','input','stroke','zip','reader','typed','pdfout'];
window.mods=Object.fromEntries(await Promise.all(n.map(async k=>[k,await import(`../js/${k}.js`)])));
