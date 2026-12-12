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
const chromePath=process.env.MIGS_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let server,chrome,ws;
async function poll(fn,label) { for(let i=0;i<100;i++){try{const value=await fn();if(value)return value;}catch{}await delay(100);}throw Error('Timed out: '+label); }
try {
  if (process.env.MIGS_QA_SONGS) {
    await mkdir(path.join(temp,'data'),{recursive:true});
    await cp(process.env.MIGS_QA_SONGS,path.join(temp,'data/songs'),{recursive:true});
  }
  let serverOutput='';
  server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',MIGS_DATA_DIR:path.join(temp,'data')},stdio:['ignore','pipe','pipe']});
  server.stdout.on('data',chunk=>serverOutput+=chunk);
  const base=await poll(()=>serverOutput.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0],'local server');
  await fetch(base+'/api/settings',{method:'PUT',headers:{'Content-Type':'application/json','X-Migs-Local':'1'},body:JSON.stringify({melodyTempo:37})});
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
  const request=async(endpoint,method='GET',data)=>{const r=await fetch(base+'/api/'+endpoint,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','X-Migs-Local':'1'},...(data?{body:JSON.stringify(data)}:{})});const result=await r.json();assert.ok(r.ok,JSON.stringify(result));return result;};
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
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  assert.equal(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'),true,'mobile layout fits');
  assert.deepEqual(errors,[]);
  console.log('Live MIDI: chords, sustain, device selection, disconnect, sound, cleanup, persistence and mobile layout passed. Screenshots: '+temp);
}finally{
  ws?.close();chrome?.kill();server?.kill();
}
