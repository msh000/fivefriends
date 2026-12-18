import {readSetting,writeSetting} from './client-storage.mjs';

let ctx,output,noise;
let enabled=readSetting('ftSound')!=='0';
const heard=new Set(),active=new Set();
const noop=()=>{};
export const soundEnabled=()=>enabled;

function silence(){for(const stop of [...active])stop()}
function unlock(){
 if(!enabled||document.hidden)return;
 try{
  if(!ctx){
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return;
   ctx=new Audio();output=ctx.createGain();output.gain.value=.46;
   const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-17;limiter.ratio.value=6;
   output.connect(limiter);limiter.connect(ctx.destination);
   noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.32),ctx.sampleRate);
   const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  }
  if(ctx.state!=='running')ctx.resume().catch(noop);
 }catch{ /* Audio is optional, including in restricted webviews. */ }
}
export function listenForSound(){
 const visibility=()=>{if(document.hidden)silence()};
 const gestures=['pointerdown','pointerup','keydown'];
 for(const type of gestures)document.addEventListener(type,unlock,true);
 document.addEventListener('visibilitychange',visibility);
 return ()=>{
  for(const type of gestures)document.removeEventListener(type,unlock,true);
  document.removeEventListener('visibilitychange',visibility);silence();
 };
}
export function setSound(on){
 enabled=on;writeSetting('ftSound',on?'1':'0');
 if(on)unlock();else silence();
}

// Schedule on the audio clock so a late animation frame cannot shift the impact.
export function playCue(kind,delay=0,id){
 if(id){
  if(heard.has(id))return noop;
  heard.add(id);if(heard.size>128)heard.delete(heard.values().next().value);
 }
 if(!enabled||!ctx||ctx.state!=='running'||document.hidden)return noop;
 const voices=new Set();
 const stop=()=>{for(const source of voices)source.stop();active.delete(stop)};
 try{
  if(active.size>=5)active.values().next().value();
  const start=ctx.currentTime+.006;
  function note(time,freq,end,length,volume,type='sine'){
   const t=start+time,gain=ctx.createGain(),noisy=type==='noise';
   const src=noisy?ctx.createBufferSource():ctx.createOscillator();
   const timbre=noisy?ctx.createBiquadFilter():src;
   if(noisy){src.buffer=noise;timbre.type='bandpass';timbre.Q.value=.82;src.connect(timbre)}else src.type=type;
   timbre.frequency.setValueAtTime(freq,t);timbre.frequency.exponentialRampToValueAtTime(end,t+length);
   gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(volume,t+.005);
   gain.gain.exponentialRampToValueAtTime(.0001,t+length);
   timbre.connect(gain);gain.connect(output);voices.add(src);
   src.onended=()=>{voices.delete(src);if(!voices.size)active.delete(stop)};
   src.start(t);src.stop(t+length+.01);
  }
  if(kind==='flower'){
   if(delay){note(0,527,660,.32,.14);note(.09,784,880,.34,.09);note(.03,700,3200,.29,.06,'noise')}
   for(const [i,f] of [1046.5,1318.5,1568,2093].entries()){
    note(delay+i*.066,f,f,.56,.14-i*.019);note(delay+i*.066,f*2.01,f*2,.19,.032);
   }
  }else if(kind==='poop'){
   if(delay){note(0,560,165,.44,.14,'triangle');note(.025,1600,450,.21,.14,'noise')}
   note(delay,245,48,.24,.52);note(delay,860,180,.19,.34,'noise');
   note(delay+.054,460,98,.16,.2,'triangle');note(delay+.145,180,360,.105,.12);
  }else if(kind==='ruff'||kind==='counter'){
   note(0,2400,1100,.055,.115,'noise');note(.1,3200,340,.2,.46,'noise');
   note(.1,187,45,.19,.39,'triangle');note(delay,1500,390,.145,.3,'noise');
   note(delay,1180,935,.25,.135);note(delay+.006,2220,2010,.15,.05);
   if(kind==='counter'){note(delay+.082,2400,700,.2,.29,'noise');note(delay+.085,1690,1420,.36,.11)}
  }
  if(voices.size)active.add(stop);
  return stop;
 }catch{stop();return noop}
}
