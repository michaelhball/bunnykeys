import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {MidiKeys} from '../public/midi-input.js';
import {practiceSteps,PitchFollower,assessTake,performedNotes} from '../public/midi-assessment.js';
import {midiPracticeService} from '../midi-practice.mjs';
const course=JSON.parse(await readFile(new URL('../content/course.json',import.meta.url)));
const exercise={events:[{beats:1,right:[{midi:60}],left:[]},{beats:1,right:[{midi:62}],left:[]},{beats:1,right:[],left:[]},{beats:1,right:[{midi:64},{midi:67}],left:[{midi:48}]}]};
function perfect(exercise,hand='both',tempo=60){return practiceSteps(exercise,hand).flatMap(s=>s.notes.flatMap(n=>[{at:s.start*60000/tempo,data:[144,n.midi,80]},{at:(s.start+s.beats*.95)*60000/tempo,data:[128,n.midi,0]}])).sort((a,b)=>a.at-b.at);}
const base={exercise,hand:'both',tempo:60,mode:'timed',duration:4000,rhythm:true,dynamics:'even',articulation:'connected'};
test('all available lesson studies have perfect pitch/rhythm scores for exact takes',()=>{
  for(const lesson of course.lessons.filter(l=>l.file))for(const e of [lesson.exercise,...(lesson.studies||[]).map(s=>s.exercise)])for(const hand of ['both','right','left']){
    const steps=practiceSteps(e,hand),events=perfect(e,hand);if(!events.length)continue;
    const report=assessTake({...base,exercise:e,hand,events,duration:(steps.at(-1).start+steps.at(-1).beats)*1000});
    assert.equal(report.pitchScore,100,e.title);assert.equal(report.rhythm.score,100,e.title);assert.equal(report.expression.articulation.score,100,e.title);
  }
});
test('timing offsets, missing and extra notes are measured without shifting later notes',()=>{
  const events=perfect(exercise).filter(e=>e.data[1]!==62).map(e=>({...e,at:e.at+250}));events.push({at:1000,data:[144,61,80]},{at:1400,data:[128,61,0]});events.sort((a,b)=>a.at-b.at);
  const report=assessTake({...base,duration:4500,events});
  assert.equal(report.missing,1);assert.equal(report.extra,1);assert.equal(report.matched,4);assert.equal(report.rhythm.averageOffsetMs,250);assert.equal(report.rhythm.score,0);assert.equal(report.rhythm.late,4);
});
test('expression targets are optional and distinguish fixed/even velocity and key lengths',()=>{
  const events=perfect(exercise);const off=assessTake({...base,events,rhythm:false,dynamics:'off',articulation:'off'});
  assert.equal(off.rhythm,undefined);assert.deepEqual(off.expression,{dynamics:null,articulation:null});
  const detached=events.map(e=>e.data[0]===128?{...e,at:e.at-550}:e);
  assert.equal(assessTake({...base,events:detached,articulation:'detached'}).expression.articulation.score,100);
  const uneven=events.map(e=>e.data[0]===144?{...e,data:[144,e.data[1],e.data[1]===48?45:90]}:e);
  assert.equal(assessTake({...base,events:uneven,dynamics:'melody'}).expression.dynamics.met,true);
  assert.equal(assessTake({...base,events:[],dynamics:'melody'}).expression.dynamics.met,null);
});
test('physical releases remain distinct from sustain and repeated pitches',()=>{
  const result=performedNotes([{at:0,data:[144,60,80]},{at:100,data:[176,64,127]},{at:200,data:[128,60,0]},{at:500,data:[144,60,70]},{at:600,data:[176,123,0]}],1000);
  assert.equal(result.notes[0].end,200);assert.equal(result.notes[1].end,600);assert.equal(result.pedal.length,1);
});
test('wait mode requires exact octaves, fresh repeated attacks and simultaneously held chords',()=>{
  const follower=new PitchFollower(exercise),keys=new MidiKeys();
  const receive=data=>{const message=keys.message(data);return follower.receive(message,keys.held);};
  receive([144,72,80]);assert.equal(follower.mistakes,1);assert.equal(follower.position,0);
  receive([144,60,80]);receive([144,60,80]);assert.equal(follower.position,1);
  receive([128,60,0]);receive([144,62,80]);assert.equal(follower.position,2);
  receive([144,64,80]);receive([128,64,0]);receive([144,67,80]);receive([144,48,80]);assert.equal(follower.done,false);
  receive([144,64,80]);assert.equal(follower.done,true);
  const saved=assessTake({...base,events:perfect(exercise),mode:'wait'});assert.equal(saved.complete,true);assert.equal(saved.steps,3);assert.equal(saved.mistakes,0);
});
test('MIDI takes persist independently, retry idempotently and validate settings/events',async t=>{
  const directory=await mkdtemp(tmpdir()+'/migs-midi-assessment-');t.after(()=>rm(directory,{recursive:true,force:true}));
  let service=midiPracticeService({directory,course:async()=>course});
  const data={id:'midi-test-take-1',lessonId:1,studyId:'main',hand:'right',tempo:60,mode:'timed',duration:8000,finished:true,rhythm:true,dynamics:'off',articulation:'off',events:perfect(course.lessons[0].exercise,'right')};
  const request=async value=>{let response;await service.route({req:{method:'POST'},url:{pathname:'/api/midi-practice'},body:async()=>value,reply:(status,body)=>{response={status,body};},fail:(status,message)=>{throw Object.assign(Error(message),{status});}});return response;};
  assert.equal((await request(data)).body.report.pitchScore,100);await request(data);assert.equal((await service.snapshot()).sessions.length,1);
  service=midiPracticeService({directory,course:async()=>course});assert.deepEqual((await service.snapshot()).sessions[0].events,data.events);
  await assert.rejects(request({...data,id:'bad-new-entry',events:[{at:-1,data:[144,60,80]}]}),{status:400});
  await assert.rejects(request({...data,id:'bad-new-entry',lessonId:13}),{status:400});
  await assert.rejects(request({...data,id:'bad-new-entry',dynamics:'magic'}),{status:400});
});
