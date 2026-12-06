import {rescueDiscount,weakHandPenalty} from './rescue-strength.mjs';
import {saveTractorPoints,allyOf,partnerSingleReply,leadClass,ruffPreference,seesDealerAsAlly} from './tactics.mjs';
import {rankCaps,possibleCover,inferredTable,coverShape} from './hand-knowledge.mjs';
import {activeFriendScore,rescueLead,rescueReply} from './rescue.mjs';
import {selectBySimulation,sampledPairSafety} from './lookahead.mjs';
import {lane,rank,suit,value,points,counts,nonLevelSuitCounts,patterns,follow,strength,beats} from './rules.mjs';
import {matchThrow} from './hints.mjs';

export function setDealerRead(g){
 if(g.call==null||g.call<0)return;
 const memory=g.observed??={seen:Array(54).fill(0),voids:Array(5).fill(0)};
 const read=(memory.reads??={})[g.dealer]??={missing:{},ceilings:{}};
 if(read.dealerTops)return;
 read.dealerTops=true;
 for(const r of [11,12]){
   const c=suit(g.call)*13+r;if(lane(c,g)!==4)read.missing[c]=0;
 }
}
// These observations can be made from the table without seeing anyone else's hand.
export function observePlay(g,i,cards,priorFriend=g.friend){
 const memory=g.observed??={seen:Array(54).fill(0),voids:Array(5).fill(0)};
 setDealerRead(g);
 // Restored tables may have completed the signal trick on an older version.
 const completedLead=g.trick.length===4?g.trick[0]:!g.trick.length?g.last?.[0]:null;
 if(g.friend==null && completedLead && rescueLead(g,completedLead.i,completedLead.cards))
   memory.unansweredRescue=true;
 if(!memory.bidRemaining)memory.bidRemaining=Array.from({length:5},(_,j)=>{
   const bid=g.shownBids?.[j];return bid && !memory.seen[bid.s*13+g.level]?bid.n:0;
 });
 const shown=g.shownBids?.[i];
 if(shown)memory.bidRemaining[i]=Math.max(0,memory.bidRemaining[i]-cards.filter(c=>c===shown.s*13+g.level).length);
 if(!g.trick.length)(memory.led??=Array(5).fill(false))[i]=true;
 const base=lane(g.trick[0]?.cards[0]??cards[0],g);
 if(!g.trick.length && g.parts?.some(p=>p.ids.length>1)){
   (memory.ledTractors??=Array(5).fill(false))[base]=true;
 }
 if(g.trick.length && g.parts?.length===1 && g.parts[0].width>=2 && cards.every(c=>lane(c,g)===base) && !counts(cards).some(n=>n>=2)){
   (memory.noPairs??=Array(5).fill(0))[i]|=1<<base;
 }
 const part=g.trick.length && g.parts?.length===1 && g.parts[0];
 if(part && part.ids.length>1 && part.n.every(n=>n===part.width) &&
    cards.every(c=>lane(c,g)===base) && !strength(cards,[part],g)){
   const seats=memory.runsMissing??={};
   const lanes=seats[i]??={};
   const missing=lanes[base]??={};
   missing[part.width]=Math.min(missing[part.width]??Infinity,part.ids.length);
 }
 // A long tractor can be followed with a shorter run or a lone quad.
 // When neither appeared anywhere in the same-lane response, even the
 // minimum four-card tractor was unavailable under the follow hierarchy.
 if(part && part.ids.length>1 && cards.every(c=>lane(c,g)===base) &&
    !patterns(cards,g,4).some(p=>p.len===4 && (p.ids.length>1 || p.width===4))){
   const lanes=(memory.runsMissing??={})[i]??={};
   (lanes[base]??={})[2]=2;
 }
 // Once adjacent pairs have been ruled out, every pair shown in this
 // lane rules out a pair on either adjacent effective rank before this play.
 const paired=new Set();
 for(const c of new Set(cards))if(cards.indexOf(c)!==cards.lastIndexOf(c)){
   const l=lane(c,g);
   if(memory.runsMissing?.[i]?.[l]?.[2]===2)paired.add(l*32+value(c,g));
 }
 if(paired.size){
   const limits=(memory.limits??={})[i]??={};
   for(let c=0;c<54;c++){
     const k=lane(c,g)*32+value(c,g);
     if(paired.has(k-1)||paired.has(k+1))limits[c]=Math.min(limits[c]??5,1);
   }
 }
 // Missing the requested identical group proves a per-rank upper bound.
 const group=g.trick.length && g.parts?.length===1 && g.parts[0].ids.length===1?g.parts[0].len:0;
 const played=counts(cards);
 if(group>=2 && cards.every(c=>lane(c,g)===base) && !played.some(n=>n>=group)){
   memory.limits??={};memory.limits[i]??={};
   for(let c=0;c<54;c++)if(lane(c,g)===base)
     memory.limits[i][c]=Math.min(memory.limits[i][c]??5,group-1);
 }
 // In a longer compulsory tractor, disconnected pairs can also prove
 // a neighbouring pair impossible. Ask the actual follow validator whether
 // keeping that pair could legally have produced the observed response.
 if(part && part.ids.length>1 && part.width>=2 && cards.every(c=>lane(c,g)===base) &&
    played.some(n=>n>=2) && !strength(cards,[part],g)){
   const keys=new Set(cards.filter(c=>played[c]>=2).map(c=>value(c,g)));
   for(let c=0;c<54;c++){
     if(lane(c,g)!==base || played[c] || !(keys.has(value(c,g)-1)||keys.has(value(c,g)+1)))continue;
     try{follow([...cards,c,c],[part],g,cards)}catch{
       const limits=(memory.limits??={})[i]??={};
       limits[c]=Math.min(limits[c]??5,1);
     }
   }
 }
 // Do not treat a winning trump as a discard. Reads describe the suit discarded.
 const read=(memory.reads??={})[i]??={missing:{},ceilings:{}};
 for(const c of cards){
   read.voids=(read.voids||0)&~(1<<lane(c,g));
   delete read.missing[c];
 }
 const playedLane=lane(cards[0],g);
 if(cards.length===1&&playedLane!==base&&(playedLane!==4||g.win!==i)){
   const c=cards[0],r=rank(c);
   if((playedLane<4&&r===11)||c===53||
      (i===g.dealer&&g.call>=0&&playedLane===lane(g.call,g)&&(r===10||r===8)))read.voids|=1<<playedLane;
   else if(playedLane<4&&r===8){
     for(let id=0;id<52;id++)if(lane(id,g)===playedLane&&(rank(id)===3||!points(id)))read.missing[id]=0;
   }
 }
 if(part && cards.every(c=>lane(c,g)===playedLane)){
   const key=playedLane+'/'+coverShape(part),q=strength(cards,[part],g);
   if(q&&read.ceilings[key]&&beats(q,read.ceilings[key]))delete read.ceilings[key];
   const home=j=>j===g.dealer||j===priorFriend;
   const scored=cards.some(points)||g.trick.some(play=>play.cards.some(points));
   if(scored&&priorFriend!=null&&g.best&&g.win!==i&&home(i)!==home(g.win)&&
      (g.best.trump?(base===4||playedLane!==base):playedLane===base)){
     const responseLane=g.best.trump?4:base,limitKey=responseLane+'/'+coverShape(part);
     const prev=read.ceilings[limitKey];
     if(!prev||beats(prev,g.best))read.ceilings[limitKey]={...g.best};
     if(part.ids.length===1&&g.best.w===part.len){
       for(let c=0;c<54;c++)if(lane(c,g)===responseLane&&value(c,g)>g.best.k){
         read.missing[c]=Math.min(read.missing[c]??5,part.len-1);
       }
     }
   }
 }
 const limits=memory.limits?.[i];
 if(limits)for(const c of cards)if(limits[c]!=null)limits[c]=Math.max(0,limits[c]-1);
 const history=(memory.playedBySeat??={})[i]??={};
 for(const c of cards){
   history[c]=(history[c]??0)+1;
   memory.seen[c]++;
   if(lane(c,g)!==base)memory.voids[i]|=1<<base;
 }
}
const sumPoints=cards=>cards.reduce((n,c)=>n+points(c),0);
export function chooseBid(hand,g,i){
 const copies=counts(hand),sizes=nonLevelSuitCounts(hand,g.level),quality=[0,0,0,0];
 for(const c of hand){
   if(c>=52||rank(c)===g.level)continue;
   quality[suit(c)]+=0.09*rank(c)+0.17*(copies[c]-1);
 }
 const floor=g.bid?.n??0;
 const early=g.phase==='draw' && hand.length<18;
 const options=[];
 for(let s=0;s<4;s++){
   const n=copies[s*13+g.level];
   if(n<=floor || (g.bid?.i===i && g.bid.s!==s))continue;
   // With only a few cards, do not commit a short suit just because its level card arrived first.
   if(g.phase==='draw' && (hand.length<8 || sizes[s]<Math.max(...sizes)-(early?0:2)))continue;
   if(g.bid && g.bid.s!==s){
     const suitCount=sizes[s];
     if(suitCount<=12 && suitCount*10<=hand.length*3)continue;
     if(sizes[s]+1<sizes[g.bid.s])continue;
   }
   options.push({type:'bid',s,n,score:sizes[s]+quality[s]*0.35+n*0.3});
 }
 options.sort((a,b)=>b.score-a.score);
 if(!options.length)return {type:'pass'};
 const {s,n}=options[0];return {type:'bid',s,n};
}
export function chooseCall(hand,g){
 const copies=counts(hand),r=g.level===12?11:12;
 const suits=[0,1,2,3].filter(s=>s!==g.trump);
 const cost=s=>{
   const side=hand.filter(c=>lane(c,g)===s);
   const controls=side.filter(c=>value(c,g)>=10).length;
   const groups=[...new Set(side)].reduce((sum,c)=>sum+Math.floor(copies[c]/2),0);
   const signal=side.some(c=>(rank(c)===8||rank(c)===3)&&c!==13*s+r);
   const run=patterns(side,g,4).some(p=>p.ids.length>1);
   return side.length+3*controls+3*groups+5*copies[13*s+r]+4*Number(run)-Number(signal);
 };
 return suits.sort((a,b)=>cost(a)-cost(b))[0];
}
export const defaults={simulation:0.5,feed:1.4,ruffCost:7,rescue:1.65};
export function choosePlay(hand,g,i,policy=defaults,report){
 g=inferredTable(g,i);
 const copies=counts(hand),seen=g.observed?.seen??[],voids=g.observed?.voids??[];
 const buried=i===g.dealer?counts(g.kitty||[]):[];
 const sizes=[0,0,0,0,0],higher=new Map();
 for(const c of hand)sizes[lane(c,g)]++;
 const unseen=c=>Math.max(0,5-copies[c]-(seen[c]||0)-(buried[c]||0));
 const called=copies[g.call]||0;
 const shadow=seesDealerAsAlly(hand,g,i,g.friend);
 const opening=g.trick[0];
 const discount=opening?rescueDiscount(hand,g,i,g.friend,opening.i,opening.cards):0;
 const adjusted=discount-weakHandPenalty(hand,g,i,g.friend);
 const active=activeFriendScore(g,true,adjusted);
 const discard=activeFriendScore(g,false,adjusted);
 const potential=g.friend==null && i!==g.dealer && called>0;
 let partnerChoice;
 function partnerWouldPlay(cards){
   if(g.trick.length===4 && g.win===g.dealer && beats(strength(cards,g.parts,g),g.best))return false;
   // The declared-friend branch cannot enter this hypothetical decision again.
   partnerChoice??=choosePlay(hand,{...g,friend:i},i,policy);
   const tally=counts(partnerChoice);
   return cards.length===partnerChoice.length && cards.every(c=>--tally[c]>=0);
 }
 const knownVoid=(seat,s)=>Boolean(voids[seat]&(1<<s));
 const affinity=seat=>allyOf(g,i,seat,g.friend,shadow)?1:-1;
 const after=[];
 for(let k=1;k<=4-g.trick.length;k++)after.push((i+k*(g.trick.length?(g.playStep??1):4))%5);
 const caps=new Map(),covers=new Map();
 function canCover(j,s,p,key){
   const id=j+'/'+s;
   if(!caps.has(id))caps.set(id,rankCaps(g,j,s,unseen));
   const shape=id+'/'+p.n.slice().sort().join()+':'+key;
   if(!covers.has(shape))covers.set(shape,possibleCover(caps.get(id),p,key,g.observed,j,s));
   return covers.get(shape);
 }
 function canCut(j,s,p){
   return s!==4 && knownVoid(j,s) && canCover(j,4,p,-1);
 }
 // Estimate how exposed the strongest group is to the outstanding copies above it.
 function control(s,key,width){
   const id=(s*16+key)*6+width;
   if(higher.has(id))return higher.get(id);
   let rivals=0;
   for(let c=0;c<54;c++)if(lane(c,g)===s && value(c,g)>key && unseen(c)>=width)
     rivals+=(unseen(c)-width+1)/(4**(width-1));
   const probability=1/(1+0.23*rivals*after.length/4);
   higher.set(id,probability);
   return probability;
 }
 function security(s,q,parts){
   let p=control(s,q.k,q.w);
   if(s!==4 && after.some(j=>affinity(j)<0 && knownVoid(j,s) && !knownVoid(j,4) && (!parts || parts.every(part=>canCover(j,4,part,-1)))))p*=0.40;
   return p;
 }
 const topRank=g.level===12?11:12;
 const topSide=c=>lane(c,g)!==4 && rank(c)===topRank && !voids.some(mask=>mask&(1<<lane(c,g)));
 function splitCost(cards){
   let loss=0;
   for(const c of new Set(cards)){
     const used=cards.filter(x=>x===c).length;
     if(used<copies[c])loss+=2+1.6*(copies[c]-used);
   }
   return loss;
 }
 let highestTier=-Infinity;
 const shortlist=[],intents=new Map();
 function intent(name,cards,score,tier){
   const prior=intents.get(name);
   if(!prior || tier>prior.tier || (tier===prior.tier && score>prior.score))intents.set(name,{cards,score,tier,intent:name});
 }
 function remember(cards,tier,score){
   if(!g.phase||!policy.simulation||tier<highestTier)return;
   if(tier>highestTier){highestTier=tier;shortlist.length=0}
   if(shortlist.length===4 && score<=shortlist[3].score)return;
   const key=cards.slice().sort((a,b)=>a-b).join();
   if(shortlist.some(o=>o.key===key))return;
   shortlist.push({cards,tier,score,key});shortlist.sort((a,b)=>b.score-a.score);shortlist.length=Math.min(4,shortlist.length);
 }
 function decide(pick){
   if(!shortlist.length)return pick;
   const options=shortlist.slice();
   for(const entry of intents.values()){
     if(entry.tier<highestTier)continue;
     const match=options.find(o=>o.cards.length===entry.cards.length&&o.cards.every((c,k)=>c===entry.cards[k]));
     if(match)match.intent=entry.intent;else options.push(entry);
   }
   return selectBySimulation(hand,g,i,options,policy.simulation,report);
 }
 if(!g.trick.length){
   let best=-Infinity,bestTier=-1,pick;
   const seeking=i===g.dealer && g.friend==null;
   const lastLead=g.last?.[0];
   const asked=g.observed?.unansweredRescue || (lastLead && rescueLead(g,lastLead.i,lastLead.cards));
   const canAsk=seeking && !asked && unseen(g.call)>0;
   const trumpsPlayed=seen.reduce((n,count,c)=>n+(lane(c,g)===4?count:0),0);
   // Five decks contain 90 trumps. Sixteen played is often still the opening.
   // Count outstanding copies from this seat's information, including unknown kitty cards.
   let outsideTrumps=0;
   if(copies[52]||copies[53]){
     for(let c=0;c<54;c++)if(lane(c,g)===4)outsideTrumps+=unseen(c);
   }
   const saveSingleJoker=trumpsPlayed<16||(hand.length>6&&outsideTrumps>=16);
   const optionalReveal=potential && hand.some(c=>c!==g.call);
   const probe=g.friend==null && g.call>=0 ? suit(g.call)*13+(g.level===12?10:11) : -1;
   const holdProbe=probe>=0 && lane(probe,g)!==4;
   const rivals=after.filter(j=>affinity(j)<0);
   for(const p of patterns(hand,g,hand.length)){
     if(holdProbe && p.len>1 && p.ids.includes(probe))continue;
     if(optionalReveal && p.cards.includes(g.call) && (active<0 || !partnerWouldPlay(p.cards)))continue;
     const s=lane(p.cards[0],g);
     const friendCut=after.some(j=>affinity(j)>0.8&&canCut(j,s,p));
     const enemyCut=rivals.some(j=>canCut(j,s,p));
     const higherOut=rivals.some(j=>canCover(j,s,p,p.key));
     const safe=(higherOut?control(s,p.key,p.width):1)*(enemyCut ? .4 : 1);
     const pts=sumPoints(p.cards);
     let score=16*safe+0.32*p.key+2.1*(p.len-1)+1.1*(p.width-1)-splitCost(p.cards);
     if(i!==g.dealer && g.friend==null && p.cards.includes(g.call))score+=active;
     score+=pts*(safe-0.65)*0.85;
     if(p.ids.length===1 && topSide(p.cards[0]))score+=10;
     if(s===4)score-=sizes[4]<hand.length*0.45?8:3;
     if(enemyCut)score-=9+0.45*pts;
     if(friendCut&&!enemyCut)score+=8+pts*0.9;
     const rescue=canAsk && !enemyCut && rescueLead(g,i,p.cards) && (pts || copies[p.cards[0]]===1);
     if(rescue)
       score+=policy.rescue*(12+(1-safe)*4);
     if(canAsk && s===suit(g.call) && (p.len>1 || !pts) && sizes[s]<hand.length)score-=22;
     if(p.len===hand.length)score+=25;
     const handoff=friendCut&&!enemyCut;
     const kind=leadClass(p,g,topSide(p.cards[0]),!higherOut&&!enemyCut);
     const tiers={'副牌顶张':7,'绝对大':5,'相对大':4,'赌牌':2,'送分':0,'送非分':1};
     let tier=tiers[kind];
     if(handoff && kind==='送分')tier=Math.max(tier,3.6);
     if(rescue)tier=Math.max(tier,rank(p.cards[0])===8?3.3:rank(p.cards[0])===3?3.2:3.1);
     const nextSeat=after[0],top=s===4?53:s*13+topRank;
     if(g.friend!=null && affinity(nextSeat)>0 && p.len===1 && p.key<8 && !pts &&
        !enemyCut && !knownVoid(nextSeat,s) && !g.observed?.playedBySeat?.[nextSeat]?.[top] &&
        unseen(top)>0 && canCover(nextSeat,s,p,value(top,g)-1)){
       tier=Math.max(tier,3);score-=p.key;
     }
     const card=p.cards[0];
     if(holdProbe && card===probe)tier=6.5;
     if(p.len===1 && card>=52 && saveSingleJoker)tier=-1;
     if(handoff && after.some(j=>affinity(j)>.8 && canCut(j,s,p) && !g.observed?.led?.[j]))score+=5;
     remember(p.cards,tier,score);
     if(tier>bestTier || (tier===bestTier && score>best)){bestTier=tier;best=score;pick=p.cards}
   }
   return decide(pick);
 }
 const lead=g.trick[0],base=lane(lead.cards[0],g),n=lead.cards.length;
 const own=hand.filter(c=>lane(c,g)===base),leader=affinity(g.win);
 const transfer=partnerSingleReply(hand,g.parts,g,g.best,g.win,i,g.friend,lead.i);
 if(transfer!==null)return [transfer];
 const last=hand.length===n;
 const pot=g.trick.reduce((v,p)=>v+sumPoints(p.cards),0);
 let leaderSafety=security(g.best.trump?4:base,g.best,g.parts);
 const enemyHigh=base!==4 && !g.best.trump && g.parts.length===1 &&
   after.some(j=>affinity(j)<0 && !knownVoid(j,base) && (
     g.parts[0].ids.length===1 ? handCanBeBeaten(j) :
     g.best.w===g.parts[0].width && canCover(j,base,g.parts[0],g.best.k)));
 function handCanBeBeaten(j){
   let available=0;
   for(let c=0;c<52;c++)if(lane(c,g)===base && value(c,g)>g.best.k){
     const max=Math.min(unseen(c),g.observed?.limits?.[j]?.[c]??5);
     if(max>=g.best.w && !(g.best.w>=2 && (g.observed?.noPairs?.[j]&(1<<base))))available+=Math.floor(max/g.best.w);
   }
   return available>=3;
 }
 let threat=enemyHigh || base!==4 && after.some(j=>affinity(j)<0 && knownVoid(j,base) && g.parts.every(p=>canCover(j,4,p,-1)));
 const protect=leader>0.75 && base!==4;
 // In the endgame we can distinguish an outside trump pair from a pair
 // likely to be held by a void opponent. Keep ordinary winning ruffs in play.
 if(protect&&threat&&g.friend!=null&&!g.best.trump&&!own.length&&n===2&&g.parts.length===1&&
    g.parts[0].width===2&&hand.length<=12&&hand.some(points)&&
    !hand.some(c=>lane(c,g)===4&&copies[c]>=2)){
   const safety=sampledPairSafety(hand,g,i,after.filter(j=>affinity(j)<0));
   if(safety!=null){
     leaderSafety=safety;
     if(safety>=2/3)threat=false;
   }
 }
 const quietFeed=g.friend==null && i!==g.dealer && shadow && g.win===g.dealer && leaderSafety>=.70 && !threat;
 const feed=quietFeed || !threat && leader>0.75 && leaderSafety>=0.55;
 function waste(c){
   const s=lane(c,g);
   return (s===4?90:0)+(feed?-3*policy.feed:2.6)*points(c)+
     4*(copies[c]-1)+0.40*value(c,g)+0.18*sizes[s]+(c===g.call&&g.friend==null&&i!==g.dealer?15:0);
 }
 const sorted=hand.slice().sort((a,b)=>waste(a)-waste(b)||a-b);
 let fallback=follow(sorted,g.parts,g);
 let reserve=false;
 if(potential){
   const rest=sorted.filter(c=>c!==g.call);
   if(rest.length>=n){
     const alternative=follow(rest,g.parts,g);
     try{follow(hand,g.parts,g,alternative);fallback=alternative;reserve=true}catch{}
   }
 }
 const response=rescueReply(hand,g,i,lead.i,lead.cards,g.best,g.friend,g.win,after.length,discount);
 if(response!==null && (response!==g.call || !reserve || partnerWouldPlay([response])))return [response];
 const dealerPair=g.win===g.dealer && g.best.w===2 && n===2 && !g.best.trump &&
   g.best.k===value(g.call,g)-1 && base===lane(g.call,g);
 // Sorting alone cannot choose a scoring pair or a safe winning pair.
 // Always retain the compulsory fallback; additional candidates must pass the same rules as human moves.
 const purePairTractor=g.parts.length===1 && g.parts[0].width===2 && g.parts[0].ids.length>1;
 const surplusCopies=cards=>counts(cards).filter(n=>n>=3 && n%2===1).length;
 if(leader<0)fallback=saveTractorPoints(hand,fallback,g.parts,g,g.best,reserve?g.call:null);
 const fallbackSurplus=purePairTractor?surplusCopies(fallback):0;
 let best=-Infinity,bestTier=-Infinity,pick=fallback;
 // Compare only legal winning ruffs. The ordinary follow policy still
 // decides whether to ruff or let the current winner take the trick.
 let preferredRuff;
 const otherVoid=j=>knownVoid(j,base)||g.trick.some(p=>p.i===j&&p.cards.some(c=>lane(c,g)!==base));
 const overruff=after.some(j=>affinity(j)<0&&otherVoid(j)&&g.parts.every(p=>canCover(j,4,p,-1)));
 const soleVoid=base!==4 && ![0,1,2,3,4].some(j=>j!==i&&otherVoid(j));
 function consider(cards,check,selectedRuff=false){
   if(check && own.length>n && n>1){
     try{follow(hand,g.parts,g,cards)}catch{return}
   }
   if(leader<0 && cards!==fallback)cards=saveTractorPoints(hand,cards,g.parts,g,g.best,reserve?g.call:null);
   const q=strength(cards,g.parts,g),win=beats(q,g.best),pts=sumPoints(cards);
   if(reserve && cards.includes(g.call) &&
      ((win?active:discard)<0 || (dealerPair && win) || !partnerWouldPlay(cards)))return;
   if(check && !own.length && !win)return;
   if(check && !win && purePairTractor && surplusCopies(cards)>fallbackSurplus)return;
   const trump=cards.filter(c=>lane(c,g)===4).length;
   const ruff=win && q.trump && base!==4;
   const safe=(ruff && !overruff) ? .95 : win ? security(q.trump?4:base,q,g.parts):leaderSafety;
   let score=(win?1:leader)*safe*(pot+pts+7+(last?32:0));
   if(!win)score-=cards.filter(topSide).length*6;
   if(!win && leader<0.75)score-=pts*0.85;
   if(!win && feed)score+=pts*policy.feed;
   if(quietFeed && !win && !cards.includes(g.call))score+=pts*1.8;
   // A level card or joker used on a losing trump trick consumes a future control.
   if(!win && base===4)score-=cards.filter(c=>c>=52 || rank(c)===g.level).length*8;
   score-=splitCost(cards)+cards.reduce((v,c)=>v+0.25*value(c,g)+0.10*sizes[lane(c,g)],0);
   if(trump && base!==4)score-=trump*(win?policy.ruffCost:30);
   if(win && leader>0.75 && leaderSafety>0.6)score-=12;
   if(called && g.friend==null && i!==g.dealer && cards.includes(g.call)){
     score+=win?active:discard;
   }
   if(ruff && !own.length && !selectedRuff){
     const order=ruffPreference(q,cards,overruff,soleVoid);
     if(!preferredRuff || order>preferredRuff.order || (order===preferredRuff.order && score>preferredRuff.score))
       preferredRuff={order,score,cards};
     return;
   }
   const tier=protect?(threat?(ruff?10000:0)-pts:(ruff?-1:0)):0;
   if(g.phase&&called&&i!==g.dealer&&g.friend==null)intent(cards.includes(g.call)?'现在认友':'保留朋友牌',cards,score,tier);
   remember(cards,tier,score);
   if(tier>bestTier || (tier===bestTier && score>best)){bestTier=tier;best=score;pick=cards}
 }
 consider(fallback,false);
 if(g.phase && called && g.friend==null && i!==g.dealer){
   for(const reveal of [true,false]){
     const order=sorted.slice().sort((a,b)=>(Number(b===g.call)-Number(a===g.call))*(reveal?1:-1));
     const proposal=follow(order,g.parts,g);
     try{follow(hand,g.parts,g,proposal);consider(proposal,false)}catch{}
   }
 }
 if(protect && threat){
   const plain=hand.filter(c=>!points(c)).sort((a,b)=>waste(a)-waste(b));
   if(plain.length>=n){
     const alternative=follow(plain,g.parts,g);
     try{follow(hand,g.parts,g,alternative);consider(alternative,false)}catch{}
   }
 }
 if(own.length===n || (own.length>0&&own.length<n))return decide(pick);
 const pool=own.length?own:hand.filter(c=>lane(c,g)===4);
 if(pool.length<n)return decide(pick);
 // Even with no winning ruff, prefer side discards over a losing all-trump play.
 const candidates=g.parts.length===1?patterns(pool,g,n).filter(q=>q.len===n).map(q=>q.cards):matchThrow(pool,g.parts,g,{remaining:384});
 if(own.length>n && n>1)consider(sorted.filter(c=>lane(c,g)===base).slice(0,n),true);
 for(const cards of candidates)consider(cards,true);
 if(preferredRuff)consider(preferredRuff.cards,false,true);
 return decide(pick);
}
