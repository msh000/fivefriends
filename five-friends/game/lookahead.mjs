import {kittySize,bottomFactor} from './solo-variants.mjs';
import {rescueDiscount,weakHandPenalty} from './rescue-strength.mjs';
import {saveTractorPoints,allyOf,partnerSingleReply,ruffPreference,seesDealerAsAlly} from './tactics.mjs';
import {violatesRun} from './hand-knowledge.mjs';
import {activeFriendScore,rescueReply} from './rescue.mjs';
import {counts,lane,value,points,remove,whole,patterns,follow,strength,beats} from './rules.mjs';

export function randomSource(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
}

// A seat that already followed this trick holds one trick fewer cards.
export function sampleHands(hand,g,seat,random){
 const sizes=Array(5).fill(hand.length);
 for(const p of g.trick)sizes[p.i]-=g.trick[0].cards.length;
 const pool=counts(hand),seen=g.observed?.seen||[];
 if(seat===g.dealer)for(const c of g.kitty||[])pool[c]++;
 const spare=sizes.concat(seat===g.dealer?0:kittySize(g));spare[seat]=0;
 const hands=Array.from({length:6},()=>[]),copies=hands.map(()=>Array(54).fill(0));
 function put(i,c){hands[i].push(c);copies[i][c]++;spare[i]--}
 const rest=[];
 for(let c=0;c<54;c++){
   let n=5-pool[c]-(seen[c]||0);
   for(let i=0;i<5;i++){
     const bid=g.shownBids?.[i];
     if(i===seat||i===g.dealer||!bid||bid.s*13+g.level!==c)continue;
     const held=g.observed?.bidRemaining?.[i]??(seen[c]?0:bid.n);
     if(held>n||held>spare[i])return null;
     for(let k=0;k<held;k++)put(i,c);
     n-=held;
   }
   if(n<0)return null;
   const l=lane(c,g),allowed=spare.map((_,i)=>i).filter(i=>spare[i]>0 && !(i<5 && (g.observed?.voids?.[i]&(1<<l))));
   for(let k=0;k<n;k++)rest.push({c,l,allowed,order:random()});
 }
 if(rest.length!==spare.reduce((a,b)=>a+b,0))return null;
 rest.sort((a,b)=>a.allowed.length-b.allowed.length||a.order-b.order);
 for(const {c,l,allowed} of rest){
   let weight=0,pick=-1;
   for(const i of allowed){
     if(!spare[i]||copies[i][c]>=(g.observed?.limits?.[i]?.[c]??5)||(i<5 && copies[i][c] && (g.observed?.noPairs?.[i]&(1<<l))))continue;
     weight+=spare[i];if(random()*weight<spare[i])pick=i;
   }
   if(pick<0)return null;
   put(pick,c);
 }
 for(const [j,lanes] of Object.entries(g.observed?.runsMissing??{})){
   if(Number(j)===seat)continue;
   for(const s of Object.keys(lanes)){
     const sequence=Array(16).fill(0);
     for(const c of hands[j])if(lane(c,g)===Number(s)){
       const k=value(c,g);sequence[k]=Math.max(sequence[k],copies[j][c]);
     }
     if(violatesRun(g.observed,j,s,sequence))return null;
   }
 }
 hands[seat]=hand;return hands;
}

// For a side pair that our seat cannot ruff, only the opponents still to act
// can take the points. Each possible deal uses the same public follow constraints.
export function sampledPairSafety(hand,g,seat,enemies){
 const random=randomSource(counts(hand).reduce((seed,n)=>Math.imul(seed,31)+n|0,seat+17));
 const base=lane(g.parts[0].cards[0],g);
 let samples=0,losses=0;
 for(let attempt=0;attempt<64&&samples<24;attempt++){
   const world=sampleHands(hand,g,seat,random);
   if(!world)continue;
   samples++;
   if(enemies.some(j=>{
     const side=world[j].filter(c=>lane(c,g)===base);
     // A single card of the led suit must be followed, so a trump pair cannot win.
     const pool=side.length?side:world[j].filter(c=>lane(c,g)===4);
     return pool.some((c,k)=>pool.indexOf(c)<k&&beats(strength([c,c],g.parts,g),g.best));
   }))losses++;
 }
 return samples>=12?1-losses/samples:null;
}

function reply(hand,parts,g,best,winner,seat,friend,behind,leader){
 const base=lane(parts[0].cards[0],g),n=parts.reduce((s,p)=>s+p.len,0);
 const transfer=partnerSingleReply(hand,parts,g,best,winner,seat,friend,leader);
 if(transfer!==null)return [transfer];
 const passive=seesDealerAsAlly(hand,g,seat,friend);
 const side=i=>allyOf(g,seat,i,friend,passive);
 const ally=side(winner);
 const cost=c=>(friend==null && seat!==g.dealer && c===g.call?35:0)+(lane(c,g)===4?20:0)+value(c,g)*.3+(ally?-2:2)*points(c);
 const single=n===1 && friend==null && seat!==g.dealer && hand.includes(g.call);
 const discount=single?rescueDiscount(hand,g,seat,friend,leader,parts[0].cards):0;
 const adjusted=discount-weakHandPenalty(hand,g,seat,friend);
 if(single){
   const response=rescueReply(hand,g,seat,leader,parts[0].cards,best,friend,winner,behind.length,discount);
   if(response!==null && (response!==g.call || winner!==g.dealer))return [response];
 }
 const sorted=hand.slice().sort((a,b)=>cost(a)-cost(b));
 let first=follow(sorted,parts,g);
 const protect=friend==null && seat!==g.dealer && hand.includes(g.call);
 let reserve=false;
 if(protect){
   const rest=sorted.filter(c=>c!==g.call);
   if(rest.length>=n){
     const alternative=follow(rest,parts,g);
     try{
       follow(hand,parts,g,alternative);reserve=true;
       if(first.includes(g.call)){
         const winning=beats(strength(first,parts,g),best);
         if(activeFriendScore(g,winning,adjusted)<0 || (winning && winner===g.dealer))first=alternative;
       }
     }catch{}
   }
 }
 if(!ally)first=saveTractorPoints(hand,first,parts,g,best,reserve?g.call:null);
 const own=sorted.filter(c=>lane(c,g)===base);
 const exposed=ally && !own.length && !best.trump && behind.some(j=>side(j)!==side(seat) &&
   ((g.observed?.voids?.[j]&(1<<base)) || (parts.length===1 && parts[0].ids.length===1 &&
     Array.from({length:13},(_,k)=>13*base+k).some(c=>lane(c,g)===base && value(c,g)>best.k &&
       5-(g.observed?.seen?.[c]||0)-hand.filter(x=>x===c).length>=best.w))));
 if((ally&&!exposed)||parts.length!==1||own.length===n||(own.length&&own.length<n))return first;
 const pool=own.length?own:sorted.filter(c=>lane(c,g)===4);
 const options=n===1?pool.map(c=>[c]):patterns(pool,g,n).filter(q=>q.len===n).map(q=>q.cards);
 const knownVoid=j=>Boolean(g.observed?.voids?.[j]&(1<<base));
 const enemyBehind=behind.some(j=>!side(j)&&knownVoid(j)&&!(g.observed?.voids?.[j]&16) &&
   !(parts[0].width>=2 && (g.observed?.noPairs?.[j]&16)));
 const soleVoid=![0,1,2,3,4].some(j=>j!==seat && knownVoid(j));
 let ruff,priority=-Infinity;
 for(const cards of options){
   if(reserve && cards.includes(g.call) && (activeFriendScore(g,true,adjusted)<0 || winner===g.dealer))continue;
   const q=strength(cards,parts,g);
   if(!beats(q,best))continue;
   if(own.length && n>1){try{follow(hand,parts,g,cards)}catch{continue}}
   if(own.length || base===4)return cards;
   const order=ruffPreference(q,cards,enemyBehind,soleVoid);
   if(order>priority){priority=order;ruff=cards}
 }
 return ruff??first;
}

// The trick winner leads a bounded group and the
// remaining seats respond in order. All hands here belong to the sampled deal.
function continuation(hands,winner,g,friend){
 const h=hands[winner];
 if(!h.length)return null;
 const rating=c=>value(c,g)+(lane(c,g)===4?-2:0);
 const preserve=friend==null && winner!==g.dealer && activeFriendScore(g,true,-weakHandPenalty(h,g,winner,friend))<0 && h.some(c=>c!==g.call);
 const lead=patterns(preserve?h.filter(c=>c!==g.call):h,g,6).reduce((best,q)=>{
   const merit=p=>rating(p.cards[p.cards.length-1])+2*p.len+1.5*p.width;
   return merit(q)>merit(best)?q:best;
 }).cards;
 const parts=[whole(lead,g)];
 let best=strength(lead,parts,g),next=winner,pot=lead.reduce((s,c)=>s+points(c),0);
 for(let step=0;step<5;step++){
   const i=(winner+4*step)%5;
   const play=step?reply(hands[i],parts,g,best,next,i,friend,Array.from({length:4-step},(_,k)=>(i+4*(k+1))%5),winner):lead;
   if(friend==null && i!==g.dealer && play.includes(g.call))friend=i;
   if(step){
     pot+=play.reduce((s,c)=>s+points(c),0);const q=strength(play,parts,g);
     if(beats(q,best)){best=q;next=i}
   }
 }
 return {winner:next,friend,pot};
}
function alignment(winner,seat,friend,g,world){
 return allyOf(g,seat,winner,friend,seesDealerAsAlly(world[seat],g,seat,friend))?1:-1;
}

export function selectBySimulation(hand,g,seat,options,weight,report,{samples=4,maxCards=6}={}){
 const first=options[0].cards;
 if(!weight||options.length<2||!g.phase)return first;
 // Bound the online search; longer structures still use the full rule-based player.
 if(g.trick[0]?.cards.length>maxCards||options.some(o=>o.cards.length>maxCards))return first;
 const seed=hand.reduce((s,c)=>Math.imul(s,31)+c|0,seat+17);
 const random=randomSource(seed),worlds=[];
 for(let attempt=0;attempt<3*samples&&worlds.length<samples;attempt++){
   const world=sampleHands(hand,g,seat,random);if(world)worlds.push(world);
 }
 if(!worlds.length)return first;
 const rows=options.map(({cards,score,intent})=>{
   const parts=g.trick.length?g.parts:[whole(cards,g)];
   const wins=Array(5).fill(0);let utility=0;
   for(const world of worlds){
     let friend=g.friend,best=g.best,winner=g.win;
     const remaining=world.slice(0,5);
     let pot=g.trick.reduce((v,p)=>v+p.cards.reduce((s,c)=>s+points(c),0),0);
     for(let step=0;step<5-g.trick.length;step++){
       const i=(seat+4*step)%5;
       const play=step?reply(world[i],parts,g,best,winner,i,friend,Array.from({length:4-step-g.trick.length},(_,k)=>(i+4*(k+1))%5),g.trick[0]?.i??seat):cards;
       if(friend==null&&i!==g.dealer&&play.includes(g.call))friend=i;
       const q=strength(play,parts,g);
       if((!step&&!g.trick.length)||beats(q,best)){winner=i;best=q}
       remaining[i]=remove(world[i],play);
       pot+=play.reduce((s,c)=>s+points(c),0);
     }
     wins[winner]++;
     const affinity=alignment(winner,seat,friend,g,world);
     const last=hand.length===cards.length;
     if(last){
       const kitty=seat===g.dealer?g.kitty:world[5];
       pot+=kitty.reduce((sum,c)=>sum+points(c),0)*bottomFactor(g,best.trump,cards.length)*
         (winner===g.dealer||winner===friend?0:1);
     }
     const defenders=(g.scores||[]).reduce((s,v,i)=>s+(i===g.dealer||i===friend?(g.pen?.[i]||0):v-(g.pen?.[i]||0)),0);
     const threshold=friend!=null && [120,240,360,480].some(t=>defenders<t && defenders+pot>=t);
     utility+=affinity*(pot+8+(last?24:0)+(threshold?12:0));
     if(g.friend!=null && winner!==seat && affinity>0 && !g.observed?.led?.[winner])utility+=6;
     const next=continuation(remaining,winner,g,friend);
     if(next)utility+=.35*alignment(next.winner,seat,next.friend,g,remaining)*(next.pot+6);
   }
   return {cards,score:score+weight*utility/worlds.length,wins,intent};
 });
 rows.sort((a,b)=>b.score-a.score);
 if(report)report({samples:worlds.length,options:rows});
 return rows[0].cards;
}

// V3: each finalist sees identical hypothetical hands sampled only from public
// information. No persistence, learning or access to the table's private hands.
export function endgameSearch(hand,g,seat,options){
 const rng=randomSource(counts(hand).reduce((v,x)=>Math.imul(v,31)+x|0,seat+71));
 const worlds=[],limit=hand.length<=7?8:5;
 for(let j=0;j<limit*4&&worlds.length<limit;j++){
   const w=sampleHands(hand,g,seat,rng);if(w)worlds.push(w);
 }
 const depth=hand.length<=5?hand.length:hand.length<=10?4:3;
 const pts=a=>a.reduce((v,c)=>v+points(c),0);
 const defenders=(scores,f)=>scores.reduce((a,v,j)=>a+(j===g.dealer||j===f?(g.pen?.[j]??0):v-(g.pen?.[j]??0)),0);
 function forecast(world,first,wins){
   const hands=world.slice(0,5),scores=g.scores.slice();
   const seen=(g.observed?.seen??Array(54).fill(0)).slice();
   const voids=(g.observed?.voids??Array(5).fill(0)).slice();
   const table={...g,scores,observed:{...g.observed,seen,voids}};
   let friend=g.friend,leader=seat,merit=0;
   for(let t=0;t<depth;t++){
     const earlier=t===0?g.trick:[];
     const opening=earlier[0]?.i??leader;
     let pot=earlier.reduce((a,p)=>a+pts(p.cards),0);
     let cards=first;
     if(t){
       const h=hands[leader];
       const ideas=patterns(h,table,Math.min(6,h.length));
       let high=-Infinity;
       for(const p of ideas){
         const v=p.key+p.len*1.8+p.width-(lane(p.cards[0],table)===4?2:0)-
           (friend==null&&leader!==g.dealer&&p.cards.includes(g.call)?6:0);
         if(v>high){high=v;cards=p.cards}
       }
     }
     const parts=earlier.length?g.parts:[whole(cards,table)];
     const base=lane(parts[0].cards[0],table);
     let winner=earlier.length?g.win:leader,best=earlier.length?g.best:null;
     for(let step=0;step<5-earlier.length;step++){
       const j=(leader+step*4)%5;
       const play=step?reply(hands[j],parts,table,best,winner,j,friend,
         Array.from({length:4-earlier.length-step},(_,k)=>(j+4*(k+1))%5),opening):cards;
       if(friend==null&&j!==g.dealer&&play.includes(g.call))friend=j;
       const q=strength(play,parts,table);
       if(!best||beats(q,best)){winner=j;best=q}
       hands[j]=remove(hands[j],play);pot+=pts(play);
       for(const c of play){seen[c]++;if(lane(c,table)!==base)voids[j]|=1<<base}
     }
     if(!t)wins[winner]++;
     const home=i=>i===g.dealer||i===friend;
     const ally=friend!=null?home(seat)===home(winner):seat===winner;
     const last=!hands[winner].length;
     if(last&&!home(winner))pot+=pts(seat===g.dealer?g.kitty:world[5])*bottomFactor(table,best.trump,cards.length);
     const before=defenders(scores,friend);scores[winner]+=pot;
     const after=defenders(scores,friend);
     const crosses=friend!=null&&before<240&&after>=240;
     merit+=(ally?1:-1)*(pot+7+(crosses?50:0))*(.72**t);
     if(last){
       merit+=((after>=240)!==home(seat)?1:-1)*90;
       break;
     }
     leader=winner;table.friend=friend;
   }
   return merit;
 }
 const rows=options.map(({cards,intent,score})=>{
    const wins=Array(5).fill(0);
    const total=worlds.reduce((v,w)=>v+forecast(w,cards,wins),0);
    return {cards,intent,wins,score:score+Math.max(-2,Math.min(2,.025*total/Math.max(1,worlds.length)))};
 });
 return {samples:worlds.length,options:rows,depth};
}
