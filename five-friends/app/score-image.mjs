export function scoreArrows(rows,index,seat){
 const row=rows[index],previous=rows[index-1];
 let gain=row.gains?.[seat];
 if(gain==null && previous)gain=row.levels[seat]-previous.levels[seat];
 if(gain==null){
   // First deal grants the dealer a starting level before settlement.
   const positive=row.levels.filter(n=>n>0);
   const defendersWon=positive.length>=4;
   const winningGain=defendersWon?Math.max(...positive):Math.max(...positive)-1;
   gain=defendersWon&&row.levels[seat]===1?0:row.levels[seat]>0?winningGain:0;
 }
 return '↑'.repeat(Math.max(0,gain-1));
}
export function saveScoreImage(players,rows){
 const date=new Date(),day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
 const canvas=document.createElement('canvas'),width=950,height=150+Math.max(1,rows.length)*62;
 const scale=Math.min(2,16000/height,Math.sqrt(15000000/(width*height)));
 canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale);
 ctx.fillStyle='#173e35';ctx.fillRect(0,0,width,height);
 ctx.fillStyle='#fff8df';ctx.font='bold 30px sans-serif';ctx.fillText('五人升级 · 记分',24,48);
 ctx.font='22px sans-serif';ctx.textAlign='right';ctx.fillText(day,width-24,47);
 const col=(width-48)/players.length,x=i=>24+(i+.5)*col;
 ctx.textAlign='center';ctx.font='bold 24px sans-serif';
 players.forEach((p,i)=>ctx.fillText(p.name,x(i),105,col-12));
 ctx.fillStyle='#819a88';ctx.fillRect(24,120,width-48,2);
 rows.forEach((row,j)=>row.levels.forEach((n,i)=>{
   const y=161+j*62;
   ctx.fillStyle=n>26?'#ffd277':n>13?'#ff9292':'#fff8df';ctx.font='26px sans-serif';
   ctx.fillText(String(n?(n-1)%13+1:0),x(i),y);
   ctx.textAlign='left';ctx.font='17px sans-serif';ctx.fillText(scoreArrows(rows,j,i),x(i)+19,y-3,col/2-22);ctx.textAlign='center';
   if(row.names[i]!==players[i].name){ctx.font='16px sans-serif';ctx.fillText(row.names[i],x(i),y+21,col-10)}
 }));
 const a=document.createElement('a');a.download='五人升级记分-'+day+'.png';a.href=canvas.toDataURL('image/png');a.click();
}
