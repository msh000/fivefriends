import test from 'node:test';
import assert from 'node:assert/strict';
import {ruffSeats} from './rules.mjs';
import {ruffFrame,newRuff} from '../app/ruff-event.mjs';

const plays=[2,7,18,15,21].map((c,index)=>({i:[0,4,3,2,1][index],cards:[c]}));
function sample(n,replay=false){
 const g={round:1,i:0,trump:1,level:12,phase:n===5?'review':'play'};
 const cards=plays.slice(0,n),winner=[null,0,4,3,3,1][n];
 return [ruffFrame(g,cards,winner,30,replay),g,cards,ruffSeats(cards,g)];
}
const hit=(a,b)=>newRuff(sample(a)[0],...sample(b));
test('first ruff hits current lead, weaker trump does not counter',()=>{
 assert.equal(hit(1,2),null);
 assert.deepEqual(hit(2,3),{from:3,to:4,counter:false});
 assert.equal(hit(3,4),null);
});
test('fifth seat counter and batched network snapshot target the real leader',()=>{
 assert.deepEqual(hit(4,5),{from:1,to:3,counter:true});
 assert.deepEqual(hit(0,5),hit(4,5));
});
test('no duplicate on replay, restoration, undo, same snapshot or changed trick',()=>{
 assert.equal(newRuff(null,...sample(3)),null);
 assert.equal(newRuff(sample(2)[0],...sample(3,true)),null);
 assert.equal(hit(3,3),null);assert.equal(hit(3,2),null);
 assert.equal(newRuff({...sample(2)[0],key:'previous'},...sample(3)),null);
});
