import {beats,strength,whole} from '../game/rules.mjs';

// Only animate new changes of lead. A restored game or a replay is a baseline.
export function ruffFrame(g,plays,winner,remaining,replay){
 if(replay||!['play','review'].includes(g.phase))return null;
 return {key:[g.code,g.round,g.i,remaining].join(':'),winner,
   seq:plays.map(p=>p.i+':'+p.cards.join(','))};
}

export function newRuff(previous,frame,g,plays,ruffs){
 if(!previous||!frame||!ruffs.size||previous.key!==frame.key||
    previous.seq.length>=frame.seq.length||previous.seq.some((v,i)=>frame.seq[i]!==v))return null;
 const start=previous.seq.length;
 // Use the authoritative winners directly for consecutive updates.
 if(start && plays.length===start+1){
   const from=plays[start].i,to=previous.winner;
   return from===frame.winner&&from!==to&&ruffs.has(from)&&Number.isInteger(to)
     ?{from,to,counter:ruffs.has(to)}:null;
 }
 // A network snapshot can contain several plays. Show the latest effective hit.
 const first=plays[0];
 const parts=g.parts?.length?g.parts:(first.groups||[first.cards]).map(cards=>whole(cards,g));
 if(parts.some(p=>!p))return null;
 let to=first.i,best=strength(first.cards,parts,g),event=null;
 for(let j=1;j<plays.length;j++){
   const {cards,i:from}=plays[j],q=strength(cards,parts,g);
   if(!beats(q,best))continue;
   if(j>=start&&ruffs.has(from))event={from,to,counter:ruffs.has(to)};
   best=q;to=from;
 }
 return event?.from===frame.winner?event:null;
}
