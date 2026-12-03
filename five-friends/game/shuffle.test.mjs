import test from 'node:test';
import assert from 'node:assert/strict';
import {drawPiles,nextDeck} from './shuffle.mjs';
import {act,room,view,tick,suggestion} from './table.mjs';
import {opening} from './selfplay.mjs';
import {randomSource} from './lookahead.mjs';
const fresh=Array.from({length:270},(_,i)=>i%54);
function rng(seed){const r=randomSource(seed);return n=>Math.floor(r()*n)}
test('hand shuffling depends on previous order, keeps five copies and recovers old saves',()=>{
 const played=fresh.slice(0,265),kitty=fresh.slice(-5);
 for(let seed=0;seed<100;seed++){
   const next=nextDeck(played,kitty,rng(seed));
   assert.deepEqual(next.toSorted(),fresh.toSorted());
   assert.notDeepEqual(next,nextDeck(played.toReversed(),kitty,rng(seed)));
 }
 assert.deepEqual(nextDeck(undefined,kitty,rng(8)),nextDeck(Array(265).fill(1),kitty,rng(8)));
 for(let dealer=0;dealer<5;dealer++){
   const piles=drawPiles(fresh,dealer);
   assert.ok(piles.every(p=>p.length===53));
   for(let i=0;i<265;i++)assert.equal(piles[(dealer+4*i)%5].shift(),fresh[i]);
 }
});
test('failed throw records only actual cards and undo restores the pile',()=>{
 const g=room('a','庄');act(g,0,{type:'start'});
 Object.assign(g,{phase:'play',turn:0,level:0,trump:1,call:38,hands:[[1,3,5],[26],[27],[28],[12,12]]});
 act(g,0,{type:'play',cards:[1,3],confirmThrow:true});
 assert.deepEqual(g.playedOrder,g.trick[0].cards);assert.equal(g.playedOrder.length,1);
 act(g,0,{type:'undo'});assert.deepEqual(g.playedOrder,[]);
 assert.equal('playedOrder' in view(g,0),false);
});
test('whole game produces the chronological pile, then deals the next round',()=>{
 const g=opening(42),order=[];
 while(g.phase!=='done'){
   if(g.phase==='review'){tick(g,g.reviewUntil);continue}
   act(g,g.turn,suggestion(g,g.turn));
   order.push(...(g.trick.length?g.trick:g.last).at(-1).cards);
 }
 assert.deepEqual(g.playedOrder,order);assert.equal(order.length,265);
 assert.deepEqual(order.concat(g.kitty).toSorted(),fresh.toSorted());
 act(g,0,{type:'again'});assert.deepEqual(g.playedOrder,[]);
 assert.deepEqual(g.stock.flat().concat(g.kitty).toSorted(),fresh.toSorted());
});
test('the extreme random draws apply exactly two cuts and one riffle, or two riffles and three cuts',()=>{
 const rotate=(a,n)=>a.slice(n).concat(a.slice(0,n));
 const deck=(r)=>nextDeck(fresh.slice(0,265),fresh.slice(265),r);
 assert.deepEqual(deck(()=>0),rotate(fresh,2));
 let expected=fresh;
 for(let n=0;n<2;n++)expected=rotate(expected,155);
 for(let n=0;n<3;n++)expected=rotate(expected,269);
 assert.deepEqual(deck(n=>n-1),expected);
});
