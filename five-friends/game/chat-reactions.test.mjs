import test from 'node:test';
import assert from 'node:assert/strict';
import {stickers,reactions,tableMessage,isSticker} from './chat.mjs';
import {DatabaseSync} from 'node:sqlite';
import {roomRequest} from './rooms.mjs';
test('新增动图以唯一消息 ID 传送，不传图片数据，不影响文字聊天',()=>{
 const g={};assert.equal(new Set(stickers.map(s=>s.action)).size,stickers.length);
 for(const category of ['动物','真人'])assert.equal(reactions.filter(s=>s.category===category).length,8);
 for(const item of reactions){
  assert.ok(isSticker(item.action));tableMessage(g,2,'旁观者',{type:item.action});
  assert.equal(g.bubbles[2].sticker,item.action);assert.equal(g.bubbles[2].name,'旁观者');
  assert.equal(g.bubbles[2].src,undefined);
 }
 tableMessage(g,2,'玩家',{text:'好牌'});assert.equal(g.bubbles[2].text,'好牌');
});
test('房间接口可在玩家和旁观者之间传送两组 GIF',async t=>{
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,revision INTEGER,state TEXT)');
 const db={get:(s,...a)=>sql.prepare(s).get(...a),run:(s,...a)=>sql.prepare(s).run(...a).changes};
 const tokens=[crypto.randomUUID(),crypto.randomUUID()];let code,revision;
 async function request(i,op,type){
  const res=await roomRequest(new Request('https://example.test/api/table',{method:'POST',body:JSON.stringify({code,revision,token:tokens[i],name:'测试'+i,avatar:i,op,action:{type}})}),db);
  const result=await res.json();assert.equal(res.status,200,JSON.stringify(result));
  code=result.code;revision=result.revision;return result;
 }
 await request(0,'create');await request(1,'spectate');
 for(const [seat,type] of [[0,'meme-stare'],[1,'meme-clap']]){
  await request(seat,'chat',type);assert.equal((await request(1-seat,'read')).bubbles[0].sticker,type);
 }
});
