import {botRoles} from '../game/bot-roles.mjs';
import {useContext} from 'react';
import {Appearance} from './card-picture.jsx';
const animals=['小熊猫','玉兔','橘猫','柴犬','黑熊','猫头鹰','老虎','企鹅','狐狸','青蛙'];
const voyagers=['霁月','夜航','绯翎','曜辉','星澜','逐风','弦月','赤隼','薄荷','远帆'];
export function usePortraits(){return useContext(Appearance)[0]==='cream'?voyagers:animals}
export function Portrait({id=0}){
 const portraits=usePortraits();
 const slot=botRoles.findIndex(role=>role.avatar===id);
 if(slot>=0)return <span role="img" aria-label={botRoles[slot].name} className="animalPortrait rolePortrait" style={{backgroundPosition:(slot%4)*100/3+'% '+Math.floor(slot/4)*100+'%'}}/>;
 return <span role="img" aria-label={portraits[id]} className="animalPortrait" style={{backgroundPosition:(id%5)*25+'% '+Math.floor(id/5)*100+'%'}}/>;
}
