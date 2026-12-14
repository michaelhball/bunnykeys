
export function pianoPosition(exercise,index) {
  const event=exercise.events[index], total=exercise.events.length, elapsed=exercise.events.slice(0,index).reduce((sum,e)=>sum+(e.beats||1),0);
  const beat=event.beat ?? elapsed%4, fraction=beat-Math.floor(beat);
  const count=fraction===.25||fraction===.75?`${Math.floor(beat)+1} ${fraction===.25?'e':'a'}`:fraction===.5?`${Math.floor(beat)+1} &`:String(Number((beat+1).toFixed(2)));
  const bar=event.scoreBar ?? event.bar;
  return `${event.verse!==undefined?`Verse ${event.verse+1} · `:''}${bar===0?'Pickup':`Bar ${bar ?? Math.floor(elapsed/4)+1}`} · count ${count} · position ${index+1} of ${total}`;
}
export function pianoNavigation(exercise,index=0) {
  const bars=[...new Set(exercise.events.map((e,i)=>e.bar??Math.floor(i/4)+1))];
  return `<div class="piano-navigation"><div class="piano-step-buttons"><button class="button outline small" data-action="piano-step" data-delta="-1">← Previous</button><span id="piano-step-label">${pianoPosition(exercise,index)}</span><button class="button outline small" data-action="piano-step" data-delta="1">Next →</button></div><label class="piano-slider-label">Position<input type="range" id="piano-position" min="0" max="${exercise.events.length-1}" value="${index}" step="1"></label>${exercise.timeline?`<label>Go to bar<select id="piano-bar">${bars.map(bar=>`<option value="${bar}">${bar===0?'Pickup':bar}</option>`).join('')}</select>`:''}<p class="fine">Step through without sound. Listen starts from the selected position. A highlighted key shows its suggested finger; a rest means release that hand.</p></div>`;
}
import { handNotes, eventBeats, noteName } from './music.js';
import { escapeHtml as esc } from './markdown.js';

// Keep one frame per change in the selected hand(s). An unchanged held chord
// must not be repeated just because the other hand has another attack.
export function pianoStepBars(exercise, selectedHand = 'both') {
  const hands = selectedHand === 'both' ? ['right', 'left'] : [selectedHand];
  const bars = [];
  let elapsed = 0, signature;
  for (const [index, event] of exercise.events.entries()) {
    const meter = exercise.meter?.[0] || 4;
    const barNumber = event.bar ?? Math.floor(elapsed / meter) + 1;
    const beat = event.beat ?? elapsed % meter;
    const beats = eventBeats(event);
    const notes = Object.fromEntries(hands.map(hand => [hand, handNotes(event, hand)]));
    const nextSignature = JSON.stringify(hands.map(hand => notes[hand].map(n => [n.midi, n.id ?? null]).sort((a,b) => a[0]-b[0])));
    let bar = bars.at(-1);
    if (!bar || bar.number !== barNumber || bar.verse !== event.verse) {
      bar = {number: barNumber, scoreBar: event.scoreBar ?? barNumber, verse: event.verse, frames: [], hands};
      bars.push(bar);
    }
    const last = bar.frames.at(-1);
    const attacks = hands.some(hand => notes[hand].some(n => n.attack !== false));
    if (last && signature === nextSignature && !attacks) {
      last.beats += beats;
      last.endIndex = index;
    } else bar.frames.push({index, endIndex: index, beat, beats, notes});
    signature = nextSignature;
    elapsed += beats;
  }
  return bars;
}

// Swung playback times are different from written sixteenth/eighth positions.
// Invert the builder's warp for readable counts without changing playback.
export function writtenBeat(exercise, beat) {
  if (!exercise.swing) return beat;
  const {unit, ratio} = exercise.swing;
  const pair = 2 * (exercise.meter?.[1] || 4) / unit;
  const split = ratio[0] / (ratio[0] + ratio[1]);
  const whole = Math.floor(beat / pair + 1e-8), part = beat / pair - whole;
  return pair * (whole + (part <= split ? part / (2 * split) : .5 + (part - split) / (2 * (1 - split))));
}
function amount(value) {
  const whole = Math.floor(value + 1e-8), part = value - whole;
  const fractions = [[.125,'⅛'], [.25,'¼'], [1/3,'⅓'], [.375,'⅜'], [.5,'½'], [.625,'⅝'], [2/3,'⅔'], [.75,'¾'], [.875,'⅞']];
  if (Math.abs(part) < 1e-6) return String(whole);
  const fraction = fractions.find(([n]) => Math.abs(part-n) < 1e-6);
  return fraction ? `${whole || ''}${fraction[1]}` : String(Number(value.toFixed(3)));
}
function countAt(exercise, beat) {
  const value = writtenBeat(exercise, beat), whole = Math.floor(value + 1e-8), part = value-whole;
  const suffix = [[0,''],[.25,' e'],[.5,' &'],[.75,' a']].find(([n]) => Math.abs(part-n)<1e-6);
  return suffix ? `${whole+1}${suffix[1]}` : `${whole+1} + ${amount(part)}`;
}
function barTitle(bar) {
  return `${bar.verse === undefined ? '' : `Verse ${bar.verse+1} · `}${bar.scoreBar === 0 ? 'Pickup' : `Bar ${bar.scoreBar}`}${bar.scoreBar !== bar.number ? ` · playthrough ${bar.number}` : ''}`;
}
function keyRange(bar, hand) {
  const pitches = bar.frames.flatMap(frame => frame.notes[hand].map(n => n.midi));
  if (!pitches.length) return null;
  const min=Math.min(...pitches), max=Math.max(...pitches);
  // Keep complete two-/three-black-key groups for orientation, without a
  // mostly empty extra octave when a pair straddles middle C.
  return [Math.floor(min/12)*12+(min%12>=5?5:0), Math.min(127,Math.floor(max/12)*12+(max%12<5?4:11))];
}
function miniKeyboard(notes, range) {
  if (!range) return '';
  const [start,end] = range;
  const isBlack = n => [1,3,6,8,10].includes(n%12);
  const whites = Array.from({length: end-start+1}, (_,i) => start+i).filter(n => !isBlack(n));
  const width = whites.length*24;
  const key = (midi,x,black) => {
    const note = notes.find(n => n.midi === midi), held = note?.attack === false;
    return `<g class="step-key ${black?'step-black':'step-white'}${note?held?' step-held':' step-press':''}" data-step-midi="${midi}"${note?` data-step-finger="${note.finger || ''}"`:''}><rect x="${x}" y="1" width="${black?15:23}" height="${black?52:83}" rx="1"/>${note?.finger?`<text class="step-finger" x="${x+(black?7.5:11.5)}" y="${black?36:62}" text-anchor="middle">${note.finger}</text>`:''}${!black && (midi%12===0 || midi===start)?`<text class="step-octave" x="${x+11.5}" y="77" text-anchor="middle">${esc(noteName(midi))}</text>`:''}</g>`;
  };
  return `<svg class="step-keyboard" viewBox="0 0 ${width} 86" aria-hidden="true">${whites.map((midi,i)=>key(midi,i*24,false)).join('')}${whites.filter(midi=>midi+1<=end&&isBlack(midi+1)).map(midi=>key(midi+1,(whites.indexOf(midi)+1)*24-8,true)).join('')}</svg>`;
}
function noteList(notes) { return [...notes].sort((a,b)=>a.midi-b.midi).map(n=>noteName(n.midi)).join(' · '); }
function handFrame(notes, hand, range) {
  const press = notes.filter(n=>n.attack!==false), held = notes.filter(n=>n.attack===false);
  return `<span class="step-hand" data-step-hand="${hand}"><span class="step-hand-label">${hand==='right'?'Right':'Left'} hand</span>${notes.length?`${press.length?`<span class="step-notes">Play <strong>${esc(noteList(press))}</strong></span>`:''}${held.length?`<span class="step-held-notes">Hold ${esc(noteList(held))}</span>`:''}`:'<span class="step-rest">Rest · release this hand</span>'}${miniKeyboard(notes,range)}</span>`;
}
export function pianoStepsView(exercise, selectedHand = 'both') {
  const bars = pianoStepBars(exercise, selectedHand);
  const total = bars.reduce((sum,bar)=>sum+bar.frames.length,0);
  return `<section class="piano-all-steps" aria-label="All piano steps"><div class="steps-heading"><div><h3>All steps</h3><p class="fine">${bars.length} bars · ${total} steps · ${selectedHand==='both'?'Both hands':selectedHand==='left'?'Left hand':'Right hand'}</p></div><label>Go to bar<select id="steps-bar">${bars.map((bar,i)=>`<option value="${i}">${esc(barTitle(bar))}</option>`).join('')}</select></label></div><p class="fine steps-instructions">Read left to right, then down. Click a frame to hear its keys; Listen continues from that frame. All frames stay visible.</p><p class="fine steps-legend"><span><i class="step-press-swatch"></i>Play: press these keys</span><span><i class="step-held-swatch"></i>Hold: keep these keys down</span></p><p class="fine steps-instructions">Release keys that are no longer highlighted. Numbers on keys are suggested fingers (1 = thumb, 5 = little finger). C labels mark each octave. Keyboard ranges stay fixed within each bar.${exercise.meter?.[1]===8?' Each count is an eighth note.':''}${exercise.swing?' Counts show written subdivisions; playback keeps the swing.':''}</p><div class="steps-bars">${bars.map((bar,barIndex)=>{
    const ranges = Object.fromEntries(bar.hands.map(hand=>[hand,keyRange(bar,hand)]));
    return `<section class="steps-bar steps-size-${Math.min(bar.frames.length,4)}" id="steps-bar-${barIndex}" data-bar="${bar.number}"><h4>${esc(barTitle(bar))}</h4><div class="steps-grid">${bar.frames.map(frame=>{
      const duration = writtenBeat(exercise,frame.beat+frame.beats)-writtenBeat(exercise,frame.beat);
      return `<button type="button" class="piano-step-frame" data-action="piano-frame" data-first="${frame.index}" data-last="${frame.endIndex}" aria-pressed="false" aria-label="Hear ${esc(barTitle(bar))}, count ${esc(countAt(exercise,frame.beat))}: ${esc(bar.hands.map(hand=>`${hand} hand ${noteList(frame.notes[hand])||'rest'}`).join('; '))}"><span class="step-count">Count ${esc(countAt(exercise,frame.beat))}<span aria-hidden="true">▷</span></span>${bar.hands.map(hand=>handFrame(frame.notes[hand],hand,ranges[hand])).join('')}<span class="step-duration">For ${amount(duration)} ${Math.abs(duration-1)<1e-6?'beat':'beats'}</span></button>`;
    }).join('')}</div></section>`;
  }).join('')}</div></section>`;
}
