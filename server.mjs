import { midiPracticeService } from './midi-practice.mjs';
import { freeStudyService } from './free-study.mjs';
import { flashcardService } from './flashcards.mjs';
import { ankiRoute } from './anki.mjs';
import { recordingRoute } from './recordings.mjs';
import { songLibrary } from './songs.mjs';
import http from 'node:http';
import { readFile, writeFile, mkdir, rename, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.BUNNYKEYS_DATA_DIR || process.env.MIGS_DATA_DIR || path.join(ROOT, 'data');
const PORT = Number(process.env.PORT ?? 4317);
const STATE = path.join(DATA, 'progress.json');
const emptyState = () => ({ version: 1, activeLesson: 1, completed: [], checkpoints: {}, drafts: {}, sessions: [], recordings: [], settings: { tempo: 60, melodyTempo: 60, songView: 'notes', soundPreset: 'piano', timer: { elapsed: 0, startedAt: null } } });
let writing = Promise.resolve();

async function jsonFile(file) { return JSON.parse(await readFile(file, 'utf8')); }
async function course() { return jsonFile(path.join(ROOT, 'content', 'course.json')); }
const flashcards=flashcardService({directory:DATA,notes:await jsonFile(path.join(ROOT,'content/anki/notes.json')),answers:await jsonFile(path.join(ROOT,'content/anki/answers.json')),progress:state});
const midiPractice=midiPracticeService({directory:DATA,course});
const freeStudy=freeStudyService({directory:DATA,notes:await jsonFile(path.join(ROOT,'content/anki/notes.json')),progress:state});
const {catalogue: songs, content: songContent, filePath: songFile} = songLibrary(ROOT, DATA);
async function state() {
  try { const saved = await jsonFile(STATE); return { ...emptyState(), ...saved, settings: { ...emptyState().settings, ...saved.settings } }; }
  catch (error) { if (error.code === 'ENOENT') return emptyState(); throw error; }
}
async function update(change) {
  const job = writing.then(async () => {
    const current = await state();
    await change(current);
    await mkdir(DATA, { recursive: true });
    const temporary = path.join(DATA, `progress.${process.pid}.tmp`);
    await writeFile(temporary, JSON.stringify(current, null, 2) + '\n', { mode: 0o600 });
    try { await copyFile(STATE, path.join(DATA, 'progress.previous.json')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    await rename(temporary, STATE);
    return current;
  });
  writing = job.catch(() => {});
  return job;
}
function fail(status, message) { const error = new Error(message); error.status = status; throw error; }
async function body(req, limit=32768) {
  if (!req.headers['content-type']?.startsWith('application/json')) fail(415, 'Please send JSON.');
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (Buffer.byteLength(text) > limit) fail(413, 'This entry is too long.');
  }
  try { const data = JSON.parse(text); if (!data || Array.isArray(data) || typeof data !== 'object') throw Error(); return data; }
  catch { fail(400, 'Could not read this entry.'); }
}
function shortText(value, max = 4000) {
  if (typeof value !== 'string' || value.length > max) fail(400, 'Please shorten the text and try again.');
  return value.trim();
}
function sessionFields(data) {
  const minutes = Number(data.minutes);
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 600) fail(400, 'Minutes must be between 0 and 600.');
  if (!['good', 'mixed', 'challenging'].includes(data.feeling)) fail(400, 'Choose how practice felt.');
  return { minutes, feeling: data.feeling, worked: shortText(data.worked), sticky: shortText(data.sticky), next: shortText(data.next) };
}
async function lesson(id, ready = false) {
  const found = (await course()).lessons.find(x => x.id === Number(id));
  if (!found || (ready && !found.file)) fail(404, 'This lesson is not available yet.');
  return found;
}

const server = http.createServer(async (req, res) => {
  const reply = (status, payload, extra = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
    res.end(JSON.stringify(payload));
  };
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  try {
    const port = server.address().port;
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) fail(403, 'Use the local address printed by the server.');
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (!['GET', 'HEAD'].includes(req.method)) {
      if (req.headers['x-bunnykeys-local'] !== '1' && req.headers['x-migs-local'] !== '1') fail(403, 'This request must come from the local app.');
      if (req.headers.origin && ![`http://127.0.0.1:${port}`, `http://localhost:${port}`].includes(req.headers.origin)) fail(403, 'This request must come from the local app.');
    }
    if (await recordingRoute({req,res,url,dataDirectory:DATA,state,update,fail,reply})) return;
    if (await midiPractice.route({req,url,body,reply,fail})) return;
    if (await freeStudy.route({req,url,body,reply})) return;
    if (await flashcards.route({req,url,body,reply})) return;
    if (await ankiRoute({req,res,url,state,reply,fail})) return;
    if (req.method === 'GET' && url.pathname === '/api/course') return reply(200, await course());
    if (req.method === 'GET' && url.pathname === '/api/songs') return reply(200, await songs());
    if (req.method === 'GET' && /^\/api\/songs\/[a-z0-9-]+$/.test(url.pathname)) {
      const item = (await songs()).songs.find(x => x.id === url.pathname.split('/').pop());
      if (!item) fail(404, 'Song not found.');
      return reply(200, await songContent(item));
    }
    if (['GET', 'HEAD'].includes(req.method) && /^\/scores\/[a-z0-9-]+\.(svg|pdf|midi)$/.test(url.pathname)) {
      const filename = url.pathname.split('/').pop();
      const item = (await songs()).songs.find(x => [...x.notationFiles, ...(x.fingeredNotationFiles || []), ...(x.downloadFiles || [])].includes(filename));
      if (!item) fail(404, 'Score not found.');
      const score = await readFile(songFile(item, filename));
      res.writeHead(200, { 'Content-Type': { '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.midi': 'audio/midi' }[path.extname(filename)], 'Cache-Control': 'no-cache' });
      return res.end(req.method === 'HEAD' ? undefined : score);
    }
    if (req.method === 'GET' && url.pathname === '/api/state') { await writing; return reply(200, await state()); }
    if (req.method === 'GET' && /^\/api\/lessons\/\d+$/.test(url.pathname)) {
      const item = await lesson(url.pathname.split('/').pop());
      const markdown = item.file ? await readFile(path.join(ROOT, 'content', 'lessons', item.file), 'utf8') : null;
      return reply(200, { ...item, markdown });
    }
    if (req.method === 'GET' && url.pathname === '/api/export') {
      await writing;
      const manifest = await course();
      const lessons = await Promise.all(manifest.lessons.filter(x => x.file).map(async x => ({ ...x, markdown: await readFile(path.join(ROOT, 'content', 'lessons', x.file), 'utf8') })));
      const songLibrary = await Promise.all((await songs()).songs.map(async item => ({ ...await songContent(item), scores: await Promise.all([...item.notationFiles, ...(item.fingeredNotationFiles || [])].map(async file => ({ file, svg: await readFile(songFile(item, file), 'utf8') }))) })));
      return reply(200, { exportedAt: new Date().toISOString(), course: manifest, lessons, songs: songLibrary, progress: await state(), flashcards: await flashcards.snapshot(), freeStudy: await freeStudy.snapshot(), midiPractice: await midiPractice.snapshot() }, { 'Content-Disposition': 'attachment; filename="bunnykeys-backup.json"' });
    }
    if (req.method === 'PUT' && url.pathname === '/api/active') {
      const data = await body(req); const item = await lesson(data.lessonId, true);
      return reply(200, await update(s => { s.activeLesson = item.id; }));
    }
    if (req.method === 'PUT' && url.pathname === '/api/settings') {
      const data = await body(req);
      if (data.midiMonitor !== undefined) {
        const m=data.midiMonitor;
        if(!m || !['follow','piano','all'].includes(m.range) || !['piano','electric','organ','pad'].includes(m.preset) || (m.deviceId!==undefined && (typeof m.deviceId!=='string'||m.deviceId.length>500))) fail(400,'Choose a MIDI keyboard view and sound.');
      }
      if (data.lessonStep !== undefined) {
        const step = data.lessonStep;
        const item = (await course()).lessons.find(l => l.id === step?.lessonId && l.file);
        if (!item || !Number.isInteger(step.index) || step.index < 0 || step.index > 999) fail(400, 'Choose a lesson step.');
      }
      if (data.lessonStudy !== undefined) {
        const selected=data.lessonStudy;
        const item=(await course()).lessons.find(l=>l.id===selected?.lessonId && l.file);
        if (!item || !['main',...(item.studies || []).map(s=>s.id)].includes(selected?.studyId)) fail(400,'Choose an available lesson exercise.');
      }
      if (data.tempo !== undefined && (!Number.isInteger(data.tempo) || data.tempo < 30 || data.tempo > 180)) fail(400, 'Tempo must be between 30 and 180.');
      if (data.melodyTempo !== undefined && (!Number.isInteger(data.melodyTempo) || data.melodyTempo < 30 || data.melodyTempo > 180)) fail(400, 'Melody tempo must be between 30 and 180.');
      if (data.songTempo !== undefined) {
        const song=(await songs()).songs.find(s=>s.id===data.songTempo?.songId);
        const tempo=data.songTempo?.tempo;
        if (!song?.exerciseFile || !(tempo===null || (Number.isInteger(tempo) && tempo>=30 && tempo<=180))) fail(400,'Choose a playable song and a tempo between 30 and 180.');
      }
      if (data.soundPreset !== undefined && !['piano','electric','organ','pad'].includes(data.soundPreset)) fail(400, 'Choose a sound preset.');
      if (data.songFingering !== undefined) {
        const song=(await songs()).songs.find(s=>s.id===data.songFingering?.songId);
        if (!song || typeof data.songFingering?.show !== 'boolean') fail(400,'Choose a song and whether to show score fingering.');
      }
      if (data.lyricVerse !== undefined) {
        const song = (await songs()).songs.find(s => s.id === data.lyricVerse?.songId);
        const lyrics = song?.lyricsFile ? await jsonFile(songFile(song, song.lyricsFile)) : null;
        if (!lyrics || !Number.isInteger(data.lyricVerse.verse) || data.lyricVerse.verse < 0 || data.lyricVerse.verse >= lyrics.verses.length) fail(400, 'Choose an available lyric verse.');
      }
      if (data.lessonFingering !== undefined && (!Number.isInteger(data.lessonFingering?.lessonId) || data.lessonFingering.lessonId < 1 || data.lessonFingering.lessonId > 24 || typeof data.lessonFingering.show !== 'boolean')) fail(400, 'Choose a lesson and whether to show score fingering.');
      if (data.songHands !== undefined && !['both','right','left'].includes(data.songHands)) fail(400, 'Choose both hands, right hand or left hand.');
      if (data.songView !== undefined && !['notes', 'steps', 'notation'].includes(data.songView)) fail(400, 'Choose piano view, all steps or sheet music.');
      if (data.timer !== undefined && (!data.timer || !Number.isFinite(data.timer.elapsed) || data.timer.elapsed < 0 || !(data.timer.startedAt === null || (Number.isFinite(data.timer.startedAt) && data.timer.startedAt > 0 && data.timer.startedAt <= Date.now() + 10000)))) fail(400, 'Invalid practice timer.');
      return reply(200, await update(s => { s.settings ??= emptyState().settings;
        if (data.lessonStep !== undefined) {
          s.settings.lessonSteps ??= {};
          s.settings.lessonSteps[data.lessonStep.lessonId] = data.lessonStep.index;
        }
        if (data.midiMonitor !== undefined) s.settings.midiMonitor={range:data.midiMonitor.range,preset:data.midiMonitor.preset,...(data.midiMonitor.deviceId!==undefined?{deviceId:data.midiMonitor.deviceId}:{})}; if (data.lessonStudy !== undefined) {s.settings.lessonStudies ??= {};s.settings.lessonStudies[data.lessonStudy.lessonId]=data.lessonStudy.studyId;} if (data.songTempo !== undefined) { s.settings.songTempos ??= {}; if (data.songTempo.tempo === null) delete s.settings.songTempos[data.songTempo.songId]; else s.settings.songTempos[data.songTempo.songId] = data.songTempo.tempo; } if (data.songFingering !== undefined) { s.settings.songFingerings ??= {}; s.settings.songFingerings[data.songFingering.songId]=data.songFingering.show; } if (data.lyricVerse !== undefined) { s.settings.lyricVerses ??= {}; s.settings.lyricVerses[data.lyricVerse.songId] = data.lyricVerse.verse; } if (data.lessonFingering !== undefined) { s.settings.lessonFingerings ??= {}; s.settings.lessonFingerings[data.lessonFingering.lessonId] = data.lessonFingering.show; } if (data.tempo !== undefined) s.settings.tempo = data.tempo; if (data.melodyTempo !== undefined) s.settings.melodyTempo = data.melodyTempo; if (data.soundPreset !== undefined) s.settings.soundPreset = data.soundPreset; if (data.songView !== undefined) s.settings.songView = data.songView; if (data.songHands !== undefined) s.settings.songHands = data.songHands; if (data.timer !== undefined) s.settings.timer = { elapsed: data.timer.elapsed, startedAt: data.timer.startedAt }; }));
    }
    if (req.method === 'PUT' && /^\/api\/checkpoints\/\d+$/.test(url.pathname)) {
      const item = await lesson(url.pathname.split('/').pop(), true); const data = await body(req);
      if (!Array.isArray(data.checked) || data.checked.some(x => !Number.isInteger(x) || x < 0 || x >= item.checkpoints.length)) fail(400, 'Invalid checkpoint.');
      return reply(200, await update(s => { s.checkpoints[item.id] = [...new Set(data.checked)]; }));
    }
    if (req.method === 'PUT' && /^\/api\/completion\/\d+$/.test(url.pathname)) {
      const item = await lesson(url.pathname.split('/').pop(), true); const data = await body(req);
      if (typeof data.completed !== 'boolean') fail(400, 'Invalid completion status.');
      const lessons = (await course()).lessons;
      return reply(200, await update(s => {
        s.completed = s.completed.filter(x => x !== item.id);
        if (data.completed) {
          s.completed.push(item.id);
          const next = lessons.find(x => x.id > item.id && x.file && !s.completed.includes(x.id));
          if (next && s.activeLesson === item.id) s.activeLesson = next.id;
        }
      }));
    }
    if (req.method === 'PUT' && /^\/api\/drafts\/\d+$/.test(url.pathname)) {
      const item = await lesson(url.pathname.split('/').pop(), true); const data = sessionFields(await body(req));
      return reply(200, await update(s => { s.drafts[item.id] = data; }));
    }
    if (req.method === 'POST' && url.pathname === '/api/sessions') {
      const data = await body(req); const item = await lesson(data.lessonId, true); const fields = sessionFields(data);
      if (!/^[a-zA-Z0-9-]{10,80}$/.test(data.id)) fail(400, 'Invalid session identifier.');
      return reply(201, await update(s => {
        if (s.sessions.some(x => x.id === data.id)) return;
        s.sessions.unshift({ id: data.id, lessonId: item.id, createdAt: new Date().toISOString(), ...fields });
        delete s.drafts[item.id];
      }));
    }
    if (['GET','HEAD'].includes(req.method) && /^\/audio\/piano\/(?:A0|(?:C|Ds|Fs|A)[1-7]|C8)\.mp3$/.test(url.pathname)) {
      const bytes=await readFile(path.join(ROOT,'public',url.pathname));
      res.writeHead(200,{'Content-Type':'audio/mpeg','Cache-Control':'public, max-age=86400'});
      return res.end(req.method==='HEAD'?undefined:bytes);
    }
    const staticFiles = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/styles.css': ['styles.css', 'text/css'], '/markdown.js': ['markdown.js', 'text/javascript'], '/playback.js': ['playback.js', 'text/javascript'], '/favicon.svg': ['favicon.svg', 'image/svg+xml'] };
    staticFiles['/free-study.js'] = ['free-study.js', 'text/javascript'];
    staticFiles['/flashcards.js'] = ['flashcards.js', 'text/javascript'];
    staticFiles['/flashcard-input.js'] = ['flashcard-input.js', 'text/javascript'];
    staticFiles['/music.js'] = ['music.js', 'text/javascript'];
    staticFiles['/music-symbols.js'] = ['music-symbols.js', 'text/javascript'];
    staticFiles['/lesson-guide.js'] = ['lesson-guide.js', 'text/javascript'];
    staticFiles['/recording.js'] = ['recording.js', 'text/javascript'];
    staticFiles['/piano-view.js'] = ['piano-view.js', 'text/javascript'];
    staticFiles['/midi.js'] = ['midi.js', 'text/javascript'];
    staticFiles['/midi-input.js'] = ['midi-input.js', 'text/javascript'];
    staticFiles['/midi-assessment.js'] = ['midi-assessment.js', 'text/javascript'];
    staticFiles['/midi-lesson.js'] = ['midi-lesson.js', 'text/javascript'];
    staticFiles['/midi-monitor.js'] = ['midi-monitor.js', 'text/javascript'];
    staticFiles['/sound.js'] = ['sound.js', 'text/javascript'];
    staticFiles['/performance.js'] = ['performance.js', 'text/javascript'];
    const file = staticFiles[url.pathname];
    if (file && ['GET', 'HEAD'].includes(req.method)) {
      const data = await readFile(path.join(ROOT, 'public', file[0]));
      res.writeHead(200, { 'Content-Type': `${file[1]}; charset=utf-8`, 'Cache-Control': 'no-cache' });
      return res.end(req.method === 'HEAD' ? undefined : data);
    }
    reply(404, { error: 'Not found.' });
  } catch (error) {
    if (!error.status) console.error(error);
    reply(error.status || 500, { error: error.status ? error.message : 'Could not save or load your files. Your previous progress has been kept.' });
  }
});
server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Try PORT=4318 npm start.` : error.message); process.exitCode = 1; });
await mkdir(DATA, { recursive: true });
try { await writeFile(STATE, JSON.stringify(emptyState(), null, 2) + '\n', { flag: 'wx', mode: 0o600 }); }
catch (error) { if (error.code !== 'EEXIST') throw error; }
server.listen(PORT, '127.0.0.1', () => console.log(`bunnykeys is ready at http://127.0.0.1:${server.address().port}\nProgress is saved in ${DATA}`));
