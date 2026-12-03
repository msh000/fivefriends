const cookieName = '__Host-five_table';
const lifetime = 7 * 24 * 60 * 60;
const encoder = new TextEncoder();
const privacy = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

function promptPage(error = '') {
  return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>入场密码 · 五人升级</title><style>
  *{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:#103f35;color:#faf2dd;font:16px/1.6 system-ui,sans-serif}main{width:min(92%,380px);padding:28px;background:#174b40;border:1px solid #558471;border-radius:18px}h1{font-size:32px;margin:0 0 18px}label,input,button{display:block;width:100%}input,button{padding:12px;border-radius:9px;font:inherit}input{background:#f8f4e8;border:0;margin:6px 0 16px}button{background:#e7c37f;color:#212a23;border:0;font-weight:700}p{color:#ffe2ae}</style>
  <main><h1>♣ 五人升级</h1><form method="post"><label>入场密码<input type="password" name="password" maxlength="128" required autofocus autocomplete="current-password"></label>${error?'<p role="alert">'+error+'</p>':''}<button>进入牌桌</button></form></main></html>`, {status:error?401:200,headers:{...privacy,'Content-Type':'text/html; charset=utf-8'}});
}
const hex = bytes => [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
async function keyFor(env) {
  return crypto.subtle.importKey('raw',encoder.encode(env.TABLE_COOKIE_KEY+'|'+env.TABLE_PASSWORD),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}

export async function entryGate(request, env, now = Math.floor(Date.now()/1000)) {
  if (!env.TABLE_PASSWORD || !env.TABLE_COOKIE_KEY) return new Response('入场密码暂不可用，请稍后再试。',{status:503,headers:privacy});
  const url = new URL(request.url);
  const isForm = request.method==='POST' && url.pathname==='/';
  const key = await keyFor(env);
  if (isForm) {
    if (request.headers.get('origin')!==url.origin) return new Response(null,{status:403,headers:privacy});
    if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return new Response(null,{status:415});
    const data = new URLSearchParams(await request.text());
    if (data.get('password')!==env.TABLE_PASSWORD) return promptPage('密码不正确，请重新输入。');
    const payload = (now+lifetime)+'.'+crypto.randomUUID();
    const signature = hex(await crypto.subtle.sign('HMAC',key,encoder.encode(payload)));
    return new Response(null,{status:303,headers:{...privacy,Location:'/'+url.search,'Set-Cookie':cookieName+'='+payload+'.'+signature+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+lifetime}});
  }
  const cookie = (request.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  const parts = cookie?.match(/^(\d{1,12})\.([a-f0-9-]{36})\.([0-9a-f]{64})$/);
  if(parts && Number(parts[1])>now && Number(parts[1])<=now+lifetime) {
    const sig = Uint8Array.from(parts[3].match(/../g),s=>parseInt(s,16));
    if(await crypto.subtle.verify('HMAC',key,sig,encoder.encode(parts[1]+'.'+parts[2]))) return null;
  }
  if(url.pathname==='/' && request.method==='GET')return promptPage();
  return Response.json({error:'请刷新页面，输入入场密码。'},{status:401,headers:privacy});
}
