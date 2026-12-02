import {counts,lane,patterns,rank} from './rules.mjs';
import {possibleCover,rankCaps} from './hand-knowledge.mjs';
import {allyOf,leadClass,seesDealerAsAlly} from './tactics.mjs';
import {rescueLead} from './rescue.mjs';

// Maximize the number of physical cards covered by disjoint strong plays in one suit.
function coverage(cards,groups){
 const byCard=new Map();
 for(const group of groups)for(const c of group.ids){
   if(!byCard.has(c))byCard.set(c,[]);
   byCard.get(c).push(group);
 }
 const left=counts(cards),memo=new Map();
 const ids=[...byCard.keys()].sort((a,b)=>byCard.get(a).length-byCard.get(b).length);
 function best(){
   const c=ids.find(id=>left[id]);
   if(c===undefined)return 0;
   const key=ids.map(id=>left[id]).join('');
   if(memo.has(key))return memo.get(key);
   const upper=ids.reduce((sum,id)=>sum+left[id],0);
   let result=0;
   for(const p of byCard.get(c)){
     if(p.ids.some((id,j)=>left[id]<p.n[j]))continue;
     p.ids.forEach((id,j)=>left[id]-=p.n[j]);
     result=Math.max(result,p.len+best());
     p.ids.forEach((id,j)=>left[id]+=p.n[j]);
     if(result===upper)break;
   }
   if(result!==upper){left[c]--;result=Math.max(result,best());left[c]++}
   memo.set(key,result);return result;
 }
 return best();
}

function strongCount(hand,g,seat,friend,stop){
 const own=counts(hand),seen=g.observed?.seen??[],voids=g.observed?.voids??[];
 const available=c=>Math.max(0,5-own[c]-(seen[c]||0));
 const passive=seesDealerAsAlly(hand,g,seat,friend);
 const rivals=[0,1,2,3,4].filter(j=>!allyOf(g,seat,j,friend,passive));
 const caps=new Map();
 function couldBeat(j,s,p,key){
   const id=j*5+s;
   if(!caps.has(id))caps.set(id,rankCaps(g,j,s,available));
   return possibleCover(caps.get(id),p,key,g.observed,j,s);
 }
 let total=0;
 for(let s=0;s<5;s++){
   const suited=hand.filter(c=>lane(c,g)===s);
   const groups=patterns(suited,g,suited.length).filter(p=>{
     const top=s<4&&rank(p.cards[0])===(g.level===12?11:12)&&!voids.some(mask=>mask&(1<<s));
     const kind=leadClass(p,g,top,false);
     if(['副牌顶张','绝对大','相对大'].includes(kind))return true;
     if(p.len===1&&p.cards[0]===Math.floor(g.call/13)*13+(g.level===12?10:11))return true;
     return rivals.every(j=>!couldBeat(j,s,p,p.key)&&!(s!==4&&(voids[j]&(1<<s))&&couldBeat(j,4,p,-1)));
   }).sort((a,b)=>b.len-a.len);
   total+=coverage(suited,groups);
   if(total>=stop)return total;
 }
 return total;
}
export function rescueDiscount(hand,g,seat,friend,leader,cards){
 if(hand.length<=15||friend!=null||seat===g.dealer||!hand.includes(g.call)||!rescueLead(g,leader,cards))return 0;
 const total=strongCount(hand,g,seat,friend,26);
 return total>25?60:total>20?40:total>15?20:0;
}
export function weakHandPenalty(hand,g,seat,friend){
 if(friend!=null||seat===g.dealer||!hand.includes(g.call)||hand.length<12)return 0;
 if(hand.filter(c=>lane(c,g)===4).length*4>hand.length)return 0;
 const limit=Math.floor(hand.length/8);
 return strongCount(hand,g,seat,friend,limit+1)<=limit?40:0;
}
