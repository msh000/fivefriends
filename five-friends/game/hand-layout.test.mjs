import test from 'node:test';
import assert from 'node:assert/strict';
import {copies,handLanes} from '../app/hand-layout.mjs';
import {room,act,tick,view} from './table.mjs';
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
