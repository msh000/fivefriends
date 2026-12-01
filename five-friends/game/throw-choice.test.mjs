import test from 'node:test';
import assert from 'node:assert/strict';
import {room,act,view} from './table.mjs';
import {throwLayouts,throwPlan,whole,follow,ruffSeats} from './rules.mjs';
import {playHints} from './hints.mjs';

const base={level:0,trump:1},ace=[12,12,12,11,11];
function table(first=ace){
 const g=room('test','庄');act(g,0,{type:'start'});
 Object.assign(g,base,{phase:'play',turn:0,call:38,hands:[first.slice(),[26],[27],[28],[3,3,3,6,6,7,7,9]],trick:[]});
 return g;
}
function play(g,cards,throwChoices){
 act(g,0,{type:'play',cards,confirmThrow:true,throwChoices});
}
test('AAAKK layouts impose different obligations and all hints follow the chosen layout',()=>{
 for(const choice of [0,1]){
   const g=table();play(g,ace,[choice]);
   assert.deepEqual(g.trick[0].groups,choice?[[12],[12,12,11,11]]:[[12,12,12],[11,11]]);
   const hand=g.hands[4],valid=choice?[6,6,7,7,9]:[3,3,3,6,6],invalid=choice?[3,3,3,6,6]:[6,6,7,7,9];
   assert.throws(()=>follow(hand,g.parts,g,invalid));follow(hand,g.parts,g,valid);
   const hints=[...playHints(view(g,4))];assert.ok(hints.length);
   for(const cards of hints)follow(hand,g.parts,g,cards);
   act(g,4,{type:'play',cards:valid});
   assert.deepEqual(g.trick[1].groups.map(x=>x.length),choice?[1,4]:[3,2]);
   assert.equal(view(g,1).trick[0].groups.length,2);
 }
});
test('throw failure is evaluated against the declared single, not a triple',()=>{
 const cards=[8,8,8,7,7];
 for(const choice of [0,1]){
   const g=table(cards);g.hands[4]=[12];
   play(g,cards,[choice]);
   assert.deepEqual(g.trick[0].cards,choice?[8]:cards);
   assert.equal(g.pen[0],choice?10:0);
   if(choice)assert.deepEqual(g.throwFailure.originalGroups,[[8],[8,8,7,7]]);
 }
});
test('each disjoint ambiguity must be answered and shared pairs cannot be used twice',()=>{
 const cards=[...ace,6,6,6,5,5],g=table(cards);
 for(const invalid of [[],[1],[0,3],[1,0,0]])assert.throws(()=>play(g,cards,invalid));
 assert.deepEqual(g.hands[0],cards);assert.equal(g.trick.length,0);
 assert.deepEqual(throwPlan(cards,g,[1,0]).groups,[[12],[12,12,11,11],[6,6,6],[5,5]]);
 const shared=[12,12,12,11,11,10,10,10];
 assert.deepEqual(throwPlan(shared,g,[2,1]).groups,[[12,12,12],[10],[10,10,11,11]]);
 assert.deepEqual(throwPlan([12,12,12,10,10],base,[]).options,undefined);
 assert.ok(throwPlan([12,12,12,10,10],{...base,level:11},[]).options);
 assert.ok(whole([12,12,12,11,11,11],base));assert.equal(throwPlan([12,12,12,11,11,11],base).options,undefined);
});

test('previous trick uses the declared modules to identify a ruff',()=>{
 const trumpTriplePair=[16,16,16,20,20],plays=[{i:0,cards:ace,groups:[[12,12,12],[11,11]]},{i:4,cards:trumpTriplePair}];
 assert.ok(ruffSeats(plays,base).has(4));
 plays[0].groups=[[12],[12,12,11,11]];
 assert.equal(ruffSeats(plays,base).size,0);
});

test('K QQ JJ TT 999 888 keeps adjacent pair and triple runs whole',()=>{
 const pairRun=[10,10,9,9,8,8],tripleRun=[7,7,7,6,6,6];
 const groups=[[11],pairRun,tripleRun],cards=groups.flat(),g=table(cards);
 const plan=throwPlan(cards,g);
 const choice=plan.runStart;
 assert.deepEqual(plan.options[choice],[pairRun,tripleRun]);
 assert.deepEqual(throwPlan(cards.toReversed(),g,[choice]).groups,groups);
 g.hands[4]=[26];play(g,cards,[choice]);
 assert.deepEqual(g.trick[0].groups,groups);assert.equal(g.pen[0],0);
 const hand=[1,1,1,2,2,2,3,3,4,4,5,5,9,11];
 const seat={...view(g,4),hand};
 const hint=playHints(seat).next().value;
 assert.equal(hint.length,13);follow(hand,g.parts,g,hint);
 assert.throws(()=>follow(hand,g.parts,g,hand.slice(1)));
 const failed=table(cards);failed.hands[4]=[12];play(failed,cards,[choice]);
 assert.equal(failed.pen[0],10);assert.deepEqual(failed.trick[0].cards,[11]);
 assert.deepEqual(failed.throwFailure.originalGroups,groups);
});

test('explicit partitions work for every placement of the triple among consecutive pairs',()=>{
 for(const cards of [[12,12,11,11,11,10,10],[12,12,12,11,11,10,10]]){
   const triple=cards[2]===12?12:11;
   const aakkqq=[12,12,11,11,10,10];
   const alternatives=[[[triple],aakkqq],[[12,12,11,11],[triple],[10,10]],
     [...(triple===12?[[12,12,12]]:[[12,12],[11]]),[11,11,10,10]]];
   for(const groups of alternatives){
     const g=table(cards);g.hands[4]=[26];
     act(g,0,{type:'play',cards,confirmThrow:true,throwBlocks:groups});
     assert.deepEqual(g.trick[0].groups,groups);assert.deepEqual(g.pen,[0,0,0,0,0]);
     assert.deepEqual(g.parts.map(p=>p.len),groups.map(b=>b.length).sort((a,b)=>b-a));
   }
   for(const plan of throwLayouts(cards,base)){
     assert.deepEqual(plan.flat().sort(),cards.slice().sort());
     assert.ok(plan.every(block=>whole(block,base)));
   }
 }
});
test('explicit block validation rejects missing, reused and illegal cards before mutation',()=>{
 const cards=[12,12,11,11,11,10,10],g=table(cards);
 for(const groups of [[],[[12,12],[11,11,11]],[[12,12,12],[11,11],[10,10]],
   [[12],[12,11],[11,11],[10,10]],[[12,12,11,11,11],[10,10]],[[12,12],[],[11,11,11],[10,10]]]){
   assert.throws(()=>act(g,0,{type:'play',cards,throwBlocks:groups,confirmThrow:true}));
   assert.deepEqual(g.hands[0],cards);assert.deepEqual(g.trick,[]);assert.equal(g.pen[0],0);
 }
});
test('one hand can fail or succeed depending on whether K is declared alone',()=>{
 const cards=[12,12,11,11,11,10,10];
 for(const [groups,penalty] of [[[[12,12],[11,11,11],[10,10]],0],[[[12,12,11,11,10,10],[11]],10]]){
   const g=table(cards);g.hands[4]=[12];
   act(g,0,{type:'play',cards,throwBlocks:groups,confirmThrow:true});
   assert.equal(g.pen[0],penalty);
   if(penalty){assert.deepEqual(g.trick[0].cards,[11]);assert.deepEqual(g.throwFailure.originalGroups,groups)}
 }
});

test('the dialog offers two presets and accepts an unlisted custom layout',()=>{
 const cards=[12,12,11,11,11,10,10],g=table(cards);
 const presets=throwLayouts(cards,g);
 assert.equal(presets.length,2);
 const groups=[[12,12,11,11],[11],[10,10]];
 assert.ok(!presets.some(p=>JSON.stringify(p)===JSON.stringify(groups)));
 g.hands[4]=[26];act(g,0,{type:'play',cards,confirmThrow:true,throwBlocks:groups});
 assert.deepEqual(g.trick[0].groups,groups);
});
