import {lane} from '../game/rules.mjs';
const faceOf=card=>card.c??card;

// The hand is sorted by lane, strength and exact face. Never cut a run of copies.
function pack(groups,capacity){
  const rows=[];
  for(const group of groups){
    if(!rows.length||rows.at(-1).length+group.length>capacity)rows.push([]);
    rows.at(-1).push(...group);
  }
  return rows;
}

export function handLayout(cards,width,illustrated=false,care=false,previous=[],grouped=false){
  if(!cards.length)return [];
  const groups=[];
  for(const card of cards){
    if(!groups.length||faceOf(groups.at(-1)[0])!==faceOf(card))groups.push([]);
    groups.at(-1).push(card);
  }
  // Keep natural spacing while picking up the kitty. Only tighten when a
  // standard hand would otherwise exceed the limit, including uneven runs.
  const space=Math.max(1,Math.floor(width)-6);
  const full=care?31:illustrated?58:Math.min(64,Math.max(50,space/8));
  const pitch=care?28:22;
  const limit=grouped||cards.length>53?Infinity:care?4:3;
  let capacity=Math.max(1,1+Math.floor((space-full)/pitch),...groups.map(g=>g.length));
  let packed=pack(groups,capacity);
  while(packed.length>limit)packed=pack(groups,++capacity);

  // During compact play, keep the pitch while filling every gap in sequence.
  // Recompute spacing when an entire row can disappear or the hand grows.
  if(!grouped&&previous.length===packed.length&&
     cards.length<=previous.reduce((n,row)=>n+row.cards.length,0)){
    const {cardWidth,step}=previous[0];
    const slots=1+Math.floor((space-cardWidth)/step);
    if(slots>=capacity){
      const filled=pack(groups,slots);
      if(filled.length===packed.length)return filled.map(cards=>({cards,cardWidth,step}));
    }
  }
  // Each suit is packed independently at its natural pitch, with no empty slots reserved.
  const down=n=>Math.floor(n*64)/64;
  const corner=illustrated ? .34 : .25;
  const fits=full+pitch*(capacity-1)<=space;
  const step=fits?pitch:down(care?Math.max(1,space-3)/capacity:space/(capacity-1+1/corner));
  const cardWidth=care?step+3:down(Math.min(full,space-step*(capacity-1)));
  return packed.map(cards=>({cards,cardWidth,step}));
}

export function copies(cards){const seen={};return cards.map(c=>{let n=seen[c]||0;seen[c]=n+1;return {c,id:c+'-'+n}})}

export function handLanes(trump){
 const sides=[0,1,2,3];
 if(trump==null || trump<0)return [4,...sides];
 return [4,...sides.slice(trump+1),...sides.slice(0,trump)];
}

// Keep selection in the parent hand; folding only changes the drag hit list.
export function handGroups(cards,game,selected,folded){
  const chosen=new Set(selected);
  return handLanes(game.trump).map(id=>{
    const items=cards.filter(card=>lane(card.c,game)===id);
    return {id,items,collapsed:folded.has(id),picked:items.filter(card=>chosen.has(card.id)).length};
  }).filter(group=>group.items.length);
}
