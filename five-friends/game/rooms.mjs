import {startSeating,pickSeat,progressSeating,discardAction,cancelDiscard} from './room-controls.mjs';
import {tableMessage} from './chat.mjs';
import {room,view,act,advance,tick,setSoloFast,closeBidChoice} from './table.mjs';

import {membership,memberView,watchEvent} from './membership.mjs';
export const offlineMs=20000;
const renewMs=5000;
export const reapSQL="DELETE FROM rooms WHERE json_extract(state,'$.expiresAt') <= ?";
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const missing=()=>reply({error:'房间已解散或房间号不存在'},404);
function announce(g,p,text,now){
  const message=p.name+text;
  g.presenceNotice={message,at:now};
  g.log=[...g.log.slice(-18),message];
}
function markAway(g,p,text,now){
  p.offline=true;p.autoAfter=now+10000;
  announce(g,p,text,now);
  if(!['done','lobby'].includes(g.phase)&&!g.awayPause){
    cancelDiscard(g,now,'成员暂离，扔牌表决已取消');
    g.awayPause={id:crypto.randomUUID(),name:p.name,at:now};
  }
  if(g.paused && (g.pauseSeat===g.players.indexOf(p)||g.pauseSeat==null)){
    g.paused=false;g.nextDraw=now+180;
  }
}
function expiry(g){
  const humans=g.players.filter(p=>!p.bot&&!p.left);
  return Math.max(0,...humans.map(p=>p.seen+offlineMs+60000));
}
export async function roomRequest(req,db,schedule=()=>{}){
 try{
  const {op,token,name,action,revision,target,seatRevision,yes,id,avatar:choice,code:requested}=await req.json();
  if(typeof token!=='string'||!/^[a-zA-Z0-9-]{30,80}$/.test(token))return reply({error:'座位凭证无效'},400);
  const nickname=String(name||'牌友').trim().slice(0,12)||'牌友';
  const avatar=Number.isInteger(choice)&&choice>=0&&choice<10?choice:0;
  if(op==='soloList'){
    const players=await db.all('SELECT name,avatar FROM solo_presence WHERE seen>? ORDER BY name,avatar,session',Date.now()-30000);
    return reply({players});
  }
  if(op==='soloHere'){
    const now=Date.now();
    await db.run('DELETE FROM solo_presence WHERE seen<=?',now-30000);
    await db.run('INSERT INTO solo_presence(session,name,avatar,seen) VALUES (?,?,?,?) ON CONFLICT(session) DO UPDATE SET name=excluded.name,avatar=excluded.avatar,seen=excluded.seen',token,nickname,avatar,now);
    return reply({ok:true});
  }
  if(op==='soloLeave'){
    await db.run('DELETE FROM solo_presence WHERE session=?',token);
    return reply({ok:true});
  }
  if(op==='list'){
    const rooms=await db.all(`SELECT code,coalesce(json_extract(state,'$.creator'),json_extract(state,'$.players[0].name')) AS creator,
      (SELECT count(*) FROM json_each(rooms.state,'$.players') p WHERE coalesce(json_extract(p.value,'$.bot'),0)=0
      AND coalesce(json_extract(p.value,'$.vacant'),0)=0) AS seated
      FROM rooms WHERE json_extract(state,'$.expiresAt')>? ORDER BY code`,Date.now());
    return reply({rooms});
  }
  if(op==='create'){
    await db.run(reapSQL,Date.now());
    for(let k=0;k<6;k++){
      const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
      const g=room(token,nickname,avatar);g.ownerToken=token;g.creator=nickname;
      g.players[0].seen=Date.now();g.expiresAt=expiry(g);g.gameRevision=0;
      if(await db.run('INSERT OR IGNORE INTO rooms(code,revision,state) VALUES (?,0,?)',code,JSON.stringify(g))){
        schedule(code,g.expiresAt);return reply({code,revision:0,...view(g,0),...memberView(g,token)});
      }
    }
    throw Error('请重试建房');
  }
  const code=String(requested);
  if(!['read','chat','enter','join','leave','action','spectate','watch','replace','decide','kick','quit'].includes(op))throw Error('未知房间操作');
  for(let attempt=0;attempt<10;attempt++){
    const row=await db.get('SELECT * FROM rooms WHERE code=?',code);
    if(!row)return missing();
    const g=JSON.parse(row.state),now=Date.now(),previousExpiry=g.expiresAt;
    const current=g.gameRevision??row.revision;
    let i=g.players.findIndex(p=>p.token===token);
    let changed=false,dirty=false;
    for(const p of g.players){
      if(p.bot)continue;
      if(p.offline && p.autoAfter<=now){delete p.autoAfter;changed=true}
      if(p.seen==null){p.seen=now;dirty=true}
      if(!p.offline && p.seen+offlineMs<=now){markAway(g,p,'已离线',now);changed=true}
    }
    const drop=()=>db.run('DELETE FROM rooms WHERE code=? AND revision=?',code,row.revision);
    if(!expiry(g)){if(await drop())return missing();continue}
    if(g.blocked?.includes(token)&&!['enter','join','spectate'].includes(op))return reply({error:'你已被房主移出房间'},403);
    const known=i>=0||g.watchers?.some(w=>w.token===token);
    if(!known&&!['enter','join','spectate'].includes(op))return reply({error:'请重新加入房间'},403);
    if(i<0&&op==='action')return reply({error:'旁观时无法出牌'},400);
    if(op==='decide'&&id!=null&&id!==g.replacement?.id)return reply({error:'让位申请已结束'},409);
    if(['kick','decide','replace'].includes(op)&&revision!==current&&!(op==='decide'&&id&&id===g.replacement?.id)&&!(op==='replace'&&seatRevision===(g.seatRevision??0)))return reply({error:'牌桌已更新，请重试'},409);
    for(const watcher of g.watchers||[]){
      if(watcher.seen && watcher.seen+offlineMs<=now && watcher.token!==token){
        watcher.seen=0;watchEvent(g,watcher.name+'已离线，结束旁观');changed=true;
        if(g.replacement?.token===watcher.token)g.replacement=null;
      }
    }
    const watcher=g.watchers?.find(w=>w.token===token);
    if(watcher&&op!=='leave'){
      if(!watcher.seen)changed=true;
      else if(now-watcher.seen>=renewMs){watcher.seen=now;dirty=true}
    }
    if(op==='enter'&&i<0&&g.players.length>=5&&!g.players.some(p=>p.bot))return reply({full:true});
    const roster=g.players.map(p=>p.token);
    if(op==='replace'&&g.discard)throw Error('请先完成扔牌表决');
    i=membership(g,op,token,nickname,avatar,target,yes,now);
    if(g.soloFast&&g.players.filter(p=>!p.bot).length!==1){setSoloFast(g,false,now);changed=true}
    for(let j=0;j<g.players.length;j++){
      if(roster[j]!==g.players[j].token||g.players[j].offline||g.players[j].managed){
        if(g.bidChoices?.[j]!=null){closeBidChoice(g,j,g.awayPause?.at??now);changed=true}
        if(g.pendingBids?.[j]){delete g.pendingBids[j];changed=true}
      }
    }
    if(!known||['kick','quit','decide','replace','watch','spectate','enter'].includes(op)||(i<0&&op==='leave'))changed=true;
    if(i>=0){
    const p=g.players[i];
    if(op==='quit'||op==='leave'){
      if(op==='leave'&&!p.left){markAway(g,p,'已暂离房间',now);p.left=true;changed=true}
      if(!g.players.some(p=>!p.bot&&!p.offline)){if(await drop())return reply({left:true,closed:true});continue}
    }else{
      if(p.left && !['enter','join'].includes(op))return reply({error:'你已离房，请重新入座'},410);
      if(p.offline){p.offline=false;delete p.autoAfter;p.left=false;announce(g,p,'已回到原座位',now);changed=true}
      if(now-p.seen>=renewMs||changed){p.seen=now;dirty=true}
    }
    }
    if(op==='chat'){
      tableMessage(g,i>=0?i:watcher.seat,i>=0?g.players[i].name:watcher.name+'（旁观）',action);changed=true;
    }
    if(g.discard&&(g.players.some((p,j)=>p.token!==roster[j]||(!p.bot&&p.offline))||g.players.length!==roster.length)){
      cancelDiscard(g,now,'成员已变动，扔牌表决已取消');changed=true;
    }
    if(g.vote){
      for(let seat=0;g.vote && seat<g.players.length;seat++){
        if(g.players[seat].offline && !g.players[seat].autoAfter && !g.vote.yes[seat]){act(g,seat,{type:'vote',yes:false});changed=true}
      }
    }
    const phase=g.phase,bidDeadline=g.bidUntil;
    if(!g.awayPause&&progressSeating(g,now)){changed=true;i=g.players.findIndex(p=>p.token===token)}
    if(tick(g,now))changed=true;
    if(changed)advance(g);
    let failure;
    if(op==='action'){
      const simultaneous=(action?.type==='continueTable'&&!!g.awayPause&&action.id===g.awayPause.id)||(action?.type==='vote'&&!!g.vote&&action.id===g.vote.started)||(action?.type==='pickSeat'&&action.id===g.seating?.id&&!!g.seating)||
        (action?.type==='discardVote'&&!!g.discard&&action.id===g.discard.id);
      const live=simultaneous||action?.round===g.round && (action.type==='managed' || action.type==='speed' ||
        (['bid','openBid','closeBid','autoBid','cancelAutoBid'].includes(action.type)&&['draw','bid'].includes(action.phase)&&['draw','bid'].includes(g.phase)) || (action.type==='discard'&&phase===g.phase&&action.phase===phase) ||
        (action.phase===g.phase && ((g.phase==='draw' && ['pause','resume','bid'].includes(action.type)) ||
        (g.phase==='bid' && ['bid','think','unthink'].includes(action.type)))));
      if(!live && (revision!==current||phase!==g.phase||(phase==='bid' && bidDeadline!=null && bidDeadline!==g.bidUntil && ['bid','pass','think','unthink'].includes(action?.type))))failure=reply({error:'牌桌已更新，请重试'},409);
      else if(g.players[i].managed && ['play','pass','bid','openBid','autoBid','bury','call','pause','resume','rebury','undo'].includes(action?.type))failure=reply({error:'请先取消托管'},400);
      else{try{
        if(action.type==='vote'&&action.id!=null&&action.id!==g.vote?.started)throw Error('悔牌申请已结束');
        if(action.type==='undo'&&g.replacement)throw Error('请先完成让位表决');
        if(action.type==='continueTable'){
          if(!g.awayPause||action.id!==g.awayPause.id)throw Error('牌局已经继续');
          const elapsed=now-g.awayPause.at;
          for(const key of ['nextDraw','bidUntil','reviewUntil','choiceSince'])if(g[key]!=null)g[key]+=elapsed;
          if(g.vote)g.vote.started+=elapsed;
          if(g.seating){g.seating.opens+=elapsed;if(g.seating.ends)g.seating.ends+=elapsed}
          delete g.awayPause;
        }
        else if(g.awayPause&&!['managed','closeBid','gift'].includes(action.type))throw Error('有玩家暂离，请先继续对局');
        else if(['discard','discardVote'].includes(action.type))discardAction(g,i,action,now);
        else if(g.discard)throw Error('请先完成扔牌表决');
        else if(action.type==='speed'){
          if(g.players.filter(p=>!p.bot).length!==1||typeof action.enabled!=='boolean')throw Error('仅一名真人在座时可加速');
          setSoloFast(g,action.enabled,now);
        }
        else if(action.type==='start'&&g.phase==='lobby'&&g.ownerToken===token)startSeating(g,now);
        else if(action.type==='pickSeat'){pickSeat(g,i,action,now);progressSeating(g,now)}
        else act(g,i,action);
        advance(g);changed=true}catch(e){failure=reply({error:e.message},400)}}
    }
    if(g.players.length!==roster.length||g.players.some((p,j)=>p.token!==roster[j]))g.seatRevision=(g.seatRevision??0)+1;
    g.gameRevision=current+(changed?1:0);
    g.expiresAt=expiry(g);
    if(changed||dirty){
      if(!await db.run('UPDATE rooms SET revision=revision+1,state=? WHERE code=? AND revision=?',JSON.stringify(g),code,row.revision))continue;
      if(previousExpiry!==g.expiresAt)schedule(code,g.expiresAt);
    }
    return failure??reply((op==='leave'||op==='quit')?{left:true}:{code,revision:g.gameRevision,...view(g,memberView(g,token).seat,i<0),...memberView(g,token)});
  }
  return reply({error:'牌桌正在同步，请重试'},409);
 }catch(e){return reply({error:e.message},400)}
}
