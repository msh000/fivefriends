import {lane,value} from '../game/rules.mjs';

// After our play, the next lead is still unknown. Suggest an opening pattern
// until the new trick supplies the actual follow requirements.
export function pendingHintView(game){
 if(game.phase==='review'||game.trick.some(play=>play.i===game.i))
   return {...game,trick:[],parts:[],best:null};
 return game;
}

export function sortedPlay(cards,game){
 return cards.slice().sort((a,b)=>lane(a,game)-lane(b,game)||value(a,game)-value(b,game)||a-b);
}
