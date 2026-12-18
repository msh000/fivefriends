export const reactions=[
 ['stare','看傻了',3300],['sleep','不玩了',2900],['husky','躺平',3600],['coffee','看戏',3600],
 ['blackcat','你确定？',3540],['paw','又是你',4800],['blep','略略略',4800],['dance','起飞',4140],
 ['clap','好牌！',4200],['giggle','憋不住了',4000],['facepalm','没眼看',4480],['cringe','救命',4300],
 ['sweat','汗流浃背',3810],['eyes','盯着你',3060],['win','拿下',3990],['wow','还能这样',4900]
].map(([id,label,duration],i)=>({action:'meme-'+id,label,duration,category:i<8?'动物':'真人',src:'/local-reactions/'+id+'.gif'}));
export const stickers=[
 {action:'slap',label:'拍桌子',src:'/chat-slap.gif',duration:1480},
 {action:'disbelief',label:'不堪入目',src:'/chat-disbelief.gif',duration:4000},
 {action:'surprise',label:'卧槽',src:'/chat-surprise.gif',duration:1650},
 {action:'thunder',label:'雷呢',src:'/chat-thunder.gif',duration:1640},
 {action:'confused',label:'什么鬼',src:'/chat-confused.jpg',duration:2500},
 ...reactions
];
export const isSticker=action=>stickers.some(item=>item.action===action);
export function addChat(g,name,text){
 const message=typeof text==='string'?text.trim():'';
 if(!message||message.length>200)throw Error('请输入 1 至 200 字');
 (g.chat??=[]).push({name,text:message});
}

export function tableMessage(g,seat,name,action){
 const at=Date.now();
 const sticker=isSticker(action?.type);
 if(!sticker)addChat(g,name,action?.text);
 const bubble={at,name,...(sticker?{sticker:action.type}:{text:action.text.trim()})};
 (g.bubbles??={})[seat]=bubble;
}
