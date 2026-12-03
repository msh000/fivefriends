'use client';
import {useState,useEffect} from 'react';
import {Card} from './card-picture.jsx';

export function SeatDraw({g,busy,send}){
 const {opens,cards,complete,id}=g.seating;
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
   const timer=setInterval(()=>setNow(Date.now()),80);
   return ()=>clearInterval(timer);
 },[opens]);
 const faceUp=now<opens-1800, mixing=!faceUp&&now<opens;
 const seconds=Math.max(0,Math.min(5,Math.ceil((opens+5000-now)/1000)));
 const mine=cards.find(c=>c?.seat===g.i);
 return <section className="seatDraw"><h2>首局执位</h2>
   <p aria-live="polite">{faceUp?'按 A、K、Q、J、10 逆时针入座':mixing?'正在洗牌…':complete?'执位完成，即将发牌':g.spectating?'等待玩家选牌':mine?'你抽到了黑桃'+['10','J','Q','K','A'][mine.rank-8]+'，等待其他玩家':'任选一张背面的牌'}{!faceUp&&!mixing&&!complete&&' · '+seconds+' 秒'}</p>
   <div className={'seatCards'+(mixing?' mixing':'')}>{cards.map((card,j)=>
     <div key={j} style={{'--offset':2-j}}>
       <button type="button" aria-label={card?g.players[card.seat].name+'的执位牌':'执位牌 '+(j+1)}
         disabled={busy||now<opens||!seconds||!!mine||!!card||g.spectating||!!g.discard}
         onClick={()=>send('pickSeat',{slot:j,id})}>
         <span className={'seatFlip'+(faceUp||card?' up':'')}><span className="seatFace"><Card c={card?.rank??12-j}/></span><span className="seatBack">♠</span></span>
       </button><small>{card?g.players[card.seat].name:' '}</small>
     </div>)}</div>
 </section>;
}
