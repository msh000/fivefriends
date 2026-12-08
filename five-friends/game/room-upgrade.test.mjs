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
 await req(5,'replace',{target:2});await req(3,'decide',{yes:true},400);
 const back=await req(2,'join');assert(back.replacement.canVote);await req(2,'decide',{yes:false});
 assert.equal((await req(5,'read')).chat.at(-1).text,'玩家2 不同意让位给玩家5');
 assert.equal((await req(5,'read')).replacement,null);
 await req(5,'replace',{target:2});const retired=await req(2,'decide',{yes:true});assert(retired.spectating);assert.equal(retired.i,2);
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
 g.players[1]={token:'two',name:'乙',avatar:1};
 for(let i=0;i<8;i++)for(const kind of ['flower','poop'])act(g,0,{type:'gift',kind,target:1});
 assert.equal(view(g,0).players[1].flower,8);
 assert.equal(g.giftEvents.length,16);
 assert.throws(()=>act(g,0,{type:'gift',kind:'flower',target:2}),/真人玩家/);
 const oldRole={name:g.players[2].name,avatar:g.players[2].avatar};
 act(g,0,{type:'rerollBot',target:2});
 assert(g.players[2].bot);
 assert.notDeepEqual({name:g.players[2].name,avatar:g.players[2].avatar},oldRole);
 assert.equal(new Set(g.players.filter(p=>p.bot).map(p=>p.name)).size,3);
 g.phase='done';g.result={nd:0};act(g,0,{type:'again'});
 assert.equal(g.players[1].poop,8);assert.equal(g.players[1].flower,8);
});
test('暂离后等待其他人继续，提前回桌保留操作权',async t=>{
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
 const {deal}=await import('./table.mjs');delete g.seating;deal(g);
 Object.assign(g,{phase:'play',turn:1,call:12,trump:0,hands:[[4,5],[6,7],[8,9],[10,11],[12,13]]});
 db.run('UPDATE rooms SET state=?',JSON.stringify(g));
 await request(1,'leave');t.mock.timers.tick(9999);
 let v=await request(0,'read');assert.equal(v.turn,1);assert.equal(v.players[1].awayWaiting,true);
 await request(1,'join');t.mock.timers.tick(1);assert.equal((await request(0,'read')).turn,1);
 await request(1,'leave');t.mock.timers.tick(10000);
 v=await request(0,'read');assert.equal(v.players[1].awayWaiting,true);assert.equal(v.trick.length,0);assert(v.awayPause);
 v=await request(0,'action',{revision:v.revision,action:{type:'continueTable',id:v.awayPause.id}});
 assert.equal(v.trick[0].i,1);assert.equal(v.players[1].managed,true);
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

test('background timeout pauses drawing and another player resumes without dealing the paused interval',async t=>{
 t.mock.timers.enable({apis:['Date'],now:10000});
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,revision INTEGER,state TEXT)');
 const db={get:(s,...a)=>sql.prepare(s).get(...a),run:(s,...a)=>sql.prepare(s).run(...a).changes};
 const ids=[crypto.randomUUID(),crypto.randomUUID()];let code;
 async function req(j,op,extra={}){
   const r=await roomRequest(new Request('https://test/table',{method:'POST',body:JSON.stringify({code,token:ids[j],op,...extra})}),db);
   assert.equal(r.status,200);return r.json();
 }
 code=(await req(0,'create')).code;await req(1,'enter');
 const g=JSON.parse(db.get('SELECT state FROM rooms').state);
 const {deal}=await import('./table.mjs');while(g.players.length<5)g.players.push({bot:true,name:'电脑'});deal(g);
 db.run('UPDATE rooms SET state=?',JSON.stringify(g));
 t.mock.timers.tick(19999);assert(!(await req(0,'read')).awayPause);
 t.mock.timers.tick(1);let v=await req(0,'read');assert(v.awayPause);const size=v.hand.length;
 t.mock.timers.tick(13000);v=await req(0,'read');assert.equal(v.hand.length,size);
 v=await req(0,'action',{revision:v.revision,action:{type:'continueTable',id:v.awayPause.id}});
 assert(!v.awayPause);assert.equal(v.hand.length,size);
});

test('单机在线名单仅返回昵称和头像，不能入座，退出或断线过期后移除',async()=>{
 const {readFileSync}=await import('node:fs');
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,revision INTEGER,state TEXT)');
 sql.exec(readFileSync(new URL('../drizzle/0001_solo_presence.sql',import.meta.url),'utf8'));
 const db={all:(s,...a)=>sql.prepare(s).all(...a),get:(s,...a)=>sql.prepare(s).get(...a),run:(s,...a)=>sql.prepare(s).run(...a).changes};
 const first=crypto.randomUUID(),second=crypto.randomUUID(),viewer=crypto.randomUUID();
 function request(op,token,extra={}){
   return roomRequest(new Request('https://test/table',{method:'POST',body:JSON.stringify({op,token,...extra})}),db);
 }
 try{
   const list=async()=>await (await request('soloList',viewer)).json();
   assert.deepEqual(await list(),{players:[]});
   for(const [token,name,avatar] of [[first,'甲',1],[first,'甲',1],[second,'乙',2]])
     assert.equal((await request('soloHere',token,{name,avatar})).status,200);
   assert.deepEqual(await list(),{players:[{name:'乙',avatar:2},{name:'甲',avatar:1}]});
   assert.deepEqual(await (await request('list',viewer)).json(),{rooms:[]});
   for(const op of ['enter','spectate','action'])assert.equal((await request(op,viewer,{code:first})).status,404);
   await request('soloLeave',viewer);assert.equal((await list()).players.length,2);
   sql.prepare('UPDATE solo_presence SET seen=? WHERE session=?').run(Date.now()-31000,second);
   assert.deepEqual(await list(),{players:[{name:'甲',avatar:1}]});
   await request('soloLeave',first);assert.deepEqual(await list(),{players:[]});
 }finally{sql.close()}
});
