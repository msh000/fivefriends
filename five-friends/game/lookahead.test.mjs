import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleHands,randomSource,selectBySimulation} from './lookahead.mjs';
import {counts,lane} from './rules.mjs';

test('sample uses public seat constraints, bid lower bounds and hidden bottom',()=>{
 const seat=0,hand=[0,1,2,3,4],g={dealer:1,level:12,trump:1,trick:[],shownBids:{2:{n:2,s:0}},
   observed:{bidRemaining:[0,0,2,0,0],seen:Array(54).fill(5),voids:[0,0,0,1,0],noPairs:[0,0,0,0,1]}};
 // Five seats with five cards each and five unknown bottom cards.
 for(const c of [...hand,12,12,...Array.from({length:23},(_,i)=>i+15)])g.observed.seen[c]--;
 Object.defineProperties(g,{kitty:{get(){throw Error('hidden bottom')}},hands:{get(){throw Error('hidden hands')}}});
 const random=randomSource(706);
 for(let j=0;j<12;j++){
   const w=sampleHands(hand,g,seat,random);assert.ok(w);
   assert.deepEqual(w.map(h=>h.length),[5,5,5,5,5,5]);
   assert.ok(w[2].filter(c=>c===12).length>=2);
   assert.ok(w[3].every(c=>lane(c,g)!==0));
   assert.deepEqual(counts(w.flat()).map((n,c)=>n+g.observed.seen[c]),Array(54).fill(5));
 }
});

test('a retained pair prohibition prevents assigning a pair to that seat',()=>{
 const hand=[29,30,31,32],g={phase:'play',dealer:1,friend:3,level:12,trump:1,call:11,trick:[],
   observed:{seen:Array(54).fill(5),noPairs:[0,0,1,0,0]}};
 for(const c of [...hand,0,0,0,0,1,1,1,1,...Array.from({length:13},(_,i)=>i+13)])g.observed.seen[c]--;
 for(let j=0;j<20;j++){
   const w=sampleHands(hand,g,0,randomSource(j+1));
   if(w)assert.ok(counts(w[2]).slice(0,2).every(n=>n<2));
 }
 let report;const play=selectBySimulation(hand,g,0,[{cards:[29],score:3},{cards:[30],score:2}],.5,r=>report=r);
 assert.ok(hand.includes(play[0]));assert.ok(report.samples>0);
 for(const option of report.options)assert.equal(option.wins.reduce((a,b)=>a+b),report.samples);
});
