import {counts,lane,points,value} from './rules.mjs';

export function passiveFriend(hand,g){
 const suited=hand.filter(c=>lane(c,g)===lane(g.call,g));
 const copies=counts(suited),held=copies[g.call];
 if(!held)return false;
 const pairs=copies.reduce((n,x)=>n+Math.floor(x/2),0);
 // Before revelation only the dealer can have played the called card.
 // Older saved games may have the public tally but no per-seat history.
 const shown=g.friend==null && g.observed?.seen?.[g.call]!=null
   ? g.observed.seen[g.call] : (g.observed?.playedBySeat?.[g.dealer]?.[g.call]??0);
 const remaining=Math.max(held,5-shown);
 const tier=Math.ceil(5*held/remaining);
 if(tier===1)return suited.length<8;
 if(tier===2)return suited.length<10 || pairs<3;
 if(tier===3)return suited.length<13 || pairs<3;
 return true;
}

// Points already secured by the dealer, excluding the current unresolved trick.
export function activeFriendScore(g,canTakeLead,discount=0){
 const threshold=(canTakeLead?120:180)-discount;
 return Math.min(12,((g.scores?.[g.dealer]??0)-threshold)*.4);
}

export function rescueLead(g,seat,cards){
 return seat===g.dealer && cards?.length===1 && g.call>=0 && cards[0]!==g.call &&
   cards[0]!==Math.floor(g.call/13)*13+(g.level===12?10:11) && lane(cards[0],g)===lane(g.call,g);
}

export function rescueReply(hand,g,seat,leader,lead,best,friend,winner,remaining,discount=0){
 if(friend!=null || seat===g.dealer || !rescueLead(g,leader,lead) ||
    !hand.includes(g.call) || best.trump || value(g.call,g)<=best.k || !passiveFriend(hand,g))return null;
 // The highest non-called card in the suit (normally K) can win without revealing.
 const probe=Array.from({length:13},(_,k)=>Math.floor(g.call/13)*13+k)
   .filter(c=>c!==g.call && lane(c,g)===lane(g.call,g)).sort((a,b)=>value(b,g)-value(a,g))[0];
 if(hand.includes(probe) && value(probe,g)>best.k)return probe;
 // On a weak dealer, volunteer only for a certain last-seat rescue from an opponent.
 if((g.scores?.[g.dealer]??0)<80-discount && (remaining!==0 || winner===g.dealer))return null;
 return g.call;
}
