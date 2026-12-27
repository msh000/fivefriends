import http from 'node:http';
import https from 'node:https';
import {bootScreen,bootReady} from './app/boot-screen.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {join,extname} from 'node:path';
import {entryGate} from './entry-gate.mjs';
import {reactions,stickers} from './game/chat.mjs';
import {table} from './table-api.mjs';
import {avatarStore} from './game/avatar-store.mjs';
import {reapSQL} from './game/rooms.mjs';

const dir=process.env.DATA_DIR || '/data';
mkdirSync(dir,{recursive:true});
const keyFile=join(dir,'cookie.key');
try {
  writeFileSync(keyFile,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
} catch(error) { if(error.code!=='EEXIST') throw error; }
const env={TABLE_PASSWORD:process.env.TABLE_PASSWORD,TABLE_COOKIE_KEY:readFileSync(keyFile,'utf8')};
if(!env.TABLE_PASSWORD) throw Error('请在 Compose 中设置 TABLE_PASSWORD');
const db=new DatabaseSync(join(dir,'rooms.sqlite'));
const avatarRequest=avatarStore(db);
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,revision INTEGER NOT NULL,state TEXT NOT NULL)');
db.exec(readFileSync(new URL('./drizzle/0001_solo_presence.sql',import.meta.url),'utf8').replace('CREATE TABLE','CREATE TABLE IF NOT EXISTS'));
const reap=db.prepare(reapSQL);
reap.run(Date.now());
setInterval(()=>reap.run(Date.now()),5000).unref();
const assets=new Map();
const mime={'.jpg':'image/jpeg','.gif':'image/gif','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.html':'text/html; charset=utf-8'};
for(const file of ['index.html','master-weights.mjs','training-worker.js','app.js','style.css','avatars-v1.webp','tvb-portraits-v1.webp','flower-rim.webp','flower-award.webp','poop-rim.webp','rose-flight.webp','favicon.svg','deck-3e97076168a0.webp','marks/big.png','marks/ruff.png',...Array.from({length:54},(_,i)=>'cards/'+i+'.png')]){
  assets.set(file==='index.html'?'/':'/'+file,{body:readFileSync(new URL('./public/'+file,import.meta.url)),type:mime[extname(file)]});
}
for(const file of ['sky-voyagers-v1.webp','sky-observatory-v3.webp','sky-horizon-v3.webp','sky-title.woff2','nunito.woff2','sky-title-LICENSE.txt','nunito-LICENSE.txt']){
  const type=file.endsWith('.woff2')?'font/woff2':file.endsWith('.txt')?'text/plain; charset=utf-8':'image/webp';
  assets.set('/'+file,{body:readFileSync(new URL('./public/'+file,import.meta.url)),type});
}
const digest=createHash('sha256').update(assets.get('/app.js').body).update(assets.get('/style.css').body).update(bootScreen).update(bootReady);
digest.update(assets.get('/master-weights.mjs').body);
const chatImages=JSON.parse(readFileSync(new URL('./public/chat-lite/manifest.json',import.meta.url),'utf8'));
for(const item of stickers){
  const {preview,src}=chatImages[item.action];
  for(const url of [preview,src]){
    if(!/^\/chat-lite\/[a-z0-9-]+\.webp$/.test(url))throw Error('无效表情路径');
    const body=readFileSync(new URL('./public'+url,import.meta.url));
    assets.set(url,{body,type:'image/webp'});
    digest.update(body);
  }
  // Old clients use GIF/JPG URLs; reuse the WebP buffers without shipping originals.
  assets.set(item.src,assets.get(src));
  if(!item.category&&item.src.endsWith('.gif'))assets.set(item.src.replace('.gif','.png'),assets.get(preview));
}
const available=reactions.map(item=>item.action);
const html=assets.get('/');
html.body=Buffer.from(html.body.toString().replace('</head>',`<meta name="reactions" content="${available.join(',')}"></head>`));
for(const name of ['sky-compass.svg','sky-orbits.svg']){
  const body=readFileSync(new URL('./public/'+name,import.meta.url));
  assets.set('/'+name,{body,type:mime['.svg']});
  digest.update(body);
}
const rules=readdirSync(new URL('./game/',import.meta.url)).filter(name=>name.endsWith('.mjs')&&!name.endsWith('.test.mjs')).sort();
for(const file of ['server.mjs','entry-gate.mjs','table-api.mjs',...rules.map(name=>'game/'+name)])digest.update(readFileSync(new URL(file,import.meta.url)));
const version=digest.digest('hex').slice(0,20);
const index=assets.get('/');
index.body=Buffer.from(index.body.toString().replace('<title>', '<meta name="table-version" content="'+version+'"><title>').replace('<div id="game">',bootScreen+'<div id="game">'));
async function handle(req,res){
  try {
    if(req.method==='GET' && req.url==='/healthz'){res.writeHead(200);res.end('ok');return}
    if(!req.url.startsWith('/') || req.url.startsWith('//')){res.writeHead(400);res.end();return}
    const body=[];
    let length=0;
    for await(const chunk of req){length+=chunk.length;if(length>32768){res.writeHead(413);res.end();return}body.push(chunk)}
    // Only direct loopback previews use HTTP; reverse proxies still terminate HTTPS.
    const localHttp=!req.socket.encrypted && process.env.LISTEN_HOST==='127.0.0.1' && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host);
    const request=new Request((localHttp?'http://':'https://')+req.headers.host+req.url,{method:req.method,headers:req.headers,body:body.length?Buffer.concat(body):undefined});
    const path=new URL(request.url).pathname;
    let reply=await entryGate(request,env);
    if(!reply&&(path==='/api/avatar'||path.startsWith('/api/avatar/')))reply=await avatarRequest(request);
    if(!reply && req.method==='GET' && path==='/api/version')reply=Response.json({version},{headers:{'Cache-Control':'no-store'}});
    if(!reply && req.method==='POST' && path==='/api/table') reply=await table(request,db);
    if(reply){res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));return}
    const file=req.method==='GET' && assets.get(path);
    if(!file){res.writeHead(404);res.end();return}
    res.writeHead(200,{'Content-Type':file.type,'Cache-Control':path.endsWith('.webp')?'private, max-age=31536000, immutable':'private, no-cache'});res.end(file.body);
  } catch(error){console.error(error.message);if(!res.headersSent)res.writeHead(500);res.end()}
}
const {TLS_CERT,TLS_KEY}=process.env;
if(Boolean(TLS_CERT)!==Boolean(TLS_KEY))throw Error('请同时设置证书和私钥路径');
const server=TLS_CERT?https.createServer({cert:readFileSync(TLS_CERT),key:readFileSync(TLS_KEY)},handle):http.createServer(handle);
server.listen(Number(process.env.PORT||8787),process.env.LISTEN_HOST||'0.0.0.0',()=>console.log('五人升级已开始监听',server.address()));
