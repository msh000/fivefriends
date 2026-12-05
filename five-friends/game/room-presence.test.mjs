import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {roomRequest,offlineMs} from './rooms.mjs';
import {deal} from './table.mjs';

const day=24*60*60*1000;
async function table(t){
  t.mock.timers.enable({apis:['Date'],now:100000});
  const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
  sql.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,revision INTEGER,state TEXT)');
  const db={all:(s,...a)=>sql.prepare(s).all(...a),get:(s,...a)=>sql.prepare(s).get(...a),run:(s,...a)=>sql.prepare(s).run(...a).changes};
  const tokens=Array.from({length:6},()=>crypto.randomUUID());
  let code;
  async function request(seat,op,params={},status=200){
    const r=await roomRequest(new Request('https://example.test/api/table',{method:'POST',body:JSON.stringify({code,op,token:tokens[seat],name:'玩家'+seat,...params})}),db);
    const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));
    return data;
  }
  code=(await request(0,'create')).code;
  function state(){return JSON.parse(db.get('SELECT state FROM rooms WHERE code=?',code).state)}
  function start(override={}){
    const g=state();
    while(g.players.length<5)g.players.push({bot:true,name:'电脑'});
    deal(g);Object.assign(g,override);db.run('UPDATE rooms SET state=? WHERE code=?',JSON.stringify(g),code);
  }
  return {request,code,state,start};
}

test('庄家可在别家暂离后埋底、叫朋友并出牌，轮到暂离者才暂停',async t=>{
  const {request:r,start}=await table(t);
  for(let i=1;i<5;i++)await r(i,'enter');
  start({phase:'bury',trump:0,turn:0,hands:[[1,2,3,4,5,6,7],[8,9],[10,11],[12,13],[14,15]]});
  await r(4,'leave');
  let g=await r(0,'read');assert(!g.awayPause);
  for(const action of [{type:'bury',cards:[1,2,3,4,5],confirmPoints:true},{type:'call',s:1},{type:'play',cards:[6]}]){
    g=await r(0,'action',{revision:g.revision,action});
  }
  assert.deepEqual(g.awayPause.seats,[4]);assert.equal(g.turn,4);assert(!g.players[4].managed);
  const back=await r(4,'join');assert(!back.awayPause);assert(!back.players[4].managed);
});

test('房主转移只记录一次，回桌不夺回房主。摸牌继续只托管仍暂离的人',async t=>{
  const {request:r,start}=await table(t);
  await r(1,'join');await r(2,'join');await r(3,'spectate');start();
  await r(0,'leave');await r(2,'leave');
  let g=await r(1,'read');assert(g.isOwner);assert.deepEqual(g.awayPause.seats,[0,2]);
  assert.equal(g.chat.filter(x=>x.text.includes('房主已转移给玩家1')).length,1);
  const back=await r(2,'join');assert.deepEqual(back.awayPause.seats,[0]);
  await r(3,'action',{action:{type:'continueTable',id:back.awayPause.id}},400);
  g=await r(1,'action',{action:{type:'continueTable',id:back.awayPause.id}});
  assert(!g.awayPause);assert(g.players[0].managed);assert(!g.players[2].managed);
  const former=await r(0,'join');assert(!former.isOwner);assert(former.players[0].managed);
});

test('房主失联满20秒才交接，共用亮主继续',async t=>{
  const {request:r,start}=await table(t);
  await r(1,'join');
  start({phase:'bid',stock:[],bidUntil:Date.now()+30000,thinkingSeat:0,bidTimeLeft:6000});
  t.mock.timers.tick(offlineMs-1);assert(!(await r(1,'read')).isOwner);
  t.mock.timers.tick(1);const state=await r(1,'read');
  assert(state.isOwner);assert.equal(state.thinkingSeat,undefined);assert(!state.awayPause);
});

test('全员暂离时旁观不能推动摸牌；房主创建房间可找回存档并原位恢复',async t=>{
  const {request:r,code,start,state}=await table(t);
  await r(5,'spectate');start();await r(0,'leave');const initial=state();
  t.mock.timers.tick(day-1);
  await r(5,'read');assert.deepEqual(state().stock,initial.stock);
  assert.deepEqual((await r(5,'list')).rooms,[]);
  const {savedRoom}=await r(0,'create');assert.equal(savedRoom.code,code);assert.equal(savedRoom.until,initial.expiresAt);
  await r(1,'restartRoom',{until:savedRoom.until},403);
  const restored=await r(0,'resumeRoom',{until:savedRoom.until});
  assert.equal(restored.phase,'draw');assert(restored.isOwner);assert(!restored.awayPause);
  assert.deepEqual(state().stock,initial.stock);assert.deepEqual(state().hands,initial.hands);
  await r(0,'restartRoom',{until:savedRoom.until},409);
});

test('关闭页面后也能找回，重新开始清空进度。保留期届满后创建新房',async t=>{
  const {request:r,code,start}=await table(t);
  start();t.mock.timers.tick(offlineMs+day/2);
  const {savedRoom}=await r(0,'create');assert.equal((await r(0,'reconnect')).savedRoom.code,code);
  const fresh=await r(0,'restartRoom',{until:savedRoom.until});
  assert.equal(fresh.phase,'lobby');assert.equal(fresh.round,0);assert.equal(fresh.players.length,1);
  await r(0,'leave');t.mock.timers.tick(day);
  await r(0,'resumeRoom',{until:Date.now()},404);
  const newRoom=await r(0,'create');assert(newRoom.code);assert(!newRoom.savedRoom);
});
