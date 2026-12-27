// All features are computed from the acting player's own hand and public history.
import {lane,points,counts,value,whole} from './rules.mjs';
import {decideV3,publicTable} from './master-decisions.mjs';
import {kittySize} from './solo-variants.mjs';
import {key,observe,candidates,features,logits,select} from './master-policy.mjs';
export const levelsV2=['expert'];
const seats=[0,1,2,3,4], sum=a=>a.reduce((s,x)=>s+x,0);
const lanes=(a,g)=>{const r=[0,0,0,0,0];for(const c of a)r[lane(c,g)]++;return r};
const bit=(n,i)=>+!!(n&(1<<i));
const clamp=x=>Math.max(-1,Math.min(1,x));
export function encode(g){
 const s=observe(g),m=g.observed??{},own=counts(s.hand),bury=counts(s.kitty);
 const unknown=own.map((n,c)=>5-n-s.seen[c]-bury[c]);
 const state=[...own.map(n=>n/5),...unknown.map(n=>n/5)];
 const left=seats.map(i=>s.hand.length-(s.trick.find(t=>t.i===i)?.cards.length??0));
 const expected=seats.map(()=>seats.map(()=>0)),callChance=seats.map(()=>0);
 const constraints=seats.map(i=>m.limits?.[i]??{});
 for(let c=0;c<54;c++){
   const l=lane(c,s),n=unknown[c];if(!n)continue;
   const space=seats.map(i=>i===s.i||bit(s.voids[i],l)||constraints[i][c]===0?0:left[i]);
   const total=sum(space)+(s.i===s.dealer?0:kittySize(g));
   if(!total)continue;
   for(const j of seats){
     const p=space[j]/total,cap=Math.min(constraints[j][c]??5,bit(m.noPairs?.[j],l)?1:5);
     expected[j][l]+=Math.min(cap,p*n);
     if(c===s.call)callChance[j]=1-(1-p)**n;
   }
 }
 callChance[s.i]=+(own[s.call]>0);
 const last=g.last??[],lastSuit=last.length?lane(last[0].cards[0],s):-1;
 for(let k=0;k<5;k++){
   const j=(s.i+4*k)%5,prev=last.find(p=>p.i===j)?.cards??[];
   state.push(...seats.map(l=>bit(s.voids[j],l)),...seats.map(l=>bit(m.noPairs?.[j],l)),
      ...expected[j].map(n=>n/20),callChance[j],+(j===s.dealer),+(j===s.friend),+(s.win===j),
      +(j===g.lastWin),+(m.led?.[j]??false),g.scores[j]/240,g.pen[j]/100,
      (m.bidRemaining?.[j]??0)/5,prev.reduce((r,c)=>r+points(c),0)/50,+(prev.length>0&&lane(prev[0],s)===4));
 }
 state.push(...seats.map(l=>+(l===lastSuit)),...seats.map(l=>+(l===s.trump)),
    ...lanes(s.hand,s).map(n=>n/30),s.level/12,s.trick.length/4,s.hand.length/53,+(s.friend==null),
    +(m.unansweredRescue??false),sum(g.scores)/500,(g.lastPoints??0)/50,own[s.call]/5,
    s.trick.reduce((r,t)=>r+sum(t.cards.map(points)),0)/50,+(s.i===s.dealer),sum(s.kitty.map(points))/50);
 const moves=candidates(s,publicTable(g,s));
 return {s,state,moves,expected};
}
export function prepare(g,prior,teacher=null){
 const e=encode(g),{s,state,moves,expected}=e;
 if(prior===null && moves.length===1)return e;
 const a=features(s,moves),base=prior===null?new Array(moves.length).fill(0):logits(prior,a);
 const lead=!s.trick.length;
 const actions=moves.map((cards,j)=>{
    const l=lane(cards[0],s),fork=seats.filter(i=>i!==s.i&&!s.trick.some(t=>t.i===i));
    const voidRisk=fork.filter(i=>bit(s.voids[i],l)&&!bit(s.voids[i],4)).length;
    const strength=Math.max(...cards.map(c=>value(c,s)));
    return [...a[j],voidRisk/4,sum(fork.map(i=>expected[i][4]))/70,
       sum(fork.map(i=>expected[i][l]))/53,+(strength>=12),+(cards.length===s.hand.length),clamp(base[j]/12)];
 });
 return {...e,actions,base,lead};
}
function dense(layer,x,activation=false){
 const {w,b}=layer;const out=b.slice();
 for(let i=0;i<x.length;i++)if(x[i]!==0){
   const wi=w[i],v=x[i];for(let j=0;j<out.length;j++)out[j]+=v*wi[j];
 }
 if(activation)for(let j=0;j<out.length;j++)out[j]=Math.tanh(out[j]);
 return out;
}
function softmax(a){const mx=Math.max(...a),p=a.map(v=>Math.exp(v-mx)),z=sum(p);return p.map(v=>v/z)}
export function predict(m,e){
 if(m.schema!=='ff2-context-1'||e.state.length!==m.enc.w.length||e.actions[0].length!==m.action.w.length)throw Error('V2 schema mismatch');
 const h=dense(m.mid,dense(m.enc,e.state,true),true);
 const role=softmax(dense(m.role,h)),ctx=dense(m.ctx,[...h,...role],true);
 const v=Math.tanh(dense(m.critic,h)[0]);
 const scores=e.actions.map((a,j)=>{
    const u=dense(m.action,a,true);
    let z=0;for(let k=0;k<64;k++)z+=u[k]*ctx[k];
    return e.base[j]+z*.5;
 });
 return {scores,v,role};
}
export {decideV3 as plan};
import {master,prior} from '../public/master-weights.mjs';

// The deployed policy always uses the highest-scoring legal move.
export function masterPlay(g,report){
 const e=prepare(g,prior);
 if(e.moves.length===1)return e.moves[0];
 const {scores}=decideV3(g,e,predict(master,e).scores,report);
 const i=select(scores,0);
 if(!Number.isFinite(scores[i]))throw Error('Invalid master move score');
 return e.moves[i];
}
