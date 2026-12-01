import {addChat} from './chat.mjs';
export function watchEvent(g,message){g.log=[...g.log.slice(-18),message];addChat(g,null,message)}
export function memberView(g,token){
 const seat=g.players.findIndex(p=>p.token===token),watcher=g.watchers?.find(w=>w.token===token);
 const vote=g.replacement;
 return {seat:seat<0?watcher.seat:seat,spectating:seat<0,isOwner:g.ownerToken===token,
   spectators:(g.watchers||[]).filter(w=>w.seen).map(({name,avatar,seat})=>({name,avatar,seat})),
   replacement:vote?{target:vote.target,name:vote.name,canVote:vote.voters.includes(token)&&!vote.yes.includes(token),yes:vote.yes.length,total:vote.voters.length}:null};
}
export function membership(g,op,token,name,avatar,target,yes,now){
 g.watchers??=[];g.ownerToken??=g.players[0].token;
 let seat=g.players.findIndex(p=>p.token===token),w=g.watchers.find(p=>p.token===token);
 const p=g.players[target],valid=Number.isInteger(target)&&!!p;
 if(op==='enter'){
   if(seat<0){
     const vacancy=g.players.findIndex(p=>p.vacant);
     const hole=vacancy>=0?vacancy:g.players.findIndex(p=>p.bot);
     seat=hole>=0?hole:g.players.length;
     if(seat>=5)throw Error('没有空位');
     g.players[seat]={token,name,avatar,seen:now};
     if(w?.seen)watchEvent(g,w.name+'结束旁观，已入座');
     g.watchers=g.watchers.filter(x=>x!==w);w=null;
     g.replacement=null;
   }
 }
 if(['enter','join','spectate'].includes(op)&&g.blocked)g.blocked=g.blocked.filter(id=>id!==token);
 if(['join','spectate'].includes(op)&&seat<0&&!w){
   const hole=g.players.findIndex(p=>p.vacant);
   if(op==='join'&&g.phase==='lobby'&&(hole>=0||g.players.length<5)){
     seat=hole<0?g.players.length:hole;g.players[seat]={name,token,avatar,seen:now};
   }else{w={token,name,avatar,seat:0};g.watchers.push(w)}
 }
 if(seat<0&&!w)throw Error('请重新加入房间');
 if(w&&op!=='leave'&&!w.seen){w.seen=now;watchEvent(g,w.name+'开始旁观'+g.players[w.seat].name)}
 if(w&&op==='leave'){if(w.seen)watchEvent(g,w.name+'结束旁观');g.watchers=g.watchers.filter(x=>x!==w);if(g.replacement?.token===token)g.replacement=null}
 if(w&&op==='watch'){if(!valid)throw Error('座位不存在');if(w.seat!==target)watchEvent(g,w.name+'切换到旁观'+p.name);w.seat=target}
 if(op==='kick'||op==='quit'){
   const index=op==='quit'?seat:target;
   const departing=g.players[index];
   if(!departing||departing.bot||(op==='kick'&&(g.ownerToken!==token||!valid||seat===target)))throw Error('无法移出该座位');
   if(g.paused&&(g.pauseSeat===index||g.pauseSeat==null)){g.paused=false;g.nextDraw=now+180}
   if(op==='kick')(g.blocked??=[]).push(departing.token);
   g.players[index]={name:'空位',bot:true,vacant:true};
   if(departing.token===g.ownerToken)g.ownerToken=(g.players.find(p=>!p.bot&&!p.offline)||g.players.find(p=>!p.bot))?.token;
   g.replacement=null;if(g.vote)g.vote=null;
   g.presenceNotice={at:now,message:departing.name+(op==='kick'?'已被房主移出房间':'已退出房间')};
 }
 if(op==='replace'){
   if(!w||!valid||!(p.offline||p.vacant)||g.replacement||g.vote)throw Error('当前无法申请接替该座位');
   g.replacement={target,token,name:w.name,voters:g.players.filter(x=>x!==p&&!x.bot).map(x=>x.token),yes:[]};
 }
 if(op==='decide'){
   const v=g.replacement;
   if(!v||!v.voters.includes(token)||v.yes.includes(token)||typeof yes!=='boolean')throw Error('当前无需表决');
   if(yes)v.yes.push(token);else g.replacement=null;
 }
 const v=g.replacement;
 if(v&&v.yes.length===v.voters.length){
   const next=g.watchers.find(x=>x.token===v.token),old=g.players[v.target];
   if(next&&(old.offline||old.vacant)){
     g.players[v.target]={token:next.token,name:next.name,avatar:next.avatar,seen:now};
     if(old.token===g.ownerToken)g.ownerToken=next.token;
     g.watchers=g.watchers.filter(x=>x!==next);
     if(old.token)g.watchers.push({token:old.token,seat:v.target,name:old.name,avatar:old.avatar});
     watchEvent(g,next.name+'结束旁观，接替'+old.name+'的座位');
     g.presenceNotice={at:now,message:next.name+'已接替座位'};if(next.token===token)seat=v.target;
   }
   g.replacement=null;
 }
 return seat;
}
