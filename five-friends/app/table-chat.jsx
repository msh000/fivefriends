'use client';
import {SkyIcon} from './sky-ui.jsx';
import {useEffect,useRef,useState} from 'react';

import {stickers as messages} from '../game/chat.mjs';
const requests=new Map();
const available=new Set((document.querySelector('meta[name="reactions"]')?.content||'').split(','));
const choices=messages.filter(m=>!m.category||available.has(m.action));
const categories=['动物','真人','经典'].filter(name=>choices.some(m=>(m.category||'经典')===name));
function loadSticker(item){
 if(!requests.has(item.src))requests.set(item.src,fetch(item.src).then(r=>{
   if(!r.ok)throw Error('图片加载失败');
   return r.blob();
 }).catch(error=>{requests.delete(item.src);throw error}));
 return requests.get(item.src);
}
export function ChatMenu({busy,post}){
 const [open,setOpen]=useState(false);
 const [draft,setDraft]=useState('');
 const root=useRef(null),trigger=useRef(null);
 const [category,select]=useState(categories[0]);
 useEffect(()=>{
   if(!open)return;
   const outside=e=>{if(!root.current?.contains(e.target))setOpen(false)};
   const escape=e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}};
   document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
   return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};
 },[open]);
  return <div className="tableChat" ref={root}><button ref={trigger} disabled={busy} aria-label="发言" aria-expanded={open} onClick={()=>setOpen(!open)}><span className="chatEmoji">💬</span><SkyIcon name="chat"/></button>
 {open&&<div className="chatChoices reactions" role="group" aria-label="选择发言">
   {categories.length>1&&<div className="reactionTabs">{categories.map(c=><button type="button" key={c} aria-pressed={category===c} onClick={()=>select(c)}>{c}</button>)}</div>}
   <div key={category} className={'reactionGrid'+(category==='经典'?' originals':'')}>
    {choices.filter(m=>(m.category||'经典')===category).map(item=><button type="button" title={item.label} aria-label={item.label} key={item.action} disabled={busy} onClick={()=>{setOpen(false);trigger.current?.focus({preventScroll:true});post({type:item.action})}}>
      <img src={item.category?item.src:item.src.replace('.gif','.png')} alt="" loading="lazy"/><span>{item.label}</span>
    </button>)}
   </div>
   <form onSubmit={async e=>{e.preventDefault();if(draft.trim()&&await post({text:draft})){setDraft('');setOpen(false)}}}><input aria-label="聊天内容" placeholder="说点什么…" maxLength={200} value={draft} onChange={e=>setDraft(e.target.value)}/><button disabled={busy||!draft.trim()}>发送</button></form>
 </div>}</div>;
}
export function ChatBubble({event}){
 const [visible,show]=useState(true);
 useEffect(()=>{const t=setTimeout(()=>show(false),Math.max(0,event.at+5000-Date.now()));return ()=>clearTimeout(t)},[event.at]);
 if(!visible)return null;
 if(event.sticker)return <StickerBubble action={event.sticker}/>;
 return <span className="chatBubble textBubble" role="status">{event.text}</span>;
}
function StickerBubble({action}){
 const item=messages.find(s=>s.action===action)??messages[0];
 const [src,setSrc]=useState('');
 useEffect(()=>{
   let alive=true,url;
   loadSticker(item).then(blob=>{if(alive){url=URL.createObjectURL(blob);setSrc(url)}}).catch(()=>{if(alive)setSrc(item.src)});
   return ()=>{alive=false;if(url)URL.revokeObjectURL(url)};
 },[item]);
 useEffect(()=>{if(src){const timer=setTimeout(()=>setSrc(''),item.duration);return ()=>clearTimeout(timer)}},[src,item]);
 return src?<span className="chatBubble" data-sticker={item.action} role="status"><img src={src} alt={item.label}/></span>:null;
}
