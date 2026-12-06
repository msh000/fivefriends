// Row-major order of the approved portrait sheet. Human portraits occupy IDs 0–9.
const firstBotAvatar=10;
export const botRoles=['许文强','丁蟹','项少龙','刘醒','Sam哥','Captain Cool','爆Seed','Laughing']
  .map((name,index)=>({name,avatar:firstBotAvatar+index}));

export function drawBotRole(players){
  const available=botRoles.filter(role=>!players.some(p=>p.avatar===role.avatar||p.name===role.name));
  return {...available[Math.floor(Math.random()*available.length)],bot:true};
}

export function fillBotSeats(players){
  while(players.length<5)players.push(drawBotRole(players));
}

export function upgradeBotRoles(players){
  let changed=false;
  for(const p of players){
    if(!p.bot||botRoles.some(role=>role.avatar===p.avatar&&role.name===p.name))continue;
    Object.assign(p,drawBotRole(players));
    changed=true;
  }
  return changed;
}
