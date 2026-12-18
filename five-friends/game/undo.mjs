import {addChat} from './chat.mjs';
// Keep only the two tricks needed to return to a seat's turn in the previous trick.
const fields = ['phase','turn','playedOrder','hands','friend','scores','pen','trick','last','lastWin','lastPoints','parts','best','win','log','levels','playStep','observed','botReview','buryLocked'];
export function checkpoint(g) {
  return structuredClone(Object.fromEntries(fields.filter(k=>k in g).map(k=>[k,g[k]])));
}
export function handleUndo(g, seat, action) {
  if(action.type==='undo' && g.solo && seat===0 && g.soloUndo?.length){
   const {soloPlayCount=0,...snapshot}=g.soloUndo.pop();
   if(g.soloPlays)g.soloPlays.length=soloPlayCount;
   if(g.phase==='done')g.scorebook?.pop();
   for(const key of fields)delete g[key];
   Object.assign(g,snapshot,{vote:null,undoSerial:(g.undoSerial||0)+1});
   delete g.result;delete g.reviewUntil;delete g.throwFailure;
   return;
 }
 if(action.type==='undo'){
    const scope=g.currentTurns?.[seat]?'current':'previous';
    if(g.vote || !(scope==='current'?g.currentTurns:g.previousTurns)?.[seat])throw Error('当前无法申请悔牌');
    if(g.players.some(p=>p.offline))throw Error('需等离线玩家回桌后才能申请悔牌');
    g.vote={seat,scope, yes:g.players.map((p,i)=>p.bot||i===seat),started:Date.now()};
  }else if(action.type==='vote'){
    if(!g.vote||g.vote.yes[seat]||typeof action.yes!=='boolean')throw Error('当前无需表决');
    if(!action.yes){
      if(g.phase==='review')g.reviewUntil+=Date.now()-g.vote.started;
      addChat(g,null,g.players[seat].name+(g.players[seat].offline?'已离线，悔牌表决未通过':' 不同意悔牌'));
      g.vote=null;g.log.push('悔牌申请未通过');return;
    }
    g.vote.yes[seat]=true;
  }else throw Error('请先完成悔牌表决');
  if(!g.vote.yes.every(Boolean))return;
  const target=g.vote.seat, current=g.vote.scope==='current', history=current?g.currentTurns:g.previousTurns, snapshot=history[target];
  const prior={};
  for(const play of snapshot.trick)if(history[play.i])prior[play.i]=history[play.i];
  if(g.phase==='done')g.scorebook?.pop();
  for(const key of fields)delete g[key];
  Object.assign(g,structuredClone(snapshot),{currentTurns:prior,previousTurns:current?g.previousTurns:{},vote:null,undoSerial:(g.undoSerial||0)+1});
  delete g.result;delete g.reviewUntil;
}
