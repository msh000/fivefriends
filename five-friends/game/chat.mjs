export const stickers=[
 {action:'slap',label:'拍桌子',src:'/chat-slap.gif',duration:1480},
 {action:'disbelief',label:'不堪入目',src:'/chat-disbelief.gif',duration:4000},
 {action:'surprise',label:'卧槽',src:'/chat-surprise.gif',duration:1650},
 {action:'thunder',label:'雷呢',src:'/chat-thunder.gif',duration:1640},
 {action:'confused',label:'什么鬼',src:'/chat-confused.jpg',duration:2500}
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
