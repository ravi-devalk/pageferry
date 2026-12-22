import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';

const files = new Map([
  ['/pageferry-mark.svg',['image/svg+xml','public/pageferry-mark.svg']],
  ['/studio.js',['text/javascript','dist/studio.js']],
  ['/studio.css',['text/css','dist/studio.css']],
  ['/pageferry-preview.js',['text/javascript','dist/pageferry-preview.js']],
  ['/assets/orchard.webp',['image/webp','examples/html/assets/orchard.webp']],
  ['/studio-frame/',['text/html','demo/frame.html']],
  ['/admin/',['text/html','demo/index.html']]
].map(([route,[type,file]])=>[route,[type,readFileSync(new URL(file,import.meta.url))]]));
const port=4177;
createServer((req,res)=>{
  const path=req.url.split('?')[0];
  if(req.headers.host!=='127.0.0.1:'+port || !['HEAD','GET'].includes(req.method))return res.writeHead(403).end();
  if(path==='/')return res.writeHead(302,{Location:'/admin/?demo=1'}).end();
  const file=files.get(path);
  if(!file)return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':file[0],'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'self'; form-action 'none'; connect-src 'none'; base-uri 'none'"}).end(file[1]);
}).listen(port,'127.0.0.1',()=>console.log('Pageferry Studio: http://127.0.0.1:'+port));
