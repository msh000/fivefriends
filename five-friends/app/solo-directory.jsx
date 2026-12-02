'use client';
import {useEffect,useRef,useState} from 'react';
import {Portrait} from './portraits.jsx';

async function presenceRequest(op,token,details={}){
 const response=await fetch('/api/table',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({op,token,...details}),keepalive:op==='soloLeave'});
 if(!response.ok)throw Error('暂时无法读取单机玩家名单');
 return response.json();
}

export function useSoloPresence(active,name,avatar){
 useEffect(()=>{
   if(!active)return;
   // Separate from the seat credential. A second tab has an independent lifetime.
   const session=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
   let sending=false,queued=null,last=null;
   async function publish(visible,force=false){
     if(!force&&last===visible)return;
     last=visible;
     queued=visible;
     if(sending)return;
     sending=true;
     while(queued!==null){
       const here=queued;queued=null;
       try{await presenceRequest(here?'soloHere':'soloLeave',session,here?{name,avatar}:{})}catch{}
     }
     sending=false;
   }
   const visibility=()=>publish(!document.hidden);
   visibility();
   const interval=setInterval(()=>{if(!document.hidden)publish(true,true)},10000);
   const hide=()=>publish(false);
   document.addEventListener('visibilitychange',visibility);
   window.addEventListener('pagehide',hide);
   window.addEventListener('pageshow',visibility);
   return ()=>{
     clearInterval(interval);
     document.removeEventListener('visibilitychange',visibility);
     window.removeEventListener('pagehide',hide);
     window.removeEventListener('pageshow',visibility);
     publish(false);
   };
 },[active,name,avatar]);
}

export function DirectoryHeading({token}){
 const timer=useRef(null),origin=useRef(null),dialog=useRef(null);
 const [open,setOpen]=useState(false),[players,setPlayers]=useState(null),[error,setError]=useState('');
 function cancel(){clearTimeout(timer.current);origin.current=null}
 useEffect(()=>{
   window.addEventListener('blur',cancel);
   document.addEventListener('visibilitychange',cancel);
   return ()=>{cancel();window.removeEventListener('blur',cancel);document.removeEventListener('visibilitychange',cancel)};
 },[]);
 useEffect(()=>{
   if(!open)return;
   const modal=dialog.current;modal.showModal();
   let live=true,pending=false;
   async function refresh(){
     if(pending)return;
     pending=true;
     try{
       const result=await presenceRequest('soloList',token);
       if(live){setPlayers(result.players);setError('')}
     }catch(e){if(live)setError(e.message)}finally{pending=false}
   }
   refresh();const interval=setInterval(refresh,3000);
   return ()=>{live=false;clearInterval(interval);modal.close()};
 },[open,token]);
 function start(e){
   cancel();
   if(!e.isPrimary||e.button!==0)return;
   origin.current=[e.clientX,e.clientY];
   timer.current=setTimeout(()=>{origin.current=null;setPlayers(null);setError('');setOpen(true)},5000);
 }
 function moved(e){
   if(origin.current && Math.hypot(e.clientX-origin.current[0],e.clientY-origin.current[1])>10)cancel();
 }
 return <><h1><span className="directoryTitle" onPointerDown={start} onPointerMove={moved}
   onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}
   onLostPointerCapture={cancel} onContextMenu={e=>e.preventDefault()}>房间大厅</span></h1>
   {open&&<dialog ref={dialog} className="tableConfirmation" aria-labelledby="soloListTitle" onCancel={e=>{e.preventDefault();setOpen(false)}}>
     <h2 id="soloListTitle">单机玩家</h2>
     {error?<p role="alert">{error}</p>:players===null?<p>正在加载…</p>:players.length?
       <ul className="soloRoster">{players.map((p,i)=><li key={i}><Portrait id={p.avatar}/>{p.name}</li>)}</ul>:<p>当前没有正在单机练牌的玩家</p>}
     <button onClick={()=>setOpen(false)}>关闭</button>
   </dialog>}</>;
}
