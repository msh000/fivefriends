const lifetime = 7 * 24 * 60 * 60;
const encoder = new TextEncoder();
const privacy = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

function promptPage(error = '') {
  return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>入场密码 · 五人升级</title><style>
  *{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:#103f35;color:#faf2dd;font:16px/1.6 system-ui,sans-serif}main{width:min(92%,380px);padding:28px;background:#174b40;border:1px solid #558471;border-radius:18px}h1{font-size:32px;margin:0 0 18px}label,input,button{display:block;width:100%}input,button{padding:12px;border-radius:9px;font:inherit}input{background:#f8f4e8;border:0;margin:6px 0 16px}button{background:#e7c37f;color:#212a23;border:0;font-weight:700}p{color:#ffe2ae}</style>
  <script>document.documentElement.dataset.theme='cream';try{const t=localStorage.getItem('ftTheme');if(t==='classic'||t==='jibi')document.documentElement.dataset.theme=t}catch{}</script>
  <style>[data-theme=cream] body{background:radial-gradient(ellipse at 25% 10%,#aadff9,#3678c1 42%,#122748 95%);color:#fff7df}[data-theme=cream] main{background:#112948ce;border:1px solid #d9c294;box-shadow:0 12px 38px #07194855}[data-theme=cream] input{background:#f8f7ed;outline:1px solid #7996a4}[data-theme=cream] button{background:linear-gradient(#fff5cb,#e7bd71);color:#302641;border-radius:24px}</style>
  <style>
  [data-theme=cream] body{background:radial-gradient(ellipse at 30% 4%,#ffffe0a6,transparent 29%),radial-gradient(ellipse at 70% 15%,#85e1f9,transparent 44%),linear-gradient(160deg,#5097e1,#275ea5 45%,#0c1b36)}
  [data-theme=cream] main{background:linear-gradient(165deg,#1e4166eb,#0f213def);box-shadow:0 28px 80px #0617316b,inset 0 0 0 5px #19314e,inset 0 0 0 6px #dbc89c60;border-radius:8px 30px;padding:34px}
  [data-theme=cream] h1{font:700 38px 'Songti SC',serif;letter-spacing:.14em;text-align:center;margin-bottom:34px;text-shadow:0 3px 10px #071831}
  [data-theme=cream] h1:before{content:'✧　✦　✧';display:block;font-size:20px;color:#f9d498;margin-bottom:12px}
  [data-theme=cream] h1 span{display:none}[data-theme=cream] label{font-size:14px;color:#f1d7a7;letter-spacing:.1em}
  [data-theme=cream] input{background:#0b1a36a6;color:white;outline-color:#90bbd67d;border-radius:6px;font-size:17px;margin:9px 0 24px}
  [data-theme=cream] input:focus{outline:2px solid #efcf91}[data-theme=cream] button{letter-spacing:.13em;box-shadow:inset 0 0 0 3px #fff4da,inset 0 0 0 4px #b58f52;cursor:pointer}
  </style>
  <main><h1><span>♣ </span>五人升级</h1><form method="post"><label>入场密码<input type="password" name="password" maxlength="128" required autofocus autocomplete="current-password"></label>${error?'<p role="alert">'+error+'</p>':''}<button>进入牌桌</button></form></main></html>`, {status:error?401:200,headers:{...privacy,'Content-Type':'text/html; charset=utf-8'}});
}
const hex = bytes => [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
async function keyFor(env) {
  return crypto.subtle.importKey('raw',encoder.encode(env.TABLE_COOKIE_KEY+'|'+env.TABLE_PASSWORD),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}

export async function entryGate(request, env, now = Math.floor(Date.now()/1000)) {
  if (!env.TABLE_PASSWORD || !env.TABLE_COOKIE_KEY) return new Response('入场密码暂不可用，请稍后再试。',{status:503,headers:privacy});
  const url = new URL(request.url);
  const localHttp = url.protocol==='http:' && ['127.0.0.1','localhost'].includes(url.hostname);
  const cookieName = localHttp ? 'five_table_local' : '__Host-five_table';
  const isForm = request.method==='POST' && url.pathname==='/';
  const key = await keyFor(env);
  if (isForm) {
    if (request.headers.get('origin')!==url.origin) return new Response(null,{status:403,headers:privacy});
    if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return new Response(null,{status:415});
    const data = new URLSearchParams(await request.text());
    if (data.get('password')!==env.TABLE_PASSWORD) return promptPage('密码不正确，请重新输入。');
    const payload = (now+lifetime)+'.'+crypto.randomUUID();
    const signature = hex(await crypto.subtle.sign('HMAC',key,encoder.encode(payload)));
    return new Response(null,{status:303,headers:{...privacy,Location:'/'+url.search,'Set-Cookie':cookieName+'='+payload+'.'+signature+'; Path=/;'+(localHttp?'':' Secure;')+' HttpOnly; SameSite=Lax; Max-Age='+lifetime}});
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
