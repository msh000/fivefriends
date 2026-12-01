import test from 'node:test';
import assert from 'node:assert/strict';
import {sortedPlay,pendingHintView} from '../app/play-selection.mjs';
import {playHints} from './hints.mjs';
import {whole,strength} from './rules.mjs';
test('played cards group equal ranks without changing recorded play',()=>{
 const c=[6,7,6,7];assert.deepEqual(sortedPlay(c,{level:12,trump:3}),[6,6,7,7]);assert.deepEqual(c,[6,7,6,7]);
});
test('preselection uses current lead until our play, then prepares the next trick',()=>{
 const g={phase:'play',i:2,trump:3,level:12,hand:[3,3,5,5],trick:[{i:0,cards:[1]}]};
 g.parts=[whole([1],g)];g.best=strength([1],g.parts,g);
 const hint=()=>playHints(pendingHintView(g)).next().value;
 assert.equal(hint().length,1);g.trick.push({i:2,cards:[2]});assert.equal(hint().length,2);
 g.phase='review';g.trick=[];assert.equal(hint().length,2);
});
