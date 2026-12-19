import test from 'node:test';
import assert from 'node:assert/strict';
import {copies,handLanes,handLayout} from '../app/hand-layout.mjs';
import {room,act,tick,view} from './table.mjs';
test('关怀模式按固定牌宽均分行数，拿底和出牌时不挤牌、不丢牌',()=>{
 for(const width of [284,304,344,374,410,504,728,872]){
  for(let n=0;n<=62;n++){
   const cards=Array.from({length:n},(_,i)=>i);
   for(const sky of [false,true]){
    const rows=handLayout(cards,width,sky,true);
    assert.equal(rows.length,Math.ceil(n/Math.floor((width-9)/28)));
    assert.deepEqual(rows.flatMap(r=>r.cards),cards);
    for(const row of rows){
     assert.equal(row.step,28);
     assert.equal(row.cardWidth,31);
     assert.ok(row.cardWidth+(row.cards.length-1)*row.step+6<=width);
     assert.ok(rows[0].cards.length-row.cards.length<=1);
    }
    if(width===374&&n===53)assert.deepEqual(rows.map(r=>r.cards.length),[11,11,11,10,10]);
    if(width===374&&n===58)assert.deepEqual(rows.map(r=>r.cards.length),[12,12,12,11,11]);
   }
  }
 }
});
test('trumps stay first and side suits rotate in black/red order',()=>{
 assert.deepEqual([-1,0,1,2,3].map(handLanes),[[4,0,1,2,3],[4,1,2,3],[4,2,3,0],[4,3,0,1],[4,0,1,2]]);
});
test('the five appended cards have individually selectable IDs even for matching faces',()=>{
 const g=room('test','me');act(g,0,{type:'start'});
 g.players.forEach(p=>p.bot=false);
 while(g.phase==='draw')tick(g,g.nextDraw);
 // Use a fixed legal final bid independently of the random initial deal.
 g.hands[0][0]=12;act(g,0,{type:'bid',s:0,n:1});
 const kitty=g.kitty=[12,12,17,52,52];
 tick(g,g.bidUntil);
 assert.equal(g.phase,'bury');
 const hand=copies(view(g,0).hand),selected=hand.slice(-5);
 assert.deepEqual(selected.map(x=>x.c),kitty);
 assert.equal(new Set(hand.map(x=>x.id)).size,hand.length);
 assert.ok(!hand.slice(0,-5).some(x=>selected.some(y=>y.id===x.id)));
});

test('hand spacing stays compact as cards leave the hand',()=>{
 for(const width of [320,390,844]){
   for(const count of [2,6,26,53,62]){
     const cards=Array.from({length:count},(_,i)=>i);
     const rows=handLayout(cards,width);
     assert.deepEqual(rows.flatMap(row=>row.cards),cards);
     for(const row of rows)assert.ok(row.step>0&&row.step<=22);
     if(count<=6)assert.equal(rows[0].step,22);
   }
 }
});
