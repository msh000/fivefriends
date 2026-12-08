export function giftLeaderSeats(players,kind){
  const counts=players.map(player=>player.bot||player.vacant?0:player[kind]||0);
  const highest=Math.max(0,...counts);
  return highest?counts.flatMap((count,seat)=>count===highest?[seat]:[]):[];
}
