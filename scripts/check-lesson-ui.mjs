// Headless Chrome verification against an isolated server and throwaway progress.
// Node 22+ and Chrome are required. Screenshots go to a temporary directory.
import {clickScorePoint,pressSpace} from './check-playback-controls.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm,cp,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temp=await mkdtemp(path.join(tmpdir(),'migs-lesson-ui-'));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const chromePath=process.env.BUNNYKEYS_CHROME || process.env.MIGS_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let server,chrome,ws;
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
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},method==='Page.captureScreenshot'?30000:10000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1800,deviceScaleFactor:1,mobile:false});
  const course=await (await fetch(base+'/api/course')).json();
  for(const lesson of course.lessons.filter(l=>l.file)) {
    await send('Page.navigate',{url:base+'/#lesson/'+lesson.id});
    await poll(()=>evaluate('document.querySelector("h1")?.textContent==='+JSON.stringify(lesson.title)+'&&!!document.querySelector("#task-select")'),'lesson '+lesson.id);
    const steps=await evaluate(`[...document.querySelectorAll('.lesson-task')].map(t=>({
      title:t.dataset.title, content:t.textContent.trim().length, visible:!t.hidden, scores:t.querySelectorAll('figure').length
    }))`);
    assert.ok(steps.length>=2 && steps.every(t=>t.title && t.content), 'lesson '+lesson.id+' contains no empty tasks');
    assert.equal(steps.filter(t=>t.visible).length,1);
    assert.ok(steps[0].visible);
    assert.equal(await evaluate('document.querySelector("#task-select").length'),steps.length+1);
    assert.equal(await evaluate('document.querySelector("#player-panel").hidden'),true);
    if(lesson.id===7)assert.deepEqual(steps.slice(0,9).map(t=>t.scores),Array(9).fill(1));
    if(lesson.id<5){
      await evaluate('document.querySelector("[data-action=task-next]").click()');
      assert.equal(await evaluate('document.querySelector("#task-title").textContent'),steps[1].title);
      await evaluate('document.querySelector("[data-action=full-player]").click()');
      assert.equal(await evaluate('document.querySelector("#player-panel").hidden'),false);
      await evaluate('document.querySelector("[data-action=lesson-return]").click()');
      assert.equal(await evaluate('document.querySelector("#task-title").textContent'),steps[1].title);
      console.log('Lesson '+lesson.id+': guide and player return passed');
      continue;
    }
    const studies=[{id:'main',exercise:lesson.exercise},...lesson.studies];
    assert.equal(await evaluate('document.querySelectorAll("#lesson-study button").length'),studies.length);
    assert.ok(await evaluate('document.querySelectorAll("#lesson-steps .lesson-score-reference").length')>0);
    const jump = async label => {
      const ok = await evaluate(`(() => {
        const s=document.querySelector('#task-select');
        const index=[...s.options].findIndex(x=>x.textContent.includes(${JSON.stringify(label)}));
        if(index<0)return false;
        s.selectedIndex=index;s.dispatchEvent(new Event('change',{bubbles:true}));
        return document.querySelectorAll('.lesson-task:not([hidden])').length===1;
      })()`);
      assert.ok(ok, 'step '+label);
    };
    assert.equal(await evaluate('!!document.querySelector("#practice-recordings")'),false);
    if(lesson.id>=8) assert.ok(steps.slice(0,-1).every(t=>t.scores===1 || lesson.id===24 && t.scores===0),'one excerpt per task in '+lesson.id+' '+JSON.stringify(steps.filter(t=>t.scores!==1)));
    if(lesson.id>=13){
      assert.ok(steps.length>=6);

      if(lesson.id===13) {
        await jump('Turn C into C7');
        assert.equal(await evaluate('document.querySelectorAll(".lesson-task:not([hidden]) [data-sign=flat]").length'),1);
        await writeFile(path.join(temp,'dominant.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if(lesson.id===22 || lesson.id===23) {
        const bass=lesson.id===22;
        await evaluate(`window.__tones=[];if(!window.__monitorTones) window.__monitorTones=(async()=>{const {SoundEngine}=await import('/sound.js');const start=SoundEngine.prototype.start;SoundEngine.prototype.start=function(midi,options={}){window.__tones.push({midi,...options});return start.call(this,midi,options);};})()`);
        if(!bass)await evaluate('document.querySelector("[data-synth=attack]").value="0.35";document.querySelector("[data-synth=cutoff]").value="3800"');
        const control=bass?'[data-part=bass]':'[data-action=lesson-audio]';
        await evaluate('document.querySelector(".lesson-task:not([hidden]) '+control+'").click()');
        await poll(()=>evaluate('window.__tones.some(t=>!t.quiet)'),'primer playback');
        const played=await evaluate('window.__tones');
        if(bass){
          assert.deepEqual(played.slice(0,4).map(n=>n.midi),[86,79,79,79]);
          assert.equal(played[4].midi,48);
          assert.ok(played.slice(4).every(n=>n.midi===48));
        }else assert.deepEqual(played[0].pad,{attack:.35,cutoff:3800});
        await evaluate('document.querySelector(".lesson-task:not([hidden]) '+control+'").click()');
      }
    }
    if(lesson.id===9) {
      await jump('Play all four chords');
      const active='.lesson-task:not([hidden])';
      const noteAt=(root,i)=>root+' .score-event[data-sequence="'+i+'"] ellipse';
      const sounding=(root,i)=>evaluate(`!!document.querySelector('${root} .score-event.sounding[data-sequence="${i}"]')`);
      await evaluate(`(async()=>{const {SoundEngine}=await import('/sound.js');const start=SoundEngine.prototype.start;window.__chords=[];SoundEngine.prototype.start=function(midi,options){window.__chords.push(midi);return start.call(this,midi,options);};})()`);
      await clickScorePoint(send,evaluate,noteAt(active,4));
      await poll(()=>sounding(active,4),'play F from the second row');
      assert.deepEqual(await evaluate('__chords.slice(0,3)'),[65,69,72]);
      await clickScorePoint(send,evaluate,noteAt(active,6));
      await poll(()=>sounding(active,6),'jump to G during playback');
      assert.deepEqual(await evaluate('__chords.slice(-3)'),[67,71,74]);
      const y=await evaluate('scrollY');
      await pressSpace(send);
      assert.equal(await evaluate('!!document.querySelector(".audio-playing")'),false);
      await pressSpace(send);
      await poll(()=>sounding(active,6),'resume G with Space');
      assert.equal(await evaluate('scrollY'),y);
      await pressSpace(send);
      await evaluate(`document.querySelector('${active} .lesson-audio-tempo').focus()`);
      await pressSpace(send);
      assert.equal(await evaluate('!!document.querySelector(".audio-playing")'),false,'typing leaves playback alone');
      await evaluate('document.querySelector("[data-action=full-player]").click()');
      await evaluate('document.querySelector("[data-action=lesson-view][data-view=notation]").click()');
      await clickScorePoint(send,evaluate,noteAt('#lesson-player',4));
      await poll(()=>sounding('#lesson-player',4),'full player plays from the selected chord');
      assert.equal(await evaluate('document.querySelectorAll("#lesson-player .score-event.sounding").length'),2);
      await pressSpace(send);
      await evaluate('document.querySelector("[data-action=lesson-return]").click()');
      await jump('Place the left hand');
      const task='.lesson-task:not([hidden])';
      const text=await evaluate(`document.querySelector("${task}").textContent`);
      assert.match(text,/C3.*A3 is on the top line.*F3.*G3 is in the top space/s);
      assert.doesNotMatch(text,/\b[AFG]2\b/);
      assert.equal(await evaluate(`document.querySelectorAll("${task} ellipse.open-note").length`),8);
      await writeFile(path.join(temp,'bass-route.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    }
    if(lesson.id===8) {
      await jump('Read a chord');
      // A rotated bounding rectangle is taller than the ellipse itself.
      const boxes = await evaluate(`[...document.querySelectorAll(".lesson-task:not([hidden]) ellipse.open-note")].map(e=>{
        const m=e.getScreenCTM(), x=e.rx.baseVal.value, y=e.ry.baseVal.value;
        const mid=new DOMPoint(e.cx.baseVal.value,e.cy.baseVal.value).matrixTransform(m);
        const r=Math.hypot(m.b*x,m.d*y)+parseFloat(getComputedStyle(e).strokeWidth)*Math.hypot(m.b,m.d)/2;
        return {width:2*Math.hypot(m.a*x,m.c*y),top:mid.y-r,bottom:mid.y+r};
      }).sort((a,b)=>a.top-b.top)`);
      assert.equal(boxes.length,3);
      assert.ok(boxes[0].width>16 && boxes.slice(1).every((b,i)=>b.top>boxes[i].bottom),'legible, separate chord notes '+JSON.stringify(boxes));
      await writeFile(path.join(temp,'chord.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    }
    if(lesson.id===7) {
      assert.match(await evaluate('document.querySelector("#task-title").textContent'),/Warm up/);
      assert.equal(await evaluate('document.querySelectorAll(".lesson-task:not([hidden]) figure").length'),1);
      assert.equal(await evaluate('document.querySelector(".lesson-task:not([hidden]) figure").dataset.sourceLesson'),'6');
      await writeFile(path.join(temp,'warmup.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
      await evaluate('document.querySelector("[data-action=task-next]").click()');
      await poll(async()=>(await (await fetch(base+'/api/state')).json()).settings.lessonSteps?.[7]===1,'saved step');
      await send('Page.reload');
      await poll(()=>evaluate('document.querySelector("#task-title")?.textContent.includes("thumb under")'),'resume on crossing');
      await writeFile(path.join(temp,'crossing.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
      await evaluate('document.querySelector("[data-action=guide-fingering]").click()');
      await poll(()=>evaluate('!!document.querySelector(".lesson-task:not([hidden]) .score-fingering")'),'guide shows fingers');
      await evaluate('document.querySelector("[data-action=guide-fingering]").click()');
      await poll(()=>evaluate('!document.querySelector(".lesson-task:not([hidden]) .score-fingering")'),'guide hides fingers');
      await evaluate('document.querySelector("[data-action=task-back]").click()');
      assert.match(await evaluate('document.querySelector("#task-title").textContent'),/Warm up/);
      await jump('Join both directions');
      await evaluate('document.querySelector(".lesson-task:not([hidden]) [data-action=lesson-reference]").click()');
      await poll(()=>evaluate('!document.querySelector("#player-panel").hidden'),'open full score');
      await evaluate('document.querySelector("[data-action=lesson-return]").click()');
      assert.match(await evaluate('document.querySelector("#task-title").textContent'),/Join both/);
    }
    if(lesson.id===6) {
      await jump('B · Steps and skips');
      await evaluate(`document.querySelector('[data-score-reference="steps-skips"][data-bars="3-4"]').scrollIntoView({behavior:'instant',block:'center'})`);
      await writeFile(path.join(temp,'lesson-6-reference.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
      await evaluate(`document.querySelector('[data-score-reference="steps-skips"] [data-action="lesson-reference"]').click()`);
      await poll(()=>evaluate('document.querySelector("#lesson-study").dataset.study==="steps-skips"&&!document.querySelector("#lesson-study button:disabled")'),'reference opens B');
      assert.match(await evaluate('document.querySelector("#lesson-player").textContent'),/Steps and skips/);
      await evaluate('document.querySelector("[data-action=lesson-fingering]").click()');
      await poll(()=>evaluate('!document.querySelector("#lesson-steps .score-fingering")'),'reference fingering hidden');
      await evaluate('document.querySelector("[data-action=lesson-fingering]").click()');
      await poll(()=>evaluate('!!document.querySelector("#lesson-steps .score-fingering")'),'reference fingering shown');
      await evaluate('document.querySelector("[data-action=lesson-return]").click()');
      await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
      await evaluate(`document.querySelector('[data-score-reference="steps-skips"][data-bars="3-4"]').scrollIntoView({behavior:'instant',block:'center'})`);
      assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'no horizontal page overflow');
      await writeFile(path.join(temp,'lesson-6-reference-mobile.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
      await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1800,deviceScaleFactor:1,mobile:false});
      await evaluate(`(async()=>{const {SoundEngine}=await import('/sound.js');const start=SoundEngine.prototype.start;window.__tones=[];SoundEngine.prototype.start=function(midi,options={}){window.__tones.push({midi,...options});return start.call(this,midi,options);};})()`);
      await evaluate(`{const input=document.querySelector('.lesson-audio-tempo');input.value=180;input.dispatchEvent(new Event('change',{bubbles:true}));}`);
      await poll(async()=>(await (await fetch(base+'/api/state')).json()).settings.melodyTempo===180,'local tempo saved');
      await jump('New notes');
      const local='[data-score-reference="main"][data-bars="1-2"][data-hands="right"]';
      await evaluate(`document.querySelector('${local} [data-action="lesson-audio"]').click()`);
      await poll(()=>evaluate('!!document.querySelector(".lesson-score-reference.audio-playing .score-event.sounding")'),'excerpt playback');
      await poll(()=>evaluate('!document.querySelector(".audio-playing")'),'excerpt finished');
      assert.deepEqual(await evaluate('window.__tones.map(n=>n.midi)'),[60,62,64,67,65,64,62,60],'only displayed right-hand notes sound');
      assert.equal(await evaluate('document.querySelector("#lesson-study").dataset.study'),'steps-skips','mini-player must not replace the main exercise');
      assert.equal((await (await fetch(base+'/api/state')).json()).settings.lessonStudies[6],'steps-skips');
      await evaluate(`document.querySelector('#lesson-study [data-study="main"]').click()`);
      await poll(()=>evaluate('!document.querySelector("#lesson-study button:disabled")'),'restore exercise A');
      assert.equal(await evaluate('document.querySelectorAll("#lesson-player .notation-display").length'),4,'all eight bars restored');
      await jump('Listening practice');
      await evaluate(`window.__tones=[];document.querySelector('[data-ear-id="ending"] [data-part="ending"]').click()`);
      await poll(()=>evaluate('!!document.querySelector(".lesson-ear-card.audio-playing")'),'ear count-in');
      assert.equal(await evaluate('document.querySelector("[data-ear-id=ending] .ear-answer").hidden'),true);
      await poll(()=>evaluate('!document.querySelector(".audio-playing")'),'ear phrase finished');
      assert.equal(await evaluate('window.__tones.filter(n=>n.quiet).length'),4);
      assert.deepEqual(await evaluate('window.__tones.filter(n=>!n.quiet).map(n=>n.midi)'),[65,64,62,60],'ending playback excludes the written opening');
      await evaluate(`document.querySelector('[data-ear-id="ending"] [data-action="ear-answer"]').click()`);
      assert.equal(await evaluate('document.querySelector("[data-ear-id=ending] .ear-answer").hidden'),false);
      await evaluate(`document.querySelector('[data-ear-id="ending"]').scrollIntoView({behavior:'instant',block:'center'})`);
      await writeFile(path.join(temp,'lesson-6-listening.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
      await jump('New notes');
      await evaluate(`document.querySelector('${local} [data-action="lesson-audio"]').click()`);
      await poll(()=>evaluate('!!document.querySelector(".audio-playing")'),'start local again');
      await evaluate('document.querySelector("[data-action=melody]").click()');
      await poll(()=>evaluate('!!document.querySelector("#lesson-player .score-event.sounding")&&!document.querySelector(".audio-playing")'),'main playback stops excerpt');
      await evaluate('document.querySelector("[data-action=melody]").click()');
      console.log('Mini-player notes, count-in, hidden answers, independent selection and return to eight bars passed');
    }
    await evaluate(`{const s=document.querySelector('#task-select');s.selectedIndex=s.length-1;s.dispatchEvent(new Event('change',{bubbles:true}));}`);
    assert.equal(await evaluate('!!document.querySelector("[data-action=complete]").getClientRects().length'),true);
    assert.equal(await evaluate('document.querySelector("[data-action=task-next]").hidden'),true);
    await evaluate('document.querySelector("[data-action=full-player]").click()');
    for(const study of studies) {
      await evaluate(`document.querySelector('#lesson-study [data-study="${study.id}"]').click()`);
      await poll(()=>evaluate('!document.querySelector("#lesson-study button:disabled")'),'save exercise');
      assert.ok(await evaluate('document.querySelector("#study-instructions").textContent.length')>150);
      await evaluate('document.querySelector("[data-action=lesson-view][data-view=notation]").click()');
      assert.ok(await evaluate('document.querySelectorAll("#lesson-player .notation-display").length')>0);
      assert.equal(await evaluate('document.querySelectorAll("#lesson-player .key-signature").length')>0,study.exercise.keySignature==='G');
      assert.equal(await evaluate('document.querySelectorAll("#lesson-player .score-fingering").length')>0,lesson.id<=6);
      await evaluate('document.querySelector("[data-action=lesson-view][data-view=notes]").click()');
      assert.equal(await evaluate('document.querySelector("#piano-position").max'),String(study.exercise.events.length-1));
      const notes=study.exercise.events.map(e=>({right:e.right||[],left:e.left||[]}));
      assert.equal(await evaluate(`(()=>{const events=${JSON.stringify(notes)};const s=document.querySelector('#piano-position');for(let i=0;i<events.length;i++){s.value=i;s.dispatchEvent(new Event('input',{bubbles:true}));for(const hand of ['right','left'])for(const note of events[i][hand]){const k=document.querySelector('[data-hand="'+hand+'"] [data-note="'+note.midi+'"]');if(!k?.classList.contains('sounding')||k.querySelector('.key-finger').textContent!==String(note.finger))return 'mismatch '+i;}}return 'ok'})()`),'ok');
      await evaluate('document.querySelector("[data-action=lesson-view][data-view=notation]").click()');
    }
    await evaluate('document.querySelector("#lesson-player").scrollIntoView({behavior:"instant",block:"start"})');
    await writeFile(path.join(temp,'lesson-'+lesson.id+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await evaluate('window.__oldLessonDocument=true');await send('Page.reload');
    await poll(()=>evaluate('!window.__oldLessonDocument&&document.querySelector("#lesson-study")?.dataset.study==='+JSON.stringify(studies.at(-1).id)),'saved selection after reload');
    await evaluate('document.querySelector("[data-action=full-player]").click()');
    await evaluate('document.querySelector("[data-action=melody]").click()');
    await poll(()=>evaluate('!!document.querySelector("#lesson-player .score-event.sounding")'),'playback');
    await evaluate('document.querySelector("[data-action=melody]").click()');
    console.log('Lesson '+lesson.id+': '+studies.length+' exercises, notes, fingerings, playback and persistence passed');
  }
  await send('Page.navigate',{url:base+'/#journal'});
  await poll(()=>evaluate('!!document.querySelector("#practice-recordings")'),'journal recordings');
  await send('Page.navigate',{url:base+'/#lesson/8'});
  await poll(()=>evaluate('!!document.querySelector("#task-title")&&!document.querySelector("#practice-recordings")'),'lesson without recorder');
  console.log('Screenshots: '+temp);
} finally {
  ws?.close(); chrome?.kill('SIGTERM'); server?.kill('SIGTERM');
  await delay(400);
  await rm(path.join(temp,'chrome'),{recursive:true,force:true,maxRetries:3});
  await rm(path.join(temp,'data'),{recursive:true,force:true,maxRetries:3});
}
