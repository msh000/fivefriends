import {hasVariant} from './solo-variants.mjs';
import {addChat} from './chat.mjs';
import {deal,finish,room} from './table.mjs';

export const discardNames={reset:'从头开始',redeal:'重开本局',settle:'提前结算'};
export const inHand=phase=>['draw','bid','bury','call','play','review'].includes(phase);
const random=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n;

export function startSeating(g,now){
 while(g.players.length<5)g.players.push({name:'电脑'+g.players.length,bot:true});
 const deck=[12,11,10,9,8];
 for(let i=4;i>0;i--){const j=random(i+1);[deck[i],deck[j]]=[deck[j],deck[i]]}
 g.phase='seating';
 g.seating={id:crypto.randomUUID(),deck,picks:Array(5).fill(null),opens:now+3000};
}
export function pickSeat(g,seat,a,now){
 const s=g.seating;
 if(g.phase!=='seating'||s?.id!==a.id||now<s.opens||now>=s.opens+5000)throw Error('当前不能选执位牌');
 if(!Number.isInteger(a.slot)||a.slot<0||a.slot>4||s.picks[a.slot]!==null||s.picks.includes(seat))throw Error('这张牌已选，请选择未翻开的牌');
 s.picks[a.slot]=seat;
}
export function progressSeating(g,now){
 const s=g.seating;
 if(g.phase!=='seating'||now<s.opens||g.discard)return false;
 if(!s.ends){
   if(now<s.opens+5000&&g.players.some((p,i)=>!p.bot&&(!p.offline||p.autoAfter)&&!s.picks.includes(i)))return false;
   for(let seat=0;seat<5;seat++){
     if(s.picks.includes(seat))continue;
     const free=[0,1,2,3,4].filter(j=>s.picks[j]===null);
     s.picks[free[random(free.length)]]=seat;
   }
   s.ends=now+2200;return true;
 }
 if(now<s.ends)return false;
 const order=[12,8,9,10,11].map(rank=>s.picks[s.deck.indexOf(rank)]);
 for(const w of g.watchers||[])w.seat=order.indexOf(w.seat);
 g.players=order.map(i=>g.players[i]);g.replacement=null;
 delete g.seating;delete g.bubbles;
 deal(g);return true;
}
export function cancelDiscard(g,now,message){
 if(!g.discard)return;
 const elapsed=now-g.discard.started;
 for(const clock of ['bidUntil','nextDraw','reviewUntil'])if(g[clock])g[clock]+=elapsed;
 if(g.seating){g.seating.opens+=elapsed;if(g.seating.ends)g.seating.ends+=elapsed}
 delete g.discard;
 g.presenceNotice={message,at:now};
}
export function discardAction(g,i,a,now){
 if(a.type==='discard'){
   if(g.discard||g.vote||g.replacement)throw Error('请先完成当前表决');
   if(!Object.hasOwn(discardNames,a.mode)||(a.mode!=='reset'&&!inHand(g.phase)))throw Error('当前不能使用这种扔法');
   if(g.players.some(p=>!p.bot&&p.offline))throw Error('扔牌需要全体在座玩家同意，请等暂离玩家回桌');
   g.discard={id:crypto.randomUUID(),mode:a.mode,seat:i,started:now,yes:g.players.map((p,j)=>!!p.bot||i===j)};
 }else{
   if(!g.discard||g.discard.id!==a.id||g.discard.yes[i]||typeof a.yes!=='boolean')throw Error('当前无需表决');
   if(!a.yes){addChat(g,null,g.players[i].name+' 不同意扔牌（'+discardNames[g.discard.mode]+'）');cancelDiscard(g,now,g.players[i].name+'不同意扔牌');return}
   g.discard.yes[i]=true;
 }
 if(!g.discard.yes.every(Boolean))return;
 const mode=g.discard.mode;delete g.discard;
 if(mode==='reset'){
   const clean=room(g.ownerToken,'');
   for(const key of ['players','ownerToken','creator','watchers','blocked','chat','gameRevision','expiresAt','solo','variant','soloFast','trainingPolicy','seatRevision'])if(key in g)clean[key]=g[key];
   for(const k of Object.keys(g))delete g[k];
   Object.assign(g,clean);g.players.forEach(p=>{delete p.managed});
   if(g.solo)deal(g);
 }else if(mode==='redeal'){
   if(g.roundStart){g.dealer=g.roundStart.dealer;g.levels=g.roundStart.levels.slice()}
   else if(g.round===1){g.dealer=0;g.levels.fill(0)}
   g.round--;deal(g);
 }else{
   if(g.round===1&&['draw','bid'].includes(g.phase)){g.dealer=hasVariant(g,'dealer')?0:(g.bid?.i??g.dealer);if(!(hasVariant(g,'points')))g.levels[g.dealer]=1}
   finish(g,true);g.currentTurns={};g.previousTurns={};
 }
 g.undoSerial=(g.undoSerial||0)+1;
 g.presenceNotice={message:'全体同意 · '+discardNames[mode],at:now};
}
