import {useContext} from 'react';
import {Appearance} from './card-picture.jsx';

const signs={
 solo:'M12 1 15 9 23 12 15 15 12 23 9 15 1 12 9 9Z M12 8 14 12 12 16 10 12Z',
 create:'M3 20V9L12 2 21 9V20H3ZM12 9V17M8 13H16',
 join:'M13 3H21V21H13M3 12H16M11 7 16 12 11 17',
 speed:'M3 5 11 12 3 19 M12 5 20 12 12 19',
 notes:'M12 6Q7 2 2 4V18Q7 16 12 20Q17 16 22 18V4Q17 2 12 6V20M6 8 9 9M15 9 18 8',
 menu:'M12 2 16 6 12 10 8 6ZM6 8 10 12 6 16 2 12ZM18 8 22 12 18 16 14 12ZM12 14 16 18 12 22 8 18Z',
 close:'M5 5 19 19M19 5 5 19',
 hint:'M9 17C9 14 5 14 5 9A7 7 0 0 1 19 9C19 14 15 14 15 17ZM10 21H14M12 7V12M9.5 9.5H14.5',
 clear:'M5 8H19M9 8V5H15V8M7 8 8 20H16L17 8M10.5 11V16M13.5 11V16',
 play:'M6 19V5L20 12Z',
 chat:'M4 4H20Q22 4 22 6V16Q22 18 20 18H11L5 22V18Q2 18 2 16V6Q2 4 4 4ZM7 9H17M7 13H13',
 trophy:'M6 3H18V8Q18 15 12 16Q6 15 6 8ZM6 6H2Q2 12 7 12M18 6H22Q22 12 17 12M12 16V21M7 21H17',
 pen:'M4 16 17 3 21 7 8 20 3 21ZM14 6 18 10M13 20H21',
 crown:'M2 6 8 11 12 3 16 11 22 6 19 18H5ZM6 21H18'
};
export function SkyIcon({name}){
 const [theme]=useContext(Appearance);
 if(theme!=='cream')return null;
 return <svg className="skyIcon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={signs[name]}/></svg>;
}

export function SkyCrest(){
 const [theme]=useContext(Appearance);
 if(theme!=='cream')return null;
 return <svg className="skyCrest" viewBox="0 0 360 100" fill="none" aria-hidden="true">
  <defs>
   <linearGradient id="sunGold" x2="0" y2="1"><stop stopColor="#ffffed"/><stop offset=".44" stopColor="#fad99a"/><stop offset=".7" stopColor="#ba813c"/><stop offset="1" stopColor="#fff1ba"/></linearGradient>
   <linearGradient id="skyIce" x2=".7" y2="1"><stop stopColor="#fff"/><stop offset=".38" stopColor="#83f7ff"/><stop offset="1" stopColor="#1873b9"/></linearGradient>
   <g id="wing"><path fill="url(#sunGold)" d="M140 45Q111 40 86 32L26 23Q49 39 74 40L133 51Q108 42 71 35Q57 32 50 29L115 41Z M137 56L63 42Q83 55 111 56L88 55Q114 66 142 61Z"/>
   <path stroke="#fff0bd" d="M37 38Q79 62 137 66M113 70 147 71M74 24 141 37"/>
   <path fill="#fff2c9" d="M19 17 22 23 19 29 16 23ZM98 63 101 68 98 73 95 68ZM129 27 131 31 135 33 131 35 129 39 127 35 123 33 127 31Z"/></g>
  </defs>
  <use href="#wing"/><use href="#wing" transform="translate(360 0) scale(-1 1)"/>
  <g transform="translate(180 49)">
   <circle r="39" fill="#163e6855" stroke="url(#sunGold)" strokeWidth="2"/><circle r="34" stroke="#fff3cf" strokeDasharray="1 4.34" strokeWidth="3"/>
   <ellipse rx="55" ry="15" transform="rotate(-19)" stroke="#ffe5ab"/><ellipse rx="46" ry="16" transform="rotate(42)" stroke="#f4faff" opacity=".75"/>
   <path d="M0 -48 8 -9 41 0 8 8 0 49 -8 8 -41 0 -8 -9Z" fill="url(#sunGold)" stroke="#fff9db"/>
   <path d="M0 -32 13 0 0 32 -13 0Z" fill="#133862" stroke="#ffebb4" strokeWidth="2"/><path d="M0 -22 8 0 0 22 -8 0Z" fill="url(#skyIce)"/><path d="M0 -22V0H-8ZM0 0V22L8 0Z" fill="#fff" opacity=".58"/>
  </g>
 </svg>;
}

export function RoundTitle({game:g,name}){
 const [theme]=useContext(Appearance),r=g.result;
 const winners=r.winners.map(name).join('、'),next=name(r.nd),verb=r.winners.length>1?'各升':'升';
 if(theme!=='cream')return <h2 className="roundSummary">闲家 {r.score} 分 · {winners}{verb} {r.up} 级 · 下局庄家：{next}</h2>;
 return <div className="skyResult">
  <h2><SkyIcon name="trophy"/>第 {g.round} 局结算</h2>
  <div className="skyTotals"><div>闲家得分<strong>{r.score}</strong></div><div>下局庄家<strong>{next}</strong></div></div>
  <p>{winners} <b>{verb} {r.up} 级</b></p>
 </div>;
}
