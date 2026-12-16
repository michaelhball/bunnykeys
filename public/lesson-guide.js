import {lessonStudies, measures, handsFor, notation, noteName} from './music.js';
import {markdown, escapeHtml as esc} from './markdown.js';

function positionDiagram(hand) {
  const left = hand === 'left', octave = left ? 3 : 4;
  const names = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'];
  const fingers = left ? [5, 4, 3, 2, 1] : [1, 2, 3, 4, 5];
  return `<svg class="hand-position-diagram" viewBox="0 0 400 170" role="img" aria-label="${left ? 'Left hand: little finger 5 on C3, ring 4 on D3, middle 3 on E3, index 2 on F3, thumb 1 on G3. Middle C is one octave to the right.' : 'Right hand: thumb 1 on middle C4, index 2 on D4, middle 3 on E4, ring 4 on F4, little finger 5 on G4.'}">
    ${names.map((name, i) => `<rect x="${i * 50 + 1}" y="1" width="48" height="133" rx="3" fill="${i < 5 ? '#edf3e5' : '#fff'}" stroke="#9da899"/><text x="${i * 50 + 25}" y="97" text-anchor="middle" font-size="22" font-weight="600">${fingers[i] || ''}</text><text x="${i * 50 + 25}" y="121" text-anchor="middle" font-size="13">${name}${octave + (i === 7 ? 1 : 0)}</text>`).join('')}
    ${[1, 2, 4, 5, 6].map(i => `<rect x="${i * 50 - 14}" y="1" width="28" height="70" rx="2" fill="#26352d"/>`).join('')}
    <text x="${left ? 375 : 25}" y="158" text-anchor="${left ? 'end' : 'start'}" font-size="12">${left ? 'C4 = middle C →' : '↑ C4 = middle C'}</text>
  </svg>`;
}

export function lessonGuide(id) {
  if (id === 4) {
    const example = { title: 'C3, D3, E3, C3 in the bass clef', events: [48, 50, 52, 48].map((midi, i) => ({ beats: 1, left: [{ midi, finger: [5, 4, 3, 5][i] }] })) };
    return `<section class="staff-guide"><h2>Place your left hand first</h2><p>Find <strong>middle C (C4)</strong>. Move to the <strong>next C to its left (C3)</strong> and place your <strong>little finger (5)</strong> there. Both Cs are white keys immediately to the left of a pair of black keys. The distance from one C to the next is an <strong>octave</strong>.</p>${positionDiagram('left')}<p><strong>5 = little finger on C3 · 4 = ring on D3 · 3 = middle on E3 · 2 = index on F3 · 1 = thumb on G3.</strong> Rest the fingers near these keys; do not press them all down. This exercise only uses 5, 4 and 3. Your right hand can rest.</p><h3>Read the bass clef</h3><p>This is a different clef from Lesson 2. Its two dots surround <strong>F3</strong>, the fourth line from the bottom. It is also called the <strong>F clef</strong>. The same staff position can name a different note when the clef changes.</p>${notation(example)}<div class="staff-landmarks"><p><strong>C3</strong><br>Second space from the bottom.</p><p><strong>D3</strong><br>Middle line.</p><p><strong>E3</strong><br>Third space from the bottom.</p></div><p class="fine">The four notes above are C3, D3, E3, C3. Your middle finger (3) plays E3 in a space; F3 is the next line above it, between the clef’s dots. Small numbers are left-hand fingers. All are quarter notes: one beat each, as before.</p></section>`;
  }
  if (id === 5) return `<section class="staff-guide"><h2>Set up both hands</h2><p><strong>Right thumb (1): middle C, C4.</strong> Rest fingers 2 and 3 over D4 and E4. <strong>Left little finger (5): C3</strong>, the next C to the left of middle C, as in Lesson 4.</p><p>The brace joins the treble and bass staves into a <strong>grand staff</strong>. In this exercise, the top staff is your right hand and the bottom staff is your left. Notes aligned vertically start together.</p><div class="rest-guide"><img src="/anki/media/migs-quarter-rest.png" alt="A quarter rest on a staff"><p>This is a <strong>quarter rest</strong>: one beat of silence in our 4/4 exercise. When it appears only on the lower staff, release the left-hand note and let the right hand continue.</p></div><p>First practise the two Cs together on count 1. Release both. Then try counts 1–2: both Cs on 1; right D alone on 2.</p></section>`;
  if (id === 6) return `<section class="staff-guide"><h2>Add F and G to the right hand</h2><p>Keep your right thumb (1) on <strong>middle C, C4</strong>. Rest 2 on D4, 3 on E4, <strong>4 on F4 and 5 on G4</strong>. The left little finger stays on C3, as in Lesson 5.</p>${positionDiagram('right')}<p>On the treble staff, <strong>F4 is in the bottom space</strong> and <strong>G4 is on the second line from the bottom</strong>. Play E–F–G slowly before starting the piece.</p><p>Learn bars 1–2 first, with the right hand alone. Then add the left C on count 1 of each bar, releasing it on count 2.</p></section>`;
  const setup = {
    7: ['Right hand: start on middle C', 'Start with thumb 1 on C4. The scale uses 1–2–3, then thumb 1 on F4 and 2–3–4–5 up to C5. Move the hand with the thumb crossing. Bars 1–4 are the scale; bars 5–12 are the melody.', [67,69,71,72], 'G4, A4, B4, C5: second line, second space, middle line, third space.'],
    8: ['Prepare the two chord shapes', 'Right hand only. C major: fingers 1–3–5 on C4–E4–G4. Move the whole hand left for A minor: 1–3–5 on A3–C4–E4. Each chord lasts two beats, followed by two beats of silence.', [57,60,64,67], 'A3 is on the second ledger line below treble; the other notes are C4, E4 and G4.'],
    9: ['Find the bass notes before starting', 'Use right fingers 1–3–5 for C4–E4–G4, A4–C5–E5, F4–A4–C5 and G4–B4–D5. Use left fingers 5, 1, 2 and 1 for C3, A3, F3 and G3. Play both hands together on beats 1 and 3.', [48,57,53,55], 'Read from left to right. C3 is in the second space from the bottom, A3 on the top line, F3 on the line between the dots and G3 in the top space.'],
    10: ['Use the compact right-hand shapes', 'Use 1–3–5 for C4–E4–G4, C4–E4–A4, C4–F4–A4, and B3–D4–G4. Move the hand rather than holding a stretch. The left hand keeps the root bass notes from Lesson 9. The instructions below explain why the complete harmony is still in root position.', [59,60,62,67], 'B3 is just below middle C’s ledger line; then C4, D4 and G4.'],
    11: ['Return to the five-note position', 'Right thumb on C4; fingers 2–5 over D4–G4. Begin on E4 with finger 3. The left hand rests. In bars 4 and 8, count eighth-note subdivisions to place the dotted quarter and short eighth correctly.', [60,62,64,67], 'C4, D4, E4 and G4, with finger numbers hidden by default.'],
    12: ['Read a key signature and play in G', 'Exercise A starts on E4 with the thumb resting on C4. B moves the thumb to G4 and starts on B4. C–E practise the G-major scale, F-sharp reading and natural signs. Choose an exercise for its specific hand setup; the left hand rests.', [67,71,72,74], 'G4, B4, C5 and D5. D5 is on the fourth treble line.' ]
  }[id];
  if (setup) {
    const hand = id === 9 ? 'left' : 'right';
    const sample = {title: setup[3], events: setup[2].map(midi => ({beats:1,[hand]:[{midi}]}))};
    return `<section class="staff-guide"><h2>${setup[0]}</h2><p>${setup[1]}</p>${notation(sample, false)}<p>${setup[3]}</p><p class="fine">Read the noteheads first. Show fingering adds suggested fingers to the exercise; piano view keeps finger guidance.</p></section>`;
  }
  return '';
}

// Whole-bar references keep the original rhythm, accidental context and bar numbers.
// Only lesson content opts in; ordinary Markdown never executes embedded HTML.
const marker = /^<!-- score: ([a-z0-9-]+) bars=(\d+)(?:-(\d+))? hands=(right|left|both)(?: lesson=(\d+))? -->$/gm;

export function scoreReferences(lesson, lessons = [lesson]) {
  return [...lesson.markdown.matchAll(marker)].map(match => {
    const [, studyId, start, end = start, hand, sourceId] = match;
    const source = sourceId ? lessons.find(l => l.id === Number(sourceId)) : lesson;
    const study = source && lessonStudies(source).find(s => s.id === studyId);
    if (!study) throw Error(`Lesson ${lesson.id}: unknown score reference ${sourceId || lesson.id}/${studyId}`);
    const bars = measures(study.exercise), from = Number(start), to = Number(end);
    if (from < 1 || to < from || to > bars.length) throw Error(`Lesson ${lesson.id}: invalid bar range ${from}–${to} for ${studyId}`);
    const hands = hand === 'both' ? handsFor(study.exercise) : [hand];
    if (hands.some(h => !handsFor(study.exercise).includes(h))) throw Error(`Lesson ${lesson.id}: no ${hand} hand in ${studyId}`);
    const exercise = {...study.exercise, events: bars.slice(from - 1, to).flatMap(bar => bar.map(({event}) => event))};
    return {match, source, study, exercise, hands, from, to};
  });
}

export function lessonAudioControls(tempo, actions, link = '') {
  return `<div class="lesson-audio-controls">${actions}<label>Tempo <input class="lesson-audio-tempo" type="number" min="30" max="180" step="1" value="${tempo}"> BPM</label>${link}</div><p class="fine lesson-audio-status" role="status" aria-live="polite"></p>`;
}

export function lessonBody(lesson, lessons, showFingering, tempo = 60) {
  let html = '', cursor = 0, extra = false;
  function instructions(text) {
    const [main, more] = text.split('<!-- extra -->');
    if (more === undefined) return markdown(main);
    extra = true;
    return markdown(main) + '<details class="lesson-extra"><summary>Optional exercises</summary>' + markdown(more);
  }
  for (const [index, ref] of scoreReferences(lesson, lessons).entries()) {
    html += instructions(lesson.markdown.slice(cursor, ref.match.index));
    const label = `${ref.source.id !== lesson.id ? `Lesson ${ref.source.id} · ` : ''}${ref.study.title} · ${ref.from === ref.to ? `bar ${ref.from}` : `bars ${ref.from}–${ref.to}`}`;
    const hands = ref.hands.length === 2 ? 'Both hands' : `${ref.hands[0] === 'right' ? 'Right' : 'Left'} hand`;
    const open = ref.source.id === lesson.id
      ? `<button class="text-button dark" data-action="lesson-reference" data-study="${esc(ref.study.id)}">Full exercise</button>`
      : '';
    const synth = ref.exercise.synth ? '<div class="lesson-audio-controls"><strong>Synth pad</strong><label>Attack<select data-synth="attack"><option value="0.015">Quick</option><option value="0.35">Slow</option></select></label><label>Filter cutoff<select data-synth="cutoff"><option value="650">Low</option><option value="3800">High</option></select></label></div>' : '';
    const backing = ref.exercise.countIn && ref.hands.length===2
      ? '<button class="button small outline" data-action="lesson-audio" data-part="bass">▷ Bass only</button>' : '';
    const play = '<button class="button small outline" data-action="lesson-audio" aria-keyshortcuts="Space" title="Click a note to start there. Space plays or pauses.">▷ ' + (ref.exercise.countIn ? 'Listen with count-in' : 'Listen to these bars') + '</button>';
    const controls = lessonAudioControls(tempo,play+backing,open);
    const longScore = ref.to - ref.from >= (ref.hands.length===2 ? 2 : 4);
    html += `<figure class="lesson-score-reference${longScore ? ' long-score' : ''}" data-reference-index="${index}" data-score-reference="${esc(ref.study.id)}" data-source-lesson="${ref.source.id}" data-bars="${ref.from}-${ref.to}" data-hands="${ref.hands.join(' ')}"><figcaption>${esc(label)}<span>${hands}</span></figcaption>${synth}${longScore ? controls : ""}${notation(ref.exercise, showFingering, {barOffset: ref.from - 1, hands: ref.hands, playable:true})}${longScore ? "" : controls}</figure>`;
    cursor = ref.match.index + ref.match[0].length;
  }
  html += instructions(lesson.markdown.slice(cursor));
  return html + (extra ? '</details>' : '') + listeningPractice(lesson.id, showFingering, tempo);
}

// Original short phrases, limited to the pitches/rhythms taught by each lesson.
const phrase = (pitches, durations = pitches.map(() => 1), hand = 'right') => ({title:'Listening answer', events:pitches.map((midi,i)=>({beats:durations[i],[hand]:midi===null?[]:[{midi}]}))});
const chordPhrase = () => ({title:'Two chord shapes',events:[[60,64,67],[],[57,60,64],[],[57,60,64],[],[60,64,67],[]].map(ns=>({beats:2,right:ns.map(midi=>({midi}))}))});
const earChords = (...voicings) => ({
  title:'Listen for the moving note',
  events:voicings.flatMap(chord=>[{beats:2,right:chord.map(midi=>({midi,flat:[63,70].includes(midi)}))},{beats:2,right:[]}])
});
function earSwing(notes, unit=.5) {
  const exercise=phrase(notes,notes.map(()=>unit));
  exercise.events.forEach((e,i)=>{e.playBeats=unit*(i%2 ? 2 : 4)/3;});
  return exercise;
}
export const listeningExercises = {
  1: [{id:'copy',title:'Copy a short phrase',prompt:'Right hand: thumb on C4, fingers 2 and 3 over D4 and E4. Start on C4. Listen, then find the four notes. Each lasts one beat.',exercise:phrase([60,62,64,60]),check:'The phrase rises C–D–E, then returns to C. Keep the four notes equally spaced.'}],
  2: [{id:'copy',title:'Hear the direction',prompt:'Right hand on C4, D4 and E4. Start on E4. Listen for whether the next note goes down, up or stays the same, then play the four-note phrase.',exercise:phrase([64,62,60,62]),check:'E–D–C descends by step; the last note steps back up to D. All four notes last one beat.'}],
  3: [{id:'copy',title:'Copy held notes and silence',prompt:'Use right-hand C4, D4 and E4. Start on C4. There are two bars. Listen for the long note and the final two beats of silence. Clap the attacks before trying the keys.',exercise:phrase([60,64,62,64,60,null],[1,1,2,1,1,2]),check:'Hold D through counts 3–4 in bar 1. In bar 2, release C on count 3, then keep counting 3–4 in silence.'}],
  4: [{id:'copy',title:'Copy a left-hand answer',prompt:'Left little finger on C3, ring on D3, middle on E3. Start on D3 with finger 4. Listen, then play the four quarter notes with the left hand.',exercise:phrase([50,48,52,48],undefined,'left'),check:'The answer is D3–C3–E3–C3. Check that you stayed one octave below middle C.'}],
  5: [{id:'ending',title:'Read the opening; find the answer',prompt:'Right hand only, over C4–E4. Read the first bar below. Listen to the two-bar phrase, then work out the second bar without seeing it. Each note lasts one beat.',openingBars:1,exercise:phrase([60,62,64,62,60,64,62,60]),check:'The answer is C–E–D–C. It begins with a skip, then comes down by step. Join it to the written opening without adding a beat.'}],
  6: [{id:'copy',title:'Copy a phrase with steps and skips',prompt:'Right-hand fingers 1–5 over C4–G4. Start on E4. Listen to two bars, hum the shape if helpful, then find the notes. All are quarter notes; the left hand rests.',exercise:phrase([64,65,67,64,62,65,64,60]),check:'Bar 1 is E–F–G–E; bar 2 is D–F–E–C. Compare the direction and size of each move, then check the even rhythm.'},
      {id:'ending',title:'Read one bar; find the ending by ear',prompt:'Keep the same right-hand five-note position. Play the written opening below. Listen to the complete two-bar phrase and find its missing second bar. Use Listen to ending to hear only the missing part.',openingBars:1,exercise:phrase([60,64,65,67,65,64,62,60]),check:'The second bar is F–E–D–C, descending by step. Practise the join from the opening’s G to that F, then play both bars.'}],
  7: [{id:'ending',title:'Hear the phrase after the crossing',prompt:'Right hand starts on C4. The first bar uses fingers 1–2–3–1 for C–D–E–F. Listen to the full phrase, then find its second bar. Every note lasts one beat.',openingBars:1,exercise:phrase([60,62,64,65,67,64,62,60]),check:'The ending is G–E–D–C. From thumb on F, play G with 2, then bring 3 to E as the hand moves left; finish D–C with 2–1.'}],
  8: [{id:'copy',title:'Hear C major and A minor',prompt:'Use the two right-hand shapes C4–E4–G4 and A3–C4–E4. Hear C4 as a reference, then listen to four bars and name the chord in each. Each chord lasts two beats, followed by two beats of silence. Try the sequence on your keyboard.',anchor:60,exercise:chordPhrase(),check:'The sequence is C major, A minor, A minor, C major. Notice the repeated middle chord and leave the full two beats of silence between attacks.'}],
  9: [{id:'copy',title:'Find a bass route by ear',prompt:'Left hand only. Start on C3 with finger 5. The other notes are A3, F3 and G3. Listen to two bars, with two half notes in each, then try the route.',exercise:phrase([48,55,57,53],[2,2,2,2],'left'),check:'C3–G3–A3–F3. Up, up, then down. Each note lasts two beats. Move your thumb from G3 to A3, then bring your index finger back to F3.'}],
  10: [{id:'copy',title:'Copy two compact broken chords',prompt:'Right hand only. Prepare the shapes C4–E4–A4 and B3–D4–G4, using 1–3–5. Start on C4. Listen to the order in which the notes sound in two bars; every note lasts one beat.',exercise:phrase([60,64,69,64,59,62,67,62]),check:'Each bar uses lowest–middle–highest–middle. Bar 1 is the Am shape C–E–A–E; bar 2 is G’s B–D–G–D. This example has no left-hand bass.'}],
  11: [{id:'copy',title:'Copy a rhythm on one key',prompt:'Use only right-hand E4, so you can focus on timing. Listen to two bars. Count 1 & 2 & 3 & 4 &, clap the attacks, then play the same rhythm on E.',exercise:phrase([64,64,64,64,64,64],[1.5,.5,2,1,1,2]),check:'Bar 1: dotted quarter, eighth, half—attacks on 1, 2 &, 3. Bar 2: quarter, quarter, half—attacks on 1, 2, 3. The second attack is earlier in bar 2.'}],
  12: [{id:'ending',title:'Hear an ending in G major',prompt:'Use the G-major scale from this lesson. Read the first bar G4–A4–B4–C5 with 1–2–3–1. Listen to the whole two-bar phrase and find the second bar. Every note lasts one beat.',openingBars:1,exercise:{...phrase([67,69,71,72,74,78,76,79]),keySignature:'G'},check:'The ending is D5–F♯5–E5–G5, with fingers 2–4–3–5. The signature makes the F sharp even though there is no sharp beside its notehead.'}],
  13: [{id:'copy',title:'Which colour came second?',prompt:'Keep left 5 on C3. Listen for a plain C chord and a C7. Play the two right-hand shapes in the order you hear.',exercise:earChords([64,67,70],[60,64,67]),check:'C7 came first. Its right hand has E, G and B♭. The next chord has C, E and G.'}],
  14: [{id:'copy',title:'Find the next bass pair',prompt:'Listen for two low notes a fifth apart, then a different pair. Use left 5 and 1. Which root comes after F3?',exercise:phrase([53,null,60,null,48,null,55,null],undefined,'left'),check:'F3 and C4 move down to C3 and G3. Leave beats 2 and 4 silent.'}],
  15: [{id:'copy',title:'Copy the swung pairs',prompt:'Use C4, E4 and G4. Listen for which note starts each pair. Tap the four beats first, then play the answer with the second note of each pair delayed.',exercise:earSwing([60,64,67,64,60,64,67,60]),check:'C–E, G–E, C–E, G–C. Each pair takes one beat.'}],
  16: [{id:'ending',title:'Find the missing reply',prompt:'Read the call. Listen for the reply, then play it. Try a second reply of your own using the same rhythm.',openingBars:1,exercise:phrase([60,65,67,null,67,65,60,null]),check:'G, F, C, then a rest. Both phrases leave beat 4 silent.'}],
  17: [{id:'copy',title:'Which note moved?',prompt:'Listen to the two shapes over an imagined low C. Did the highest or the lowest right-hand note move? Play both shapes, then name the chords.',exercise:earChords([64,67,70],[63,67,70]),check:'The lower right-hand note drops from E to E♭. C7 becomes Cm7.'}],
  18: [{id:'copy',title:'Follow the guide tones',prompt:'Start with F4 and C5. Hear three pairs and copy them. Listen for whether the upper or lower note moves first.',exercise:earChords([65,72],[65,71],[64,71]),check:'First C moves to B. Then F moves to E. Try adding D, G and C underneath.'}],
  19: [{id:'ending',title:'Finish the lead sheet by ear',prompt:'Read the first bar, then listen for a descending answer over Cmaj7. Play both bars before revealing the ending.',openingBars:1,exercise:phrase([65,67,71,67,67,64,62,60]),check:'The answer moves G–E–D–C. Try G and C as left-hand roots under the two bars.'}],
  20: [{id:'copy',title:'Hear the order of the bass notes',prompt:'Keep left 5, 3 and 1 on C3, E3 and G3. Which bar uses the low, high, middle, high pattern? Try both bars.',exercise:phrase([48,52,55,52,48,55,52,55],undefined,'left'),check:'The second bar is Alberti bass. The first goes up and back to the middle.'}],
  21: [{id:'ending',title:'Hear the change of shape',prompt:'The thumb and middle finger stay over C and E. Listen for the new top note in bar 2, then play both bars.',openingBars:1,exercise:phrase([60,64,67,64,60,64,69,64]),check:'The top note goes from G to A. The second bar outlines Am.'}],
  22: [{id:'copy',title:'Find the missing offbeat',prompt:'Use only right 3 on E4. Count the four beats after the clicks. Which beat has no answer on its “and”?',exercise:phrase([null,64,null,64,null,null,null,64],Array(8).fill(.5)),check:'The third offbeat is silent. The Es are on the “ands” of 1, 2 and 4.'}],
  23: [{id:'ending',title:'Copy the melody without the pad',prompt:'Listen in your usual player sound. Keep the same five keys under your right hand and work out the final three notes and rest.',openingBars:1,exercise:phrase([64,67,65,64,65,64,62,null]),check:'F, E, D and a rest. Try singing it with a slow attack.'}],
  24: [{id:'copy',title:'Hear the jump',prompt:'Start with D4 under your thumb. Does the shape come back higher or lower? Try to land on its new first note during the gap.',exercise:phrase([62,64,67,null,74,76,79,null]),check:'The second D–E–G is one octave higher. Move during the rest.'}]
};

export function lessonAudioEvents(exercise, hands = handsFor(exercise), countIn = false) {
  const music = exercise.events.map(event => ({beats:event.beats,...(event.playBeats ? {playBeats:event.playBeats} : {}),right:hands.includes('right')?event.right||[]:[],left:hands.includes('left')?event.left||[]:[]}));
  return [...(countIn ? Array.from({length:4},(_,i)=>({beats:1,countIn:i+1})) : []),...music];
}

function listeningPractice(id, showFingering, tempo) {
  const activities=listeningExercises[id] || [];
  if(!activities.length)return '';
  return `<section class="lesson-listening"><h3>Listening practice</h3><p>Listen, play your attempt, then reveal the answer to compare. Four clicks count you in before each phrase. Repeat at a slower tempo if needed.</p>${activities.map(activity=>{
    const hands=handsFor(activity.exercise), anchor=activity.anchor ?? activity.exercise.events.flatMap(e=>hands.flatMap(h=>e[h]||[]))[0].midi;
    const opening=activity.openingBars ? {...activity.exercise,title:'Written opening',events:measures(activity.exercise).slice(0,activity.openingBars).flatMap(b=>b.map(x=>x.event))} : null;
    const answer=id===1 ? `<p>${activity.exercise.events.map(e=>noteName(e.right[0].midi)).join(' · ')}</p>` : notation(activity.exercise,showFingering,{playable:true});
    return `<section class="lesson-ear-card" data-ear-id="${activity.id}"><h4>${esc(activity.title)}</h4><p>${esc(activity.prompt)}</p><button class="text-button dark" data-action="ear-anchor" data-note-anchor="${anchor}">Hear ${esc(noteName(anchor))} as a reference</button>${opening?`<div class="ear-opening"><p class="fine">Written opening · bar 1</p>${notation(opening,showFingering,{playable:true})}</div>`:''}${lessonAudioControls(tempo,`<button class="button small outline" data-action="ear-audio" data-part="whole" aria-keyshortcuts="Space">▷ Listen to phrase</button>${opening?'<button class="button small outline" data-action="ear-audio" data-part="ending">▷ Listen to ending</button>':''}`)}<button class="button small outline" data-action="ear-answer" aria-expanded="false">Reveal answer</button><div class="ear-answer" hidden>${answer}<p>${esc(activity.check)}</p></div></section>`;
  }).join('')}</section>`;
}

// Headings define the practice order. Keep the existing figures in place so
// their audio still uses the original reference indices, even after a jump.
export function groupLessonTasks(root) {
  const tasks = [];
  let section;
  const start = title => {
    section = document.createElement('section');
    section.className = 'lesson-task';
    section.dataset.title = title;
    section.hidden = true;
    tasks.push(section);
  };
  const extra = root.querySelector('.lesson-extra');
  extra?.remove();
  for (const node of [...root.children]) {
    if (node.matches('h3,h4')) {
      if (node.textContent === 'Your goal') continue;
      if (section?.dataset.title === 'Introduction') section.dataset.title = node.textContent;
      else start(node.textContent);
      node.remove();
      continue;
    }
    if (node.matches('.lesson-listening')) {
      start('Listening practice');
      node.querySelector('h3')?.remove();
    }
    if (!section) start('Introduction');
    section.append(node);
  }
  root.replaceChildren(...tasks);
  return {tasks, extra};
}
