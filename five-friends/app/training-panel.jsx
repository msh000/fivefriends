import {useEffect,useRef,useState} from 'react';
const trainingWorkerUrl='/training-worker.js';
const storageKey='five-friends-bot-policy-v1';
export function readTraining(){
 try{
   const p=JSON.parse(localStorage.getItem(storageKey));
   if(p&&['simulation','feed','rescue'].every(k=>Number.isFinite(p[k])&&p[k]>=.125&&p[k]<=3))
     return {simulation:p.simulation,feed:p.feed,rescue:p.rescue};
 }catch{}
 return null;
}
export function TrainingPanel(){
 const [open,show]=useState(false),[state,set]=useState(null),worker=useRef(null);
 useEffect(()=>()=>worker.current?.terminate(),[]);
 function stop(){worker.current?.terminate();worker.current=null}
 function start(){
   stop();set({stage:'启动',games:0});
   try{
     const w=new Worker(new URL(trainingWorkerUrl,window.location.href),{type:'module'});worker.current=w;
     w.onerror=e=>{stop();set({stage:'失败',message:e.message||'训练文件加载失败，请刷新页面后重试。'})};
     w.onmessage=({data})=>{
       if(w!==worker.current)return;
       if(data.stage==='完成'||data.stage==='失败'){
         stop();
         if(data.gain>0){try{localStorage.setItem(storageKey,JSON.stringify(data.policy));data.saved=true}catch{data.saved=false}}
       }
       set(data);
     };
     w.postMessage({start:readTraining(),seed:crypto.getRandomValues(new Uint32Array(1))[0]});
   }catch(e){stop();set({stage:'失败',message:e.message})}
 }
 if(!open)return <button onClick={()=>show(true)}>电脑自对弈训练</button>;
 const active=state&&['启动','训练','独立验证'].includes(state.stage);
 return <section className="trainingPanel"><h2>电脑自对弈训练</h2>
 <p>五个电脑自动打完整局，同一副牌轮换五个座位。保持此页面打开，独立验证净提升的参数会用于本机新开的单人练牌。</p>
 {state&&<div role="status">{state.stage} · 已完成 {state.games||0} 局{state.round>0&&' · 第 '+state.round+' 轮'}
 {state.policy&&<p>推演 {state.policy.simulation.toFixed(3)} · 喂分 {state.policy.feed.toFixed(3)} · 求救 {state.policy.rescue.toFixed(3)} · 步长 {state.step.toFixed(3)}</p>}
 {state.reason&&<p>{state.reason}。验证净升级差 {state.gain}。{state.saved?'已应用新参数。':state.gain>0?'本机保存失败。':'沿用原参数。'}</p>}{state.message}</div>}
 {active?<button onClick={()=>{stop();set({...state,stage:'已停止'})}}>停止训练</button>:<><button onClick={start}>开始训练</button> <button onClick={()=>show(false)}>收起</button></>}</section>;
}
