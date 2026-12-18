import {useEffect,useRef} from 'react';
import {scoreArrows,saveScoreImage} from './score-image.mjs';
import {Portrait} from './portraits.jsx';
import {playCue} from './table-sound.mjs';
const gifts=[
 {kind:'flower',name:'送花',noun:'鲜花',image:'/rose-flight.webp'},
 {kind:'poop',name:'扔屎',noun:'便便',image:'/poop-rim.webp'}
];
function lapLevel(n){return n?(n-1)%13+1:0}
export function level(n){
 return (n>13?'第'+Math.ceil(n/13)+'圈 · ':'')+lapLevel(n)+'级';
}
export function TablePanel({panel,g,close,send,busy}){
 const ref=useRef(null);
 useEffect(()=>{ref.current.showModal()},[]);
 const scores=panel==='scores',player=g.players[panel];
 const rows=g.scorebook||[];
 const human=!scores&&player&&!player.bot;
 const canGive=human&&!g.spectating&&panel!==g.i&&g.round>0&&!player.vacant;
 return <dialog ref={ref} className={scores?'extrasPanel scorePanel':human?'extrasPanel giftsPanel':'extrasPanel'} onCancel={close} aria-label={scores?'记分':'玩家互动'}>
 <header>{human&&<Portrait id={player.avatar}/>}<b>{scores?'记分':player?.name}</b>{scores&&<button disabled={!rows.length} onClick={()=>saveScoreImage(g.players,rows)}>保存截图</button>}<button onClick={close}>关闭</button></header>
 {scores?<div className="scoreScroll"><table><thead><tr>{g.players.map((p,i)=><th key={i}>{p.name}</th>)}</tr></thead>
 <tbody>{rows.map((r,index)=>{
   return <tr key={index} className={r.names.some((name,i)=>name!==g.players[i]?.name)?"hasPreviousName":undefined}>{r.levels.map((n,i)=><td key={i}>
     <span className="scoreValue" data-lap={Math.ceil(n/13)} title={level(n)}>{lapLevel(n)}<sup className="scoreArrows">{scoreArrows(rows,index,i)}</sup></span>{r.names[i]!==g.players[i]?.name&&<small className="previousName" title={r.names[i]}>{r.names[i]}</small>}
   </td>)}</tr>;
 })}</tbody></table>{!rows.length&&<p>本桌尚无结算记录</p>}</div>:
 player?.bot?<div className="botProfile"><span className="botPortrait"><Portrait id={player.avatar}/></span>{!g.spectating&&<button className="smallButton" disabled={busy} onClick={()=>{send('rerollBot',{target:panel});close()}}>换一个电脑</button>}</div>:
  <div className="giftPair">{gifts.map(({kind,name,noun,image})=>{
    const Tile=canGive?'button':'div';
    const action=canGive?{type:'button',disabled:busy,onClick:()=>{send('gift',{kind,target:panel});close()}}:{};
    return <Tile key={kind} className="giftTile" data-kind={kind} {...action}>
      <span className="giftArt"><img src={image} alt=""/></span>
      <strong>{canGive?name:noun}</strong><small>已收到 {player?.[kind]||0}</small>
    </Tile>
  })}</div>}
 </dialog>
}
function GiftFlight({event,seat}){
 const node=useRef(null);
 const {from,to,kind,at}=event;
 useEffect(()=>{
   const eventNode=node.current,arena=eventNode.parentElement.parentElement;
   if(document.hidden||Date.now()-at>=4000)return;
   const box=arena.getBoundingClientRect();
   function center(i){
     const rect=arena.querySelector('.place'+((i-seat+5)%5)+' .portrait')?.getBoundingClientRect();
     return rect&&[rect.left+rect.width/2-box.left,rect.top+rect.height/2-box.top];
   }
   const start=center(from),end=center(to);
   if(!start||!end)return;
   const [x,y]=start,[tx,ty]=end;
   const flower=kind==='flower';
   const projectile=eventNode.querySelector('.giftProjectile');
   const trail=eventNode.querySelector('.giftTrail');
   const burst=eventNode.querySelector('.giftBurst');
   const bloom=eventNode.querySelector('.giftBloom');
   const particles=Array.from(eventNode.querySelectorAll('.giftParticles i'));
   const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   const duration=reduced?0:flower?960:620;
   const dx=tx-x,dy=ty-y;
   const distance=Math.hypot(dx,dy);
   if(!distance)return;
   // Bend toward the upper side of the chord, including a sideways arc for vertical throws.
   const bend=Math.min(flower?60:100,distance*(flower ? 0.22 : 0.42));
   const side=dx<0?-1:1;
   const cx=Math.max(12,Math.min(box.width-12,(x+tx)/2+side*dy/distance*bend));
   const cy=Math.max(8,(y+ty)/2-Math.abs(dx)/distance*bend);
   const path=`path("M ${x} ${y} Q ${cx} ${cy} ${tx} ${ty}")`;
   const effects=[];
   const cancelSound=playCue(kind,duration/1000,event.id);
   const clean=()=>{effects.forEach(a=>a.cancel());cancelSound()};
   const tag=eventNode.querySelector('.giftTag');
   tag.style.left=Math.max(38,Math.min(box.width-38,tx))+'px';
   tag.style.top=Math.max(14,ty-31)+'px';
   effects.push(tag.animate([{opacity:0,translate:'-50% -25%'},{opacity:1,offset:.18,translate:'-50% -50%'},{opacity:1,offset:.72,translate:'-50% -50%'},{opacity:0,translate:reduced?'-50% -50%':'-50% -95%'}],{delay:duration,duration:850,fill:'both'}));
   if(reduced)return clean;
   for(const [index,point] of [...eventNode.querySelectorAll('.giftWake i')].entries()){
     point.style.offsetPath=path;
     effects.push(point.animate([{offsetDistance:'0%',opacity:0,transform:'scale(.35)'},{opacity:.94,offset:.28,transform:`scale(${1-index*.08})`},{offsetDistance:'100%',opacity:0,transform:'scale(.25) rotate(160deg)'}],{delay:22*(index+1),duration,easing:flower?'linear':'cubic-bezier(.333333,.56,.666667,.86)',fill:'both'}));
   }
   if(flower)effects.push(projectile.animate([{transform:'rotate(-28deg) scale(.46)'},{transform:'rotate(12deg) scale(1.07)',offset:.6},{transform:'rotate(-8deg) scale(.86)'}],{duration,fill:'both'}));
   for(const element of [projectile,trail]){
     element.style.offsetPath=path;
     // offset-distance measures arc length, so easing governs speed even through the apex.
     effects.push(element.animate([{offsetDistance:'0%'},{offsetDistance:'100%'}],{
       duration,fill:'forwards',easing:flower?'linear':'cubic-bezier(.333333,.56,.666667,.86)'
     }));
   }
   if(!flower){
     effects.push(projectile.animate([{transform:'rotate(-25deg) scale(.36)'},{transform:'rotate(245deg) scale(1)'}],
       {duration,fill:'forwards',easing:'linear'}));
   }
   const fadeTime=flower?180:85;
   effects.push(projectile.animate([{opacity:1},{opacity:1,offset:duration/(duration+fadeTime)},{opacity:0}],
     {duration:duration+fadeTime,fill:'both'}));
   effects.push(trail.animate([{opacity:0},{opacity:.6,offset:.18},{opacity:.4,offset:.8},{opacity:0}],
     {duration,fill:'both'}));
   for(const effect of [burst,bloom]){effect.style.left=tx+'px';effect.style.top=ty+'px'}
   effects.push(burst.animate([
     {transform:'translate(-50%,-50%) scale(.15)',opacity:0},
     {transform:'translate(-50%,-50%) scale(.55)',opacity:.95,offset:.25},
     {transform:'translate(-50%,-50%) scale(1.7)',opacity:0}
   ],{delay:duration,duration:flower?520:330,easing:'ease-out',fill:'both'}));
   effects.push(bloom.animate(flower?[
     {transform:'translate(-50%,-44%) scale(.15)',opacity:0},
     {transform:'translate(-50%,-44%) scale(1.12)',opacity:1,offset:.38},
     {transform:'translate(-50%,-44%) scale(1)',opacity:1,offset:.72},
     {transform:'translate(-50%,-44%) scale(1.04)',opacity:0}
   ]:[
     {transform:'translate(-50%,-50%) scale(.25,.15)',opacity:0},
     {transform:'translate(-50%,-50%) scale(1.15,.75)',opacity:.9,offset:.35},
     {transform:'translate(-50%,-50%) scale(1.45,.55)',opacity:0}
   ],{delay:duration,duration:flower?900:420,easing:'ease-out',fill:'both'}));
   const directions=flower?[[-36,-28],[-20,-47],[4,-54],[28,-40],[42,-18],[-45,4],[36,8]]:[[-36,-23],[-18,-42],[8,-48],[31,-34],[43,-8],[-24,28],[2,39],[28,30]];
   particles.forEach((particle,index)=>{
     const [dx,dy]=directions[index];
     particle.style.left=tx+'px';particle.style.top=ty+'px';
     effects.push(particle.animate([
       {transform:'translate(-50%,-50%) scale(.25)',opacity:0},
       {transform:'translate(calc(-50% + '+dx*.55+'px),calc(-50% + '+dy*.55+'px)) rotate('+(index*49)+'deg) scale(1)',opacity:1,offset:.35},
       {transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+(dy+(flower?18:34))+'px)) rotate('+(index*93)+'deg) scale(.65)',opacity:0}
     ],{delay:duration+index*28,duration:flower?780:620,easing:'cubic-bezier(.2,.6,.5,1)',fill:'both'}));
   });
   return clean;
 },[from,to,kind,at,seat,event.id]);
 return <span ref={node} className="giftEvent" data-kind={kind}>
  <span className="giftProjectile"><img src={kind==='flower'?'/rose-flight.webp':'/poop-rim.webp'} alt=""/></span>
  <span className="giftWake">{Array.from({length:7},(_,i)=><i key={i}/>)}</span>
  <i className="giftTrail"/><i className="giftBurst"/><i className="giftBloom"/>
  <span className="giftTag">{kind==='flower'?'鲜花 +1':'噗叽！'}</span>
  <span className="giftParticles">{Array.from({length:kind==='flower'?7:8},(_,i)=><i key={i}/>)}</span>
 </span>;
}
export function GiftFlights({g}){
 return <div className="giftFlights" aria-hidden="true">{g.giftEvents?.map(event=><GiftFlight key={event.id} event={event} seat={g.i}/>)}</div>;
}
