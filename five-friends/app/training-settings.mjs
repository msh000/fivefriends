const storageKey='five-friends-bot-policy-v1';
export function readTraining(){
 try{
   const p=JSON.parse(localStorage.getItem(storageKey));
   if(p&&['simulation','feed','rescue'].every(k=>Number.isFinite(p[k])&&p[k]>=.125&&p[k]<=3))
     return {simulation:p.simulation,feed:p.feed,rescue:p.rescue};
 }catch{}
 return null;
}
