// Split near the middle and interleave individual cards from the two halves.
function riffle(deck,random){
 const center=Math.floor(deck.length/2);
 const cut=center+random(41)-20;
 let left=0,right=cut;
 const result=[];
 while(left<cut && right<deck.length){
   const fromLeft=random(cut-left+deck.length-right)<cut-left;
   result.push(fromLeft?deck[left++]:deck[right++]);
 }
 return result.concat(deck.slice(left,cut),deck.slice(right));
}

export function nextDeck(played,kitty,random){
 if([5,10].includes(kitty?.length) && played?.length===270-kitty.length){
   let deck=played.concat(kitty);
   const copies=Array(54).fill(0);
   if(deck.every(c=>Number.isInteger(c)&&c>=0&&c<54&&++copies[c]<=5)){
     let cuts=2+random(2),riffles=1+random(2);
     while(cuts+riffles){
       if(random(cuts+riffles)<cuts){
         const cut=1+random(deck.length-1);
         deck=deck.slice(cut).concat(deck.slice(0,cut));cuts--;
       }else{
         deck=riffle(deck,random);riffles--;
       }
     }
     return deck;
   }
 }
 const deck=Array.from({length:270},(_,i)=>i%54);
 for(let i=deck.length-1;i>0;i--){
   const j=random(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];
 }
 return deck;
}

export function drawPiles(deck,dealer,kittySize=5){
 const stock=Array.from({length:5},()=>[]);
 let seat=dealer;
 for(const card of deck.slice(0,-kittySize)){
   stock[seat].push(card);seat=(seat+4)%5;
 }
 return stock;
}
