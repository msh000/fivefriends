import test from 'node:test';
import assert from 'node:assert/strict';
import {room,view,act,tick,advance} from './table.mjs';
import {startSeating,progressSeating,pickSeat,discardAction} from './room-controls.mjs';
function table(){
 const g=room('host','房主');g.ownerToken='host';g.players.push({name:'客人',token:'guest'});g.watchers=[{seat:1}];return g;
}
test('seating hides the shuffle, rejects a contested card, and seats A through ten counterclockwise',()=>{
 const g=table();startSeating(g,100);
 const s=g.seating,open=s.opens,id=s.id;
 assert.deepEqual(view(g,1).seating.cards,Array(5).fill(null));assert.equal(view(g,1).seating.deck,undefined);
 assert.throws(()=>pickSeat(g,1,{id,slot:1},open-1));
 pickSeat(g,1,{id,slot:1},open);assert.throws(()=>pickSeat(g,0,{id,slot:1},open));assert.throws(()=>pickSeat(g,1,{id,slot:2},open));
 pickSeat(g,0,{id,slot:3},open);progressSeating(g,open);
 const old=g.players.slice();assert.equal(view(g,1).seating.cards.filter(Boolean).length,5);
 progressSeating(g,s.ends);assert.equal(g.phase,'draw');
 assert.deepEqual([0,4,3,2,1].map(j=>s.deck[s.picks.indexOf(old.indexOf(g.players[j]))]),[12,11,10,9,8]);
 assert.equal(g.players[g.watchers[0].seat].token,'guest');
 g.phase='done';g.result={nd:2};act(g,g.players.findIndex(p=>p.token==='host'),{type:'again'});assert.equal(g.round,2);
});
test('discard votes require unanimity and resume the same clock after rejection',()=>{
 const g=table();assert.throws(()=>discardAction(g,0,{type:'discard',mode:'redeal'},0));
 g.phase='bid';g.bidUntil=7100;
 discardAction(g,1,{type:'discard',mode:'reset'},100);
 assert.equal(tick(g,9000),false);advance(g);
 const id=g.discard.id;assert.throws(()=>discardAction(g,1,{type:'discardVote',id,yes:true},200));
 assert.throws(()=>discardAction(g,0,{type:'discardVote',id:'stale',yes:true},200));
 discardAction(g,0,{type:'discardVote',id,yes:false},4100);
 assert.equal(g.chat.at(-1).text,'房主 不同意扔牌（从头开始）');assert.equal(g.bidUntil,11100);assert.equal(g.phase,'bid');
});
test('redeal restores starting levels; early settlement ignores unfinished trick and kitty; reset retains members',()=>{
 const g=table();act(g,0,{type:'start'});
 const apply=mode=>{discardAction(g,0,{type:'discard',mode},10);discardAction(g,1,{type:'discardVote',id:g.discard.id,yes:true},20)};
 g.dealer=1;g.levels[1]=1;apply('redeal');assert.equal(g.round,1);assert.deepEqual(g.levels,[0,0,0,0,0]);assert.equal(g.dealer,0);
 Object.assign(g,{phase:'play',scores:[0,230,0,0,0],pen:[10,0,0,0,0],kitty:[11,11,11,11,11],win:1,trick:[{i:1,cards:[11]}]});
 apply('settle');assert.equal(g.result.score,240);assert.equal(g.result.bottom,0);assert.equal(g.result.up,1);assert.equal(g.result.nd,1);
 assert.throws(()=>apply('settle'));apply('reset');assert.equal(g.phase,'lobby');assert.equal(g.round,0);assert.deepEqual(g.levels,[0,0,0,0,0]);assert.equal(g.ownerToken,'host');assert.equal(g.players[1].token,'guest');
});

test('seating assigns remaining cards at five seconds and retains a manual selection',()=>{
 const g=table();startSeating(g,500);const s=g.seating;
 pickSeat(g,1,{id:s.id,slot:2},s.opens);
 assert.equal(progressSeating(g,s.opens+4999),false);
 assert.throws(()=>pickSeat(g,0,{id:s.id,slot:0},s.opens+5000));
 assert(progressSeating(g,s.opens+5000));assert.equal(s.picks[2],1);assert.equal(new Set(s.picks).size,5);
});
test('solo discard reset deals immediately and preserves local speed and policy',()=>{
 const g=room('solo','玩家');Object.assign(g,{solo:true,soloFast:true,trainingPolicy:{test:1}});
 act(g,0,{type:'start'});g.levels[0]=12;
 discardAction(g,0,{type:'discard',mode:'reset'},100);
 assert.equal(g.solo,true);assert.equal(g.soloFast,true);assert.equal(g.phase,'draw');assert.equal(g.round,1);
 assert.deepEqual(g.levels,[0,0,0,0,0]);assert.equal(g.trainingPolicy.test,1);
});
