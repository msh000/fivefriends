import {createHash} from 'node:crypto';
import {avatarLimit,avatarSizes,customAvatar} from './avatar-id.mjs';

// Accept only the small, square JPEGs emitted by the canvas encoder.
function squareJPEG(data){
 if(data.length<16||data.length>avatarLimit||data.readUInt16BE(0)!==0xffd8||data.readUInt16BE(data.length-2)!==0xffd9)return false;
 let frame=false;
 for(let i=2;i+4<data.length;){
  if(data[i++]!==255)return false;
  const tag=data[i++],length=data.readUInt16BE(i);
  if(length<2||i+length>data.length-2)return false;
  if(tag===0xc0||tag===0xc2){
   if(frame||length<11||data[i+2]!==8)return false;
   const width=data.readUInt16BE(i+5);
   if(!avatarSizes.includes(width)||data.readUInt16BE(i+3)!==width)return false;
   frame=true;
  }else if(tag===0xda)return frame&&length>=8&&i+length<data.length-2;
  else if(![0xdb,0xc4,0xdd,0xe0,0xe2,0xee].includes(tag))return false;
  i+=length;
 }
 return false;
}

export function avatarStore(db){
 db.exec('CREATE TABLE IF NOT EXISTS avatars(id TEXT PRIMARY KEY, jpeg BLOB NOT NULL)');
 const find=db.prepare('SELECT jpeg FROM avatars WHERE id=?');
 const save=db.prepare('INSERT OR IGNORE INTO avatars(id,jpeg) VALUES(?,?)');
 const count=db.prepare('SELECT COUNT(*) AS n FROM avatars');
 return async request=>{
  const url=new URL(request.url);
  if(request.method==='GET'){
   const id=url.pathname.slice('/api/avatar/'.length);
   const row=customAvatar(id)&&find.get(id);
   if(!row)return new Response(null,{status:404});
   return new Response(row.jpeg,{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=86400','Cross-Origin-Resource-Policy':'same-origin'}});
  }
  if(request.method!=='POST'||url.pathname!=='/api/avatar')return new Response(null,{status:405});
  if(request.headers.get('origin')!==url.origin)return new Response(null,{status:403});
  if(request.headers.get('content-type')!=='image/jpeg')return new Response(null,{status:415});
  const bytes=Buffer.from(await request.arrayBuffer());
  if(bytes.length>avatarLimit)return new Response(null,{status:413});
  if(!squareJPEG(bytes))return Response.json({error:'头像格式不正确，请重新选图。'},{status:400});
  const avatar='av_'+createHash('sha256').update(bytes).digest('hex');
  if(!find.get(avatar)){
   if(count.get().n>=4096)return Response.json({error:'头像存储空间已满。'},{status:507});
   save.run(avatar,bytes);
  }
  return Response.json({avatar},{headers:{'Cache-Control':'no-store'}});
 };
}
