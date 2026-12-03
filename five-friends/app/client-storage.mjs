// Keep the active table usable when a webview restricts storage or a save exceeds its quota.
const fallback=new Map();
export function readSetting(key){
 if(fallback.has(key))return fallback.get(key);
 try{return globalThis.localStorage.getItem(key)}catch{return null}
}
export function writeSetting(key,value){
 try{
   if(value==null)globalThis.localStorage.removeItem(key);
   else globalThis.localStorage.setItem(key,value);
   fallback.delete(key);
 }catch{fallback.set(key,value)}
}
export function seatToken(){
 const existing=readSetting('ftSeat');
 if(typeof existing==='string' && /^[a-zA-Z0-9-]{30,80}$/.test(existing))return existing;
 const token=Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');
 writeSetting('ftSeat',token);return token;
}
