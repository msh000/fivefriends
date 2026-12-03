import {useState,useEffect,useRef,useMemo} from 'react';
import {throwLayouts,whole,remove,label,faces,lane,value} from '../game/rules.mjs';

export function ThrowDialog({cards,g,warning,close,submit}){
 const ref=useRef(null);
 const plans=useMemo(()=>throwLayouts(cards,g),[cards,g.level,g.trump]);
 const [custom,edit]=useState(false),[preset,pick]=useState(0),[blocks,setBlocks]=useState([]),[selected,select]=useState([]);
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[]);
 const rest=remove(cards,blocks.flat()).sort((a,b)=>value(b,g)-value(a,g)||b-a);
 const block=rest.filter((_,i)=>selected.includes(i));
 const describe=group=>group.map(c=>lane(c,g)===4?label(c):faces[c%13]).join('');
 const layout=groups=>groups.map(describe).join(' + ');
 function add(){setBlocks([...blocks,block]);select([])}
 return <dialog ref={ref} className="tableConfirmation throwDialog" aria-label="选择甩牌方式" onCancel={e=>{e.preventDefault();close()}}>
   <h2>选择甩牌方式</h2>
   {!custom?<><div className="throwOptions">{plans.map((plan,i)=><button key={i} aria-pressed={preset===i} onClick={()=>pick(i)}>{layout(plan)}</button>)}</div>
   <button onClick={()=>edit(true)}>自定义分块</button></>:<>
     {blocks.length>0&&<p>已分块　{layout(blocks)}</p>}
     {rest.length>0&&<><p>从剩余 {rest.length} 张中选一块</p>
     <div className="blockCards">{rest.map((c,i)=><button key={i} aria-pressed={selected.includes(i)} onClick={()=>select(selected.includes(i)?selected.filter(j=>j!==i):[...selected,i])}>{label(c)}</button>)}</div>
     <button disabled={!whole(block,g)} onClick={add}>加入此块</button></>}
     {blocks.length>0&&<button onClick={()=>{setBlocks(blocks.slice(0,-1));select([])}}>撤回上一块</button>}
     <button onClick={()=>edit(false)}>返回常用分组</button>
   </>}
   <p>{warning}</p>
   <div className="decisionButtons"><button onClick={close}>取消</button>
   <button className="gold" disabled={custom&&rest.length>0} onClick={()=>submit(custom?blocks:plans[preset])}>确认甩牌</button></div>
 </dialog>;
}
