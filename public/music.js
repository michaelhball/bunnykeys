import { musicGlyphs } from './music-symbols.js';
import { soundControl } from './sound.js';
import { escapeHtml as esc } from './markdown.js';

const pitches = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = midi => pitches[midi % 12] + (Math.floor(midi / 12) - 1);
export const handNotes = (event, hand) => typeof event === 'number' ? (hand === 'right' ? [{ midi: event }] : []) : (event[hand] || []);
export const eventBeats = event => typeof event === 'number' ? 1 : (event.beats || 1);
export function lessonStudies(lesson) {
  return [{id:'main',title:lesson.exercise.title,instructions:lesson.practiceInstructions || '',exercise:lesson.exercise},...(lesson.studies || [])];
}
export function handsFor(exercise) { return ['right', 'left'].filter(hand => exercise.events.some(event => handNotes(event, hand).length)); }
export function measures(exercise) {
  const result = []; let bar = [], beat = 0;
  exercise.events.forEach((event, index) => {
    const beats = eventBeats(event);
    if (beat + beats > 4) throw new Error('A music event crosses a bar line.');
    bar.push({ event, index, beat }); beat += beats;
    if (beat === 4) { result.push(bar); bar = []; beat = 0; }
  });
  if (bar.length) result.push(bar);
  return result;
}

export function keyboardView(exercise, hand) {
  const notes = exercise.events.flatMap(event => handNotes(event, hand));
  const min = Math.min(...notes.map(n => n.midi)), max = Math.max(...notes.map(n => n.midi));
  const start = Math.floor(min / 12) * 12, end = Math.floor(max / 12) * 12 + 11;
  const whites = Array.from({ length: end - start + 1 }, (_, i) => start + i).filter(n => !pitches[n % 12].includes('♯'));
  const width = whites.length * 42;
  const key = (midi, x, black) => `<g class="piano-key ${black ? 'dark-key' : 'light-key'}" data-note="${midi}" role="button" tabindex="0" aria-label="Play ${esc(noteName(midi))}"><rect x="${x}" y="2" width="${black ? 26 : 40}" height="${black ? 72 : 122}" rx="3"/><text class="key-finger" x="${x + (black ? 13 : 20)}" y="${black ? 45 : 86}" text-anchor="middle"></text>${black ? '' : `<text class="key-name" x="${x + 20}" y="112" text-anchor="middle">${esc(noteName(midi))}</text>`}</g>`;
  const whiteKeys = whites.map((midi, i) => key(midi, i * 42, false)).join('');
  const blackKeys = whites.flatMap((midi, i) => pitches[(midi + 1) % 12].includes('♯') ? [key(midi + 1, (i + 1) * 42 - 14, true)] : []).join('');
  return `<div class="hand-keyboard" data-hand="${hand}"><h3>${hand === 'right' ? 'Right' : 'Left'} hand</h3><p class="hand-guide">1 thumb · 2 index · 3 middle · 4 ring · 5 little finger</p><svg class="piano-display" viewBox="0 0 ${width} 128" role="group" aria-label="${hand} hand keyboard">${whiteKeys}${blackKeys}</svg></div>`;
}

function writtenName(note) {
  return note.flat ? noteName(note.midi + 1)[0] + '♭' + noteName(note.midi + 1).slice(-1) : noteName(note.midi);
}
function noteY(note, bottom, hand) {
  const name = writtenName(note);
  const step = Number(name.slice(-1)) * 7 + 'CDEFGAB'.indexOf(name[0]);
  return bottom - (step - (hand === 'right' ? 30 : 18)) * 5;
}
function accidental(sign, x, y, extra='') {
  const shape=sign==='flat'?'M-3 -16V5C11 -2 3 -9 -3 -2':sign==='sharp'?'M-3 -12V12 M3 -14V10 M-7 -4L7 -7 M-7 4L7 1':'M-3 -12V6L3 3 M-3 -3L3 -6V12';
  return `<g class="written-accidental ${extra}" data-sign="${sign}" transform="translate(${x} ${y})"><path d="${shape}" stroke="currentColor" stroke-width="2" fill="none"/></g>`;
}
export function notation(exercise, showFingering = true, {barOffset = 0, hands = handsFor(exercise), playable = false} = {}) {
  if (exercise.keySignature && !['C','G'].includes(exercise.keySignature)) throw new Error('Unsupported lesson key signature');
  const keySharp=exercise.keySignature==='G';
  const bars = measures(exercise), height = hands.length === 2 ? 300 : 175;
  let html = '';
  const perRow = bars.some(bar => bar.length > 8) ? 1 : 2;
  for (let row = 0; row < bars.length; row += perRow) {
    const single = perRow === 1 || !bars[row + 1];
    const width = single ? 490 : 632;
    const barWidth = (width - 154) / (single ? 1 : 2);
    let drawing = hands.length === 2 ? '<path d="M15 65 C3 65 15 140 3 150 C15 160 3 235 15 235 M20 65 V235" class="staff-line"/>' : '';
    hands.forEach((hand, handIndex) => {
      const bottom = 105 + handIndex * 130, top = bottom - 40;
      drawing += `<text x="25" y="${top - 25}" font-size="12">${hand === 'right' ? 'Right hand' : 'Left hand'}</text>`;
      for (let y = top; y <= bottom; y += 10) drawing += `<path d="M20 ${y}H${width - 24}" class="staff-line"/>`;
      const anchor = hand === 'left' ? top + 10 : bottom - 10;
      drawing += `<g class="${hand === 'left' ? 'bass' : 'treble'}-clef" data-anchor-y="${anchor}" transform="translate(27 ${anchor})"><path d="${musicGlyphs[hand === 'left' ? 'bass' : 'treble']}" transform="scale(.04 -.04)" fill="currentColor"/></g>`;
      if (keySharp) drawing += accidental('sharp',76,hand==='left'?top+10:top,'key-signature');
      drawing += `<text x="87" y="${top + 17}" font-size="24" font-family="serif">4</text><text x="87" y="${bottom - 2}" font-size="24" font-family="serif">4</text>`;
      for (let b = 0; b < perRow && bars[row + b]; b++) {
        const accidentals = new Map();
        drawing += `<text x="${130 + b * barWidth}" y="${bottom + 35}" font-size="11">Bar ${barOffset + row + b + 1}</text>`;
        const bar = bars[row + b], start = 130 + b * barWidth;
        const position = beat => start + 20 + beat * (barWidth - 24) / 4 + (b ? 7 : 0);
        for (const [i, { event, index, beat }] of bar.entries()) {
          const x = position(beat), beats = eventBeats(event), notes = handNotes(event, hand);
          drawing += `<g class="score-event" data-sequence="${index}"><circle class="score-playhead" cx="${x}" cy="${top - 35}" r="4"/>`;
          if (!handIndex && event.chord) {
            drawing += `<text class="chord-symbol" x="${x+10}" y="${top - 32}" font-size="14" font-weight="600">${esc(event.chord)}</text>`;
          }
          if (!notes.length) {
            if (beats === .5) drawing += `<g class="eighth-rest" transform="translate(${x - 5} ${top + 20})"><path d="${musicGlyphs.eighthRest}" transform="scale(.04 -.04)" fill="currentColor"/></g>`;
            else if (beats === 1) drawing += `<g class="quarter-rest" transform="translate(${x - 5} ${top + 20})"><path d="${musicGlyphs.quarterRest}" transform="scale(.04 -.04)" fill="currentColor"/></g>`;
            else drawing += `<rect x="${x - 8}" y="${top + (beats === 4 ? 10 : 15)}" width="16" height="5" class="note-ink"/>`;
          }
          notes.forEach(n => {
            const y = noteY(n, bottom, hand), name = writtenName(n), pitchId = name[0] + name.slice(-1);
            const sign = n.flat ? 'flat' : name.includes('♯') ? 'sharp' : 'natural';
            const previous = accidentals.get(pitchId) ?? (keySharp && name[0]==='F' ? 'sharp' : 'natural');
            if (sign !== previous) drawing += accidental(sign, x-17, y, 'note-accidental');
            accidentals.set(pitchId, sign);
            for (let ly = bottom + 10; ly <= y; ly += 10) drawing += `<path d="M${x - 12} ${ly}h24" class="staff-line"/>`;
            for (let ly = top - 10; ly >= y; ly -= 10) drawing += `<path d="M${x - 12} ${ly}h24" class="staff-line"/>`;
            drawing += `<ellipse cx="${x}" cy="${y}" rx="${beats === 4 ? 7 : 6}" ry="${beats >= 2 ? 3.5 : 4.1}" transform="rotate(-15 ${x} ${y})" class="${beats >= 2 ? 'open-note' : 'note-ink'}"/>`;
            if ([1.5, 3].includes(beats)) drawing += `<circle class="augmentation-dot" cx="${x + 14}" cy="${(bottom - y) % 10 === 0 ? y - 5 : y}" r="2"/>`;
            if (showFingering && n.finger) drawing += `<text x="${x + (notes.length > 1 ? ((notes.indexOf(n) - (notes.length - 1) / 2) * 12) : 0)}" y="${top - 18}" text-anchor="middle" font-size="12" class="score-fingering">${n.finger}</text>`;
          });
          if (notes.length && beats !== 4) {
            const ys = notes.map(n => noteY(n, bottom, hand));
            const high = Math.min(...ys), low = Math.max(...ys);
            const down = (high + low) / 2 <= bottom - 20;
            const stemX = x + (down ? -5.6 : 5.6), stemStart = down ? high : low, stemEnd = down ? low + 30 : high - 30;
            drawing += `<path d="M${stemX} ${stemStart}V${stemEnd}" class="note-stem"/>`;
            const flags = beats === .25 ? 2 : beats === .5 ? 1 : 0;
            for (let f = 0; f < flags; f++) {
              drawing += `<path d="M${stemX} ${stemEnd + f * (down ? -6 : 6)}q14 ${down ? -8 : 8} 4 ${down ? -19 : 19}" class="note-stem"/>`;
            }
          }
          if (playable) {
            // Share the space between neighbouring attacks, including blank staff and rests.
            const left = i ? (position(bar[i-1].beat) + x) / 2 : start;
            const right = bar[i+1] ? (x + position(bar[i+1].beat)) / 2 : start + barWidth;
            drawing += `<rect class="score-hit" x="${left}" y="${top - 23}" width="${right-left}" height="86" fill="transparent"><title>Play from bar ${barOffset + row + b + 1}, beat ${beat+1}</title></rect>`;
          }
          drawing += '</g>';
        }
        drawing += `<path d="M${130 + (b + 1) * barWidth} ${top}V${bottom}" class="staff-line"/>`;
      }
    });
    html += `<div class="score-scroll"><svg class="notation-display" ${playable ? 'data-playable="" ' : ''}data-bars="${single ? 1 : 2}" viewBox="0 14 ${width} ${height - 29}" role="img" aria-label="${esc(exercise.title)}. Bars ${barOffset + row + 1} to ${barOffset + Math.min(row + perRow, bars.length)}. Four beats per bar.">${drawing}</svg></div>`;
  }
  return html;
}

export function musicPlayer(exercise, tempo, view = 'notes', preset = 'piano', showFingering = true) {
  return `<div class="section-top"><h2>${esc(exercise.title)}</h2><div class="melody-controls">${soundControl(preset)}<label for="melody-tempo">Tempo</label><input id="melody-tempo" type="number" min="30" max="180" step="1" value="${tempo}" aria-label="Playback tempo in beats per minute"><span>BPM</span><button class="button outline small" data-action="melody" aria-keyshortcuts="Space" title="Play or pause with Space">▷ Listen</button></div></div><p class="fine">${esc(exercise.description || 'Four beats per bar. Finger numbers appear on the keys during playback.')}</p>${view === 'notation' ? notation(exercise, showFingering, {playable:true}) : ''}${view === 'notes' ? `<div class="player-keyboards">${handsFor(exercise).map(hand => keyboardView(exercise, hand)).join('')}</div><p class="fine">Finger 1 = thumb · 2 = index · 3 = middle · 4 = ring · 5 = little finger</p>` : ''}`;
}
