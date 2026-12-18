import test from 'node:test';
import assert from 'node:assert/strict';
import {giftLeaderSeats} from './gifts.mjs';

test('互动头像框只统计真人并随当前最高数量变化',()=>{
  const players=[
    {name:'甲',flower:2,poop:1},
    {name:'乙',flower:2,poop:3},
    {name:'电脑',bot:true,flower:99,poop:99},
    {name:'空位',bot:true,vacant:true,flower:100,poop:100},
    {name:'丙',flower:0,poop:0}
  ];
  assert.deepEqual(giftLeaderSeats(players,'flower'),[0,1]);
  assert.deepEqual(giftLeaderSeats(players,'poop'),[1]);
  players[0].flower++;
  assert.deepEqual(giftLeaderSeats(players,'flower'),[0]);
  players[0].flower=players[1].flower=0;
  assert.deepEqual(giftLeaderSeats(players,'flower'),[]);
});
