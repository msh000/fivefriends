import {roomRequest} from './game/rooms.mjs';
export function table(req,db){
  return roomRequest(req,{
    all:(sql,...args)=>db.prepare(sql).all(...args),
    get:(sql,...args)=>db.prepare(sql).get(...args),
    run:(sql,...args)=>db.prepare(sql).run(...args).changes,
  });
}
