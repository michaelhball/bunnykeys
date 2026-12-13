import {MidiMonitor} from './midi-monitor.js';
import {PitchFollower,practiceSteps,assessTake} from './midi-assessment.js';
import {notation,noteName,handsFor} from './music.js';
import {escapeHtml as esc} from './markdown.js';

const api=async(method,data)=>{const response=await fetch('/api/midi-practice',{method,headers:method==='GET'?{}:{'Content-Type':'application/json','X-Bunnykeys-Local':'1'},...(data?{body:JSON.stringify(data)}:{})});const value=await response.json();if(!response.ok)throw Error(value.error||'Could not save this take.');return value;};
const pct=n=>n===null?'Not enough notes':`${n}%`;
export function assessmentSummary(report) {
  if(report.mode==='wait')return `<p><strong>${report.completedSteps} / ${report.steps} note groups played</strong> · ${report.mistakes} wrong-note attempts. Timing was not graded.</p>`;
  let html=`<p><strong>Notes: ${pct(report.pitchScore)}</strong> · ${report.matched} matched, ${report.missing} missing, ${report.extra} extra.</p>`;
  if(report.problemBars.length)html+=`<p>Check bars ${report.problemBars.join(', ')} for missing notes.</p>`;
  if(report.rhythm){const r=report.rhythm;html+=`<p><strong>Rhythm: ${pct(r.score)}</strong> · ${r.onTime} attacks within ±${r.toleranceMs} ms. ${r.early} early, ${r.late} late.${r.averageOffsetMs===null?'':` Average offset: ${r.averageOffsetMs} ms (positive = late).`}</p>`;}
  const d=report.expression.dynamics,a=report.expression.articulation;
  if(d?.target==='even')html+=`<p><strong>Even velocity: ${pct(d.score)}</strong> within ±${d.tolerance} of your median (${d.median??'—'}). ${d.samples} matched notes.</p>`;
  if(d?.target==='melody')html+=`<p><strong>Melody above bass: ${d.met===null?'not enough notes':d.met?'target met':'below target'}</strong> · right-hand mean velocity ${d.rightMean??'—'}, left ${d.leftMean??'—'}. Target: right hand at least 10 higher.</p>`;
  if(a)html+=`<p><strong>${a.target==='connected'?'Connected':'Detached'} keys: ${pct(a.score)}</strong> within ${Math.round(a.lower*100)}–${Math.round(a.upper*100)}% of written note length. Your average: ${a.averageLengthPercent??'—'}%. This measures physical release, before sustain.</p>`;
  return html;
}
export class MidiLesson {
  constructor(root,{lesson,study,tempo,settings,saveSettings,stopPlayback}) {
    Object.assign(this,{root,lesson,study,stopPlayback});this.exercise=study.exercise;this.tempo=tempo;
    root.innerHTML=`<summary>Check my notes · MIDI</summary><p>Connect your keyboard. Practise pitches at your own pace, or record a timed take. This follows the exercise selected above.</p><div data-practice="monitor"></div><div class="midi-controls"><label>Mode<select data-practice="mode"><option value="wait">Wait for correct notes</option><option value="timed">Timed take</option></select></label><label>Play<select data-practice="hand">${handsFor(this.exercise).length>1?'<option value="both">Both hands</option>':''}${handsFor(this.exercise).map(h=>`<option value="${h}">${h==='right'?'Right':'Left'} hand</option>`).join('')}</select></label><label>Tempo · quarter notes/min<input data-practice="tempo" type="number" min="30" max="180" value="${tempo}"></label></div><div data-practice="assessment" hidden><div class="midi-controls"><label class="midi-sound-toggle"><input type="checkbox" data-practice="rhythm"> Grade rhythm</label><label>Dynamics target<select data-practice="dynamics"><option value="off">Off</option><option value="even">Even velocity</option><option value="melody">Melody louder than bass</option></select></label><label>Articulation target<select data-practice="articulation"><option value="off">Off</option><option value="connected">Connected keys</option><option value="detached">Detached keys</option></select></label><label class="midi-sound-toggle"><input type="checkbox" data-practice="click" checked> Audible count-in and pulse</label></div><p class="fine">Four beats of count-in, then play in time. Rhythm and expression targets are optional. These targets are controlled exercises, not a grade of musical expression. Timing includes device/browser latency. “Even” means within 12 velocity units of your median; “melody” means right-hand mean at least 10 higher. Connected keys target 85–110% of written length; detached keys 25–60%. A keyboard with fixed velocity cannot test dynamics.</p></div><div class="midi-controls"><button class="button primary" data-practice="start">Start practice</button><button class="button outline" data-practice="stop" disabled>Stop and save</button></div><p data-practice="feedback" role="status">Connect MIDI, then start. No lesson or flashcard progress will be changed.</p><progress data-practice="progress" value="0" max="1" aria-label="Exercise progress"></progress><div class="midi-target" data-practice="target"></div><div data-practice="report"></div><p data-practice="save-status" role="status"></p><button class="button outline small" data-practice="retry" hidden>Retry saving</button><button class="button outline small" data-practice="download" hidden>Download unsaved take</button><div data-practice="history"></div>`;
    this.monitor=new MidiMonitor(this.find('monitor'),{settings,saveSettings,onMessage:(message,keys,data)=>this.receive(message,keys,data),onReset:()=>{if(this.active)this.finish(false,'Input was cleared or disconnected.');}});
    this.click=e=>this.action(e).catch(error=>this.feedback(error.message));
    this.change=e=>{if(e.target.dataset.practice==='mode')this.find('assessment').hidden=e.target.value!=='timed';};
    root.addEventListener('click',this.click);root.addEventListener('change',this.change);
    this.unload=e=>{if(this.active||this.pending){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',this.unload);
    this.history();
  }
  find(name){return this.root.querySelector(`[data-practice="${name}"]`);}
  feedback(text){if(!this.disposed)this.find('feedback').textContent=text;}
  async action(event){
    const action=event.target.closest('button')?.dataset.practice;
    if(action==='start')await this.start();
    if(action==='stop')this.finish(false,'Stopped before the end.');
    if(action==='retry')await this.save();
    if(action==='download'&&this.pending){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(this.pending,null,2)],{type:'application/json'}));a.href=url;a.download='midi-practice-take.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);this.pending=null;this.find('retry').hidden=true;this.find('download').hidden=true;this.find('save-status').textContent='Take downloaded. Keep that file if you want to recover it later.';this.unlock();}
  }
  async start(){
    if(this.active||this.pending||this.starting)return;
    if(!this.monitor.input.input){this.feedback('Connect a MIDI input first.');return;}
    if(this.monitor.keys.held.length){this.feedback('Release all keys, then start.');return;}
    const tempo=Number(this.find('tempo').value);
    if(!Number.isInteger(tempo)||tempo<30||tempo>180){this.feedback('Choose a tempo from 30 to 180.');return;}
    const mode=this.find('mode').value,hand=this.find('hand').value;
    if(this.find('dynamics').value==='melody'&&hand!=='both'&&mode==='timed'){this.feedback('Choose both hands for the melody-above-bass target, or switch dynamics off.');return;}
    this.starting=true;this.find('start').disabled=true;
    try{
      this.stopPlayback();this.monitor.reset();
      this.clickOn=mode==='timed'&&this.find('click').checked;
      if(this.clickOn)await this.monitor.sound.ready(this.monitor.settings.preset);
      if(this.disposed)return;
      if(!this.monitor.input.input)throw Error('The MIDI input disconnected. Connect it and try again.');
      this.take={id:crypto.randomUUID(),lessonId:this.lesson.id,studyId:this.study.id,tempo,hand,mode,rhythm:this.find('rhythm').checked,dynamics:this.find('dynamics').value,articulation:this.find('articulation').value,events:[]};
      this.steps=practiceSteps(this.exercise,hand);this.follower=new PitchFollower(this.exercise,hand);this.ms=60000/tempo;
      this.total=(this.steps.at(-1).start+this.steps.at(-1).beats)*this.ms;
      this.started=performance.now()+(mode==='timed'?4*this.ms:0);this.active=true;this.lastPulse=-5;this.bar=null;
      this.find('report').innerHTML='';this.find('save-status').textContent='';
      for(const field of this.root.querySelectorAll('select[data-practice],input[data-practice]'))if(!field.closest('[data-practice="monitor"]'))field.disabled=true;
      this.find('stop').disabled=false;this.find('progress').value=0;
      this.feedback(mode==='wait'?'Play the highlighted note group. Exact octaves count; rests and timing are not graded.':'Count in: 1');
      this.showTarget(this.follower.target||this.steps[0]);
      this.timer=setInterval(()=>this.tick(),30);this.tick();
    }finally{this.starting=false;if(!this.disposed)this.find('start').disabled=!!this.active;}
  }
  tick(){
    if(!this.active)return;
    const elapsed=performance.now()-this.started;
    if(this.take.mode==='wait'){if(elapsed>=600000)this.finish(false,'Ten-minute limit reached.');return;}
    if(elapsed>=this.total+250){this.finish(true);return;}
    const pulse=Math.floor(elapsed/this.ms);
    if(pulse!==this.lastPulse){this.lastPulse=pulse;
      if(this.clickOn&&elapsed<this.total)this.monitor.sound.start(pulse%4===0?84:76,{quiet:true,duration:.06});
      if(elapsed<0)this.feedback(`Count in: ${Math.max(1,pulse+5)} of 4`);
      else this.feedback(`Playing · bar ${Math.floor(pulse/4)+1}, beat ${pulse%4+1}`);
    }
    if(elapsed>=0){const step=this.steps.find(s=>elapsed>=s.start*this.ms&&elapsed<(s.start+s.beats)*this.ms);if(step)this.showTarget(step);this.find('progress').value=Math.min(1,elapsed/this.total);}
  }
  receive(message,keys,data){
    if(!this.active)return;
    if(message.type==='reset'){this.finish(false,'MIDI reset received.');return;}
    const at=performance.now()-this.started;if(at<0)return;
    if(at>600000||this.take.events.length>=5000){this.finish(false,'Take limit reached.');return;}
    this.take.events.push({at,data:Array.from(data)});
    if(this.take.mode!=='wait')return;
    const result=this.follower.receive(message,keys.held);if(!result)return;
    if(!result.correct){this.feedback(`${noteName(result.played)} is not in this note group. Try again.`);return;}
    if(!result.advanced){this.feedback('Hold these keys together to finish the chord.');return;}
    this.find('progress').value=this.follower.position/this.follower.steps.length;
    if(this.follower.done)this.finish(true);
    else{this.feedback('Correct. Play the next note group.');this.showTarget(this.follower.target);}
  }
  showTarget(step){
    if(!step)return;
    const target=this.find('target'),barSteps=this.steps.filter(s=>s.bar===step.bar);
    if(this.bar!==step.bar){this.bar=step.bar;target.innerHTML=`<p>Bar ${step.bar}</p>${notation({...this.exercise,events:barSteps.map(s=>this.exercise.events[s.index])},false,{barOffset:step.bar-1,hands:this.take.hand==='both'?handsFor(this.exercise):[this.take.hand]})}`;}
    target.querySelectorAll('.score-event').forEach(el=>{el.classList.toggle('midi-current',Number(el.dataset.sequence)===barSteps.findIndex(s=>s.index===step.index));});
  }
  finish(finished,reason=''){
    if(!this.active)return;
    this.active=false;clearInterval(this.timer);this.monitor.silence();
    const duration=Math.max(0,Math.min(600000,performance.now()-this.started));
    if(!this.take.events.length&&duration===0){this.unlock();this.feedback('Practice cancelled during the count-in.');return;}
    this.pending={...this.take,duration,finished};
    const report=assessTake({...this.pending,exercise:this.exercise});
    if(!this.disposed){this.find('report').innerHTML=assessmentSummary(report);this.feedback(`${reason} ${finished?'Practice finished.':'Partial take.'}`.trim());this.unlock();}
    return this.save();
  }
  unlock(){if(this.disposed)return;for(const field of this.root.querySelectorAll('select[data-practice],input[data-practice]'))if(!field.closest('[data-practice="monitor"]'))field.disabled=false;this.find('stop').disabled=true;this.find('start').disabled=!!this.pending;}
  save(){
    if(this.saving)return this.saving;
    if(!this.pending)return Promise.resolve();
    this.saving=(async()=>{
      try{
        const take=this.pending;await api('POST',take);if(this.pending===take)this.pending=null;
        if(!this.disposed){this.find('save-status').textContent='Take and results saved on this computer.';this.find('retry').hidden=true;this.find('download').hidden=true;this.unlock();await this.history();}
      }catch(error){if(!this.disposed){this.find('save-status').textContent=`Not saved: ${error.message}`;this.find('retry').hidden=false;this.find('download').hidden=false;}}
    })().finally(()=>{this.saving=null;});
    return this.saving;
  }
  async leave(){this.finish(false,'Exercise closed.');await this.save();return !this.pending;}
  async history(){try{const data=await api('GET');if(this.disposed)return;const takes=data.sessions.filter(t=>t.lessonId===this.lesson.id&&t.studyId===this.study.id).slice(0,5);this.find('history').innerHTML=takes.length?`<h3>Recent takes for this exercise</h3>${takes.map(t=>`<details><summary>${esc(new Date(t.createdAt).toLocaleString())} · ${esc(t.hand)} · ${t.mode==='wait'?'Wait for notes':t.tempo+' BPM'}${t.finished?'':' · partial'}</summary>${assessmentSummary(t.report)}</details>`).join('')}`:'';}catch(error){if(!this.disposed)this.find('save-status').textContent=error.message;}}

  destroy(){this.finish(false,'Exercise closed.');this.disposed=true;clearInterval(this.timer);this.monitor.destroy();this.root.removeEventListener('click',this.click);this.root.removeEventListener('change',this.change);window.removeEventListener('beforeunload',this.unload);}
}
