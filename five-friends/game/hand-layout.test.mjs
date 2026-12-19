import test from 'node:test';
import assert from 'node:assert/strict';
import {copies,handGroups,handLanes,handLayout} from '../app/hand-layout.mjs';
import {lane} from './rules.mjs';
import {room,act,tick,view} from './table.mjs';
test('关怀模式53张以内不超过四行，拿底不强行挤牌',()=>{
 for(const width of [284,304,344,374,410,504,728,872]){
  for(let n=0;n<=62;n++){
   const cards=Array.from({length:n},(_,i)=>i);
   for(const sky of [false,true]){
    const rows=handLayout(cards,width,sky,true);
    if(n<=53)assert.ok(rows.length<=4);
    assert.deepEqual(rows.flatMap(r=>r.cards),cards);
    for(const row of rows){
     if(n>53)assert.equal(row.step,28);
     assert.equal(row.cardWidth,row.step+3);
     assert.ok(row.cardWidth+(row.cards.length-1)*row.step+6<=width);
    }
    if(width===374&&n===53)assert.deepEqual(rows.map(r=>r.cards.length),[14,14,14,11]);
    if(width===374&&n===58)assert.deepEqual(rows.map(r=>r.cards.length),[13,13,13,13,6]);
   }
  }
 }
});
test('两套主题：从53张逐次出牌，整组换行且不溢出',()=>{
 for(const width of [264,304,344,374,410,504,728,872])for(const sky of [false,true])for(const care of [false,true]){
  for(const sizes of [[1],[2],[3],[4],[5],[2,5,1,4,3]]){
   const cards=copies(Array.from({length:54},(_,i)=>Array(sizes[i%sizes.length]).fill(i)).flat().slice(0,53));
   let rows=[];
   while(cards.length){
    rows=handLayout(cards,width,sky,care,rows);
    assert.ok(rows.length<=(care?4:3));
    assert.deepEqual(rows.flatMap(r=>r.cards),cards);
    for(const [i,row] of rows.entries()){
     assert.ok(row.step>0&&row.step<=(care?28:22));
     assert.ok(row.cardWidth+(row.cards.length-1)*row.step+6<=width);
     if(i)assert.notEqual(rows[i-1].cards.at(-1).c,row.cards[0].c);
    }
    cards.splice(Math.floor(cards.length/3),1);
   }
  }
 }
});
test('紧凑模式行尾放不下下一整组时，不拆分也不跳过该组',()=>{
 const cards=copies([0,0,13,13,13,26,26,39]);
 const rows=handLayout(cards,93,true,true);
 assert.deepEqual(rows.map(r=>r.cards.length),[2,3,3]);
 const next=handLayout(cards.slice(1),93,true,true,rows);
 assert.deepEqual(next.slice(1),rows.slice(1));
 assert.equal(next[0].cards.length,1);
 const wider=handLayout(cards,121,true,true);
 assert.equal(handLayout(cards.slice(1),121,true,true,wider).length,2);
});
test('两套主题普通和关怀模式：紧凑与按花色都逐行补位且不拆对子',()=>{
 for(const sky of [false,true])for(const care of [false,true])for(const grouped of [false,true]){
  const width=care?121:sky?130:122; // four cards per row
  const cards=copies([0,1,2,3,4,4,5,6,7,8,9]);
  const rows=handLayout(cards,width,sky,care,[],grouped);
  const faces=rs=>rs.map(r=>r.cards.map(card=>card.c));
  assert.deepEqual(faces(rows),[[0,1,2,3],[4,4,5,6],[7,8,9]]);
  const one=handLayout(cards.slice(1),width,sky,care,rows,grouped);
  assert.deepEqual(faces(one),[[1,2,3],[4,4,5,6],[7,8,9]]);
  const two=handLayout(cards.slice(2),width,sky,care,one,grouped);
  assert.deepEqual(faces(two),[[2,3,4,4],[5,6,7,8],[9]]);
 }
});
test('53张满手出一张后不放宽牌距，末行向前补一张',()=>{
 const cards=copies(Array.from({length:53},(_,i)=>i));
 for(const care of [false,true]){
  const before=handLayout(cards,374,true,care);
  const after=handLayout(cards.slice(1),374,true,care,before);
  assert.equal(after[0].step,before[0].step);
  assert.equal(after[0].cards.length,before[0].cards.length);
  assert.equal(after.at(-1).cards.length,before.at(-1).cards.length-1);
 }
});
test('trumps stay first and side suits rotate in black/red order',()=>{
 assert.deepEqual([-1,0,1,2,3].map(handLanes),[[4,0,1,2,3],[4,1,2,3],[4,2,3,0],[4,3,0,1],[4,0,1,2]]);
});
test('按花色：主牌包含大小王、级牌和主花色，折叠保留每张选牌',()=>{
 const cards=copies([53,52,12,25,38,51,18,18,3,30,44]);
 const selected=['53-0','18-1','30-0','44-0'];
 for(const trump of [-1,0,1,2,3]){
  const game={trump,level:12};
  const open=handGroups(cards,game,selected,new Set());
  assert.deepEqual(open.map(g=>g.id),handLanes(trump));
  assert.deepEqual(open[0].items,cards.filter(x=>lane(x.c,game)===4));
  assert.ok(open.every(g=>!g.collapsed));
  for(const mask of [1,4,16,31]){
   const folded=new Set([0,1,2,3,4].filter(i=>mask&(1<<i)));
   const groups=handGroups(cards,game,selected,folded);
   assert.equal(groups.reduce((n,g)=>n+g.picked,0),selected.length);
   assert.deepEqual(groups.map(g=>g.items),open.map(g=>g.items));
   for(const group of groups){
    assert.equal(group.collapsed,folded.has(group.id));
    assert.ok(group.items.every(c=>lane(c.c,game)===group.id));
   }
  }
 }
});
test('按花色：两套主题和关怀模式保持牌宽，同牌不拆，空门不占位',()=>{
 const cards=copies(Array.from({length:53},(_,i)=>Math.floor(i/5)));
 const groups=handGroups(cards,{trump:0,level:12},[],new Set());
 assert.deepEqual(groups.map(g=>g.id),[4]);
 for(const care of [true,false])for(const sky of [true,false]){
  const rows=handLayout(groups[0].items,304,sky,care,[],true);
  assert.ok(rows.length>4);assert.deepEqual(rows.flatMap(r=>r.cards),cards);
  rows.forEach((row,i)=>{
   assert.equal(row.step,care?28:22);
   if(i)assert.notEqual(rows[i-1].cards.at(-1).c,row.cards[0].c);
  });
 }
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

test('hand spacing stays compact as cards leave the hand',()=>{
 for(const width of [320,390,844]){
   for(const count of [2,6,26,53,62]){
     const cards=Array.from({length:count},(_,i)=>i);
     const rows=handLayout(cards,width);
     assert.deepEqual(rows.flatMap(row=>row.cards),cards);
     for(const row of rows)assert.ok(row.step>0&&row.step<=22);
     if(count<=6)assert.equal(rows[0].step,22);
   }
 }
});
