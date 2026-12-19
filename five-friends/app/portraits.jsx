import {botRoles} from '../game/bot-roles.mjs';
import {useContext,useState} from 'react';
import {customAvatar} from '../game/avatar-id.mjs';
import {Appearance} from './card-picture.jsx';
const animals=['小熊猫','玉兔','橘猫','柴犬','黑熊','猫头鹰','老虎','企鹅','狐狸','青蛙'];
import {voyagers} from './sky-players.mjs';
export function usePortraits(){return useContext(Appearance)[0]==='cream'?voyagers:animals}
export function Portrait({id=0}){
 const portraits=usePortraits();
 const [failed,setFailed]=useState(null);
 if(customAvatar(id)){
  if(failed!==id)return <img className="animalPortrait customPortrait" src={'/api/avatar/'+id} alt="自定义头像" draggable={false} onError={()=>setFailed(id)}/>;
  id=0;
 }
 const slot=botRoles.findIndex(role=>role.avatar===id);
 if(slot>=0)return <span role="img" aria-label={botRoles[slot].name} className="animalPortrait rolePortrait" style={{backgroundPosition:(slot%4)*100/3+'% '+Math.floor(slot/4)*100+'%'}}/>;
 return <span role="img" aria-label={portraits[id]} className="animalPortrait" style={{backgroundPosition:(id%5)*25+'% '+Math.floor(id/5)*100+'%'}}/>;
}
