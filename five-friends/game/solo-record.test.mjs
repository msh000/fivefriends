import test from 'node:test';
import assert from 'node:assert/strict';
import {room,deal,act,advance,setSoloMode,view} from './table.mjs';
import {buildSoloRecord,isFifthReplayTap} from '../app/solo-record.mjs';

function table(){
  const g=room('private-seat-token','玩家');
  setSoloMode(g);
  while(g.players.length<5)g.players.push({name:'电脑'+g.players.length,bot:true});
  deal(g);
  Object.assign(g,{phase:'play',turn:0,call:25,trump:3,level:7,hands:[[1,4],[2,6],[3,5],[1,5],[2,4]]});
  return g;
}

test('记录真人和电脑每次出牌、墩赢家、手牌；续局可读，悔牌去掉旧分支',()=>{
  const g=table();
  act(g,0,{type:'play',cards:[1]});advance(g);
  assert.deepEqual(g.soloPlays.map(p=>p.seat),[0,4,3,2,1]);
  const saved=JSON.parse(JSON.stringify(g));
  const report=buildSoloRecord(saved,'test');
  assert.match(report.text,/第 1 手　1号位 玩家　♠3/);
  assert.match(report.text,/出牌前手牌 ♠6 ♠3/);
  assert.match(report.text,/第 5 手　2号位 电脑1/);
  assert.match(report.text,/本墩最大/);
  assert(!report.text.includes('private-seat-token'));
  assert.equal(view(g,0).soloPlays,undefined);
  act(saved,0,{type:'undo'});
  assert.deepEqual(saved.soloPlays,[]);
  act(saved,0,{type:'play',cards:[4]});
  assert.match(buildSoloRecord(saved).text,/第 1 手　1号位 玩家　♠6/);
  deal(saved);assert.deepEqual(saved.soloPlays,[]);
});

test('甩错时记录原选的模块、实际打出的牌与罚分，非法出牌不入谱',()=>{
  const g=table();g.hands[0]=[0,2,2,3];
  g.hands[4]=[6,6,7];
  assert.throws(()=>act(g,0,{type:'play',cards:[21]}));
  assert.equal(g.soloPlays.length,0);
  act(g,0,{type:'play',cards:[0,2,2],confirmThrow:true});
  const p=g.soloPlays[0];
  assert.deepEqual(p.cards,g.trick[0].cards);
  assert(p.penalty>0);assert.equal(p.attempt.flat().length,3);
  assert.match(buildSoloRecord(g).text,/甩牌失败，原选/);
});

test('旧存档只标注已知的出牌先后和新记录',()=>{
  const g=table();delete g.soloPlays;g.playedOrder=[14,15];
  act(g,0,{type:'play',cards:[1]});
  const text=buildSoloRecord(g).text;
  assert.match(text,/旧存档已有 2 张牌/);assert.match(text,/♥3 ♥4/);assert.match(text,/续记第 1 墩/);
});

test('牌谱手势仅在两秒内的第五次点击触发，导出后重新计数',()=>{
  const taps=[];
  for(const t of [0,100,200,300,2500])assert.equal(isFifthReplayTap(taps,t),false);
  for(const t of [2600,2700,2800])assert.equal(isFifthReplayTap(taps,t),false);
  assert.equal(isFifthReplayTap(taps,2900),true);
  assert.equal(isFifthReplayTap(taps,3000),false);
});
