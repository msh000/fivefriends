import test from 'node:test';
import assert from 'node:assert/strict';
import {handPresentation,copies} from '../app/hand-layout.mjs';
import {room,act,tick,advance,setSoloMode,suggestion} from './table.mjs';
import {opening} from './selfplay.mjs';
import {masterPlay} from './master.mjs';
import {master,prior} from '../public/master-weights.mjs';
import {choosePlay} from './strategy.mjs';

test('鸡比独享：原两行交界的对子、三条、四张和五张整组显示，保留牌序和标识',()=>{
 const display=handPresentation('jibi',false);
 for(const width of [265,284,305,350,390,480,600,790,900]){
  for(const count of [2,3,4,5])for(let n=25;n<=62;n++){
   const cut=Math.ceil(n/2);
   for(let start=cut-count+1;start<cut;start++){
    const hand=copies(Array.from({length:n},(_,i)=>i<start?Math.floor(i/2):i<start+count?26:27+Math.floor((i-start-count)/2)));
    const rows=display.layout(hand,width);
    assert.deepEqual(rows.flatMap(r=>r.cards),hand);
    assert.ok(rows.length<=2);
    assert.equal(rows.filter(r=>r.cards.some(card=>card.c===26)).length,1);
    for(const r of rows)assert.ok(r.cardWidth+(r.cards.length-1)*r.step<=width-6+1e-8);
   }
  }
 }
});
test('鸡比独享：窄屏花色分组、关怀和出牌后重排不截断相同牌面',()=>{
 for(const care of [false,true])for(const grouped of [false,true]){
  const display=handPresentation('jibi',care);
  const hand=copies(Array.from({length:62},(_,i)=>Math.floor(i/4)));
  let rows=[];
  while(hand.length){
   rows=display.layout(hand,304,rows,grouped);
   assert.deepEqual(rows.flatMap(r=>r.cards),hand);
   rows.slice(1).forEach((row,i)=>assert.notEqual(row.cards[0].c,rows[i].cards.at(-1).c));
   hand.splice(Math.floor(hand.length/3),1);
  }
  assert.deepEqual(display.layout([],304),[]);
 }
});
test('好友房和单人练牌出牌实际使用第497批模型，不读取别人的手牌',()=>{
 assert.equal(master.schema,'ff2-context-1');assert.equal(prior.schema,'ff48-v1');
 const g=opening(32);let changed=0;
 while(g.phase!=='done'){
  if(g.phase==='review'){tick(g,g.reviewUntil);continue}
  const i=g.turn;
  const cards=masterPlay(g);
  const partial={...g,hands:g.hands.map((h,j)=>i===j?h:null),kitty:g.dealer===i?g.kitty:undefined};
  assert.deepEqual(cards,masterPlay(partial));
  for(const solo of [false,true])assert.deepEqual(suggestion({...g,solo},i).cards,cards);
  if(String(cards)!==String(choosePlay(g.hands[i],g,i)))changed++;
  act(g,i,{type:'play',cards});
 }
 assert.ok(changed>0);
});
test('十张底单人全托管可正常出牌和结算，保留大师推演记录',()=>{
 const g=room('local','本机');
 setSoloMode(g);g.variant=['ten','dealer'];act(g,0,{type:'start'});
 tick(g,g.nextDraw+100000);g.bid={i:0,s:3,n:5};act(g,0,{type:'pass'});
 assert.equal(g.phase,'bury');
 g.players[0].managed=true;
 for(let i=0;i<70&&g.phase!=='done';i++){
  advance(g);
  if(g.phase==='review')tick(g,g.reviewUntil);
 }
 assert.equal(g.phase,'done');assert.equal(g.kitty.length,10);assert.equal(g.playedOrder.length,260);
 assert.ok(g.botReview.some(r=>r.samples>0&&r.options[0].intent==='大师推演'));
});

