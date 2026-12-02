import {lane,rank,value,points,counts,follow,strength,beats} from './rules.mjs';
import {passiveFriend} from './rescue.mjs';

// Before revelation this relation is intentionally asymmetric.
export function allyOf(g,seat,other,friend,passive){
 if(seat===other)return true;
 if(friend==null)return seat!==g.dealer && other===g.dealer && passive;
 const home=i=>i===g.dealer||i===friend;
 return home(seat)===home(other);
}
export function seesDealerAsAlly(hand,g,seat,friend){
 return friend==null && seat!==g.dealer && passiveFriend(hand,g);
}

// A partner's exposed single offers the lead. Use public counts so a king
// becomes a known master only after every higher effective rank has cleared.
export function partnerSingleReply(hand,parts,g,best,winner,seat,friend,leader){
 if(friend==null || parts.length!==1 || parts[0].len!==1)return null;
 const ally=j=>allyOf(g,seat,j,friend,false);
 if(!ally(leader) || (winner!==leader && ally(winner)))return null;
 const lead=parts[0].cards[0],base=lane(lead,g),seen=g.observed?.seen??[];
 const enemyVoid=base!==4 && [0,1,2,3,4].some(j=>!ally(j) && (g.observed?.voids?.[j]&(1<<base)));
 let top=-1;
 for(let c=0;c<54;c++)
   if(lane(c,g)===base && (seen[c]??0)<5)top=Math.max(top,value(c,g));
 if(!enemyVoid && value(lead,g)>=top)return null;
 const suited=hand.filter(c=>lane(c,g)===base);
 if(suited.length){
   if(base!==4 && best.trump)return null;
   return suited.find(c=>value(c,g)>=top && value(c,g)>best.k)??null;
 }
 if(base===4)return null;
 const trumps=hand.filter(c=>lane(c,g)===4 && (!best.trump || value(c,g)>best.k));
 const copies=counts(trumps);
 trumps.sort((a,b)=>{
   if(enemyVoid)return value(b,g)-value(a,g);
   if(Boolean(points(a))!==Boolean(points(b)))return Number(Boolean(points(b)))-Number(Boolean(points(a)));
   if(!points(a) && (copies[a]===1)!==(copies[b]===1))return copies[a]===1?-1:1;
   return value(a,g)-value(b,g);
 });
 return trumps[0]??null;
}

export function leadClass(p,g,topSide,unbeatable){
 const run=p.ids.length>1,s=lane(p.cards[0],g);
 if(!run && topSide)return '副牌顶张';
 if(unbeatable || p.width>=4 || (run && p.ids.length>=3))return '绝对大';
 if(run){
   const low=Math.min(...p.ids.map(c=>value(c,g)));
   // Side ranks compress around the level. J-Q, Q-K and K-A are the top
   // three consecutive two-rank sequences on the effective side ladder.
   if(s<4 && (low>=8 || g.observed?.ledTractors?.[s]))return '相对大';
   if(s===4 && low>=12)return '相对大';
 }else if(s<4 && p.width===3 && (rank(p.cards[0])===11 || p.key>=10))return '相对大';
 if(run||p.width>=3)return '赌牌';
 return p.cards.some(points)?'送分':'送非分';
}

export function ruffPreference(strength,cards,enemyBehind,soleVoid){
 const power=16*strength.w+strength.k;
 if(enemyBehind)return power;
 const score=soleVoid?cards.reduce((n,c)=>n+points(c),0):0;
 return 128*score-power;
}

// When a pair is compulsory but its tractor cannot win, the unused third
// copy can fill a spare slot instead of donating a scoring singleton.
export function saveTractorPoints(hand,cards,parts,g,best,reserved){
 if(parts.length!==1 || parts[0].width!==2 || parts[0].ids.length<2 ||
    !cards.some(points) || beats(strength(cards,parts,g),best))return cards;
 const base=lane(parts[0].cards[0],g),held=counts(hand),used=counts(cards);
 if(!cards.every(c=>lane(c,g)===base))return cards;
 const spares=[...new Set(cards)].filter(c=>used[c]===2 && held[c]>2 && !points(c) &&
   c!==reserved && c<52 && rank(c)!==g.level).sort((a,b)=>value(a,g)-value(b,g));
 const fillers=cards.filter(c=>used[c]===1 && points(c)).sort((a,b)=>points(b)-points(a));
 let result=cards;
 for(const spare of spares){
   if(!fillers.length)break;
   const next=result.slice();next[next.indexOf(fillers[0])]=spare;
   try{follow(hand,parts,g,next)}catch{continue}
   result=next;fillers.shift();
 }
 return result;
}
