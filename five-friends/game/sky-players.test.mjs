import test from 'node:test';
import assert from 'node:assert/strict';
import {skyView,voyagers} from '../app/sky-players.mjs';
import {botRoles} from './bot-roles.mjs';
const bot=i=>({...botRoles[i],bot:true});

test('云海好友房同步映射电脑头像、名字和记分，保留真人和服务器原值',()=>{
 const players=[{name:'我',avatar:0,managed:true},bot(4),bot(0),bot(2),bot(5)];
 const room={code:'1234',players,scorebook:[{names:players.map(p=>p.name)}]};
 const original=structuredClone(room),view=skyView(room);
 assert.deepEqual(room,original);
 assert.equal(view.players[0],players[0]);
 assert.equal(new Set(view.players.map(p=>p.avatar)).size,5);
 for(const p of view.players.slice(1))assert.equal(p.name,voyagers[p.avatar]);
 assert.deepEqual(view.scorebook[0].names,view.players.map(p=>p.name));
 assert.deepEqual(skyView({...room,i:2}).players,view.players);
 const rerolled=skyView({...room,players:[players[0],bot(6),...players.slice(2)]});
 assert.notEqual(rerolled.players[1].name,view.players[1].name);
 assert.deepEqual(rerolled.players.slice(2),view.players.slice(2));
});
test('不改真人自定义昵称，电脑避开撞名和撞头像',()=>{
 const players=[{name:'霁月',avatar:1},{name:'许文强',avatar:2},bot(1),bot(2),bot(3)];
 const view=skyView({players});
 assert.deepEqual(view.players.slice(0,2),players.slice(0,2));
 assert.equal(new Set(view.players.map(p=>p.name)).size,5);
 assert.equal(new Set(view.players.map(p=>p.avatar)).size,5);
});
