import {lane,points,value,counts,follow,remove} from './rules.mjs';
import {choosePlay} from './strategy.mjs';
import {matchThrow} from './hints.mjs';

// Enumerate multisets, not physical copies. Search only if the whole space
// fits the limit so ordering by suit cannot exclude one particular suit.
function smallSets(pool,n,limit,emit){
 if(n>pool.length/2)return smallSets(pool,pool.length-n,limit,a=>emit(remove(pool,a)));
 const freq=counts(pool),ids=[...new Set(pool)],ways=Array(n+1).fill(0);
 ways[0]=1;
 for(const c of ids)for(let t=n;t>0;t--)
   for(let j=1;j<=Math.min(freq[c],t);j++)ways[t]=Math.min(limit+1,ways[t]+ways[t-j]);
 if(ways[n]>limit)return false;
 const stack=[];
 function walk(start){
   if(stack.length===n){emit(stack.slice());return}
   for(let i=start;i<ids.length;i++){
     const c=ids[i];if(!freq[c])continue;
     stack.push(c);freq[c]--;walk(i);freq[c]++;stack.pop();
   }
 }
 walk(0);return true;
}

export function extraFollows(s,table,add){
 const {hand:h,parts,call,i}=s,base=lane(parts[0].cards[0],s);
 const n=parts.reduce((sum,p)=>sum+p.len,0);
 const same=h.filter(c=>lane(c,s)===base);
 if(n<2||same.length===n||h.length===n)return;
 // Preserve the classic strategy's legal proposal, even for composite throws.
 if(table){
   try{add(choosePlay(h,table,i))}catch{ /* A partial saved position may lack legacy observations. */ }
 }
 const fixed=same.length<n?same:[];
 const pool=same.length<n?h.filter(c=>lane(c,s)!==base):same;
 const slots=n-fixed.length;
 if(parts.length>1){
   const suited=same.length?same:pool.filter(c=>lane(c,s)===4);
   if(suited.length>=n)for(const cards of matchThrow(suited,parts,s,{remaining:160}))add(cards);
 }
 const plain=parts.length===1&&n<=4;
 if(smallSets(pool,slots,plain?96:32,a=>add([...fixed,...a])))return;
 // Large hands: cover both point extremes, preserve groups, and give the
 // player an explicit path to withhold the call even in mixed-suit replies.
 const freq=counts(h);
 const cost=c=>value(c,s)+(lane(c,s)===4?18:0)+8*(freq[c]-1);
 for(const sign of [1,-1,0]){
   const weight=c=>sign*points(c)*64+cost(c);
   const sorted=h.slice().sort((a,b)=>weight(a)-weight(b)||a-b);
   const full=follow(sorted,parts,s);add(full);
   if(s.friend==null&&s.dealer!==s.i&&h.includes(call)){
     const other=sorted.filter(c=>c!==call);
     if(other.length>=n)add(follow(other,parts,s));
   }
   // A replacement must still satisfy the complete follow hierarchy.
   const spare=[...new Set(remove(h,full))];
   let budget=parts.length>1||n>6?8:20;
   for(const c of [...new Set(full)].sort((a,b)=>weight(b)-weight(a))){
     const rest=remove(full,[c]);
     for(const d of spare){
       if(weight(d)>=weight(c))break;
       if(budget--<=0)break;
       add([...rest,d]);
     }
     if(budget<=0)break;
   }
 }
}
