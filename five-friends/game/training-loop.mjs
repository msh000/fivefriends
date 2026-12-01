import {opening,play} from './selfplay.mjs';
import {defaults} from './strategy.mjs';

export function train(start,seed,notify,settings={}){
 const fields=['simulation','feed','rescue'],batch=settings.batch??2,limit=settings.limit??36;
 let policy={...defaults,...start},step=.25,changed=false,round=0,games=0;
 const initial={...policy};
 function compare(seed,count,candidates,stage){
   const totals=candidates.map(()=>0);
   for(let k=0;k<count;k++){
     const g=opening((seed+k)>>>0);
     for(let seat=0;seat<5;seat++){
       for(let j=0;j<candidates.length;j++){totals[j]+=play(g,seat,candidates[j],initial);games++}
       notify({stage,round,games,policy,step});
     }
   }
   return totals;
 }
 while(round<limit && step>.032){
   const key=fields[round%3];round++;
   const proposals=[policy,...[-1,1].map(d=>({...policy,[key]:Math.max(.125,Math.min(3,policy[key]+d*step))}))];
   const totals=compare(seed+100*round,batch,proposals,'训练');
   const best=totals.indexOf(Math.max(...totals));
   if(best){policy=proposals[best];changed=true}
   if(round%3===0){if(!changed)step/=2;changed=false}
 }
 const reason=step<=.032?'达到步长阈值':'达到轮数上限';
 const [oldScore,newScore]=compare(seed+100000,settings.validation??6,[initial,policy],'独立验证');
 const result={stage:'完成',reason,round,games,step,policy,gain:newScore-oldScore};
 notify(result);return result;
}
