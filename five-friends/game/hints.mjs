import {lane,value,patterns,counts,remove,follow,strength,beats} from './rules.mjs';
const signature=cards=>cards.slice().sort((a,b)=>a-b).join(',');
const byStructure=(a,b)=>b.width-a.width||b.len-a.len||b.key-a.key;
function* combinations(hand,n){
  if(!n){yield [];return}
  for(let i=0;i<=hand.length-n;i++){
    if(i&&hand[i]===hand[i-1])continue;
    for(const tail of combinations(hand.slice(i+1),n-1))yield [hand[i],...tail];
  }
}
export function* matchThrow(hand,parts,g,budget,minimum){
  if(budget && budget.remaining--<=0)return;
  if(!parts.length){yield [];return}
  const [p,...rest]=parts, need=[...p.n].sort().join();
  for(const q of patterns(hand,g,p.len)){
    if(budget && budget.remaining<=0)return;
    if(q.len!==p.len||[...q.n].sort().join()!==need)continue;
    // Equal adjacent target blocks are interchangeable; visit each allocation order once.
    const key=signature(q.cards);
    if(minimum!==undefined && key<minimum)continue;
    const nextMinimum=rest.length && [...rest[0].n].sort().join()===need?key:undefined;
    for(const tail of matchThrow(remove(hand,q.cards),rest,g,budget,nextMinimum))yield [...q.cards,...tail];
  }
}
export function* playHints(g){
  const hand=g.hand, desc=(a,b)=>value(b,g)-value(a,g)||b-a;
  if(!g.trick.length){
    const options=patterns(hand,g,hand.length).sort(byStructure);
    const copies=counts(hand);
    const chains=options.filter(q=>q.ids.length>1 || (q.len>=4 && q.len===copies[q.ids[0]]));
    if(chains.length){for(const q of chains)yield q.cards;return}
    for(const n of [3,2,1]){
      const groups=options.filter(q=>q.len===n);
      if(groups.length){for(const q of groups.sort((a,b)=>b.key-a.key))yield q.cards;return}
    }
    return;
  }
  const parts=g.parts,n=g.trick[0].cards.length,base=lane(g.trick[0].cards[0],g);
  const own=hand.filter(c=>lane(c,g)===base).sort(desc);
  // A custom throw can have many small blocks. Produce its first legal hint
  // immediately and enumerate further choices only as the player asks for them.
  if(parts.length>=4 && own.length>n){
    const first=follow(own.slice().reverse(),parts,g);
    yield first;
    const seen=new Set([signature(first)]);
    const exact=strength(first,parts,g)!==null;
    const candidates=exact?matchThrow(own,parts,g):combinations(own,n);
    for(const cards of candidates){
      if(!exact){try{follow(hand,parts,g,cards)}catch{continue}}
      const id=signature(cards);
      if(!seen.has(id)){seen.add(id);yield cards}
    }
    return;
  }
  if(own.length<n){
    const other=hand.filter(c=>lane(c,g)!==base),trumps=other.filter(c=>lane(c,g)===4);
    if(!own.length&&trumps.length>=n){
      const candidates=parts.length===1?patterns(trumps,g,n).filter(q=>q.len===n).map(q=>q.cards):matchThrow(trumps,parts,g);
      const wins=new Map();
      for(const cards of candidates){const q=strength(cards,parts,g);if(beats(q,g.best))wins.set(signature(cards),{q,cards})}
      if(wins.size){for(const {cards} of [...wins.values()].sort((a,b)=>a.q.w-b.q.w||a.q.k-b.q.k))yield cards;return}
    }
    const totals=Array(5).fill(0),copies=counts(other);
    for(const c of other)totals[lane(c,g)]++;
    const order=c=>[Number(lane(c,g)===4),Number(copies[c]>1),totals[lane(c,g)],lane(c,g),copies[c],value(c,g),c];
    other.sort((a,b)=>{const x=order(a),y=order(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];return 0});
    for(const tail of combinations(other,n-own.length))yield [...own,...tail];
    return;
  }
  if(own.length===n){yield own;return}
  const seen=new Set();
  function legal(cards){try{follow(hand,parts,g,cards);return true}catch{return false}}
  const target=parts[0];
  const options=parts.length===1 ? patterns(own,g,n).filter(q=>q.len===n).map(q=>q.cards) : matchThrow(own,parts,g);
  const wins=[],legalWhole=[];
  let exact=false;
  for(const cards of options){
    if(!legal(cards))continue;
    legalWhole.push(cards);
    const q=strength(cards,parts,g);
    if(parts.length>1 || (q && [...counts(cards)].filter(Boolean).sort().join() === [...target.n].sort().join()))exact=true;
    if(beats(q,g.best))wins.push({q,cards});
  }
  function* fresh(cards){const id=signature(cards);if(!seen.has(id)){seen.add(id);yield cards}}
  wins.sort((a,b)=>b.q.w-a.q.w||b.q.k-a.q.k);
  for(const {cards} of wins)yield* fresh(cards);
  if(exact && parts.length===1){
    legalWhole.sort((a,b)=>value(a.at(-1),g)-value(b.at(-1),g));
    for(const cards of legalWhole)yield* fresh(cards);
    return;
  }
  if(exact){
    const candidates=[...matchThrow(own,parts,g)].sort((a,b)=>strength(a,parts,g).k-strength(b,parts,g).k);
    for(const cards of candidates)yield* fresh(cards);
    return;
  }
  own.reverse();
  // The rule engine can produce a low legal fallback without scanning all subsets first.
  const first=follow(own,parts,g);
  yield* fresh(first);
  for(const cards of combinations(own,n))if(legal(cards))yield* fresh(cards);
}
