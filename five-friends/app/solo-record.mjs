import {faces,label,points,remove,suits} from '../game/rules.mjs';
import {variants,selectedVariants} from '../game/solo-variants.mjs';

const cards=list=>list.map(label).join(' ')||'无';
const blocks=groups=>groups.map(cards).join(' ＋ ');
const hand=list=>cards([...list].sort((a,b)=>Math.floor(a/13)-Math.floor(b/13)||b-a));

export function buildSoloRecord(g,version,now=new Date()){
  const plays=g.soloPlays??[];
  const names=g.players.map((p,i)=>`${i+1}号位 ${p.name}`);
  const modes=selectedVariants(g).map(key=>variants[key]);
  const phaseNames={draw:'摸牌',bid:'亮主',bury:'埋底',call:'叫朋友',play:'出牌',review:'收牌',done:'已结算'};
  const pad=n=>String(n).padStart(2,'0');
  const stamp=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const lines=['五人升级 · 单人练牌牌谱',`第 ${g.round} 局 · ${phaseNames[g.phase]} · ${modes.join('＋')||variants.normal}`,
    '导出时间 '+stamp.replace('_',' '),...(version?['游戏版本 '+version]:[]),
    '座次 '+names.join(' / '),`打 ${faces[g.level]} · 主花色 ${suits[g.trump]??'未定'} · 庄家 ${g.round===1&&['draw','bid'].includes(g.phase)?'待定':names[g.dealer]}`,
    `朋友牌 ${g.call>=0?label(g.call):'未定'} · 朋友 ${names[g.friend]??'尚未确定'}`];
  if(g.phase==='call'||g.call>=0)lines.push('埋底 '+cards(g.kitty));
  const missing=(g.playedOrder?.length??0)-plays.reduce((n,p)=>n+p.cards.length,0);
  if(missing>0)lines.push('旧存档已有 '+missing+' 张牌打出，仅保留出牌先后，未记录座位和分轮。',cards(g.playedOrder.slice(0,missing)));
  const hands=g.hands.map(h=>h.slice());
  for(const p of plays)hands[p.seat].push(...p.cards);
  lines.push('',plays.length?'逐手记录开始时的各家手牌':'导出时的各家手牌');
  hands.forEach((h,i)=>lines.push(names[i]+'　'+hand(h)));
  lines.push('','逐次出牌');
  let trick=0,trickPoints=0,fullTrick=false;
  for(const [index,p] of plays.entries()){
    if(!index||p.position===0){
      trick++;trickPoints=0;fullTrick=p.position===0;
      lines.push('',(missing>0?'续记第 ':'第 ')+trick+' 墩');
    }
    const who=names[p.seat]+(p.managed?'（托管）':'');
    lines.push(`第 ${p.position+1} 手　${who}　${p.groups?blocks(p.groups):cards(p.cards)}`);
    if(p.attempt)lines.push('　甩牌失败，原选 '+blocks(p.attempt)+'，扣 '+p.penalty+' 分');
    if(p.revealed)lines.push('　认朋友');
    lines.push('　出牌前手牌 '+hand(hands[p.seat]));
    hands[p.seat]=remove(hands[p.seat],p.cards);
    trickPoints+=p.cards.reduce((n,c)=>n+points(c),0);
    if(p.position===4){
      const score=fullTrick?'，收 '+trickPoints+' 分':'';
      lines.push('　本墩最大 '+names[p.winningSeat]+score);
    }
  }
  if(!plays.length)lines.push(missing?'暂无逐手记录':'本局尚未出牌');
  if(g.result)lines.push('',(g.result.early?'提前结算':'本局结算')+' · 闲家 '+g.result.score+' 分');
  return {filename:'五人升级-第'+g.round+'局-'+stamp+'.txt',text:lines.join('\r\n')+'\r\n'};
}

export function downloadSoloRecord(record){
  const url=URL.createObjectURL(new Blob(['\uFEFF',record.text],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download=record.filename;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

export function isFifthReplayTap(taps,now){
  while(taps.length&&now-taps[0]>2000)taps.shift();
  taps.push(now);
  if(taps.length<5)return false;
  taps.length=0;
  return true;
}
