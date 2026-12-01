import test from 'node:test';
import assert from 'node:assert/strict';
import {roomRequest} from './rooms.mjs';
import {whole,lead,follow,strength,beats} from './rules.mjs';
import {checkpoint,handleUndo} from './undo.mjs';
import {DatabaseSync} from 'node:sqlite';
test('四条压连对，高级结构可选，部分缺门仍须跟花色',()=>{
 const g={level:12,trump:3},pair=[0,0,1,1],quad=[3,3,3,3],parts=[whole(pair,g)];
 assert.deepEqual(follow([...pair,...quad],parts,g,quad),quad);
 assert(beats(strength(quad,parts,g),strength(pair,parts,g)));
 assert.deepEqual(follow([...pair,...quad],parts,g,pair),pair);
 assert.equal(lead([...pair,8],g,[quad]).penalty,40);
 const fourTwo=[4,4,4,4,5,5],triple=[0,0,0,1,1,1],t=[whole(triple,g)];
 assert.deepEqual(follow([...triple,...fourTwo],t,g,fourTwo),fourTwo);
 assert(beats(strength(fourTwo,t,g),strength(triple,t,g)));
 const trump=quad.map(c=>c+39);
 assert(beats(strength(trump,parts,g),strength(pair,parts,g)));
 assert.throws(()=>follow([0,...trump],parts,g,trump));
});
test('本轮悔牌保留上一轮记录并恢复其后各家出牌',()=>{
 const before={phase:'play',turn:1,hands:[[1],[2],[3]],trick:[{i:0,cards:[0]}],scores:[0,0,0],log:[]};
 const previous={1:{...before,turn:2}};
 const g={...structuredClone(before),players:[{bot:true},{},{bot:true}],currentTurns:{0:{...before,trick:[]},1:checkpoint(before)},previousTurns:previous};
 g.hands[1]=[];g.trick.push({i:1,cards:[2]},{i:2,cards:[3]});
 handleUndo(g,1,{type:'undo'});assert.equal(g.turn,1);assert.deepEqual(g.hands,before.hands);assert.deepEqual(g.trick,before.trick);assert.deepEqual(g.previousTurns,previous);
 handleUndo(g,1,{type:'undo'});assert.equal(g.turn,2);
});
test('满桌旁观、表决接替与房主踢人使用真实房间接口',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,revision INTEGER,state TEXT)');
 const db={get:(s,...a)=>sql.prepare(s).get(...a),run:(s,...a)=>sql.prepare(s).run(...a).changes};
 const ids=Array.from({length:7},()=>crypto.randomUUID());let code,rev;
 async function req(i,op,extra={},status=200){
   const r=await roomRequest(new Request('https://test/table',{method:'POST',body:JSON.stringify({op,code,revision:rev,token:ids[i],name:'玩家'+i,avatar:i,...extra})}),db);
   const x=await r.json();assert.equal(r.status,status,JSON.stringify(x));if(x.code){code=x.code;rev=x.revision}
   for(const id of ids)assert(!JSON.stringify(x).includes(id));return x;
 }
 assert((await req(0,'create')).isOwner);
 for(let i=1;i<5;i++)await req(i,'join');
 assert.deepEqual(await req(5,'enter'),{full:true});assert.equal((await req(0,'read')).spectators.length,0);assert((await req(5,'spectate')).spectating);await req(0,'action',{action:{type:'start'}});
 assert.equal((await req(5,'watch',{target:2})).i,2);
 const watching=await req(0,'read');
 assert.deepEqual(watching.spectators,[{name:'玩家5',avatar:5,seat:2}]);
 assert(watching.log.some(s=>s.includes('玩家5切换到旁观玩家2')));
 await req(6,'spectate');await req(6,'watch',{target:2});
 assert.equal((await req(0,'read')).spectators.length,2);
 await req(6,'leave');assert.equal((await req(0,'read')).spectators.length,1);
 await req(5,'action',{action:{type:'pause'}},400);
 await req(1,'kick',{target:3},400);await req(2,'leave');await req(5,'read');
 await req(5,'replace',{target:2});await req(3,'decide',{yes:false});
 assert.equal((await req(5,'read')).replacement,null);
 await req(5,'replace',{target:2});await req(2,'join');
 assert.equal((await req(5,'read')).replacement,null);
 await req(2,'leave');await req(5,'read');await req(5,'replace',{target:2});
 for(const i of [0,1,3,4])await req(i,'decide',{yes:true});
 const x=await req(5,'read');assert(!x.spectating);assert.equal(x.i,2);assert.equal(x.players[2].avatar,5);
 assert((await req(2,'join')).spectating);
 const kicked=await req(0,'kick',{target:3});assert(kicked.players[3].bot&&kicked.players[3].vacant);
 await req(3,'read',{},403);assert((await req(3,'join')).spectating);
 await req(0,'quit');const remaining=await req(1,'read');assert(remaining.players[0].vacant&&remaining.players[0].bot);assert(remaining.isOwner);assert.equal((await req(0,'enter')).i,0);sql.close();
});

test('随机发牌保持五副完整牌；亮两张后可选三或四张；拍桌不占回合',async()=>{
 const {room,act}=await import('./table.mjs');
 const g=room('t','甲');act(g,0,{type:'start'});
 const deck=[...g.stock.flat(),...g.kitty];
 assert.equal(deck.length,270);
 for(let c=0;c<54;c++)assert.equal(deck.filter(x=>x===c).length,5);
 g.bid={i:1,s:0,n:2};g.hands[0]=Array(4).fill(13+g.level);
 for(const n of [3,4]){const x=structuredClone(g);act(x,0,{type:'bid',s:1,n});assert.equal(x.bid.n,n)}
 g.phase='play';g.turn=1;act(g,0,{type:'slap'});assert.equal(g.slap.seat,0);assert.equal(g.turn,1);
});

test('gifts can be sent repeatedly and totals survive the next deal',async()=>{
 const {room,act,view}=await import('./table.mjs');
 const g=room('one','甲');act(g,0,{type:'start'});
 for(let i=0;i<8;i++)for(const kind of ['flower','poop'])act(g,0,{type:'gift',kind,target:1});
 assert.equal(view(g,0).players[1].flower,8);
 assert.equal(g.giftEvents.length,16);
 g.phase='done';g.result={nd:0};act(g,0,{type:'again'});
 assert.equal(g.players[1].poop,8);assert.equal(g.players[1].flower,8);
});
test('暂离后十秒接手，提前回桌保留操作权',async t=>{
 t.mock.timers.enable({apis:['Date'],now:20000});
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,revision INTEGER,state TEXT)');
 const db={get:(s,...a)=>sql.prepare(s).get(...a),run:(s,...a)=>sql.prepare(s).run(...a).changes};
 const ids=[crypto.randomUUID(),crypto.randomUUID()];let code;
 async function request(seat,op,extra={}){
   const r=await roomRequest(new Request('https://test/table',{method:'POST',body:JSON.stringify({code,token:ids[seat],op,...extra})}),db);
   assert.equal(r.status,200);return r.json();
 }
 code=(await request(0,'create')).code;const joined=await request(1,'join');
 await request(0,'action',{revision:joined.revision,action:{type:'start'}});
 const g=JSON.parse(db.get('SELECT state FROM rooms').state);
 Object.assign(g,{phase:'play',turn:1,call:12,trump:0,hands:[[4,5],[6,7],[8,9],[10,11],[12,13]]});
 db.run('UPDATE rooms SET state=?',JSON.stringify(g));
 await request(1,'leave');t.mock.timers.tick(9999);
 let v=await request(0,'read');assert.equal(v.turn,1);assert.equal(v.players[1].awayWaiting,true);
 await request(1,'join');t.mock.timers.tick(1);assert.equal((await request(0,'read')).turn,1);
 await request(1,'leave');t.mock.timers.tick(10000);
 v=await request(0,'read');assert.equal(v.players[1].awayWaiting,false);assert.equal(v.trick[0].i,1);
});

test('directory counts human seats and room chat records players and spectators',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,revision INTEGER,state TEXT)');
 const db={all:(s,...a)=>sql.prepare(s).all(...a),get:(s,...a)=>sql.prepare(s).get(...a),run:(s,...a)=>sql.prepare(s).run(...a).changes};
 const ids=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()];let code;
 async function req(i,op,extra={}){
   const response=await roomRequest(new Request('https://test/table',{method:'POST',body:JSON.stringify({code,op,token:ids[i],name:'玩家'+i,...extra})}),db);
   assert.equal(response.status,200);return response.json();
 }
 code=(await req(0,'create')).code;await req(1,'enter');await req(2,'spectate');
 assert.deepEqual((await req(1,'list')).rooms,[{code,creator:'玩家0',seated:2}]);
 await req(1,'chat',{action:{text:'你好'}});await req(2,'chat',{action:{text:'我来观战'}});
 await req(2,'leave');const state=await req(0,'read');
 assert.deepEqual(state.chat.slice(1,3),[{name:'玩家1',text:'你好'},{name:'玩家2（旁观）',text:'我来观战'}]);
 assert.match(state.chat[0].text,/开始旁观/);assert.match(state.chat.at(-1).text,/结束旁观/);
 sql.close();
});
test('seat and spectator messages show bubbles in every phase, with text-only history',async()=>{
 const {tableMessage}=await import('./chat.mjs');
 for(const phase of ['lobby','draw','bid','bury','call','play','review','done']){
   const g={phase};tableMessage(g,2,'旁观者',{text:'你好'});
   assert.equal(g.bubbles[2].text,'你好');tableMessage(g,2,'玩家',{type:'thunder'});
   assert.equal(g.bubbles[2].sticker,'thunder');assert.equal(g.chat.length,1);
 }
});
