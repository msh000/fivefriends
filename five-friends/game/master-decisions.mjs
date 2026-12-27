import {lane,counts,points,value,strength,beats,whole} from './rules.mjs';
import {rankCaps,possibleCover} from './hand-knowledge.mjs';
import {endgameSearch,selectBySimulation} from './lookahead.mjs';

const sum=a=>a.reduce((n,c)=>n+points(c),0);
const seats=[0,1,2,3,4];
export function publicTable(g,s){
 return {phase:'play',solo:g.solo,variant:g.variant,trump:g.trump,level:g.level,call:g.call,friend:g.friend,dealer:g.dealer,
   scores:g.scores,pen:g.pen,observed:g.observed,shownBids:g.shownBids,kitty:s.kitty,
   trick:s.trick,parts:s.parts,win:s.win,best:s.best,playStep:4};
}
function defenderPoints(g,friend){
 return g.scores.reduce((p,v,i)=>p+((i===friend||i===g.dealer)?g.pen[i]:v-g.pen[i]),0);
}
// Restrict only voluntary play of the actual called face. Playing A in
// another suit, holding a dealer's own copy or following by force is unaffected.
function cautiousCall(g,s,rows,pot){
 const {hand,i,dealer,friend,call}=s;
 if(friend!=null||i===dealer||!hand.includes(call))return rows;
 const keep=rows.filter(r=>!r.cards.includes(call));
 if(!keep.length)return rows;
 const projected=defenderPoints(g,i);
 const dealerBank=g.scores[dealer],controls=hand.filter(c=>value(c,g)>=12).length;
 const solid=controls>=Math.max(1,Math.ceil(hand.length/8));
 const late=hand.length<=10;
 const reservesWin=keep.some(r=>r.win);
 const bank=dealerBank+g.scores[i];
 const exposed=s.trick.some(p=>lane(p.cards[0],s)===lane(call,s))&&
   seats.some(j=>j!==i&&!s.trick.some(p=>p.i===j)&&(s.voids[j]&(1<<lane(call,s)))&&!(s.voids[j]&16));
 const last=s.trick.length===4;
 return rows.filter(r=>{
   if(!r.cards.includes(call))return true;
   // Joining a dealer who would already have lost cannot recover the game.
   if(projected>=240)return false;
   if(!s.trick.length){
     // A strong multi-card lead is not a passive discard.
     return r.cards.length>=2&&bank>=200&&dealerBank>=100&&projected<180&&solid;
   }
   if(!r.win){
     // Voluntary off-suit reveal is reserved for a very strong dealer in
     // last position with a large secure pot, not merely a current lead.
     return s.trick.length===4&&s.win===dealer&&late&&solid&&dealerBank>=180&&
       projected<180&&pot>=25&&r.cards.filter(c=>c===call).length===1;
   }
   if(reservesWin||exposed)return false;
   const threshold=projected+pot>=240;
   const valuable=pot>=20||(pot>=10&&dealerBank>=100);
   if(s.win===dealer){
     // Require an actual dealer lead in the called suit and a strong side.
     return !last&&s.trick[0].i===dealer&&s.trick[0].cards.length===1&&
       dealerBank>=150&&solid&&pot>=10&&projected<180;
   }
   if(last)return threshold||valuable||(solid&&pot>=10&&dealerBank>=80);
   return (threshold||valuable)&&solid&&(dealerBank>=80||bank>=180||threshold);
 });
}
export function decideV3(g,e,raw,report){
 const {s,moves}=e,table=publicTable(g,s),i=s.i;
 const known=s.friend!=null,lead=!s.trick.length,lastSeat=s.trick.length===4;
 const home=j=>j===s.dealer||j===s.friend;
 const ally=j=>i===j||(known&&home(i)===home(j));
 const sideAhead=!lead&&ally(s.win),late=s.hand.length<=15;
 const remaining=seats.filter(j=>j!==i&&!s.trick.some(p=>p.i===j)&&!ally(j));
 const pot=s.trick.reduce((a,r)=>a+sum(r.cards),0);
 const total=defenderPoints(g,s.friend);
 const held=counts(s.hand),buried=counts(s.kitty);
 const left=c=>Math.max(0,5-held[c]-s.seen[c]-buried[c]);
 const caps=new Map();
 function ranks(j,l){
   const id=j*5+l;
   if(!caps.has(id))caps.set(id,rankCaps(table,j,l,left));
   return caps.get(id);
 }
 function threat(part,q,l){
   if(!part||!q)return 0;
   let risk=0;
   for(const j of remaining){
     const direct=possibleCover(ranks(j,l),part,q.k,g.observed,j,l);
     const voidSuit=(s.voids[j]&(1<<l))!==0;
     const cut=l!==4&&voidSuit&&possibleCover(ranks(j,4),part,-1,g.observed,j,4);
     if(cut)risk+=1;
     else if(direct)risk+=.5;
   }
   return Math.min(1,risk);
 }
 const all=moves.map((cards,k)=>{
   const q=lead?null:strength(cards,s.parts,s);
   const win=!lead&&!!beats(q,s.best);
   const used=counts(cards);
   const broken=[...new Set(cards)].filter(c=>held[c]===2&&used[c]===1).length;
   const part=lead?whole(cards,s):null;
   return {cards,intent:k,score:raw[k],q,win,pt:sum(cards),broken,part,run:part?.ids.length>1};
 });
 let rows=cautiousCall(g,s,all,pot);
 const mustSecure=late||pot>=10||(known&&total<240&&total+pot>=240);
 const rank=rows=>rows.sort((a,b)=>b.score-a.score||a.intent-b.intent);
 if(!lead&&known&&lastSeat){
   // At the last seat the winner is known. Take the trick for our side
   // when possible. Among safe choices pass points, otherwise shed none.
   const winning=rows.filter(r=>r.win);
   if(!sideAhead&&winning.length)rows=winning;
   const secured=sideAhead||winning.length>0;
   const best=(secured?Math.max:Math.min)(...rows.map(r=>r.pt));
   rows=rows.filter(r=>r.pt===best);
   if(sideAhead&&rows.some(r=>!r.win)&&!late)rows=rows.filter(r=>!r.win);
 }else if(!lead&&known&&!sideAhead&&mustSecure&&rows.some(r=>r.win)){
   rows=rows.filter(r=>r.win);
 }
 if(!lead&&known&&mustSecure&&remaining.length&&s.parts.length===1){
   // Protect an expensive trick if an unbeatable trump is available.
   const assured=rows.filter(r=>r.win&&r.q.trump&&r.q.w===s.parts[0].width&&
     !threat(s.parts[0],r.q,4));
   if(!sideAhead&&assured.length)rows=assured;
 }
 for(const r of rows){
   r.score-=.55*r.broken;
   if(lead&&r.run){
     const l=lane(r.cards[0],s);
     const risk=threat(r.part,{w:r.part.width,k:r.part.key},l);
     r.score-=risk*(.55+Math.min(1.8,r.pt*.045)+Math.min(.55,r.cards.length*.06));
   }
   if(!lead&&known&&!lastSeat){
     if(!sideAhead&&!r.win)r.score-=Math.min(3,r.pt*.12);
     if(r.win&&mustSecure&&s.parts.length===1)
       r.score-=threat(s.parts[0],r.q,lane(r.cards[0],s))*(pot>=20?1.4:.65);
     if(sideAhead&&!r.win&&s.parts.length===1){
       const danger=threat(s.parts[0],s.best,s.best.trump?4:lane(s.trick[0].cards[0],s));
       r.score+=Math.min(1.2,.07*r.pt)*(1-danger);
     }
   }
 }
 rank(rows);
 const before=rows[0].intent;
 const tacticalRun=rows[0].run;
 const contenders=rows.slice(0,late?4:3).filter(r=>r.score>=rows[0].score-(late||tacticalRun?4:2.4));
 if(tacticalRun&&contenders.every(r=>r.run)){
   const alternative=rows.find(r=>!r.run);
   if(alternative)contenders.push(alternative);
 }
 let samples=0,depth=0;
 if(contenders.length>=2&&(late||pot>0||rows[0].run||(lead&&s.hand.length<=26))){
   let result;
   if(late){
     result=endgameSearch(s.hand,table,i,contenders);
   }else{
     selectBySimulation(s.hand,table,i,contenders,.019,r=>{result=r},tacticalRun?{samples:8,maxCards:12}:undefined);
   }
   if(result?.samples){
     samples=result.samples;depth=result.depth??2;
     for(const option of result.options){
       const row=all[option.intent],limit=late?2:1;
       row.score+=Math.max(-limit,Math.min(limit,option.score-row.score));
       if(row.run&&samples>=4){
         const lost=option.wins.reduce((n,v,j)=>n+(ally(j)?0:v),0)/samples;
         row.score-=Math.max(0,lost-.35)*(1.5+Math.min(2,row.pt/10));
       }
     }
     rank(rows);
     if(report)report({samples,depth,options:result.options.map(o=>({...o,score:all[o.intent].score,intent:'大师推演'})).sort((a,b)=>b.score-a.score)});
   }
 }
 const scores=moves.map(()=>-Infinity);
 for(const row of rows)scores[row.intent]=row.score;
 return {scores,samples,depth,changed:Number(before!==rows[0].intent)};
}
