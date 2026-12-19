import {useLayoutEffect,useRef,useState} from 'react';
import {newRuff,ruffFrame} from './ruff-event.mjs';
import {playCue} from './table-sound.mjs';

export function RuffBadge({leading}){
 const label=leading?'枪毙最大':'成功枪毙';
 return <span role="img" aria-label={label} className={'ruffSeal'+(leading?' leading':'')}>
  {leading&&<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M2 2 8 6 12 1 16 6 22 2 19 11H5Z" fill="#ffdf82" stroke="#75400a"/><path d="M12 4 14 7 12 10 10 7Z" fill="#1277aa"/></svg>}
  毙
 </span>;
}

function Comet({length,bend,second}){
 // Normalize the curve to keep both streams on the same impact time.
 const d=`M0 0 Q${length/2} ${bend} ${length} 0`;
 return <svg className={'comet'+(second?' goldArc':'')} width={length} height="2" aria-hidden="true">
  <path d={d} pathLength="100" strokeWidth="8" opacity=".25"/>
  <path d={d} pathLength="100" strokeWidth="3"/>
  <path d={d} pathLength="100" stroke="#fff" strokeWidth="1.4" strokeDasharray="22 130"/>
  <path d={d} pathLength="100" stroke="#fffbe0" strokeWidth="6" strokeDasharray="1 130"/>
 </svg>;
}

function StarImpact({counter}){
 return <>
  <svg viewBox="-60 -60 120 120" className="starDial" fill="none" stroke="currentColor">
   <circle r="39" strokeDasharray="46 15.26" strokeWidth="1.8"/>
   <circle r="34" strokeDasharray="1.1 5.57" strokeWidth="4"/>
   <path d="M-45 0 -40 -3 -35 0 -40 3ZM35 0 40 -3 45 0 40 3ZM0 -45 3 -40 0 -35 -3 -40ZM0 35 3 40 0 45 -3 40Z" fill="#fff5b6"/>
   <ellipse rx="54" ry="16" transform="rotate(-28)" stroke="#c8f9ff"/>
   {counter&&<ellipse rx="55" ry="17" transform="rotate(28)" stroke="#ffe99a" strokeWidth="2"/>}
  </svg>
  <svg viewBox="-45 -45 90 90" className="impactStar">
   <path d="M0 -44 5 -7 36 0 5 6 0 44 -5 6 -36 0 -5 -7Z" fill="currentColor"/>
   <path d="M0 -30 3 -4 24 0 3 4 0 30 -3 4 -24 0 -3 -4Z" fill="white"/>
  </svg>
  {Array.from({length:counter?14:9},(_,i)=><i key={i} className="stardust" style={{'--ray':i*137.5+'deg','--reach':(29+(i%4)*7)+'px','--lag':(205+i%4*18)+'ms'}}/>)}
 </>;
}

export function RuffEffect({game,plays,winner,ruffs,remaining,replay}){
 const layer=useRef(null),previous=useRef(null),serial=useRef(0);
 const [shot,setShot]=useState(null);
 useLayoutEffect(()=>{
   const frame=ruffFrame(game,plays,winner,remaining,replay);
   const last=previous.current;previous.current=frame;
   if(!frame||frame.key!==last?.key||frame.seq.length<last.seq.length){
     if(shot)setShot(null);
     return;
   }
   const event=newRuff(last,frame,game,plays,ruffs);
   if(!event||document.hidden)return;
   const area=layer.current.getBoundingClientRect();
   const center=i=>{
     const pos=(i-game.i+5)%5;
     const box=layer.current.parentElement.querySelector(`.place${pos} .playedStack`)?.getBoundingClientRect();
     return box&&{x:box.left+box.width/2-area.left,y:box.top+box.height/2-area.top};
   };
   const a=center(event.from),b=center(event.to);
   if(!a||!b)return;
   const dx=b.x-a.x,dy=b.y-a.y;
   setShot({id:++serial.current,a,b,counter:event.counter,length:Math.hypot(dx,dy),angle:Math.atan2(dy,dx)});
 });
 useLayoutEffect(()=>{
    if(!shot)return;
    const stop=playCue(shot.counter?'counter':'ruff',.205);
    const timer=setTimeout(()=>setShot(null),870);
    return ()=>{clearTimeout(timer);stop()};
 },[shot]);
 return <div ref={layer} className="ruffFx" aria-hidden="true">
  {shot&&<div key={shot.id} className={shot.counter?'hit counter':'hit'}>
    <div className="starFlight" style={{left:shot.a.x,top:shot.a.y,transform:`rotate(${shot.angle}rad)`}}>
     <Comet length={shot.length} bend={-Math.min(shot.length*.18,38)}/>
     {shot.counter&&<Comet length={shot.length} bend={Math.min(shot.length*.18,38)} second/>}
    </div>
    <div className="strike" style={{left:shot.b.x,top:shot.b.y}}>
      <StarImpact counter={shot.counter}/>
    </div>
    <b className="hitText" style={{left:shot.a.x,top:shot.a.y}}>{shot.counter?'反毙':'枪毙'}</b>
  </div>}
 </div>;
}
