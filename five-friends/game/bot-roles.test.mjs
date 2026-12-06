import test from 'node:test';
import assert from 'node:assert/strict';
import {botRoles,drawBotRole,fillBotSeats,upgradeBotRoles} from './bot-roles.mjs';
import {membership} from './membership.mjs';

test('八个角色按头像顺序配对，开桌随机抽取且同桌不重复',t=>{
  const names=['许文强','丁蟹','项少龙','刘醒','Sam哥','Captain Cool','爆Seed','Laughing'];
  assert.deepEqual(botRoles,names.map((name,i)=>({name,avatar:10+i})));
  const random=t.mock.method(Math,'random',()=>0);
  assert.equal(drawBotRole([]).name,names[0]);
  random.mock.mockImplementation(()=>0.99999);
  assert.equal(drawBotRole([]).name,names.at(-1));
  const players=[{name:'Laughing',avatar:3}];
  fillBotSeats(players);
  assert.equal(players.length,5);
  assert.equal(new Set(players.map(p=>p.name)).size,5);
  assert.equal(new Set(players.map(p=>p.avatar)).size,5);
  assert(players.slice(1).every(p=>p.bot&&names[p.avatar-10]===p.name));
});

test('旧存档保留真人和座位，电脑角色在续局时保持一致',()=>{
  const players=[{name:'玩家',avatar:1,managed:true},{name:'电脑1',avatar:3,bot:true,vacant:true},{...botRoles[3],bot:true}];
  assert(upgradeBotRoles(players));
  assert.deepEqual(players[0],{name:'玩家',avatar:1,managed:true});
  assert.equal(players[1].vacant,true);
  assert.equal(players[2].name,'刘醒');
  const saved=JSON.parse(JSON.stringify(players));
  assert.equal(upgradeBotRoles(saved),false);
  assert.deepEqual(saved,players);
});

test('玩家退出后换成匹配的电脑头像与名字，新玩家可以直接坐回空位',()=>{
  const players=[{name:'房主',avatar:0,token:'host'},{name:'离场者',avatar:1,token:'guest'}];
  fillBotSeats(players);
  const g={players,ownerToken:'host',log:[]};
  membership(g,'quit','guest',null,null,null,null,100);
  const replacement=g.players[1];
  assert(replacement.bot&&replacement.vacant);
  assert(botRoles.some(r=>r.name===replacement.name&&r.avatar===replacement.avatar));
  assert.equal(new Set(g.players.map(p=>p.name)).size,5);
  assert.equal(membership(g,'enter','new','新玩家',7,null,null,200),1);
  assert.deepEqual(g.players[1],{name:'新玩家',avatar:7,token:'new',seen:200});
});
