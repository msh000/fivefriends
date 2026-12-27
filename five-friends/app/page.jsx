'use client';
import {buildSoloRecord,downloadSoloRecord,isFifthReplayTap} from './solo-record.mjs';
import {handleGameContextMenu} from './right-click.mjs';
import {readSetting,writeSetting,seatToken} from './client-storage.mjs';
import {saveSolo,loadSolo} from './solo-session.mjs';
import {variants,kittySize,hasVariant,selectedVariants,toggleVariant} from '../game/solo-variants.mjs';
import {giftLeaderSeats} from '../game/gifts.mjs';
import {DirectoryHeading,useSoloPresence} from './solo-directory.jsx';
import {ReleaseNotice} from './release-notice.jsx';
import {SeatDraw} from './seating.jsx';
import {discardNames,inHand,discardAction} from '../game/room-controls.mjs';
import {ThrowDialog} from './throw-dialog.jsx';
import {readTraining} from './training-settings.mjs';
import {TablePanel,GiftFlights,level} from './table-extras.jsx';
import {tableMessage,isSticker} from '../game/chat.mjs';
import {ChatMenu,ChatBubble} from './table-chat.jsx';
import {Portrait} from './portraits.jsx';
import {AvatarPicker,savedAvatar} from './avatar-picker.jsx';
import {Children,useMemo,useLayoutEffect} from 'react';
import {skyView} from './sky-players.mjs';
import {Card,DeckProvider} from './card-picture.jsx';
import {useState,useEffect,useRef,useContext} from 'react';
import {Appearance} from './card-picture.jsx';
import {RuffEffect,RuffBadge} from './ruff-effect.jsx';
import {listenForSound,soundEnabled,setSound} from './table-sound.mjs';
import {SkyIcon,SkyCrest,RoundTitle} from './sky-ui.jsx';

// Keep the persisted key so returning players retain their preference.
const themes = {classic:'经典深绿', cream:'云海之上', jibi:'鸡比独享'};
function ThemePicker({compact=false}) {
 const [theme,setTheme]=useContext(Appearance);
 function choose(next){
   document.documentElement.dataset.theme=next;
   writeSetting('ftTheme',next);
   setTheme(next);
 }
 if(compact)return <label className="themeTool"><span aria-hidden="true">外观 ▾</span>
   <select aria-label="牌桌外观" value={theme} onChange={e=>choose(e.target.value)}>
     {Object.entries(themes).map(([id,name])=><option key={id} value={id}>{name}</option>)}
   </select></label>;
 return <div className="themePicker" role="group" aria-label="游戏外观">
   {Object.entries(themes).map(([id,name])=><button type="button" key={id} data-swatch={id}
     aria-pressed={theme===id} onClick={()=>choose(id)}>{name}</button>)}
 </div>;
}
import {room,act,advance,view,tick,setSoloMode,setSoloFast,canBidSuit,defenderScore} from '../game/table.mjs';
import {suits,faces,label,lane,value,whole,points,ruffSeats,nonLevelSuitCounts} from '../game/rules.mjs';
import {pendingHintView,sortedPlay} from './play-selection.mjs';
import {playHints} from '../game/hints.mjs';
import {handPresentation,copies,handGroups} from './hand-layout.mjs';
const stage={lobby:'等候入座',seating:'执位',draw:'摸牌',bid:'最后亮主',bury:'扣底',call:'找朋友',play:'出牌',review:'本轮收牌',done:'本局结算'};
function CenterSuit({id}){
 return <span className={'centerSuit'+(id===1||id===3?' redSuit':'')}>{suits[id]}︎</span>;
}
function cardsOf(cards,tableCorner=false){return cards.map((c,i)=><Card key={i} c={c} tableCorner={tableCorner}/>)}
function groupedCards(groups,tableCorner=false){
 return groups.map((cards,i)=><span className="playModule" key={i}>{cardsOf(cards,tableCorner)}</span>);
}
function PlayedStrip({label,children}){
 const rail=useRef(null),drag=useRef(null);
 useEffect(()=>{
   const el=rail.current;
   function update(){
     const extra=el.scrollWidth-el.clientWidth;
     el.classList.toggle('scrollable',extra>1);
     el.tabIndex=extra>1?0:-1;
     el.style.setProperty('--thumb-size',100*el.clientWidth/Math.max(1,el.scrollWidth)+'%');
     el.style.setProperty('--thumb-x',100*el.scrollLeft/Math.max(1,extra)+'%');
   }
   const observer=new ResizeObserver(update);
   observer.observe(el);for(const child of el.children)observer.observe(child);
   el.addEventListener('scroll',update,{passive:true});update();
   return ()=>{observer.disconnect();el.removeEventListener('scroll',update)};
 },[children]);
 function start(e){
   const el=e.currentTarget;
   if(e.pointerType==='touch'||e.button!==0||el.scrollWidth<=el.clientWidth)return;
   el.setPointerCapture(e.pointerId);
   drag.current={id:e.pointerId,x:e.clientX,left:el.scrollLeft};
 }
 function move(e){
   const d=drag.current;
   if(d?.id===e.pointerId)e.currentTarget.scrollLeft=d.left+d.x-e.clientX;
 }
 return <div className="playedStack" ref={rail} role="group" aria-label={label}
   onPointerDown={start} onPointerMove={move} onLostPointerCapture={()=>{drag.current=null}}>{children}</div>
}
function Hand({cards,game,selected,onSelect,enabled,care,grouped}){
 const [theme]=useContext(Appearance);
 const [folded,setFolded]=useState(()=>new Set());
 function fold(id){
   setFolded(current=>{
     const next=new Set(current);
     if(next.has(id))next.delete(id);else next.add(id);
     return next;
   });
 }
 const drag=useRef(null);
 const rail=useRef(null);
 const [width,setWidth]=useState(360);
 useLayoutEffect(()=>{
   const el=rail.current;
   const measure=()=>setWidth(el.clientWidth);
   measure();
   const observer=new ResizeObserver(measure);
   observer.observe(el);
   return ()=>observer.disconnect();
 },[]);
 const presentation=handPresentation(theme,care);
 const groups=handGroups(cards,game,selected,folded);
 const sorted=groups.flatMap(group=>group.collapsed?[]:group.items);
 const allClosed=groups.length>0&&groups.every(group=>group.collapsed);
 const lastLayout=useRef(null);
 const layoutKey=[width,theme,care,game.round,game.i,game.trump,grouped, cards.length>53].join(':');
 const previous=lastLayout.current?.key===layoutKey?lastLayout.current.rows:{};
 const rows={};
 for(const {id,items} of grouped?groups:[{id:'all',items:sorted}]){
   rows[id]=presentation.layout(items,width,previous[id],grouped);
 }
 useLayoutEffect(()=>{lastLayout.current={key:layoutKey,rows}});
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
 function renderRows(list){return list.map((row,i)=>
    <div key={i} className={'compactRow'+(!grouped&&presentation.dense(row.step)?' denseCorners':'')} style={{'--cardWidth':row.cardWidth+'px','--step':row.step+'px'}}>
   {row.cards.map(({c,id})=><button key={id} data-card={id} aria-label={(lane(c,game)===4?'主牌 ':'')+label(c)}
     aria-pressed={selected.includes(id)} disabled={!enabled}
     className={'physical'+(selected.includes(id)?' lift':'')+(lane(c,game)===4?' handTrump':'')}
      onClick={e=>{if(e.detail===0)onSelect(selected.includes(id)?selected.filter(c=>c!==id):[...selected,id])}}><Card c={c}/></button>)}</div>)}
 return <>
  <div className={'compactHand'+(grouped?' suitHand':'')} ref={rail} onPointerDown={startDrag} onPointerMove={moveDrag}
   onPointerUp={e=>{moveDrag(e);endDrag(e)}} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
   {!grouped?renderRows(rows.all):groups.map(({id,items,picked,collapsed})=>{
    const suit=id===4?game.trump:id;
    const title=id===4?'主牌':['黑桃','红桃','梅花','方块'][id];
    return <div className="suitLane" key={id}>
     <div className="laneHeading">
     <button className="laneHead" type="button" aria-expanded={!collapsed} onClick={()=>fold(id)}>
      <span className={'laneSymbol'+(suit===1||suit===3?' isRed':'')} aria-hidden="true">{suits[suit]||'★'}</span>
      <b>{title}</b><span>{items.length} 张</span>
      <span className="lanePicked" data-active={picked>0}>已选 {picked}</span>
      <span aria-hidden="true">{collapsed?'▸':'▾'}</span>
     </button>
     {id===groups[0].id&&<button className="foldAll" type="button" onClick={()=>setFolded(new Set(allClosed?[]:[0,1,2,3,4]))}>{allClosed?'全部展开':'全部收起'}</button>}
     </div>
     {!collapsed&&renderRows(rows[id])}
    </div>
   })}
  </div>
 </>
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
 const thinking=g.thinkingSeat!=null||g.choiceSince!=null;
 return <div className="bidClock"><span>全桌亮主 · {thinking?'暂停中':Math.max(0,Math.min(7,Math.ceil(((g.bidUntil??now+7000)-now)/1000)))+' 秒'}</span></div>
}
function BidControls({g,busy,send}){
 const selected=g.bidChoice??null;
 const [forcing,setForcing]=useState(false);
 const [booking,setBooking]=useState(false);
 const canAct=!busy;
 const first=(g.bid?.n??0)+1;
 const held=suits.map((_,s)=>g.hand.filter(c=>c===13*s+g.level).length);
 const suitTotals=nonLevelSuitCounts(g.hand,g.level);
 const enabled=s=>canAct && (forcing || canBidSuit(g,g.i,s,booking&&g.phase==='draw'?5:held[s]));
 function submit(s,n){send('bid',{s,n,reserve:g.phase==='draw'&&n>held[s]})}
 return <div className="bidControls">
   <div className="reservationRow"><button type="button" className="forceToggle" disabled={busy||g.bid?.forced||g.phase!=='draw'} aria-pressed={g.phase==='draw'&&(booking||!!g.pendingBid)} onClick={()=>{if(g.pendingBid){send('cancelAutoBid');setBooking(false)}else setBooking(!booking);setForcing(false)}}>{g.pendingBid?'取消预约':g.phase==='draw'&&booking?'取消预约选择':'预约亮主'}</button>
     {g.phase==='draw'&&(booking||g.pendingBid)?<small role="status">{g.pendingBid?suits[g.pendingBid.s]+faces[g.level]+' · '+(g.pendingBid.auto?'自动亮主及加固':'待亮 '+g.pendingBid.n+' 张'):'请选择预约花色'}</small>:
       g.solo&&<button className="forceToggle" type="button" aria-pressed={forcing} onClick={()=>{setForcing(!forcing);setBooking(false)}}>{forcing?'取消选择':'指定亮主'}</button>}
   </div>
   <div className={g.phase==='bid'?'bidRow finalBidRow':'bidRow'}>
   {g.phase==='bid'&&!g.code&&<button className="bidPass" disabled={busy} onClick={()=>{send('pass')}}>过</button>}
   <div className="suitButtons" role="group" aria-label="亮主花色">
     {suits.map((symbol,s)=><button key={s} type="button" className={s===1||s===3?'redSuit':'blackSuit'}
       disabled={!enabled(s)} aria-label={(forcing?'指定'+symbol+'为主':symbol+faces[g.level]+'，级牌'+held[s]+'张')+'，该花色另有'+suitTotals[s]+'张'}
       data-reserved={g.pendingBid?.s===s||undefined} aria-pressed={selected===s||g.pendingBid?.s===s} onClick={()=>{
         if(forcing){setForcing(false);send('forceTrump',{s});return}
         if(booking&&g.phase==='draw'){setBooking(false);send('autoBid',{s});return}
         if(held[s]===first){submit(s,first);return}
         send('openBid',{s});
       }}><b>{symbol}{faces[g.level]}</b><span>×{held[s]}</span><small>{suitTotals[s]}张</small></button>)}
   </div>
   {g.code&&g.phase==='bid'&&<button className="bidThink" disabled={busy||(g.thinkingSeat!=null&&g.thinkingSeat!==g.i)} onClick={()=>send(g.thinkingSeat===g.i?'unthink':'think')}>{g.thinkingSeat===g.i?'继续计时':'暂停思考'}</button>}
   </div>
   {selected!==null&&<TableConfirmation prompt={{title:'亮'+suits[selected]+faces[g.level]+'几张？',onlyConfirm:true,accept:'关闭',busy,message:<div className="bidCounts">
     {Array.from({length:Math.max(0,held[selected]-first+1)},(_,j)=>first+j).map(n=><button key={n} disabled={busy} onClick={()=>submit(selected,n)}>{n>held[selected]?'摸齐再亮':'亮'}{n}张</button>)}
   </div>}} onCancel={()=>send('closeBid')} onAccept={()=>send('closeBid')}/>}
 </div>;
}
function TableConfirmation({prompt,onCancel,onAccept,onAway}){
 const ref=useRef(null);
 useEffect(()=>{
   const dialog=ref.current;
    dialog.showModal();
    if(prompt.onlyConfirm&&prompt.accept==='继续进度')dialog.querySelector('.decisionButtons .gold')?.focus();
   return ()=>dialog.close();
 },[]);
 return <dialog ref={ref} className="tableConfirmation" aria-labelledby="decisionTitle" aria-describedby="decisionMessage"
   onCancel={e=>{e.preventDefault();onCancel()}}>
   <h2 id="decisionTitle">{prompt.title}</h2>
   <div id="decisionMessage">{prompt.message}</div>
   <div className="decisionButtons">
     {!prompt.onlyConfirm&&<button disabled={prompt.busy} autoFocus onClick={onCancel}>{prompt.cancel||'取消'}</button>}
     {prompt.extra}
     {prompt.seated&&<button onClick={onAway}>暂离</button>}
      <button disabled={prompt.busy} className="gold" onClick={onAccept}>{prompt.accept}</button>
   </div>
 </dialog>;
}
function WatchBadges({watching,name}){
 const [open,setOpen]=useState(false);
 if(!watching.length)return null;
 return <>
  <button type="button" className="watchBadges" aria-haspopup="dialog"
    aria-label={`查看${name}的旁观者，共${watching.length}人`} onClick={()=>setOpen(true)}>
   {watching.slice(0,2).map((w,k)=><span key={k} title={w.name+'正在旁观'}><Portrait id={w.avatar}/></span>)}
   {watching.length>2&&<b>+{watching.length-2}</b>}
   <svg aria-hidden="true" viewBox="0 0 20 14"><path fill="none" stroke="currentColor" strokeWidth="1.8" d="M1 7Q10 -5 19 7Q10 19 1 7Z"/><circle cx="10" cy="7" r="3" fill="currentColor"/></svg>
  </button>
  {open&&<TableConfirmation prompt={{title:`旁观者 · ${watching.length}人`,onlyConfirm:true,accept:'关闭',message:
    <ul className="watchList">{watching.map((w,k)=><li key={k}><Portrait id={w.avatar}/>{w.name}</li>)}</ul>
  }} onAccept={()=>setOpen(false)} onCancel={()=>setOpen(false)}/>}
 </>;
}
function VariantMenu({game,close,apply}){
 const active=selectedVariants(game);
 const [draft,setDraft]=useState(()=>active);
 const changed=active.join()!==draft.join();
 return <TableConfirmation prompt={{title:'趣味模式',onlyConfirm:true,accept:'确定',message:<>
   <div className="discardMenu variantMenu">{Object.entries(variants).map(([key,title])=>
     <button key={key} type="button" aria-pressed={key==='normal'?draft.length===0:draft.includes(key)}
       onClick={()=>setDraft(current=>toggleVariant(current,key))}>{title}</button>)}</div>
   {changed&&<p>确定后将从第一局重新发牌。</p>}
 </>}} onCancel={close} onAccept={()=>{if(changed)apply(draft);close()}}/>;
}
export default function Page(){
 useEffect(listenForSound,[]);
 const appearance=useState(()=>{
   const saved=readSetting('ftTheme');
   return Object.prototype.hasOwnProperty.call(themes,saved)?saved:'cream';
 });
 useLayoutEffect(()=>{document.documentElement.dataset.theme=appearance[0]},[appearance[0]]);
 return <Appearance.Provider value={appearance}><DeckProvider><Game/><ReleaseNotice/></DeckProvider></Appearance.Provider>
}
function SoundSwitch(){
 const [on,toggle]=useState(soundEnabled);
 return <button type="button" className="soundSwitch" aria-pressed={on} aria-label="音效" title={on?'关闭音效':'开启音效'} onClick={()=>{setSound(!on);toggle(!on)}}>
  <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9h4l5-5v16l-5-5H3Z"/><path d={on?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6M16 15l6-6'}/></svg>音效
 </button>
}
function ToolHeader({children}){
 const [theme]=useContext(Appearance),[expanded,expand]=useState(false);
 const header=useRef(null);
 const tools=Children.toArray(children).slice(1).flatMap(group=>Children.toArray(group.props.children));
 const columns=Math.ceil((tools.length+1)/2);
 useEffect(()=>expand(false),[theme]);
 useEffect(()=>{
   if(!expanded)return;
   const dismiss=e=>{if(!header.current?.contains(e.target))expand(false)};
   document.addEventListener('pointerdown',dismiss);
   return ()=>document.removeEventListener('pointerdown',dismiss);
 },[expanded]);
  return <header ref={header} className={expanded?'toolsOpen':''} style={{'--tool-columns':columns,'--close-start':tools.length%2===0?-3:-2}}
     onClick={e=>{if(expanded&&e.target.closest('button:not(.bookMore,.replayButton,.soundSwitch)'))expand(false)}}
   onKeyDown={e=>{if(e.key==='Escape')expand(false)}}>
   {children}
    <button type="button" className="bookMore" aria-expanded={expanded} onClick={()=>expand(!expanded)}><SkyIcon name={expanded?'close':'menu'}/>{expanded?'收起':'更多'}</button>
 </header>
}
function Game(){let [rawGame,set]=useState(null),[name,N]=useState(''),[code,C]=useState(''),[sel,S]=useState([]),[err,E]=useState(''),[busy,B]=useState(false);let local=useRef(null),token=useRef(''),lock=useRef(false);
 const [theme]=useContext(Appearance);
 const sky=theme==='cream';
 const g=useMemo(()=>sky?skyView(rawGame):rawGame,[sky,rawGame]);
 const playButton=useRef(null);
 useEffect(()=>{
   const rightClick=event=>handleGameContextMenu(event,playButton.current);
   document.addEventListener('contextmenu',rightClick,true);
   return ()=>document.removeEventListener('contextmenu',rightClick,true);
 },[]);
 const [avatar,setAvatar]=useState(savedAvatar),[care,setCare]=useState(false);
 const [grouping,setGrouping]=useState(()=>({
   ftHandMode:readSetting('ftHandMode')==='suits',
   ftJibiHandMode:readSetting('ftJibiHandMode')==='suits'
 }));
 const groupKey=theme==='jibi'&&!care?'ftJibiHandMode':'ftHandMode';
 const grouped=grouping[groupKey];
 function toggleGrouping(){
   writeSetting(groupKey,grouped?'compact':'suits');
   setGrouping({...grouping,[groupKey]:!grouped});
 }
 const soloActive=!!g?.solo && !g.code && !['done','lobby'].includes(g.phase);
 useSoloPresence(soloActive,soloActive?g.players[0].name:null,soloActive?g.players[0].avatar:null);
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
 const [record,setRecord]=useState(null);
 const [panel,setPanel]=useState(null);
 useEffect(()=>setPanel(null),[g?.code,!!g]);
 const [prompt,setPrompt]=useState(null);
 const turnKey=JSON.stringify([g?.code,g?.round,g?.phase,g?.turn,g?.revision,g?.undoSerial]);
 const visiblePrompt=prompt&&(prompt.type==='leave'||(prompt.type==='discard'&&g&&(prompt.payload.mode==='reset'||inHand(g.phase)))||prompt.turnKey===turnKey);
 useEffect(()=>{setPrompt(null)},[g?.code,!!g]);
 function acceptPrompt(){
   if(!visiblePrompt||lock.current)return;
   setPrompt(null);
   if(prompt.type==='leave')exitTable(prompt.seated?'quit':'leave');
   else if(prompt.type==='kick')roomOp('kick',prompt.payload);
   else send(prompt.type,prompt.payload);
 }
 const replayTaps=useRef([]);
 const [replay,setReplay]=useState(null), replayTimer=useRef(null), hints=useRef(null);
 useEffect(()=>{
   replayTaps.current.length=0;setReplay(null);S([]);hints.current=null;
   return ()=>clearTimeout(replayTimer.current);
 },[g?.round,g?.code,g?.i,g?.spectating,g?.undoSerial]);
 // The deal appends the five pickup cards to the unsorted dealer hand.
 const pickupIds=g?.phase==='bury' && g.i===g.dealer ? copies(g.hand).slice(-kittySize(g)).map(card=>card.id).join(',') : '';
 useEffect(()=>{
   if(pickupIds)S(pickupIds.split(','));
 },[pickupIds,g?.code,g?.round,g?.undoSerial]);
 function showLast(){
   clearTimeout(replayTimer.current);
   if(g.solo&&isFifthReplayTap(replayTaps.current,performance.now())){
     setReplay(null);
     setRecord(buildSoloRecord(local.current,document.querySelector('meta[name="table-version"]')?.content));
     return;
   }
   if(!g.last?.length)return;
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
 useEffect(()=>{token.current=seatToken();document.documentElement.dataset.tableReady='1';N(readSetting('ftName')||'');setCare(readSetting('ftCare')==='1');setNotes(readSetting('ftNotes')!=='0');let invite=new URLSearchParams(location.search).get('room');if(invite){C(invite);if(invite!==readSetting('ftRoom'))return}if(readSetting('ftRoom'))api({op:'reconnect',code:readSetting('ftRoom')}).then(x=>{if(x.savedRoom)writeSetting('ftRoom',null);else set(x)}).catch(roomError)},[]);
 useEffect(()=>{if(!g?.code)return;let alive=true;let polling=false;let id=setInterval(async()=>{if(document.hidden||lock.current||polling)return;polling=true;try{let x=await api({op:'read',code:g.code});if(alive&&!lock.current)set(v=>v?.code===x.code&&v.revision<x.revision?x:v)}catch(e){if(alive&&!lock.current&&[403,404,410].includes(e.status))roomError(e)}finally{polling=false}},['seating','draw','bid','play','review'].includes(g.phase)?400:1200);return()=>{alive=false;clearInterval(id)}},[g?.code,g?.phase]);
 useEffect(()=>{if(g?.code||!['draw','bid','review'].includes(g?.phase)||(g.paused&&!g.bidPrompt))return;
 let timer=setInterval(()=>{let x=local.current;if(!lock.current&&x&&tick(x)){advance(x);saveLocal(x)}},70);
 return ()=>clearInterval(timer)},[g?.code,g?.phase,g?.paused,g?.bidPrompt]);
 async function run(fn){if(lock.current)return;lock.current=true;B(true);E('');try{await fn()}catch(e){E(e.message)}finally{lock.current=false;B(false)}}
 function saveLocal(x){local.current=x;saveSolo(x);set(view(x,0))}
 function toggleSpeed(){
   if(g.code){send('speed',{enabled:!g.soloFast});return}
   const x=local.current;
   if(!x || lock.current)return;
   setSoloFast(x,!x.soloFast);
   writeSetting('ftSoloFast',x.soloFast?'1':'0');
   saveLocal(x);
 }
 function startSolo(variant=[]){
   let x=room(token.current,name.trim()||'我',avatar);setSoloMode(x);x.variant=variant;x.trainingPolicy=readTraining();setSoloFast(x,readSetting('ftSoloFast')==='1');act(x,0,{type:'start'});advance(x);saveLocal(x);S([]);
 }
 function enter(mode,roomCode=code,until){run(async()=>{writeSetting('ftName',name);if(mode==='solo'){const saved=loadSolo();if(saved){setPrompt({type:'resumeSolo',saved});return}startSolo()}else{let x=await api({op:mode,code:roomCode,name,avatar,until});if(x.savedRoom){setPrompt({type:'resumeRoom',saved:x.savedRoom});return}if(x.full){C(roomCode);setPrompt({type:'full',title:'房间已满',message:'要进入旁观席吗？',accept:'进入旁观席'});return}local.current=null;writeSetting('ftRoom',x.code);set(x)}S([])})}
 function send(type,extra={}){run(async()=>{let a={type,...extra,phase:g.phase,round:g.round};if(local.current){let x=JSON.parse(JSON.stringify(local.current));if(type==='discard')discardAction(x,0,a,Date.now());else act(x,0,a);advance(x);saveLocal(x)}else{set(await api({op:'action',code:g.code,revision:g.revision,action:a}))}if(type!=='gift'&&!isSticker(type))S([])})}
 function roomError(e){
   if(e.status===404||e.status===410||e.status===403){writeSetting('ftRoom',null);set(null);S([])}
   E(e.message);
 }
 function leave(){
   const seated=!!g.code&&!g.spectating;
   setPrompt({type:'leave',seated,title:seated?'暂离还是退出？':'返回大厅？',message:seated?'暂离保留座位。摸牌或轮到你操作时会暂停，其他玩家可点继续，由电脑接手。全员暂离后，房主可在 24 小时内恢复进度。退出会立即空出你的座位。':g.spectating?'将结束旁观。':'将保存当前进度，下次进入单人练牌时可继续。',accept:'退出'});
 }
 function exitTable(op){
   run(async()=>{
     if(g.code){
       try{await api({op,code:g.code})}catch(e){if(e.status!==404&&e.status!==410)throw e}
       C(g.code);
     }
     if(local.current)saveSolo(local.current);writeSetting('ftRoom',null);local.current=null;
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
 if(!g&&directory)return <main className="home"><section className="menu"><DirectoryHeading token={token.current}/>{rooms===null?<p>正在加载房间…</p>:!rooms.length?<p>当前暂无房间</p>:rooms.map(r=><button key={r.code} disabled={busy} onClick={()=>enter('enter',r.code)}>房间 {r.code} · {r.creator} 创建 · {r.seated}/5 人</button>)}<button disabled={busy} onClick={()=>showDirectory(false)}>返回</button>{err&&<p role="alert">{err}</p>}</section>{prompt?.type==='full'&&<TableConfirmation prompt={prompt} onCancel={()=>setPrompt(null)} onAccept={()=>{setPrompt(null);enter('spectate')}}/>}</main>;
 if(!g)return <main className="home"><div className="hero"><SkyCrest/><h1>五人升级</h1><p>五副牌 · 找朋友 · 240 分换庄</p></div><section className="menu"><ThemePicker/><label className="skyName"><span><SkyIcon name="pen"/>我的昵称</span><input placeholder="输入牌桌昵称" value={name} maxLength={12} onChange={e=>N(e.target.value)}/></label><AvatarPicker avatar={avatar} onChange={setAvatar} busy={busy}/><button data-enter="" disabled={busy} className="gold" onClick={()=>enter('solo')}><SkyIcon name="solo"/>单人练牌</button><button data-enter="" disabled={busy} onClick={()=>enter('create')}><SkyIcon name="create"/>创建房间</button><button data-enter="" disabled={busy} onClick={()=>{setRooms(null);E('');showDirectory(true)}}><SkyIcon name="join"/>进入房间</button>{busy&&<span role="status">正在进入牌桌…</span>}{err&&<p role="alert">{err}</p>}</section>{prompt?.type==='full'&&<TableConfirmation prompt={prompt} onCancel={()=>setPrompt(null)} onAccept={()=>{setPrompt(null);enter('spectate')}}/>}{prompt?.type==='resumeRoom'&&<TableConfirmation prompt={{title:'继续上次的好友房间？',message:'房间 '+prompt.saved.code+' · '+(prompt.saved.round?'第 '+prompt.saved.round+' 局 · ':'')+stage[prompt.saved.phase],accept:'继续进度',onlyConfirm:true,extra:<button onClick={()=>{setPrompt(null);enter('restartRoom',prompt.saved.code,prompt.saved.until)}}>重新开始</button>}} onCancel={()=>setPrompt(null)} onAccept={()=>{setPrompt(null);enter('resumeRoom',prompt.saved.code,prompt.saved.until)}}/>}{prompt?.type==='resumeSolo'&&<TableConfirmation prompt={{title:'继续上次练牌？',message:(selectedVariants(prompt.saved).map(key=>variants[key]).join('＋')||variants.normal)+' · 第 '+prompt.saved.round+' 局 · '+stage[prompt.saved.phase],accept:'继续进度',onlyConfirm:true,extra:<button onClick={()=>{setPrompt(null);startSolo()}}>重新开始</button>}} onCancel={()=>setPrompt(null)} onAccept={()=>{const saved=loadSolo();setPrompt(null);if(saved){saved.players[0].avatar=avatar;saveLocal(saved)}else startSolo()}}/>}</main>;
 const managed=!!g.players[g.i]?.managed;
 let me=!g.spectating&&!managed&&g.turn===g.i,active=me&&!busy&&!g.awayPause&&!g.vote&&!replay,hand=copies(g.hand).sort((a,b)=>value(b.c,g)-value(a.c,g)||a.c-b.c),pname=i=>g.players[i]?.name||'空位';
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
 const flowerLeaders=new Set(giftLeaderSeats(g.players,'flower'));
 const poopLeaders=new Set(giftLeaderSeats(g.players,'poop'));
 let voteDialog;
 if(!g.spectating){
   if(g.discard&&!g.discard.yes[g.i])voteDialog={title:discardNames[g.discard.mode]+'？',message:pname(g.discard.seat)+'申请扔牌。'+({reset:'所有人回到 0 级，重新执位。',redeal:'保留本局起始等级和座位，重新发牌。',settle:'按已收分数和罚分结算，不计未收的一墩及底牌。'}[g.discard.mode]),respond:yes=>send('discardVote',{yes,id:g.discard.id})};
   else if(g.replacement?.canVote)voteDialog={title:'同意让位？',message:g.replacement.name+'申请接替'+pname(g.replacement.target)+'的座位。',respond:yes=>roomOp('decide',{yes,id:g.replacement.id})};
   else if(g.vote&&!g.vote.yes[g.i])voteDialog={title:'同意悔牌？',message:pname(g.vote.seat)+'申请退回'+(g.vote.scope==='current'?'本轮':'上一轮')+'自己出牌前。',respond:yes=>send('vote',{yes,id:g.vote.started})};
 }
 return <main className={'table' +(care?' careMode':'')+(me&&g.phase==='play'?' myPlay':'')}><ToolHeader><div className="tableTitle"><b>{sky?<SkyIcon name="solo"/>:'♣ '}五人升级</b><small className="tableSub">{g.code?'好友房 '+g.code:'单人练牌'} · {g.round?'第 '+g.round+' 局':'等待开局'}</small></div><div className="topActions"><button type="button" className="quickTool suitToggle" aria-pressed={grouped} onClick={toggleGrouping} title="按花色整理手牌">花色</button>{(!g.code||(!g.spectating&&g.players.filter(p=>!p.bot).length===1))&&<button type="button" disabled={busy} aria-pressed={!!g.soloFast} className="speedTool" onClick={toggleSpeed}><SkyIcon name="speed"/>加速</button>}{g.solo&&<button onClick={()=>setPanel('variant')} aria-pressed={selectedVariants(g).length>0}>趣味</button>}{g.solo&&<button className="quickTool" aria-pressed={notes} onClick={()=>{setNotes(!notes);writeSetting('ftNotes',notes?'0':'1')}}><SkyIcon name="notes"/>记牌</button>}{!g.spectating&&<button disabled={busy||!!g.discard||!!g.vote||!!g.replacement} onClick={()=>setPanel('discard')}>扔牌</button>}{g.isOwner&&<button onClick={()=>setPanel('members')}>成员管理</button>}<button className="hallButton" disabled={busy} onClick={leave}>大厅</button></div><div className="tableTools"><button className="replayButton quickTool" disabled={!g.solo&&!g.last?.length} style={{touchAction:'manipulation'}} onBlur={()=>{replayTaps.current.length=0}} onClick={showLast}>上一轮</button><button aria-pressed={care} onClick={()=>{setCare(!care);writeSetting('ftCare',care?'0':'1')}}>关怀</button>{g.buriedCards&&<button onClick={()=>setPanel('kitty')}>底牌</button>}<button className="quickTool undoTool" disabled={g.spectating||managed||(!g.canUndo&&!g.canRebury)||!!g.vote||busy} onClick={()=>setPrompt({type:g.canRebury?'rebury':'undo',turnKey,title:g.canRebury?'重新埋底牌？':'确认悔牌？',message:g.canRebury?'将收回已埋的底牌，重新选择 '+kittySize(g)+' 张。':'将申请退回到你出牌前。',accept:g.canRebury?'确认重埋':'确认悔牌'})}>{g.canRebury?'重埋底牌':'悔牌'}</button><SoundSwitch/><ThemePicker compact/></div></ToolHeader>
 <div className="arena" aria-label="五人牌桌">
  <RuffEffect game={g} plays={plays} winner={shownWin} ruffs={ruffs} remaining={remaining+playedCount} replay={replay}/>
 {!g.spectating&&g.round>0&&<button className="tableManaged" aria-pressed={managed} disabled={busy} onClick={()=>send('managed',{enabled:!managed})}>{managed?'取消托管':'托管'}</button>}
 {g.awayPause&&!g.spectating&&<button type="button" className="tableResume" disabled={busy} onClick={()=>send('continueTable',{id:g.awayPause.id})}>继续牌局</button>}
 <div className="rail"><div className="felt"/></div>
 {g.round>0&&<small className="remainingCards">剩余 {!counting?g.hand.length:playedCount>0 ? (remaining+playedCount)+'→'+remaining : remaining} 张</small>}
 <div className="tableCenter" aria-live="polite">
 {g.awayPause?<strong>{g.awayPause.name}暂离 · 已暂停</strong>:completed?<><strong>{pname(shownWin)}{replay?' · 上轮最大':' 最大'}</strong><small>收 {replay?.points??g.lastPoints??0} 分</small></>:g.phase!=='play'&&<strong>{stage[g.phase]}</strong>}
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
   const dealerSeat=g.round>0 && (g.round===1 && !hasVariant(g,'dealer') && ['draw','bid'].includes(g.phase) ? g.bid?.i : g.dealer)===i;
    return <div key={i} className={'place place'+pos+(pos===0&&g.spectating?' watchedSeat':'')+(won?' winner':'')+(current?' acting':'')+(i===g.friend?' foundFriend':'')}>
     <div className={'seatPlate'+(g.levels[i]>13?' laterLap':'')} aria-current={current?'step':undefined}>{(g.thinkingSeat===i || (g.paused&&!g.bidPrompt&&g.pauseSeat===i) || player?.managed || (player?.offline&&!player.awayWaiting&&g.round>0))&&<span className="seatStamp">{g.thinkingSeat===i||g.paused&&!g.bidPrompt&&g.pauseSeat===i?'暂停':'托管'}</span>}{g.bubbles?.[i]?.at>Date.now()-5000&&<ChatBubble event={g.bubbles[i]} key={g.bubbles[i].at+g.bubbles[i].name}/>} <div className="portraitGroup"><WatchBadges watching={watching} name={pname(i)}/><div className="seatRoles">{dealerSeat&&<span className="roleMark dealerMark" aria-label="庄家">庄</span>}{g.bid?.i===i&&<span className="roleMark bidderMark" aria-label="亮主">亮</span>}{i===g.friend&&<span className="roleMark friendMark" aria-label="庄家朋友">友</span>}</div><span className="portraitMount"><button className="portrait" aria-label={pname(i)+(player?.bot?'的角色信息':'的互动统计')} disabled={!player} onClick={()=>setPanel(i)}>{player?<Portrait id={player.avatar}/>: '·'}</button>{flowerLeaders.has(i)&&<img className="avatarAward flowerAward" src="/flower-rim.webp" alt="当前收到花最多"/>}{poopLeaders.has(i)&&<img className="avatarAward poopAward" src="/poop-rim.webp" alt="当前收到屎最多"/>}</span></div><div className="seatLabel"><b className={player?.bot?'botName':undefined}>{pname(i)}{pos===0&&g.spectating?'（旁观）':''}</b>{player?.offline&&<small className="awayLabel">{player.awayWaiting?'暂离':g.round?'离线 · 托管':'已离房'}</small>}{g.round>0?<small>{level(g.levels[i])}{!dealerSeat && i!==g.friend && <> · {g.scores[i]-g.pen[i]}分</>}</small>:<small>{player?.offline?'座位已保留':player&&!player.vacant?'已入座':'等候入座'}</small>}</div></div>

     {bidOnTable&&<div className="playedHand"><div className="playedStack" aria-label={pname(i)+'亮了'+bidOnTable.n+'张'+suits[bidOnTable.s]+faces[g.level]}>{cardsOf(Array(bidOnTable.n).fill(13*bidOnTable.s+g.level),true)}</div></div>}
      {played&&<div className="playedHand"><PlayedStrip key={played.cards.join(',')} label={pname(i)+'出的牌'+(won?'，本轮最大':'')}>{played.groups?groupedCards(played.groups,true):cardsOf(sortedPlay(played.cards,g),true)}</PlayedStrip>
        {ruffs.has(i)&&<RuffBadge leading={won}/>}
     </div>}
   </div>})}<GiftFlights g={g}/>{g.throwFailure&&<ThrowNotice key={g.throwFailure.id} event={g.throwFailure}/>}</div>{panel==='kitty'&&g.buriedCards&&<TableConfirmation prompt={{title:'已埋底牌',message:<span className="buriedRow">{cardsOf(g.buriedCards)}</span>,accept:'确认',onlyConfirm:true}} onCancel={()=>setPanel(null)} onAccept={()=>setPanel(null)}/>} {typeof panel==='number'&&<TablePanel panel={panel} g={g} close={()=>setPanel(null)} send={send} busy={busy}/>}
 {notes&&g.solo&&['play','review','done'].includes(g.phase)&&<section className="voidNotes" aria-label="电脑缺门记录"><b>已知缺门</b><div>{g.players.map((p,i)=>p.bot&&<span key={i}><strong>{p.name}</strong> {g.knownVoids[i]?suits.concat('主').map((mark,l)=>(g.knownVoids[i]&(1<<l))?<em key={l}>{mark}</em>:null):'—'}</span>)}</div></section>}
 {g.spectating&&<section className="roomAdmin"><label>旁观视角 <select value={g.i} onChange={e=>roomOp('watch',{target:Number(e.target.value)})}>{g.players.map((p,i)=><option key={i} value={i}>{p.name} · {i+1}号位</option>)}</select></label>{g.phase==='lobby'&&g.players.length<5&&<button disabled={busy} onClick={()=>roomOp('enter',{name,avatar})}>加入空位</button>}{g.players[g.i]&&<button disabled={busy||!!g.replacement||!!g.vote||!!g.discard} onClick={()=>roomOp('replace',{target:g.i,seatRevision:g.seatRevision??0})}>{g.players[g.i].bot?'直接入座':'申请接替此座位'}</button>}</section>}
 {record&&g.solo&&<TableConfirmation prompt={{title:'保存本局牌谱？',message:'下载当前进度的文字记录，包含各家手牌和逐次出牌，可随问题反馈一起发送。',accept:'下载 TXT'}} onCancel={()=>setRecord(null)} onAccept={()=>{downloadSoloRecord(record);setRecord(null)}}/>}
 {panel==='variant'&&g.solo&&<VariantMenu game={g} close={()=>setPanel(null)} apply={startSolo}/>}
 {panel==='members'&&g.isOwner&&<TableConfirmation prompt={{title:'成员管理',onlyConfirm:true,accept:'关闭',message:<div className="memberList">{g.players.map((p,i)=><div key={i}><span>{p.name}{i===g.i?' · 房主':''}</span>{i!==g.i&&!p.bot&&<button disabled={busy} onClick={()=>{setPanel(null);setPrompt({type:'kick',turnKey,title:'移出'+p.name+'？',message:'座位将空出，牌局中由电脑托管。',accept:'确认移出',payload:{target:i}})}}>移出</button>}</div>)}</div>}} onCancel={()=>setPanel(null)} onAccept={()=>setPanel(null)}/>}
 {panel==='discard'&&!g.discard&&<TableConfirmation prompt={{title:'扔牌',onlyConfirm:true,accept:'取消',message:<div className="discardMenu">{Object.entries(discardNames).map(([mode,name],j)=><button key={mode} disabled={busy||(mode!=='reset'&&!inHand(g.phase))} onClick={()=>{setPanel(null);setPrompt({type:'discard',turnKey,title:'发起'+name+'？',message:[g.solo?'所有人回到 0 级，立即开始新牌局。':'全体同意后，所有人回到 0 级，并重新执位。','保留本局开始时的等级与座位，重新发牌。','以已经收取的分数及甩牌罚分结算，本轮未收的分和底牌不计。'][j],accept:g.solo?'确认':'发起表决',payload:{mode}})}}>{name}</button>)}</div>}} onCancel={()=>setPanel(null)} onAccept={()=>setPanel(null)}/>}
 {voteDialog&&<TableConfirmation key={voteDialog.title} prompt={{...voteDialog,accept:'同意',cancel:'不同意',busy}} onCancel={()=>voteDialog.respond(false)} onAccept={()=>voteDialog.respond(true)}/>}
 {g.discard&&!voteDialog&&<p role="status">{discardNames[g.discard.mode]} · 等待全体同意（{g.discard.yes.filter((v,i)=>v&&!g.players[i].bot).length}/{g.players.filter(p=>!p.bot).length}）</p>}
 {g.replacement&&!voteDialog&&<p role="status">等待 {pname(g.replacement.target)} 确认让位</p>}
 {g.vote&&!voteDialog&&<p role="status">悔牌表决 · 等待其他玩家同意</p>}
 {notice&&<div className="presenceNotice" role="status">{notice}</div>}
 {g.phase==='seating'?<SeatDraw g={g} busy={busy} send={send}/>:g.phase==='lobby'?<section><p>房间号 <strong>{g.code}</strong>。开局时电脑会补齐空位。</p><button onClick={()=>run(async()=>{let url=location.origin+'/?room='+g.code;await navigator.clipboard.writeText(url);E('已复制邀请链接')})}>复制邀请链接</button> {!g.spectating&&(g.code?g.isOwner:g.i===g.players.findIndex(p=>!p.bot&&!p.offline))&&<button disabled={busy} className="gold" onClick={()=>send('start')}>开始打牌</button>}</section>:<>
 {g.phase==='done'?<section><RoundTitle game={g} name={pname}/>{g.result.early?<p>提前结算 · 按已收分数计算</p>:<p>底牌 <span className="miniCards">{cardsOf(g.result.kitty)}</span> · 抠底 {g.result.bottom} 分</p>}{!g.spectating&&(g.code?g.isOwner:g.i===g.players.findIndex(p=>!p.bot&&!p.offline))&&<button disabled={busy||!!g.vote} className="gold" onClick={()=>send('again')}>下一局</button>}</section>:<>
 {g.phase==='draw'?<div className="dealBar"><b>{(g.bidPrompt||(g.solo&&g.bidChoice!=null))?'亮主暂停':g.paused?'全桌已暂停':'正在摸牌'} · {g.hand.length}/{(270-kittySize(g))/5} 张</b><button className="gold" disabled={busy||g.spectating||managed} onClick={()=>send(g.bidPrompt?'pass':g.paused?'resume':'pause')}>{g.bidPrompt?'过':g.paused?'继续摸牌':'暂停摸牌'}</button></div>:['bid','play','review'].includes(g.phase)?null:<p className="turn">{me?'轮到你':pname(g.turn)+' 正在'}{stage[g.phase]}</p>}
 {g.code&&g.phase==='bid'&&<BidClock g={g}/>}
 {!g.spectating&&!managed&&['draw','bid'].includes(g.phase)&&<BidControls g={g} busy={busy} send={send}/>}
 {g.phase==='call'&&me&&<div className="buttons">{suits.map((s,j)=>j!==g.trump&&<button key={s} onClick={()=>send('call',{s:j})}><span className="miniCards">找 <Card c={j*13+(g.level===12?11:12)}/></span></button>)}</div>}
  {g.spectating&&<h2>{pname(g.i)}的手牌</h2>}<Hand key={g.round+':'+g.i+':'+grouped} cards={hand} game={g} selected={sel} onSelect={S} enabled={canSelect} care={care} grouped={grouped}/>

 </>}</>}<aside className="playActions">{canPrepare&&<><button disabled={!canSelect} onClick={nextHint}><SkyIcon name="hint"/>提示</button><button onClick={()=>{hints.current=null;S([])}}><SkyIcon name="clear"/>清空</button><button ref={g.phase==='play'?playButton:null} disabled={!!g.discard||g.phase==='review'||!active||!sel.length||(g.phase==='bury'&&sel.length!==kittySize(g))} className="gold" onClick={submitCards}><SkyIcon name="play"/>{g.phase==='bury'?'扣底':'出牌'} · {sel.length}张</button></>}<ChatMenu busy={busy} post={postChat}/></aside>{err&&<p role="alert">{err}</p>}<section className="roomChat"><div><b>聊天室</b></div><div className="chatHistory">{g.chat?.slice().reverse().map((m,i)=><p key={g.chat.length-i}>{m.name&&<strong>{m.name}　</strong>}{m.text}</p>)}</div></section>
 {visiblePrompt&&prompt.type==='throw'&&<ThrowDialog cards={prompt.cards} g={g} warning={prompt.message} close={()=>setPrompt(null)} submit={blocks=>{setPrompt(null);send('play',{cards:prompt.cards,throwBlocks:blocks,confirmThrow:true})}}/>}{visiblePrompt&&prompt.type!=='throw'&&<TableConfirmation prompt={prompt} onCancel={()=>setPrompt(null)} onAway={()=>{setPrompt(null);exitTable('leave')}} onAccept={acceptPrompt}/>}</main>}
