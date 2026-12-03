import {train} from '../game/training-loop.mjs';
self.onmessage=({data})=>{
 try{train(data.start,data.seed,event=>self.postMessage(event))}
 catch(error){self.postMessage({stage:'失败',message:String(error.message)})}
};
