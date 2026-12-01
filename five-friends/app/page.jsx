'use client';
import {readSetting,writeSetting,seatToken} from './client-storage.mjs';
import {ThrowDialog} from './throw-dialog.jsx';
import {readTraining} from './training-settings.mjs';
import {TablePanel,GiftFlights,level} from './table-extras.jsx';
import {tableMessage,isSticker} from '../game/chat.mjs';
import {ChatMenu,ChatBubble} from './table-chat.jsx';
import {Portrait,portraits} from './portraits.jsx';
import {Card,DeckProvider} from './card-picture.jsx';
import {ruffIcon,bigIcon} from './card-art.mjs';
import {useState,useEffect,useRef} from 'react';
import {room,act,advance,view,tick,setSoloMode,setSoloFast,canBidSuit,defenderScore} from '../game/table.mjs';
import {suits,faces,label,lane,value,whole,points,ruffSeats} from '../game/rules.mjs';
import {pendingHintView,sortedPlay} from './play-selection.mjs';
import {playHints} from '../game/hints.mjs';
import {handLayout,copies,handLanes} from './hand-layout.mjs';
const stage={lobby:'等候入座',draw:'摸牌',bid:'最后亮主',bury:'扣底',call:'找朋友',play:'出牌',review:'本轮收牌',done:'本局结算'};
function CenterSuit({id}){
 return <span className={'centerSuit'+(id===1||id===3?' redSuit':'')}>{suits[id]}︎</span>;
}
function cardsOf(cards){return cards.map((c,i)=><Card key={i} c={c}/>)}
function groupedCards(groups){
 return groups.map((cards,i)=><span className="playModule" key={i}>{cardsOf(cards)}</span>);
}
function fan(){return <div className="fan" aria-hidden="true">{[47,9,36,24,51].map((c,i)=><div key={c} className="fanCard" style={{transform:'rotate('+((i-2)*12)+'deg)'}}><Card c={c}/></div>)}</div>}
function Hand({cards,game,selected,onSelect,enabled}){
 const drag=useRef(null);
 const rail=useRef(null);
 const [width,setWidth]=useState(360);
 useEffect(()=>{
   const el=rail.current;
   const measure=()=>setWidth(el.clientWidth);
   measure();
   const observer=new ResizeObserver(measure);
   observer.observe(el);
   return ()=>observer.disconnect();
 },[]);
 const sorted=handLanes(game.trump).flatMap(l=>cards.filter(({c})=>lane(c,game)===l));
 function startDrag(e){
   const id=e.target.closest('button[data-card]')?.dataset.card;
   if(!enabled || !id || !e.isPrimary || e.button!==0)return;
   const index=sorted.findIndex(card=>card.id===id);
   drag.current={pointer:e.pointerId,start:index,end:index,initial:selected,adding:!selected.includes(id)};
   e.currentTarget.setPointerCapture(e.pointerId);
   updateRange(index);
 }
 function updateRange(end){
   const {start,initial,adding}=drag.current;
   const next=new Set(initial);
   for(const {id} of sorted.slice(Math.min(start,end),Math.max(start,end)+1)){
     if(adding)next.add(id);
     else next.delete(id);
   }
   drag.current.end=end;
   onSelect([...next]);
 }
 function moveDrag(e){
   if(!enabled || drag.current?.pointer!==e.pointerId)return;
   const card=document.elementFromPoint(e.clientX,e.clientY)?.closest('button[data-card]');
   if(!card || !rail.current.contains(card))return;
   const index=sorted.findIndex(c=>c.id===card.dataset.card);
   if(index>=0 && index!==drag.current.end)updateRange(index);
 }
 function endDrag(e){
   if(drag.current?.pointer===e.pointerId)drag.current=null;
 }
 return <div className="compactHand" ref={rail} onPointerDown={startDrag} onPointerMove={moveDrag}
   onPointerUp={e=>{moveDrag(e);endDrag(e)}} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>{handLayout(sorted,width).map((row,i)=>
   <div key={i} className="compactRow" style={{'--cardWidth':row.cardWidth+'px','--step':row.step+'px'}}>
   {row.cards.map(({c,id})=><button key={id} data-card={id} aria-label={(lane(c,game)===4?'主牌 ':'')+label(c)}
     aria-pressed={selected.includes(id)} disabled={!enabled}
     className={'physical'+(selected.includes(id)?' lift':'')+(lane(c,game)===4?' handTrump':'')}
     onClick={e=>{if(e.detail===0)onSelect(selected.includes(id)?selected.filter(c=>c!==id):[...selected,id])}}><Card c={c}/></button>)}</div>)}</div>
}
function ThrowNotice({event}){
 const [visible,setVisible]=useState(()=>Date.now()-event.at<5000);
 useEffect(()=>{const timer=setTimeout(()=>setVisible(false),2000);return ()=>clearTimeout(timer)},[]);
 if(!visible)return null;
 return <div className="throwNotice" role="status"><strong>甩牌失败，扣{event.penalty}分</strong><div className="throwCompare"><div>{event.originalGroups?groupedCards(event.originalGroups):cardsOf(event.original)}</div><b>→</b><div>{cardsOf(event.actual)}</div></div></div>
}
function BidClock({g}){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),100);return ()=>clearInterval(timer)},[]);
 const thinking=g.thinkingSeat!=null;
 return <div className="bidClock"><span>全桌亮主 · {thinking?'暂停中':Math.max(0,Math.min(5,Math.ceil(((g.bidUntil??now+5000)-now)/1000)))+' 秒'}</span></div>
}
function BidControls({g,busy,send,turnLabel}){
 const [choice,setChoice]=useState(null);
 const [forcing,setForcing]=useState(false);
 const canAct=!busy;
 const first=(g.bid?.n??0)+1;
 const held=suits.map((_,s)=>g.hand.filter(c=>c===13*s+g.level).length);
 const enabled=s=>canAct && (forcing || canBidSuit(g,g.i,s,held[s]));
 const bidKey=[g.phase,g.bid?.i,g.bid?.s,g.bid?.n,g.turn,g.bidPrompt?g.hand.length:null].join('/');
 const selected=choice?.key===bidKey && enabled(choice.s)?choice.s:null;
 function submit(s,n){setChoice(null);send('bid',{s,n})}
 return <div className="bidControls">
   {g.solo&&<button className="forceToggle" type="button" aria-pressed={forcing} onClick={()=>{setForcing(!forcing);setChoice(null)}}>{forcing?'取消选择':'指定主牌'}</button>}
   <div className={turnLabel?'bidRow finalBidRow':'bidRow'}>
   {turnLabel&&<strong className="turn bidTurn" title={turnLabel}>{turnLabel}</strong>}
   <div className="suitButtons" role="group" aria-label="亮主花色">
     {suits.map((symbol,s)=><button key={s} type="button" className={s===1||s===3?'redSuit':'blackSuit'}
       disabled={!enabled(s)} aria-label={forcing?'指定'+symbol+'为主':symbol+faces[g.level]+'，手中'+held[s]+'张'}
       aria-pressed={selected===s} onClick={()=>{
         if(forcing){setForcing(false);setChoice(null);send('forceTrump',{s});return}
         setChoice(selected===s?null:{s,key:bidKey});
       }}><b>{symbol}{faces[g.level]}</b><span>×{held[s]}</span></button>)}
   </div>
   {g.phase==='bid'&&!g.code&&<button className="bidPass" disabled={busy} onClick={()=>{setChoice(null);send('pass')}}>过</button>}
   {g.code&&g.phase==='bid'&&<button className="bidThink" disabled={busy||(g.thinkingSeat!=null&&g.thinkingSeat!==g.i)} onClick={()=>send(g.thinkingSeat===g.i?'unthink':'think')}>{g.thinkingSeat===g.i?'继续计时':'暂停思考'}</button>}
   </div>
   {selected!==null&&<div className="bidCounts" role="group" aria-label="选择亮牌张数">
     {Array.from({length:held[selected]-first+1},(_,offset)=>first+offset).map(n=><button key={n} onClick={()=>submit(selected,n)}>亮{n}张</button>)}
   </div>}
 </div>;
}
function TableConfirmation({prompt,onCancel,onAccept,onAway}){
 const ref=useRef(null);
 useEffect(()=>{
   const dialog=ref.current;
   dialog.showModal();
   return ()=>dialog.close();
 },[]);
 return <dialog ref={ref} className="tableConfirmation" aria-labelledby="decisionTitle" aria-describedby="decisionMessage"
   onCancel={e=>{e.preventDefault();onCancel()}}>
   <h2 id="decisionTitle">{prompt.title}</h2>
   <p id="decisionMessage">{prompt.message}</p>
   <div className="decisionButtons">
     {!prompt.onlyConfirm&&<button autoFocus onClick={onCancel}>取消</button>}
     {prompt.seated&&<button onClick={onAway}>暂离</button>}
     <button className="gold" onClick={onAccept}>{prompt.accept}</button>
   </div>
 </dialog>;
}
export default function Page(){return <DeckProvider><Game/></DeckProvider>}
function Game(){let [g,set]=useState(null),[name,N]=useState(''),[code,C]=useState(''),[sel,S]=useState([]),[err,E]=useState(''),[busy,B]=useState(false);let local=useRef(null),token=useRef(''),lock=useRef(false);
 const [avatar,setAvatar]=useState(0),[care,setCare]=useState(false);
 function roomOp(op,extra={}){run(async()=>{set(await api({op,code:g.code,revision:g.revision,...extra}));S([])})}
 const [directory,showDirectory]=useState(false),[rooms,setRooms]=useState(null),[notes,setNotes]=useState(true);
 useEffect(()=>{
   if(!directory||g)return;
   let alive=true,pending=false;
   async function refresh(){
     if(pending)return;pending=true;
     try{const result=await api({op:'list'});if(alive)setRooms(result.rooms)}catch(e){if(alive)E(e.message)}finally{pending=false}
   }
   refresh();const timer=setInterval(refresh,3000);
   return ()=>{alive=false;clearInterval(timer)};
 },[directory,!!g]);
 async function postChat(action){
   if(lock.current)return false;
   let sent=false;
   await run(async()=>{
     if(local.current){tableMessage(local.current,0,local.current.players[0].name,action);saveLocal(local.current)}
     else set(await api({op:'chat',code:g.code,action}));
     sent=true;
   });
   return sent;
 }
 const [panel,setPanel]=useState(null);
 useEffect(()=>setPanel(null),[g?.code,!!g]);
 const [prompt,setPrompt]=useState(null);
 const turnKey=JSON.stringify([g?.code,g?.round,g?.phase,g?.turn,g?.revision,g?.undoSerial]);
 const visiblePrompt=prompt&&(prompt.type==='leave'||prompt.turnKey===turnKey);
 useEffect(()=>{setPrompt(null)},[g?.code,!!g]);
 function acceptPrompt(){
   if(!visiblePrompt||lock.current)return;
   setPrompt(null);
   if(prompt.type==='leave')exitTable(prompt.seated?'quit':'leave');
   else if(prompt.type==='kick')roomOp('kick',prompt.payload);
   else send(prompt.type,prompt.payload);
 }
 const [replay,setReplay]=useState(null), replayTimer=useRef(null), hints=useRef(null);
 useEffect(()=>{
   setReplay(null);S([]);hints.current=null;
   return ()=>clearTimeout(replayTimer.current);
 },[g?.round,g?.code,g?.i,g?.spectating,g?.undoSerial]);
 // The deal appends the five pickup cards to the unsorted dealer hand.
 const pickupIds=g?.phase==='bury' && g.i===g.dealer ? copies(g.hand).slice(-5).map(card=>card.id).join(',') : '';
 useEffect(()=>{
   if(pickupIds)S(pickupIds.split(','));
 },[pickupIds,g?.code,g?.round,g?.undoSerial]);
 function showLast(){
   clearTimeout(replayTimer.current);
   setReplay({cards:g.last,win:g.lastWin,points:g.lastPoints,remaining:Math.max(...g.sizes)});
   replayTimer.current=setTimeout(()=>setReplay(null),3000);
 }
 function nextHint(){
   if(g.phase==='bury'){S(copies(g.hint).map(x=>x.id));return}
   const pending=pendingHintView(g);
   const key=JSON.stringify([g.round,g.undoSerial,g.i,g.hand,pending.trick,pending.parts]);
   if(hints.current?.key!==key)hints.current={key,iterator:playHints(pending)};
   let move=hints.current.iterator.next();
   if(move.done){hints.current.iterator=playHints(pending);move=hints.current.iterator.next()}
   if(!move.done)S(copies(move.value).map(x=>x.id));
 }
 function submitCards(){
   if(!active||!(g.phase==='bury'||g.phase==='play'))return;
   const cards=chosenCards();
   if(g.phase==='bury'){
     const scoring=cards.filter(points);
     if(scoring.length){
       const sum=scoring.reduce((n,c)=>n+points(c),0);
       setPrompt({type:'bury',turnKey,title:'扣底含分牌',message:scoring.map(label).join('、')+'，共 '+sum+' 分。',accept:'确认扣底',payload:{cards,confirmPoints:true}});
       return;
     }
     send('bury',{cards,confirmPoints:scoring.length>0});
     return;
   }
   const throwing=g.phase==='play'&&!g.trick.length&&cards.every(c=>lane(c,g)===lane(cards[0],g))&&!whole(cards,g);
   const callsFriend=g.friend===null && g.i!==g.dealer && cards.includes(g.call);
   const warnings=[];
   if(throwing)warnings.push('你正在甩牌，甩错会自动罚分。');
   if(callsFriend)warnings.push('打出'+label(g.call)+'后，你将成为庄家的老友。');
   if(throwing){setPrompt({type:'throw',turnKey,cards,message:warnings.join('\n')});return}
   if(warnings.length){
     setPrompt({type:'play',turnKey,title:throwing?'确认甩牌':'确认认友',message:warnings.join('\n'),accept:throwing?'确认甩牌':'确认出牌',payload:{cards,confirmThrow:throwing}});
     return;
   }
   send('play',{cards,confirmThrow:throwing});
 }
 async function api(payload){let r=await fetch('/api/table',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,token:token.current})});let x=await r.json();if(!r.ok)throw Object.assign(Error(x.error||'房间连接失败'),{status:r.status});return x}
 useEffect(()=>{token.current=seatToken();document.documentElement.dataset.tableReady='1';N(readSetting('ftName')||'');setAvatar(Number(readSetting('ftAvatar'))||0);setCare(readSetting('ftCare')==='1');setNotes(readSetting('ftNotes')!=='0');let invite=new URLSearchParams(location.search).get('room');if(invite){C(invite);if(invite!==readSetting('ftRoom'))return}try{if(!invite&&readSetting('ftSolo')){const restored=JSON.parse(readSetting('ftSolo'));setSoloMode(restored);const initial=view(restored,0);local.current=restored;set(initial)}else if(readSetting('ftRoom'))api({op:'join',code:readSetting('ftRoom')}).then(set).catch(roomError)}catch{}},[]);
 useEffect(()=>{if(!g?.code)return;let alive=true;let polling=false;let id=setInterval(async()=>{if(lock.current||polling)return;polling=true;try{let x=await api({op:'read',code:g.code});if(alive&&!lock.current)set(v=>v?.code===x.code&&v.revision<x.revision?x:v)}catch(e){if(alive&&!lock.current&&[403,404,410].includes(e.status))roomError(e)}finally{polling=false}},['draw','bid','play','review'].includes(g.phase)?400:1200);return()=>{alive=false;clearInterval(id)}},[g?.code,g?.phase]);
 useEffect(()=>{if(g?.code||!['draw','bid','review'].includes(g?.phase)||(g.paused&&!g.bidPrompt))return;
 let timer=setInterval(()=>{let x=local.current;if(!lock.current&&x&&tick(x)){advance(x);saveLocal(x)}},70);
 return ()=>clearInterval(timer)},[g?.code,g?.phase,g?.paused,g?.bidPrompt]);
 async function run(fn){if(lock.current)return;lock.current=true;B(true);E('');try{await fn()}catch(e){E(e.message)}finally{lock.current=false;B(false)}}
 function saveLocal(x){local.current=x;writeSetting('ftSolo',JSON.stringify(x));set(view(x,0))}
 function toggleSpeed(){
   const x=local.current;
   if(!x || lock.current)return;
   setSoloFast(x,!x.soloFast);
   writeSetting('ftSoloFast',x.soloFast?'1':'0');
   saveLocal(x);
 }
 function enter(mode,roomCode=code){run(async()=>{writeSetting('ftName',name);if(mode==='solo'){let x=room(token.current,name.trim()||'我',avatar);setSoloMode(x);x.trainingPolicy=readTraining();setSoloFast(x,readSetting('ftSoloFast')==='1');act(x,0,{type:'start'});advance(x);saveLocal(x)}else{let x=await api({op:mode,code:roomCode,name,avatar});if(x.full){C(roomCode);setPrompt({type:'full',title:'房间已满',message:'要进入旁观席吗？',accept:'进入旁观席'});return}local.current=null;writeSetting('ftRoom',x.code);set(x)}S([])})}
 function send(type,extra={}){run(async()=>{let a={type,...extra,phase:g.phase,round:g.round};if(local.current){let x=JSON.parse(JSON.stringify(local.current));act(x,0,a);advance(x);saveLocal(x)}else{set(await api({op:'action',code:g.code,revision:g.revision,action:a}))}if(type!=='gift'&&!isSticker(type))S([])})}
 function roomError(e){
   if(e.status===404||e.status===410||e.status===403){writeSetting('ftRoom',null);set(null);S([])}
   E(e.message);
 }
 function leave(){
   const seated=!!g.code&&!g.spectating;
   setPrompt({type:'leave',seated,title:seated?'暂离还是退出？':'返回大厅？',message:seated?'暂离可保留座位，退出会立即空出座位。暂离满 10 秒后由电脑接手，最后一名在线玩家离开后房间解散。':g.spectating?'将结束旁观。':'将结束本次练牌。',accept:'退出'});
 }
 function exitTable(op){
   run(async()=>{
     if(g.code){
       try{await api({op,code:g.code})}catch(e){if(e.status!==404&&e.status!==410)throw e}
       C(g.code);
     }
     writeSetting('ftSolo',null);writeSetting('ftRoom',null);local.current=null;
     history.replaceState(null,'',location.pathname);set(null);S([]);E('');
   });
 }
 const [notice,setNotice]=useState('');
 useEffect(()=>{
   const event=g?.presenceNotice;
   if(!g?.code||!event){setNotice('');return}
   const remaining=event.at+7000-Date.now();
   if(remaining<=0){setNotice('');return}
   setNotice(event.message);
   const timer=setTimeout(()=>setNotice(''),remaining);
   return ()=>clearTimeout(timer);
 },[g?.code,g?.presenceNotice?.at,g?.presenceNotice?.message]);
 if(!g&&directory)return <main className="home"><section className="menu"><h1>房间大厅</h1>{rooms===null?<p>正在加载房间…</p>:!rooms.length?<p>当前暂无房间</p>:rooms.map(r=><button key={r.code} disabled={busy} onClick={()=>enter('enter',r.code)}>房间 {r.code} · {r.creator} 创建 · {r.seated}/5 人</button>)}<button disabled={busy} onClick={()=>showDirectory(false)}>返回</button>{err&&<p role="alert">{err}</p>}</section>{prompt?.type==='full'&&<TableConfirmation prompt={prompt} onCancel={()=>setPrompt(null)} onAccept={()=>{setPrompt(null);enter('spectate')}}/>}</main>;
 if(!g)return <main className="home"><div className="hero">{fan()}<h1>五人升级</h1><p>五副牌 · 找朋友 · 240 分换庄</p></div><section className="menu"><label>我的昵称<input placeholder="输入牌桌昵称" value={name} maxLength={12} onChange={e=>N(e.target.value)}/></label><fieldset className="avatarPicker"><legend>我的头像</legend>{portraits.map((n,i)=><button type="button" key={n} aria-label={n} title={n} aria-pressed={avatar===i} onClick={()=>{setAvatar(i);writeSetting('ftAvatar',i)}}><Portrait id={i}/></button>)}</fieldset><button data-enter="" disabled={busy} className="gold" onClick={()=>enter('solo')}>单人练牌</button><button data-enter="" disabled={busy} onClick={()=>enter('create')}>创建房间</button><button data-enter="" disabled={busy} onClick={()=>{setRooms(null);E('');showDirectory(true)}}>进入房间</button>{busy&&<span role="status">正在进入牌桌…</span>}{err&&<p role="alert">{err}</p>}</section>{prompt?.type==='full'&&<TableConfirmation prompt={prompt} onCancel={()=>setPrompt(null)} onAccept={()=>{setPrompt(null);enter('spectate')}}/>}</main>;
 const managed=!!g.players[g.i]?.managed;
 let me=!g.spectating&&!managed&&g.turn===g.i,active=me&&!busy&&!g.vote&&!replay,hand=copies(g.hand).sort((a,b)=>value(b.c,g)-value(a.c,g)||a.c-b.c),pname=i=>g.players[i]?.name||'空位';
 function chosenCards(){return sel.map(id=>Number(id.split('-')[0]))}
 const reviewing=g.phase==='review', completed=!!replay||reviewing||g.phase==='done';
 const shownWin=replay?.win??(completed?g.lastWin:g.win);
 const plays=replay?replay.cards:completed?g.last||[]:g.trick||[];
 const ruffs=ruffSeats(plays,g,completed?null:g.parts);
 const counting=['play','review','done'].includes(g.phase);
 const playedCount=plays[0]?.cards.length||0;
 // Until the fifth player follows, at least one hand still has its starting size.
 const remaining=counting ? replay?.remaining ?? (completed ? g.sizes[0] : Math.max(...g.sizes)-playedCount) : 0;
 const canPrepare=!g.spectating&&!managed&&g.hand.length>0&&(['play','review'].includes(g.phase)||(me&&g.phase==='bury'));
 const canSelect=canPrepare&&!busy&&!g.vote&&!replay;
 return <main className={'table' +(care?' careMode':'')+(me&&g.phase==='play'?' myPlay':'')}><header><div className="tableTitle"><b>♣ 五人升级</b><small className="tableSub">{g.code?'好友房 '+g.code:'单人练牌'} · {g.round?'第 '+g.round+' 局':'等待开局'}</small></div><div className="topActions">{!g.code&&<button type="button" disabled={busy} aria-pressed={!!g.soloFast} onClick={toggleSpeed}>加速</button>}{g.solo&&<button aria-pressed={notes} onClick={()=>{setNotes(!notes);writeSetting('ftNotes',notes?'0':'1')}}>记牌</button>}<button className="hallButton" disabled={busy} onClick={leave}>大厅</button></div><div className="tableTools"><button disabled={!g.last?.length} onClick={showLast}>上一轮</button><button aria-pressed={care} onClick={()=>{setCare(!care);writeSetting('ftCare',care?'0':'1')}}>关怀</button>{g.buriedCards&&<button onClick={()=>setPanel('kitty')}>底牌</button>}<button disabled={g.spectating||managed||(!g.canUndo&&!g.canRebury)||!!g.vote||busy} onClick={()=>setPrompt({type:g.canRebury?'rebury':'undo',turnKey,title:g.canRebury?'重新埋底牌？':'确认悔牌？',message:g.canRebury?'将收回已埋的底牌，重新选择 5 张。':'将申请退回到你出牌前。',accept:g.canRebury?'确认重埋':'确认悔牌'})}>{g.canRebury?'重埋底牌':'悔牌'}</button></div></header>
 <div className="arena" aria-label="五人牌桌">
 {!g.spectating&&g.round>0&&<button className="tableManaged" aria-pressed={managed} disabled={busy} onClick={()=>send('managed',{enabled:!managed})}>{managed?'取消托管':'托管'}</button>}
 <div className="rail"><div className="felt"/></div>
 {g.round>0&&<small className="remainingCards">剩余 {!counting?g.hand.length:playedCount>0 ? (remaining+playedCount)+'→'+remaining : remaining} 张</small>}
 <div className="tableCenter" aria-live="polite">
 {completed?<><strong>{pname(shownWin)}{replay?' · 上轮最大':' 最大'}</strong><small>收 {replay?.points??g.lastPoints??0} 分</small></>:g.phase!=='play'&&<strong>{stage[g.phase]}</strong>}
 {g.call>=0&&<small className="friendCall">{g.friend===null
   ? <span className="friendLine"><span>老友</span>{' · '}<span><CenterSuit id={Math.floor(g.call/13)}/>{faces[g.call%13]}</span>{' · '}<span>余{5-g.calledOut}张</span></span>
   : <>友<CenterSuit id={Math.floor(g.call/13)}/>·闲家总分{defenderScore(g)}</>}</small>}
 {g.round>0&&!completed&&<small>打 {faces[g.level]} · {g.trump===-1?'待亮主':<><CenterSuit id={g.trump}/>主</>}{g.bid?.forced?' · 指定':g.bid ? ' · 亮'+g.bid.n+'张' : g.trump>=0 && ' · 翻底定主'}</small>}
 </div>
 {Array.from({length:5},(_,pos)=>{
   const i=(g.i+pos)%5, player=g.players[i], played=plays.find(p=>p.i===i), won=!!played&&shownWin===i;
   const watching=g.spectators?.filter(w=>w.seat===i)||[];
   const bidOnTable=!g.bid?.forced && ['draw','bid'].includes(g.phase) && (g.shownBids?.[i]??(g.bid?.i===i?g.bid:null));
   const current=g.turn===i&&!completed&&!['lobby','draw','bid'].includes(g.phase);
   const dealerSeat=g.round>0 && (g.round===1 && ['draw','bid'].includes(g.phase) ? g.bid?.i : g.dealer)===i;
   return <div key={i} className={'place place'+pos+(won?' winner':'')+(current?' acting':'')+(i===g.friend?' foundFriend':'')}>
     <div className={'seatPlate'+(g.levels[i]>13?' laterLap':'')} aria-current={current?'step':undefined}>{(g.thinkingSeat===i || (g.paused&&!g.bidPrompt&&g.pauseSeat===i) || player?.managed || (player?.offline&&!player.awayWaiting&&g.round>0))&&<span className="seatStamp">{g.thinkingSeat===i||g.paused&&!g.bidPrompt&&g.pauseSeat===i?'暂停':'托管'}</span>}{g.bubbles?.[i]?.at>Date.now()-5000&&<ChatBubble event={g.bubbles[i]} key={g.bubbles[i].at+g.bubbles[i].name}/>} {watching.length>0&&<div className="watchBadges" aria-label="旁观者">{watching.map((w,k)=><span key={k} title={w.name+'正在旁观'} aria-label={w.name+'正在旁观'}><Portrait id={w.avatar}/></span>)}</div>}<div className="portraitGroup"><div className="seatRoles">{dealerSeat&&<span className="roleMark dealerMark" aria-label="庄家">庄</span>}{g.bid?.i===i&&<span className="roleMark bidderMark" aria-label="亮主">亮</span>}{i===g.friend&&<span className="roleMark friendMark" aria-label="庄家朋友">友</span>}</div><button className="portrait" aria-label={pname(i)+'的互动统计'} disabled={!player||player.vacant} onClick={()=>setPanel(i)}>{player&&!player.vacant?<Portrait id={player.avatar}/>: '·'}</button></div><div className="seatLabel"><b>{pname(i)}{pos===0&&g.spectating?'（旁观）':''}</b>{player?.offline&&<small className="awayLabel">{player.awayWaiting?'暂离':g.round?'离线 · 托管':'已离房'}</small>}{g.round>0?<small>{level(g.levels[i])}{!dealerSeat && i!==g.friend && <> · {g.scores[i]-g.pen[i]}分</>}</small>:<small>{player?.offline?'座位已保留':player&&!player.vacant?'已入座':'等候入座'}</small>}</div></div>

     {bidOnTable&&<div className="playedHand"><div className="playedStack" aria-label={pname(i)+'亮了'+bidOnTable.n+'张'+suits[bidOnTable.s]+faces[g.level]}>{cardsOf(Array(bidOnTable.n).fill(13*bidOnTable.s+g.level))}</div></div>}
     {played&&<div className="playedHand"><div className="playedStack" aria-label={pname(i)+'出的牌'+(won?'，本轮最大':'')}>{played.groups?groupedCards(played.groups):cardsOf(sortedPlay(played.cards,g))}</div>
       {ruffs.has(i)&&<span className="ruffMarks"><img className="ruffPistol" src={ruffIcon} alt="成功枪毙"/>{won&&ruffs.size>1&&<img src={bigIcon} alt="枪毙最大"/>}</span>}
     </div>}
   </div>})}<GiftFlights g={g}/>{g.throwFailure&&<ThrowNotice key={g.throwFailure.id} event={g.throwFailure}/>}</div>{panel==='kitty'&&g.buriedCards&&<TableConfirmation prompt={{title:'已埋底牌',message:<span className="buriedRow">{cardsOf(g.buriedCards)}</span>,accept:'确认',onlyConfirm:true}} onCancel={()=>setPanel(null)} onAccept={()=>setPanel(null)}/>} {panel!==null&&panel!=='kitty'&&<TablePanel panel={panel} g={g} close={()=>setPanel(null)} send={send} busy={busy}/>}
 {notes&&g.solo&&['play','review','done'].includes(g.phase)&&<section className="voidNotes" aria-label="电脑缺门记录"><b>已知缺门</b><div>{g.players.map((p,i)=>p.bot&&<span key={i}><strong>{p.name}</strong> {g.knownVoids[i]?suits.concat('主').map((mark,l)=>(g.knownVoids[i]&(1<<l))?<em key={l}>{mark}</em>:null):'—'}</span>)}</div></section>}
 {g.spectating&&<section className="roomAdmin"><label>旁观视角 <select value={g.i} onChange={e=>roomOp('watch',{target:Number(e.target.value)})}>{g.players.map((p,i)=><option key={i} value={i}>{p.name} · {i+1}号位</option>)}</select></label>{(g.players[g.i]?.offline||g.players[g.i]?.vacant)&&<button disabled={busy||!!g.replacement} onClick={()=>roomOp('replace',{target:g.i})}>申请接替此座位</button>}</section>}
 {g.isOwner&&g.players.some((p,i)=>i!==g.i&&!p.bot)&&<details><summary>房主管理</summary><div className="buttons">{g.players.map((p,i)=>i!==g.i&&!p.bot&&<button key={i} disabled={busy} onClick={()=>setPrompt({type:'kick',turnKey,title:'移出'+p.name+'？',message:'座位将空出，牌局中由电脑托管。',accept:'确认移出',payload:{target:i}})}>移出 {p.name}</button>)}</div></details>}
 {g.replacement&&<section><b>{g.replacement.name}申请接替{pname(g.replacement.target)}的座位</b><p>已同意 {g.replacement.yes} / {g.replacement.total}</p>{g.replacement.canVote&&<div className="buttons">{[true,false].map(yes=><button key={String(yes)} disabled={busy} onClick={()=>roomOp('decide',{yes})}>{yes?'同意':'不同意'}</button>)}</div>}</section>}
 {notice&&<div className="presenceNotice" role="status">{notice}</div>}
 {g.vote&&<section role="status"><b>{pname(g.vote.seat)}申请退回{g.vote.scope==='current'?'本轮':'上一轮'}自己出牌前</b><p>已同意 {g.vote.yes.filter((ok,i)=>ok&&i!==g.vote.seat).length} / 4</p>{!g.spectating&&!g.vote.yes[g.i]&&<div className="buttons"><button disabled={busy} onClick={()=>send('vote',{yes:true})}>同意</button><button disabled={busy} onClick={()=>send('vote',{yes:false})}>不同意</button></div>}</section>}
 {g.phase==='lobby'?<section><p>房间号 <strong>{g.code}</strong>。开局时电脑会补齐空位。</p><button onClick={()=>run(async()=>{let url=location.origin+'/?room='+g.code;await navigator.clipboard.writeText(url);E('已复制邀请链接')})}>复制邀请链接</button> {!g.spectating&&g.i===g.players.findIndex(p=>!p.bot&&!p.offline)&&<button disabled={busy} className="gold" onClick={()=>send('start')}>开始打牌</button>}</section>:<>
 {g.phase==='done'?<section><h2>闲家 {g.result.score} 分</h2><p>{g.result.winners.map(pname).join('、')} 各升 {g.result.up} 级，下局由{pname(g.result.nd)}坐庄。</p><p>底牌 <span className="miniCards">{cardsOf(g.result.kitty)}</span> · 抠底 {g.result.bottom} 分</p>{g.botReview?.length>0&&<details className="botReview"><summary>电脑出牌复盘</summary>{g.botReview.map((r,j)=><details key={j}><summary>{pname(r.seat)} · 余{r.remaining}张 · 出 {r.options[0].cards.map(label).join(' ')}</summary><p>{r.samples} 组模拟手牌，本墩实际由{pname(r.winner)}收牌。</p>{r.options.map((o,k)=><p key={k}>{k===0?'选中':'备选'} {o.intent}{o.intent==='现在认友'&&g.botReview&&o.defenders!=null?'（闲家暂计 '+o.before+'→'+o.defenders+'）':''} {o.cards.map(label).join(' ')}　{o.wins.flatMap((n,i)=>n?[pname(i)+'收墩 '+n+'/'+r.samples]:[]).join('，')}</p>)}</details>)}</details>}{!g.spectating&&g.i===g.players.findIndex(p=>!p.bot&&!p.offline)&&<button disabled={busy||!!g.vote} className="gold" onClick={()=>send('again')}>下一局</button>}</section>:<>
 {g.phase==='draw'?<div className="dealBar"><b>{g.bidPrompt?'亮主暂停':g.paused?'全桌已暂停':'正在摸牌'} · {g.hand.length}/53 张</b><button className="gold" disabled={busy||g.spectating||managed} onClick={()=>send(g.bidPrompt?'pass':g.paused?'resume':'pause')}>{g.bidPrompt?'过':g.paused?'继续摸牌':'暂停摸牌'}</button></div>:['bid','play','review'].includes(g.phase)?null:<p className="turn">{me?'轮到你':pname(g.turn)+' 正在'}{stage[g.phase]}</p>}
 {g.code&&g.phase==='bid'&&<BidClock g={g}/>}
 {!g.spectating&&!managed&&['draw','bid'].includes(g.phase)&&<BidControls g={g} busy={busy} send={send} turnLabel={g.phase==='bid'?'自由亮主':null}/>}
 {g.phase==='call'&&me&&<div className="buttons">{suits.map((s,j)=>j!==g.trump&&<button key={s} onClick={()=>send('call',{s:j})}><span className="miniCards">找 <Card c={j*13+(g.level===12?11:12)}/></span></button>)}</div>}
 {g.spectating&&<h2>{pname(g.i)}的手牌</h2>}<Hand cards={hand} game={g} selected={sel} onSelect={S} enabled={canSelect}/>

 </>}</>}<aside className="playActions">{canPrepare&&<><button disabled={!canSelect} onClick={nextHint}>提示</button><button onClick={()=>{hints.current=null;S([])}}>清空</button><button disabled={g.phase==='review'||!active||!sel.length||(g.phase==='bury'&&sel.length!==5)} className="gold" onClick={submitCards}>{g.phase==='bury'?'扣底':'出牌'} · {sel.length}张</button></>}<ChatMenu busy={busy} post={postChat}/></aside>{err&&<p role="alert">{err}</p>}<section className="roomChat"><div><b>聊天室</b></div><div className="chatHistory">{g.chat?.slice().reverse().map((m,i)=><p key={g.chat.length-i}>{m.name&&<strong>{m.name}　</strong>}{m.text}</p>)}</div></section>{visiblePrompt&&prompt.type==='throw'&&<ThrowDialog cards={prompt.cards} g={g} warning={prompt.message} close={()=>setPrompt(null)} submit={blocks=>{setPrompt(null);send('play',{cards:prompt.cards,throwBlocks:blocks,confirmThrow:true})}}/>}{visiblePrompt&&prompt.type!=='throw'&&<TableConfirmation prompt={prompt} onCancel={()=>setPrompt(null)} onAway={()=>{setPrompt(null);exitTable('leave')}} onAccept={acceptPrompt}/>}</main>}
