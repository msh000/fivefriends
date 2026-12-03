'use client';
import {useEffect,useRef,useState} from 'react';

export function ReleaseNotice(){
 const [update,setUpdate]=useState(null);
 const dismissed=useRef(null),dialog=useRef(null);
 useEffect(()=>{
   const boot=document.getElementById('tableBoot');
   if(boot){
     document.getElementById('bootProgress').value=3;
     document.getElementById('bootLabel').textContent='3/3 · 牌桌已就绪';
     requestAnimationFrame(()=>requestAnimationFrame(()=>boot.remove()));
   }
   const current=document.querySelector('meta[name="table-version"]')?.content;
   if(!current)return;
   let active=true,running=false;
   async function check(){
     if(running||document.hidden)return;
     running=true;
     try{
       const response=await fetch('/api/version',{cache:'no-store'});
       if(!response.ok)return;
       const {version}=await response.json();
       if(active&&typeof version==='string'&&version!==current&&version!==dismissed.current)setUpdate(version);
     }catch{}finally{running=false}
   }
   const timer=setInterval(check,30000);
   document.addEventListener('visibilitychange',check);
   window.addEventListener('pageshow',check);
   check();
   return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('pageshow',check)};
 },[]);
 useEffect(()=>{if(update)dialog.current?.showModal()},[update]);
 function later(){dismissed.current=update;setUpdate(null)}
 return update?<dialog className="tableConfirmation" ref={dialog} onCancel={later} aria-label="牌桌有新版本"><h2>牌桌有新版本</h2><p>刷新网页即可使用新版。</p><div className="decisionButtons"><button onClick={later}>稍后</button><button className="gold" onClick={()=>location.reload()}>刷新网页</button></div></dialog>:null;
}
