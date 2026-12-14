// Headless Chrome verification against an isolated server and throwaway progress.
// Node 22+ and Chrome are required. Screenshots go to a temporary directory.
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm,cp,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temp=await mkdtemp(path.join(tmpdir(),'migs-flashcard-ui-'));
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
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},10000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  const enter=async()=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});};
  await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1800,deviceScaleFactor:1,mobile:false});
  const request=async(endpoint,method='GET',data)=>{const r=await fetch(base+'/api/'+endpoint,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','X-Bunnykeys-Local':'1'},...(data?{body:JSON.stringify(data)}:{})});const result=await r.json();assert.ok(r.ok,JSON.stringify(result));return result;};
  const errors=[];const previousMessage=ws.onmessage;ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);previousMessage(e);};await send('Runtime.enable');
  await request('active','PUT',{lessonId:7});
  // Simulate a two-port cable and browser permission in this throwaway profile.
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.__midiPort=Object.assign(new EventTarget(),{id:'piano-2',name:'Cable Port 2',state:'connected'});
    window.__otherPort=Object.assign(new EventTarget(),{id:'piano-1',name:'Cable Port 1',state:'connected'});
    window.__access=Object.assign(new EventTarget(),{inputs:new Map([['piano-1',__otherPort],['piano-2',__midiPort]])});
    window.__requests=0;
    Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:sessionStorage.midiPermission||'prompt'})}});
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>{
      __requests++;
      sessionStorage.midiPermission='granted';
      return __access;
    }});
    window.__plug=(port,state)=>{port.state=state;__access.dispatchEvent(new Event('statechange'));};
  `});
  await send('Page.navigate',{url:base+'/#flashcards'});await poll(()=>evaluate('!!document.querySelector("[data-fc=start]")'),'flashcards page');
  assert.equal(await evaluate('__requests'),0,'no automatic permission prompt');
  await evaluate(`document.querySelector('.fc-midi').open=true;document.querySelector('[data-fc=midi]').click()`);
  await poll(()=>evaluate('document.querySelector("#fc-midi-device")?.value==="piano-1"'),'first connection');
  await evaluate(`{const device=document.querySelector('#fc-midi-device');device.value='piano-2';device.dispatchEvent(new Event('change',{bubbles:true}));}`);
  await poll(async()=>(await request('state')).settings.midiMonitor?.deviceId==='piano-2','preferred port saved');
  await evaluate('window.__reloadPending=true');await send('Page.reload');
  await poll(()=>evaluate('!window.__reloadPending&&document.querySelector("#fc-midi-device")?.value==="piano-2"'),'automatic MIDI on page reload');
  assert.equal(await evaluate('document.querySelector(".fc-midi summary").textContent.includes("Cable Port 2")'),true);
  const screenshot=async name=>writeFile(path.join(temp,name+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  const digit=async number=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:String(number),code:'Digit'+number,windowsVirtualKeyCode:48+number});await send('Input.dispatchKeyEvent',{type:'keyUp',key:String(number),code:'Digit'+number,windowsVirtualKeyCode:48+number});};
  const refresh=async()=>{await evaluate('document.querySelector("[data-fc-tab=study]").click()');await poll(()=>evaluate('!!document.querySelector("[data-fc=start]")'),'ready');};
  const prepare=async(settings,predicate=()=>true)=>{
    await request('flashcards/settings','PUT',{throughLesson:12,newPerDay:100,noteSeconds:0,autoAddCategories:false,...settings});
    // Skip unrelated facts only in this throwaway profile, to exercise each UI type.
    for(let i=0;i<60;i++) {
      const d=await request('flashcards'),c=d.cards.find(c=>c.id===d.queue[0]);assert.ok(c,'test selection contains a card');
      if(predicate(c)){await refresh();await evaluate('document.querySelector("[data-fc=start]").click()');await poll(()=>evaluate('!!document.querySelector("[data-fc=reveal]")'),'question');return c;}
      const a=await request('flashcards/start','POST',{cardId:c.id});await request('flashcards/review','POST',{attemptId:a.attemptId,grade:'easy',outcome:'reveal'});
    }throw Error('Target question type unavailable');
  };
  const rate=async(number,card)=>{
    await poll(()=>evaluate('document.querySelectorAll("[data-fc-grade]").length===4'),'four ratings');
    assert.equal(await evaluate('!!document.querySelector("[data-fc=next]")'),false,'correct answer waits for rating, not Next');
    await digit(number);
    await poll(()=>evaluate('!document.querySelector("[data-fc-grade]")&&(!!document.querySelector("[data-fc=reveal]")||!!document.querySelector("[data-fc=start]"))'),'rating saves and advances');
    const latest=(await request('flashcards')).history[0];assert.equal(latest.cardId,card.id);assert.equal(latest.grade,['again','hard','good','easy'][number-1]);return latest;
  };
  const typed=async(selector,value)=>{await evaluate(`document.querySelector('${selector}').value=${JSON.stringify(value)};document.querySelector('${selector}').focus()`);await enter();};
  let card=await prepare({categories:['treble-notes'],direction:'forward'}),before=(await request('export')).flashcards.reviews.length;
  // Correct notes are checked immediately but are only scheduled after rating.
  await typed('#fc-answer',card.noteName);await poll(()=>evaluate('document.querySelector(".fc-result")?.textContent==="Correct"'),'typed correctness');
  assert.equal((await request('export')).flashcards.reviews.length,before);
  await screenshot('correct-with-ratings');assert.equal((await rate(1,card)).outcome,'correct');
  card=await prepare({categories:['bass-notes'],direction:'forward',answerMode:'piano'});
  await evaluate(`document.querySelector('[data-answer-midi="${card.noteMidi}"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))`);await rate(2,card);
  // MIDI takes the same check/rate path and only answers once while held.
  card=await prepare({categories:['treble-notes'],direction:'forward',answerMode:'name'});
  await evaluate(`document.querySelector('#fc-answer').value='D';__plug(__midiPort,'disconnected');`);
  assert.equal(await evaluate('document.querySelector("#fc-midi-device").value'),'piano-1');
  await evaluate("__plug(__otherPort,'disconnected')");
  assert.equal(await evaluate('document.querySelector("[data-midi-hint]").hidden'),true);
  await evaluate("__plug(__otherPort,'connected');__plug(__midiPort,'connected')");
  assert.equal(await evaluate('document.querySelector("#fc-midi-device").value'),'piano-2','preferred port reclaimed');
  assert.equal(await evaluate('document.querySelector("#fc-answer").value'),'D','unplug preserves typed answer');
  assert.equal(await evaluate('document.querySelector("[data-midi-hint]").hidden'),false);
  await evaluate(`{const e=new Event('midimessage');e.data=new Uint8Array([144,${card.noteMidi},80]);window.__midiPort.dispatchEvent(e);}`);await rate(3,card);
  card=await prepare({categories:['keyboard-notes'],direction:'forward'});
  assert.equal(await evaluate('!!document.querySelector(".fc-midi-ready")'),false,'naming a pictured key never offers MIDI');
  before=(await request('export')).flashcards.reviews.length;
  await evaluate(`{for(const n of [${card.keyboard.pitchClass+60},${(card.keyboard.pitchClass+1)%12+60}])for(const data of [[144,n,80],[128,n,0]]){const e=new Event('midimessage');e.data=new Uint8Array(data);window.__midiPort.dispatchEvent(e);}}`);
  assert.equal(await evaluate('!!document.querySelector("#fc-answer")&&!document.querySelector(".fc-result")'),true,'MIDI presses leave the naming question unanswered');
  assert.equal((await request('export')).flashcards.reviews.length,before,'ignored MIDI does not alter the review schedule');
  await typed('#fc-answer',card.acceptedAnswers.at(-1));await rate(4,card);
  // Staff placement is one click; a wrong placement saves Again, with no ratings.
  card=await prepare({categories:['treble-notes','bass-notes'],direction:'reverse'});
  assert.equal(await evaluate('!!document.querySelector("[data-fc=check-position]")'),false);
  before=(await request('export')).flashcards.reviews.length;
  const staffBox=await evaluate('{const b=document.querySelector(".fc-staff-answer").getBoundingClientRect();({x:b.x,y:b.y,width:b.width,height:b.height})}');
  for(const x of [180,430]) {
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:staffBox.x+x/540*staffBox.width,y:staffBox.y+140/290*staffBox.height});
    assert.equal(await evaluate('Number(document.querySelector(".fc-staff-target ellipse").getAttribute("cx"))'),x);
  }
  await evaluate(`document.querySelector('[data-staff-step="${card.staffStep}"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
  await poll(()=>evaluate('document.querySelector(".fc-result")?.textContent==="Correct"'),'staff placed and checked');
  assert.equal(await evaluate('Number(document.querySelector(".fc-position-selected ellipse").getAttribute("cx"))'),430);
  assert.equal((await request('export')).flashcards.reviews.length,before);await screenshot('staff-placement');await rate(3,card);
  card=await prepare({categories:['treble-notes','bass-notes'],direction:'reverse'});
  await evaluate(`document.querySelector('[data-staff-step="${card.staffStep}"]').focus()`);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});await enter();
  await poll(()=>evaluate('document.querySelector(".fc-result")?.textContent.startsWith("Incorrect")'),'wrong adjacent staff position');
  assert.equal(await evaluate('document.querySelectorAll("[data-fc-grade]").length'),0);
  let saved=(await request('flashcards')).history[0];assert.equal(saved.answer,card.staffStep+1);assert.equal(saved.grade,'again');
  await screenshot('staff-correction');
  // Keyboard selection also leaves the recall difficulty to the learner.
  card=await prepare({categories:['keyboard-notes'],direction:'reverse'});
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  assert.ok(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'));
  assert.ok(await evaluate('{const svg=document.querySelector(".fc-keyboard-answer");svg.getBoundingClientRect().width/Number(svg.dataset.whiteCount)>=28}'));
  await screenshot('mobile-key-location');
  await evaluate(`document.querySelector('[data-answer-midi="${card.keyboard.target}"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))`);await rate(3,card);
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1800,deviceScaleFactor:1,mobile:false});
  // Correct short facts get ratings; wrong text saves Again automatically.
  card=await prepare({categories:['duration'],direction:'forward'},c=>c.acceptedAnswers.length>0);
  await typed('#fc-theory-answer',card.acceptedAnswers[0]);await poll(()=>evaluate('document.querySelector(".fc-text-match")?.textContent==="Correct."'),'checked theory');
  await rate(2,card);
  card=await prepare({categories:['duration'],direction:'forward'},c=>c.acceptedAnswers.length>0);
  await typed('#fc-theory-answer','not the answer');await poll(()=>evaluate('document.querySelector(".fc-result")?.textContent.startsWith("Incorrect")'),'wrong text');
  assert.equal(await evaluate('document.querySelectorAll("[data-fc-grade]").length'),0);assert.equal((await request('flashcards')).history[0].grade,'again');
  // Drawing uses real pointer input and preserves strokes through pause/resume.
  // Both beginner drawing cards can be buried by their alias siblings on the same day.
  card=await prepare({categories:['clefs'],direction:'reverse',throughLesson:99},c=>c.kind==='clef-drawing');
  assert.equal(await evaluate('document.querySelectorAll("[data-drawing-pad] line").length'),5);
  const draw=async()=>{const box=await evaluate('{const b=document.querySelector("[data-drawing-pad]").getBoundingClientRect();({x:b.x,y:b.y,width:b.width,height:b.height})}');
    const pts=[[.12,.25],[.18,.2],[.24,.3],[.22,.45],[.14,.6]];
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:box.x+pts[0][0]*box.width,y:box.y+pts[0][1]*box.height,button:'left',clickCount:1});
    for(const [x,y] of pts.slice(1))await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:box.x+x*box.width,y:box.y+y*box.height,button:'left',buttons:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:box.x+.14*box.width,y:box.y+.6*box.height,button:'left',clickCount:1});};
  await draw();assert.equal(await evaluate('document.querySelectorAll(".fc-drawing-stroke").length'),1);
  await evaluate('document.querySelector("[data-fc=undo-drawing]").click()');assert.equal(await evaluate('document.querySelectorAll(".fc-drawing-stroke").length'),0);
  await draw();await evaluate('document.querySelector("[data-fc=clear-drawing]").click()');await draw();
  await evaluate(`{window.__hidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__hidden});document.dispatchEvent(new Event('visibilitychange'));window.__hidden=false;document.querySelector('[data-fc=resume]').click();}`);
  await poll(()=>evaluate('!!document.querySelector("[data-drawing-pad]")'),'drawing resumed');await evaluate('delete document.hidden');
  assert.equal(await evaluate('document.querySelectorAll(".fc-drawing-stroke").length'),1);
  await screenshot('draw-clef');await evaluate('document.querySelector("[data-fc=reveal]").click()');
  assert.equal(await evaluate('document.querySelectorAll(".fc-drawing-comparison svg,.fc-drawing-comparison img").length'),2);
  assert.equal(await evaluate('document.querySelectorAll("[data-fc-grade]").length'),4);await screenshot('compare-clef');
  saved=await rate(4,card);assert.ok(saved.drawing[0].length>=5);assert.equal(saved.outcome,'self-rated');
  // A lost check response retains the original answer; a lost rating saves once.
  card=await prepare({categories:['bass-notes'],direction:'forward'});
  await evaluate(`{window.__realFetch=window.fetch;window.__loseCheck=true;window.fetch=async(...args)=>{const response=await window.__realFetch(...args);if(window.__loseCheck&&String(args[0]).endsWith('/api/flashcards/check')){window.__loseCheck=false;throw Error('Lost check response');}return response;};}`);
  await typed('#fc-answer',card.noteName);await poll(()=>evaluate('!!document.querySelector("[data-fc=retry-check]")'),'check retry');
  await evaluate('document.querySelector("[data-fc=retry-check]").click()');await poll(()=>evaluate('!!document.querySelector("[data-fc-grade=good]")'),'correct after retry');
  before=(await request('export')).flashcards.reviews.length;
  await evaluate(`{window.__loseReview=true;window.fetch=async(...args)=>{const response=await window.__realFetch(...args);if(window.__loseReview&&String(args[0]).endsWith('/api/flashcards/review')){window.__loseReview=false;throw Error('Lost rating response');}return response;};}`);
  await digit(3);await poll(()=>evaluate('!!document.querySelector("[data-fc=retry]")'),'rating retry');
  assert.equal((await request('export')).flashcards.reviews.length,before+1);
  await evaluate('document.querySelector("[data-fc=retry]").click()');await poll(()=>evaluate('!!document.querySelector("[data-fc=reveal]")||!!document.querySelector("[data-fc=start]")'),'rating retry advances');
  assert.equal((await request('export')).flashcards.reviews.length,before+1);await evaluate('window.fetch=window.__realFetch');
  // Timer expiry still saves Again. No four-button rating is offered.
  card=await prepare({categories:['treble-notes'],direction:'forward',noteSeconds:3});
  await poll(()=>evaluate('document.querySelector(".fc-result")?.textContent.includes("Time limit reached")'),'timeout');
  assert.equal(await evaluate('document.querySelectorAll("[data-fc-grade]").length'),0);assert.equal((await request('flashcards')).history[0].grade,'again');
  await refresh();const overview=await request('flashcards'),stats=overview.stats;
  assert.equal(overview.queue.length,stats.newAvailable+stats.learning+stats.review);await screenshot('study-counts');
  await evaluate('document.querySelector("[data-fc-tab=settings]").click()');await poll(()=>evaluate('!!document.querySelector("[data-fc-category=rests]")'),'settings');
  await evaluate('document.querySelector("[data-fc-category=rests]").click()');await poll(async()=>(await request('flashcards')).settings.categories.includes('rests'),'category saved');
  // Free study ignores scheduled-review limits and samples with replacement.
  await request('flashcards/settings','PUT',{categories:[],direction:'reverse',newPerDay:0});
  const srsBefore=(await request('export')).flashcards;
  await request('free-study/settings','PUT',{clef:'treble',scope:'covered',seconds:0});
  await evaluate('document.querySelector("[data-fc-tab=free]").click()');await poll(()=>evaluate('!!document.querySelector("[data-free=start]")'),'free-study controls');
  let free=await request('free-study');assert.ok(free.pool.length>0);assert.ok(free.pool.every(c=>c.kind==='note'&&c.clef==='treble'&&c.lesson<=7));
  const freeCard=free.pool[0];
  await evaluate('window.__realRandom=Math.random;Math.random=()=>0;document.querySelector("[data-free=start]").click()');
  await poll(()=>evaluate('!!document.querySelector("#free-answer")'),'free note');await screenshot('free-study-note');
  await typed('#free-answer',freeCard.noteName);await poll(()=>evaluate('document.querySelector("#free-response .fc-result")?.textContent.startsWith("Correct")'),'free correctness');
  assert.equal(await evaluate('document.querySelectorAll("[data-fc-grade]").length'),0);
  await poll(()=>evaluate('!!document.querySelector("#free-answer")'),'automatic random next note');
  await typed('#free-answer','C8');await poll(()=>evaluate('document.querySelector("#free-response .fc-result")?.textContent.startsWith("Incorrect")'),'free correction');
  await screenshot('free-study-correction');
  await poll(()=>evaluate('!!document.querySelector("#free-answer")'),'endless reading');
  let freeExport=(await request('export')).freeStudy;
  assert.equal(freeExport.answers.length,2);assert.ok(freeExport.answers.every(a=>a.cardId===freeCard.id),'same note may immediately repeat');
  assert.deepEqual((await request('export')).flashcards,srsBefore,'free study leaves FSRS unchanged');
  await evaluate('document.querySelector("[data-free=pause]").click()');await poll(()=>evaluate('!!document.querySelector("[data-free=resume]")'),'free paused');
  await evaluate('document.querySelector("[data-free-setting=clef]").value="bass";document.querySelector("[data-free-setting=clef]").dispatchEvent(new Event("change",{bubbles:true}))');
  await poll(()=>evaluate('!!document.querySelector("[data-free=start]")&&!document.querySelector("[data-free=start]").disabled'),'bass pool ready');
  free=await request('free-study');assert.ok(free.pool.length>0);assert.ok(free.pool.every(c=>c.clef==='bass'));
  await evaluate('document.querySelector("[data-free=start]").click()');await poll(()=>evaluate('!!document.querySelector("#free-answer")'),'bass question despite paused review category');
  assert.equal(await evaluate('document.querySelector("#fc-midi-device").value'),'piano-2','Free study keeps preferred MIDI input');
  assert.equal(await evaluate('__requests'),1,'one connection across study tabs');
  await evaluate(`{const e=new Event('midimessage');e.data=new Uint8Array([144,${free.pool[0].noteMidi},80]);window.__midiPort.dispatchEvent(e);}`);
  await poll(()=>evaluate('document.querySelector("#free-response .fc-result")?.textContent.startsWith("Correct")'),'free MIDI answer');
  await poll(()=>evaluate('!!document.querySelector("#free-answer")'),'free continues after MIDI');
  await evaluate('document.querySelector("[data-free-setting=seconds]").value="3";document.querySelector("[data-free-setting=seconds]").dispatchEvent(new Event("change",{bubbles:true}))');
  await poll(()=>evaluate('!!document.querySelector("[data-free=start]")&&!document.querySelector("[data-free=start]").disabled'),'timed free controls');
  await evaluate('document.querySelector("[data-free=start]").click()');await poll(()=>evaluate('!!document.querySelector("#free-clock")'),'free timer');
  await evaluate(`{window.__hidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__hidden});document.dispatchEvent(new Event('visibilitychange'));}`);
  await poll(()=>evaluate('!!document.querySelector("[data-free=resume]")'),'free pauses when hidden');
  await delay(3200);assert.equal((await request('export')).freeStudy.answers.length,3);
  await evaluate('window.__hidden=false;delete document.hidden;document.querySelector("[data-free=resume]").click()');
  await poll(()=>evaluate('!!document.querySelector("#free-answer")'),'free resumes');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  assert.ok(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'));
  await evaluate('document.querySelector("[data-free=pause]").click();document.querySelector("[data-free=resume]").click()');await poll(()=>evaluate('!!document.querySelector("#free-answer")'),'mobile free question');await screenshot('free-study-mobile');
  await evaluate('document.querySelector("[data-free=pause]").click()');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1800,deviceScaleFactor:1,mobile:false});
  await evaluate('Math.random=window.__realRandom');
  await evaluate('window.__reloadPending=true');
  await send('Page.reload');await poll(()=>evaluate('!window.__reloadPending&&!!document.querySelector("[data-fc-tab=free]")'),'reload with free study');
  await evaluate('document.querySelector("[data-fc-tab=free]").click()');await poll(()=>evaluate('!!document.querySelector("[data-free=start]")'),'free settings restored');
  assert.equal(await evaluate('document.querySelector("[data-free-setting=clef]").value'),'bass');assert.equal(await evaluate('document.querySelector("[data-free-setting=seconds]").value'),'3');
  assert.equal((await request('export')).freeStudy.answers.length,3);assert.deepEqual((await request('export')).flashcards,srsBefore);
  await evaluate('document.querySelector("[data-free=start]").click()');await poll(()=>evaluate('!!document.querySelector("#free-clock")'),'timed free before navigation');
  await evaluate('document.querySelector("[data-fc-tab=study]").click()');await poll(()=>evaluate('!!document.querySelector("[data-fc=start]")'),'normal reviews restored');
  await delay(3200);assert.equal((await request('export')).freeStudy.answers.length,3,'leaving Free study cancels its timer');
  assert.deepEqual((await request('export')).flashcards,srsBefore);

  // One shared 30-second clock, immediate random questions and persisted +1/-1 scores.
  await evaluate('document.querySelector("[data-fc-tab=free]").click()');await poll(()=>evaluate('!!document.querySelector("[data-free=start]")'),'free game controls');
  await evaluate('document.querySelector("[data-free-setting=seconds]").value="game";document.querySelector("[data-free-setting=seconds]").dispatchEvent(new Event("change",{bubbles:true}))');
  await poll(()=>evaluate('!!document.querySelector("[data-free-setting=gameInput]")'),'game mode selected');
  free=await request('free-study');const gameCard=free.pool[0];
  await evaluate('window.__realRandom=Math.random;Math.random=()=>0;document.querySelector("[data-free=start]").click()');
  await poll(()=>evaluate('!!document.querySelector("#free-game-clock")&&!!document.querySelector("#free-answer")'),'game started');
  assert.equal(await evaluate('!!document.querySelector("[data-free=pause]")'),false,'a speed game cannot pause');
  assert.equal(await evaluate('document.querySelector("[data-free-setting=clef]").disabled'),true,'pool stays fixed for the round');
  await evaluate(`{const e=new Event('midimessage');e.data=[144,60,90];__midiPort.dispatchEvent(e);}`);
  assert.equal(await evaluate('!!document.querySelector("#free-answer")&&document.querySelector("#fc-midi-device").disabled'),true,'typing rounds ignore MIDI and keep settings locked');
  const activeGame=(await request('free-study')).activeGame;assert.equal(activeGame.endsAt-activeGame.startedAt,30000);
  for(const [value,score] of [[gameCard.noteName,1],['C8',0],[gameCard.noteName,1]]){
    await typed('#free-answer',value);await poll(()=>evaluate(`document.querySelector("#free-game-score")?.textContent==="${score}"&&!!document.querySelector("#free-answer")`),'game scores and immediately advances');
    assert.equal(await evaluate('document.querySelector("#free-answer").value'),'');
  }
  assert.equal((await request('free-study')).activeGame.endsAt,activeGame.endsAt,'answering does not reset the clock');
  await screenshot('free-game-playing');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await evaluate('document.querySelector("#free-question").scrollIntoView({block:"start",behavior:"instant"})');
  assert.ok(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'));
  await screenshot('free-game-mobile');
  await evaluate(`{window.__hidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__hidden});document.dispatchEvent(new Event('visibilitychange'));}`);
  assert.equal(await evaluate('!!document.querySelector("[data-free=resume]")'),false);
  await delay((await request('free-study')).activeGame.remainingMs+200);
  await poll(()=>evaluate('!!document.querySelector(".free-game-result")'),'game ends automatically at 30 seconds');
  await evaluate('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))');
  assert.equal(await evaluate('document.querySelector(".free-game-result strong").textContent'),'1');
  assert.equal(await evaluate('!!document.querySelector("#free-answer")'),false,'no answers after the deadline');
  await screenshot('free-game-result');
  const gameSaved=(await request('export')).freeStudy;assert.equal(gameSaved.games[0].correct,2);assert.equal(gameSaved.games[0].wrong,1);
  assert.deepEqual((await request('export')).flashcards,srsBefore,'game leaves scheduled reviews unchanged');
  await evaluate('window.__reloadPending=true');await send('Page.reload');await poll(()=>evaluate('!window.__reloadPending&&!!document.querySelector("[data-fc-tab=free]")'),'game reload');
  await evaluate('document.querySelector("[data-fc-tab=free]").click()');await poll(()=>evaluate('!!document.querySelector(".free-game-best")'),'saved personal best');
  assert.equal(await evaluate('document.querySelector(".free-game-best strong").textContent'),'1');
  // MIDI has its own record, and ending a round early cannot set a best.
  await evaluate('document.querySelector("[data-free-setting=gameInput]").value="midi";document.querySelector("[data-free-setting=gameInput]").dispatchEvent(new Event("change",{bubbles:true}))');
  await poll(()=>evaluate('document.querySelector(".free-game-best strong")?.textContent==="—"'),'MIDI records are separate');
  await poll(()=>evaluate('document.querySelector("#fc-midi-device")?.value==="piano-2"'),'MIDI game ready after reload');
  await evaluate('Math.random=()=>0;document.querySelector("[data-free=start]").click()');await poll(()=>evaluate('!!document.querySelector("#free-game-clock")&&!!document.querySelector("[data-free=reveal]")'),'MIDI game question');
  assert.equal(await evaluate('!!document.querySelector("#free-answer")'),false);
  await evaluate(`{const e=new Event('midimessage');e.data=new Uint8Array([144,${gameCard.noteMidi},80]);window.__midiPort.dispatchEvent(e);}`);
  await poll(()=>evaluate('document.querySelector("#free-game-score")?.textContent==="1"&&!!document.querySelector("[data-free=reveal]")'),'MIDI point');
  await evaluate('document.querySelector("[data-free=stop-game]").click()');await poll(()=>evaluate('!!document.querySelector(".free-game-result")'),'stopped game');
  assert.equal((await request('free-study')).gameRecords.best,null);
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1800,deviceScaleFactor:1,mobile:false});

  const history=(await request('export')).flashcards.reviews;
  await evaluate('window.__reloadPending=true');
  await send('Page.reload');await poll(()=>evaluate('!window.__reloadPending&&!!document.querySelector("[data-fc=start]")'),'reload');
  assert.deepEqual((await request('export')).flashcards.reviews,history);
  await evaluate('location.hash="#today"');await poll(()=>evaluate('!!document.querySelector("#lesson-study")'),'lesson still works');
  await digit(4);assert.deepEqual((await request('export')).flashcards.reviews,history,'shortcuts removed after navigation');
  assert.deepEqual(errors,[]);
  console.log('Flashcards: immediate checks, all four rating keys, staff clicks, MIDI, drawing and comparison, wrong-answer grading, retries, timer, persistence, mobile layout, endless random free study and scored 30-second games passed.');
  console.log('Screenshots: '+temp);
} finally {
  ws?.close(); chrome?.kill('SIGTERM'); server?.kill('SIGTERM');
  await delay(400);
  await rm(path.join(temp,'chrome'),{recursive:true,force:true,maxRetries:3});
  await rm(path.join(temp,'data'),{recursive:true,force:true,maxRetries:3});
}
