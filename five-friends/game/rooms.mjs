import {upgradeBotRoles} from './bot-roles.mjs';
import {customAvatar,presetAvatar} from './avatar-id.mjs';
import {startSeating,pickSeat,progressSeating,discardAction,cancelDiscard} from './room-controls.mjs';
import {tableMessage} from './chat.mjs';
import {room,view,act,advance,tick,setSoloFast,closeBidChoice} from './table.mjs';

import {membership,memberView,watchEvent} from './membership.mjs';
import {offlineMs,expiry,transferHost,syncPresence} from './room-presence.mjs';
export {offlineMs};
const onlineSeatSQL=`EXISTS (SELECT 1 FROM json_each(rooms.state,'$.players') p
  WHERE coalesce(json_extract(p.value,'$.bot'),0)=0 AND coalesce(json_extract(p.value,'$.offline'),0)=0
  AND json_extract(p.value,'$.seen')>?)`;
function savedRoom(code,g){return {savedRoom:{code,round:g.round,phase:g.phase,until:expiry(g)}}}
function freshRoom(token,nickname,avatar,now){
  const g=room(token,nickname,avatar);
  g.ownerToken=token;g.creator=nickname;g.players[0].seen=now;g.expiresAt=expiry(g);g.gameRevision=0;
  return g;
}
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
  p.offline=true;p.awaySince=now;delete p.autoAfter;
  announce(g,p,text,now);
  const seat=g.players.indexOf(p),clock=g.freezeAt??now;
  if(g.paused&&(g.pauseSeat===seat||g.pauseSeat==null)){
    g.paused=false;delete g.pauseSeat;g.nextDraw=clock+180;
  }
  if(g.thinkingSeat===seat){
    delete g.thinkingSeat;g.bidUntil=(g.choiceSince??clock)+(g.bidTimeLeft??7000);
  }
}
export async function roomRequest(req,db){
 try{
  const {op,token,name,action,revision,target,seatRevision,yes,id,avatar:choice,code:requested,until}=await req.json();
  if(typeof token!=='string'||!/^[a-zA-Z0-9-]{30,80}$/.test(token))return reply({error:'座位凭证无效'},400);
  const nickname=String(name||'牌友').trim().slice(0,12)||'牌友';
  const avatar=presetAvatar(choice)||customAvatar(choice)?choice:0;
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
      FROM rooms WHERE json_extract(state,'$.expiresAt')>? AND ${onlineSeatSQL} ORDER BY code`,Date.now(),Date.now()-offlineMs);
    return reply({rooms});
  }
  if(op==='create'){
    const now=Date.now();
    await db.run(reapSQL,now);
    const saved=await db.get(`SELECT code,state FROM rooms WHERE json_extract(state,'$.ownerToken')=?
      AND NOT ${onlineSeatSQL} ORDER BY json_extract(state,'$.expiresAt') DESC LIMIT 1`,token,now-offlineMs);
    if(saved)return reply(savedRoom(saved.code,JSON.parse(saved.state)));
    for(let k=0;k<6;k++){
      const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
      const g=freshRoom(token,nickname,avatar,now);
      if(await db.run('INSERT OR IGNORE INTO rooms(code,revision,state) VALUES (?,0,?)',code,JSON.stringify(g))){
        return reply({code,revision:0,...view(g,0),...memberView(g,token)});
      }
    }
    throw Error('请重试建房');
  }
  const code=String(requested);
  if(!['resumeRoom','restartRoom','reconnect','read','chat','enter','join','leave','action','spectate','watch','replace','decide','kick','quit'].includes(op))throw Error('未知房间操作');
  for(let attempt=0;attempt<10;attempt++){
    const row=await db.get('SELECT * FROM rooms WHERE code=?',code);
    if(!row)return missing();
    const g=JSON.parse(row.state),now=Date.now(),previousExpiry=g.expiresAt;
    const drop=()=>db.run('DELETE FROM rooms WHERE code=? AND revision=?',code,row.revision);
    if(previousExpiry<=now){if(await drop())return missing();continue}
    const current=g.gameRevision??row.revision;
    let i=g.players.findIndex(p=>p.token===token);
    let changed=upgradeBotRoles(g.players),dirty=false;
    for(const p of g.players){
      if(p.bot)continue;
      if(p.autoAfter!=null){delete p.autoAfter;changed=true}
      if(p.seen==null){p.seen=now;dirty=true}
      if(!p.offline && p.seen+offlineMs<=now){markAway(g,p,'已离线',p.seen+offlineMs);changed=true}
    }
    if(syncPresence(g,now))changed=true;
    if(transferHost(g))changed=true;
    if(op==='resumeRoom'||op==='restartRoom'){
      if(i<0||g.ownerToken!==token)return reply({error:'仅原房主可以恢复房间'},403);
      if(g.parkedAt==null||expiry(g)!==until)return reply({error:'房间状态已变，请重新进入大厅查看'},409);
      if(op==='restartRoom'){
        const clean=freshRoom(token,nickname,avatar,now);
        clean.gameRevision=current+1;
        if(!await db.run('UPDATE rooms SET revision=revision+1,state=? WHERE code=? AND revision=?',JSON.stringify(clean),code,row.revision))continue;
        return reply({code,revision:clean.gameRevision,...view(clean,0),...memberView(clean,token)});
      }
    }
    if(op==='reconnect'&&g.ownerToken===token&&g.parkedAt!=null)return reply(savedRoom(code,g));
    if(g.parkedAt!=null&&i<0&&!g.watchers?.some(w=>w.token===token))return reply({error:'房间已暂存'},403);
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
    i=membership(g,['resumeRoom','reconnect'].includes(op)?'join':op,token,nickname,avatar,target,yes,now);
    if(choice!==undefined&&(presetAvatar(choice)||customAvatar(choice))&&['enter','join','resumeRoom','spectate'].includes(op)){
      const member=g.players.find(p=>p.token===token)||g.watchers?.find(p=>p.token===token);
      if(member&&member.avatar!==avatar){member.avatar=avatar;changed=true}
    }
    if(g.soloFast&&g.players.filter(p=>!p.bot).length!==1){setSoloFast(g,false,now);changed=true}
    if(!known||['kick','quit','decide','replace','watch','spectate','enter'].includes(op)||(i<0&&op==='leave'))changed=true;
    if(i>=0){
      const p=g.players[i];
      if(op==='leave'){
        if(!p.left){markAway(g,p,'已暂离房间',now);p.left=true;changed=true}
      }else if(op!=='quit'){
        if(p.left&&!['enter','join','resumeRoom','reconnect'].includes(op))return reply({error:'你已离房，请重新入座'},410);
        if(p.offline){p.offline=false;delete p.awaySince;p.left=false;announce(g,p,'已回到原座位',now);changed=true}
        if(now-p.seen>=renewMs||changed){p.seen=now;dirty=true}
      }
    }
    for(let j=0;j<g.players.length;j++){
      if(roster[j]!==g.players[j].token||g.players[j].offline||g.players[j].managed){
        if(g.bidChoices?.[j]!=null){closeBidChoice(g,j,g.freezeAt??now);changed=true}
        if(g.pendingBids?.[j]){delete g.pendingBids[j];changed=true}
      }
    }
    if(!g.players.some(p=>!p.bot)){if(await drop())return reply({left:true,closed:true});continue}
    if(transferHost(g))changed=true;
    if(syncPresence(g,now))changed=true;
    if(op==='chat'){
      tableMessage(g,i>=0?i:watcher.seat,i>=0?g.players[i].name:watcher.name+'（旁观）',action);changed=true;
    }
    if(g.discard&&(g.players.some((p,j)=>p.token!==roster[j]||(!p.bot&&p.offline))||g.players.length!==roster.length)){
      cancelDiscard(g,now,'成员已变动，扔牌表决已取消');changed=true;
    }
    if(g.vote){
      for(let seat=0;g.vote && seat<g.players.length;seat++){
        if(g.players[seat].offline && !g.vote.yes[seat]){act(g,seat,{type:'vote',yes:false});changed=true}
      }
    }
    const phase=g.phase,bidDeadline=g.bidUntil;
    if(g.parkedAt==null&&!g.awayPause&&progressSeating(g,now)){changed=true;i=g.players.findIndex(p=>p.token===token)}
    if(syncPresence(g,now))changed=true;
    if(g.parkedAt==null&&tick(g,now))changed=true;
    if(changed&&g.parkedAt==null)advance(g);
    if(syncPresence(g,now))changed=true;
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
          for(const seat of g.awayPause.seats)g.players[seat].managed=true;
          syncPresence(g,now);
        }
        else if(g.awayPause&&!['managed','closeBid','gift','rerollBot'].includes(action.type))throw Error('有玩家暂离，请先继续对局');
        else if(['discard','discardVote'].includes(action.type))discardAction(g,i,action,now);
        else if(g.discard)throw Error('请先完成扔牌表决');
        else if(action.type==='speed'){
          if(g.players.filter(p=>!p.bot).length!==1||typeof action.enabled!=='boolean')throw Error('仅一名真人在座时可加速');
          setSoloFast(g,action.enabled,now);
        }
        else if(action.type==='start'&&g.phase==='lobby'&&g.ownerToken===token)startSeating(g,now);
        else if(action.type==='pickSeat'){pickSeat(g,i,action,now);syncPresence(g,now);if(!g.awayPause)progressSeating(g,now)}
        else act(g,i,action);
        syncPresence(g,now);advance(g);syncPresence(g,now);changed=true}catch(e){failure=reply({error:e.message},400)}}
    }
    if(g.players.length!==roster.length||g.players.some((p,j)=>p.token!==roster[j]))g.seatRevision=(g.seatRevision??0)+1;
    g.gameRevision=current+(changed?1:0);
    g.expiresAt=expiry(g);
    if(changed||dirty){
      if(!await db.run('UPDATE rooms SET revision=revision+1,state=? WHERE code=? AND revision=?',JSON.stringify(g),code,row.revision))continue;
    }
    return failure??reply((op==='leave'||op==='quit')?{left:true}:{code,revision:g.gameRevision,...view(g,memberView(g,token).seat,i<0),...memberView(g,token)});
  }
  return reply({error:'牌桌正在同步，请重试'},409);
 }catch(e){return reply({error:e.message},400)}
}
