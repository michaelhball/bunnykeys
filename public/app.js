import { FlashcardReview } from './flashcards.js';
import { MidiMonitor } from './midi-monitor.js';
import { MidiLesson } from './midi-lesson.js';
import { groupLessonTasks, lessonGuide, lessonBody, scoreReferences, lessonAudioEvents, listeningExercises } from './lesson-guide.js';
import { PracticeRecorder } from './recording.js';
import { pianoNavigation, pianoPosition, pianoStepsView } from './piano-view.js';
import { SoundEngine } from './sound.js';
import { markdown, escapeHtml as esc } from './markdown.js';
import { MelodyPlayer } from './playback.js';
import { musicPlayer, handNotes, notation, lessonStudies } from './music.js';
import { performancePlayer, installScoreSeeking, scoreStep, selectPassage, lyricIndexAt, referenceTempo, songTempo, tempoReference } from './performance.js';

const $ = selector => document.querySelector(selector);
let course, state, currentLesson, currentSong, currentExercise, recorder, flashcardReview, midiMonitor, midiLesson, routeVersion = 0;
const sound = new SoundEngine();
let metronome = null, beat = 0;
let melodyTempo = 60, tempoWrites = Promise.resolve();
let currentStep = 0, songPassage = 'opening', playingHand = 'both', repeatPassage = false;
let stepFrames = new Map(), selectedStepFrame;
let localAudioTarget, localAudioButton, localAudioOffset=0, localCountIn=0, audioGeneration=0;
let pendingPlayback, pausedLesson;
const heldVoices = new Map();

let elapsed = 0, timerStarted = null, practiceTimer = null;
let draftTimeout, draftQueue = Promise.resolve(), sessionId, formLesson;
const main = $('#main');
const dialog = $('#journal-dialog');
const melodyPlayer = new MelodyPlayer({
  onNote(event, index, duration) {
    currentStep=index;
    if (currentExercise?.timeline) {
      const notes = ['right','left'].filter(hand=>playingHand==='both'||hand===playingHand).flatMap(hand=>handNotes(event,hand));
      for (const [id,voice] of heldVoices) if (!notes.some(n=>n.id===id)) { voice(); heldVoices.delete(id); }
      for (const note of notes) if (!heldVoices.has(note.id)) heldVoices.set(note.id, sustainedTone(note.midi));
      if ($('#playback-position')) $('#playback-position').textContent = pianoPosition(currentExercise,index).split(' · position ')[0];
    } else silenceTones();
    document.querySelectorAll('.piano-key.sounding').forEach(key => { key.classList.remove('sounding'); key.querySelector('.key-finger').textContent = ''; });
    for (const hand of ['right', 'left']) for (const note of handNotes(event, hand)) {
      if ((currentExercise?.timeline || currentSong) && playingHand!=='both' && playingHand!==hand) continue;
      if (!currentExercise?.timeline) tone(note.midi, duration * .85);
      const key = document.querySelector(`[data-hand="${hand}"] [data-note="${note.midi}"]`);
      if (key) { key.classList.add('sounding'); key.querySelector('.key-finger').textContent = note.finger || ''; }
    }
    updatePianoPosition(); syncScore(event);
    document.querySelectorAll('#lesson-player [data-sequence], #song-score [data-sequence]').forEach(x => x.classList.toggle('sounding', Number(x.dataset.sequence) === index));
  },
  onStop(finished) {
    silenceTones();
    if (finished) currentStep=0;
    document.querySelectorAll('[data-sequence].sounding, .piano-key.sounding').forEach(x => x.classList.remove('sounding'));
    document.querySelectorAll('.key-finger').forEach(x => x.textContent = '');
    if ($('[data-action="melody"]')) $('[data-action="melody"]').textContent = '▷ Listen';
    previewPiano();
    document.querySelectorAll('.score-marker').forEach(dot=>dot.remove());
    if (finished && repeatPassage && currentExercise?.timeline) { melodyPlayer.start(currentExercise.events,melodyTempo); if ($('[data-action="melody"]')) $('[data-action="melody"]').textContent='■ Stop'; }
  }
});
const localAudioPlayer = new MelodyPlayer({
  onNote(event,index,duration) {
    silenceTones();
    const status=localAudioTarget?.querySelector('.lesson-audio-status');
    if(event.countIn) {
      tone(event.countIn===1?86:79,.07,true);
      if(status)status.textContent=`Count in: ${event.countIn} of 4`;
      return;
    }
    const attack = localAudioTarget?.querySelector('[data-synth="attack"]');
    const pad = attack && {attack:Number(attack.value), cutoff:Number(localAudioTarget.querySelector('[data-synth="cutoff"]').value)};
    for(const hand of ['right','left'])for(const note of handNotes(event,hand)) {
      sound.start(note.midi,{duration:duration*.85, ...(pad ? {pad} : {})});
    }
    localAudioTarget?.querySelectorAll('.score-event').forEach(el=>el.classList.toggle('sounding',Number(el.dataset.sequence)===index-localCountIn+localAudioOffset));
    if(status)status.textContent='Playing';
    const current=localAudioTarget?.querySelector('.score-event.sounding');
    if(current && localAudioTarget.classList.contains('long-score')) {
      const row=current.closest('.score-scroll'), box=row.getBoundingClientRect();
      if(box.bottom>innerHeight || box.top<0) row.scrollIntoView({block:'center',behavior:'instant'});
    }
  },
  onStop(finished) {
    silenceTones();
    localAudioTarget?.querySelectorAll('.sounding').forEach(el=>el.classList.remove('sounding'));
    localAudioTarget?.classList.remove('audio-playing');
    if(localAudioButton)localAudioButton.textContent=localAudioButton.dataset.idleLabel;
    const status=localAudioTarget?.querySelector('.lesson-audio-status');
    if(status)status.textContent=finished?(localAudioTarget.matches('.lesson-ear-card')?'Your turn. Play it, then reveal the answer.':'Finished.'):'';
  }
});

async function api(path, method = 'GET', body) {
  const response = await fetch(`/api/${path}`, { method, headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-Bunnykeys-Local': '1' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
function toast(message, error = false) {
  const el = $('#toast'); el.textContent = message; el.className = `visible${error ? ' error' : ''}`;
  clearTimeout(toast.timeout); toast.timeout = setTimeout(() => el.className = '', 5000);
}
function totalMinutes() { return state.sessions.reduce((sum, x) => sum + x.minutes, 0); }
function updateStats() { $('#practice-total').textContent = state.sessions.length ? `${totalMinutes()} minutes practised · ${state.sessions.length} session${state.sessions.length === 1 ? '' : 's'}` : 'No sessions logged'; }
function badge(text, kind = '') { return `<span class="badge ${kind}">${esc(text)}</span>`; }
function intro(kicker, title, description, action = '') { return `<div class="page-intro"><div><p class="eyebrow">${esc(kicker)}</p><h1>${esc(title)}</h1><p class="lede">${esc(description)}</p></div>${action}</div>`; }
function lessonName(id) { return course.lessons.find(x => x.id === id)?.title || `Lesson ${id}`; }
function date(value) { return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value)); }

function keyboard(octave = 4) {
  const white = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  return `<div class="keyboard" role="group" aria-label="Playable octave starting at C${octave}">${white.map((note, i) => `<button class="white-key ${i < 3 ? 'focus-key' : ''}" data-note="${[60, 62, 64, 65, 67, 69, 71][i] + (octave - 4) * 12}" aria-label="Play ${note}${octave}"><span>${note}</span></button>`).join('')}${[[61, 1, 'C sharp'], [63, 2, 'D sharp'], [66, 4, 'F sharp'], [68, 5, 'G sharp'], [70, 6, 'A sharp']].map(([midi, pos, name]) => `<button class="black-key black-${pos}" data-note="${midi + (octave - 4) * 12}" aria-label="Play ${name}${octave}"></button>`).join('')}</div>`;
}
function toolsCard() {
  return `<section class="card tools-card"><h2>Timer and metronome</h2>
    <div class="tool-row"><div><span class="tool-label">Practice timer</span><strong id="timer-display">${timerText()}</strong></div><button class="button small outline" data-action="timer" id="timer-button">${timerStarted ? 'Pause' : 'Start'}</button></div>
    <div class="tool-row"><div><label class="tool-label" for="tempo">Metronome</label><div class="tempo-control"><input id="tempo" type="number" min="30" max="180" value="${state.settings?.tempo || 60}" aria-label="Metronome beats per minute"><span>bpm</span></div></div><button class="button small outline" data-action="metronome" id="metro-button">Start</button></div>
    <div class="beats" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p class="fine">Choose a pace that gives you time to hear and prepare the next note.</p>
  </section>`;
}
function checkpoints(item) {
  const checked = state.checkpoints[item.id] || [];
  const done = state.completed.includes(item.id);
  return `<section class="card checkpoint-card"><h2>Check your progress</h2><p class="muted">Check each skill again in a later practice session.</p>
    <div class="checkpoint-list">${item.checkpoints.map((text, i) => `<label><input type="checkbox" data-checkpoint="${i}" ${checked.includes(i) ? 'checked' : ''}><span>${esc(text)}</span></label>`).join('')}</div>
    <button class="button ${done ? 'outline' : 'primary'} full" data-action="complete" data-id="${item.id}">${done ? 'Reopen this lesson' : 'Mark lesson complete'}</button>
    <p class="fine" id="completion-note">${done ? 'Lesson marked complete.' : 'Mark complete when you can repeat these tasks reliably.'}</p></section>`;
}
function lessonNavigation(item) {
  const previous = course.lessons.filter(x => x.id < item.id && x.file).at(-1);
  const next = course.lessons.find(x => x.id > item.id && x.file);
  return `<section class="card lesson-navigation"><h2>Lessons</h2>${previous ? `<a class="button outline full" href="#lesson/${previous.id}">← Lesson ${previous.id}</a>` : ''}${next ? `<a class="button primary full" href="#lesson/${next.id}">Next: Lesson ${next.id} →</a><p class="fine">You can continue in the same session.</p>` : '<p class="fine"><a href="#songs">Choose a song</a> or <a href="#course">revisit an earlier lesson</a>.</p>'}</section>`;
}
function lessonFingering(id) { return state.settings.lessonFingerings?.[id] ?? id <= 6; }
function lessonPlayer(item) {
  const view = item.defaultView || 'notes';
  const studies=lessonStudies(item),selected=studies.find(s=>s.exercise===currentExercise)||studies[0];
  const picker=studies.length>1?`<div class="lesson-study-picker"><h2>Full exercises</h2><div id="lesson-study" class="lesson-exercises" role="group" aria-label="Choose an exercise" data-study="${esc(selected.id)}">${studies.map(s=>`<button class="button outline ${s.id===selected.id?'selected':''}" data-action="lesson-study" data-study="${esc(s.id)}" aria-pressed="${s.id===selected.id}">${esc(s.title)}</button>`).join('')}</div></div>`:'';
  const guide = item.id === 2 ? staffGuide() : lessonGuide(item.id);
  return `<section class="card melody-card" id="lesson-player-start"><button class="text-button dark" data-action="lesson-return">← Back to current step</button>${picker || '<h2>Full exercise</h2>'}${guide?`<details class="lesson-help"><summary>Hand position and reading guide</summary>${guide}</details>`:''}${studies.length>1?`<details class="lesson-help"><summary>Practice tips for the selected exercise</summary><div id="study-instructions" class="study-instructions">${markdown(selected.instructions)}</div></details>`:''}<div class="song-view-controls" role="group" aria-label="Music display">${[['notes','Piano view'],['notation','Sheet music']].map(([v,label]) => `<button class="button small outline ${view === v ? 'selected' : ''}" data-action="lesson-view" data-view="${v}" aria-pressed="${view === v}">${label}</button>`).join('')}<button class="button small outline" data-action="lesson-fingering" aria-pressed="${lessonFingering(item.id)}" ${view === 'notation' ? '' : 'hidden'}>${lessonFingering(item.id) ? 'Hide' : 'Show'} fingering</button></div><div id="lesson-player">${musicPlayer(currentExercise, melodyTempo, view, state.settings.soundPreset, lessonFingering(item.id))}</div></section>`;
}
function staffGuide() {
  const exercise = { title: 'Middle C, D, and E on the treble staff', events: [{beats:1,right:[{midi:60,finger:1}]},{beats:1,right:[{midi:62,finger:2}]},{beats:1,right:[{midi:64,finger:3}]},{beats:1,right:[{midi:60,finger:1}]}] };
  return `<section class="staff-guide"><h2>Reading the treble staff</h2><p>A staff has five lines and four spaces between them. Count from the bottom. The treble clef is also called the G clef: its curl marks G4 on the second line. Read pitch from the oval notehead, not the stem.</p>${notation(exercise)}<div class="staff-landmarks"><p><strong>C4 · middle C</strong><br>On the short extra line below the staff.</p><p><strong>D4</strong><br>In the space just below the bottom line.</p><p><strong>E4</strong><br>On the bottom line.</p></div><p class="fine">The numbers above the notes are right-hand fingers: thumb 1, index 2, middle 3. In the exercise below, read the note's vertical position.</p></section>`;
}
async function showLesson(id, today) {
  const version = routeVersion;
  const item = await api(`lessons/${id}`);
  if (version !== routeVersion) return;
  currentLesson = item;
  melodyTempo = state.settings.melodyTempo || 60;
  if (!item.markdown) {
    main.innerHTML = `${intro(`LESSON ${item.id} · PLANNED`, item.title, item.description)}<div class="planned-card card"><h2>Lesson not written yet</h2><p>This topic is planned. The exercises will be added based on your progress.</p><p>To work on this topic sooner, mention it at your next check-in.</p><a href="#today" class="button primary">Back to your current lesson →</a></div>`;
    return;
  }
  const isActive = state.activeLesson === item.id;
  currentExercise = (lessonStudies(item).find(s=>s.id===state.settings.lessonStudies?.[item.id]) || lessonStudies(item)[0]).exercise;
  const label = today ? new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase() + ' · ' : '';
  const fingers = lessonFingering(item.id);
  main.innerHTML = `<div class="guided-lesson" data-lesson="${item.id}">
    <header class="guided-header">
      <div><p class="eyebrow">${esc(label)}LESSON ${item.id} · ${item.duration || 20} MIN</p><h1>${esc(item.title)}</h1></div>
      <button class="text-button dark" data-action="log" data-id="${item.id}">Log a session ↗</button>
    </header>
    <div id="lesson-guide" class="card">
      <div class="task-bar">
        <label class="task-jump"><span id="task-count"></span><select id="task-select" aria-label="Go to step"></select></label>
        ${item.id === 1 ? '' : `<button class="text-button dark" data-action="guide-fingering" aria-pressed="${fingers}">${fingers ? 'Hide' : 'Show'} fingering</button>`}
      </div>
      <progress id="task-progress" aria-label="Current step"></progress>
      <h2 tabindex="-1" id="task-title"></h2>
      <article class="lesson-body" id="lesson-steps"></article>
      <div id="task-finish" hidden>${checkpoints(item)}<div id="extra-practice" class="lesson-body"></div></div>
      <div class="task-nav">
        <button class="button outline" data-action="task-back">← Back</button>
        <button class="button primary" data-action="task-next"></button>
      </div>
    </div>
    <div class="lesson-shortcuts">
      <button class="text-button dark" data-action="full-player">Full player & MIDI</button>
      <details class="practice-tools"><summary>Timer & metronome</summary>${toolsCard()}</details>
    </div>
    <div id="player-panel" hidden>${lessonPlayer(item)}</div>
    <div id="lesson-end" hidden>${flashcardLessonCard(item)}${lessonNavigation(item)}</div>
    ${!isActive ? `<button class="text-button dark" data-action="set-active" data-id="${item.id}">Make this my current lesson</button>` : ''}
  </div>`;
  buildGuide(state.settings.lessonSteps?.[id] ?? 0);
  updateTimer(); installPianoNavigation(); installMidiLesson();
}

function buildGuide(selected) {
  const root = $('#lesson-steps');
  root.innerHTML = lessonBody(currentLesson, course.lessons, lessonFingering(currentLesson.id), melodyTempo);
  const {tasks, extra} = groupLessonTasks(root);
  if (currentLesson.id === 1) tasks[0].insertAdjacentHTML('afterbegin',`<div class="hero-visual">${keyboard()}</div>`);
  $('#extra-practice').replaceChildren(...(extra ? [extra] : []));
  const names = [...tasks.map(section=>section.dataset.title), 'Check your progress'];
  $('#task-select').replaceChildren(...names.map((name,i)=>new Option(`${i+1}. ${name}`, i)));
  $('#task-progress').max = names.length;
  displayTask(selected < names.length ? selected : 0);
}

function displayTask(index) {
  const select = $('#task-select');
  select.selectedIndex = index;
  const last = index === select.length - 1;
  $('#task-title').textContent = select.options[index].text.replace(/^\d+\. /,'');
  $('#task-count').textContent = `Step ${index+1} of ${select.length}`;
  $('#task-progress').value = index+1;
  document.querySelectorAll('#lesson-steps > .lesson-task').forEach((section,i)=>section.hidden=i!==index);
  $('#task-finish').hidden = $('#lesson-end').hidden = !last;
  $('[data-action="task-back"]').disabled = index === 0;
  const next = $('[data-action="task-next"]');
  next.hidden = last;
  if (!last) next.textContent = 'Next · ' + select.options[index+1].text.replace(/^\d+\. /,'') + ' →';
  const active = last ? $('#task-finish') : $('#lesson-steps .lesson-task:not([hidden])');
  $('[data-action="guide-fingering"]')?.toggleAttribute('hidden', !active.querySelector('.lesson-score-reference'));
}

let stepWrites = Promise.resolve();
async function goToTask(index) {
  const lessonId = currentLesson.id;
  stopSounds();
  displayTask(index);
  $('#task-title').focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
  state.settings.lessonSteps ??= {};
  state.settings.lessonSteps[lessonId] = index;
  stepWrites = stepWrites.catch(()=>{}).then(()=>api('settings','PUT',{lessonStep:{lessonId,index}}));
  await stepWrites;
}

function showPlayer(visible) {
  stopSounds();
  $('#player-panel').hidden = !visible;
  $('#lesson-guide').hidden = $('.lesson-shortcuts').hidden = visible;
  $('#lesson-end').hidden = visible || $('#task-finish').hidden;
  window.scrollTo({top:0,behavior:'instant'});
}
function showCourse() {
  currentLesson = null;
  main.innerHTML = `${intro('LESSON PLAN', 'Piano course', 'Choose a lesson to start or resume it.')}<div class="course-summary"><span><strong>${state.completed.length}</strong> lessons completed</span><span><strong>${course.lessons.filter(x => x.file).length}</strong> lessons available</span><span>Reading and improvisation throughout</span></div><div class="modules">${course.modules.map(mod => `<section class="course-module"><div class="module-heading"><span class="module-number">0${mod.id}</span><div><h2>${esc(mod.title)}</h2><p>${esc(mod.subtitle)}</p></div><span class="range">${String(mod.from).padStart(2, '0')}—${mod.to}</span></div><div class="lesson-list">${course.lessons.filter(x => x.id >= mod.from && x.id <= mod.to).map(x => `<a class="lesson-row ${x.id === state.activeLesson ? 'current' : ''}" href="#lesson/${x.id}"><span class="lesson-number">${state.completed.includes(x.id) ? '✓' : String(x.id).padStart(2, '0')}</span><div><strong>${esc(x.title)}</strong><small>${esc(x.focus)}</small></div>${badge(state.completed.includes(x.id) ? 'Completed' : x.id === state.activeLesson ? 'Current lesson' : x.file ? 'Ready' : 'Planned', x.file ? 'green' : 'subtle')}<span class="row-arrow">↗</span></a>`).join('')}</div></section>`).join('')}</div>`;
}
function checkinText(session) {
  return `Piano check-in · Lesson ${session.lessonId}: ${lessonName(session.lessonId)}\nDate: ${date(session.createdAt)} · ${session.minutes} minutes\nPractice felt: ${session.feeling}\nWhat went well: ${session.worked || 'Not noted'}\nWhat needs attention: ${session.sticky || 'Not noted'}\nWhat I want to explore next: ${session.next || 'Continue the course'}\nCheckpoints marked: ${(state.checkpoints[session.lessonId] || []).length}\nPlease use this to adjust my next piano assignment.`;
}
function showJournal() {
  currentLesson = null;
  main.innerHTML = `${intro('PRACTICE RECORD', 'Practice journal', 'Record your practice time, progress, and questions for the next lesson.', '<button class="button primary" data-action="log">+ Log a session</button>')}<div class="journal-stats"><div><strong>${state.sessions.length}</strong><span>practice sessions</span></div><div><strong>${totalMinutes()}</strong><span>minutes practised</span></div><div><strong>${state.completed.length}</strong><span>lessons completed</span></div></div>${state.sessions.length ? `<div class="journal-entries">${state.sessions.map(s => `<article class="card journal-entry"><div class="entry-heading"><div><span class="eyebrow">${esc(date(s.createdAt))} · ${s.minutes} MINUTES</span><h2>${esc(lessonName(s.lessonId))}</h2></div>${badge({ good: 'Good', mixed: 'Mixed', challenging: 'Difficult' }[s.feeling], 'subtle')}</div>${[['What went well', s.worked], ['What needs attention', s.sticky], ['Next time', s.next]].filter(([, v]) => v).map(([label, value]) => `<div class="journal-thought"><h3>${label}</h3><p>${esc(value)}</p></div>`).join('')}<button class="text-button dark" data-action="copy-checkin" data-id="${esc(s.id)}">Copy check-in for our conversation ↗</button></article>`).join('')}</div>` : `<section class="card empty-state"><h2>No sessions logged</h2><p>After practising, record what improved and what needs more work.</p><button class="button primary" data-action="log">Log your first session</button></section>`}`;
}
function flashcardLessonCard(item) {
  return `<section class="card"><h2>Theory flashcards</h2><p>Review the facts from your lessons. Your deck follows your course progress.</p><a class="button outline full" href="#flashcards">Study flashcards</a><p class="fine">Choose categories, practise staff reading, or answer with a MIDI keyboard.</p></section>`;
}
async function showFlashcards() {
  currentLesson=null;
  flashcardReview=new FlashcardReview({
    root:main,api,preferred:state.settings.midiMonitor?.deviceId,
    saveMidiDevice:deviceId=>saveMidiSettings({range:'follow',preset:'piano',...state.settings.midiMonitor,deviceId})
  });
  await flashcardReview.load();
}
function showResources() {
  currentLesson = null;
  main.innerHTML = `${intro('SUPPLEMENTARY MATERIAL', 'Resources', 'Demonstrations, exercises, and reference material used in the course. Follow the links assigned in each lesson.')}<div class="resource-grid">${course.resources.map((r, i) => `<article class="card resource-card"><div class="resource-top">${badge(r.type, 'subtle')}</div><p class="eyebrow">${esc(r.role)}</p><h2>${esc(r.name)}</h2><p>${esc(r.description)}</p><a class="text-link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Visit resource ↗</a></article>`).join('')}</div>`;
}
async function showSongs(id) {
  currentLesson = null;
  const version = routeVersion;
  if (!id) {
    const library = await api('songs');
    if (version !== routeVersion) return;
    const categories = [...new Set(library.songs.map(song => song.category || 'Other'))];
    main.innerHTML = `${intro('SONG LIBRARY', 'Songs', 'Sheet music, piano visualisers, and practice instructions.')}<p class="muted song-request-note">To add a song, tell me its title and artist in our conversation.</p>${categories.map(category => `<section class="song-category"><h2>${esc(category)}</h2><div class="song-list">${library.songs.filter(song => (song.category || 'Other') === category).map(song => `<a class="card song-card" href="#song/${esc(song.id)}"><div>${badge(song.status, 'subtle')}<h3>${esc(song.title)}</h3><p>${esc(song.artist)}</p><p class="muted">${esc(song.summary)}</p></div><span class="text-link">Open song →</span></a>`).join('')}</div></section>`).join('')}`;
    return;
  }
  const song = await api(`songs/${encodeURIComponent(id)}`);
  if (version !== routeVersion) return;
  currentSong = song;
  if (!song.exercise) {
    main.innerHTML = `<a class="text-link" href="#songs">← All songs</a>${intro(song.artist,song.title,song.summary)}<section class="card lesson-body song-material"><h2>${esc(song.materialTitle)}</h2><p>${esc(song.materialDescription)}</p>${tempoReference(song)}${markdown(song.practice)}</section>`;
    return;
  }
  melodyTempo = songTempo(song,state.settings);
  playingHand = state.settings.songHands || 'both';
  songPassage = song.defaultPassage || 'opening'; currentExercise = song.exercise.timeline ? selectPassage(song.exercise, songPassage) : song.exercise;
  main.innerHTML = `<a class="text-link" href="#songs">← All songs</a>${intro(song.artist, song.title, song.summary)}<section class="card song-material"><div class="section-top"><div><h2>${esc(song.materialTitle)}</h2><p class="muted">${esc(song.materialDescription)}</p></div></div><div class="song-view-controls" role="group" aria-label="Music display"><button class="button small outline" data-action="song-view" data-view="notes" aria-controls="song-score">Piano view</button><button class="button small outline" data-action="song-view" data-view="steps" aria-controls="song-score">All steps</button><button class="button small outline" data-action="song-view" data-view="notation" aria-controls="song-score">Sheet music</button></div><div id="song-score"></div></section><article class="card lesson-body song-practice">${markdown(song.practice)}</article>`;
  renderSongView();
}
function renderSongView() {
  const view = state.settings.songView || 'notes';
  document.querySelectorAll('[data-action="song-view"]').forEach(button => { const selected = button.dataset.view === view; button.setAttribute('aria-pressed', String(selected)); button.classList.toggle('selected', selected); });
  $('#song-score').innerHTML = (currentSong.exercise.timeline ? performancePlayer(currentSong,currentExercise,melodyTempo,view,songPassage,state.settings.soundPreset,state.settings.lyricVerses?.[currentSong.id] || 0,state.settings.songFingerings?.[currentSong.id] ?? false) : musicPlayer(currentExercise, melodyTempo, view, state.settings.soundPreset));
  if (view === 'notation') installScoreSeeking($('#song-score'),currentSong.scoreMap,playPrintedNote);
  stepFrames = new Map(); selectedStepFrame = null;
  if (view === 'steps') {
    if (!$('#song-hands')) $('#song-score').insertAdjacentHTML('afterbegin','<div class="performance-controls"><label>Hands<select id="song-hands"><option value="both">Both hands</option><option value="right">Right hand</option><option value="left">Left hand</option></select></label></div>');
    $('#song-score').insertAdjacentHTML('beforeend',pianoStepsView(currentExercise,playingHand));
    document.querySelectorAll('.piano-step-frame').forEach(frame=>{
      for (let i=Number(frame.dataset.first);i<=Number(frame.dataset.last);i++) stepFrames.set(i,frame);
    });
  }
  installPianoNavigation(); updatePianoPosition();
  if ($('#song-hands')) $('#song-hands').value = playingHand;
  if ($('#song-loop')) $('#song-loop').checked = repeatPassage;
}
async function playPrintedNote(key) {
  try {
    let index=scoreStep(currentExercise,key,currentStep);
    if (index<0) {
      // The engraved pages show the entire song even with a short passage selected.
      const full=selectPassage(currentSong.exercise,'full');
      index=scoreStep(full,key);
      if (index<0) return;
      const follow=$('#follow-score').checked;
      const wordsOpen=$('.score-words')?.open;
      stopSounds();
      currentExercise=full;
      currentStep=index;
      songPassage='full';
      renderSongView();
      $('#follow-score').checked=follow;
      if (wordsOpen) $('.score-words').open=true;
      toast('Switched to the full song to play this note.');
    }
    await playMelody(index);
  } catch(error) { toast(error.message,true); }
}
function stopSounds() {
  midiLesson?.finish(false,'Playback or exercise changed.');
  audioGeneration++;
  pendingPlayback = pausedLesson = null;
  clearInterval(metronome); metronome = null; beat = 0;
  melodyPlayer.stop();
  localAudioPlayer.stop();
  recorder?.stopReplay();
  document.querySelectorAll('.sounding, .beat-active').forEach(x => x.classList.remove('sounding', 'beat-active'));
  if ($('#metro-button')) $('#metro-button').textContent = 'Start';
  if ($('[data-action="melody"]')) $('[data-action="melody"]').textContent = '▷ Listen';
}
async function route() {
  const version=++routeVersion;
  if(midiLesson && !(await midiLesson.leave())) {history.replaceState(null,'',`#lesson/${currentLesson.id}`);toast('Save or download the pending MIDI take before leaving.',true);return;}
  if(version!==routeVersion)return;
  midiLesson?.destroy();midiLesson=null;
  flashcardReview?.destroy(); flashcardReview=null;
  midiMonitor?.destroy(); midiMonitor=null;
  if (recorder && !recorder.active && !recorder.busy && !recorder.pending) recorder.root.remove();
  stopSounds(); currentSong = null; currentExercise = null; currentStep=0; stepFrames.clear(); selectedStepFrame=null;
  const hash = location.hash.slice(1) || 'today';
  const section = hash.startsWith('song/') ? 'songs' : ['course', 'journal', 'songs', 'resources', 'flashcards', 'midi'].includes(hash) ? hash : 'today';
  document.querySelectorAll('[data-nav]').forEach(a => { a.classList.toggle('active', a.dataset.nav === section); if (a.dataset.nav === section) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('#breadcrumb').textContent = { today: 'Your piano practice', course: 'Your course', journal: 'Practice journal', songs: 'Songs', resources: 'Resources', flashcards: 'Flashcards', midi: 'MIDI keyboard' }[section];
  try {
    if (section === 'course') showCourse();
    else if (section === 'journal') {
      showJournal();
      if (!recorder) {
        const panel = document.createElement('section');
        panel.id = 'practice-recordings';
        recorder = new PracticeRecorder(panel, {sound, prepareSound:audioReady, stopPlayback:stopSounds, context:()=>'Practice', notify:toast});
      }
      main.after(recorder.root);
    }
    else if (section === 'songs') await showSongs(hash.startsWith('song/') ? hash.slice(5) : null);
    else if (section === 'resources') showResources();
    else if (section === 'flashcards') await showFlashcards();
    else if (section === 'midi') showMidi();
    else await showLesson(/^lesson\/\d+$/.test(hash) ? Number(hash.split('/')[1]) : state.activeLesson, !hash.startsWith('lesson/'));
    window.scrollTo({ top: 0, behavior: 'instant' });
  } catch (error) { main.innerHTML = `<section class="card empty-state"><h1>Couldn’t open this page.</h1><p>${esc(error.message)}</p><a class="button primary" href="#today">Return to today’s practice</a></section>`; }
}

function installMidiLesson() {
  const connected=!!midiLesson?.monitor.input.access;
  midiLesson?.destroy();
  let root=$('#lesson-midi');
  if(!root){root=document.createElement('details');root.id='lesson-midi';root.className='midi-checker';$('#lesson-player-start').append(root);}
  const study=lessonStudies(currentLesson).find(s=>s.exercise===currentExercise);
  midiLesson=new MidiLesson(root,{lesson:currentLesson,study,tempo:melodyTempo,settings:state.settings.midiMonitor,saveSettings:saveMidiSettings,stopPlayback:stopSounds});
  if(connected)midiLesson.monitor.input.connect(state.settings.midiMonitor?.deviceId).catch(error=>toast(error.message,true));
}
async function saveMidiSettings(settings) {
  const result=await api('settings','PUT',{midiMonitor:settings});
  state.settings.midiMonitor=result.settings.midiMonitor;
}
function showMidi() {
  currentLesson=null;
  main.innerHTML=`${intro('MIDI INPUT','MIDI keyboard','See the notes you play, including chords and sustain.')}<section class="card" id="midi-monitor"></section><section class="card"><h2>Practise with MIDI</h2><p><a href="#flashcards">Flashcards and free study</a>: play the note shown on the staff. Staff questions check the octave too.</p><p><a href="#today">Lessons</a>: open <strong>Check my notes · MIDI</strong> below the exercise. Practise pitches, or make a timed take with optional rhythm and expression targets.</p><p>To save a take, open <a href="#journal">Practice journal</a> and expand <strong>Recordings</strong>, connect MIDI, select the input, then Record. Saved MIDI can be replayed with the site’s sounds or downloaded.</p><p class="fine">MIDI carries note and pedal messages, not your keyboard’s audio. Computer sound is optional; leave it off to use your keyboard’s own speakers.</p></section>`;
  midiMonitor=new MidiMonitor($('#midi-monitor'),{settings:state.settings.midiMonitor,saveSettings:saveMidiSettings});
}
async function audioReady() { await sound.ready(state.settings.soundPreset || 'piano'); }
function tone(midi, duration=.7, quiet=false) { return sound.start(midi,{duration,quiet}); }
function sustainedTone(midi) { return sound.start(midi); }
function silenceTones() { heldVoices.clear(); sound.stopAll(); }
function syncScore(event) {
  const overlays=[...document.querySelectorAll('.score-overlay')];
  if (!overlays.length || !currentSong?.scoreMap) return;
  document.querySelectorAll('.score-marker').forEach(dot=>dot.remove());
  for (const hand of ['right','left']) {
    if (playingHand!=='both' && playingHand!==hand) continue;
    const points=handNotes(event,hand).map(note=>currentSong.scoreMap[note.scoreKey]).filter(Boolean);
    // A chord shares one marker above its highest printed note.
    const unique=new Map();for(const point of points){const key=`${point.page}:${point.x}`;if(!unique.has(key)||unique.get(key).y>point.y)unique.set(key,point);}
    for(const point of unique.values()) {
      const overlay=document.querySelector(`[data-score-page="${point.page}"] .score-overlay`);if(!overlay)continue;
      const marker=document.createElementNS('http://www.w3.org/2000/svg','circle');
      marker.setAttribute('cx',point.x);marker.setAttribute('cy',point.y);marker.setAttribute('r','.65');marker.setAttribute('class','score-marker');overlay.append(marker);
    }
  }
  const marker=document.querySelector('.score-marker');
  if (marker && $('#follow-score')?.checked) {
    const rect=marker.getBoundingClientRect();
    if (rect.top<90 || rect.bottom>window.innerHeight-30) window.scrollBy({top:rect.top-150,behavior:'smooth'});
  }
}
function installPianoNavigation() {
  const keyboards=document.querySelector('.player-keyboards');
  if (!keyboards || !currentExercise) return;
  keyboards.insertAdjacentHTML('beforebegin',pianoNavigation(currentExercise,currentStep));
  previewPiano();
}
function updatePianoPosition() {
  if (!currentExercise) return;
  const event=currentExercise.events[currentStep]; if (!event) return;
  const frame=stepFrames.get(currentStep);
  if (frame !== selectedStepFrame) {
    selectedStepFrame?.classList.remove('is-current'); selectedStepFrame?.setAttribute('aria-pressed','false');
    frame?.classList.add('is-current'); frame?.setAttribute('aria-pressed','true'); selectedStepFrame=frame;
  }
  const panel=$('.lyrics-panel');
  if (panel && currentExercise.automaticVerses && Number(panel.dataset.displayedVerse)!==event.verse) {
    const lines=currentSong.lyrics.verses[event.verse];
    panel.querySelector('.lyric-lines').replaceChildren(...lines.map((text,i)=>{const p=document.createElement('p');p.dataset.lyricLine=i;p.textContent=text;return p;}));
    panel.dataset.displayedVerse=event.verse;
    if ($('#lyric-verse')) $('#lyric-verse').value=event.verse;
  }
  const lyricIndex = lyricIndexAt(currentSong?.lyrics,event,currentExercise.meter?.[0] || 4);
  document.querySelectorAll('[data-lyric-line]').forEach(line => line.classList.toggle('current-lyric',Number(line.dataset.lyricLine) === lyricIndex));
  if ($('#piano-position')) $('#piano-position').value=currentStep;
  if ($('#piano-step-label')) $('#piano-step-label').textContent=pianoPosition(currentExercise,currentStep);
  if ($('#piano-bar')) $('#piano-bar').value=event.bar;
  document.querySelectorAll('[data-action="piano-step"]').forEach(button=>button.disabled=Number(button.dataset.delta)<0?currentStep===0:currentStep===currentExercise.events.length-1);
}
function previewPiano() {
  updatePianoPosition();
  if (!document.querySelector('.player-keyboards') || !currentExercise?.events[currentStep]) return;
  const event=currentExercise.events[currentStep];
  document.querySelectorAll('.piano-key[data-note]').forEach(key=>{key.classList.remove('sounding');key.querySelector('.key-finger').textContent='';});
  for (const hand of ['right','left']) for (const note of handNotes(event,hand)) {
    if (currentExercise.timeline && playingHand!=='both' && playingHand!==hand) continue;
    const key=document.querySelector(`[data-hand="${hand}"] [data-note="${note.midi}"]`);
    if (key) {key.classList.add('sounding');key.querySelector('.key-finger').textContent=note.finger||'';}
  }
}
document.addEventListener('input',event=>{if(event.target.id==='piano-position'){const next=Number(event.target.value);stopSounds();currentStep=next;previewPiano();}});
function flashKey(midi) {
  const key = document.querySelector(`[data-note="${midi}"]`); if (!key) return;
  key.classList.add('sounding'); setTimeout(() => key.classList.remove('sounding'), 350);
}
// Audio decoding may still be in progress when another note is clicked or Space is pressed.
async function preparePlayback(button) {
  stopSounds();
  const generation = audioGeneration, version = routeVersion;
  pendingPlayback = button;
  try {
    await audioReady();
    return generation === audioGeneration && version === routeVersion && button.isConnected;
  } finally {
    if (generation === audioGeneration) pendingPlayback = null;
  }
}
function pausePlayback() {
  const offset = localAudioPlayer.index - localCountIn;
  const paused = localAudioPlayer.playing && offset >= 0
    ? {button:localAudioButton, from:localAudioOffset + offset} : null;
  stopSounds();
  pausedLesson = paused;
}
async function playMelody(from) {
  const button = $('[data-action="melody"]');
  if (from === undefined && (melodyPlayer.playing || pendingPlayback === button)) return pausePlayback();
  if (!button || !currentExercise || !await preparePlayback(button)) return;
  melodyPlayer.start(currentExercise.events, melodyTempo, from ?? currentStep);
  button.textContent = '■ Stop';
}
async function playLessonAudio(button, from) {
  if (from === undefined && ((localAudioPlayer.playing && localAudioButton === button) || pendingPlayback === button)) return pausePlayback();
  let exercise, hands, countIn;
  let offset = from ?? 0;
  const target=button.closest('.lesson-score-reference, .lesson-ear-card');
  if(button.dataset.action==='lesson-audio') {
    const ref=scoreReferences(currentLesson,course.lessons)[Number(target.dataset.referenceIndex)];
    exercise=ref.exercise;
    hands=button.dataset.part==='bass'?['left']:ref.hands;
    countIn=!!exercise.countIn;
  } else {
    const activity=listeningExercises[currentLesson.id].find(a=>a.id===target.dataset.earId);
    exercise=activity.exercise;countIn=true;
    if(from === undefined && button.dataset.part==='ending') {
      let beats=0;
      while(beats<activity.openingBars*4){beats+=exercise.events[offset].beats;offset++;}
    }
  }
  // Direct starts and resumes skip the introductory clicks, even on listening cards.
  if (from !== undefined) countIn=false;
  if (!exercise.events[offset] || !await preparePlayback(button)) return;
  localAudioTarget=target;localAudioButton=button;localAudioOffset=offset;localCountIn=countIn?4:0;
  button.dataset.idleLabel ||= button.textContent;
  const excerpt = {...exercise,events:exercise.events.slice(offset)};
  localAudioPlayer.start(lessonAudioEvents(excerpt,hands,countIn),melodyTempo);
  target.classList.add('audio-playing');button.textContent='■ Stop';
}

const audioButtons = '[data-action="melody"],[data-action="lesson-audio"],[data-action="ear-audio"]';
function visiblePlayButton() {
  // A step can have several examples. Prefer the one nearest the middle of the window.
  const visible = [...main.querySelectorAll(audioButtons)].filter(b => b.getClientRects().length);
  if (visible.includes(pausedLesson?.button)) return pausedLesson.button;
  const distance = button => {
    const box = (button.closest('figure,.lesson-ear-card') || button).getBoundingClientRect();
    return Math.max(0,box.top-innerHeight/2,innerHeight/2-box.bottom);
  };
  return visible.sort((a,b)=>distance(a)-distance(b))[0];
}
function startFromScore(note) {
  const index = Number(note.dataset.sequence);
  const target = note.closest('.lesson-score-reference, .lesson-ear-card');
  if (!target) return playMelody(index);
  const button = localAudioPlayer.playing && target === localAudioTarget && localAudioButton.dataset.part === 'bass'
    ? localAudioButton : target.querySelector(audioButtons);
  return playLessonAudio(button,index);
}
document.addEventListener('keydown', async event => {
  if (event.key !== ' ' || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey ||
      event.metaKey || event.shiftKey || dialog.open || midiLesson?.active) return;
  const target=event.target;
  const focused=target.closest(audioButtons);
  if (!focused && (target.isContentEditable || target.closest('input,textarea,select,button,a,summary,[role="button"],[role="slider"],audio,video'))) return;
  const button=focused || visiblePlayButton();
  if (!button && !pendingPlayback && !localAudioPlayer.playing && !melodyPlayer.playing) return;
  event.preventDefault();
  if (event.repeat) return;
  if (pendingPlayback || localAudioPlayer.playing || melodyPlayer.playing) return pausePlayback();
  try {
    if (button.dataset.action === 'melody') await playMelody();
    else await playLessonAudio(button,pausedLesson?.button === button ? pausedLesson.from : undefined);
  } catch (error) { toast(error.message,true); }
});
function changeMelodyTempo(input, reset=false) {
  const songId = currentSong?.id;
  const tempo = reset ? referenceTempo(currentSong) : Math.min(180, Math.max(30, Math.round(Number(input.value) || 60)));
  input.value = tempo;
  melodyTempo = tempo;
  melodyPlayer.setTempo(tempo);
  localAudioPlayer.setTempo(tempo);
  document.querySelectorAll('#melody-tempo,.lesson-audio-tempo').forEach(el=>{el.value=tempo;});
  let setting;
  if (songId) {
    state.settings.songTempos ??= {};
    if (reset) delete state.settings.songTempos[songId]; else state.settings.songTempos[songId]=tempo;
    setting={songTempo:{songId,tempo:reset?null:tempo}};
  } else {
    state.settings.melodyTempo = tempo;
    setting={melodyTempo:tempo};
  }
  tempoWrites = tempoWrites.catch(() => {}).then(() => api('settings', 'PUT', setting));
  return tempoWrites;
}
async function toggleMetronome() {
  if (metronome) { stopSounds(); return; }
  await audioReady(); stopSounds();
  const tempo = Math.min(180, Math.max(30, Number($('#tempo').value) || 60)); $('#tempo').value = tempo;
  state = await api('settings', 'PUT', { tempo });
  const tick = () => { tone(beat === 0 ? 86 : 79, .07, true); document.querySelectorAll('.beats i').forEach((x, i) => x.classList.toggle('beat-active', i === beat)); beat = (beat + 1) % 4; };
  tick(); metronome = setInterval(tick, 60000 / tempo); $('#metro-button').textContent = 'Stop';
}
function seconds() { return elapsed + (timerStarted ? (Date.now() - timerStarted) / 1000 : 0); }
function timerText() { const n = Math.floor(seconds()); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; }
function updateTimer() { if ($('#timer-display')) $('#timer-display').textContent = timerText(); }
async function toggleTimer() {
  const next = timerStarted ? { elapsed: seconds(), startedAt: null } : { elapsed, startedAt: Date.now() };
  state = await api('settings', 'PUT', { timer: next });
  elapsed = next.elapsed; timerStarted = next.startedAt; clearInterval(practiceTimer);
  if (timerStarted) practiceTimer = setInterval(updateTimer, 1000);
  if ($('#timer-button')) $('#timer-button').textContent = timerStarted ? 'Pause' : 'Start'; updateTimer();
}
function formData() {
  const form = $('#session-form'); if (!form) return null;
  return Object.fromEntries(new FormData(form));
}
async function queueDraft() {
  clearTimeout(draftTimeout);
  const data = formData(); if (!data) return;
  const id = formLesson;
  $('#draft-status').textContent = 'Saving draft…';
  const job = draftQueue.catch(() => {}).then(() => api(`drafts/${id}`, 'PUT', data));
  draftQueue = job;
  try { const result = await job; state = result; if ($('#draft-status')) $('#draft-status').textContent = 'Draft saved on this computer'; }
  catch (error) { if ($('#draft-status')) $('#draft-status').textContent = 'Draft not saved. Keep this window open and try again.'; throw error; }
}
function openLog(id) {
  formLesson = Number(id || state.activeLesson); sessionId = crypto.randomUUID();
  const draft = state.drafts[formLesson] || { minutes: Math.floor(seconds() / 60) || 20, feeling: 'mixed', worked: '', sticky: '', next: '' };
  dialog.innerHTML = `<form id="session-form"><div class="dialog-heading"><div><p class="eyebrow">LESSON ${formLesson} · PRACTICE NOTE</p><h2 id="dialog-title">Practice session</h2></div><button type="button" class="icon-button" data-action="close-dialog" aria-label="Close practice note">×</button></div><p class="muted">Record your progress and any difficulties to review at the next check-in.</p><div class="form-pair"><label>Minutes at the keyboard<input type="number" name="minutes" min="0" max="600" required value="${Number(draft.minutes)}"></label><label>Practice felt<select name="feeling">${[['good', 'Good'], ['mixed', 'Mixed'], ['challenging', 'Difficult']].map(([v, t]) => `<option value="${v}" ${draft.feeling === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div><label>What went well?<textarea name="worked" maxlength="4000" rows="3" placeholder="Finding C felt easier today…">${esc(draft.worked)}</textarea></label><label>What needs attention?<textarea name="sticky" maxlength="4000" rows="3" placeholder="I pause between the two groups…">${esc(draft.sticky)}</textarea></label><label>What would you like to try next?<textarea name="next" maxlength="4000" rows="2" placeholder="For example: repeat the melody or start reading notes.">${esc(draft.next)}</textarea></label><div class="dialog-bottom"><span class="fine" id="draft-status">${state.drafts[formLesson] ? 'Draft restored from your files' : 'Your notes stay on this computer'}</span><button class="button primary" type="submit">Save session →</button></div></form>`;
  dialog.showModal();
  $('#session-form').addEventListener('input', () => { clearTimeout(draftTimeout); $('#draft-status').textContent = 'Unsaved changes…'; draftTimeout = setTimeout(() => queueDraft().catch(error => toast(error.message, true)), 700); });
  $('#session-form').addEventListener('submit', saveSession);
}
async function closeDialog() {
  if ($('#session-form')) await queueDraft();
  dialog.close();
}
async function saveSession(event) {
  event.preventDefault(); clearTimeout(draftTimeout);
  const form = event.target, button = form.querySelector('[type="submit"]'); button.disabled = true; button.textContent = 'Saving…';
  const data = formData();
  try {
    await draftQueue.catch(() => {});
    state = await api('sessions', 'POST', { ...data, lessonId: formLesson, id: sessionId });
    elapsed = 0; timerStarted = null; clearInterval(practiceTimer); updateTimer();
    if ($('#timer-button')) $('#timer-button').textContent = 'Start';
    dialog.close(); updateStats(); toast('Session saved to your practice journal.');
    if (location.hash === '#journal') showJournal();
    try { state = await api('settings', 'PUT', { timer: { elapsed: 0, startedAt: null } }); }
    catch { toast('Session saved. The timer could not be reset on disk; try pausing it.', true); }
  } catch (error) { toast(error.message, true); button.disabled = false; button.textContent = 'Save session →'; }
}
async function copyCheckin(id) {
  const text = checkinText(state.sessions.find(x => x.id === id));
  try { await navigator.clipboard.writeText(text); toast('Check-in copied. Paste it into our conversation.'); }
  catch {
    dialog.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">Your check-in</h2><button class="icon-button" data-action="close-dialog" aria-label="Close">×</button></div><p>Select and copy this text into our conversation.</p><textarea readonly rows="12">${esc(text)}</textarea>`; dialog.showModal(); dialog.querySelector('textarea').select();
  }
}

async function selectLessonStudy(studyId) {
  const lessonId=currentLesson.id, version=routeVersion;
  if(midiLesson && !(await midiLesson.leave())) {toast('Save or download the pending MIDI take before changing exercise.',true);return;}
  if(version!==routeVersion||currentLesson?.id!==lessonId)return;
  const study=lessonStudies(currentLesson).find(s=>s.id===studyId);
  if (!study) return;
  stopSounds();currentStep=0;currentExercise=study.exercise;
  const picker=$('#lesson-study');
  if(picker) {
    picker.dataset.study=study.id;
    picker.querySelectorAll('button').forEach(button=>{const selected=button.dataset.study===study.id;button.disabled=true;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});
  }
  const view=$('[data-action="lesson-view"][aria-pressed="true"]')?.dataset.view || 'notation';
  if($('#study-instructions'))$('#study-instructions').innerHTML=markdown(study.instructions);
  $('#lesson-player').innerHTML=musicPlayer(currentExercise,melodyTempo,view,state.settings.soundPreset,lessonFingering(lessonId));installPianoNavigation();installMidiLesson();
  try {const result=await api('settings','PUT',{lessonStudy:{lessonId,studyId:study.id}});state.settings.lessonStudies=result.settings.lessonStudies;}
  catch(error) {toast('Exercise changed, but the selection could not be saved: '+error.message,true);}
  finally {if(picker&&version===routeVersion)picker.querySelectorAll('button').forEach(button=>{button.disabled=false;});}
}

document.addEventListener('click', async event => {
  const note = event.target.closest('.notation-display[data-playable] .score-event');
  if (note) {
    if (midiLesson?.active) return;
    try { await startFromScore(note); } catch(error) { toast(error.message,true); }
    return;
  }
  const key = event.target.closest('[data-note]');
  if (key) { try { await audioReady(); tone(Number(key.dataset.note)); flashKey(Number(key.dataset.note)); } catch { toast('Audio is unavailable in this browser.', true); } return; }
  const button = event.target.closest('[data-action]'); if (!button) return;
  const action = button.dataset.action;
  try {
    if (action === 'full-player') showPlayer(true);
    else if (action === 'lesson-return') showPlayer(false);
    else if (action === 'task-next' || action === 'task-back') {
      await goToTask($('#task-select').selectedIndex + (action === 'task-next' ? 1 : -1));
    }
    else if (action === 'log') openLog(button.dataset.id);
    else if (action === 'close-dialog') await closeDialog();
    else if (action === 'copy-checkin') await copyCheckin(button.dataset.id);
    else if (action === 'score-page') { stopSounds(); scorePage=Number(button.dataset.page); $('#timeline-notes').innerHTML=timelineNotes(currentExercise); }
    else if (action === 'piano-step') { stopSounds(); currentStep=Math.max(0,Math.min(currentExercise.events.length-1,currentStep+Number(button.dataset.delta))); previewPiano(); }
    else if (action === 'piano-frame') {
      stopSounds(); currentStep=Number(button.dataset.first); updatePianoPosition();
      const generation=audioGeneration, version=routeVersion;
      const event=currentExercise.events[currentStep];
      await audioReady();
      if (generation===audioGeneration && version===routeVersion) {
        const hands=playingHand==='both'?['right','left']:[playingHand];
        for (const hand of hands) for (const note of handNotes(event,hand)) tone(note.midi,.8);
      }
    }
    else if (action === 'lesson-reference') {
      const version=routeVersion;
      await selectLessonStudy(button.dataset.study);
      if(version===routeVersion) showPlayer(true);
    }
    else if (action === 'lesson-study') await selectLessonStudy(button.dataset.study);
    else if (action === 'lesson-audio' || action === 'ear-audio') await playLessonAudio(button);
    else if (action === 'ear-anchor') {
      stopSounds();const generation=audioGeneration;await audioReady();
      if(generation===audioGeneration)tone(Number(button.dataset.noteAnchor),1);
    }
    else if (action === 'ear-answer') {
      const answer=button.closest('.lesson-ear-card').querySelector('.ear-answer');
      answer.hidden=!answer.hidden;button.setAttribute('aria-expanded',String(!answer.hidden));
      button.textContent=answer.hidden?'Reveal answer':'Hide answer';
    }
    else if (action === 'lesson-view') {
      stopSounds();
      $('#lesson-player').innerHTML = musicPlayer(currentExercise, melodyTempo, button.dataset.view, state.settings.soundPreset, lessonFingering(currentLesson.id)); installPianoNavigation();
      $('[data-action="lesson-fingering"]').hidden = button.dataset.view !== 'notation';
      document.querySelectorAll('[data-action="lesson-view"]').forEach(x => { x.setAttribute('aria-pressed', String(x === button)); x.classList.toggle('selected', x === button); });
    }
    else if (action === 'lesson-fingering' || action === 'guide-fingering') {
      stopSounds();
      const version = routeVersion, id = currentLesson.id, show = !lessonFingering(id);
      const result = await api('settings', 'PUT', { lessonFingering: { lessonId: id, show } });
      state.settings.lessonFingerings = result.settings.lessonFingerings;
      if (version !== routeVersion) return;
      document.querySelectorAll('[data-action="lesson-fingering"], [data-action="guide-fingering"]').forEach(toggle=>{
        toggle.setAttribute('aria-pressed', String(show));
        toggle.textContent = `${show ? 'Hide' : 'Show'} fingering`;
      });
      if ($('[data-action="lesson-view"][aria-pressed="true"]').dataset.view === 'notation') {
        $('#lesson-player').innerHTML = musicPlayer(currentExercise, melodyTempo, 'notation', state.settings.soundPreset, show);
      }
      const extraOpen = $('#extra-practice details')?.open;
      buildGuide($('#task-select').selectedIndex);
      if (extraOpen) $('#extra-practice details').open = true;
    }
    else if (action === 'song-fingering') {
      stopSounds(); button.disabled=true;
      const version=routeVersion, id=currentSong.id, show=!(state.settings.songFingerings?.[id] ?? false);
      const result=await api('settings','PUT',{songFingering:{songId:id,show}});
      state.settings.songFingerings=result.settings.songFingerings;
      if (version===routeVersion && currentSong?.id===id) renderSongView();
    }
    else if (action === 'song-view') {
      stopSounds();
      document.querySelectorAll('[data-action="song-view"]').forEach(x => x.disabled = true);
      const version = routeVersion;
      try {
        const result = await api('settings', 'PUT', { songView: button.dataset.view });
        state.settings.songView = result.settings.songView;
        if (version === routeVersion && currentSong) renderSongView();
      } finally {
        if (version === routeVersion) document.querySelectorAll('[data-action="song-view"]').forEach(x => x.disabled = false);
      }
    }
    else if (action === 'melody') await playMelody();
    else if (action === 'song-tempo-reset') { button.disabled=true; await changeMelodyTempo($('#melody-tempo'),true); button.disabled=false; }
    else if (action === 'metronome') await toggleMetronome();
    else if (action === 'timer') { button.disabled = true; await toggleTimer(); button.disabled = false; }
    else if (action === 'complete') {
      button.disabled = true; const id = Number(button.dataset.id); const completed = !state.completed.includes(id);
      state = await api(`completion/${id}`, 'PUT', { completed });
      button.textContent = completed ? 'Reopen this lesson' : 'Mark lesson complete'; button.classList.toggle('primary', !completed); button.classList.toggle('outline', completed);
      $('#completion-note').textContent = completed ? 'Lesson marked complete.' : 'Mark complete when you can repeat these tasks reliably.';
      updateStats(); button.disabled = false;
      if (completed) {
        const next = course.lessons.find(x => x.id > id && x.file && !state.completed.includes(x.id));
        if (next) { toast(`Lesson ${id} complete. Opening Lesson ${next.id}.`); location.hash = `#lesson/${next.id}`; }
        else { toast('Lesson complete. You have finished the available lesson block.'); await route(); }
      } else toast('Lesson reopened.');
    } else if (action === 'set-active') { state = await api('active', 'PUT', { lessonId: Number(button.dataset.id) }); location.hash = '#today'; }
  } catch (error) { button.disabled = false; toast(error.message, true); }
});
document.addEventListener('change', async event => {
  if (event.target.id === 'task-select') {
    try { await goToTask(event.target.selectedIndex); } catch(error) { toast(error.message,true); }
    return;
  }
  if(event.target.matches('.lesson-audio-tempo')) {
    try {await changeMelodyTempo(event.target);}catch(error){toast(error.message,true);}
  }
  if (event.target.id==='piano-bar') { stopSounds(); currentStep=currentExercise.events.findIndex(e=>e.bar===Number(event.target.value)); previewPiano(); }
  if (event.target.id==='steps-bar') document.getElementById(`steps-bar-${event.target.value}`)?.scrollIntoView({behavior:'instant',block:'start'});
  if (event.target.id === 'sound-preset') {
    const select=event.target, previous=state.settings.soundPreset || 'piano';
    stopSounds(); select.disabled=true;
    try { await sound.ready(select.value); const result=await api('settings','PUT',{soundPreset:select.value}); state.settings.soundPreset=result.settings.soundPreset; }
    catch(error) { select.value=previous; toast(error.message,true); }
    finally { select.disabled=false; }
  }

  if (event.target.id === 'lyric-verse') {
    stopSounds(); const version=routeVersion; const select=event.target; select.disabled=true;
    try { const result=await api('settings','PUT',{lyricVerse:{songId:currentSong.id,verse:Number(select.value)}}); state.settings.lyricVerses=result.settings.lyricVerses; if (version===routeVersion) renderSongView(); }
    catch(error) { select.disabled=false; toast(error.message,true); }
  }
  if (event.target.id === 'song-passage') { stopSounds(); songPassage=event.target.value; currentStep=0; currentExercise=selectPassage(currentSong.exercise,songPassage); renderSongView(); }
  if (event.target.id === 'song-hands') {
    playingHand=event.target.value; stopSounds();
    if (state.settings.songView==='steps') renderSongView(); else previewPiano();
    try {const result=await api('settings','PUT',{songHands:playingHand});state.settings.songHands=result.settings.songHands;}
    catch {toast('Hand selection changed, but could not be saved.',true);}
  }
  if (event.target.id === 'song-loop') repeatPassage=event.target.checked;
  if (event.target.id === 'melody-tempo') {
    try { await changeMelodyTempo(event.target); }
    catch { toast('Tempo changed, but it could not be saved. Change it again to retry.', true); }
  }
  if (event.target.matches('[data-checkpoint]')) {
    const checked = [...document.querySelectorAll('[data-checkpoint]:checked')].map(x => Number(x.dataset.checkpoint));
    const checkbox = event.target; checkbox.disabled = true;
    try { state = await api(`checkpoints/${currentLesson.id}`, 'PUT', { checked }); }
    catch (error) { checkbox.checked = !checkbox.checked; toast(error.message, true); }
    finally { checkbox.disabled = false; }
  }
  if (event.target.id === 'tempo') {
    try {
      const tempo = Math.min(180, Math.max(30, Math.round(Number(event.target.value) || 60))); event.target.value = tempo;
      if (metronome) { stopSounds(); await toggleMetronome(); }
      else state = await api('settings', 'PUT', { tempo });
    } catch (error) { toast(error.message, true); }
  }
});
dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog().catch(error => toast(error.message, true)); });
document.addEventListener('keydown', event => { if (event.target.matches('.piano-key') && ['Enter', ' '].includes(event.key)) { event.preventDefault(); event.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
window.addEventListener('hashchange', () => { if (course && state) route(); });
window.addEventListener('pagehide', () => {
  stopSounds(); clearTimeout(draftTimeout);
  const draft = formData();
  if (dialog.open && draft) fetch(`/api/drafts/${formLesson}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Bunnykeys-Local': '1' }, body: JSON.stringify(draft), keepalive: true }).catch(() => {});
});
async function init() {
  try {
    [course, state] = await Promise.all([api('course'), api('state')]);
    melodyTempo = state.settings?.melodyTempo || 60;
    elapsed = state.settings?.timer?.elapsed || 0; timerStarted = state.settings?.timer?.startedAt || null;
    clearInterval(practiceTimer); if (timerStarted) practiceTimer = setInterval(updateTimer, 1000);
    updateStats(); await route();
  }
  catch (error) { main.innerHTML = `<section class="card empty-state"><h1>Cannot connect to the server</h1><p>${esc(error.message)}</p><p>Start the local server, then reload this page.</p><button class="button primary" id="reload">Try again</button></section>`; $('#reload').addEventListener('click', init); }
}
init();
