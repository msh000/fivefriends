export const suits=['♠','♥','♣','♦'], faces=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
export const suit=c=>Math.floor(c/13), rank=c=>c%13, label=c=>c>=52?['小王','大王'][c-52]:suits[suit(c)]+faces[rank(c)];
export const points=c=>c<52?({3:5,8:10,11:10}[rank(c)]||0):0;
export const lane=(c,g)=>c>=52||rank(c)===g.level||suit(c)===g.trump?4:suit(c);
export function value(c,g){if(c>=52)return c-38;if(rank(c)===g.level)return suit(c)===g.trump?13:12;return rank(c)-(rank(c)>g.level?1:0)}
export function nonLevelSuitCounts(hand,level){
 const totals=[0,0,0,0];
 for(const card of hand)if(card<52 && rank(card)!==level)totals[suit(card)]++;
 return totals;
}
export function counts(cards){const result=Array(54).fill(0);for(const c of cards)result[c]++;return result}
export function remove(hand,cards){let a=hand.slice();for(let c of cards){let i=a.indexOf(c);if(i<0)throw Error('手牌中没有这些牌');a.splice(i,1)}return a}
const unique=a=>[...new Set(a)];
const max=a=>Math.max(...a);
const lex=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++){let d=(a[i]||0)-(b[i]||0);if(d)return d}return 0};
function shape(cards,g){let ids=unique(cards).sort((a,b)=>value(a,g)-value(b,g));let n=ids.map(c=>cards.filter(x=>x===c).length);let width=max(n);return {cards,ids,n,width,key:max(ids.filter((_,i)=>n[i]===width).map(c=>value(c,g))),len:cards.length}}
function family(n,k){return n===k||([2,4].includes(n)&&[2,4].includes(k))}
export function whole(cards,g){if(!cards.length)return null;let p=shape(cards,g);
 if(p.ids.length===1)return p;
 if(p.n.includes(1)||!p.n.every(n=>family(n,p.n[0]))||!p.ids.every((c,i)=>lane(c,g)===lane(p.ids[0],g)&&(!i||value(c,g)===value(p.ids[i-1],g)+1)))return null;
 return p}
// Enumerate connected patterns within one suit, keeping at most one card identity per strength.
export function patterns(hand,g,limit){let ids=unique(hand),cnt=counts(hand),out=[];
 function extend(c,k,cards){let next=[...cards,...Array(k).fill(c)];out.push(shape(next,g));
 if(k===1||next.length+2>limit)return;
 for(let d of ids)if(value(d,g)===value(c,g)+1&&lane(d,g)===lane(c,g))for(let n=2;n<=Math.min(cnt[d],limit-next.length);n++)if(family(k,n))extend(d,n,next)}
 for(let c of ids)for(let k=1;k<=Math.min(cnt[c],limit);k++)extend(c,k,[]);return out}
function split(cards,g){let p=whole(cards,g);if(p)return [p];let options=patterns(cards,g,cards.length);
 options.sort((a,b)=>b.len-a.len||b.width-a.width||b.key-a.key);p=options[0];return [p,...(p.len<cards.length?split(remove(cards,p.cards),g):[])]}
// Suggestions are shortcuts. Explicit declarations are checked independently below.
export function throwLayouts(cards,g){
 const descending=(a,b)=>value(b,g)-value(a,g)||b-a;
 const sorted=cards.slice().sort(descending),plans=new Map();
 function add(groups){
   const ordered=groups.map(block=>block.slice().sort(descending)).sort((a,b)=>descending(a[0],b[0])||a.length-b.length);
   plans.set(ordered.map(b=>b.join(',')).join('|'),ordered);
 }
 // Keep ranks intact, joining adjacent complete groups where the rules allow it.
 let intact=[];
 for(const id of unique(sorted)){
   const block=sorted.filter(c=>c===id),previous=intact.at(-1);
   if(previous && whole([...previous,...block],g))previous.push(...block);
   else intact.push(block);
 }
 add(intact);
 add(split(sorted,g).map(p=>p.cards));
 // For short selections, try each legal opening block before packing the rest.
 if(sorted.length<=14){
   for(const p of patterns(sorted,g,sorted.length)){
     const rest=remove(sorted,p.cards);
     if(rest.length)add([p.cards,...split(rest,g).map(part=>part.cards)]);
   }
 }
 return [...plans.values()].sort((a,b)=>a.length-b.length).slice(0,2);
}
function declaredParts(cards,g,blocks){
 if(!Array.isArray(blocks)||blocks.length<2||blocks.length>cards.length||whole(cards,g))
   throw Error('请选择完整的甩牌分组');
 let rest=cards;
 const parts=blocks.map(block=>{
   if(!Array.isArray(block)||!block.length||block.length>rest.length)throw Error('甩牌分组无效');
   rest=remove(rest,block);
   const p=whole(block,g);
   if(!p)throw Error('每块须为完整牌型');
   return p;
 });
 if(rest.length)throw Error('所选牌尚未全部分块');
 return parts;
}
// Extend a boundary rank through adjacent ranks with the same selected multiplicity.
function intactRun(id,ids,copies,g){
 const run=[id];
 for(const direction of [-1,1]){
   let current=id;
   while(true){
     const next=ids.find(c=>lane(c,g)===lane(id,g) && copies[c]===copies[id] &&
       value(c,g)===value(current,g)+direction);
     if(next===undefined)break;
     run.push(next);current=next;
   }
 }
 return run.sort((a,b)=>value(b,g)-value(a,g)).flatMap(c=>Array(copies[c]).fill(c));
}
// Resolve one ambiguity at a time, using the same option order on client and server.
export function throwPlan(cards,g,choices=[]){
 if(!Array.isArray(choices))throw Error('甩牌方式无效');
 let rest=cards,groups=[],step=0,keptRun=false;
 while(rest.length){
   if(whole(rest,g))break;
   const copies=counts(rest),ids=unique(rest).sort((a,b)=>value(b,g)-value(a,g)||a-b);
   const adjacent=(a,b)=>lane(a,g)===lane(b,g) && Math.abs(value(a,g)-value(b,g))===1;
   const pairs=ids.filter(id=>copies[id]===2),triples=ids.filter(id=>copies[id]===3);
   const t=triples.find(id=>pairs.some(p=>adjacent(id,p)));
   if(t===undefined)break;
   const neighbors=pairs.filter(p=>adjacent(t,p)),options=[];
   for(const p of neighbors){
     options.push([[t,t,t],[p,p]],[[t],[t,t,p,p]]);
   }
   if(neighbors.some(p=>triples.some(other=>other!==t && adjacent(other,p))))options.push([[t,t,t]]);
   const runStart=options.length;
   for(const pair of neighbors){
     const runs=[intactRun(t,ids,copies,g),intactRun(pair,ids,copies,g)];
     if(runs[0].length===3 && runs[1].length===2)continue;
     runs.sort((a,b)=>value(b[0],g)-value(a[0],g));
     if(!options.some(option=>option.flat().join()===runs.flat().join()))options.push(runs);
   }
   if(step===choices.length)return {options,groups,triple:t,runStart};
   const choice=choices[step++];
   if(!Number.isInteger(choice)||!options[choice])throw Error('甩牌方式无效');
   if(choice>=runStart)keptRun=true;
   groups.push(...options[choice]);rest=remove(rest,options[choice].flat());
 }
 if(step!==choices.length)throw Error('甩牌方式与所选牌不符');
 if(rest.length)groups.push(...split(rest,g).map(p=>p.cards));
 if(keptRun)groups.sort((a,b)=>max(b.map(c=>value(c,g)))-max(a.map(c=>value(c,g))));
 return {groups};
}
export function lead(cards,g,hands,choices,blocks){if(unique(cards.map(c=>lane(c,g))).length!==1)throw Error('首出只能选同一门牌');
 let parts;
 if(blocks!==undefined)parts=declaredParts(cards,g,blocks);
 else if(choices!==undefined){
   const plan=throwPlan(cards,g,choices);
   if(plan.options)throw Error('请先选择每组甩牌方式');
   parts=plan.groups.map(cards=>whole(cards,g));
 }else parts=split(cards,g);
 if(parts.length===1)return {cards,parts,penalty:0};let bad=parts.filter(p=>hands.some(hand=>patterns(hand.filter(c=>lane(c,g)===lane(cards[0],g)),g,p.len).some(q=>q.len===p.len&&(higher(q,p)||(same(q,p)&&q.key>p.key)))));
 if(!bad.length)return {parts,cards,penalty:0};let actual=bad.length===1?bad[0].cards:[bad.flatMap(p=>p.cards).sort((a,b)=>value(a,g)-value(b,g))[0]];return {originalGroups:parts.map(p=>p.cards),cards:actual,parts:[whole(actual,g)],penalty:10*bad.reduce((s,p)=>s+p.len,0)}}
function higher(q,p){return !!q && q.len===p.len && q.width>p.width}
function same(a,b){return a.n.slice().sort().join()===b.n.slice().sort().join()}
function exactAllocation(hand,parts,g,index=0){
 if(index===parts.length)return [];
 const p=parts[index];
 const options=patterns(hand,g,p.len).filter(q=>q.len===p.len && same(q,p)).sort((a,b)=>a.key-b.key);
 for(const q of options){
   const tail=exactAllocation(remove(hand,q.cards),parts,g,index+1);
   if(tail)return [...q.cards,...tail];
 }
 return null;
}
// Restore display order after matching the largest modules first.
export function matchingGroups(cards,groups,g){
 if(!groups || cards.some(c=>lane(c,g)!==lane(cards[0],g)))return;
 const order=groups.map((cards,i)=>({part:whole(cards,g),i})).sort((a,b)=>b.part.len-a.part.len||b.part.width-a.part.width);
 const match=exactAllocation(cards,order.map(entry=>entry.part),g);
 if(!match)return;
 const result=[];let offset=0;
 for(const {part,i} of order){result[i]=match.slice(offset,offset+part.len);offset+=part.len}
 return result;
}
// With the tractors allocated, maximize complete pairs across all remaining slots.
function fillGroups(hand,slots,target,g){
 const copies=counts(hand);
 const ids=unique(hand).sort((a,b)=>value(a,g)-value(b,g));
 let choices=Array(slots+1);choices[0]={cards:[],quality:[0,0,0],extraCopies:0};
 for(const id of ids){
   const updated=choices.slice();
   for(let used=0;used<slots;used++){
     if(!choices[used])continue;
     for(let n=1;n<=Math.min(copies[id],slots-used);n++){
       const previous=choices[used],quality=previous.quality.slice();
       quality[0]+=Math.floor(n/2);
       if(target.width>=4 && n>=4)quality[1]++;
       if(target.width>=3 && n>=3)quality[2]++;
       // Break ties for the suggested play only. A third copy is still legal.
       const extraCopies=previous.extraCopies+Number(target.width===2 && n>=3 && n%2===1);
       const incumbent=updated[used+n],order=incumbent?lex(quality,incumbent.quality):1;
       if(order>0 || (order===0 && extraCopies<incumbent.extraCopies))
         updated[used+n]={cards:[...previous.cards,...Array(n).fill(id)],quality,extraCopies};
     }
   }
   choices=updated;
 }
 return choices[slots];
}
function followPart(hand,p,g,required){
 const ids=unique(hand).sort((a,b)=>value(a,g)-value(b,g)),copies=counts(hand);
 const singleRank=p.ids.length===1;
 if(singleRank){
   const group=id=>Math.min(copies[id],p.len);
   const id=ids.reduce((best,id)=>group(id)>group(best)?id:best);
   const n=group(id);
   if(n===p.len || p.len<=3 || (p.len===5 && n===4)){
     const cards=Array(n).fill(id);
     return {cards:[...cards,...remove(hand,cards).slice(0,p.len-n)],quality:[n===p.len?3:2,n]};
   }
 }
 const cache=new Map();
 function allocate(rest,need,depth){
   if(!need)return {cards:[],quality:[]};
   const key=depth+':'+need+':'+rest.join(',');
   if(cache.has(key))return cache.get(key);
   let top=[],candidates=[];
   if(need>=4){
     const available=counts(rest);
     for(const q of patterns(rest,g,need)){
       // A lone quad fills a four-card tractor obligation. On a pair or
       // triple lead it shares the priority of two consecutive pairs.
       const loneQuad=q.ids.length===1 && q.len===4 && !singleRank;
       if(q.ids.length<2 && !loneQuad)continue;
       // Against a triple tractor, a quad tractor can substitute for the required structure.
       const optionalQuad=!loneQuad && p.width===3 && q.width===4;
       const exact=q.len===p.len && same(q,p);
       let tier=exact?6:Math.min(q.width,p.width);
       if(loneQuad && !p.n.includes(4))tier=2;
       if(optionalQuad){
         if(!required)continue;
         tier=Math.max(2,required[2+3*depth]||0);
       }
       const partialTripleRun=!singleRank && p.width===3 && q.width===2 && q.len<need;
       // With two slots left, complete a third pair before attaching a third copy.
       const completesPair=p.width===3 && (loneQuad || partialTripleRun) && need-q.len===2 &&
         ids.some(id=>available[id]-(q.n[q.ids.indexOf(id)]||0)>=2);
       const thirds=partialTripleRun && !completesPair
         ? q.ids.filter(id=>available[id]===3).slice(0,need-q.len) : [];
       const priority=[q.len,tier,completesPair?2:thirds.length],order=lex(priority,top);
       if(order>0){top=priority;candidates=[]}
       if(order>=0)candidates.push(thirds.length?[...q.cards,...thirds]:q.cards);
     }
   }
   let best;
   for(const cards of candidates){
     const tail=allocate(remove(rest,cards),need-cards.length,depth+1);
     if(!best || lex(tail.quality,best.tail)>0)
       best={cards:[...cards,...tail.cards],quality:[...top,...tail.quality],tail:tail.quality};
   }
   if(!best){
     const tail=fillGroups(rest,need,p,g);
     best={cards:tail.cards,quality:[0,...tail.quality]};
   }
   cache.set(key,best);return best;
 }
 const result=allocate(hand,p.len,0);
 return {cards:result.cards,quality:[1,...result.quality]};
}
function obligations(hand,parts,g,required){
 if(parts.length>1){
   const exact=exactAllocation(hand,parts,g);
   if(exact)return {cards:exact,quality:[1]};
 }
 let rest=hand,cards=[],quality=[0],partQualities=[];
 for(const p of parts){
   const result=followPart(rest,p,g,required?.[partQualities.length]);
   partQualities.push(result.quality);
   cards.push(...result.cards);quality.push(...result.quality);
   rest=remove(rest,result.cards);
 }
 return {cards,quality,partQualities};
}
export function follow(hand,parts,g,pick){let l=lane(parts[0].cards[0],g),pool=hand.filter(c=>lane(c,g)===l),n=parts.reduce((s,p)=>s+p.len,0);
 let best=pool.length>n?obligations(pool,parts,g):{cards:pool,quality:[]};
 if(!pick)return [...best.cards,...hand.filter(c=>lane(c,g)!==l).slice(0,n-best.cards.length)];
 if(pick.length!==n)throw Error('本轮须出 '+n+' 张');let own=pick.filter(c=>lane(c,g)===l);
 if(own.length!==Math.min(pool.length,n))throw Error('请先跟足首家花色');
 if(parts.length===1 && own.length===n && higher(whole(own,g),parts[0]))return pick;
 if(pool.length>n&&lex(obligations(own,parts,g,best.partQualities).quality,best.quality)<0)throw Error('请优先跟同结构牌型，并保留应跟的拖拉机或同张');return pick}
// For a throw, allocate disjoint cards to each target component and compare only the dominant component.
function throwKey(cards,parts,g){let ordered=parts.slice().sort((a,b)=>b.width-a.width||b.len-a.len||b.key-a.key);
 function match(rest,i){if(i===ordered.length)return 0;let p=ordered[i],opts=patterns(rest,g,p.len).filter(q=>q.len===p.len&&same(q,p)).sort((a,b)=>b.key-a.key);
 for(let q of opts)if(match(remove(rest,q.cards),i+1)!==null)return q.key;return null}return match(cards,0)}
export function strength(cards,parts,g){let l=lane(cards[0],g),base=lane(parts[0].cards[0],g);if(cards.some(c=>lane(c,g)!==l)||(l!==base&&l!==4))return null;
 if(parts.length>1){let k=throwKey(cards,parts,g);return k===null?null:{trump:l===4,w:parts[0].width,k}}
 let q=whole(cards,g);return q&&(same(q,parts[0])||higher(q,parts[0]))?{trump:l===4,w:q.width,k:q.key}:null}
export function beats(q,b){if(!q)return false;if(q.trump!==b.trump)return q.trump&&q.w>=b.w;return q.w>b.w||(q.w===b.w&&q.k>b.k)}
// Judge every trump play against the strongest side-suit play before the first successful ruff.
export function ruffSeats(plays,g,knownParts){
 const seats=new Set();
 if(plays.length<2 || lane(plays[0].cards[0],g)===4 ||
    !plays.slice(1).some(p=>p.cards.every(c=>lane(c,g)===4)))return seats;
 const first=plays[0].cards;
 const parts=knownParts?.length?knownParts:plays[0].groups?.map(cards=>whole(cards,g))??split(first,g);
 let bestSide=strength(first,parts,g);
 for(const play of plays.slice(1)){
   const candidate=strength(play.cards,parts,g);
   if(!beats(candidate,bestSide))continue;
   if(candidate.trump)seats.add(play.i);
   else if(!seats.size)bestSide=candidate;
 }
 return seats;
}
export function botLead(hand,g){let c=hand[0],pool=hand.filter(x=>lane(x,g)===lane(c,g));return patterns(pool,g,8).sort((a,b)=>b.len-a.len||a.key-b.key)[0].cards}

