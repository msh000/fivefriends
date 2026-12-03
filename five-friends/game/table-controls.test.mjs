import assert from 'node:assert/strict';
import test from 'node:test';
import {act,advance,view,tick,room,setSoloMode,suggestion} from './table.mjs';
import {scoreArrows} from '../app/score-image.mjs';
function state(){
 const g=room('a','庄');act(g,0,{type:'start'});g.players.forEach(p=>p.bot=false);
 Object.assign(g,{phase:'bid',bid:{i:1,s:1,n:1},stock:[[],[],[],[],[]],hands:Array.from({length:5},()=>[1,2,3,4,5,6]),level:0,trump:1,turn:0});
 return g;
}
test('shared bidding allows out-of-turn raises and restarts seven seconds even while paused',t=>{
 t.mock.timers.enable({apis:['Date'],now:1000});
 const g=state();tick(g);assert.equal(g.bidUntil,8000);
 g.hands[4]=[0,0];g.hands[2]=[26,26,26];
 t.mock.timers.tick(2000);act(g,4,{type:'bid',s:0,n:2});assert.equal(g.bidUntil,10000);
 act(g,3,{type:'think'});t.mock.timers.tick(9000);assert.equal(tick(g),false);
 act(g,2,{type:'bid',s:2,n:3});assert.equal(g.thinkingSeat,3);
 assert.throws(()=>act(g,4,{type:'unthink'}));act(g,3,{type:'unthink'});
 t.mock.timers.tick(6999);assert.equal(tick(g),false);
 t.mock.timers.tick(1);assert.equal(tick(g),true);assert.equal(g.phase,'bury');assert.equal(g.dealer,2);
});
test('paused dealing accepts bids and management toggles without advancing the draw',()=>{
 const g=state();g.phase='draw';act(g,0,{type:'pause'});
 g.hands[2]=[0,0];act(g,2,{type:'bid',s:0,n:2});assert.equal(g.paused,true);
 for(const enabled of [true,false]){act(g,2,{type:'managed',enabled});assert.equal(g.players[2].managed,enabled)}
 assert.equal(g.bid.i,2);
});
test('only dealer can rebury, even after calling, until first actual play',()=>{
 const g=state();g.phase='bury';g.hands[0]=[1,2,3,4,5,6,7];const bury={type:'bury',cards:[1,2,3,4,5],confirmPoints:true};
 act(g,0,bury);assert.deepEqual(view(g,0).buriedCards,bury.cards);assert.equal(view(g,1).buriedCards,undefined);assert.equal(view(g,0,true).buriedCards,undefined);assert.throws(()=>act(g,1,{type:'rebury'}));act(g,0,{type:'rebury'});
 assert.deepEqual(g.hands[0],[6,7,1,2,3,4,5]);act(g,0,bury);act(g,0,{type:'call',s:0});
 act(g,0,{type:'rebury'});assert.equal(g.call,-1);act(g,0,bury);act(g,0,{type:'call',s:0});
 act(g,0,{type:'play',cards:[6]});assert.throws(()=>act(g,0,{type:'rebury'}));assert.equal(view(g,0).canRebury,false);
});
test('managed human acts on turn and can take the seat back',()=>{
 const g=state();g.phase='play';g.call=12;
 act(g,0,{type:'managed',enabled:true});advance(g);
 assert.equal(g.turn,4);assert.equal(g.trick.length,1);
 assert.equal(view(g,4).players[0].managed,true);act(g,0,{type:'managed',enabled:false});assert.equal(g.players[0].bot,false);
});
test('failed throw records the original, forced play and actual penalty',()=>{
 const g=state();g.call=12;g.phase='play';g.hands[0]=[1,3,5];g.hands[4]=[12,12];
 act(g,0,{type:'play',cards:[1,3],confirmThrow:true});
 assert.deepEqual(g.throwFailure.original,[1,3]);assert.deepEqual(g.throwFailure.actual,g.trick[0].cards);assert.equal(g.throwFailure.penalty,g.pen[0]);assert.ok(g.pen[0]>0);
});
test('score arrows use actual gains and handle old totals across laps',()=>{
 const rows=[{levels:[4,3,0,0,0]},{levels:[14,5,0,0,0],gains:[3,2,0,0,0]},{levels:[16,5,0,0,0]}];
 assert.deepEqual([0,1,2].map(i=>scoreArrows(rows,0,i)),['↑↑','↑↑','']);
 assert.equal(scoreArrows(rows,1,1),'↑');assert.equal(scoreArrows(rows,2,0),'↑');
});

test('solo never passes on a timer, including restored final bidding and fast draw prompts',()=>{
 for(const phase of ['bid','draw']){
   const g=state();
   Object.assign(g,{phase,bidUntil:1000,thinkingSeat:0,bidPrompt:phase==='draw',paused:phase==='draw'});
   setSoloMode(g);
   assert.equal(tick(g,100000),false);assert.equal(g.turn,0);assert.equal(g.bidUntil,undefined);
   act(g,0,{type:'pass'});assert.equal(g.bidUntil,undefined);
 }
});
test('solo can override a stronger bid with no level cards; the chosen suit survives drawing and bidding',()=>{
 const g=room('human','玩家');act(g,0,{type:'start'});g.bid={i:3,s:2,n:4};g.trump=2;
 const force={type:'forceTrump',s:1};assert.throws(()=>act(g,0,force));
 setSoloMode(g);act(g,0,force);assert.equal(g.trump,1);
 assert.throws(()=>act(g,3,force));
 while(g.phase==='draw')tick(g,g.nextDraw+200);
 advance(g);assert.equal(g.bid.forced,true);assert.equal(g.bid.n,0);
 act(g,0,{type:'forceTrump',s:3});act(g,0,{type:'pass'});
 assert.equal(g.trump,3);assert.equal(g.phase,'bury');assert.equal(g.dealer,0);
 assert.throws(()=>act(g,0,force));
});
test('solo notes show confirmed voids for computer seats only',()=>{
 const g=room('human','玩家');act(g,0,{type:'start'});g.observed={voids:[1,2,16,0,3]};
 assert.equal(view(g,0).knownVoids,undefined);setSoloMode(g);
 assert.deepEqual(view(g,0).knownVoids,[0,2,16,0,3]);
});

test('two final bid dialogs hold one shared clock; closing the last resumes the remaining time',t=>{
 t.mock.timers.enable({apis:['Date'],now:1000});
 const g=state();g.hands[0]=[0,0,0];g.hands[2]=[26,26,26];tick(g);
 t.mock.timers.tick(2000);act(g,0,{type:'openBid',s:0});act(g,2,{type:'openBid',s:2});
 assert.equal(view(g,0).bidChoice,0);assert.equal(view(g,1).bidChoice,undefined);
 t.mock.timers.tick(8000);assert.equal(tick(g),false);act(g,0,{type:'closeBid'});
 assert.equal(tick(g),false);act(g,2,{type:'closeBid'});
 t.mock.timers.tick(4999);assert.equal(tick(g),false);
 t.mock.timers.tick(1);assert.equal(tick(g),true);assert.equal(g.phase,'bury');
});
test('drawing continues with a bid dialog and executes a private reservation on the exact pickup',()=>{
 const g=state();Object.assign(g,{phase:'draw',bid:null,stock:[[0,0,0,3],[],[],[],[]],drawSeat:0,nextDraw:100,hands:[[],[],[],[],[]]});
 act(g,0,{type:'openBid',s:0,booking:true});
 tick(g,100);assert.equal(g.hands[0].length,1);assert.equal(view(g,0).bidChoice,0);
 act(g,0,{type:'bid',s:0,n:3,reserve:true});
 assert.deepEqual(view(g,0).pendingBid,{s:0,n:3});assert.equal(view(g,1).pendingBid,undefined);
 tick(g,1000);assert.equal(g.bid,null);
 tick(g,1900);assert.equal(g.bid.n,3);assert.equal(view(g,0).pendingBid,undefined);
});

test('suit reservation declares immediately and strengthens through an opposing raise',()=>{
 const g=state();Object.assign(g,{phase:'draw',bid:null,stock:[[0,0,0,3],[],[],[],[]],drawSeat:0,nextDraw:100,hands:[[0],[13,13],[],[],[]]});
 act(g,0,{type:'autoBid',s:0});assert.equal(g.bid.n,1);assert.equal(view(g,0).bidChoice,undefined);
 act(g,1,{type:'bid',s:1,n:2});tick(g,100);assert.equal(g.bid.i,1);
 tick(g,1000);assert.deepEqual(g.bid,{i:0,s:0,n:3});
 tick(g,1900);assert.equal(g.bid.n,4);assert.equal(view(g,1).pendingBid,undefined);
});
test('an empty reserved suit is first declared when the level card arrives',()=>{
 const g=state();Object.assign(g,{phase:'draw',bid:null,stock:[[12,0,3],[],[],[],[]],drawSeat:0,nextDraw:100,hands:[[],[],[],[],[]]});
 act(g,0,{type:'autoBid',s:0});tick(g,100);assert.equal(g.bid,null);
 tick(g,1000);assert.deepEqual(g.bid,{i:0,s:0,n:1});
});

test('declining undo adds the voting player to room chat',()=>{
 const g=state();g.vote={seat:0,started:1,yes:[true,false,false,false,false]};
 act(g,1,{type:'vote',yes:false});
 assert.deepEqual(g.chat,[{name:null,text:g.players[1].name+' 不同意悔牌'}]);assert.equal(g.vote,null);
});
test('leading hints keep five identical cards together but can still follow four',async()=>{
 const {playHints}=await import('./hints.mjs');
 const {whole,strength}=await import('./rules.mjs');
 const hand=[4,4,4,4,4,9];const g={hand,trick:[],level:12,trump:1};
 assert.deepEqual([...playHints(g)],[[4,4,4,4,4]]);
 g.trick=[{cards:[2,2,2,2]}];g.parts=[whole(g.trick[0].cards,g)];g.best=strength(g.trick[0].cards,g.parts,g);
 assert.deepEqual(playHints(g).next().value,[4,4,4,4]);
});

test('local bid quantity dialog holds the draw clock until selection or cancellation',t=>{
 t.mock.timers.enable({apis:['Date'],now:1000});
 for(const answer of ['closeBid','bid']){
   const g=state();setSoloMode(g);Object.assign(g,{phase:'draw',bid:null,drawSeat:0,stock:[[4,5],[],[],[],[]],hands:[[0,0],[],[],[],[]],nextDraw:1180});
   act(g,0,{type:'openBid',s:0});t.mock.timers.tick(8000);assert.equal(tick(g),false);
   act(g,0,{type:answer,s:0,n:2});assert.equal(tick(g),false);
   t.mock.timers.tick(180);assert(tick(g));assert.equal(g.hands[0].length,3);
 }
});

test('电脑和埋底提示在普通底、十张底及打 A 时都保留四门 A',()=>{
 for(const size of [5,10])for(const level of [3,12]){
   const g=state();
   const aces=[12,25,38,51],other=Array.from({length:size},(_,i)=>i<5?3:16);
   Object.assign(g,{phase:'bury',dealer:0,turn:0,trump:1,level,solo:true,variant:size===10?'ten':'normal'});
   g.hands[0]=[...aces,...other];
   const action=suggestion(g,0);
   assert.deepEqual(action.cards.toSorted(),other.toSorted());
   assert.deepEqual(view(g,0).hint,action.cards);
   act(g,0,action);
   assert.deepEqual(g.hands[0],aces);
 }
});
