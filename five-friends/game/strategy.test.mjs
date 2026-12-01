import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseCall,chooseBid,choosePlay,observePlay} from './strategy.mjs';
import {whole,strength,beats} from './rules.mjs';
import {passiveFriend,activeFriendScore} from './rescue.mjs';
import {checkpoint,handleUndo} from './undo.mjs';

// Spades, hearts, clubs, diamonds. The level is 2 and hearts are trump.
const table=()=>({trump:1,level:0,dealer:0,friend:2,call:12,kitty:[],trick:[],playStep:4});
function following(plays,seats){
 const g=table();
 g.trick=plays.map((cards,j)=>({i:seats[j],cards}));
 g.parts=[whole(plays[0],g)];
 g.win=seats[0];g.best=strength(plays[0],g.parts,g);
 for(const p of g.trick.slice(1)){
   const q=strength(p.cards,g.parts,g);
   if(beats(q,g.best)){g.best=q;g.win=p.i}
 }
 return g;
}
test('bid the longer eligible suit even with fewer level cards; wait early with a short suit',()=>{
 const g={phase:'draw',level:12};
 assert.deepEqual(chooseBid([12,12,25,13,14,15,16,17,18,19],g,1),{type:'bid',s:1,n:1});
 assert.deepEqual(chooseBid([12,13,14,15,16,17,18,19],g,1),{type:'pass'});
});
test('discard on an enemy ruff with spare side cards, keeping trump and points',()=>{
 const g=following([[38],[53],[27],[30]],[0,4,3,2]);g.friend=4;
 assert.deepEqual(choosePlay([14,52,8,40,9,9],g,1),[40]);
});
test('follow a partial suit and pad with a non-scoring singleton',()=>{
 const g=following([[38,38]],[2]);
 assert.deepEqual(choosePlay([27,13,53,40,8,9,9],g,1),[27,40]);
});
test('feed a winning ally rather than spending a trump, ruff the same pot for the opposition',()=>{
 const g=following([[38],[29],[34],[37]],[2,1,0,4]);
 const hand=[8,3,40,53,53];
 assert.deepEqual(choosePlay(hand,g,3),[53]);
 g.friend=3;g.dealer=2;
 assert.deepEqual(choosePlay(hand,g,3),[8]);
});
test('a short suit with one or three called aces can accept the dealer’s rescue',()=>{
 const g=following([[8]],[0]);g.friend=null;g.scores=[80,0,0,0,0];
 assert.deepEqual(choosePlay([12,1,5,6,14,41],g,4),[12]);
 assert.deepEqual(choosePlay([12,12,12,1,5,6,14,41],g,4),[12]);
});
test('send points into an ally void and change suit if the opponent can ruff',()=>{
 const g=table(),hand=[8,44,46,47,14];
 g.observed={voids:[0,0,1,0,0],seen:[]};
 assert.deepEqual(choosePlay(hand,g,0),[8]);
 g.observed.voids=[0,1,0,0,0];
 assert.notDeepEqual(choosePlay(hand,g,0),[8]);
});
test('publicly exhausted higher cards promote a low side card',()=>{
 const g=table(),hand=[5,45];g.call=51;
 assert.deepEqual(choosePlay(hand,g,0),[45]);
 g.observed={voids:[],seen:Array(54).fill(0)};
 for(let c=6;c<=12;c++)g.observed.seen[c]=5;
 assert.deepEqual(choosePlay(hand,g,0),[5]);
});
test('a failed composite ruff keeps trump despite having enough trump cards by count',()=>{
 const g=table();g.trick=[{i:0,cards:[37,37,38]}];g.win=0;g.parts=[[37,37],[38]].map(c=>whole(c,g));g.best=strength([37,37,38],g.parts,g);
 const hand=[53,52,14,40,43,46,8];
 assert.ok(choosePlay(hand,g,1).every(c=>![53,52,14].includes(c)));
});
test('undo rolls back the observed void and public card counts',()=>{
 const g=table();g.players=Array.from({length:5},()=>({bot:true}));
 observePlay(g,0,[38]);g.trick=[{i:0,cards:[38]}];
 const old=checkpoint(g);observePlay(g,4,[8]);
 assert.equal(g.observed.voids[4],1<<2);
 g.previousTurns={4:old};handleUndo(g,4,{type:'undo'});
 assert.equal(g.observed.voids[4],0);assert.equal(g.observed.seen[8],0);
});
test('probe with a winning king before revealing, even on the first lead',()=>{
 const g=following([[8]],[0]);g.friend=null;
 assert.deepEqual(choosePlay([12,12,11,4],g,4),[11]);
 const overKing=following([[8],[11]],[0,4]);overKing.friend=null;overKing.scores=[80,0,0,0,0];
 assert.deepEqual(choosePlay([12,11,4],overKing,3),[12]);
 const ruffed=following([[8],[53]],[0,4]);ruffed.friend=null;
 assert.deepEqual(choosePlay([12,4],ruffed,3),[4]);
});
test('side ace or king on ace level is led before an exposed top card',()=>{
 for(const level of [0,12]){
   const g={...table(),level},top=level===12?11:12;
   g.observed={seen:[],voids:[0,1,0,0,0]};
   assert.deepEqual(choosePlay([top,26+top],g,0),[26+top]);
 }
});

test('ruff only when a remaining enemy is marked void over a winning ally',()=>{
 const g=following([[38]],[2]),hand=[40,14,21,8];
 assert.ok(![14,21].includes(choosePlay(hand,g,0)[0]));
 g.observed={voids:[0,0,0,0,4]};
 assert.deepEqual(choosePlay(hand,g,0),[21]);
});
test('cash the master ace or quad before offering a known ally void',()=>{
 const g={...table(),observed:{voids:[0,0,4,0,0]}};
 assert.deepEqual(choosePlay([12,27,14],g,0),[12]);
 assert.deepEqual(choosePlay([12,12,12,12,27,14],g,0),[12,12,12,12]);
});

test('computer counterbid requires over 30 percent of held cards or over twelve suited cards',()=>{
 const game={phase:'bid',level:12,bid:{i:0,s:1,n:1}};
 function hand(size,suited){
   return [12,12,...Array.from({length:suited-2},(_,i)=>i%12),
     ...Array.from({length:size-suited},(_,i)=>26+i%12)];
 }
 for(const phase of ['bid','draw']){
   const state={...game,phase};
   const propose=(size,suited)=>chooseBid(hand(size,suited),state,1).type;
   // The existing draw-phase short-suit preference also applies; distribute
   // other cards across suits so it does not mask the absolute-count case.
   const balanced=(size,suited)=>hand(size,suited).map((c,i)=>i<suited?c:13*(1+(i-suited)%3)+(i%12));
   const bid=(size,suited)=>chooseBid(balanced(size,suited),state,1).type;
   assert.equal(propose(40,12),'pass');
   assert.equal(bid(40,12),'pass');
   assert.equal(bid(20,6),'pass');
   assert.equal(bid(20,7),'bid');
   assert.equal(bid(49,13),'bid');
   assert.equal(chooseBid(balanced(40,12),{...state,bid:null},1).type,'bid');
   assert.equal(chooseBid(balanced(40,12),{...state,bid:{s:0,n:1,i:1}},1).type,'bid');
 }
});

test('dealer calls the weaker signal suit and cashes outside ace before asking',()=>{
 const g={...table(),friend:null,phase:'play'};
 const h=[8,2,38,38,36,35,32,51,49,48,47];
 assert.equal(chooseCall(h,g),0);
 assert.ok(choosePlay(h,g,0).includes(38)||choosePlay(h,g,0).includes(51));
 assert.deepEqual(choosePlay([8,2,28],g,0),[8]);
});
test('an early discard keeps the called card and a short called suit quietly feeds a safe dealer',()=>{
 const g={...following([[38],[29],[27],[30]],[0,4,3,2]),phase:'play',friend:null};
 assert.deepEqual(choosePlay([12,8,40,14],g,1),[8]);
 assert.deepEqual(choosePlay([12,12,8,40,14],g,1),[8]);
 assert.notDeepEqual(choosePlay([12,1,2,4,6,40,14],g,1),[12]);
});
test('ruff a vulnerable allied lead with an enemy behind; feed when higher cards are gone',()=>{
 const g={...following([[28]],[2]),dealer:0,friend:2,phase:'play',playStep:4};
 const hand=[40,14,8];g.observed={seen:Array(54).fill(0),voids:[]};
 assert.deepEqual(choosePlay(hand,g,0),[14]);
 for(let c=29;c<=38;c++)g.observed.seen[c]=5;
 assert.deepEqual(choosePlay(hand,g,0),[8]);
});

test('passive thresholds count effective side cards and non-overlapping pairs',()=>{
 const g=table();
 const cases=[
   [[12,1,2,3,4,5,6],true],[[12,1,2,3,4,5,6,7],false],
   [[12,12,2,2,3,3,4,5,6],true],[[12,12,2,2,3,3,4,5,6,7],false],
   [[12,12,2,2,3,4,5,6,7,8],true],
   [[12,12,12,1,1,1,1,2,3,4,5,6],true],[[12,12,12,1,1,1,1,2,3,4,5,6,7],false],
   [[12,12,12,1,1,2,3,4,5,6,7,8,9],true],
   [[12,12,12,12,1],true]
 ];
 for(const [hand,expected] of cases)assert.equal(passiveFriend([...hand,0,13,53],g),expected);
});
test('opening rescue at 53 cards respects the partner evaluation on ordinary and ace levels',()=>{
 for(const level of [0,12]){
   const g=following([[8]],[0]);Object.assign(g,{phase:'play',friend:null,scores:[80,0,0,0,0],level,call:level===12?11:12});
   const hand=[g.call,g.call,1,...Array.from({length:50},(_,i)=>13+i%39)];
   g.parts=[whole([8],g)];g.best=strength([8],g.parts,g);
   assert.equal(passiveFriend(hand,g),true);
   assert.deepEqual(choosePlay(hand,g,4),choosePlay(hand,{...g,friend:4},4));
   assert.deepEqual(choosePlay([g.call,14],g,4),[g.call]);
 }
});
test('secured dealer points can make the holder lead the called ace voluntarily',()=>{
 const g={...table(),friend:null,scores:[0,0,0,0,0]};
 assert.deepEqual(choosePlay([12,1],g,4),[1]);
 g.scores[0]=115;
 assert.deepEqual(choosePlay([12,1],g,4),[1]);
 g.scores[0]=120;
 assert.deepEqual(choosePlay([12,1],g,4),[12]);
});

test('winning and discarding the called card have separate inclusive thresholds',()=>{
 const g={...following([[8]],[3]),friend:null,scores:[115,0,0,0,0],phase:'play'};
 assert.deepEqual(choosePlay([12,1],g,2),[1]);
 g.scores[0]=120;
 assert.deepEqual(choosePlay([12,1],g,2),[12]);
 const lost={...following([[8],[53]],[3,2]),friend:null,scores:[175,0,0,0,0],phase:'play'};
 assert.deepEqual(choosePlay([12,1],lost,1),[1]);
 assert.deepEqual(choosePlay([12,14],lost,1),[12]);
 assert.ok(activeFriendScore(lost,false)<0);
 lost.scores[0]=180;
 assert.equal(activeFriendScore(lost,false),0);
});

test('only the called ace is kept off the dealer’s winning kings, including above 180',()=>{
 const g={...following([[11,11]],[0]),phase:'play',friend:null,scores:[210,0,0,0,0]};
 const hand=[12,12,3,3,14];
 assert.deepEqual(choosePlay(hand,g,4),[3,3]);
 assert.deepEqual(choosePlay([12,12,3,4],g,4),[12,12]);
 g.call=38;
 assert.deepEqual(choosePlay([...hand,38],g,4),[3,3]); // passive friend feeds the dealer
 assert.deepEqual(choosePlay(hand,g,4),[12,12]); // without the called ace the dealer is an enemy
});
test('weak dealer rescue waits unless the last seat can recover the pot from an opponent',()=>{
 const hand=[12,1,14];
 const g={...following([[8],[11]],[0,4]),phase:'play',friend:null,scores:[75,0,0,0,0]};
 assert.notDeepEqual(choosePlay(hand,g,3),[12]);
 g.scores[0]=80;
 assert.deepEqual(choosePlay(hand,g,3),[12]);
 const last={...following([[8],[11],[1],[2]],[0,4,3,2]),phase:'play',friend:null,scores:[75,0,0,0,0]};
 assert.deepEqual(choosePlay(hand,last,1),[12]);
 const safe={...following([[8],[1],[2],[3]],[0,4,3,2]),phase:'play',friend:null,scores:[190,0,0,0,0]};
 assert.notDeepEqual(choosePlay(hand,safe,1),[12]);
});

test('a voluntary discard at 180 can preserve an outside pair on a safe dealer trick',()=>{
 const g={...following([[53]],[0]),friend:null,phase:'play',scores:[175,0,0,0,0]};
 const hand=[12,38,38];
 assert.deepEqual(choosePlay(hand,g,4),[38]);
 g.scores[0]=180;
 assert.deepEqual(choosePlay(hand,g,4),[12]);
});

test('last-seat rescue below 80 still requires the passive suit thresholds',()=>{
 const g={...following([[8],[11],[1],[2]],[0,4,3,2]),phase:'play',friend:null,scores:[75,0,0,0,0]};
 const longSuit=[12,1,2,3,4,5,6,7];
 assert.equal(passiveFriend(longSuit,g),false);
 assert.notDeepEqual(choosePlay(longSuit,g,1),[12]);
 const shortSuit=longSuit.slice(0,-1);
 assert.equal(passiveFriend(shortSuit,g),true);
 assert.deepEqual(choosePlay(shortSuit,g,1),[12]);
});

test('remember compulsory triples and tractors by seat, lane and run length',()=>{
 const g=following([[2,2,3,3,4,4]],[0]);
 observePlay(g,3,[5,5,6,6,9,9]);
 assert.equal(g.observed.runsMissing[3][0][2],3);
 assert.equal(g.observed.noPairs?.[3],undefined);
 g.parts=[whole([14,14,14],g)];g.trick=[{i:0,cards:g.parts[0].cards}];
 observePlay(g,3,[16,16,19]);
 assert.equal(g.observed.limits[3][17],2);
 assert.equal(g.observed.limits[3][16],0);
 g.parts=[whole([4,4],g)];g.trick=[{i:0,cards:[4,4]}];
 observePlay(g,4,[14,18]);
 assert.ok(g.observed.voids[4]&1);
 assert.equal(g.observed.noPairs?.[4],undefined);
});
test('a void enemy without trump pairs cannot cut a pair, but can still cut a single',()=>{
 const g=table();
 g.observed={voids:[0,1,0,1,1],noPairs:[0,16,0,16,16],seen:[]};
 assert.deepEqual(choosePlay([2,2,12,45],g,0),[2,2]);
});
test('after cashing, offer points for a friendly ruff before an exposed single',()=>{
 const g=table();g.observed={voids:[0,0,4,0,0],seen:[]};
 assert.deepEqual(choosePlay([11,34,15],g,0),[34]);
});
test('missing a long tractor still allows a shorter one and a higher-width substitute',async()=>{
 const {possibleCover}=await import('./hand-knowledge.mjs');
 const g=table(),memory={runsMissing:{1:{4:{2:3}}}};
 const caps=[2,2,2];
 assert.equal(possibleCover(caps,whole([2,2,3,3,4,4],g),-1,memory,1,4),false);
 assert.equal(possibleCover(caps,whole([2,2,3,3],g),-1,memory,1,4),true);
 assert.equal(possibleCover([4],whole([10,10,11,11],g),12,memory,1,4),true);
});

test('disconnected KK JJ deny adjacent pairs only under a compulsory tractor obligation',()=>{
 const g=following([[1,1,2,2]],[0]);
 observePlay(g,4,[11,11,9,9]);
 for(const id of [12,10,8])assert.equal(g.observed.limits[4][id],1);
 assert.equal(g.observed.playedBySeat[4][11],2);
 assert.equal(g.observed.limits[4][7],undefined);
 const voluntary=table();observePlay(voluntary,4,[11,11,9,9]);
 assert.equal(voluntary.observed.limits,undefined);
});
test('on a longer tractor, a legal shorter run does not imply its neighbours are missing',()=>{
 const g=following([[1,1,2,2,3,3]],[0]);
 observePlay(g,4,[11,11,10,10,6,6]);
 assert.equal(g.observed.limits[4][9],1); // J would complete Q-K
 assert.equal(g.observed.limits[4][5],undefined); // two separate runs are possible
});
test('opening uses top sides, then classified controls, then a scoring handoff or rescue before gambling',()=>{
 const g=table(),gamble=[2,2,3,3];g.observed={voids:[0,0,4,0,0]};
 assert.deepEqual(choosePlay([12,10,10,9,9,34,...gamble],g,0),[12]);
 assert.deepEqual(choosePlay([10,10,9,9,34,...gamble],g,0).sort((a,b)=>a-b),[9,9,10,10]);
 assert.deepEqual(choosePlay([34,...gamble],g,0),[34]);
 assert.deepEqual(choosePlay([31,...gamble],g,0).length,4);
 const solo={...table(),friend:null};
 assert.deepEqual(choosePlay([8,28,28,29,29],solo,0),[8]);
});
test('choose a scoring ruff when alone, strongest against an enemy behind, cheapest over the front',()=>{
 const g=following([[8]],[1]),h=[14,16,24,53,40];g.playStep=4;
 assert.deepEqual(choosePlay(h,g,0),[24]);
 g.observed={voids:[0,0,0,0,1]};assert.deepEqual(choosePlay(h,g,0),[53]);
 const front=following([[8],[14],[15]],[3,2,1]);front.observed={voids:[0,1,1,0,0]};
 assert.deepEqual(choosePlay(h,front,0),[16]);
});
test('second tractor uses public leads of the same effective lane, including after undo snapshots',async()=>{
 const {leadClass}=await import('./tactics.mjs');
 const g=table(),p=whole([2,2,3,3],g);
 assert.equal(leadClass(p,g,false,false),'赌牌');
 g.parts=[p];observePlay(g,1,p.cards);
 assert.equal(leadClass(p,g,false,false),'相对大');
 assert.equal(leadClass(whole([28,28,29,29],g),g,false,false),'赌牌');
 for(const cards of [[52,52,53,53],[13,13,52,52],[0,0,13,13]])
   assert.equal(leadClass(whole(cards,g),g,false,false),'相对大');
});

test('unknown friend is asymmetric, and either revealed camp shares the same relations',async()=>{
 const {allyOf,seesDealerAsAlly}=await import('./tactics.mjs');
 const g={...table(),friend:null};
 for(const [seat,hand,expected] of [[0,[12],[0]],[1,[12,1],[0,1]],[1,[1,3],[1]]]){
   const passive=seesDealerAsAlly(hand,g,seat,null);
   assert.deepEqual([0,1,2,3,4].filter(j=>allyOf(g,seat,j,null,passive)),expected);
 }
 assert.deepEqual([0,1,2,3,4].filter(j=>allyOf(g,2,j,2,false)),[0,2]);
 assert.deepEqual([0,1,2,3,4].filter(j=>allyOf(g,1,j,2,false)),[1,3,4]);
});

test('an unanswered rescue releases the next lead even if the dealer won the signal trick',()=>{
 const g={...table(),friend:null,phase:'play'};
 const gamble=[28,28,29,29],h=[8,...gamble];
 assert.deepEqual(choosePlay(h,g,0),[8]);
 g.trick=[{i:0,cards:[3]},{i:4,cards:[1]},{i:3,cards:[2]},{i:2,cards:[4]}];
 observePlay(g,1,[6]);
 assert.equal(g.observed.unansweredRescue,true);
 g.trick=[];assert.deepEqual(choosePlay(h,g,0),gamble);
 const other={...g,observed:null,trick:[{i:4,cards:[3]},{i:3,cards:[1]},{i:2,cards:[2]},{i:1,cards:[4]}]};
 observePlay(other,0,[8]);assert.equal(other.observed.unansweredRescue,undefined);
});
test('single big joker is saved through 15 public trumps, eligible at 16, and can finish a hand',()=>{
 const g=table();g.observed={seen:Array(54).fill(0),voids:[]};
 for(const c of [13,14,15])g.observed.seen[c]=5;
 g.observed.seen[8]=5; // side cards do not count
 assert.deepEqual(choosePlay([53,1],g,0),[1]);
 assert.deepEqual(choosePlay([53],g,0),[53]);
 assert.deepEqual(choosePlay([53,53,1],g,0),[53,53]);
 g.observed.seen[0]=1; // off-suit level card is trump
 assert.deepEqual(choosePlay([53,1],g,0),[53]);
});
test('called-suit kings cash after a safe side ace, one at a time',()=>{
 const g={...table(),friend:null};
 assert.deepEqual(choosePlay([11,11,38,2,2,3,3],g,0),[38]);
 assert.deepEqual(choosePlay([11,11,2,2,3,3],g,0),[11]);
 const aceLevel={...g,level:12,call:11,scores:[0,0,0,0,0]};
 assert.deepEqual(choosePlay([11,2],aceLevel,4),[2]);
});

test('before revelation probe singly even from triples and connected pairs on ordinary and ace levels',()=>{
 for(const [level,call,probe] of [[0,12,11],[12,11,10]]){
   const g={...table(),level,call,friend:null};
   const hand=[probe,probe,probe,probe-1,probe-1];
   for(const seat of [0,3]){
     assert.deepEqual(choosePlay(hand,g,seat),[probe]);
     assert.deepEqual(choosePlay(hand.slice(1),g,seat),[probe]);
   }
   assert.ok(choosePlay(hand,{...g,friend:2},0).length>1);
 }
});
test('dealer prefers a weak short side over a stronger side with a rescue signal',()=>{
 const g=table();
 assert.equal(chooseCall([1,2,28,28,29,29,34,45,47,49,51],g),0);
});
