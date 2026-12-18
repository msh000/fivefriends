'use client';
import {createContext,useContext,useEffect,useState} from 'react';
import {faces,suits,label} from '../game/rules.mjs';
import {deckUrl} from './card-art.mjs';

const DeckImage=createContext('');
export const Appearance=createContext(['classic']);
const pipPaths=[
 'M50 2C37 24 5 39 5 61C5 85 32 91 46 72Q44 87 33 98H67Q56 87 54 72C68 91 95 85 95 61C95 39 63 24 50 2Z',
 'M50 96C41 80 3 56 3 30C3 4 35 -6 50 20C65 -6 97 4 97 30C97 56 59 80 50 96Z',
 'M40 46A24 24 0 1 1 60 46A24 24 0 1 1 54 75Q56 89 67 98H33Q44 89 46 75A24 24 0 1 1 40 46Z',
 'M50 1Q67 30 93 50Q67 70 50 99Q33 70 7 50Q33 30 50 1Z'
];
// Optical 28 x 42 cell: fixed outlines avoid font/emoji substitutions at small sizes.
const careRanks={
 '2':'M8.6 7C9.8 1.6 19.6 1.9 19.4 7.5C19.3 10.9 12.8 13.2 8.5 18H20',
 '3':'M8.6 5Q11.2 2.4 16.1 3.4C21 4.6 20.3 10 14 10.2C21.8 10.3 21.4 17.7 15 18.1Q10.7 18.5 8.2 15.8',
 '4':'M17.1 18V3.5H15L7 13.6H21',
 '5':'M19 3.6H9.8L9 10Q13 8.1 16.6 9.5C22.1 11.5 19.9 18.4 14 18.2Q10.6 18.2 8.2 16',
 '6':'M18.6 4.3C11.8 .7 7.7 6.7 8.3 13C8.8 19.9 19.6 19.9 19.6 13.6C19.6 8 11.4 7.7 8.5 12.2',
 '7':'M8 3.7H20L11.4 18',
 '8':'M14 10.3C6.9 10.3 7 3.2 14 3.2S21.1 10.3 14 10.3C6.2 10.3 6 18.2 14 18.2S21.8 10.3 14 10.3Z',
 '9':'M9.5 17.2C16.3 20.6 20.4 14.8 19.7 8.2C19.1 1.3 8.4 1.5 8.4 7.7C8.4 13.4 16.7 13.7 19.5 9.3',
 '10':'M3.4 6L7.5 3.5V18M4.4 18H10.1M18.5 3.3C11.9 3.3 11.9 18.2 18.5 18.2S25.1 3.3 18.5 3.3Z',
 J:'M11.3 3.5H20.6M17.9 3.5V13C17.9 19.6 9.1 19.6 8 14.4',
 Q:'M14 3.1C5.2 3.1 5.2 17.8 14 17.8S22.8 3.1 14 3.1ZM15.7 13.6L20.8 19',
 K:'M8.6 3.4V18M19.5 3.4L8.8 12.4M14 8.6L20 18',
 A:'M7.2 18L13.4 3.5H14.6L20.8 18M9.9 13H18.1'
};
function CareArt({c,red}){
 const rank=faces[c%13];
 return <span aria-hidden="true" className={'careFace'+(red?' red':'')}>
  <svg viewBox="0 0 28 42" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
   {c>=52?<g strokeWidth="2.65">
    <path d={red?'M6 8H22M14 3C14 11 12 15 6 19M14 8Q16 15 22 19':'M14 3V17Q14 19 10.7 18M8.6 7.5Q8 12 5.7 15M19 7.5L22.2 15'}/>
    <path d="M6.5 23.5H21.5M7.6 30.5H20.4M5.5 38H22.5M14 23.5V38"/>
   </g>:<>
    <path d={careRanks[rank]} strokeWidth={rank==='10'?2.95:3.25}/>
    <path d={pipPaths[Math.floor(c/13)]} transform="translate(5.2 21.9) scale(.176)" stroke="none" fill="currentColor"/>
   </>}
  </svg>
 </span>
}
// Normalize each outline including its round stroke caps to y=9…55.
// Georgia uses old-style numerals: even at the same font size 7 and 9 descend.
const rankBounds={
 '2':[3.12,18],'3':[3.124,18.15],'4':[3.5,18],'5':[3.6,18.202],
 '6':[3.218,18.255],'7':[3.7,18],'8':[3.2,18.2],'9':[3.04,18.202],
 '10':[3.3,18.2],J:[3.5,18.14],Q:[3.1,19],K:[3.4,18],A:[3.5,18]
};
function PrintedRank({value}){
 const [top,bottom]=rankBounds[value];
 const weight=value==='10'?3:3.55;
 const scaleY=46/(bottom-top+weight);
 const scaleX=value==='10'?2.52:2.78;
 return <path d={careRanks[value]} fill="none" stroke="currentColor" strokeWidth={weight}
   strokeLinecap="round" strokeLinejoin="round"
   transform={`translate(34 32) scale(${scaleX} ${scaleY}) translate(-14 ${-(top+bottom)/2})`}/>;
}
function BookArt({c}){
 const suit=Math.floor(c/13),rank=c%13,joker=c>=52,court=rank>=9&&rank<=11;
 const hero=joker?(c===53?0:7):[[1,4,9],[2,6,3],[5,8,1],[7,0,5]][suit][rank-9];
 const corner=<g>{joker?<text x="34" y="55" textAnchor="middle" fontFamily="Georgia,serif" fontWeight="bold" fontSize="62" textLength="54" lengthAdjust="spacingAndGlyphs">{c===53?'大':'小'}</text>:<PrintedRank value={faces[rank]}/>}
 {joker?<text x="34" y="110" fontSize="54" textAnchor="middle" fontWeight="bold">王</text>:<path transform="translate(8 64) scale(.52)" d={pipPaths[suit]}/>}</g>;
 return <span aria-hidden="true" className={'bookPrint'+((joker?c===53:suit%2)?' vermilion':'')}>
  <svg viewBox="0 0 200 288" fill="currentColor">
   <g stroke="#b89551" fill="none" strokeWidth="2" opacity=".75">
    <path d="M75 12H161L188 39V161M125 276H39L12 249V127M166 10L190 34M10 254L34 278"/>
    <path d="M100 76L151 144L100 212L49 144Z" opacity=".6"/>
    <circle cx="100" cy="144" r="45" strokeDasharray="3 6"/>
   </g>
   {corner}<g transform="rotate(180 100 144)">{corner}</g>
   {court||joker?<path d="M100 28L106 49L121 56L106 61L100 82L94 61L79 56L94 49Z" fill="#b48b42"/>:<path d={pipPaths[suit]} transform="translate(67 111) scale(.66)"/>}
  </svg>
  {(court||joker)&&<span className="bookCourt" style={{backgroundPosition:(hero%5)*25+'% '+Math.floor(hero/5)*100+'%'}}/>}
 </span>
}
export function DeckProvider({children}){
 const [image,setImage]=useState('');
 useEffect(()=>{
   const controller=new AbortController();
   let timer,objectUrl='',attempt=0,busy=false;
   async function load(){
     if(busy || objectUrl || controller.signal.aborted)return;
     busy=true;clearTimeout(timer);
     let candidate='';
     try{
       const response=await fetch(deckUrl,{signal:controller.signal,cache:attempt?'reload':'default'});
       if(!response.ok)throw Error('deck unavailable');
       candidate=URL.createObjectURL(await response.blob());
       const img=new Image();img.src=candidate;await img.decode();
       if(controller.signal.aborted)return;
       objectUrl=candidate;setImage(objectUrl);
     }catch{
       if(!controller.signal.aborted)timer=setTimeout(load,Math.min(60000,1500*2**Math.min(attempt++,6)));
     }finally{
       if(candidate && candidate!==objectUrl)URL.revokeObjectURL(candidate);
       busy=false;
     }
   }
   load();window.addEventListener('online',load);
   return ()=>{controller.abort();clearTimeout(timer);window.removeEventListener('online',load);if(objectUrl)URL.revokeObjectURL(objectUrl)};
 },[]);
 return <DeckImage.Provider value={image}>{children}</DeckImage.Provider>;
}
export function Card({c,tableCorner=false}){
 const [theme]=useContext(Appearance);
 const image=useContext(DeckImage),suit=Math.floor(c/13),joker=c>=52;
 const red=joker?c===53:suit%2===1;
 const style=image?{backgroundImage:'url('+image+')',backgroundPosition:(c%9*100/8)+'% '+(Math.floor(c/9)*100/5)+'%'}:undefined;
 return <span className={"face cardPicture"+(image&&!joker?" hasPip":"")} role="img" aria-label={label(c)} style={style}>
    <CareArt c={c} red={red}/>
    {theme==='cream'&&<BookArt c={c}/>}
    {tableCorner&&!joker&&<svg className="tableCorner" aria-hidden="true" viewBox="0 0 200 288" fill={red?'#b52335':'#172629'}>
     <path d="M0 0h67v41H44v42H0z" fill="#fffdf6"/>
     <text x="7" y="37" fontSize="40" fontWeight="bold">{faces[c%13]}</text>
     <text x="6" y="79" fontSize="43">{suits[suit]}</text>
   </svg>}
   {!image&&<svg viewBox="0 0 200 288" aria-hidden="true" fill={red?'#b52335':'#172629'}>
     <rect width="200" height="288" rx="10" fill="#fffdf6"/>
     <text x="7" y="39" fontSize={joker?24:41} fontWeight="bold">{joker?(red?'大王':'小王'):faces[c%13]}</text>
     <text x="8" y="74" fontSize="38">{joker?'★':suits[suit]}</text>
     <text x="100" y="184" textAnchor="middle" fontSize="92">{joker?'★':suits[suit]}</text>
   </svg>}
 </span>;
}
