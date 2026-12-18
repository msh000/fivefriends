import {watchEvent} from './membership.mjs';

export const offlineMs=20000;
const retentionMs=24*60*60*1000;
const waiting=p=>!p.bot&&p.offline&&!p.managed;
const personalTurns=new Set(['bury','call','play']);

export function expiry(g){
  const humans=g.players.filter(p=>!p.bot);
  return humans.length?Math.max(...humans.map(p=>p.offline?p.awaySince??p.seen+offlineMs:p.seen+offlineMs))+retentionMs:0;
}

export function transferHost(g){
  const owner=g.players.find(p=>p.token===g.ownerToken&&!p.bot);
  if(!owner?.offline)return false;
  const next=g.players.find(p=>!p.bot&&!p.offline);
  if(!next)return false;
  g.ownerToken=next.token;
  watchEvent(g,owner.name+'暂离，房主已转移给'+next.name);
  return true;
}

function unfreeze(g,elapsed,now){
  for(const key of ['nextDraw','bidUntil','reviewUntil','choiceSince'])if(g[key]!=null)g[key]+=elapsed;
  if(g.phase==='draw'&&g.nextDraw<now)g.nextDraw=now+1;
  if(g.seating){
    g.seating.opens+=elapsed;
    if(g.seating.ends!=null)g.seating.ends+=elapsed;
  }
}

export function syncPresence(g,now){
  const humans=g.players.filter(p=>!p.bot);
  const parked=humans.length>0&&humans.every(p=>p.offline);
  let changed=false;
  if(parked&&g.parkedAt==null){
    g.parkedAt=Math.max(...humans.map(p=>p.awaySince??now));changed=true;
  }else if(!parked&&g.parkedAt!=null){delete g.parkedAt;changed=true}

  const seats=[];
  for(const [i,p] of g.players.entries()){
    if(!waiting(p))continue;
    if(g.phase==='draw'||(personalTurns.has(g.phase)&&i===g.turn))seats.push(i);
    if(g.phase==='seating'&&!g.seating.ends&&!g.seating.picks.includes(i)&&now>=g.seating.opens&&
      (now>=g.seating.opens+5000||g.players.every((q,j)=>q.bot||q.managed||q.offline||g.seating.picks.includes(j))))seats.push(i);
  }
  // A legacy room may already have a running pause without a separate clock.
  const start=g.freezeAt??g.awayPause?.at;
  if(seats.length){
    if(String(g.awayPause?.seats)!==String(seats)){
      g.awayPause={id:crypto.randomUUID(),seats,name:seats.map(i=>g.players[i].name).join('、'),at:start??now};
      changed=true;
    }
  }else if(g.awayPause){delete g.awayPause;changed=true}
  if(parked||seats.length){
    if(g.freezeAt==null){g.freezeAt=start??g.parkedAt??now;changed=true}
  }else if(start!=null){unfreeze(g,Math.max(0,now-start),now);delete g.freezeAt;changed=true}
  return changed;
}
