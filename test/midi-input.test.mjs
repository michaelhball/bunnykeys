import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MidiKeys,MidiInput} from '../public/midi-input.js';
import {liveKeyboard} from '../public/midi-monitor.js';

test('MIDI tracks simultaneous keys, channels, velocity-zero note-offs and sustain',()=>{
  const keys=new MidiKeys();
  keys.message([144,60,75]);keys.message([145,60,80]);keys.message([144,64,90]);
  assert.equal(keys.held.length,3);
  keys.message([176,64,127]);keys.message([144,60,0]);keys.message([128,64,0]);
  assert.equal(keys.held.length,1);assert.equal(keys.notes.size,3);
  keys.message([176,64,0]);assert.equal(keys.notes.size,1);
  assert.equal(keys.notes.get('1:60').velocity,80);
  keys.message([129,60,0]);assert.equal(keys.notes.size,0);
});
test('MIDI panic, controller reset, all-notes-off and unsupported messages',()=>{
  const keys=new MidiKeys();
  assert.equal(keys.message([248]),null);assert.equal(keys.message([144,128,40]),null);
  keys.message([144,60,90]);assert.equal(keys.message([144,60,90]).repeated,true);
  keys.message([176,64,127]);keys.message([176,123,0]);
  assert.equal(keys.held.length,0);assert.equal(keys.notes.size,1);
  keys.message([176,121,0]);assert.equal(keys.notes.size,0);assert.equal(keys.pedals.size,0);
  keys.message([144,60,90]);keys.message([176,120,0]);assert.equal(keys.notes.size,0);
  keys.message([144,60,90]);keys.message([255]);assert.equal(keys.notes.size,0);
});
test('input switching and reconnect do not duplicate listeners or clear keys on irrelevant state changes',async()=>{
  const port=id=>Object.assign(new EventTarget(),{id,name:id,state:'connected',open:async()=>{}});
  const a=port('a'),b=port('b'),access=Object.assign(new EventTarget(),{inputs:new Map([['a',a],['b',b]])});
  const original=globalThis.navigator;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{requestMIDIAccess:async()=>access}});
  try{
    let received=0,resets=0;const input=new MidiInput({onMessage:()=>received++,onReset:()=>resets++});
    const emit=p=>{const e=new Event('midimessage');e.data=[144,60,80];p.dispatchEvent(e);};
    await input.connect();emit(a);await input.refresh();assert.equal(resets,1);emit(a);assert.equal(received,2);
    await input.select('b');emit(a);emit(b);assert.equal(received,3);
    b.state='disconnected';await input.refresh();assert.equal(input.input,a);emit(b);assert.equal(received,3);
    input.destroy();emit(a);assert.equal(received,3);
  }finally{Object.defineProperty(globalThis,'navigator',{configurable:true,value:original});}
});
test('live keyboard contains exact requested MIDI range, without guessing hands',()=>{
  const svg=liveKeyboard(21,108);
  const numbers=[...svg.matchAll(/data-live-note="(\d+)"/g)].map(m=>Number(m[1])).sort((a,b)=>a-b);
  assert.deepEqual(numbers,Array.from({length:88},(_,i)=>i+21));
  assert.ok(!svg.includes('finger'));
});
