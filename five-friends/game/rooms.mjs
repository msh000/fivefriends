import {tableMessage} from './chat.mjs';
import {room,view,act,advance,tick} from './table.mjs';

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
  if(g.paused && (g.pauseSeat===g.players.indexOf(p)||g.pauseSeat==null)){
    g.paused=false;g.nextDraw=now+180;
  }
}
function expiry(g){
  return Math.max(0,...g.players.filter(p=>!p.bot&&!p.offline).map(p=>p.seen+offlineMs));
}
export async function roomRequest(req,db,schedule=()=>{}){
 try{
  const {op,token,name,action,revision,target,yes,avatar:choice,code:requested}=await req.json();
  if(typeof token!=='string'||!/^[a-zA-Z0-9-]{30,80}$/.test(token))return reply({error:'座位凭证无效'},400);
  const nickname=String(name||'牌友').trim().slice(0,12)||'牌友';
  const avatar=Number.isInteger(choice)&&choice>=0&&choice<10?choice:0;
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
    if(['kick','decide','replace'].includes(op)&&revision!==current)return reply({error:'牌桌已更新，请重试'},409);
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
    i=membership(g,op,token,nickname,avatar,target,yes,now);
    if(!known||['kick','quit','decide','replace','watch','spectate','enter'].includes(op)||(i<0&&op==='leave'))changed=true;
    if(i>=0){
    const p=g.players[i];
    if(op==='quit'||op==='leave'){
      if(op==='leave'&&!p.left){markAway(g,p,'已暂离房间',now);p.left=true;changed=true}
      if(!expiry(g)){if(await drop())return reply({left:true,closed:true});continue}
    }else{
      if(p.left && !['enter','join'].includes(op))return reply({error:'你已离房，请重新入座'},410);
      if(p.offline){if(g.replacement?.target===i)g.replacement=null;p.offline=false;delete p.autoAfter;p.left=false;announce(g,p,'已回到原座位',now);changed=true}
      if(now-p.seen>=renewMs||changed){p.seen=now;dirty=true}
    }
    }
    if(op==='chat'){
      tableMessage(g,i>=0?i:watcher.seat,i>=0?g.players[i].name:watcher.name+'（旁观）',action);changed=true;
    }
    if(g.vote){
      for(let seat=0;g.vote && seat<g.players.length;seat++){
        if(g.players[seat].offline && !g.players[seat].autoAfter && !g.vote.yes[seat]){act(g,seat,{type:'vote',yes:false});changed=true}
      }
    }
    const phase=g.phase,bidDeadline=g.bidUntil;
    if(tick(g,now))changed=true;
    if(changed)advance(g);
    let failure;
    if(op==='action'){
      const live=action?.round===g.round && (action.type==='managed' ||
        (action.phase===g.phase && ((g.phase==='draw' && ['pause','resume','bid'].includes(action.type)) ||
        (g.phase==='bid' && ['bid','think','unthink'].includes(action.type)))));
      if(!live && (revision!==current||phase!==g.phase||(phase==='bid' && bidDeadline!=null && bidDeadline!==g.bidUntil && ['bid','pass','think','unthink'].includes(action?.type))))failure=reply({error:'牌桌已更新，请重试'},409);
      else if(g.players[i].managed && ['play','pass','bid','bury','call','pause','resume','rebury','undo'].includes(action?.type))failure=reply({error:'请先取消托管'},400);
      else{try{act(g,i,action);advance(g);changed=true}catch(e){failure=reply({error:e.message},400)}}
    }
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
