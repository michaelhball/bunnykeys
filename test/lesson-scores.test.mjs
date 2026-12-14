import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lessonBody,scoreReferences} from '../public/lesson-guide.js';
const course=JSON.parse(await readFile(new URL('../content/course.json',import.meta.url),'utf8'));
const lessons=await Promise.all(course.lessons.filter(l=>l.file).map(async l=>({...l,markdown:await readFile(new URL('../content/lessons/'+l.file,import.meta.url),'utf8')})));

test('all authored score references resolve without changing the source music',()=>{
  const before=JSON.stringify(lessons);
  for(const lesson of lessons.filter(l=>l.id>=2)) {
    const refs=scoreReferences(lesson,lessons);
    assert.ok(refs.length>0,`Lesson ${lesson.id} needs nearby scores`);
    assert.equal(refs.length,(lesson.markdown.match(/<!-- score:/g)||[]).length,'no silently ignored markers');
    const html=lessonBody(lesson,lessons,false);
    assert.equal((html.match(/<figure /g)||[]).length,refs.length);
    assert.doesNotMatch(html,/&lt;!-- score:|score-fingering/);
    for(const ref of refs)assert.equal(ref.exercise.events.reduce((sum,e)=>sum+e.beats,0),4*(ref.to-ref.from+1));
  }
  assert.equal(JSON.stringify(lessons),before);
});
test('Lesson 6 explains the right exercise and preserves the actual bars and clefs',()=>{
  const lesson=lessons.find(l=>l.id===6),refs=scoreReferences(lesson,lessons);
  const b=refs.find(r=>r.study.id==='steps-skips'&&r.from===3);
  assert.deepEqual(b.exercise.events.slice(-4).map(e=>e.right[0].midi),[64,67,65,60]);
  assert.match(lesson.markdown,/Exercise B, bar 4 is E–G–F–C/);
  const html=lessonBody(lesson,lessons,false);
  const section=html.match(/<figure[^>]*data-score-reference="steps-skips"[^>]*data-bars="3-4"[\s\S]*?<\/figure>/)[0];
  assert.match(section,/Bar 3/);assert.match(section,/Bar 4/);assert.doesNotMatch(section,/Bar 1|bass-clef/);
  assert.match(section,/data-study="steps-skips"/);
  assert.match(html,/<h3>Join bars 2 and 3<\/h3>/);
  const split = lessonBody({...lesson,markdown:'1. First task\n\n<!-- score: main bars=1 hands=right -->\n\n2. Next task'},lessons,false);
  assert.match(split,/<ol start="2">/,'numbered steps continue after inserted scores');
  assert.match(lessonBody(lesson,lessons,true),/score-fingering/);
  const both=html.match(/<figure[^>]*data-hands="right left"[\s\S]*?<\/figure>/)[0];
  assert.match(both,/treble-clef/);assert.match(both,/bass-clef/);assert.match(both,/quarter-rest/);
});
test('key signatures and local natural signs remain in excerpt context',()=>{
  const html=lessonBody(lessons.find(l=>l.id===12),lessons,false);
  const section=html.match(/<figure[^>]*data-score-reference="naturals"[^>]*data-bars="3-4"[\s\S]*?<\/figure>/)[0];
  assert.match(section,/key-signature/);assert.match(section,/data-sign="natural"/);
  assert.match(section,/Bar 3/);assert.match(section,/Bar 4/);
});

test('early blues studies contain the full form with only taught chords, rhythms and lesson-scoped facts',async()=>{
  const roots=[48,48,48,48,53,53,48,48,55,53,48,48];
  const shapes={9:{48:[60,64,67],53:[65,69,72],55:[67,71,74]},10:{48:[60,64,67],53:[60,65,69],55:[59,62,67]}};
  for(const [number,id,eventsPerBar] of [[9,'first-blues',2],[10,'compact-blues',4]]){
    const lesson=lessons.find(l=>l.id===number),study=lesson.studies.find(s=>s.id===id);
    assert.equal(study.exercise.events.reduce((sum,e)=>sum+e.beats,0),48);
    for(let bar=0;bar<12;bar++)for(let beat=0;beat<eventsPerBar;beat++){
      const event=study.exercise.events[bar*eventsPerBar+beat];
      assert.deepEqual(event.right.map(n=>n.midi),shapes[number][roots[bar]]);
      assert.deepEqual(event.left.map(n=>n.midi),number===9||beat%2===0?[roots[bar]]:[]);
      assert.equal(event.beats,number===9?2:1);
    }
    assert.ok(scoreReferences(lesson,lessons).some(ref=>ref.study.id===id&&ref.to===12),'nearby score reaches the end of the chorus');
  }
  const facts=JSON.parse(await readFile(new URL('../content/anki/notes.json',import.meta.url),'utf8'));
  for(const id of ['blues-chorus-bars','blues-triad-chords']){
    const fact=facts.find(n=>n.id===id);assert.equal(fact.lesson,9);assert.equal(fact.pack,'course');assert.ok(fact.answerVariants.length);
  }
  assert.equal(facts.find(n=>n.id==='blues-form').lesson,14,'seventh-chord form stays in its later lesson');
});

test('excerpt audio follows the displayed hands and leaves the original score unchanged',async()=>{
  const {lessonAudioEvents}=await import('../public/lesson-guide.js');
  const lesson=lessons.find(l=>l.id===6),before=JSON.stringify(lesson);
  const ref=scoreReferences(lesson,lessons).find(r=>r.from===1&&r.to===2&&r.hands.length===1);
  const audio=lessonAudioEvents(ref.exercise,ref.hands);
  assert.deepEqual(audio.flatMap(e=>e.right.map(n=>n.midi)),[60,62,64,67,65,64,62,60]);
  assert.ok(audio.every(e=>e.left.length===0));
  assert.equal(audio.reduce((n,e)=>n+e.beats,0),8);
  assert.equal(JSON.stringify(lesson),before);
});
test('listening tasks use complete bars and keep the answer hidden until requested',async()=>{
  const {listeningExercises,lessonAudioEvents}=await import('../public/lesson-guide.js');
  for(const lesson of lessons) {
    const activities=listeningExercises[lesson.id];assert.ok(activities?.length);
    for(const a of activities) {
      assert.equal(a.exercise.events.reduce((sum,e)=>sum+e.beats,0)%4,0);
      assert.ok(a.exercise.events.every(e=>['right','left'].flatMap(h=>e[h]||[]).every(n=>Number.isInteger(n.midi)&&n.midi>=21&&n.midi<=108)));
      const audio=lessonAudioEvents(a.exercise,undefined,true);
      assert.deepEqual(audio.slice(0,4).map(e=>e.countIn),[1,2,3,4]);
      assert.equal(audio.length,a.exercise.events.length+4);
    }
    const html=lessonBody(lesson,lessons,false,77);
    assert.equal((html.match(/class="ear-answer" hidden/g)||[]).length,activities.length);
    assert.match(html,/value="77"/);
    if(activities.some(a=>a.openingBars))assert.match(html,/Listen to ending/);
  }
  const g=listeningExercises[12][0].exercise;
  assert.equal(g.keySignature,'G');assert.ok(g.events.some(e=>e.right.some(n=>n.midi===78)));
});

test('all lesson scores and listening exercises fit the C3 keyboard with separate hands',async()=>{
  const {lessonStudies}=await import('../public/music.js');
  const {listeningExercises}=await import('../public/lesson-guide.js');
  for(const lesson of lessons) {
    for(const study of [...lessonStudies(lesson),...listeningExercises[lesson.id]]) {
      for(const [i,event] of study.exercise.events.entries()) {
        const where='Lesson '+lesson.id+' '+study.id+' event '+i;
        const left=(event.left||[]).map(n=>n.midi), right=(event.right||[]).map(n=>n.midi);
        assert.ok([...left,...right].every(n=>n>=48),where+' below C3');
        if(left.length && right.length) assert.ok(Math.max(...left)<Math.min(...right),where+' overlapping hands');
      }
    }
  }
  assert.deepEqual(listeningExercises[9][0].exercise.events.map(e=>e.left[0].midi),[48,55,57,53]);
});

test('Lessons 9 and 10 use the same bass pitches and fingers as the four-bar left-hand drill',()=>{
  const expected=[[48,5],[57,1],[53,2],[55,1]].flatMap(([midi,finger])=>Array(2).fill({beats:2,left:[{midi,finger}]}));
  for (const lesson of lessons.filter(l=>l.id===9||l.id===10)) {
    assert.doesNotMatch(lesson.markdown,/\b[AFG]2\b/);
    const exercises=[lesson.exercise];
    if(lesson.id===9) exercises.push(lesson.studies.find(s=>s.id==='bass-route').exercise);
    for(const exercise of exercises) {
      assert.deepEqual(exercise.events.slice(0,8).map(({left,beats})=>({left,beats})),expected);
    }
  }
});

test('Lesson 10 changes only G to A in the right hand, keeping the Lesson 9 bass',()=>{
  const ninth=lessons.find(l=>l.id===9), tenth=lessons.find(l=>l.id===10);
  const keys=e=>e.right.map(n=>n.midi);
  assert.deepEqual(keys(ninth.exercise.events[2]), [69,72,76]);
  const shapes=[[60,64,67],[60,64,69],[60,65,69],[59,62,67]];
  const compact=tenth.studies.find(s=>s.id==='shape-comparison');
  assert.deepEqual(compact.exercise.events.map(keys),shapes);
  for (const [i,event] of tenth.exercise.events.slice(0,24).entries()) {
    assert.deepEqual(keys(event),shapes[Math.floor(i/2)%4]);
    assert.deepEqual(event.left,ninth.exercise.events[i%8].left);
  }
  const broken=tenth.studies.find(s=>s.id==='broken');
  assert.deepEqual(broken.exercise.events.slice(4,8).flatMap(keys),[60,64,69,64]);
  const pulse=tenth.studies.find(s=>s.id==='rhythmic-accompaniment');
  const minor=pulse.exercise.events.filter(e=>e.left[0]?.midi===57);
  assert.equal(minor.length,4);
  for(const event of minor)assert.deepEqual(keys(event),[60,64,69]);
});

test('swing shifts the offbeat in playback and MIDI while preserving written rhythm', async()=>{
  const {lessonAudioEvents}=await import('../public/lesson-guide.js');
  const {practiceSteps}=await import('../public/midi-assessment.js');
  const {MelodyPlayer}=await import('../public/playback.js');
  for(const beat of [.5,.25]){
    const events=Array.from({length:4/beat},(_,i)=>({right:[{midi:60}],beats:beat,playBeats:beat*(i%2?2:4)/3}));
    const exercise={events}, audio=lessonAudioEvents(exercise), steps=practiceSteps(exercise);
    const player=new MelodyPlayer({onStop(){},onNote(){},schedule:()=>0,cancel(){}});
    player.start(audio);
    assert.equal(player.currentBeats(),beat*4/3);
    assert.equal(steps[1].start,beat*4/3);
    assert.equal(steps[2].start,beat*2);
    assert.equal(steps.at(-1).start+steps.at(-1).beats,4);
    assert.equal(audio[0].beats,beat);
  }
});

test('the hymn fingering agrees with the thumb crossing and the G signature',()=>{
  const hymn=lessons[11].studies.find(s=>s.id==='hymn-connection').exercise;
  assert.equal(hymn.keySignature,'G');
  assert.deepEqual(hymn.events.slice(0,8).map(e=>e.right[0].finger),[4,3,2,1,2,2,1,1]);
  assert.deepEqual(hymn.events.slice(0,8).map(e=>e.right[0].midi),[72,71,69,67,66,66,62,62]);
});
test('later studies fit the keyboard and preserve the written blues form and chord spellings',async()=>{
  const {lessonStudies,measures,notation}=await import('../public/music.js');
  const {practiceSteps}=await import('../public/midi-assessment.js');
  for(const l of lessons.filter(l=>l.id>=13)){
    const shown=scoreReferences(l,lessons);
    for(const study of lessonStudies(l)){
      const ex=study.exercise;
      assert.ok(shown.some(r=>r.study.id===study.id),study.title);
      const steps=practiceSteps(ex);
      for (const [i,bar] of measures(ex).entries()){
        assert.equal(steps[bar[0].index].start,i*4);
        for(const {event:e} of bar) {
          const keys=[...e.right,...e.left].map(n=>n.midi);
          assert.equal(keys.length,new Set(keys).size);
          assert.ok(keys.every(n=>n>=48));
        }
      }
    }
  }
  const blues=lessons[13].exercise;
  assert.deepEqual(measures(blues).map(b=>b[0].event.chord),'C7 C7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7'.split(' '));
  const html=notation(lessons[12].exercise);
  assert.match(html,/data-sign="flat"/);
  assert.doesNotMatch(html,/data-sign="sharp"/);
  assert.deepEqual(lessons[16].exercise.events.filter(e=>e.chord).slice(0,3).map(e=>e.right.map(n=>n.midi)),[[64,67,71],[64,67,70],[63,67,70]]);
});
