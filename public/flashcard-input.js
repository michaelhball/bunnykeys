import {escapeHtml as esc} from './markdown.js';

// Naming a pictured key requires recalling its name, not copying its location.
export const acceptsMidiAnswer=card=>['note','key-location'].includes(card?.kind);

export const midiName=midi=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi%12]+(Math.floor(midi/12)-1);
export function noteOn(data) {
  return data?.length===3&&(data[0]&240)===144&&data[2]>0&&Number.isInteger(data[1])&&data[1]>=0&&data[1]<=127 ? data[1] : null;
}
export function answerPiano(clef) {
  const first=clef==='bass'?36:48,last=first+35,whites=[];
  for(let n=first;n<=last;n++)if([0,2,4,5,7,9,11].includes(n%12))whites.push(n);
  const white=whites.map((n,i)=>`<g role="button" tabindex="0" class="fc-key" data-answer-midi="${n}" aria-label="Answer ${esc(midiName(n))}"><rect x="${i*40}" y="0" width="39" height="142" rx="3"/>${n%12===0?`<text x="${i*40+19}" y="127" text-anchor="middle">${midiName(n)}</text>`:''}</g>`).join('');
  const black=whites.filter(n=>[0,2,5,7,9].includes(n%12)).map(n=>`<g role="button" tabindex="0" class="fc-key fc-key-black" data-answer-midi="${n+1}" aria-label="Answer ${esc(midiName(n+1))}"><rect x="${(whites.indexOf(n)+1)*40-12}" y="0" width="24" height="88" rx="3"/></g>`).join('');
  return `<div class="fc-piano-scroll"><svg viewBox="0 0 ${whites.length*40} 144" class="fc-piano" role="group" aria-label="Answer by selecting a piano key">${white}${black}</svg></div><p class="fine">C labels mark the octaves. Middle C is C4.</p>`;
}
export class FlashcardMidi {
  constructor({onNote,onStatus,preferred=''}) {
    Object.assign(this,{onNote,onStatus,preferred});
    this.ports=[];this.selected='';this.held=new Set();this.disposed=false;
    this.message=e=>{const d=e.data,n=noteOn(d),key=`${d?.[0]&15}:${d?.[1]}`;
      if(n!==null){if(!this.held.has(key)){this.held.add(key);this.onNote(n);}}
      else if(d?.length===3&&((d[0]&240)===128||((d[0]&240)===144&&d[2]===0)))this.held.delete(key);
    };
    this.changed=()=>this.refresh();
  }
  async autoConnect() {
    // Don't trigger a permission prompt when opening the deck.
    if(!navigator.requestMIDIAccess || !navigator.permissions?.query)return;
    try {
      const permission=await navigator.permissions.query({name:'midi',sysex:false});
      if(permission.state==='granted'&&!this.disposed)await this.connect();
    } catch {
      // Permission queries and silent access aren't supported everywhere.
      // Keep the manual enable button available.
    }
  }
  async connect() {
    if(this.disposed||this.access)return;
    if(!navigator.requestMIDIAccess)throw Error('MIDI is unavailable in this browser. Use Chrome or Brave, or answer with the on-screen piano.');
    this.connecting??=navigator.requestMIDIAccess({sysex:false});
    try {
      const access=await this.connecting;
      if(this.disposed||this.access)return;
      this.access=access;
      access.addEventListener('statechange',this.changed);
      this.refresh();
    } finally { this.connecting=null; }
  }
  refresh() {
    this.ports=[...this.access.inputs.values()].filter(p=>p.state==='connected');
    // Keep the saved choice if a multi-port adapter reconnects one port at a time.
    const input=this.ports.find(p=>p.id===this.preferred)||
      this.ports.find(p=>p.id===this.selected)||this.ports[0];
    if(input!==this.input) {
      this.input?.removeEventListener('midimessage',this.message);
      this.held.clear();
      this.input=input;
      this.selected=input?.id||'';
      input?.addEventListener('midimessage',this.message);
    }
    this.onStatus(this.ports,this.selected);
  }
  select(id) {
    this.preferred=id;
    this.refresh();
  }
  destroy(){
    this.disposed=true;
    this.input?.removeEventListener('midimessage',this.message);
    this.access?.removeEventListener('statechange',this.changed);
    this.held.clear();
  }
}

// Only formatting is normalized. Different wording is compared by the learner;
// do not silently accept a partial explanation by matching a few keywords.
export function normalizeTheoryAnswer(text) {
  return String(text).normalize('NFKC').toLowerCase().replaceAll('♯','#').replaceAll('♭','b').replaceAll('♮','natural')
    .replace(/[‐‑‒–—-]/g,' ').replace(/[.,;:!?()[\]]/g,' ').replace(/\s+/g,' ').trim();
}
export function matchesTheoryAnswer(text,accepted=[]) {
  if(!accepted.length||!String(text).trim())return null;
  const normalized=normalizeTheoryAnswer(text);
  return accepted.some(value=>normalizeTheoryAnswer(value)===normalized);
}

export function staffStep(name) {
  const match=String(name).toUpperCase().match(/^([A-G])([0-8])$/);
  return match?Number(match[2])*7+'CDEFGAB'.indexOf(match[1]):null;
}
export function staffStepName(step) {return 'CDEFGAB'[((step%7)+7)%7]+Math.floor(step/7);}
export function parseKeyName(value) {
  const match=String(value).trim().toUpperCase().replaceAll('♯','#').replaceAll('♭','B').replace(/\s*SHARP$/,'#').replace(/\s*FLAT$/,'B').match(/^([A-G])([#B]?)$/);
  return match?({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[match[1]]+(match[2]==='#'?1:match[2]==='B'?-1:0)+12)%12:null;
}

// The glyph's origin is its named anchor: G4 for treble, F3 for bass.
import {musicGlyphs} from './music-symbols.js';
export function staffAnswer(clef,selected=null,correct=null,x=270) {
  x=Math.max(140,Math.min(500,Number.isFinite(x)?x:270));
  const bass=clef==='bass',anchor=bass?18:30,min=bass?14:25,max=bass?30:42;
  const y=step=>180-(step-anchor)*10;
  const note=(step,cls)=>{
    const lines=[];for(let n=anchor-2;n>=step;n-=2)lines.push(n);for(let n=anchor+10;n<=step;n+=2)lines.push(n);
    return `<g class="${cls}">${lines.map(n=>`<line x1="${x-16}" x2="${x+16}" y1="${y(n)}" y2="${y(n)}"/>`).join('')}<ellipse cx="${x}" cy="${y(step)}" rx="12" ry="8" transform="rotate(-20 ${x} ${y(step)})"/></g>`;
  };
  return `<svg class="fc-staff-answer" viewBox="0 0 540 290" role="group" aria-label="${bass?'Bass':'Treble'} staff: select a line or space">
    ${Array.from({length:5},(_,i)=>`<line x1="35" x2="510" y1="${100+i*20}" y2="${100+i*20}" class="fc-staff-line"/>`).join('')}
    <path d="${musicGlyphs[bass?'bass':'treble']}" transform="translate(45 ${bass?120:160}) scale(.08 -.08)"/>
    ${correct===null?Array.from({length:max-min+1},(_,i)=>{const step=min+i,offset=step-anchor;const label=offset>=0&&offset<=8?(offset%2?`Space ${(offset+1)/2} from bottom`:`Line ${offset/2+1} from bottom`):`${Math.abs(offset<0?offset:offset-8)} steps ${offset<0?'below':'above'} staff`;return `<g class="fc-staff-target" role="button" tabindex="0" data-staff-step="${step}" aria-label="${label}" aria-pressed="${selected===step}"><rect x="140" y="${y(step)-5}" width="360" height="10"/><ellipse cx="${x}" cy="${y(step)}" rx="12" ry="8"/></g>`;}).join(''):''}
    ${selected!==null?note(selected,correct!==null&&selected!==correct?'fc-position-wrong':'fc-position-selected'):''}
    ${correct!==null&&selected!==correct?note(correct,'fc-position-correct'):''}
  </svg>`;
}

export function keyAnswer({first,last},selected=null,correct=null) {
  const whites=[];for(let n=first;n<=last;n++)if([0,2,4,5,7,9,11].includes(n%12))whites.push(n);
  const key=(n,x,black)=>`<g ${correct===null?`role="button" tabindex="0" data-answer-midi="${n}" aria-label="Select ${esc(midiName(n))}"`:''} class="fc-key ${black?'fc-key-black':''} ${selected===n?'fc-key-selected':''} ${correct!==null&&n%12===correct?'fc-key-correct':''}"><rect x="${x}" y="0" width="${black?24:39}" height="${black?88:142}" rx="3"/></g>`;
  return `<div class="fc-piano-scroll"><svg viewBox="0 0 ${whites.length*40} 144" class="fc-piano fc-keyboard-answer" data-white-count="${whites.length}" role="group" aria-label="Select a piano key">${whites.map((n,i)=>key(n,i*40,false)).join('')}${whites.filter(n=>[0,2,5,7,9].includes(n%12)&&n<last).map(n=>key(n+1,(whites.indexOf(n)+1)*40-12,true)).join('')}</svg></div>`;
}

export const drawingPath=points=>points.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join(' ');
export function drawingStaff(strokes=[],reference=null,editable=false) {
  return `<svg class="fc-drawing" viewBox="0 0 540 260" ${editable?'data-drawing-pad':''} role="img" aria-label="${reference?'Reference '+reference+' clef':editable?'Draw a clef with your mouse, pen or finger':'Your clef drawing'}">
    ${Array.from({length:5},(_,i)=>`<line class="fc-staff-line" x1="25" x2="515" y1="${60+i*30}" y2="${60+i*30}"/>`).join('')}
    ${reference?`<path d="${musicGlyphs[reference]}" transform="translate(55 ${reference==='bass'?90:150}) scale(.12 -.12)"/>`:strokes.map(points=>`<path class="fc-drawing-stroke" d="${drawingPath(points)}"/>`).join('')}
  </svg>`;
}
