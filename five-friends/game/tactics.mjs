import {lane,rank,value,points} from './rules.mjs';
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
