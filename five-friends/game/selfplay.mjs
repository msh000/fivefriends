import {room,act,tick,suggestion} from './table.mjs';
import {choosePlay,chooseCall} from './strategy.mjs';
import {randomSource} from './lookahead.mjs';

export function opening(seed){
 const random=randomSource(seed),deck=Array.from({length:270},(_,i)=>i%54);
 for(let i=269;i;i--){const j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
 const g=room('training','0');act(g,0,{type:'start'});
 g.level=seed%13;g.dealer=seed%5;g.turn=g.dealer;g.phase='bid';g.kitty=deck.slice(265);
 g.hands=Array.from({length:5},(_,i)=>deck.slice(53*i,53*i+53));g.stock=g.hands.map(()=>[]);
 // A fixed dealer models an established table. Everyone bids with the live policy.
 g.round=2;
 let before;
 do{
   before=g.bid;
   for(let offset=0;offset<5;offset++){
     const seat=(g.dealer+4*offset)%5,action=suggestion(g,seat);
     if(action.type==='bid')act(g,seat,action);
   }
 }while(g.bid!==before);
 tick(g);tick(g,g.bidUntil);
 act(g,g.dealer,suggestion(g,g.dealer));act(g,g.dealer,{type:'call',s:chooseCall(g.hands[g.dealer],g)});
 return g;
}
export function play(start,seat,policy,baseline,report){
 const g=structuredClone(start);
 let traced=false;
 while(g.phase!=='done'){
   if(g.phase==='review'){tick(g,g.reviewUntil);continue}
   const i=g.turn;
   const cards=choosePlay(g.hands[i],g,i,i===seat?policy:baseline,report&&!traced&&i===seat?record=>{
     report({seat,record});traced=true;
   }:undefined);
   act(g,i,{type:'play',cards});
 }
 return (g.result.winners.includes(seat)?1:-1)*g.result.up;
}
