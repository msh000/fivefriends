import test from 'node:test';
import assert from 'node:assert/strict';
import {whole,counts,follow,strength,beats,points} from './rules.mjs';
import {masterPlay,prepare,plan} from './master.mjs';
import {prior} from '../public/master-weights.mjs';
import {select,key} from './master-policy.mjs';
import {opening} from './selfplay.mjs';
import {endgameSearch} from './lookahead.mjs';

function example(hand,plays,extra={}){
 const trick=plays.map((cards,j)=>({i:(5-j)%5,cards}));
 const g={phase:'play',turn:(5-plays.length)%5,dealer:0,friend:null,call:25,
   level:3,trump:0,scores:[60,30,0,25,0],pen:[0,0,0,0,0],
   hands:[],trick,last:[],observed:{seen:counts(plays.flat()),voids:[0,0,0,0,0]},...extra};
 g.hands[g.turn]=hand;
 if(trick.length){
   g.parts=extra.parts??[whole(plays[0],g)];g.win=0;g.best=strength(plays[0],g.parts,g);
   for(const p of trick.slice(1)){
     const q=strength(p.cards,g.parts,g);
     if(beats(q,g.best)){g.best=q;g.win=p.i}
   }
 }
 return g;
}
// Deliberately favour a particular move to test the safety rules independently
// of the neural scores and random sampling availability in partial positions.
function prioritize(g,prefer){
 const e=prepare(g,prior),id=e.moves.findIndex(a=>key(a)===key(prefer));
 assert.notEqual(id,-1);const raw=e.moves.map((_,j)=>j===id?100:0);
 const p=plan(g,e,raw);return e.moves[select(p.scores,0)];
}
test('非必要垫叫牌不认友，普通同点异花 A 不受限',()=>{
 const g=example([25,51,28],[[52],[1],[2],[4]]);
 assert(!prioritize(g,[25]).includes(25));
 assert.deepEqual(prioritize(g,[51]),[51]);
 assert(!masterPlay(g).includes(25));
});
test('叫牌为 K 时也会保留，认友完成后恢复正常跟牌',()=>{
 const g=example([24,30],[[52],[1],[2],[4]],{level:12,call:24});
 assert.deepEqual(masterPlay(g),[30]);
 g.friend=1;assert.deepEqual(masterPlay(g),[24]);
});
test('必须跟单张或者对子时不能为了隐藏身份而违规',()=>{
 assert.deepEqual(masterPlay(example([25,4,5],[[13]])),[25]);
 assert.deepEqual(masterPlay(example([25,25,18,19,3],[[13,13]])),[25,25]);
});
test('同门 K 也能接牌时不用叫牌 A，最后一家不必反压庄家',()=>{
 assert.deepEqual(prioritize(example([25,24,17],[[21]],{scores:[190,0,0,0,0]}),[25]).includes(25),false);
 assert.deepEqual(prioritize(example([25,19,53],[[24],[13],[14],[17]],{scores:[190,0,0,0,0]}),[25]),[19]);
});
test('唯一能抢关键分的叫牌可以出，认友后闲家已达 240 分时避免自投',()=>{
 const g=example([25,13,53],[[21],[24],[14],[17]]);
 assert.deepEqual(prioritize(g,[25]),[25]);
 g.scores=[170,0,130,110,0];assert.deepEqual(prioritize(g,[25]),[13]);
});
test('明确末家时少给对手分，尽量把分交给已确定的队友',()=>{
 const g=example([3,4,9,19],[[53],[1],[5],[6]],{friend:2});
 assert.equal(points(masterPlay(g)[0]),0);
 g.friend=1;assert.equal(points(masterPlay(g)[0]),5);
});
test('复盘中的 88 跟牌遗漏已补齐，可以跟 6 和 J 保分',()=>{
 const g=example([3,4,9,17,34,38,46,53],[[6,6],[1,1],[2,4],[9,45]],{trump:1,level:12,friend:4,call:11});
 const e=prepare(g,prior);
 assert.deepEqual(e.moves.map(key).sort(),['3,4','3,9','4,9']);
 assert.equal(key(masterPlay(g)),'4,9');
});
test('对方还有后手，残局可用大王确保牌权',()=>{
 const g=example([25,38,41,43,48,49,50,53],[[11],[7]],{trump:3,level:12,friend:1,call:11});
 assert.deepEqual(prioritize(g,[50]),[53]);
});
test('能被已知断门对手毙掉的拖拉机应降分，同分优先安全领出',()=>{
 const g=example([13,13,14,14,38,40,53],[],{turn:1,friend:2});
 g.observed.voids[0]=2;
 const e=prepare(g,prior);const j=e.moves.findIndex(a=>a.length===4),k=e.moves.findIndex(a=>key(a)==='38');
 const p=plan(g,e,e.moves.map((_,i)=>i===j||i===k?0:-30));
 assert(p.scores[j]<p.scores[k]);
});
test('复杂甩牌候选须通过跟牌判定，不能缺张、超张或随意认友',()=>{
 const g=example([14,14,18,18,19,21,25,3,5],[[13,13,17]],{parts:[whole([13,13],{}),whole([17],{})]});

 const e=prepare(g,prior);
 assert(e.moves.length>=4);
 for(const cards of e.moves)assert.doesNotThrow(()=>follow(e.s.hand,g.parts,g,cards));
 assert(!masterPlay(g).includes(25));
});
test('残局只使用已知牌，样本可重复，推演不修改牌桌',()=>{
 const g=opening(129);const i=g.turn;
 g.hands=g.hands.map(h=>h.slice(0,6));
 g.observed={seen:counts(Array.from({length:54},(_,c)=>Array(5-counts([...g.hands.flat(),...g.kitty])[c]).fill(c)).flat()),voids:[0,0,0,0,0]};
 g.shownBids={};g.friend=(i+1)%5;
 const hand=g.hands[i];const table={...g,hands:undefined};
 const opts=hand.slice(0,2).map((c,intent)=>({cards:[c],score:0,intent}));
 const snap=structuredClone(table);
 const a=endgameSearch(hand,table,i,opts);
 assert.equal(a.depth,4);assert.equal(a.samples,8);
 assert.deepEqual(a,endgameSearch(hand,table,i,opts));assert.deepEqual(table,snap);
});

