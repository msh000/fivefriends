import {masterPlay} from './master.mjs';
import {drawBotRole,fillBotSeats} from './bot-roles.mjs';
import {kittySize,bottomFactor,promotedLevel,hasVariant} from './solo-variants.mjs';
import {nextDeck,drawPiles} from './shuffle.mjs';
import {isSticker,tableMessage} from './chat.mjs';
import {chooseBid,chooseCall,choosePlay,defaults,observePlay,setDealerRead} from './strategy.mjs';
import {checkpoint,handleUndo} from './undo.mjs';
import {faces,suits,rank,suit,points,lane,value,counts,label,remove,lead,matchingGroups,follow,strength,beats,whole} from './rules.mjs';
const insist=(v,t)=>{if(!v)throw Error(t)};
const next=i=>(i+4)%5;
const automatic=p=>p.bot||p.managed;
export function setSoloMode(g){
 g.solo=true;delete g.bidUntil;delete g.thinkingSeat;delete g.bidTimeLeft;
}
function startBidClock(g,now=Date.now()){
 delete g.thinkingSeat;delete g.bidTimeLeft;if(!g.solo)g.bidUntil=now+7000;
}
function canRebury(g,i){
 return i===g.dealer && !g.buryLocked && (g.phase==='call'||(g.phase==='play' && !g.trick.length && !g.last?.length && !g.observed?.seen?.some(Boolean)));
}
const total=a=>a.reduce((x,y)=>x+y,0);
export function room(token,name,avatar=0){return {players:[{token,name,avatar}],phase:'lobby',dealer:0,round:0,levels:[0,0,0,0,0],log:[]}}
function say(g,s){g.log=[...g.log.slice(-18),s]}
export function deal(g){
 if(hasVariant(g,'points') && g.round===0)g.levels.fill(5);
 if(hasVariant(g,'dealer'))g.dealer=0;
 if(g.solo){g.soloUndo=[];g.soloPlays=[]}
 g.roundStart={dealer:g.dealer,levels:g.levels.slice()};
 for(const key of ['result','best','parts','lastWin','lastPoints','reviewUntil'])delete g[key];
 delete g.bidChoices;delete g.pendingBids;delete g.choiceSince;
 delete g.buryLocked;delete g.throwFailure;delete g.thinkingSeat;delete g.bidUntil;delete g.bidTimeLeft;
 g.botReview=[];g.giftEvents=[];
 const words=new Uint32Array(270);let cursor=words.length;
 function uniform(limit){
   const cutoff=2**32-(2**32%limit);
   let word;
   do{if(cursor===words.length){crypto.getRandomValues(words);cursor=0}word=words[cursor++]}while(word>=cutoff);
   return word%limit;
 }
 const deck=nextDeck(g.playedOrder,g.kitty,uniform);
 g.playedOrder=[];
 g.currentTurns={};g.previousTurns={};g.vote=null;g.round++;Object.assign(g,{level:(g.levels[g.dealer]+11)%13,trump:-1,bid:null,shownBids:{},observed:null,passes:0,friend:null,call:-1,phase:'bid',turn:g.dealer,kitty:deck.slice(-kittySize(g)),hands:Array.from({length:5},()=>[]),scores:Array(5).fill(0),pen:Array(5).fill(0),trick:[],last:[],win:null,log:[]});g.stock=drawPiles(deck,g.dealer,kittySize(g));g.phase="draw";g.drawSeat=g.dealer;g.paused=false;delete g.bidPrompt;delete g.passedBids;g.nextDraw=Date.now()+drawDelay(g);if(g.round===1 && !(hasVariant(g,'points')))g.level=12;say(g,'第 '+g.round+' 局 · 打 '+faces[g.level])}
const drawDelay=g=>g.soloFast?8:180;
const reviewDelay=g=>g.soloFast?1500:5000;
export function canBidSuit(g,i,s,held){
 return !g.bid?.forced && held>(g.bid?.n??0) && (g.bid?.i!==i || g.bid.s===s);
}
function soloBidOptions(g){
 return suits.map((_,s)=>{
   const held=g.hands[0].filter(card=>card===13*s+g.level).length;
   return canBidSuit(g,0,s,held)?held:0;
 });
}
function pauseForBid(g){
 if(g.soloFast && !g.ownerToken && g.bidChoices?.[0]==null && !g.pendingBids?.[0] && !automatic(g.players[0]) && soloBidOptions(g).some((held,s)=>held>(g.passedBids?.[s]??0))){
   g.paused=true;
   g.bidPrompt=true;startBidClock(g);
 }
}
// Room requests authorize speed changes before calling this shared timer adjustment.
export function setSoloFast(g,enabled,now=Date.now()){
 if(!!g.soloFast===enabled)return;
 const previousReview=reviewDelay(g);
 g.soloFast=enabled;
 if(g.phase==='review')
   g.reviewUntil=now+Math.max(0,g.reviewUntil-now)*reviewDelay(g)/previousReview;
 if(g.phase!=='draw')return;
 if(g.bidPrompt){g.paused=false;delete g.bidPrompt;delete g.thinkingSeat}
 delete g.passedBids;
 g.nextDraw=now+drawDelay(g);
 if(!g.paused && enabled)pauseForBid(g);
}
function finishDraw(g){
 startBidClock(g);
 g.phase='bid';delete g.pendingBids;
 for(const [seat,s] of Object.entries(g.bidChoices||{})){
   if(!canBidSuit(g,+seat,s,g.hands[seat].filter(c=>c===13*s+g.level).length))delete g.bidChoices[seat];
 }
 if(Object.keys(g.bidChoices||{}).length)g.choiceSince=Date.now();
 g.turn=g.bid?next(g.bid.i):g.dealer;g.passes=0;
}
export function tick(g,now=Date.now()){
 if(g.vote||g.discard||g.awayPause||(g.solo&&g.phase==='draw'&&g.bidChoices?.[0]!=null))return false;
 if(g.phase==='review'){
   if(now<g.reviewUntil)return false;
   if(g.hands[g.win].length===0)finish(g);
   else g.phase='play';
   return true;
 }
 if(g.phase==='bid'&&g.stock?.some(h=>h.length)){
   g.phase='draw';g.drawSeat=g.dealer;g.paused=false;g.nextDraw=now+drawDelay(g);return true;
 }
 if(!g.solo && g.phase==='bid'){
   if(g.thinkingSeat!=null){
     if(!automatic(g.players[g.thinkingSeat]))return false;
     delete g.thinkingSeat;g.bidUntil=(g.choiceSince??now)+(g.bidTimeLeft??7000);return true;
   }
   if(g.choiceSince!=null)return false;
   if(!g.bidUntil){startBidClock(g,now);return true}
   if(now>=g.bidUntil){endBid(g);if(g.phase==='bid')startBidClock(g,now);return true}
 }
 if(g.phase!=='draw'||g.paused||now<g.nextDraw)return false;
 while(g.phase==='draw'&&g.nextDraw<=now){
   const i=g.drawSeat,previousBid=g.bid;
   if(g.stock[i].length){
     g.hands[i].push(g.stock[i].shift());
     const queued=g.pendingBids?.[i];
     if(queued?.auto)applyAutoBid(g,i);
     else if(queued&&g.hands[i].filter(c=>c===queued.s*13+g.level).length>=queued.n){
       delete g.pendingBids[i];if(canBidSuit(g,i,queued.s,queued.n))declare(g,i,queued);
     }
     if(automatic(g.players[i])){const a=suggestion(g,i);if(a.type==='bid')declare(g,i,a)}
   }
   g.drawSeat=(i+4)%5;g.nextDraw+=drawDelay(g);
   if(g.soloFast && (i===0 || g.bid!==previousBid)){
     pauseForBid(g);
     if(g.bidPrompt)break;
   }
   if(g.stock.every(h=>!h.length))finishDraw(g);
 }
 return true;
}
export function closeBidChoice(g,i,now=Date.now()){
 if(g.solo&&g.phase==='draw'&&g.bidChoices?.[i]!=null)g.nextDraw=now+drawDelay(g);
 if(g.bidChoices)delete g.bidChoices[i];
 if(g.choiceSince!=null&&!Object.keys(g.bidChoices||{}).length){
   if(g.bidUntil!=null)g.bidUntil+=now-g.choiceSince;
   delete g.choiceSince;
 }
}
function applyAutoBid(g,i){
 const {s}=g.pendingBids[i];
 const n=g.hands[i].filter(c=>c===s*13+g.level).length;
 if(canBidSuit(g,i,s,n))declare(g,i,{s,n});
}
function declare(g,i,{s,n}){
 insist(!g.bid?.forced,'本局已指定主牌');
 const held=g.hands[i].filter(c=>c===s*13+g.level).length;
 insist(Number.isInteger(s)&&s>=0&&s<4&&Number.isInteger(n)&&n>(g.bid?.n||0)&&held>=n,'亮牌数量不足');
 insist(g.bid?.i!==i||s===g.bid.s,'只能加固自己的花色');
 g.shownBids??={};
 if(g.bid)g.shownBids[g.bid.i]=g.bid;
 g.bid={i,s,n};g.shownBids[i]=g.bid;g.trump=s;g.passes=0;
 for(const [seat,p] of Object.entries(g.pendingBids||{}))if(!canBidSuit(g,+seat,p.s,p.auto?5:p.n))delete g.pendingBids[seat];
 for(const [seat,chosen] of Object.entries(g.bidChoices||{})){
   const held=g.hands[seat].filter(c=>c===chosen*13+g.level).length;
   if(!canBidSuit(g,+seat,chosen,g.phase==='draw'?5:held))closeBidChoice(g,+seat);
 }
 say(g,g.players[i].name+' 亮 '+suits[s]+faces[g.level]+' ×'+n);
}
function endBid(g){if(!g.bid&&g.round===1){g.passes=0;return}
 if(g.bid){g.trump=g.bid.s;if(g.round===1){g.dealer=hasVariant(g,'dealer')?0:g.bid.i;if(!(hasVariant(g,'points')))g.levels[g.dealer]=1}}
 else{let c=g.kitty.find(c=>c<52);if(c===undefined){g.phase='bid';g.passes=0;say(g,'底牌全是王，继续亮主');return}g.trump=suit(c);say(g,'翻底定主 '+label(c))}
 g.turn=g.dealer;g.hands[g.turn].push(...g.kitty);g.phase='bury';say(g,g.players[g.turn].name+' 坐庄 · '+suits[g.trump]+'主')}
export function defenderScore(g){
 return g.scores.reduce((score,points,i)=>score+(i===g.dealer||i===g.friend ? g.pen[i] : points-g.pen[i]),0);
}
export function finish(g,early=false){let w=g.win,def=[0,1,2,3,4].filter(i=>i!==g.dealer&&i!==g.friend);
 let bottom=early?0:total(g.kitty.map(points))*bottomFactor(g,g.best.trump,g.parts.reduce((n,p)=>n+p.len,0));
 if(def.includes(w))g.scores[w]+=bottom;let score=defenderScore(g);
 let attack=score>=240,up=attack?Math.floor(score/120)-1:score<=0?3:score<120?2:1;
 let winners=attack?def:[g.dealer,...(g.friend===null?[]:[g.friend])];for(let i of winners)g.levels[i]=promotedLevel(g,g.levels[i],up);
 let nd=g.friend??g.dealer;if(attack){let best=Math.max(...def.map(i=>g.scores[i]-g.pen[i]));let tied=def.filter(i=>g.scores[i]-g.pen[i]===best);nd=tied[Math.floor(Math.random()*tied.length)]}
 if(hasVariant(g,'dealer'))nd=0;
 g.result={early,score,up,winners,nd,bottom:def.includes(w)?bottom:0,kitty:g.kitty};g.phase='done';
 g.scorebook??=[];
 g.scorebook.push({gains:g.players.map((_,i)=>winners.includes(i)?up:0),levels:[...g.levels],names:g.players.map(p=>p.name)});
 say(g,'闲家 '+score+' 分 · '+(attack?'闲家':'庄家方')+'升 '+up+' 级')}
export function act(g,i,a){
 if(a.type==='rerollBot'){
   const sender=g.players[i],target=g.players[a.target];
   insist(sender&&!sender.bot&&!sender.offline&&Number.isInteger(a.target)&&target?.bot,'请选择电脑玩家');
   Object.assign(target,drawBotRole(g.players));return;
 }
 if(a.type==='gift'){
   const sender=g.players[i],target=g.players[a.target];
   insist(g.round && sender && !sender.bot && !sender.offline && Number.isInteger(a.target) && target && !target.bot && !target.vacant && i!==a.target,'请选择其他真人玩家');
   insist(['flower','poop'].includes(a.kind),'未知互动');
   target[a.kind]=(target[a.kind]||0)+1;
   const at=Date.now();
   g.giftEvents=[...(g.giftEvents||[]).filter(e=>at-e.at<4000),{id:crypto.randomUUID(),from:i,to:a.target,kind:a.kind,at}];return;
 }
 if(isSticker(a.type)){
   const now=Date.now();insist(now-(g.lastSlaps?.[i]||0)>=1800,'请稍后再发');
   tableMessage(g,i,g.players[i].name,a);
   (g.lastSlaps??={})[i]=now;(g.stickerTypes??={})[i]=a.type;g.slap={seat:i,at:now};return;
 }
 if(a.type==='managed'){
   insist(g.round && !g.players[i].bot && typeof a.enabled==='boolean','当前不能更改托管');
   g.players[i].managed=a.enabled;if(a.enabled){closeBidChoice(g,i);if(g.pendingBids)delete g.pendingBids[i]}
   if(a.enabled && g.phase==='draw' && g.paused && (g.bidPrompt?i===0:g.pauseSeat===i)){
     g.paused=false;delete g.bidPrompt;delete g.thinkingSeat;g.nextDraw=Date.now()+drawDelay(g);
   }
   return;
 }
 if(a.type==='autoBid'){
   insist(!g.vote&&g.phase==='draw'&&Number.isInteger(a.s)&&a.s>=0&&a.s<4&&canBidSuit(g,i,a.s,5),'当前不能预约该花色');
   (g.pendingBids??={})[i]={s:a.s,auto:true};
   applyAutoBid(g,i);closeBidChoice(g,i);
   if(g.bidPrompt&&i===0){delete g.bidPrompt;g.paused=false;g.nextDraw=Date.now()+drawDelay(g)}
   return;
 }
 if(a.type==='cancelAutoBid'){if(g.pendingBids)delete g.pendingBids[i];return}
 if(a.type==='openBid'){
   const s=a.s;
   insist(!g.vote&&['draw','bid'].includes(g.phase)&&Number.isInteger(s)&&s>=0&&s<4&&canBidSuit(g,i,s,g.phase==='draw'&&a.booking?5:g.hands[i].filter(c=>c===13*s+g.level).length),'当前没有可选的亮牌张数');
   (g.bidChoices??={})[i]=s;
   if(g.phase==='bid'&&!g.solo)g.choiceSince??=Date.now();
   if(g.phase==='draw'&&g.bidPrompt&&i===0){
     g.passedBids=soloBidOptions(g);delete g.bidPrompt;g.paused=false;g.nextDraw=Date.now()+drawDelay(g);
   }
   return;
 }
 if(a.type==='closeBid'){closeBidChoice(g,i);return}
 if(a.type==='think'||a.type==='unthink'){
   insist(!g.solo && !g.vote && !automatic(g.players[i]) && g.phase==='bid','未轮到你亮主');
   if(a.type==='think'){
     insist(g.thinkingSeat==null,'已经暂停');g.thinkingSeat=i;g.bidTimeLeft=Math.max(0,(g.bidUntil??Date.now()+7000)-(g.choiceSince??Date.now()));
   }else{
     insist(g.thinkingSeat===i,'尚未暂停');delete g.thinkingSeat;g.bidUntil=(g.choiceSince??Date.now())+g.bidTimeLeft;
   }
   return;
 }
 if(a.type==='rebury'){
   insist(!g.vote&&canRebury(g,i),'仅庄家首次出牌前可重新扣底');
   g.hands[i].push(...g.kitty);g.kitty=[];g.call=-1;g.observed=null;g.phase='bury';g.turn=i;g.undoSerial=(g.undoSerial||0)+1;
   say(g,'庄家重新扣底');return;
 }
 if(g.vote||a.type==='undo'||a.type==='vote'){handleUndo(g,i,a);return}
 let h=g.hands?.[i],c=a.cards||[];if(a.type==='start'||a.type==='again'){insist((g.ownerToken?g.players[i].token===g.ownerToken:i===g.players.findIndex(p=>!p.bot&&!p.offline))&&g.phase===(a.type==='start'?'lobby':'done'),'当前不能开局');fillBotSeats(g.players);if(g.phase==='done'){g.dealer=g.result.nd;if(!g.solo)for(const p of g.players)delete p.managed;}deal(g);return}
 if(a.type==='forceTrump'){
   insist(g.solo && i===0 && !automatic(g.players[i]) && ['draw','bid'].includes(g.phase) &&
     Number.isInteger(a.s) && a.s>=0 && a.s<4,'仅单机亮主阶段可指定主牌');
   delete g.pendingBids;delete g.bidChoices;delete g.choiceSince;g.bid={i,s:a.s,n:0,forced:true};g.trump=a.s;
   say(g,'单机指定 '+suits[a.s]+'主');return;
 }
 if(g.phase==='draw'){
   if(a.type==='bid'){
     const held=g.hands[i].filter(c=>c===a.s*13+g.level).length;
     if(a.reserve&&a.n>held){
       insist(Number.isInteger(a.n)&&a.n<=5&&a.n>0&&Number.isInteger(a.s)&&a.s>=0&&a.s<4&&canBidSuit(g,i,a.s,a.n),'当前无法预约亮主');
       (g.pendingBids??={})[i]={s:a.s,n:a.n};
     }else{declare(g,i,a);if(g.pendingBids)delete g.pendingBids[i]}
     closeBidChoice(g,i);
   }
   else if(a.type==='pass' && g.bidPrompt && i===0){
     g.passedBids=soloBidOptions(g);delete g.bidPrompt;delete g.thinkingSeat;
     g.paused=false;g.nextDraw=Date.now()+drawDelay(g);
     if(g.stock.every(h=>!h.length))finishDraw(g);
   }
   else if(a.type==='pause'){g.paused=true;g.pauseSeat=i}
   else if(a.type==='resume' && !g.bidPrompt){if(g.paused){g.paused=false;g.nextDraw=Date.now()+drawDelay(g);if(g.soloFast)pauseForBid(g)}}
   else throw Error('摸牌中可亮主或暂停');
   return;
 }
 if(g.phase==='bid'){
   if(a.type==='bid'){
     declare(g,i,a);closeBidChoice(g,i);if(g.choiceSince!=null)g.choiceSince=Date.now();
     if(g.thinkingSeat!=null)g.bidTimeLeft=7000;
     else startBidClock(g);
   }else{
     insist(a.type==='pass' && g.solo,'请等待全桌亮主结束');
     autoBids(g);endBid(g);
   }
   return;
 }
 insist(i===g.turn,'还没轮到你');
 if(g.phase==='bury'){insist(a.type==='bury'&&c.length===kittySize(g),'选 '+kittySize(g)+' 张扣底');insist(!c.some(points)||a.confirmPoints===true,'底牌含分牌，请确认后扣底');g.hands[i]=remove(h,c);g.kitty=c;g.phase='call';return}
 if(g.phase==='call'){insist(a.type==='call'&&Number.isInteger(a.s)&&a.s>=0&&a.s<4&&a.s!==g.trump,'请选择一门副牌');g.call=a.s*13+(g.level===12?11:12);g.phase='play';setDealerRead(g);say(g,'找朋友 · '+label(g.call));return}
 insist(g.phase==='play'&&a.type==='play'&&Array.isArray(c)&&c.length,'请选择手牌');remove(h,c);let actual=c,groups;const before=checkpoint(g);
 if(!g.trick.length){if(c.every(x=>lane(x,g)===lane(c[0],g))&&!whole(c,g)&&!a.confirmThrow)throw Error("请先确认甩牌");let p=lead(c,g,g.hands.filter((_,j)=>i!==j),a.throwChoices??(whole(c,g)?undefined:[]),a.throwBlocks);
 actual=p.cards;
 if(p.parts.length>1){
   groups=p.parts.map(part=>part.cards);
   // Allocate the largest obligation first, even when the player displays the single first.
   p.parts=p.parts.slice().sort((x,y)=>y.len-x.len||y.width-x.width||y.key-x.key);
 }
g.playStep=4;g.parts=p.parts;g.pen[i]+=p.penalty;if(p.penalty){g.throwFailure={id:crypto.randomUUID(),at:Date.now(),original:[...c],originalGroups:p.originalGroups,actual:[...actual],penalty:p.penalty};say(g,g.players[i].name+' 甩错，罚 '+p.penalty+' 分')}g.best=strength(actual,g.parts,g);g.win=i}
 else{follow(h,g.parts,g,c);groups=matchingGroups(c,g.trick[0].groups,g);let q=strength(c,g.parts,g);if(beats(q,g.best)){g.best=q;g.win=i}}
 g.buryLocked=true;
 if(g.solo){
   if(i===0){
     before.soloPlayCount=g.soloPlays?.length??0;
     (g.soloUndo??=[]).push(before);
   }
   const failed=g.pen[i]>before.pen[i];
   (g.soloPlays??=[]).push({seat:i,position:g.trick.length,cards:[...actual],winningSeat:g.win,
     managed:!!g.players[i].managed,...(groups?{groups}:{}),
     ...(failed?{attempt:g.throwFailure.originalGroups??[c],penalty:g.throwFailure.penalty}:{}),
     ...(g.friend===null&&i!==g.dealer&&actual.includes(g.call)?{revealed:true}:{})});
 }
 else (g.currentTurns??={})[i]=before;
 g.hands[i]=remove(h,actual);if(g.friend===null&&i!==g.dealer&&actual.includes(g.call)){g.friend=i;say(g,g.players[i].name+' 是庄家的朋友')}
 observePlay(g,i,actual,before.friend);
 g.playedOrder?.push(...actual);
 g.trick.push({i,cards:actual,...(groups?{groups}:{})});g.turn=(i+(g.playStep??1))%5;
 if(g.trick.length===5){g.previousTurns=g.currentTurns;g.currentTurns={};let pts=total(g.trick.flatMap(p=>p.cards.map(points)));g.scores[g.win]+=pts;g.last=g.trick;g.lastWin=g.win;for(const entry of g.botReview||[])if(entry.remaining===h.length)entry.winner=g.win;g.trick=[];g.turn=g.win;say(g,g.players[g.win].name+' 收 '+pts+' 分');g.lastPoints=pts;g.reviewUntil=Date.now()+reviewDelay(g);g.phase='review'}}
function burialHint(hand,g){
 const copies=counts(hand),sizes=[0,0,0,0,0];
 for(const c of hand)sizes[lane(c,g)]++;
 return hand.filter(c=>rank(c)!==12).sort((a,b)=>{
   const suitA=lane(a,g),suitB=lane(b,g);
   return Number(points(a)>0)-Number(points(b)>0)
     || Number(suitA===4)-Number(suitB===4)
     || copies[a]-copies[b]
     || sizes[suitA]-sizes[suitB]
     || value(a,g)-value(b,g)
     || a-b;
 }).slice(0,kittySize(g));
}
export function suggestion(g,i,report){let h=g.hands[i];if(['bid','draw'].includes(g.phase))return g.bid?.forced?{type:'pass'}:chooseBid(h,g,i);
 if(g.phase==='bury')return {type:'bury',cards:burialHint(h,g),confirmPoints:true};
 if(g.phase==='call')return {type:'call',s:chooseCall(h,g)};
 if(g.phase==='play' && g.turn===i){
   try{return {type:'play',cards:masterPlay(g,report)}}
   catch(error){console.warn('大师推理异常，改用原版策略',error.message)}
 }
 return {type:'play',cards:choosePlay(h,g,i,g.trainingPolicy?{...defaults,...g.trainingPolicy}:defaults,report)}}
function autoBids(g){
 let before;
 do{
   before=g.bid;
   for(let offset=0;offset<5;offset++){
     const seat=(g.turn+4*offset)%5;
     if(!automatic(g.players[seat]))continue;
     const action=suggestion(g,seat);
     if(action.type==='bid')act(g,seat,action);
   }
 }while(before!==g.bid);
}
export function advance(g){
 if(g.awayPause||g.discard||g.phase==='seating'||(g.solo&&g.phase==='draw'&&g.bidChoices?.[0]!=null))return;
 if(!g.vote && (g.phase==='bid'||(g.phase==='draw'&&g.paused)))autoBids(g);
 if(g.phase==='bid'&&!g.vote){
   if(g.solo&&automatic(g.players[0]))endBid(g);
 }
 for(let n=0;n<400&&!g.vote&&!['done','lobby','draw','bid','review'].includes(g.phase)&&automatic(g.players[g.turn]);n++){
   const seat=g.turn,remaining=g.hands[seat].length;
   let review;
   const action=suggestion(g,seat,record=>{
     review={seat,remaining,samples:record.samples,options:record.options.map(({cards,wins,intent})=>({cards,wins,intent,...(intent==='现在认友'?{before:defenderScore(g),defenders:defenderScore({...g,friend:seat})}:{})}))};
   });
   act(g,seat,action);
   if(review)g.botReview=[...(g.botReview||[]).slice(-11),review];
   if(review&&g.phase==='review')review.winner=g.lastWin;
 }
}
function seatingView(s){
 if(!s)return undefined;
 return {id:s.id,opens:s.opens,complete:!!s.ends,cards:s.picks.map((seat,slot)=>seat===null?null:{seat,rank:s.deck[slot]})};
}
export function view(g,i,spectating=false){let {hands,stock,kitty,playedOrder,currentTurns,previousTurns,soloUndo,soloPlays,observed,botReview,parts,players,watchers,blocked,replacement,ownerToken,seating,roundStart,bidChoices,pendingBids,...s}=g;delete s.result;if(g.phase==='done'){s.result=g.result;s.botReview=botReview||[]}
 // Until a friend appears, every played copy of the called card came from the dealer.
 const calledOut=g.call>=0&&g.friend===null
   ?5-hands.reduce((sum,hand)=>sum+hand.filter(c=>c===g.call).length,0)-kitty.filter(c=>c===g.call).length
   :null;
 return {...s,bidChoice:spectating?null:bidChoices?.[i],pendingBid:spectating?null:pendingBids?.[i],seating:seatingView(seating),i,...(g.solo?{knownVoids:players.map((p,j)=>p.bot?(observed?.voids?.[j]??0):0)}:{}),...(!spectating&&i===g.dealer&&['call','play','review','done'].includes(g.phase)?{buriedCards:kitty}:{}),parts:g.trick?.length?parts:[],canRebury:canRebury(g,i),canUndo:!!(soloUndo?.length||currentTurns?.[i]||previousTurns?.[i]),calledOut,players:players.map(({name,bot,offline,managed,avatar,vacant,flower=0,poop=0},seat)=>({name,flower,poop,managed:!!managed,awayWaiting:!!(offline&&!managed),avatar:avatar??seat,vacant:!!vacant,bot:!!bot,offline:!!offline})),hand:hands?.[i]||[],hint:g.turn===i&&g.phase==='bury'?burialHint(hands[i],g):[],sizes:hands?.map(h=>h.length)||[]}}

