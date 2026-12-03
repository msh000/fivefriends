import test from 'node:test';
import assert from 'node:assert/strict';
import {whole,follow,strength,beats} from './rules.mjs';
import {choosePlay} from './strategy.mjs';
import {playHints} from './hints.mjs';

const cards=s=>Array.from(s, d=>'23456789TJQKA'.indexOf(d));
const opening=cards('444555'),pairs=cards('556677'),triples=cards('222888');
const g={level:12,trump:1,friend:2,dealer:0,call:11,kitty:[],playStep:4,trick:[{i:0,cards:opening}],win:0};
g.parts=[whole(opening,g)];g.best=strength(opening,g.parts,g);
test('a six-card pair tractor takes precedence over separated triples',()=>{
 const hand=[...pairs,...triples];
 assert.deepEqual(follow(hand,g.parts,g),pairs);
 assert.throws(()=>follow(hand,g.parts,g,triples));
 assert.deepEqual(follow(hand,g.parts,g,pairs),pairs);
 assert.equal(beats(strength(pairs,g.parts,g),g.best),false);
 const isPairTractor=c=>assert.deepEqual(whole(c,g)?.n,[2,2,2]);
 isPairTractor(choosePlay(hand,g,4));
 const hints=[...playHints({...g,hand})];
 assert.ok(hints.length);
 for(const hint of hints)isPairTractor(hint);
});
test('same structure comes first and separated triples remain legal without a tractor',()=>{
 const exact=cards('333444');
 assert.throws(()=>follow([...exact,...pairs],g.parts,g,pairs));
 assert.deepEqual(follow([...exact,...pairs],g.parts,g,exact),exact);
 assert.deepEqual(follow([...triples,...cards('4')],g.parts,g,triples),triples);
});

for(const [opening,holding,allowed,forbidden] of [
 ['888899','222556JJ','2255JJ','222556'],
 ['888899','2225566JJ','5566JJ','2255JJ'],
 ['888899','222255JJ','222255','2225JJ'],
 ['888899TT','222556JJKK','2255JJKK','222556JJ'],
 ['KKKK','22553777','2255','3777'],
 ['KKKK','22344488','2288','3444'],
 ['KKKK','22344455','4455','2255'],
 ['KKKK','234449','3444','2344'],
 ['KKKK','225566','5566','2255'],
 ['KKKKQQJJ','223355667788','55667788','22335566'],
 ['KKKKQQJJ','2233667788','66778822','22336677'],
 ['KKKKQQJJ','222333668899','22233366','66889922'],
 ['KKKK','33335566','3333','5566'],
]){
 test(opening+' with '+holding+' requires '+allowed+' over '+forbidden,()=>{
   const lead=cards(opening),hand=cards(holding),parts=[whole(lead,g)];
   const state={...g,hand,parts,trick:[{i:0,cards:lead}],best:strength(lead,parts,g)};
   assert.throws(()=>follow(hand,parts,state,cards(forbidden)));
   assert.deepEqual(follow(hand,parts,state,cards(allowed)),cards(allowed));
   const check=pick=>assert.doesNotThrow(()=>follow(hand,parts,state,pick));
   check(follow(hand,parts,state));
   check(choosePlay(hand,state,4));
   const hints=[...playHints(state)];
   assert.ok(hints.length);hints.forEach(check);
 });
}

for(const [lead,holding,allowed,forbidden] of [
 ['888899','22223355566699TTJJ',['222233'],['555666','99TTJJ']],
 ['888899','33344499TTJJ',['333444'],['99TTJJ']],
 ['888999','22223355566699TTJJ',['555666','222233'],['99TTJJ']],
 ['888999','22223399TTJJ',['222233','99TTJJ'],[]],
 ['888999','22223377',['223377','222233'],[]],
 ['88888','222223344',['22222'],['22334']],
 ['88888','222255667',['22227'],['55667']],
 ['88888','222556679',['55667'],['22279']],
 ['778899TTJJ','2233447788JJK',['2233447788'],['22334477JJ']],
 ['778899TTJJ','2225558899JKQ',['88992255JK','8899222555'],[]],
 ['77778899','2225579JK',['2225579J'],['225579JK']],
]){
 test('allocation: '+lead+' facing '+holding,()=>{
   const opening=cards(lead), hand=cards(holding), parts=[whole(opening,g)];
   const state={...g,hand,parts,trick:[{i:0,cards:opening}],best:strength(opening,parts,g)};
   for(const play of allowed)assert.doesNotThrow(()=>follow(hand,parts,state,cards(play)),play);
   for(const play of forbidden)assert.throws(()=>follow(hand,parts,state,cards(play)),play);
   for(const play of [follow(hand,parts,state),choosePlay(hand,state,4)])
     assert.doesNotThrow(()=>follow(hand,parts,state,play));
   if(lead==='888999' && holding.includes('555666')){
     const hints=[...playHints(state)].map(h=>h.toSorted((a,b)=>a-b).join());
     for(const play of allowed)assert.ok(hints.includes(cards(play).join()),play);
   }
 });
}

test('a losing bot saves its third heart level card against a trump pair tractor',()=>{
 const state={...g,level:1,trump:1,dealer:4,friend:1};
 const hearts=ranks=>cards(ranks).map(c=>13+c);
 const opening=[...hearts('AA'),...cards('33')],parts=[whole(opening,state)];
 Object.assign(state,{parts,trick:[{i:0,cards:opening}],win:0,best:strength(opening,parts,state)});
 const hand=hearts('3335K');
 const spare=hearts('335K'),triple=hearts('3335');
 for(const play of [spare,triple])assert.doesNotThrow(()=>follow(hand,parts,state,play));
 const chosen=choosePlay(hand,state,1);
 assert.equal(chosen.filter(c=>c===hearts('3')[0]).length,2);
 assert.equal(playHints({...state,hand}).next().value.filter(c=>c===hearts('3')[0]).length,2);
 assert.deepEqual(choosePlay([...triple,7],state,1).toSorted(),triple.toSorted());
});

test('a losing pair tractor follow sheds small trumps and saves the trump level triple',()=>{
 const state={...g,level:1,trump:1,dealer:4,friend:1};
 const hearts=ranks=>cards(ranks).map(c=>13+c);
 const lead=[...hearts('AA'),...cards('33')];
 Object.assign(state,{trick:[{i:0,cards:lead}],parts:[whole(lead,state)],win:0});
 state.best=strength(lead,state.parts,state);
 const hand=hearts('33344567');
 // With no full tractor, two pairs are compulsory, including a pair of level threes.
 const picked=choosePlay(hand,state,1);
 assert.deepEqual(picked.toSorted(),hearts('3344').toSorted());
 const onePair=hearts('333468J');
 assert.deepEqual(choosePlay(onePair,state,1).toSorted(),hearts('3346').toSorted());
});

test('223344 requires both pairs of the only quad for manual plays, bots and every hint',()=>{
 const opening=cards('223344'),hand=cards('5678888JK'),parts=[whole(opening,g)];
 const state={...g,hand,parts,trick:[{i:0,cards:opening}],best:strength(opening,parts,g)};
 for(const illegal of ['56788J','56888J'])assert.throws(()=>follow(hand,parts,state,cards(illegal)));
 assert.doesNotThrow(()=>follow(hand,parts,state,cards('568888')));
 for(const play of [follow(hand,parts,state),choosePlay(hand,state,4),...playHints(state)])
   assert.equal(play.filter(c=>c===cards('8')[0]).length,4);
});

for (const [leadRanks, handRanks, allowed, forbidden] of [
  ['223344', '666689TJK', ['66668K'], ['6689JK']],
  ['222333', '666689TJK', ['66668K'], ['6689JK']],
  ['223344', '22666699JJ', ['226666'], ['2299JJ']],
  ['222333', '22666699JJ', ['666699'], ['2299JJ']],
  ['223344', '66668899JK', ['666688', '668899'], ['6688JK']],
  ['222333', '66668899JK', ['666688', '668899'], ['6688JK']],
  ['222333444', '66668899JQK', ['66668899J'], ['666688JQK', '668899JQK']],
  ['222333444', '222266668899JK', ['22226666J', '22228899J', '66668899J'], ['22668899J']],
  ['222333444', '77788899JJKQ', ['77788899J'], ['778899JJK']],
  ['222333444', '777888223344', ['777888223'], ['223344777']],
  ['222233', '44455778', ['445577'], ['444558','444557']],
  ['222233', '66668899JK', ['666688'], ['668899']],
  ['222233', '66668899TT', ['8899TT'], ['666688']],
]) {
  test('quad and tractor priorities: '+leadRanks+' facing '+handRanks, () => {
    const opening=cards(leadRanks), hand=cards(handRanks), parts=[whole(opening,g)];
    const state={...g,hand,parts,trick:[{i:0,cards:opening}],best:strength(opening,parts,g)};
    const validate=pick=>follow(hand,parts,state,pick);
    for(const ranks of allowed)assert.doesNotThrow(()=>validate(cards(ranks)),ranks);
    for(const ranks of forbidden)assert.throws(()=>validate(cards(ranks)),undefined,ranks);
    for(const pick of [follow(hand,parts,state),choosePlay(hand,state,4)])
      assert.doesNotThrow(()=>validate(pick));
    const hints=[...playHints(state)];
    assert.ok(hints.length);
    for(const pick of hints)assert.doesNotThrow(()=>validate(pick));
  });
}

for (const [name,leadRanks,handRanks,allowed,forbidden] of [
  ['upper end', '777888', 'AAAKK34', ['AAAKK3','AAAKK4'], ['AAKK34']],
  ['lower end', '777888', 'AAKKK34', ['AAKKK3','AAKKK4'], ['AAKK34']],
  ['spare pair', '777888', 'AAAKK44', ['AAKK44'], ['AAAKK4']],
  ['triple outside the run', '777888', 'AAAJJTT34', ['AAJJTT'], ['AAAJJ3']],
  ['longer pair tractor', '777888', 'AAAKKQQ34', ['AAKKQQ'], ['AAAKK3']],
  ['complete triple tractor', '777888', 'AAAKKK34', ['AAAKKK'], ['AAAKK3']],
  ['pair tractor lead', '778899', 'AAAKK34', ['AAKK34','AAAKK3'], []],
]) {
  test('third card in a partial triple tractor: '+name,()=>{
    const opening=cards(leadRanks),hand=cards(handRanks);
    const state={...g,level:0,hand,trick:[{i:0,cards:opening}]};
    state.parts=[whole(opening,state)];
    state.best=strength(opening,state.parts,state);
    const validate=pick=>follow(hand,state.parts,state,pick);
    for(const ranks of allowed)assert.doesNotThrow(()=>validate(cards(ranks)),ranks);
    for(const ranks of forbidden)assert.throws(()=>validate(cards(ranks)),undefined,ranks);
    const hints=[...playHints(state)];
    assert.ok(hints.length);
    for(const pick of [follow(hand,state.parts,state),choosePlay(hand,state,4),...hints])
      assert.doesNotThrow(()=>validate(pick));
    if(name==='upper end'||name==='lower end'){
      const signatures=plays=>plays.map(play=>play.toSorted((a,b)=>a-b).join()).sort();
      assert.deepEqual(signatures(hints),signatures(allowed.map(cards)));
    }
  });
}

test('lead hints treat a standalone quad as a tractor, alone or alongside consecutive pairs',()=>{
 const signature=play=>play.toSorted((a,b)=>a-b).join();
 for(const ranks of ['66668J','66668899']){
   const hints=[...playHints({...g,trick:[],hand:cards(ranks)})].map(signature);
   assert.ok(hints.includes(signature(cards('6666'))));
   if(ranks.includes('99'))assert.ok(hints.includes(signature(cards('8899'))));
   assert.ok(!hints.includes(signature(cards('666'))));
 }
 const opening=cards('3344'),parts=[whole(opening,g)];
 const hints=[...playHints({...g,hand:cards('66668899'),parts,trick:[{i:0,cards:opening}],best:strength(opening,parts,g)})];
 assert.ok(hints.map(signature).includes(signature(cards('6666'))));
});

test('222333 requires a pair tractor plus any available third pair',()=>{
 const hand=cards('AAAKK6677225'),lead=cards('222333');
 const state={...g,level:8,hand,trick:[{i:0,cards:lead}]};
 state.parts=[whole(lead,state)];
 state.best=strength(lead,state.parts,state);
 const signature=pick=>pick.toSorted((a,b)=>a-b).join(',');
 const expected=['AAKK66','AAKK77','AAKK22','6677AA','6677KK','667722'].map(s=>signature(cards(s))).sort();
 assert.deepEqual([...playHints(state)].map(signature).sort(),expected);
 for(const pick of [follow(hand,state.parts,state),choosePlay(hand,state,4)])
   assert.ok(expected.includes(signature(pick)));
 for(const s of ['AAAKK5','AAAKK6','AAKK25','AA6622'])
   assert.throws(()=>follow(hand,state.parts,state,cards(s)));
});

test('losing to 5566, use the third ordinary 3 before donating a scoring single',()=>{
 const opening=cards('5566'),state={...g,phase:'play',trick:[{i:0,cards:opening}],win:0};
 state.parts=[whole(opening,state)];state.best=strength(opening,state.parts,state);
 for(const [holding,expected] of [['3339T','3339'],['T9333','3339'],['3339K','3339'],['3335T','3335'],['3339TT','33TT'],['77889T','7788']]){
   const chosen=choosePlay(cards(holding),state,4);
   assert.doesNotThrow(()=>follow(cards(holding),state.parts,state,chosen));
   assert.deepEqual(chosen.toSorted(),cards(expected).toSorted(),holding);
 }
});
