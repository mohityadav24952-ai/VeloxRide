const http=require('http'),fs=require('fs'),path=require('path');
const types={'.js':'text/javascript','.html':'text/html','.png':'image/png','.webp':'image/webp'};
http.createServer((q,r)=>{
  const p=path.join(__dirname,decodeURIComponent(q.url.split('?')[0]));
  if(!p.startsWith(__dirname)) return r.writeHead(403).end();
  if(q.method==='POST'){const c=[];q.on('data',d=>c.push(d)).on('end',()=>{fs.mkdirSync(path.join(__dirname,'out'),{recursive:true});fs.writeFileSync(path.join(__dirname,'out',path.basename(p)),Buffer.concat(c));r.end('ok')});return}
  fs.readFile(p.endsWith('\\')||p.endsWith('/')?p+'index.html':p,(e,b)=>e?r.writeHead(404).end():(r.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream'),r.setHeader('Cache-Control','no-store'),r.end(b)));
}).listen(4477,'127.0.0.1',()=>console.log('up'));
