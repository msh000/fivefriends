import test from 'node:test';
import assert from 'node:assert/strict';
import {room,act,tick,setSoloFast} from './table.mjs';

function draw(cards){
  const g=room('local','玩家');
  act(g,0,{type:'start'});
  g.stock=[cards,...Array.from({length:4},()=>cards.map(()=>2))];
  return g;
}

test('fast deal stops inside a delayed tick, waits after bidding, and prompts again for a raise',()=>{
  const g=draw([12,3,12,4]);
  setSoloFast(g,true,100);
  assert.equal(tick(g,107),false);
  tick(g,10000);
  assert.equal(g.bidPrompt,true);
  assert.deepEqual(g.hands.map(h=>h.length),[1,0,0,0,0]);
  act(g,0,{type:'bid',s:0,n:1});
  assert.equal(tick(g,20000),false);
  assert.throws(()=>act(g,0,{type:'resume'}));
  act(g,0,{type:'pass'});
  tick(g,g.nextDraw+10000);
  assert.equal(g.bidPrompt,true);
  assert.deepEqual(g.hands[0],[12,3,12]);
  act(g,0,{type:'pass'});
  tick(g,g.nextDraw+10000);
  assert.equal(g.phase,'bid');
  assert.equal(g.bid.n,1);
});

test('pass skips the same offer across reload and prompts for a new suit',()=>{
  const g=draw([12,3,25]);
  setSoloFast(g,true,0);
  tick(g,500);
  const restored=JSON.parse(JSON.stringify(g));
  assert.equal(tick(restored,1000),false);
  act(restored,0,{type:'pass'});
  tick(restored,restored.nextDraw+10000);
  assert.deepEqual(restored.hands[0],[12,3,25]);
  assert.equal(restored.bidPrompt,true);
});

test('fast checks existing hands, honours manual pause, and handles a bid on the last card',()=>{
  const g=draw([12]);
  g.stock=[g.stock[0],[],[],[],[]];
  act(g,0,{type:'pause'});
  setSoloFast(g,true);
  assert.equal(g.paused,true);
  act(g,0,{type:'resume'});
  tick(g,g.nextDraw);
  assert.equal(g.phase,'draw');
  assert.equal(g.bidPrompt,true);
  act(g,0,{type:'pass'});
  assert.equal(g.phase,'bid');
  const normal=draw([12,3]);
  tick(normal,normal.nextDraw);
  assert.equal(normal.paused,false);
  setSoloFast(normal,true);
  assert.equal(normal.bidPrompt,true);
  setSoloFast(normal,false);
  assert.equal(normal.paused,false);
});

test('ordinary games deal at 180 ms without automatic bid pauses',()=>{
  const g=draw([12,3]),first=g.nextDraw;
  tick(g,first+179);
  assert.equal(g.hands.flat().length,1);
  assert.equal(g.paused,false);
  tick(g,first+180);
  assert.equal(g.hands.flat().length,2);
});

test('completed tricks stay for 1.5 or 5 seconds, and toggling scales remaining time',t=>{
  t.mock.timers.enable({apis:['Date'],now:10000});
  for(const fast of [false,true]){
    const g=draw([]);
    setSoloFast(g,fast);
    Object.assign(g,{phase:'play',turn:0,dealer:0,call:11,trump:1,hands:Array.from({length:5},()=>[2,3])});
    for(const i of [0,4,3,2,1])act(g,i,{type:'play',cards:[2]});
    assert.equal(g.phase,'review');
    const end=fast?11500:15000;
    assert.equal(g.reviewUntil,end);
    assert.equal(tick(g,end-1),false);
    const copy=structuredClone(g);
    setSoloFast(copy,!fast,11000);
    assert.ok(Math.abs(copy.reviewUntil-(fast?12666.667:12200))<0.001);
    assert.equal(tick(g,end),true);
    assert.equal(g.phase,'play');
  }
});
