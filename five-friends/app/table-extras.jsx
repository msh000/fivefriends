import {useEffect,useRef} from 'react';
import {scoreArrows,saveScoreImage} from './score-image.mjs';
function lapLevel(n){return n?(n-1)%13+1:0}
export function level(n){
 return (n>13?'第'+Math.ceil(n/13)+'圈 · ':'')+lapLevel(n)+'级';
}
export function TablePanel({panel,g,close,send,busy}){
 const ref=useRef(null);
 useEffect(()=>{ref.current.showModal()},[]);
 const scores=panel==='scores',player=g.players[panel];
 const rows=g.scorebook||[];
 return <dialog ref={ref} className={scores?"extrasPanel scorePanel":"extrasPanel"} onCancel={close} aria-label={scores?'记分':'玩家互动'}>
 <header><b>{scores?'记分':player?.name}</b>{scores&&<button disabled={!rows.length} onClick={()=>saveScoreImage(g.players,rows)}>保存截图</button>}<button onClick={close}>关闭</button></header>
 {scores?<div className="scoreScroll"><table><thead><tr>{g.players.map((p,i)=><th key={i}>{p.name}</th>)}</tr></thead>
 <tbody>{rows.map((r,index)=>{
   return <tr key={index} className={r.names.some((name,i)=>name!==g.players[i]?.name)?"hasPreviousName":undefined}>{r.levels.map((n,i)=><td key={i}>
     <span className="scoreValue" data-lap={Math.ceil(n/13)} title={level(n)}>{lapLevel(n)}<sup className="scoreArrows">{scoreArrows(rows,index,i)}</sup></span>{r.names[i]!==g.players[i]?.name&&<small className="previousName" title={r.names[i]}>{r.names[i]}</small>}
   </td>)}</tr>;
 })}</tbody></table>{!rows.length&&<p>本桌尚无结算记录</p>}</div>:
 <><p>收到 🌹 {player?.flower||0}　💩 {player?.poop||0}</p>{!g.spectating&&panel!==g.i&&g.round>0&&<>{[['flower','🌹','送花'],['poop','💩','扔屎']].map(([kind,icon,label])=><button key={kind} disabled={busy||player?.vacant} onClick={()=>{send('gift',{kind,target:panel});close()}}>{icon} {label}</button>)}</>}</>}
 </dialog>
}
function GiftFlight({event,seat}){
 const node=useRef(null);
 const {from,to,kind,at}=event;
 useEffect(()=>{
   const icon=node.current,arena=icon.parentElement.parentElement;
   if(Date.now()-at>=4000)return;
   const box=arena.getBoundingClientRect();
   function center(i){
     const rect=arena.querySelector('.place'+((i-seat+5)%5)+' .portrait')?.getBoundingClientRect();
     return rect&&[rect.left+rect.width/2-box.left,rect.top+rect.height/2-box.top];
   }
   const start=center(from),end=center(to);
   if(!start||!end)return;
   const [x,y]=start,[tx,ty]=end;
   const pose=(x,y,r,sx,sy=sx)=>'translate('+x+'px,'+y+'px) translate(-50%,-50%) rotate('+r+'deg) scale('+sx+','+sy+')';
   const flower=kind==='flower';
   const frames=flower?[
     {transform:pose(x,y,-16,.65),opacity:1},
     {transform:pose((x+tx)/2,(y+ty)/2-50,12,1.16),offset:.45},
     {transform:pose(tx,ty,-6,1),offset:.8},
     {transform:pose(tx,ty-5,0,1.1),opacity:0}
   ]:[
     {transform:pose(x,y,-35,.55),opacity:1,easing:'ease-in'},
     {transform:pose(tx,ty,300,1.05),opacity:1,offset:.49},
     {transform:pose(tx,ty,345,1.65,.70),opacity:1,offset:.55},
     {transform:pose(tx,ty-7,365,.94,1.15),opacity:1,offset:.72},
     {transform:pose(tx,ty,360,1),opacity:0}
   ];
   const duration=flower?1900:680;
   const flight=icon.animate(frames,{duration,fill:'both'});
   const effects=[flight];
   if(!flower){
     const ring=icon.nextElementSibling;
     ring.style.left=tx+'px';ring.style.top=ty+'px';
     effects.push(ring.animate([{transform:'translate(-50%,-50%) scale(.3)',opacity:.95},{transform:'translate(-50%,-50%) scale(1.9)',opacity:0}],{delay:duration*.49,duration:240,easing:'ease-out'}));
     Array.from(ring.nextElementSibling.children).forEach((drop,i)=>{
       drop.style.left=(tx+[-9,0,8][i])+'px';drop.style.top=(ty+6)+'px';
       effects.push(drop.animate([
         {transform:'translateY(0) scale(.45)',opacity:0},
         {transform:'translateY(4px) scale(1)',opacity:.98,offset:.23},
         {transform:'translateY('+(23+i*5)+'px) scale(.72,1.25)',opacity:.85,offset:.8},
         {transform:'translateY('+(31+i*5)+'px) scale(.6)',opacity:0}
       ],{delay:duration*.49+45+i*72,duration:520,easing:'ease-in'}));
     });
   }
   return ()=>effects.forEach(animation=>animation.cancel());
 },[from,to,kind,at,seat]);
 return <><span ref={node} className="giftIcon">{kind==='flower'?'🌹':'💩'}</span>{kind==='poop'&&<><i className="giftImpact"/><div className="giftDrops"><i/><i/><i/></div></>}</>;
}
export function GiftFlights({g}){
 return <div className="giftFlights" aria-hidden="true">{g.giftEvents?.map(event=><GiftFlight key={event.id} event={event} seat={g.i}/>)}</div>;
}
