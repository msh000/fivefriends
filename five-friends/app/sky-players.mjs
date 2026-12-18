import {botRoles} from '../game/bot-roles.mjs';

export const voyagers=['霁月','夜航','绯翎','曜辉','星澜','逐风','弦月','赤隼','薄荷','远帆'];

// A room shares seat IDs, not a theme. Never mutate the network or saved game.
export function skyView(game){
 if(!game?.players?.some(p=>p.bot))return game;
 const humans=game.players.filter(p=>!p.bot);
 const free=voyagers.map((_,i)=>i).filter(i=>!humans.some(p=>p.avatar===i||p.name===voyagers[i]));
 const roles=new Map(),used=new Set();
 const bots=game.players.filter(p=>p.bot).sort((a,b)=>a.avatar-b.avatar);
 for(const p of bots){
   const slot=botRoles.findIndex(r=>r.avatar===p.avatar);
   const index=(slot<0?0:slot)%free.length;
   const avatar=used.has(free[index])?free.find(id=>!used.has(id)):free[index];
   used.add(avatar);
   roles.set(p,{...p,avatar,name:voyagers[avatar]});
 }
 const players=game.players.map(p=>roles.get(p)??p);
 const scorebook=game.scorebook?.map(row=>({...row,names:row.names.map((name,i)=>
   game.players[i]?.bot&&game.players[i].name===name?players[i].name:name)}));
 return {...game,players,scorebook};
}
