import {FreeStudy} from './free-study.js';
import {escapeHtml as esc} from './markdown.js';
import {acceptsMidiAnswer, answerPiano, FlashcardMidi, midiName, staffAnswer, staffStepName, keyAnswer, parseKeyName, drawingStaff, drawingPath} from './flashcard-input.js';

const labels={'treble-notes':'Treble staff notes','bass-notes':'Bass staff notes','staff-basics':'Staff lines and spaces',fingers:'Finger numbers',keyboard:'Keyboard layout','keyboard-notes':'Name and find piano keys',rhythm:'Rhythm',clefs:'Clefs',duration:'Note values',meter:'Time signatures',rests:'Rests',coordination:'Hand coordination',intervals:'Intervals',chords:'Chords','song-theory':'Song markings',accidentals:'Sharps, flats and naturals',scales:'Scales',keys:'Keys and key signatures','scale-degrees':'Scale degrees',inversions:'Chord inversions',harmony:'Harmony',progressions:'Chord progressions',expression:'Dynamics and expression',phrasing:'Phrasing',cadences:'Cadences',sevenths:'Seventh chords','voice-leading':'Voice leading',blues:'Blues',swing:'Swing',improvisation:'Improvisation',jazz:'Jazz','lead-sheets':'Lead sheets',navigation:'Score directions',accompaniment:'Accompaniment','nonchord-tones':'Non-chord tones',neapolitan:'Neapolitan chords',synth:'Synthesizers',transposition:'Transposition',analysis:'Analysis'};
const groups=[['Reading and keyboard',['treble-notes','bass-notes','staff-basics','clefs','keyboard','keyboard-notes','fingers','coordination']],['Rhythm',['duration','rests','rhythm','meter']],['Scales and harmony',['accidentals','keys','scales','scale-degrees','intervals','chords','inversions','harmony','progressions','transposition']],['Playing and expression',['expression','phrasing','navigation','song-theory','accompaniment']],['Later topics',['cadences','sevenths','voice-leading','blues','swing','improvisation','jazz','lead-sheets','nonchord-tones','neapolitan','synth','analysis']]];
const local=html=>(html||'').replaceAll('src="migs-','src="/anki/media/migs-');
const interval=ms=>ms<3600000?`${Math.max(1,Math.round(ms/60000))} min`:ms<86400000?`${Math.round(ms/3600000)} hours`:`${Math.round(ms/86400000)} ${Math.round(ms/86400000)===1?'day':'days'}`;
const when=time=>new Date(time).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const option=(value,label,current)=>`<option value="${esc(String(value))}" ${String(value)===String(current)?'selected':''}>${esc(label)}</option>`;

export class FlashcardReview {
  constructor({root,api,preferred,saveMidiDevice=async()=>{}}) {
    this.saveMidiDevice=saveMidiDevice;
    this.root=root;this.api=api;this.dead=false;this.tab='study';this.phase='idle';this.generation=0;this.completed=0;
    this.click=e=>this.onClick(e).catch(error=>this.notice(error.message,true));this.change=e=>this.onChange(e);this.submit=e=>this.onSubmit(e);
    this.key=e=>{
      if(this.phase==='revealed'&&this.tab==='study'&&!e.repeat&&!e.isComposing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&/^[1-4]$/.test(e.key)&&!e.target.closest('input,textarea,select,[contenteditable=true]')) {
        e.preventDefault();this.root.querySelector('[data-fc-grade="'+['again','hard','good','easy'][Number(e.key)-1]+'"]').click();return;
      }
      if(!this.root.contains(e.target))return;
      if(e.key==='Enter'&&!e.isComposing&&e.target.matches('#fc-answer,#fc-theory-answer')) {e.preventDefault();e.target.form?.requestSubmit();return;}
      const target=e.target.closest('[data-answer-midi],[data-staff-step]');
      if(target&&['Enter',' '].includes(e.key)){e.preventDefault();target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
      if(target?.hasAttribute('data-staff-step')&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const step=+target.dataset.staffStep+(e.key==='ArrowUp'?1:-1);this.root.querySelector(`[data-staff-step="${step}"]`)?.focus();}
    };
    this.visible=()=>{if(document.hidden&&this.phase==='question'){if(this.card?.kind!=='note')this.writtenAnswer=this.root.querySelector('#fc-theory-answer')?.value||'';this.clearTimer();this.generation++;this.phase='paused';this.renderQuestion();}};
    this.root.addEventListener('click',this.click);this.root.addEventListener('change',this.change);this.root.addEventListener('submit',this.submit);document.addEventListener('keydown',this.key);
    this.drawEvent=e=>{this.staffCursor(e);this.onDraw(e);};for(const name of ['pointerdown','pointermove','pointerup','pointercancel'])this.root.addEventListener(name,this.drawEvent);
    document.addEventListener('visibilitychange',this.visible);
    this.idleRefresh=setInterval(()=>{if(!document.hidden&&this.phase==='idle'&&this.tab==='study'&&!this.refreshing){this.refreshing=true;this.load().catch(error=>this.notice(error.message,true)).finally(()=>this.refreshing=false);}},15000);
    this.midi=new FlashcardMidi({
      preferred,
      onNote:n=>{
        if(this.tab==='free')this.free?.playNote(n);
        else if(this.tab==='study'&&this.phase==='question'&&acceptsMidiAnswer(this.card))this.check({answer:{kind:'midi',value:n}});
      },
      onStatus:()=>this.renderMidi()
    });
    this.midi.autoConnect();
  }
  async load(){const generation=this.generation;const data=await this.api('flashcards');if(!this.dead&&generation===this.generation){this.data=data;this.render();}}
  destroy(){this.free?.destroy();document.removeEventListener('keydown',this.key);for(const name of ['pointerdown','pointermove','pointerup','pointercancel'])this.root.removeEventListener(name,this.drawEvent);clearInterval(this.idleRefresh);this.dead=true;this.generation++;this.clearTimer();this.midi.destroy();document.removeEventListener('visibilitychange',this.visible);for(const [type,fn] of [['click',this.click],['change',this.change],['submit',this.submit]])this.root.removeEventListener(type,fn);}
  clearTimer(){clearInterval(this.timer);this.timer=null;}
  eligible(card,ignoreCategories=false) {
    const s=this.data.settings,limit=s.throughLesson??this.data.reached;
    return (limit===99||(card.pack==='course'&&card.lesson>0&&card.lesson<=limit)||(card.alsoLesson>0&&card.alsoLesson<=limit)||s.songPacks.includes(card.pack))&&
      (ignoreCategories||(this.data.selectedCategories??s.categories??this.data.categories).includes(card.category))&&(s.direction==='both'||s.direction===card.direction);
  }
  render() {
    this.free?.destroy();this.free=null;
    const d=this.data,s=d.settings,limit=s.throughLesson===99?'Full library':`Through Lesson ${s.throughLesson??d.reached}`;
    this.root.innerHTML=`<div class="page-intro"><div><h1>Theory flashcards</h1><p class="lede">${this.tab==='free'?'Note-reading practice':`${esc(limit)} · ${d.stats.selected} cards in your selection. Reviews are saved on this computer.`}</p></div></div>
      <nav class="fc-tabs" aria-label="Flashcard sections">${[['study','Study'],['free','Free study'],['settings','Deck settings']].map(([id,title])=>`<button class="button ${this.tab===id?'primary':'outline'}" data-fc-tab="${id}" aria-pressed="${this.tab===id}">${title}</button>`).join('')}</nav>
      <div id="fc-notice" role="status"></div><div id="fc-content"></div>
      ${this.tab==='settings'?'':'<details class="card fc-midi"><summary>Keyboard input (MIDI)</summary><div id="fc-midi-controls"></div></details>'}`;
    if(this.tab==='settings')this.renderSettings();
    else if(this.tab==='free'){
      this.free=new FreeStudy({root:this.root.querySelector('#fc-content'),api:this.api,midi:this.midi});
      this.free.load();
    }else this.renderStudy();
    this.renderMidi();
  }
  notice(message,error=false){const el=this.root.querySelector('#fc-notice');if(el){el.textContent=message;el.className=error?'fc-error':'fc-notice';}}
  renderStudy() {
    const {stats}=this.data;
    this.root.querySelector('#fc-content').innerHTML=`<div class="fc-counts" aria-label="Cards ready to study"><span><strong>${stats.newAvailable}</strong> New</span><span><strong>${stats.learning}</strong> Learning</span><span><strong>${stats.review}</strong> Due</span><span class="fc-today"><strong>${stats.reviewedToday}</strong> answered today</span></div>
      <section class="card fc-study"><div id="fc-question"></div></section>`;
    this.renderQuestion();
  }
  renderMidi() {
    const el=this.root.querySelector('#fc-midi-controls');if(!el)return;
    const {input,access,ports,selected}=this.midi;
    const device=input?.name||'MIDI input';
    el.previousElementSibling.textContent='Keyboard input (MIDI)'+(input?' · '+device:'');
    const hint=this.tab==='free'?'Play the note in the octave shown.':'Play staff notes in the octave shown, or play a requested key. Type the name of a highlighted key.';
    el.innerHTML=access?`<label>MIDI device<select id="fc-midi-device" ${ports.length?'':'disabled'}>${ports.length?ports.map(p=>option(p.id,p.name||'MIDI input',selected)).join(''):'<option>No input connected</option>'}</select></label>
      <p class="fine">${input?hint:'Plug in your keyboard to connect automatically.'}</p>`:'<button class="button outline" data-fc="midi">Enable MIDI input</button>';
    // Update hints in place so hotplug never replaces a typed answer or its timer.
    for(const hint of this.root.querySelectorAll('[data-midi-hint]'))hint.hidden=!input;
    this.free?.lockControls();
  }
  renderQuestion() {
    const el=this.root.querySelector('#fc-question');if(!el)return;
    const empty=!this.data.queue.length;
    if(this.phase==='idle') {
      const stats=this.data.stats;
      el.innerHTML=`<h2>${empty?'No cards due in this selection':'Ready to study'}</h2><p>${empty?(stats.selected?'Your available cards are finished. Reviews will appear here automatically when they are ready.':'Choose a category with cards available at your lesson level in Deck settings.'):`${stats.newAvailable} new · ${stats.learning} learning · ${stats.review} due. You can stop at any time; every answer is saved.`}</p>${this.completed?`<p>${this.completed} answers saved in this session.</p>`:''}${empty&&stats.nextDue?`<p class="fine">Next scheduled review: ${when(stats.nextDue)}.</p>`:''}${empty&&stats.newRemaining===0?'<p class="fine">You have reached today’s new-card limit. More new cards become available at 4 a.m.</p>':''}${empty&&stats.buried?`<p class="fine">${stats.buried} related cards are held for another study day.</p>`:''}<div class="fc-actions"><button class="button primary" data-fc="start" ${empty?'disabled':''}>Start review</button></div>`;return;

    }
    if(this.phase==='loading'){el.innerHTML='<p role="status">Preparing the next question…</p>';return;}
    const card=this.card,isNote=card.kind==='note',isKeyName=card.kind==='key-name',automatic=!['recall','clef-drawing'].includes(card.kind);
    el.innerHTML=`<div class="fc-question-top"><span>${esc(labels[card.category]||card.category)} · ${card.direction==='forward'?'Identify / recall':'Reverse recall'}</span><button class="text-button dark" data-fc="stop">End review</button></div>
      <div class="fc-front">${local(card.front)}</div><div id="fc-response"></div>`;
    const response=el.querySelector('#fc-response');
    if(this.phase==='paused'){response.innerHTML='<p>Question paused. Resume when you are ready; this pause does not count as a wrong answer.</p><button class="button primary" data-fc="resume">Resume question</button>';return;}
    if(this.phase==='question') {
      if(isNote||isKeyName){response.innerHTML=`<div class="fc-clock"><span id="fc-clock-label">${this.attempt.seconds?`${this.attempt.seconds} seconds`:'Timer off'}</span>${this.attempt.seconds?`<progress id="fc-clock" max="${this.attempt.seconds}" value="${this.attempt.seconds}" aria-label="Seconds remaining"></progress>`:''}</div>${isNote?'<p class="fc-midi-ready" data-midi-hint hidden>MIDI ready · Play the note in the octave shown.</p>':''}
        ${isNote?`<div class="fc-answer-modes"><button class="button small ${this.data.settings.answerMode==='name'?'primary':'outline'}" data-fc-mode="name">Type note name</button><button class="button small ${this.data.settings.answerMode==='piano'?'primary':'outline'}" data-fc-mode="piano">On-screen piano</button></div>`:''}
        <div ${isKeyName||this.data.settings.answerMode==='name'?'':'hidden'}><form id="fc-answer-form"><label for="fc-answer">${isKeyName?'Note name':'Note and octave'}</label><div class="fc-answer-row"><input id="fc-answer" name="note" type="text" placeholder="${isKeyName?'e.g. F#':'e.g. F4'}" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required aria-describedby="fc-input-hint"><button class="button primary" type="submit">Check answer</button></div><p class="fine" id="fc-input-hint">${isKeyName?'Type the note name without an octave. MIDI input is ignored for this question. For a black key, either sharp or flat spelling is accepted.':'Use English note names A–G and an octave number. C4 is middle C.'}</p></form></div>
        ${isNote?`<div ${this.data.settings.answerMode==='piano'?'':'hidden'}>${answerPiano(card.clef)}</div>`:''}<button class="text-button dark fc-give-up" data-fc="reveal">Show answer — mark Again</button>`;
        if(isKeyName||this.data.settings.answerMode==='name')el.querySelector('#fc-answer')?.focus({preventScroll:true});
      } else if(card.kind==='staff-location') {
        response.innerHTML=`<p class="fine">Click or tap a line or space to answer. With a keyboard, Tab to the staff, use ↑ / ↓, and press Enter to answer.</p><div id="fc-placement">${staffAnswer(card.clef,this.selectedStep??null,null,this.staffX)}</div><button class="text-button dark fc-give-up" data-fc="reveal">Show answer — mark Again</button>`;
      } else if(card.kind==='key-location') {
        response.innerHTML=`<p class="fine">Select a key to answer.<span data-midi-hint hidden> You can also play it on your MIDI keyboard.</span></p>${keyAnswer(card.keyboard)}<button class="text-button dark fc-give-up" data-fc="reveal">Show answer — mark Again</button>`;
      } else if(card.kind==='clef-drawing') {
        response.innerHTML='<p class="fine">Draw the clef at the left of the five staff lines, using a mouse, pen or finger. Then compare it with the reference.</p><div id="fc-drawing-area">'+drawingStaff(this.drawing||[],null,true)+'</div><div class="fc-actions"><button class="button outline" data-fc="undo-drawing">Undo stroke</button><button class="button outline" data-fc="clear-drawing">Clear drawing</button><button class="button primary" data-fc="reveal">Compare drawing</button></div>';
      } else if(card.acceptedAnswers?.length) {
        response.innerHTML='<form id="fc-theory-form"><label for="fc-theory-answer">Your answer</label><input id="fc-theory-answer" name="answer" type="text" autocomplete="off" maxlength="2000" placeholder="Type your answer" required><button class="button primary" type="submit">Check answer</button></form><button class="text-button dark fc-give-up" data-fc="reveal">Show answer</button>';
        response.querySelector('#fc-theory-answer').value=this.writtenAnswer||'';
        response.querySelector('#fc-theory-answer').focus({preventScroll:true});
      } else {
        response.innerHTML='<p class="fine">Picture or explain your answer, then reveal it and rate your recall.</p><button class="button primary" data-fc="reveal">Show answer</button>';
      }
      const hint=response.querySelector('[data-midi-hint]');
      if(hint)hint.hidden=!this.midi.input;
      return;
    }
    const comparison=!automatic&&this.writtenAnswer?`<div class="fc-written"><h3>Your answer</h3><p>${esc(this.writtenAnswer)}</p>${this.textMatch===true?'<p class="fc-text-match">Correct.</p>':this.textMatch===false?'<p class="fc-text-miss">Incorrect. Review the answer below.</p>':''}</div>`:'';
    const placement=card.kind==='staff-location'?staffAnswer(card.clef,this.selectedStep??null,card.staffStep,this.staffX):card.kind==='key-location'?keyAnswer(card.keyboard,this.result?.cardId===card.id?this.result.answer:null,card.keyboard.pitchClass):'';
    const drawing=card.kind==='clef-drawing'?'<div class="fc-drawing-comparison"><div><h3>Your drawing</h3>'+drawingStaff(this.drawing||[])+'</div><div><h3>Reference</h3>'+(['treble','bass'].includes(card.drawClef)?drawingStaff([],card.drawClef):local(card.back))+'</div></div>':'';
    const answer=drawing+placement+comparison+`<div class="fc-back">${local(['staff-location','key-location','clef-drawing'].includes(card.kind)?card.back.replace(/<img[^>]*>/g,''):card.back)}${card.extra?`<p class="fc-explanation">${local(card.extra)}</p>`:''}</div>`;
    if(this.phase==='revealed') {
      response.innerHTML=(automatic?'<p class="fc-result" role="status">Correct</p>':'')+answer+`<div class="fc-ratings">${[['again','Again','Missed it'],['hard','Hard','Correct, difficult'],['good','Good','Recalled it'],['easy','Easy','Immediate recall']].map(([grade,title,hint],i)=>`<button class="button outline" data-fc-grade="${grade}" aria-keyshortcuts="${i+1}"><strong><kbd>${i+1}</kbd> ${title}</strong><span>${hint}</span><small>${interval(this.attempt.intervals[grade])}</small></button>`).join('')}</div>`;
      response.querySelector('[data-fc-grade=good]')?.focus({preventScroll:true});
    } else if(this.phase==='checking')response.innerHTML='<p role="status">Checking your answer…</p>';
    else if(this.phase==='check-error')response.innerHTML='<p>Your answer could not be checked. Retry with the same answer.</p><button class="button primary" data-fc="retry-check">Retry checking</button>';
    else if(this.phase==='saving')response.innerHTML='<p role="status">Saving your answer…</p>';
    else if(this.phase==='save-error')response.innerHTML='<p>Your answer has not been confirmed saved. Retry to save it once, or refresh the queue if this question expired.</p><div class="fc-actions"><button class="button primary" data-fc="retry">Retry saving</button><button class="button outline" data-fc="refresh">Refresh queue</button></div>';
    else if(this.phase==='answered') {
      const r=this.result,headline={correct:'Correct',incorrect:'Incorrect',timeout:'Time limit reached',revealed:'Answer revealed','self-rated':`Saved: ${r.grade[0].toUpperCase()+r.grade.slice(1)}`}[r.outcome];
      response.innerHTML=`<p class="fc-result ${['incorrect','timeout','revealed'].includes(r.outcome)?'fc-missed':''}" role="status">${headline}${r.outcome==='incorrect'&&r.answer!==null?` — your answer: ${esc(card.kind==='staff-location'?staffStepName(r.answer):r.answerText||midiName(r.answer))}`:''}</p>${answer}<p class="fine">${automatic?`${(r.elapsedMs/1000).toFixed(1)} seconds · Marked ${r.grade}. `:''}Next review: ${when(r.due)}.</p><div class="fc-actions"><button class="button primary" data-fc="next">Next card</button><button class="button outline" data-fc="stop">End review</button></div>`;
      response.querySelector('[data-fc="next"]')?.focus({preventScroll:true});
    }
  }
  async begin(same=false) {
    this.clearTimer();const generation=++this.generation;this.phase='loading';this.renderQuestion();this.notice('');
    try {
      this.data=await this.api('flashcards');if(this.dead||generation!==this.generation)return;
      const id=same?this.card?.id:this.data.queue[0];
      if(!id||!this.data.queue.includes(id)){this.phase='idle';this.render();return;}
      this.card=this.data.cards.find(c=>c.id===id);if(!same){this.writtenAnswer='';this.selectedStep=null;this.staffX=270;this.drawing=[];this.drawingPointer=null;}this.result=null;this.textMatch=null;this.drawingPointer=null;
      // Do not charge image-download time to the learner's response.
      const urls=[...local(this.card.front).matchAll(/src="([^"]+)"/g)].map(m=>m[1]);
      await Promise.all(urls.map(url=>new Promise((resolve,reject)=>{const image=new Image();image.onload=resolve;image.onerror=()=>reject(Error('The notation image could not load. Refresh to try again.'));image.src=url;})));
      if(this.dead||generation!==this.generation)return;
      this.attempt=await this.api('flashcards/start','POST',{cardId:id});if(this.dead||generation!==this.generation)return;
      if(document.hidden){this.phase='paused';this.renderQuestion();return;}
      this.phase='question';this.started=performance.now();this.render();
      this.root.querySelector('.fc-study')?.scrollIntoView({block:'start',behavior:'instant'});
      if(this.attempt.seconds)this.timer=setInterval(()=>{
        if(this.phase!=='question')return;
        const left=Math.max(0,this.attempt.seconds-(performance.now()-this.started)/1000);
        const bar=this.root.querySelector('#fc-clock'),label=this.root.querySelector('#fc-clock-label');if(bar)bar.value=left;if(label)label.textContent=`${left.toFixed(1)} seconds`;
        if(!left)this.check({outcome:'timeout'});
      },50);
    }catch(error){if(!this.dead&&generation===this.generation){this.phase='idle';this.render();this.notice(error.message,true);}}
  }
  async check(payload,retry=false) {
    if(!retry&&this.phase!=='question')return;
    const generation=this.generation;this.clearTimer();
    this.pendingCheck=retry?this.pendingCheck:{attemptId:this.attempt.attemptId,...payload};this.phase='checking';this.renderQuestion();
    try {
      const result=await this.api('flashcards/check','POST',this.pendingCheck);
      if(this.dead||generation!==this.generation)return;
      this.result={...result,cardId:this.card.id};this.textMatch=result.textMatch;
      if(result.outcome==='correct'){this.phase='revealed';this.notice('');this.renderQuestion();}
      else {this.phase='question';await this.save({});}
    } catch(error) {if(!this.dead&&generation===this.generation){this.phase='check-error';this.renderQuestion();this.notice(error.message,true);}}
  }
  async save(payload,retry=false) {
    if(!retry&&!['question','revealed'].includes(this.phase))return;
    const generation=this.generation;
    this.clearTimer();this.pending=retry?this.pending:{attemptId:this.attempt.attemptId,...payload};this.phase='saving';this.renderQuestion();
    try {
      const result=await this.api('flashcards/review','POST',this.pending);
      if(this.dead||generation!==this.generation)return;
      this.result=result;this.completed++;
      // The learner already compared the answer before choosing a rating.
      // Wait for a confirmed save, then continue without another acknowledgement.
      if(this.pending.grade||result.outcome==='self-rated'){await this.begin();return;}
      this.phase='answered';this.notice('');this.renderQuestion();
      try {const data=await this.api('flashcards');if(!this.dead&&generation===this.generation){this.data=data;this.renderStudy();}}catch { /* The answer is saved; counts refresh at the next question. */ }

    }
    catch(error){if(!this.dead&&generation===this.generation){this.phase='save-error';this.renderQuestion();this.notice(error.message,true);}}
  }
  async setSettings(data,rerender=true) {
    this.clearTimer();this.phase='idle';this.generation++;
    this.root.querySelectorAll('input,select,button').forEach(el=>el.disabled=true);
    try{this.data=await this.api('flashcards/settings','PUT',data);if(!this.dead&&rerender)this.render();}
    catch(error){if(!this.dead){this.render();this.notice(error.message,true);}}
  }
  renderSettings() {
    const s=this.data.settings,chosen=this.data.selectedCategories??s.categories??this.data.categories;
    const categoryRow=id=>{const all=this.data.cards.filter(c=>c.category===id),available=all.filter(c=>this.eligible(c,true)).length;
      return `<label class="fc-category"><input type="checkbox" data-fc-category="${id}" ${chosen.includes(id)?'checked':''}><span>${esc(labels[id]||id)}<small>${available} available / ${all.length} prepared</small></span></label>`;};
    this.root.querySelector('#fc-content').innerHTML=`<section class="card fc-settings"><h2>Material to include</h2><p>The lesson limit and categories work together. Turning a category off pauses its cards without deleting their history.</p>
      <label class="fc-setting"><span>Lesson limit<small>Follow your course automatically, or choose a limit.</small></span><select data-fc-setting="throughLesson">${option('auto',`Follow my progress (Lesson ${this.data.reached})`,s.throughLesson??'auto')}${Array.from({length:24},(_,i)=>option(i+1,`Through Lesson ${i+1}${i>=12?' (planned)':''}`,s.throughLesson)).join('')}${option(99,'Full library — all future topics',s.throughLesson)}</select></label>
      ${(s.throughLesson??0)>12?'<p class="fc-notice">This includes material beyond the published lessons. Future lesson assignments may change as the course is written.</p>':''}
      <label class="fc-setting"><span>Add categories from later lessons automatically<small>Your starter set grows as you progress. Categories you switch off stay off.</small></span><input type="checkbox" data-fc-setting="autoAddCategories" ${s.autoAddCategories||s.categories===null?'checked':''}></label>
      <fieldset class="fc-song-options"><legend>Optional song theory</legend>${[['fur-elise','Für Elise'],['journey',"Don’t Stop Believin’"]].map(([id,name])=>`<label><input type="checkbox" data-fc-pack="${id}" ${s.songPacks.includes(id)?'checked':''}> ${name}</label>`).join('')}<p class="fine">Adds these songs’ theory regardless of lesson level. Category choices still apply.</p></fieldset>
      <div class="fc-actions"><button class="button small outline" data-fc="all-categories">Select all categories</button><button class="button small outline" data-fc="no-categories">Clear categories</button><button class="button small outline" data-fc="notes-only">Staff notes only</button></div>
      ${groups.map(([name,ids])=>`<fieldset class="fc-category-group"><legend>${name}</legend><div class="fc-category-grid">${ids.filter(id=>this.data.categories.includes(id)).map(categoryRow).join('')}</div></fieldset>`).join('')}
      <label class="fc-setting"><span>Question directions<small>Each direction has its own schedule. Siblings appear on different days.</small></span><select data-fc-setting="direction">${[['both','Both directions'],['forward','Identify / recall'],['reverse','Reverse recall']].map(([v,n])=>option(v,n,s.direction)).join('')}</select></label>
      <p class="fine">${this.data.stats.selected} cards currently selected. The new-card limit controls how quickly they enter your reviews.</p></section>
      <section class="card fc-settings"><h2>Review settings</h2><label class="fc-setting"><span>New cards per day<small>Set to 0 to review only cards already introduced.</small></span><input type="number" min="0" max="100" step="1" data-fc-setting="newPerDay" value="${s.newPerDay}"></label>
      <label class="fc-setting"><span>Note-identification time limit<small>Staff-note and keyboard-name questions. Other questions are untimed.</small></span><select data-fc-setting="noteSeconds">${[0,3,5,8,10,15,20,30].map(v=>option(v,v?`${v} seconds`:'Off',s.noteSeconds)).join('')}</select></label>
      <label class="fc-setting"><span>Answer staff notes with<small>A connected MIDI keyboard also works in either mode.</small></span><select data-fc-setting="answerMode">${option('name','Typed name and octave',s.answerMode)}${option('piano','On-screen piano',s.answerMode)}</select></label>
      <p class="fine">Settings save automatically. <a href="/api/export" download>Export a backup</a> includes the review history and your category selection.</p></section>`;
  }
  async onClick(e) {
    const tab=e.target.closest('[data-fc-tab]')?.dataset.fcTab;
    if(tab){this.free?.destroy();this.free=null;this.clearTimer();this.generation++;this.phase='idle';this.tab=tab;await this.load();return;}
    const position=e.target.closest('[data-staff-step]');if(position&&this.phase==='question'&&this.card.kind==='staff-location'){this.selectedStep=Number(position.dataset.staffStep);await this.check({answer:{kind:'staff',value:this.selectedStep}});return;}
    const piano=e.target.closest('[data-answer-midi]');if(piano&&this.phase==='question'&&acceptsMidiAnswer(this.card)){this.check({answer:{kind:'midi',value:Number(piano.dataset.answerMidi)}});return;}
    const mode=e.target.closest('[data-fc-mode]')?.dataset.fcMode;
    if(mode){this.data.settings.answerMode=mode;this.renderQuestion();this.api('flashcards/settings','PUT',{answerMode:mode}).catch(error=>this.notice(error.message,true));return;}
    const grade=e.target.closest('[data-fc-grade]')?.dataset.fcGrade;if(grade){this.save({grade,answer:{kind:'text',value:this.writtenAnswer||''},...(this.card.kind==='clef-drawing'?{drawing:this.drawing||[]}:{})});return;}
    const action=e.target.closest('[data-fc]')?.dataset.fc;if(!action)return;
    if(['start','next'].includes(action))await this.begin();
    else if(action==='resume')await this.begin(true);
    else if(['stop','refresh'].includes(action)){this.clearTimer();this.generation++;this.phase='idle';await this.load();}
    else if(action==='reveal'&&this.phase==='question'){if(!['recall','clef-drawing'].includes(this.card.kind))this.check({outcome:'reveal'});else this.revealTheory();}
    else if(action==='retry-check')this.check(null,true);
    else if(['undo-drawing','clear-drawing'].includes(action)&&this.card.kind==='clef-drawing'&&this.phase==='question'){if(action==='clear-drawing')this.drawing=[];else this.drawing.pop();this.drawingPointer=null;this.renderQuestion();}
    else if(action==='retry')this.save(null,true);
    else if(action==='midi'){try{await this.midi.connect();}catch(error){this.notice(error.message||'MIDI permission was not granted. You can still type answers.',true);}}
    else if(action==='all-categories')this.setSettings({categories:null,autoAddCategories:true});
    else if(action==='no-categories')this.setSettings({categories:[],autoAddCategories:false});
    else if(action==='notes-only')this.setSettings({categories:['treble-notes','bass-notes'],autoAddCategories:false});
  }
  onChange(e) {
    const t=e.target,s=this.data.settings,key=t.dataset.fcSetting;
    if(key){let value=t.type==='checkbox'?t.checked:t.value;if(key==='throughLesson')value=value==='auto'?null:Number(value);if(['newPerDay','noteSeconds'].includes(key))value=Number(value);this.setSettings({[key]:value});}
    if(t.dataset.fcCategory){const current=this.data.selectedCategories??s.categories??this.data.categories;this.setSettings({categories:t.checked?[...new Set([...current,t.dataset.fcCategory])]:current.filter(id=>id!==t.dataset.fcCategory)});}
    if(t.dataset.fcPack)this.setSettings({songPacks:t.checked?[...s.songPacks,t.dataset.fcPack]:s.songPacks.filter(id=>id!==t.dataset.fcPack)});
    if(t.id==='fc-midi-device') {
      this.midi.select(t.value);
      this.saveMidiDevice(t.value).catch(()=>{if(!this.dead)this.notice('MIDI connected. Could not save the selected input.',true);});
    }
  }
  revealTheory() {
    this.writtenAnswer=this.root.querySelector('#fc-theory-answer')?.value.trim()||'';
    if(this.card.acceptedAnswers?.length){this.check(this.writtenAnswer?{answer:{kind:'text',value:this.writtenAnswer}}:{outcome:'reveal'});return;}
    this.textMatch=null;
    this.phase='revealed';this.renderQuestion();
  }
  staffCursor(e) {
    if(this.phase!=='question'||this.card?.kind!=='staff-location')return;
    const svg=e.target.closest('.fc-staff-answer');if(!svg)return;
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    this.staffX=Math.max(140,Math.min(500,Math.round(point.x)));
    for(const preview of svg.querySelectorAll('.fc-staff-target ellipse'))preview.setAttribute('cx',this.staffX);
  }
  onDraw(e) {
    const svg=e.target.closest('[data-drawing-pad]');if(!svg||this.phase!=='question'||this.card.kind!=='clef-drawing')return;
    const point=()=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());return [Math.round(Math.max(0,Math.min(540,p.x))),Math.round(Math.max(0,Math.min(260,p.y)))];};
    if(e.type==='pointerdown') {
      if(e.button!==0||this.drawingPointer!==null||this.drawing.length>=64)return;
      e.preventDefault();this.drawingPointer=e.pointerId;svg.setPointerCapture(e.pointerId);this.drawing.push([point(),point()]);
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('class','fc-drawing-stroke');svg.append(path);
    }
    if(this.drawingPointer!==e.pointerId)return;
    if(e.type==='pointermove'||e.type==='pointerdown') {
      e.preventDefault();const p=point(),stroke=this.drawing.at(-1),last=stroke.at(-1);
      if(this.drawing.reduce((n,s)=>n+s.length,0)<4096&&(p[0]!==last[0]||p[1]!==last[1]))stroke.push(p);
      svg.querySelector('path:last-child').setAttribute('d',drawingPath(stroke));
    }
    if(e.type==='pointerup'||e.type==='pointercancel')this.drawingPointer=null;
  }
  onSubmit(e) {
    if(e.target.id==='fc-theory-form'){e.preventDefault();this.revealTheory();return;}
    if(e.target.id!=='fc-answer-form')return;e.preventDefault();const value=new FormData(e.target).get('note').trim();
    if(this.card.kind==='key-name'?parseKeyName(value)===null:!/^[a-g](?:#|b|♯|♭)?[0-8]$/i.test(value)){this.notice(this.card.kind==='key-name'?'Enter a note name, such as A, F# or Gb.':'Include a note letter and octave, for example F4.',true);return;}
    this.check({answer:{kind:'name',value}});
  }
}
