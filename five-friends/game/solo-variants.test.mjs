import {toggleVariant,selectedVariants} from './solo-variants.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {room,setSoloMode,act,tick,finish,suggestion,view} from './table.mjs';
import {loadSolo,saveSolo} from '../app/solo-session.mjs';
import {discardAction} from './room-controls.mjs';

function start(variant){
 const g=room('test','玩家');
 setSoloMode(g);g.variant=variant;act(g,0,{type:'start'});
 return g;
}
function endDraw(g){
 tick(g,g.nextDraw+100000);
 g.bid={i:2,s:3,n:5};act(g,0,{type:'pass'});
}
test('ten-card stock, burial hint, manual burial and single-factor settlement',()=>{
 const g=start('ten');
 assert.equal(g.kitty.length,10);
 assert.deepEqual(g.stock.map(p=>p.length),Array(5).fill(52));
 endDraw(g);
 assert.equal(g.hands[2].length,62);
 const hint=suggestion(g,2);assert.equal(hint.cards.length,10);
 assert.throws(()=>act(g,2,{...hint,cards:hint.cards.slice(0,5)}));
 act(g,2,hint);assert.equal(g.hands[2].length,52);
 g.kitty=Array(10).fill(3);g.best={trump:true};g.parts=[{len:4}];g.win=1;
 finish(g);assert.equal(g.result.bottom,50);
 act(g,0,{type:'again'});assert.equal(g.kitty.length,10);
});
test('fixed dealer follows ordinary promotions even when another seat bids or wins',()=>{
 const g=start('dealer');endDraw(g);
 assert.equal(g.dealer,0);assert.equal(g.trump,3);assert.equal(g.levels[0],1);
 g.scores[3]=360;finish(g,true);assert.equal(g.result.nd,0);assert.equal(g.levels[3],2);
 act(g,0,{type:'again'});assert.equal(g.dealer,0);
});
test('points ranks cycle from 5 through 10 and K, including jumps across laps',()=>{
 for(const [score,steps,to] of [[0,3,18],[115,2,13],[120,1,10],[240,1,10],[360,2,13],[480,3,18]]){
   const g=start('points');assert.equal(g.level,3);endDraw(g);assert.deepEqual(g.levels,Array(5).fill(5));
   g.friend=4;g.scores[3]=score;finish(g,true);
   assert.equal(g.result.up,steps);
   for(const i of g.result.winners)assert.equal(g.levels[i],to);
   act(g,0,{type:'again'});assert.equal(g.level,(to+11)%13);
   discardAction(g,0,{type:'discard',mode:'reset'},Date.now());assert.equal(g.level,3);
 }
});
test('multiplayer next deal releases all managed seats, preserving disconnected status',()=>{
 const g=room('a','房主');g.players.push({name:'玩家',token:'b'});
 act(g,0,{type:'start'});g.players[0].managed=true;g.players[1].managed=true;g.players[1].offline=true;
 finish(g,true);act(g,0,{type:'again'});
 assert.equal(g.round,2);assert.ok(g.players.every(p=>!p.managed));assert.ok(g.players[1].offline);
});
test('saved solo game rewinds successive player turns through settlement and branches cleanly',()=>{
 const g=start('normal');
 Object.assign(g,{phase:'play',turn:0,dealer:0,call:25,level:12,trump:3,hands:Array.from({length:5},()=>[0,1,2])});
 for(const c of [0,1,2]){
   for(const i of [0,4,3,2,1])act(g,i,{type:'play',cards:[c]});
   tick(g,g.reviewUntil);
 }
 assert.equal(g.phase,'done');saveSolo(g);const restored=loadSolo();
 for(const size of [1,2,3]){
   assert.ok(view(restored,0).canUndo);act(restored,0,{type:'undo'});
   assert.equal(restored.turn,0);assert.equal(restored.hands[0].length,size);
   assert.equal(restored.playedOrder.length,5*(3-size));assert.equal(restored.phase,'play');
 }
 assert.equal(restored.scorebook.length,0);assert.equal(view(restored,0).canUndo,false);
 act(restored,0,{type:'play',cards:[2]});assert.deepEqual(restored.playedOrder,[2]);
});
test('returning to a saved deal keeps the same draw position and resumes its clock',()=>{
 const g=start('ten');tick(g,g.nextDraw);saveSolo(g);
 const restored=loadSolo(Date.now()+500000);
 assert.deepEqual(restored.stock,g.stock);assert.deepEqual(restored.hands,g.hands);
 assert.equal(restored.variant,'ten');assert.equal(tick(restored,restored.nextDraw-1),false);
});

test('all eight selections survive resume and apply together across deals',()=>{
 const keys=['points','dealer','ten'];
 for(let mask=0;mask<8;mask++){
   const choices=keys.filter((_,i)=>mask & (1<<i));
   const selection=choices.toReversed().reduce(toggleVariant,[]);
   assert.deepEqual(selection,choices);
   assert.deepEqual(toggleVariant(selection,'normal'),[]);
   for(const key of choices)assert.deepEqual(toggleVariant(selection,key),choices.filter(k=>k!==key));
   saveSolo(start(selection));
   const g=loadSolo();assert.deepEqual(selectedVariants(g),choices);
   const points=choices.includes('points'),fixed=choices.includes('dealer'),ten=choices.includes('ten');
   assert.equal(g.level,points?3:12);assert.equal(g.kitty.length,ten?10:5);
   endDraw(g);assert.equal(g.dealer,fixed?0:2);
   act(g,g.dealer,suggestion(g,g.dealer));g.friend=4;
   g.kitty=Array(ten?10:5).fill(3);g.win=3;g.parts=[{len:2}];g.best={trump:true};
   g.scores[3]=360-(ten?50:250);finish(g);
   assert.equal(g.result.score,360);assert.equal(g.result.bottom,ten?50:250);
   assert.equal(g.levels[3],points?13:2);assert.equal(g.result.nd,fixed?0:3);
   act(g,0,{type:'again'});assert.equal(g.dealer,fixed?0:3);assert.equal(g.kitty.length,ten?10:5);
 }
});
