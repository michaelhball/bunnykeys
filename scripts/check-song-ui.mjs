// Headless Chrome verification against an isolated server and throwaway progress.
// Node 22+ and Chrome are required. Screenshots go to a temporary directory.
import {clickScorePoint,pressSpace} from './check-playback-controls.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm,cp,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {pianoStepBars} from '../public/piano-view.js';
import {scorePointAt,scoreStep,selectPassage} from '../public/performance.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temp=await mkdtemp(path.join(tmpdir(),'migs-song-ui-'));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const chromePath=process.env.BUNNYKEYS_CHROME || process.env.MIGS_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let server,chrome,ws;
// Check the actual engraved notehead centres in both versions of each score.
// These are the same Emmentaler outlines recognised by scripts/link-score.py.
async function checkPrintedNotes(base,song) {
  const keys=Object.entries(song.scoreMap).map(([key,point])=>({key,...point}));
  const steps=new Map(keys.map(p=>[p.key,scoreStep(song.exercise,p.key)]));
  for (const files of [song.notationFiles,song.fingeredNotationFiles].filter(Boolean)) {
    for (const [i,file] of files.entries()) {
      const points=keys.filter(p=>p.page===i+1);
      const svg=await (await fetch(base+'/scores/'+file)).text();
      const heads=svg.matchAll(/<g transform="translate\(([\d.-]+), ([\d.-]+)\)">\s*<path[^>]+ d="(?:M0 -46|M0 -45|M0 -42|M0 -34|M0 -38|M0 -40|M74 -105|M72 -106|M343 -25|M347 -26)/g);
      let count=0;
      for(const [,left,centre] of heads) {
        const x=Number(left)+.65, y=Number(centre);
        const hit=scorePointAt(points,x,y);
        const detail=file+' at '+x+', '+y;
        assert.ok(hit && steps.get(hit.key)>=0,detail);
        // Tied notes without a separate timestamp can share the previous attack.
        const column=points.filter(p=>Math.abs(p.x-x)<.001 && y-p.y>=1.99 && y-p.y<=10);
        if (!column.length) continue;
        assert.ok(column.some(p=>steps.get(p.key)===steps.get(hit.key)),detail);
        count++;
      }
      assert.equal(count,points.length,file+' mapped noteheads');
    }
  }
}
async function poll(fn,label) { for(let i=0;i<100;i++){try{const value=await fn();if(value)return value;}catch{}await delay(100);}throw Error('Timed out: '+label); }
try {
  const localSongs=process.env.BUNNYKEYS_QA_SONGS || process.env.MIGS_QA_SONGS;
  if (localSongs) {
    await mkdir(path.join(temp,'data'),{recursive:true});
    await cp(localSongs,path.join(temp,'data/songs'),{recursive:true});
  }
  let serverOutput='';
  server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',BUNNYKEYS_DATA_DIR:path.join(temp,'data')},stdio:['ignore','pipe','pipe']});
  server.stdout.on('data',chunk=>serverOutput+=chunk);
  const base=await poll(()=>serverOutput.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0],'local server');
  await fetch(base+'/api/settings',{method:'PUT',headers:{'Content-Type':'application/json','X-Bunnykeys-Local':'1'},body:JSON.stringify({melodyTempo:37})});
  chrome=spawn(chromePath,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--mute-audio','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0',`--user-data-dir=${path.join(temp,'chrome')}`,'about:blank'],{stdio:'ignore'});
  const port=await poll(async()=>Number((await readFile(path.join(temp,'chrome/DevToolsActivePort'),'utf8')).split('\n')[0]),'Chrome');
  const targets=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let serial=0;const pending=new Map();
  ws.onmessage=({data})=>{const message=JSON.parse(data);const request=pending.get(message.id);if(request){pending.delete(message.id);clearTimeout(request.timer);message.error?request.reject(Error(JSON.stringify(message.error))):request.resolve(message.result);}};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},10000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1800,deviceScaleFactor:1,mobile:false});
  async function checkAllSteps(song,slug) {
    await evaluate('document.querySelector("[data-action=song-view][data-view=steps]").click()');
    await poll(()=>evaluate('!!document.querySelector(".piano-all-steps")'),'unrolled view');
    if(slug==='roses-full') await evaluate('{const p=document.querySelector("#song-passage");p.value="verse-1";p.dispatchEvent(new Event("change",{bubbles:true}));}');
    if(slug==='lord-of-the-dance') await evaluate('{const p=document.querySelector("#song-passage");p.value="full";p.dispatchEvent(new Event("change",{bubbles:true}));}');
    const passage=await evaluate('document.querySelector("#song-passage").value');
    const exercise=selectPassage(song.exercise,passage);
    await evaluate('{const h=document.querySelector("#song-hands");h.value="left";h.dispatchEvent(new Event("change",{bubbles:true}));}');
    await poll(async()=>(await(await fetch(base+'/api/state')).json()).settings.songHands==='left','saved hand selection');
    const bars=pianoStepBars(exercise,'left'),frames=bars.flatMap(b=>b.frames);
    assert.equal(await evaluate('document.querySelectorAll(".steps-bar").length'),bars.length);
    assert.equal(await evaluate('document.querySelectorAll(".piano-step-frame").length'),frames.length);
    assert.equal(await evaluate('document.querySelectorAll("[data-step-hand=right]").length'),0);
    const rendered=await evaluate('[...document.querySelectorAll(".piano-step-frame")].map(f=>({index:Number(f.dataset.first),endIndex:Number(f.dataset.last),notes:[...f.querySelectorAll(".step-press,.step-held")].map(k=>({midi:Number(k.dataset.stepMidi),held:k.classList.contains("step-held"),finger:Number(k.dataset.stepFinger)})).sort((a,b)=>a.midi-b.midi)}))');
    assert.deepEqual(rendered,frames.map(f=>({index:f.index,endIndex:f.endIndex,notes:f.notes.left.map(n=>({midi:n.midi,held:n.attack===false,finger:n.finger||0})).sort((a,b)=>a.midi-b.midi)})),'each static keyboard agrees with the selected hand, including ties and finger numbers');
    await evaluate('(async()=>{window.__stepEngine=(await import("/sound.js")).SoundEngine;window.__stepStart=__stepEngine.prototype.start;window.__stepNotes=[];__stepEngine.prototype.start=function(midi,...args){__stepNotes.push(midi);return __stepStart.call(this,midi,...args)};window.__staticFirst=document.querySelector(".piano-step-frame");window.__staticLast=[...document.querySelectorAll(".piano-step-frame")].at(-1)})()');
    const frame=frames.find(f=>f.notes.left.length);
    await evaluate(`document.querySelector('.piano-step-frame[data-first="${frame.index}"]').click()`);
    await poll(()=>evaluate('window.__stepNotes.length>0'),'frame audition');
    assert.deepEqual(await evaluate('window.__stepNotes'),frame.notes.left.map(n=>n.midi),'audition plays only the selected hand');
    assert.equal(await evaluate('Number(document.querySelector(".piano-step-frame.is-current").dataset.first)'),frame.index);
    await evaluate('document.querySelector("[data-action=melody]").click()');
    await poll(()=>evaluate('document.querySelector("[data-action=melody]").textContent.includes("Stop")'),'listen from frame');
    await delay(350);
    await evaluate('document.querySelector("[data-action=melody]").click();__stepEngine.prototype.start=__stepStart;document.querySelector(".piano-all-steps").scrollIntoView({behavior:"instant",block:"start"})');
    assert.equal(await evaluate('__staticFirst.isConnected&&__staticLast.isConnected'),true,'playback never replaces or removes static frames');
    assert.equal(await evaluate('document.querySelectorAll(".piano-step-frame").length'),frames.length);
    await writeFile(path.join(temp,slug+'-all-steps.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    if(slug==='roses-full') {
      assert.equal(bars[0].number,9);assert.equal(bars.at(-1).number,24);
      await evaluate('{const s=document.querySelector("#steps-bar");s.value="15";s.dispatchEvent(new Event("change",{bubbles:true}));}');
      assert.ok(await evaluate('(()=>{const r=document.querySelector("#steps-bar-15").getBoundingClientRect();return r.top>=0&&r.top<window.innerHeight-80})()'),'bar jump');
      await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
      await evaluate('document.querySelector(".piano-all-steps").scrollIntoView({behavior:"instant",block:"start"})');
      assert.equal(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'),true,'mobile has no horizontal page overflow');
      await writeFile(path.join(temp,slug+'-steps-mobile.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
      await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1800,deviceScaleFactor:1,mobile:false});
    }
    await evaluate('window.__stepsOldDocument=true');
    await send('Page.reload');
    await poll(()=>evaluate('!window.__stepsOldDocument&&!!document.querySelector(".piano-all-steps")&&document.querySelector("#song-hands").value==="left"'),'persisted steps view and left hand');
    await evaluate('{const h=document.querySelector("#song-hands");h.value="both";h.dispatchEvent(new Event("change",{bubbles:true}));}');
    await poll(async()=>(await(await fetch(base+'/api/state')).json()).settings.songHands==='both','restore both hands');
    assert.ok(await evaluate('!!document.querySelector("[data-step-hand=right]")&&!!document.querySelector("[data-step-hand=left]")'));
    await evaluate('document.querySelector("[data-action=song-view][data-view=notes]").click()');
    await poll(()=>evaluate('!!document.querySelector(".player-keyboards")'),'existing piano view remains available');
    assert.equal(await evaluate('document.querySelector(".piano-all-steps")'),null);
  }
  const christmas = (await (await fetch(base+'/api/songs')).json()).songs.filter(s=>s.category==='Christmas');
  assert.equal(christmas.length,5);
  for (const slug of [...christmas.map(s=>s.id),'amazing-grace','lord-of-the-dance','fur-elise','dont-stop-believin']) {
    const song=(await (await fetch(base+'/api/songs/'+slug)).json());
    await checkPrintedNotes(base,song);
    const expectedTitle=song.title;
    await send('Page.navigate',{url:base+'/#song/'+slug});
    await poll(()=>evaluate('document.querySelector("h1")?.textContent==='+JSON.stringify(expectedTitle)),'song title');
    await poll(()=>evaluate('!!document.querySelector("#song-score .melody-controls")'),'song load');
    assert.equal(await evaluate('Number(document.querySelector("#melody-tempo").value)'),Math.round(song.tempo.bpm*song.exercise.meter[1]/song.tempo.unit),'song starts at reference tempo, not lesson tempo');
    if(await evaluate('document.querySelector("[data-action=song-view][data-view=notation]").getAttribute("aria-pressed")!=="true"')) {
      await evaluate('document.querySelector("[data-action=song-view][data-view=notation]").click()');
    }
    await poll(()=>evaluate('!!document.querySelector(".full-score-page")'),'score view');
    await poll(()=>evaluate('[...document.querySelectorAll(".full-score-page")].every(x=>x.complete&&x.naturalWidth>0)'),'score images');
    assert.equal(await evaluate('document.querySelector(".player-keyboards")===null'),true);
    if (slug==='amazing-grace'||slug==='lord-of-the-dance'||song.category==='Christmas') {
      assert.equal(await evaluate('document.querySelector("#song-passage").value'),'full');
      assert.equal(await evaluate('document.querySelector("[data-action=song-fingering]").getAttribute("aria-pressed")'),'false');
      assert.equal(await evaluate('document.querySelector(".full-score-page").src.includes("fingering-page")'),false);
      await evaluate('document.querySelector("[data-action=song-fingering]").click()');
      await poll(()=>evaluate('document.querySelector(".full-score-page").src.includes("fingering-page")'),'show fingering');
      await evaluate('window.__migsQAOldDocument=true');
      await send('Page.reload');
      await poll(()=>evaluate('!window.__migsQAOldDocument&&!!document.querySelector(".full-score-page")&&document.querySelector(".full-score-page").src.includes("fingering-page")'),'saved fingering');
      await evaluate('document.querySelector("[data-action=song-fingering]").click()');
      await poll(()=>evaluate('!document.querySelector(".full-score-page").src.includes("fingering-page")'),'hide fingering');
      await evaluate('document.querySelector("#follow-score").checked=false; document.querySelector("[data-action=melody]").click()');
      await poll(()=>evaluate('!!document.querySelector(".score-marker")'),'moving score marker');
      await evaluate('document.querySelector(".score-scroll").scrollIntoView({behavior:"instant",block:"start"})');
      await delay(300);
      const screenshot=await send('Page.captureScreenshot',{format:'png'});
      await writeFile(path.join(temp,slug+'.png'),Buffer.from(screenshot.data,'base64'));
      const pages=await evaluate('document.querySelectorAll(".engraved-page").length');
      for(let i=1;i<pages;i++) {
        await evaluate('document.querySelectorAll(".engraved-page")['+i+'].scrollIntoView({behavior:"instant",block:"start"})');
        const pageShot=await send('Page.captureScreenshot',{format:'png'});
        await writeFile(path.join(temp,slug+'-page-'+(i+1)+'.png'),Buffer.from(pageShot.data,'base64'));
      }
      await evaluate('document.querySelector("[data-action=melody]").click()');
      if (song.category==='Christmas') {
        await evaluate('document.querySelector("[data-action=song-view][data-view=notes]").click()');
        await poll(()=>evaluate('!!document.querySelector("#piano-position")'),'carol piano view');
        await evaluate('{const h=document.querySelector("#song-hands");h.value="right";h.dispatchEvent(new Event("change",{bubbles:true}));}');
        await poll(()=>evaluate('!!document.querySelector("[data-hand=right] .sounding")'),'carol right hand');
        assert.equal(await evaluate('document.querySelectorAll("[data-hand=left] .sounding").length'),0);
      }
      if (slug==='amazing-grace') {
        await evaluate('document.querySelector("[data-action=song-view][data-view=notes]").click()');
        await poll(()=>evaluate('!!document.querySelector("#piano-position")'),'piano navigation');
        assert.equal(await evaluate('document.querySelector("#lyric-verse").disabled'),true);
        const firstVerseEvents=song.exercise.events.length;
        await evaluate('{const s=document.querySelector("#piano-position");s.value='+firstVerseEvents+';s.dispatchEvent(new Event("input",{bubbles:true}));}');
        assert.equal(await evaluate('document.querySelector("#lyric-verse").value'),'1');
        assert.equal(await evaluate('document.querySelector(".current-lyric").textContent.startsWith("’Twas grace")'),true);
        assert.ok(await evaluate('document.querySelector("#piano-step-label").textContent.includes("Verse 2")'));
        await evaluate('document.querySelector("[data-action=melody]").click()');
        await delay(150);
        assert.equal(await evaluate('document.querySelector("#lyric-verse").value'),'1','playback resumes from the selected verse');
        await evaluate('document.querySelector("[data-action=melody]").click()');
        await evaluate('{const s=document.querySelector("#piano-position");s.value=0;s.dispatchEvent(new Event("input",{bubbles:true}));}');
        assert.equal(await evaluate('document.querySelector("#lyric-verse").value'),'0');
        await evaluate('{const p=document.querySelector("#song-passage");p.value="tune";p.dispatchEvent(new Event("change",{bubbles:true}));}');
        assert.equal(await evaluate('document.querySelector("#lyric-verse").disabled'),false);
        await evaluate('{const v=document.querySelector("#lyric-verse");v.value="2";v.dispatchEvent(new Event("change",{bubbles:true}));}');
        await poll(()=>evaluate('document.querySelector(".lyric-lines").textContent.includes("Through many dangers")'),'single verse selection');
      }
      if(slug==='lord-of-the-dance') {
        await evaluate('{const p=document.querySelector("#song-passage");p.value='+JSON.stringify(song.localContent?'chorus':'b')+';p.dispatchEvent(new Event("change",{bubbles:true}));document.querySelector("[data-action=song-view][data-view=notes]").click()}');
        await poll(()=>evaluate('!!document.querySelector(".player-keyboards")'),'piano view');
        if (song.lyrics) assert.equal(await evaluate('document.querySelector(".current-lyric").textContent.startsWith("When true")'),true);
        await evaluate('{const hand=document.querySelector("#song-hands");hand.value="right";hand.dispatchEvent(new Event("change",{bubbles:true}));document.querySelectorAll("[data-action=piano-step]")[1].click()}');
        assert.equal(await evaluate('document.querySelectorAll("[data-hand=left] .sounding").length'),0);
        assert.ok(await evaluate('document.querySelectorAll("[data-hand=right] .sounding").length')>0);
      }
    }
    if (slug==='fur-elise'||slug==='dont-stop-believin') {
      // The score shows page two even while only the opening is selected.
      const later=song.exercise.events.find(e=>e.beats>=.5&&e.right.some(n=>{
        const p=song.scoreMap[n.scoreKey];
        return n.attack && p.page===2 && p.y>50 && p.y<125;
      }));
      const point=song.scoreMap[later.right.find(n=>n.attack).scoreKey];
      assert.equal(await evaluate('document.querySelector("#song-passage").value'),'opening');
      await evaluate('document.querySelector("#follow-score").checked=false');
      await clickScorePoint(send,evaluate,'[data-score-page="2"] .score-overlay',{x:point.x,y:point.y+4});
      await poll(()=>evaluate('!!document.querySelector(\'[data-score-page="2"] .score-marker\')'),'jump from opening to second page');
      await pressSpace(send);
      assert.equal(await evaluate('document.querySelector("#song-passage").value'),'full');
      assert.equal(await evaluate('document.querySelector("#follow-score").checked'),false);
      assert.ok(await evaluate('document.querySelector("#playback-position").textContent.startsWith("Bar '+later.bar+' ·")'));
      await pressSpace(send);
      await poll(()=>evaluate('!!document.querySelector(".score-marker")'),'resume on printed page');
      await pressSpace(send);
      assert.equal(await evaluate('document.querySelector(".score-marker")'),null);
    }
    await checkAllSteps(song,slug);
    console.log(slug+': browser checks passed, including unrolled keyboards');
  }
  await evaluate('{const t=document.querySelector("#melody-tempo");t.value=90;t.dispatchEvent(new Event("change",{bubbles:true}));}');
  await poll(async()=>(await(await fetch(base+'/api/state')).json()).settings.songTempos?.['dont-stop-believin']===90,'save song tempo');
  await send('Page.navigate',{url:base+'/#song/fur-elise'});
  await poll(()=>evaluate('document.querySelector("h1")?.textContent==="Für Elise"&&document.querySelector("#melody-tempo")?.value==="144"'),'independent second song tempo');
  await send('Page.navigate',{url:base+'/#song/dont-stop-believin'});
  await poll(()=>evaluate('document.querySelector("h1")?.textContent.includes("Believin")&&document.querySelector("#melody-tempo")?.value==="90"'),'saved song tempo after navigation');
  await evaluate('window.__migsTempoOldDocument=true');
  await send('Page.reload');
  await poll(()=>evaluate('!window.__migsTempoOldDocument&&document.querySelector("#melody-tempo")?.value==="90"'),'saved song tempo after reload');
  await evaluate('document.querySelector("[data-action=song-tempo-reset]").click()');
  await poll(()=>evaluate('document.querySelector("#melody-tempo")?.value==="119"'),'reset reference tempo');
  await poll(async()=>(await(await fetch(base+'/api/state')).json()).settings.songTempos?.['dont-stop-believin']===undefined,'persist tempo reset');
  await send('Page.navigate',{url:base+'/#lesson/1'});
  await poll(()=>evaluate('!!document.querySelector("#lesson-player")&&document.querySelector("#melody-tempo")?.value==="37"'),'lesson tempo preserved');
  for (const slug of ['roses','roses-full']) {
  const response=await fetch(base+'/api/songs/'+slug);
  if (response.status===404 && slug==='roses-full') continue;
  const roses=await response.json();
  await send('Page.navigate',{url:base+'/#song/'+slug});
  await poll(()=>evaluate('document.querySelector("h1")?.textContent==='+JSON.stringify(roses.title)),'Roses page');
  if (roses.exercise) {
    await checkPrintedNotes(base,roses);
    for (const file of roses.downloadFiles || []) {
      assert.equal((await fetch(base+'/scores/'+file)).status,200,'download available: '+file);
    }
    await poll(()=>evaluate('!!document.querySelector("#melody-tempo")'),'local Roses player');
    assert.equal(await evaluate('document.querySelector("#melody-tempo").value'),String(roses.tempo.bpm));
    assert.equal(await evaluate('document.querySelector("#song-passage").value'),'full');
    await evaluate('document.querySelector("[data-action=song-view][data-view=notation]").click()');
    await poll(()=>evaluate('document.querySelector(".full-score-page")?.naturalWidth>0'),'local score image');
    await poll(()=>evaluate('[...document.querySelectorAll(".full-score-page")].every(x=>x.complete&&x.naturalWidth>0)'), 'all local score pages');
    assert.equal(await evaluate('document.querySelector(".player-keyboards")'),null);
    assert.equal(await evaluate('document.querySelector("[data-action=song-fingering]").getAttribute("aria-pressed")'),'false');
    await evaluate('window.__audioAttacks=0;window.__oldAudioStart=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.__audioAttacks++;return window.__oldAudioStart.apply(this,args)};document.querySelector("#follow-score").checked=false;document.querySelector("[data-action=melody]").click()');
    await poll(()=>evaluate('window.__audioAttacks>3&&!!document.querySelector(".score-marker")'),'audio notes and score markers');
    await evaluate('document.querySelector(".score-scroll").scrollIntoView({behavior:"instant",block:"start"})');
    await writeFile(path.join(temp,slug+'-score.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await evaluate('document.querySelector("[data-action=melody]").click();AudioBufferSourceNode.prototype.start=window.__oldAudioStart;document.querySelector("[data-action=song-view][data-view=notes]").click()');
    await poll(()=>evaluate('!!document.querySelector("#piano-position")'),'local piano navigation');
    // Every supplied note, including ornaments and held notes, has a visible
    // keyboard key and the correct finger at its static navigation step.
    const steps=roses.exercise.events.map(e=>({right:e.right.map(n=>[n.midi,n.finger]),left:e.left.map(n=>[n.midi,n.finger])}));
    assert.equal(await evaluate(`(()=>{const steps=${JSON.stringify(steps)};const slider=document.querySelector('#piano-position');for(let i=0;i<steps.length;i++){slider.value=i;slider.dispatchEvent(new Event('input',{bubbles:true}));for(const hand of ['right','left']){const keys=[...document.querySelectorAll('[data-hand="'+hand+'"] .sounding')];if(keys.length!==steps[i][hand].length)return 'key count at '+i;for(const [midi,finger] of steps[i][hand]){const key=keys.find(k=>Number(k.dataset.note)===midi);if(key?.querySelector('.key-finger').textContent!==String(finger))return 'finger at '+i+':'+midi;}}}return 'ok'})()`),'ok');
    for (const passage of roses.exercise.passages) {
      await evaluate(`{const p=document.querySelector('#song-passage');p.value=${JSON.stringify(passage.id)};p.dispatchEvent(new Event('change',{bubbles:true}));}`);
      const expectedEvents=roses.exercise.events.filter(e=>e.bar>=passage.from&&e.bar<=passage.to&&(e.bar!==passage.from||e.beat>=(passage.fromBeat||0))&&(e.bar!==passage.to||passage.toBeat===undefined||e.beat<passage.toBeat));
      assert.equal(await evaluate('Number(document.querySelector("#piano-position").max)'),expectedEvents.length-1,'passage covers exactly its selected bars');
    }
    await evaluate('{const p=document.querySelector("#song-passage");p.value="full";p.dispatchEvent(new Event("change",{bubbles:true}));const hand=document.querySelector("#song-hands");hand.value="right";hand.dispatchEvent(new Event("change",{bubbles:true}));document.querySelectorAll("[data-action=piano-step]")[1].click()}');
    assert.equal(await evaluate('document.querySelectorAll("[data-hand=left] .sounding").length'),0);
    assert.ok(await evaluate('document.querySelectorAll("[data-hand=right] .sounding").length')>0);
    await evaluate('document.querySelector("#song-hands").value="both";document.querySelector("#song-hands").dispatchEvent(new Event("change",{bubbles:true}));document.querySelector(".piano-navigation").scrollIntoView({behavior:"instant",block:"center"})');
    await writeFile(path.join(temp,slug+'-piano.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await evaluate('{const t=document.querySelector("#melody-tempo");t.value=48;t.dispatchEvent(new Event("change",{bubbles:true}));}');
    await poll(async()=>(await(await fetch(base+'/api/state')).json()).settings.songTempos?.[slug]===48,'local tempo persistence');
    await evaluate('document.querySelector("[data-action=song-tempo-reset]").click()');
    await poll(()=>evaluate('document.querySelector("#melody-tempo").value==='+JSON.stringify(String(roses.tempo.bpm))),'local reference tempo reset');
    console.log(slug+': notation, audio, markers, every keyboard step, fingerings, passages and tempo passed');
    await checkAllSteps(roses,slug);
  } else {
    assert.equal(await evaluate('document.querySelector("#melody-tempo")'),null,'source-only song has no misleading playback control');
    assert.ok(await evaluate('!!document.querySelector("a[href$=\\"outkast_roses_piano_solo.pdf\\"]")'));
  }
  await writeFile(path.join(temp,slug+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  }
  console.log('Per-song tempo persistence, reset, lesson isolation and Roses page passed');
  console.log('Screenshots: '+temp);
} finally {
  ws?.close(); chrome?.kill('SIGTERM'); server?.kill('SIGTERM');
  await delay(400);
  await rm(path.join(temp,'chrome'),{recursive:true,force:true,maxRetries:3});
  await rm(path.join(temp,'data'),{recursive:true,force:true,maxRetries:3});
}
