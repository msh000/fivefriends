import {extraFollows} from './master-follows.mjs';
// One candidate per card multiset. No teacher label, hand of another seat,
// unexposed friend, future play, or non-dealer kitty enters the features.
import {counts,lane,rank,points,patterns,follow,strength,beats,value,whole} from './rules.mjs';
export const key=a=>a.slice().sort((a,b)=>a-b).join(',');
const sum=a=>a.reduce((x,y)=>x+y,0);
const pts=a=>sum(a.map(points));
export function observe(g) {
 const i=g.turn;
 return {i,hand:g.hands[i],trick:g.trick,parts:g.trick.length?g.parts:[],
    win:g.trick.length?g.win:null,best:g.trick.length?g.best:null,
    dealer:g.dealer,friend:g.friend,call:g.call,trump:g.trump,level:g.level,
    seen:g.observed?.seen??Array(54).fill(0),voids:g.observed?.voids??Array(5).fill(0),
    kitty:i===g.dealer?g.kitty:[]};
}
export function candidates(s,table=null) {
 const {hand:h,parts,trick}=s;
 const bag=new Map(),held=counts(h);
 function add(c) {
   const id=key(c);
   if(bag.has(id))return;
   const used=counts(c);
   if(c.some(x=>!Number.isInteger(x)||x<0||x>=54||used[x]>held[x]))return;
   if(trick.length){try{follow(h,parts,s,c)}catch{return}}
   else if(!whole(c,s))return;
   bag.set(id,c);
 }
 if(!trick.length) {
   for(const p of patterns(h,s,h.length))add(p.cards);
 } else {
   const base=lane(trick[0].cards[0],s), n=trick[0].cards.length;
   const own=h.filter(c=>lane(c,s)===base);
   const pool=own.length?own:h.filter(c=>lane(c,s)===4);
   if(n===1){for(const c of new Set(own.length?own:h))add([c])}
   else {
     if(pool.length>=n)for(const p of patterns(pool,s,n))if(p.len===n)add(p.cards);
     const freq=counts(h);
     const cost=c=>value(c,s)+20*(lane(c,s)===4)+5*(freq[c]-1);
     for(const f of [cost,c=>cost(c)-5*points(c),c=>cost(c)+5*points(c),
                      c=>-cost(c),c=>cost(c)+60*(c===s.call),c=>cost(c)-60*(c===s.call)]){
       const order=h.slice().sort((a,b)=>f(a)-f(b)||a-b);
       add(follow(order,parts,s));
     }
     extraFollows(s,table,add);
   }
 }
 if(!bag.size)throw Error('No legal candidate');
 return [...bag.values()];
}
export function features(s,actions) {
 const {hand:h,parts,trick:t,win,i,dealer:d,friend:f,call,seen,voids}=s;
 const lead=!t.length, base=lead?-1:lane(t[0].cards[0],s), copy=counts(h);
 const home=j=>j===d||j===f;
 const ally=!lead&&f!=null&&home(win)===home(i);
 const cnt=Array(5).fill(0),buried=counts(s.kitty);
 for(const c of h)cnt[lane(c,s)]++;
 const pot=pts(t.flatMap(p=>p.cards));
 const common=[lead,t.length/4,i===d,i===f,f==null,copy[call]/5,win===d,
   ally,h.length/53,cnt[4]/53,pot/50,base===4,s.best?.trump??false,
   (s.best?.k??0)/15,pts(s.kitty)/50,seen[call]/5];
 return actions.map(a=>{
   const l=lane(a[0],s),n=a.length, vals=a.map(c=>value(c,s));
   const freq=counts(a),ids=[...new Set(a)],q=lead?null:strength(a,parts,s);
   const winNow=!lead&&beats(q,s.best),split=ids.filter(c=>freq[c]<copy[c]).length;
   const top=Math.max(...vals),width=Math.max(...freq);
   let higher=0;
   for(let c=0;c<54;c++)if(lane(c,s)===l&&value(c,s)>top&&5-copy[c]-seen[c]-buried[c]>=width)higher++;
   return [...common,n/10,n===1,n===2,width/5,ids.length>1,top/15,Math.min(...vals)/15,
      pts(a)/30,pts(a)>0,split/ids.length,a.includes(call),winNow,!!q,
      l===4,a.filter(c=>lane(c,s)===4).length/n,base!==4&&winNow&&l===4,
      cnt[l]/20,cnt[l]===n,copy[a[0]]/5,seen[a[0]]/5,
      voids.filter(m=>m&(1<<l)).length/4,higher/12,higher===0,
      a.some(c=>c>=52),a.some(c=>rank(c)===s.level),l===lane(call,s),
      winNow&&!ally,ally&&!winNow?pts(a)/30:0,winNow?pot/50:0,n===h.length,
      l!==4&&top===11,lead&&n>1].map(Number);
 });
}
export function logits(m,xs){
 if(m.schema!=='ff48-v1'||m.w.length!==xs[0].length)throw Error('模型版本不匹配');
 return xs.map(x=>{
    const z=m.b.slice();
    for(let k=0;k<x.length;k++)if(x[k])for(let j=0;j<z.length;j++)z[j]+=m.w[k][j]*x[k];
    let v=0;for(let j=0;j<z.length;j++)v+=Math.tanh(z[j])*m.v[j];
    return v;
 });
}
export function select(scores,temp,rnd){
 const best=Math.max(...scores);
 if(!temp)return scores.indexOf(best);
 const p=scores.map(a=>Math.exp((a-best)/temp));
 let r=rnd()*sum(p);
 for(let k=0;k<p.length;k++)if((r-=p[k])<0)return k;
 return p.length-1;
}
