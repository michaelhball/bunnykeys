import {MidiInput,MidiKeys} from './midi-input.js';
import {SoundEngine,presets} from './sound.js';
import {noteName} from './music.js';
import {escapeHtml as esc} from './markdown.js';

const black=n=>[1,3,6,8,10].includes(n%12);
export function liveKeyboard(first,last) {
  const whites=[];for(let n=first;n<=last;n++)if(!black(n))whites.push(n);
  const key=(n,x,dark)=>`<g class="piano-key ${dark?'dark-key':'light-key'}" data-live-note="${n}"><title>${noteName(n)}</title><rect x="${x}" y="2" width="${dark?26:40}" height="${dark?78:142}" rx="3"/><text class="key-name" x="${x+(dark?13:20)}" y="${dark?65:130}" text-anchor="middle">${noteName(n)}</text></g>`;
  return `<svg class="piano-display midi-keyboard" viewBox="0 0 ${whites.length*42} 150" role="img" aria-label="Live MIDI keyboard from ${noteName(first)} to ${noteName(last)}">${whites.map((n,i)=>key(n,i*42,false)).join('')}${whites.filter(n=>n<last&&black(n+1)).map(n=>key(n+1,(whites.indexOf(n)+1)*42-14,true)).join('')}</svg>`;
}

export class MidiMonitor {
  constructor(root,{settings={},saveSettings=async()=>{},onMessage=()=>{},onReset=()=>{}}={}) {
    Object.assign(this,{root,saveSettings,onMessage,onReset});
    this.settings={range:'follow',preset:'piano',...settings};
    this.keys=new MidiKeys();this.sound=new SoundEngine({live:true});this.voices=new Map();this.lastNote=60;
    this.input=new MidiInput({onMessage:data=>this.receive(data),onReset:()=>this.reset(),onStatus:(ports,input,error)=>this.status(ports,input,error)});
    root.innerHTML=`<div class="midi-controls"><button class="button primary" data-midi="connect">Connect MIDI</button><label>Input<select data-midi="device" disabled><option>No input connected</option></select></label><label>Keyboard view<select data-midi="range"><option value="follow">Follow playing · 3 octaves</option><option value="piano">Full piano · 88 keys</option><option value="all">All MIDI notes · 0–127</option></select></label></div><p data-midi="status" role="status">Connect your keyboard, then allow MIDI access in the browser.</p><div class="midi-controls"><label class="midi-sound-toggle"><input type="checkbox" data-midi="sound"> Hear through computer</label><label>Sound<select data-midi="preset">${Object.entries(presets).map(([v,label])=>`<option value="${v}">${label}</option>`).join('')}</select></label><button class="button outline small" data-midi="clear">Clear held notes</button></div><p class="fine" data-midi="sound-status"></p><div class="midi-keyboard-scroll" tabindex="0" aria-label="Keyboard; scroll horizontally for more keys" data-midi="keyboard"></div><div class="midi-readout"><p><strong>Held:</strong> <span data-midi="held">—</span></p><p><strong>Sustained:</strong> <span data-midi="sustained">—</span></p><p data-midi="last">Play a key to see its note and velocity.</p></div><p class="fine" data-midi="pedal">Sustain pedal up</p><p class="fine">Filled green = held key · outlined green = held by sustain. Middle C = C4 (MIDI 60). MIDI does not identify fingers or hands.</p>`;
    this.find('range').value=this.settings.range;this.find('preset').value=this.settings.preset;
    this.click=e=>this.action(e).catch(error=>this.error(error));
    this.change=e=>this.changed(e).catch(error=>this.error(error));
    root.addEventListener('click',this.click);root.addEventListener('change',this.change);
    this.hidden=()=>{if(document.hidden)this.reset();};document.addEventListener('visibilitychange',this.hidden);
    this.paint();
  }
  find(name){return this.root.querySelector(`[data-midi="${name}"]`);}
  error(error){if(!this.disposed)this.find('status').textContent=error.name==='NotAllowedError'?'MIDI permission was denied. Allow MIDI for this site in the browser settings, then connect again.':error.message;}
  async action(event) {
    const name=event.target.closest('button')?.dataset.midi;
    if(name==='clear')this.reset();
    if(name!=='connect')return;
    const button=this.find('connect');button.disabled=true;
    try {await this.input.connect(this.settings.deviceId);}finally{if(!this.disposed)button.disabled=false;}
  }
  async changed(event) {
    const name=event.target.dataset.midi;
    if(name==='device'){await this.input.select(event.target.value);this.settings.deviceId=event.target.value;}
    if(name==='range'){this.settings.range=event.target.value;this.paint();}
    if(name==='preset')this.settings.preset=event.target.value;
    if(name==='preset'||name==='sound')await this.prepareSound();
    if(['device','range','preset'].includes(name))await this.saveSettings({...this.settings});
  }
  async prepareSound() {
    const version=this.soundVersion=(this.soundVersion||0)+1;
    this.audible=false;this.silence();
    const enabled=this.find('sound').checked;
    this.find('sound-status').textContent=enabled?'Loading sound…':'';
    if(!enabled)return;
    try {
      await this.sound.ready(this.settings.preset);
      if(this.disposed)return;
      if(version!==this.soundVersion){this.sound.preset=this.settings.preset;return;}
      this.audible=true;this.find('sound-status').textContent='Computer sound on. For less delay, use wired headphones or built-in speakers.';
    } catch(error) {
      if(this.disposed||version!==this.soundVersion)return;
      this.find('sound').checked=false;this.find('sound-status').textContent=error.message;
    }
  }
  status(ports,input,error) {
    if(this.disposed)return;
    const select=this.find('device');select.disabled=!ports.length;
    select.innerHTML=ports.length?ports.map(p=>`<option value="${esc(p.id)}">${esc(p.name||'MIDI keyboard')}</option>`).join(''):'<option value="">No MIDI input found</option>';
    select.value=input?.id||'';
    this.find('status').textContent=error||(input?`Connected: ${input.name||'MIDI keyboard'}. Play a key.`:'No MIDI input found. Check USB and power. Connect the cable’s MIDI IN plug to the keyboard’s MIDI OUT.');
  }
  receive(data) {
    if(this.disposed||document.hidden)return;
    const message=this.keys.message(data);if(!message)return;
    if(message.type==='on') {
      this.voices.get(message.key)?.();this.voices.delete(message.key);
      if(this.audible)this.voices.set(message.key,this.sound.start(message.midi,{velocity:message.velocity/127}));
      this.lastNote=message.midi;
      this.find('last').textContent=`Last note: ${noteName(message.midi)} · MIDI ${message.midi} · velocity ${message.velocity}/127 · channel ${message.channel+1}`;
    }
    for(const [key,release] of this.voices)if(!this.keys.notes.has(key)){release();this.voices.delete(key);}
    this.paint();this.onMessage(message,this.keys,data);
  }
  paint() {
    let first=21,last=108;
    if(this.settings.range==='all'){first=0;last=127;}
    if(this.settings.range==='follow'){first=Math.max(0,Math.min(96,Math.floor(this.lastNote/12)*12-12));last=Math.min(127,first+35);}
    const range=`${first}:${last}`,container=this.find('keyboard');
    if(this.range!==range){container.innerHTML=liveKeyboard(first,last);this.range=range;}
    const notes=[...this.keys.notes.values()],held=new Set(notes.filter(n=>n.held).map(n=>n.midi)),sustained=new Set(notes.filter(n=>!n.held).map(n=>n.midi));
    for(const key of container.querySelectorAll('[data-live-note]')){
      const midi=Number(key.dataset.liveNote);
      key.classList.toggle('midi-held',held.has(midi));key.classList.toggle('midi-sustained',!held.has(midi)&&sustained.has(midi));
    }
    const names=set=>[...set].sort((a,b)=>a-b).map(noteName).join(' · ')||'—';
    this.find('held').textContent=names(held);this.find('sustained').textContent=names(sustained);
    this.find('pedal').textContent=this.keys.pedals.size?'Sustain pedal down':'Sustain pedal up';
  }
  silence(){for(const release of this.voices.values())release();this.voices.clear();}
  reset(){this.keys.clear();this.silence();if(!this.disposed)this.paint();this.onReset();}
  destroy(){this.disposed=true;this.soundVersion++;this.input.destroy();this.sound.stopAll();this.sound.context?.close();this.root.removeEventListener('click',this.click);this.root.removeEventListener('change',this.change);document.removeEventListener('visibilitychange',this.hidden);}
}
