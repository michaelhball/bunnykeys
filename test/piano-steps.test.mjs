import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pianoStepBars, pianoStepsView, writtenBeat} from '../public/piano-view.js';
import {selectPassage} from '../public/performance.js';

const note=(midi,id,attack=true)=>({midi,id,attack,finger:1});
test('unrolled hands keep repeats, releases, chords and ties without duplicating other-hand changes',()=>{
  const exercise={timeline:true,meter:[4,4],events:[
    {bar:1,beat:0,beats:1,right:[note(60,1)],left:[note(36,2)]},
    {bar:1,beat:1,beats:1,right:[note(62,3)],left:[note(36,2,false)]},
    {bar:1,beat:2,beats:1,right:[],left:[note(36,4)]},
    {bar:1,beat:3,beats:1,right:[],left:[]},
    {bar:2,beat:0,beats:3,right:[note(64,5)],left:[note(48,6),note(55,7)]},
    {bar:2,beat:3,beats:1,right:[],left:[note(48,6,false)]},
    {bar:3,beat:0,beats:4,right:[],left:[note(48,6,false)]}
  ]};
  const bars=pianoStepBars(exercise,'left');
  assert.deepEqual(bars.map(b=>b.frames.map(f=>[f.index,f.endIndex,f.beats])),[[[0,1,2],[2,2,1],[3,3,1]],[[4,4,3],[5,5,1]],[[6,6,4]]]);
  assert.equal(bars[2].frames[0].notes.left[0].attack,false,'tie across bar must be labelled hold');
  assert.equal(pianoStepBars(exercise,'both')[0].frames.length,4);
  const html=pianoStepsView(exercise,'left');
  assert.doesNotMatch(html,/data-step-hand="right"/);
  assert.match(html,/Hold C3/);assert.match(html,/Rest · release this hand/);
  assert.match(html,/Play <strong>C2<\/strong>/);
});

test('swung counts show written sixteenths while playback times are unchanged',()=>{
  const exercise={meter:[4,4],swing:{unit:16,ratio:[2,1]},events:[
    {bar:9,beat:0,beats:1/3,right:[],left:[note(40,1)]},
    {bar:9,beat:1/3,beats:1/6,right:[],left:[note(52,2)]},
    {bar:9,beat:.5,beats:1/3,right:[],left:[note(40,3)]},
    {bar:9,beat:5/6,beats:1/6,right:[],left:[note(52,4)]}
  ]};
  const before=JSON.stringify(exercise);
  for(const [played,written] of [[0,0],[1/3,.25],[.5,.5],[5/6,.75],[1,1]]) assert.ok(Math.abs(writtenBeat(exercise,played)-written)<1e-8);
  const html=pianoStepsView(exercise,'left');
  for(const label of ['Count 1<','Count 1 e<','Count 1 &amp;<','Count 1 a<'])assert.ok(html.includes(label),label);
  assert.equal((html.match(/For ¼ beats/g)||[]).length,4);
  assert.equal(JSON.stringify(exercise),before);
});

test('every public song attack survives unrolling, with continuous time and complete event coverage',async()=>{
  const library=JSON.parse(await readFile(new URL('../content/songs.json',import.meta.url)));
  for(const {id:slug} of library.songs.filter(s=>s.exerciseFile)) {
    const source=JSON.parse(await readFile(new URL(`../content/songs/${slug}-performance.json`,import.meta.url)));
    const exercise=selectPassage(source,'full');
    for(const hand of ['right','left']) {
      const frames=pianoStepBars(exercise,hand).flatMap(b=>b.frames);
      const expected=exercise.events.flatMap(e=>e[hand].filter(n=>n.attack).map(n=>n.id));
      const actual=frames.flatMap(f=>f.notes[hand].filter(n=>n.attack).map(n=>n.id));
      assert.deepEqual(actual,expected,`${slug} ${hand} attacks`);
      assert.equal(frames[0].index,0);assert.equal(frames.at(-1).endIndex,exercise.events.length-1);
      for(let i=1;i<frames.length;i++)assert.equal(frames[i].index,frames[i-1].endIndex+1);
      assert.ok(Math.abs(frames.reduce((s,f)=>s+f.beats,0)-exercise.events.reduce((s,e)=>s+e.beats,0))<1e-6);
    }
  }
});

test('ordinary exercises and mid-bar passages retain original positions',()=>{
  const simple={events:[{beats:4,right:[note(60,1)]},{beats:4,left:[note(48,2)]}]};
  assert.deepEqual(pianoStepBars(simple).map(b=>b.number),[1,2]);
  const pickup={meter:[3,8],events:[{bar:0,beat:2,beats:.5,right:[note(76,1)],left:[]},{bar:0,beat:2.5,beats:.5,right:[note(75,2)],left:[]}]};
  const html=pianoStepsView(pickup,'right');
  assert.match(html,/Pickup/);assert.match(html,/Count 3 &amp;/);assert.match(html,/Each count is an eighth note/);
  const held={meter:[4,4],events:[{bar:4,beat:2,beats:2,left:[note(48,1,false)],right:[]}]};
  assert.match(pianoStepsView(held,'left'),/Hold C3/);
});
