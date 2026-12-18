import {useLayoutEffect,useRef,useState} from 'react';
import {newRuff,ruffFrame} from './ruff-event.mjs';
import {playCue} from './table-sound.mjs';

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
    <div className="tracer" style={{left:shot.a.x,top:shot.a.y,width:shot.length,transform:`rotate(${shot.angle}rad)`}}><i/></div>
    <div className="strike" style={{left:shot.b.x,top:shot.b.y}}>
     <svg viewBox="-40 -40 80 80" className="reticle" fill="none" stroke="currentColor">
      <circle r="25" strokeWidth="2" strokeDasharray="31 8.27" transform="rotate(9)"/>
      <path strokeWidth="2" d="M-35 0h18M35 0H17M0 -35v18M0 35V17"/>
      <circle r="3" fill="currentColor"/>
     </svg>
     <i className="shock"/>{shot.counter&&<i className="shock second"/>}
     {Array.from({length:shot.counter?14:9},(_,i)=><i key={i} className="spark" style={{'--ray':i*137.5+'deg','--reach':(29+(i%4)*6)+'px'}}/>)}
    </div>
    <b className="hitText" style={{left:shot.a.x,top:shot.a.y}}>{shot.counter?'反毙':'枪毙'}</b>
  </div>}
 </div>;
}
