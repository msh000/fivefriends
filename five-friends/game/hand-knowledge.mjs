// For a uniform tractor, failure to meet a compulsory full-length structure
// excludes this many consecutive ranks (or more) of the requested multiplicity.
import {lane,value} from './rules.mjs';

export function violatesRun(memory,seat,s,sequence){
 for(const [width,length] of Object.entries(memory?.runsMissing?.[seat]?.[s]??{})){
   let run=0;
   for(const n of sequence){
     run=n>=Number(width)?run+1:0;
     if(run>=length)return true;
   }
 }
 return false;
}

// An upper bound: a possible cover need not actually be in this seat's hand.
// Include the game's higher-width substitutions, e.g. a quad over two pairs.
export function possibleCover(caps,part,minKey,memory,seat,s){
 const length=part.len,width=part.width;
 const target=part.n.slice().sort().join();
 function search(key,seq,remaining,maxWidth,highKey){
   if(!remaining){
     const ceiling=memory?.ceilings?.[seat]?.[s+'/'+coverShape(part)];
     if(ceiling&&(maxWidth>ceiling.w||(maxWidth===ceiling.w&&highKey>ceiling.k)))return false;
     return (maxWidth>width || (maxWidth===width && highKey>minKey && seq.slice().sort().join()===target)) &&
     !violatesRun(memory,seat,s,seq);
   }
   if(key>=caps.length)return false;
   for(let n=1;n<=Math.min(5,remaining,caps[key]);n++){
     if(seq.length && !(n===seq[0] || ([2,4].includes(n)&&[2,4].includes(seq[0]))))continue;
     if(n===1 && length!==1)continue;
     if(search(key+1,[...seq,n],remaining-n,Math.max(n,maxWidth),n>=maxWidth?key:highKey))return true;
   }
   return false;
 }
 for(let key=0;key<caps.length;key++)if(search(key,[],length,0,-1))return true;
 return false;
}

export function rankCaps(g,seat,s,available){
 const caps=Array(16).fill(0);
 if(g.observed?.voids?.[seat]&(1<<s))return caps;
 for(let c=0;c<54;c++)if(lane(c,g)===s){
   const cap=Math.min(available(c),g.observed?.limits?.[seat]?.[c]??5,
     (g.observed?.noPairs?.[seat]&(1<<s))?1:5);
   const key=value(c,g);caps[key]=Math.max(caps[key],cap);
 }
 return caps;
}

// Behavioural reads are reversible; only compulsory follows enter the public void notes.
export function inferredTable(g,viewer){
 const m=g.observed;
 if(!m?.reads)return g;
 const voids=[...(m.voids??[])],limits={...m.limits},ceilings={};
 for(const [j,r] of Object.entries(m.reads)){
   if(+j===viewer)continue;
   voids[j]=(voids[j]||0)|(r.voids||0);
   limits[j]={...limits[j]};
   for(const [c,cap] of Object.entries(r.missing))limits[j][c]=Math.min(limits[j][c]??5,cap);
   ceilings[j]=r.ceilings;
 }
 return {...g,observed:{...m,reads:undefined,voids,limits,ceilings}};
}
export function coverShape(part){return [...part.n].sort().join(',')}
