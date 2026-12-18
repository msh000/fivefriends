import test from 'node:test';
import assert from 'node:assert/strict';
import {handleGameContextMenu} from '../app/right-click.mjs';

test('鼠标右键只触发已启用的出牌按钮，弹窗、聊天和手机长按不出牌',()=>{
  function check({button=2,pointerType='mouse',touch=false,enabled=true,hasButton=true,modal=false,editing=false},expected){
    const calls=[];
    const event={button,pointerType,sourceCapabilities:{firesTouchEvents:touch},preventDefault:()=>calls.push('block'),target:{closest:()=>editing}};
    const playButton={disabled:!enabled,ownerDocument:{querySelector:()=>modal},click:()=>calls.push('play')};
    handleGameContextMenu(event,hasButton?playButton:null);
    assert.deepEqual(calls,expected);
  }
  check({},['block','play']);
  check({pointerType:''},['block','play']);
  for(const state of [{enabled:false},{hasButton:false},{modal:true},{editing:true}])check(state,['block']);
  for(const state of [{button:0},{pointerType:'touch'},{pointerType:'pen'},{pointerType:'',touch:true}])check(state,[]);
});
