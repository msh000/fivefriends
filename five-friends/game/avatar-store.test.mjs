import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {avatarStore} from './avatar-store.mjs';
import {avatarLimit,customAvatar} from './avatar-id.mjs';
import {roomRequest} from './rooms.mjs';
import {stripMetadata} from '../app/avatar-photo.mjs';

test('压缩后移除浏览器生成的 APP1、APP13 信息，保留图像编码段',async()=>{
 const soi=[255,216],meta=[255,225,0,3,1,255,237,0,3,2],body=[255,219,0,3,9,255,218,0,2,3,255,217];
 const output=await stripMetadata(new Blob([Uint8Array.from([...soi,...meta,...body])]));
 assert.deepEqual([...new Uint8Array(await output.arrayBuffer())],[...soi,...body]);
});

test('头像上传拒绝跨站、错误格式、过大和无效图片',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());const handle=avatarStore(db);
 const upload=(body,type='image/jpeg',origin='https://test')=>handle(new Request('https://test/api/avatar',{method:'POST',headers:{origin,'content-type':type},body}));
 assert.equal((await upload('x','image/jpeg','https://other')).status,403);
 assert.equal((await upload('x','image/svg+xml')).status,415);
 assert.equal((await upload(new Uint8Array(avatarLimit+1))).status,413);
 assert.equal((await upload('not jpeg')).status,400);
 assert.equal((await handle(new Request('https://test/api/avatar/missing'))).status,404);
 assert.equal(db.prepare('SELECT count(*) n FROM avatars').get().n,0);
});

test('好友房和观战保留自定义编号，预设头像可切回，拒绝任意外部地址',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,revision INTEGER,state TEXT);CREATE TABLE solo_presence(session TEXT PRIMARY KEY,name TEXT,avatar INTEGER,seen INTEGER)');
 const sql={get:(s,...a)=>db.prepare(s).get(...a),run:(s,...a)=>db.prepare(s).run(...a).changes,all:(s,...a)=>db.prepare(s).all(...a)};
 const token=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()];let code,revision;
 const photo='av_'+'b'.repeat(64);assert.ok(customAvatar(photo));
 async function call(i,op,avatar){
  const res=await roomRequest(new Request('https://test/api/table',{method:'POST',body:JSON.stringify({op,token:token[i],code,revision,name:'用户'+i,avatar})}),sql);
  const result=await res.json();assert.equal(res.status,200,JSON.stringify(result));
  if(result.code){code=result.code;revision=result.revision}return result;
 }
 assert.equal((await call(0,'create',photo)).players[0].avatar,photo);
 assert.equal((await call(1,'join','https://other/p.png')).players[1].avatar,0);
 await call(2,'spectate',photo);const view=await call(1,'read');
 assert.equal(view.players[0].avatar,photo);assert.equal(view.spectators[0].avatar,photo);
 await call(0,'enter',4);assert.equal((await call(1,'read')).players[0].avatar,4);
 await call(1,'soloHere',photo);assert.equal((await call(0,'soloList')).players[0].avatar,photo);
});
