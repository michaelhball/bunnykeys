// Headless Chrome verification against an isolated server and throwaway progress.
// Node 22+ and Chrome are required. Screenshots go to a temporary directory.
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm,cp,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temp=await mkdtemp(path.join(tmpdir(),'migs-midi-ui-'));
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
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.midiA=Object.assign(new EventTarget(),{id:'a',name:'Test keyboard',state:'connected',open:async()=>{}});
    window.midiB=Object.assign(new EventTarget(),{id:'b',name:'Second keyboard',state:'connected',open:async()=>{}});
    window.access=Object.assign(new EventTarget(),{inputs:new Map([['a',midiA],['b',midiB]])});
    Object.defineProperty(navigator,'requestMIDIAccess',{configurable:true,value:async()=>access});
    window.emitMidi=(data,port=midiA)=>{const e=new Event('midimessage');e.data=new Uint8Array(data);port.dispatchEvent(e);if(port.onmidimessage)port.onmidimessage(e);};
  `});
  await send('Page.navigate',{url:base+'/#midi'});
  await poll(()=>evaluate('!!document.querySelector("[data-midi=connect]")'),'live keyboard');
  // Use an impulse instead of a piano recording to isolate processing delay
  // from the instrument's attack, browser buffering and the audio device.
  const timing=await evaluate(`(async()=>{
    const {SoundEngine}=await import('/sound.js');
    const render=async live=>{
      const context=new OfflineAudioContext(1,1024,48000);
      const engine=new SoundEngine({live});
      engine.connectOutput(context);
      const sample=context.createBuffer(1,1024,48000);
      sample.getChannelData(0).set([.05,-.05,1,-1]);
      engine.samples.set(60,sample);
      for(let i=0;i<8;i++)engine.start(60);
      const data=(await context.startRendering()).getChannelData(0);
      return {first:data.findIndex(x=>Math.abs(x)>.0001),start:Array.from(data.slice(0,4))};
    };
    return {live:await render(true),playback:await render(false)};
  })()`);
  assert.equal(timing.live.first,0,'live MIDI adds no lookahead');
  const [positive,negative,loud,low]=timing.live.start;
  assert.ok(Math.abs(positive-.05*8*.65*.7)<.0001 && Math.abs(positive+negative)<.0001,'soft notes retain their gain');
  assert.ok(loud>.6 && loud<1 && Math.abs(loud+low)<.0001,'loud chords are limited symmetrically');
  assert.ok(timing.playback.first>0,'regular playback keeps its compressor');
  console.log('Audio processing delay at 48 kHz (ms)',{live:timing.live.first/48,playback:timing.playback.first/48});

  await evaluate('document.querySelector("[data-midi=connect]").click()');
  await poll(()=>evaluate('document.querySelector("[data-midi=status]").textContent.includes("Connected:")'),'connection');
  await evaluate('emitMidi([144,60,90]);emitMidi([144,64,80]);emitMidi([144,67,70])');
  assert.equal(await evaluate('document.querySelectorAll(".midi-held").length'),3);
  await evaluate('emitMidi([176,64,127]);emitMidi([128,60,0]);emitMidi([144,64,0])');
  assert.equal(await evaluate('document.querySelectorAll(".midi-sustained").length'),2);
  await evaluate('emitMidi([176,64,0]);emitMidi([128,67,0])');
  assert.equal(await evaluate('document.querySelectorAll(".midi-held,.midi-sustained").length'),0);
  await evaluate('document.querySelector("[data-midi=range]").value="all";document.querySelector("[data-midi=range]").dispatchEvent(new Event("change",{bubbles:true}))');
  await poll(async()=>(await request('state')).settings.midiMonitor?.range==='all','settings persisted');
  assert.equal(await evaluate('document.querySelectorAll("[data-live-note]").length'),128);
  await evaluate('document.querySelector("[data-midi=device]").value="b";document.querySelector("[data-midi=device]").dispatchEvent(new Event("change",{bubbles:true}))');
  await poll(()=>evaluate('document.querySelector("[data-midi=status]").textContent.includes("Second")'),'second input');
  await evaluate('emitMidi([144,60,90]);emitMidi([145,72,60],midiB)');
  assert.equal(await evaluate('document.querySelectorAll(".midi-held").length'),1);
  await evaluate('midiB.state="disconnected";access.dispatchEvent(new Event("statechange"))');
  await poll(()=>evaluate('document.querySelector("[data-midi=device]").value==="a"'),'unplug fallback');
  assert.equal(await evaluate('document.querySelectorAll(".midi-held").length'),0);
  await evaluate('document.querySelector("[data-midi=preset]").value="organ";document.querySelector("[data-midi=preset]").dispatchEvent(new Event("change",{bubbles:true}));document.querySelector("[data-midi=sound]").click()');
  await poll(()=>evaluate('document.querySelector("[data-midi=sound-status]").textContent.startsWith("Computer sound on")'),'sound ready');
  await evaluate('emitMidi([144,60,70]);emitMidi([128,60,0]);document.querySelector("[data-midi=clear]").click()');
  await evaluate('location.hash="#course"');await poll(()=>evaluate('!!document.querySelector(".modules")'),'leave live page');
  await evaluate('emitMidi([144,60,90]);location.hash="#midi"');await poll(()=>evaluate('!!document.querySelector("[data-midi=range]")'),'return');
  assert.equal(await evaluate('document.querySelector("[data-midi=range]").value'),'all');
  assert.equal(await evaluate('document.querySelector("[data-midi=sound]").checked'),false,'audio needs an explicit gesture after reopening');
  await evaluate('document.querySelector("[data-midi=range]").value="follow";document.querySelector("[data-midi=range]").dispatchEvent(new Event("change",{bubbles:true}));document.querySelector("[data-midi=connect]").click()');
  await poll(()=>evaluate('document.querySelector("[data-midi=device]").value==="a"'),'reconnect');
  await evaluate('emitMidi([144,60,90]);emitMidi([144,64,70]);emitMidi([144,67,80])');
  const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(temp,'live-midi.png'),Buffer.from(shot.data,'base64'));

  // Lesson wait mode: wrong octaves do not advance, correct notes save once.
  await evaluate('location.hash="#lesson/1"');await poll(()=>evaluate('!!document.querySelector("#lesson-midi")'),'lesson checker');
  await evaluate('document.querySelector("#lesson-midi").open=true;document.querySelector("#lesson-midi [data-midi=connect]").click()');
  await poll(()=>evaluate('document.querySelector("#lesson-midi [data-midi=device]").value==="a"'),'lesson input');
  await evaluate('document.querySelector("[data-practice=start]").click();emitMidi([144,72,80]);emitMidi([128,72,0])');
  assert.match(await evaluate('document.querySelector("[data-practice=feedback]").textContent'),/not in this note group/);
  assert.equal(await evaluate('document.querySelectorAll(".midi-current").length'),1,'target dot follows wait-mode note');
  const lesson=await request('lessons/1');
  await evaluate(`{for(const e of ${JSON.stringify(lesson.exercise.events)})for(const n of e.right){emitMidi([144,n.midi,80]);emitMidi([128,n.midi,0]);}}`);
  await poll(async()=>(await request('midi-practice')).sessions.length===1,'wait take saved');
  let take=(await request('midi-practice')).sessions[0];assert.equal(take.report.complete,true);assert.equal(take.report.mistakes,1);
  assert.equal((await request('state')).completed.length,0,'practice does not complete lessons');
  await poll(()=>evaluate('!document.querySelector("[data-practice=start]").disabled'),'ready after save');
  // Timed take uses a real four-beat count-in, with optional grading enabled.
  await evaluate(`{
    const mode=document.querySelector('[data-practice=mode]');mode.value='timed';mode.dispatchEvent(new Event('change',{bubbles:true}));
    document.querySelector('[data-practice=tempo]').value='180';document.querySelector('[data-practice=click]').checked=false;
    document.querySelector('[data-practice=rhythm]').checked=true;document.querySelector('[data-practice=dynamics]').value='even';document.querySelector('[data-practice=articulation]').value='connected';
    document.querySelector('[data-practice=start]').click();
    let beat=0;for(const e of ${JSON.stringify(lesson.exercise.events)}){for(const n of e.right){setTimeout(()=>emitMidi([144,n.midi,80]),(4+beat)*1000/3);setTimeout(()=>emitMidi([128,n.midi,0]),(4+beat+e.beats*.95)*1000/3);}beat+=e.beats;}
  }`);
  await poll(async()=>(await request('midi-practice')).sessions.length===2,'timed take saved');
  take=(await request('midi-practice')).sessions[0];assert.equal(take.report.pitchScore,100);assert.equal(take.report.rhythm.score,100);assert.equal(take.report.expression.dynamics.score,100);assert.equal(take.report.expression.articulation.score,100);
  const exportData=await request('export');assert.equal(exportData.midiPractice.sessions.length,2);assert.ok(exportData.midiPractice.sessions[0].events.length);
  // Changing exercises preserves permission, follows the new hand and stops old takes.
  await evaluate('location.hash="#lesson/5"');await poll(()=>evaluate('!!document.querySelector("[data-action=lesson-study]")'),'multi-exercise lesson');
  await evaluate('document.querySelector("#lesson-midi").open=true;document.querySelector("#lesson-midi [data-midi=connect]").click()');
  await poll(()=>evaluate('document.querySelector("#lesson-midi [data-midi=device]").value==="a"'),'connect exercise A');
  await evaluate('document.querySelectorAll("[data-action=lesson-study]")[1].click()');
  await poll(()=>evaluate('document.querySelector("#lesson-midi [data-midi=device]").value==="a"'),'connection retained on exercise switch');
  await evaluate('document.querySelector("[data-practice=hand]").value="left";document.querySelector("[data-practice=start]").click()');
  assert.equal(await evaluate('document.querySelectorAll(".midi-target .treble-clef").length'),0);
  assert.ok(await evaluate('document.querySelectorAll(".midi-target .bass-clef").length'));
  await evaluate('emitMidi([144,48,75]);midiA.state="disconnected";access.dispatchEvent(new Event("statechange"))');
  await poll(async()=>(await request('midi-practice')).sessions.length===3,'disconnect saves partial take');
  assert.equal((await request('midi-practice')).sessions[0].finished,false);
  await evaluate('midiA.state="connected";access.dispatchEvent(new Event("statechange"))');
  await poll(()=>evaluate('document.querySelector("#lesson-midi [data-midi=device]").value==="a"'),'input reconnects');
  await evaluate('document.querySelector("#lesson-midi").scrollIntoView({behavior:"instant"})');
  const lessonShot=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(temp,'lesson-midi.png'),Buffer.from(lessonShot.data,'base64'));

  // An offline save keeps the take and stops navigation until retry/download.
  await evaluate(`window.realFetch=window.fetch;window.fetch=(url,options)=>url==='/api/midi-practice'&&options?.method==='POST'?Promise.reject(Error('Simulated offline')):window.realFetch(url,options);document.querySelector('[data-practice=start]').click();emitMidi([144,48,80]);emitMidi([128,48,0]);document.querySelector('[data-practice=stop]').click()`);
  await poll(()=>evaluate('!document.querySelector("[data-practice=retry]").hidden'),'failed save offers retry');
  await evaluate('location.hash="#course"');await poll(()=>evaluate('location.hash==="#lesson/5"'),'pending take retained on navigation');
  await evaluate('window.fetch=window.realFetch;document.querySelector("[data-practice=retry]").click()');
  await poll(async()=>(await request('midi-practice')).sessions.length===4,'retry saves once');
  await poll(()=>evaluate('!document.querySelector("[data-practice=start]").disabled'),'retry finishes');
  await evaluate('location.hash="#midi"');await poll(()=>evaluate('!!document.querySelector("#midi-monitor")'),'return to monitor');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  assert.equal(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'),true,'mobile layout fits');
  assert.deepEqual(errors,[]);
  console.log('MIDI: live input, sustain, hotplug, sounds, cleanup, wait/timed lessons, rhythm/expression targets, persistence/export and mobile layout passed. Screenshots: '+temp);
}finally{
  ws?.close();chrome?.kill();server?.kill();
}
