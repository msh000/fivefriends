'use client';
import {createContext,useContext,useEffect,useState} from 'react';
import {faces,suits,label} from '../game/rules.mjs';
import {deckUrl} from './card-art.mjs';

const DeckImage=createContext('');
export function DeckProvider({children}){
 const [image,setImage]=useState('');
 useEffect(()=>{
   const controller=new AbortController();
   let timer,objectUrl='',attempt=0,busy=false;
   async function load(){
     if(busy || objectUrl || controller.signal.aborted)return;
     busy=true;clearTimeout(timer);
     let candidate='';
     try{
       const response=await fetch(deckUrl,{signal:controller.signal,cache:attempt?'reload':'default'});
       if(!response.ok)throw Error('deck unavailable');
       candidate=URL.createObjectURL(await response.blob());
       const img=new Image();img.src=candidate;await img.decode();
       if(controller.signal.aborted)return;
       objectUrl=candidate;setImage(objectUrl);
     }catch{
       if(!controller.signal.aborted)timer=setTimeout(load,Math.min(60000,1500*2**Math.min(attempt++,6)));
     }finally{
       if(candidate && candidate!==objectUrl)URL.revokeObjectURL(candidate);
       busy=false;
     }
   }
   load();window.addEventListener('online',load);
   return ()=>{controller.abort();clearTimeout(timer);window.removeEventListener('online',load);if(objectUrl)URL.revokeObjectURL(objectUrl)};
 },[]);
 return <DeckImage.Provider value={image}>{children}</DeckImage.Provider>;
}
export function Card({c,tableCorner=false}){
 const image=useContext(DeckImage),suit=Math.floor(c/13),joker=c>=52;
 const red=joker?c===53:suit%2===1;
 const style=image?{backgroundImage:'url('+image+')',backgroundPosition:(c%9*100/8)+'% '+(Math.floor(c/9)*100/5)+'%'}:undefined;
 return <span className={"face cardPicture"+(image&&!joker?" hasPip":"")} role="img" aria-label={label(c)} style={style}>
   <span aria-hidden="true" className={"careFace"+(red?" red":"")}><b>{joker?(red?"大":"小"):faces[c%13]}</b><b>{joker?"王":suits[suit]}</b></span>
   {tableCorner&&!joker&&<svg className="tableCorner" aria-hidden="true" viewBox="0 0 200 288" fill={red?'#b52335':'#172629'}>
     <path d="M0 0h67v41H44v42H0z" fill="#fffdf6"/>
     <text x="7" y="37" fontSize="40" fontWeight="bold">{faces[c%13]}</text>
     <text x="6" y="79" fontSize="43">{suits[suit]}</text>
   </svg>}
   {!image&&<svg viewBox="0 0 200 288" aria-hidden="true" fill={red?'#b52335':'#172629'}>
     <rect width="200" height="288" rx="10" fill="#fffdf6"/>
     <text x="7" y="39" fontSize={joker?24:41} fontWeight="bold">{joker?(red?'大王':'小王'):faces[c%13]}</text>
     <text x="8" y="74" fontSize="38">{joker?'★':suits[suit]}</text>
     <text x="100" y="184" textAnchor="middle" fontSize="92">{joker?'★':suits[suit]}</text>
   </svg>}
 </span>;
}
