// Reserve room for the last, fully exposed card in each row.
export function handLayout(cards, width, illustrated=false, care=false) {
  if (!cards.length) return [];
  if(care){
    // 3px padding on both sides, plus the exposed edge of the last card.
    const space=Math.max(1,width-9);
    const capacity=Math.max(1,Math.floor(space/28));
    const count=Math.min(3,Math.ceil(cards.length/capacity));
    const step=Math.min(28,Math.floor(space*64/Math.ceil(cards.length/count))/64);
    const rows=[];
    for(let start=0;start<cards.length;){
      const size=Math.ceil((cards.length-start)/(count-rows.length));
      rows.push({cards:cards.slice(start,start+size),cardWidth:step+3,step});
      start+=size;
    }
    return rows;
  }
  const usable = Math.max(1, width - 6);
  if(illustrated){
    const capacity=Math.max(1,1+Math.floor((usable-46)/17));
    const count=Math.min(3,Math.ceil(cards.length/capacity));
    const perRow=Math.ceil(cards.length/count);
    const cardWidth=Math.min(58,usable/(1+.34*(perRow-1)));
    const step=Math.min(cardWidth*.68,(usable-cardWidth)/Math.max(1,perRow-1));
    return Array.from({length:count},(_,i)=>({cards:cards.slice(i*perRow,(i+1)*perRow),cardWidth,step}));
  }
  const fullSize = Math.min(64, Math.max(50, usable / 8));
  const oneRow = fullSize + (cards.length - 1) * 15 <= usable;
  const perRow = oneRow ? cards.length : Math.ceil(cards.length / 2);
  const cardWidth = Math.max(36, Math.min(fullSize, usable / (1 + 0.24 * (perRow - 1))));
  const step = Math.max(cardWidth * 0.24, Math.min(22, (usable - cardWidth) / Math.max(1, perRow - 1)));
  const rows = [];
  for (let start = 0; start < cards.length; start += perRow) {
    rows.push({cards:cards.slice(start, start+perRow), cardWidth, step});
  }
  return rows;
}

export function copies(cards){const seen={};return cards.map(c=>{let n=seen[c]||0;seen[c]=n+1;return {c,id:c+'-'+n}})}

export function handLanes(trump){
 const sides=[0,1,2,3];
 if(trump==null || trump<0)return [4,...sides];
 return [4,...sides.slice(trump+1),...sides.slice(0,trump)];
}
