import {escapeHtml as esc} from './markdown.js';
import {midiName} from './flashcard-input.js';

// Draw independently with replacement: no ordering, exclusions or repeat avoidance.
export const pickFreeNote=(pool,random=Math.random)=>pool.length?pool[Math.floor(random()*pool.length)]:null;
const local=html=>html.replaceAll('src="migs-','src="/anki/media/migs-');
const option=(value,label,current)=>`<option value="${value}" ${value===current?'selected':''}>${label}</option>`;

export class FreeStudy {
  constructor({root,api,midi}) {
    this.midi=midi;
    this.root=root;this.api=api;this.phase='idle';this.running=false;this.generation=0;this.completed=0;this.correct=0;
    this.click=e=>this.onClick(e);this.change=e=>this.onChange(e);this.submit=e=>{if(e.target.id==='free-answer-form'){e.preventDefault();this.sendAnswer();}};
    this.key=e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.id==='free-answer'){e.preventDefault();e.target.form.requestSubmit();}};
    this.visibility=()=>{if(this.game?.status==='active')this.tickGame();else if(document.hidden&&this.running)this.pause();};
    root.addEventListener('click',this.click);root.addEventListener('change',this.change);root.addEventListener('submit',this.submit);root.addEventListener('keydown',this.key);document.addEventListener('visibilitychange',this.visibility);
  }
  playNote(n) {
    if(this.phase==='question'&&(!this.game||this.game.input==='midi'))this.answer({answer:{kind:'midi',value:n}});
  }
  async load() {try {const data=await this.api('free-study');if(this.dead)return;this.data=data;this.render();}catch(e){if(!this.dead)this.root.textContent=e.message;}}
  destroy() {this.dead=true;this.running=false;this.generation++;this.clearTimers();clearInterval(this.gameClock);document.removeEventListener('visibilitychange',this.visibility);for(const [name,fn] of [['click',this.click],['change',this.change],['submit',this.submit],['keydown',this.key]])this.root.removeEventListener(name,fn);}
  clearTimers(){clearTimeout(this.advance);clearInterval(this.clock);}
  notice(message){const el=this.root.querySelector('#free-notice');if(el){el.textContent=message;el.className=message?'fc-error':'';}}
  render() {
    const s=this.data.settings;
    this.root.innerHTML=`<section class="card fc-study"><h2>Free study</h2><p class="fine">Read notes without changing your review schedule. Each draw is random; immediate repeats are possible.</p>
      <div class="free-controls"><label>Clef<select data-free-setting="clef">${[['treble','Treble'],['bass','Bass'],['both','Both clefs']].map(([v,n])=>option(v,n,s.clef)).join('')}</select></label>
      <label>Notes<select data-free-setting="scope">${option('covered',`Covered so far · Lesson ${this.data.reached}`,s.scope)}${option('all','All prepared staff notes',s.scope)}</select></label>
      <label>Time limit<select data-free-setting="seconds">${[0,3,5,8,10,15,20,30].map(v=>option(v,v?`${v} seconds per note`:'Off',s.seconds)).join('')}${option('game','30-second game',s.seconds)}</select></label>
      ${s.seconds==='game'?`<label>Answer with<select data-free-setting="gameInput">${option('name','Typing',s.gameInput)}${option('midi','MIDI keyboard',s.gameInput)}</select></label>`:''}</div>
      <p class="fine">${this.data.pool.length} notes in the pool · Includes notes not yet introduced in reviews.</p><div id="free-game"></div><div id="free-notice" role="alert"></div><div id="free-question"></div></section>`;
    this.renderQuestion();this.renderGame();
  }
  renderQuestion() {
    const el=this.root.querySelector('#free-question');if(!el)return;
    const stats=`<p class="fine">This session: ${this.completed} answered · ${this.correct} correct</p>`;
    if(this.phase==='idle'){el.innerHTML=`<button class="button primary" data-free="start" ${this.data.pool.length?'':'disabled'}>${this.data.settings.seconds==='game'?'Start 30-second game':'Start free study'}</button>${this.data.pool.length?'':'<p class="fine">No staff notes have been introduced for this clef yet.</p>'}${this.completed&&this.data.settings.seconds!=='game'?stats:''}`;return;}
    if(this.phase==='loading'){el.innerHTML=`<p role="status">Loading ${this.preparingGame?'notes':'note'}…</p>${this.data.settings.seconds==='game'?'':'<button class="button outline" data-free="pause">Pause</button>'}`;return;}
    if(this.phase==='game-ending'){el.innerHTML='<p role="status">Saving game result…</p>';return;}
    if(this.phase==='game-end-error'){el.innerHTML='<p>Could not confirm the game result.</p><button class="button primary" data-free="finish-game">Retry</button>';return;}
    if(this.phase==='game-result'){
      const {game,best,newBest}=this.gameResult,answered=game.correct+game.wrong;
      el.innerHTML=`<h3>${game.status==='completed'?'Time’s up':'Game stopped'}</h3><p class="free-game-result"><strong>${game.score}</strong> ${Math.abs(game.score)===1?'point':'points'}</p><p>${game.correct} correct · ${game.wrong} wrong or skipped · ${answered?Math.round(game.correct/answered*100):0}% accuracy</p><p>${game.status==='stopped'?'Stopped games do not count towards your best.':`${newBest?'New personal best. ':''}Best for this pool and input: <strong>${best.score}</strong>`}</p><button class="button primary" data-free="start">Play again</button>`;return;
    }
    if(this.phase==='paused'){el.innerHTML=`<p>Paused.</p><button class="button primary" data-free="resume">Resume</button>${stats}`;return;}
    el.innerHTML=`<div class="fc-question-top"><span>${this.card.clef==='treble'?'Treble':'Bass'} clef</span>${this.game?'':`<button class="text-button dark" data-free="${this.running?'pause':'resume'}" ${['saving','error'].includes(this.phase)?'disabled':''}>${this.running?'Pause':'Continue'}</button>`}</div><div class="fc-front">${local(this.card.front)}</div><div id="free-response"></div>${this.game?'':stats}`;
    const response=el.querySelector('#free-response');
    if(this.phase==='question') {
      response.innerHTML=`${this.attempt.seconds?`<p class="fine" id="free-clock">${this.attempt.seconds} seconds</p>`:''}${this.game?.input==='midi'?'<p>Play the note on your MIDI keyboard.</p>':'<form id="free-answer-form"><label for="free-answer">Note and octave</label><div class="fc-answer-row"><input id="free-answer" placeholder="e.g. F4" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" required><button class="button primary" type="submit">Check answer</button></div></form>'}<button class="text-button dark fc-give-up" data-free="reveal">${this.game?'Skip (−1)':'Show answer'}</button>${this.previous?`<p class="fine ${this.game?(this.previous.outcome==='correct'?'fc-text-match':'fc-text-miss'):''}" role="status">Previous: ${esc(this.previous.noteName)} · ${this.previous.outcome==='correct'?'correct':this.previous.outcome==='incorrect'?'incorrect':this.previous.outcome==='timeout'?'time limit reached':'answer shown'}${this.game?this.previous.outcome==='correct'?' (+1)':' (−1)':''}</p>`:''}`;
      if(!this.game)response.insertAdjacentHTML('afterbegin',`<p class="fc-midi-ready" data-midi-hint ${this.midi.input?'':'hidden'}>MIDI ready · Play the note in the octave shown.</p>`);
      const input=response.querySelector('#free-answer');if(input){input.value=this.draft||'';input.focus({preventScroll:true});}
    } else if(this.phase==='saving')response.innerHTML='<p role="status">Saving answer…</p>';
    else if(this.phase==='error')response.innerHTML='<p>Answer not confirmed saved.</p><button class="button primary" data-free="retry">Retry</button>';
    else if(this.phase==='feedback') {
      const r=this.previous,title=r.outcome==='correct'?'Correct':r.outcome==='incorrect'?'Incorrect':r.outcome==='timeout'?'Time limit reached':'Answer';
      response.innerHTML=`<p class="fc-result ${r.outcome==='correct'?'':'fc-missed'}" role="status">${title} — ${esc(r.noteName)}${r.outcome==='incorrect'?` (you entered ${esc(r.answerText||midiName(r.answer))})`:''}</p>${r.outcome==='correct'?'':`<p class="fine">${local(this.card.extra||'')}</p>`}`;
    }
  }
  renderGame() {
    const el=this.root.querySelector('#free-game');if(!el)return;
    if(this.data.settings.seconds!=='game'){el.innerHTML='';return;}
    const records=this.data.gameRecords;
    if(this.game?.status==='active')el.innerHTML=`<div class="free-game-live"><strong id="free-game-clock" aria-label="Seconds remaining">${Math.max(0,(this.gameDeadline-performance.now())/1000).toFixed(1)} s</strong><span>Score <strong id="free-game-score">${this.game.score}</strong></span><span class="fine">Best: ${records.best?.score??'—'}</span><button class="button outline small" data-free="stop-game" ${this.phase==='saving'?'disabled':''}>End game</button></div>`;
    else el.innerHTML=`<p class="fine free-game-rules">30 seconds total. Correct +1 · Wrong −1 · Skip −1. The clock keeps running between notes and if you leave the tab.</p><p class="free-game-best">Personal best: <strong>${records.best?.score??'—'}</strong> <span class="fine">· This note pool · ${this.data.settings.gameInput==='midi'?'MIDI':'Typing'}</span></p>${records.recent.length?`<p class="fine">Recent scores: ${records.recent.map(g=>`<span title="${esc(new Date(g.startedAt).toLocaleString())}">${g.score}</span>`).join(' · ')}</p>`:''}`;
    this.lockControls();
  }
  lockControls() {
    const locked=!!this.preparingGame||this.game?.status==='active';
    this.root.querySelectorAll('[data-free-setting]').forEach(control=>control.disabled=locked);
    const device=this.root.parentElement?.querySelector('#fc-midi-device,[data-fc=midi]');
    if(device)device.disabled=locked||!!this.midi.access&&!this.midi.ports.length;
  }
  async preload(pool) {
    const urls=[...new Set(pool.flatMap(card=>[...local(card.front).matchAll(/src="([^"]+)"/g)].map(m=>m[1])))];
    await Promise.all(urls.map(url=>new Promise((resolve,reject)=>{const img=new Image();img.onload=resolve;img.onerror=()=>reject(Error('Could not load the note image.'));img.src=url;})));
  }
  async startGame() {
    if(this.preparingGame)return;
    if(this.data.settings.gameInput==='midi'&&!this.midi.input){this.notice('Connect a MIDI input below, or choose Typing.');return;}
    this.clearTimers();clearInterval(this.gameClock);const generation=++this.generation;
    this.preparingGame=true;this.phase='loading';this.previous=null;this.game=null;this.running=false;this.renderQuestion();this.renderGame();this.notice('');
    try {
      await this.preload(this.data.pool);if(this.dead||generation!==this.generation)return;
      const started=performance.now(),report=await this.api('free-study/game/start','POST',{});
      if(this.dead||generation!==this.generation)return;
      this.game=report.game;this.gameDeadline=started+report.game.remainingMs;this.data.gameRecords={best:report.best,recent:report.recent};this.preparingGame=false;
      this.gameClock=setInterval(()=>this.tickGame(),50);this.renderGame();this.next();
    }catch(e){if(!this.dead&&generation===this.generation){this.preparingGame=false;this.phase='idle';this.renderQuestion();this.renderGame();this.notice(e.message);}}
  }
  tickGame() {
    if(this.dead||this.game?.status!=='active')return;
    const remaining=Math.max(0,this.gameDeadline-performance.now()),clock=this.root.querySelector('#free-game-clock');if(clock)clock.textContent=`${(remaining/1000).toFixed(1)} s`;
    if(!remaining&&this.phase!=='saving')this.finishGame();
  }
  async finishGame(stop=false) {
    if(!this.game||this.finishing)return;
    this.finishing=true;this.stopRequested=stop||this.stopRequested;this.running=false;this.clearTimers();clearInterval(this.gameClock);const generation=++this.generation;
    this.phase='game-ending';this.renderQuestion();this.notice('');
    try {
      const started=performance.now(),report=await this.api('free-study/game/finish','POST',{gameId:this.game.id,stop:!!this.stopRequested});
      if(this.dead||generation!==this.generation)return;
      this.game=report.game;this.finishing=false;
      if(this.game.status==='active'){
        // The server owns the deadline; client/network clock drift must not end a round early.
        this.gameDeadline=started+report.game.remainingMs;this.phase='loading';this.gameClock=setInterval(()=>this.tickGame(),50);this.next();return;
      }
      this.gameResult=report;this.data.gameRecords={best:report.best,recent:report.recent};this.stopRequested=false;this.phase='game-result';this.renderGame();this.renderQuestion();
    }catch(e){if(!this.dead&&generation===this.generation){this.finishing=false;this.phase='game-end-error';this.renderQuestion();this.notice(e.message);}}
  }
  async next(same=false) {
    if(this.game?.status==='active'&&performance.now()>=this.gameDeadline){this.finishGame();return;}
    this.clearTimers();const generation=++this.generation;this.running=true;this.phase='loading';this.renderQuestion();this.notice('');
    try {
      if(!same){this.card=pickFreeNote(this.data.pool);this.draft='';}
      if(!this.card){this.running=false;this.phase='idle';this.renderQuestion();return;}
      await this.preload([this.card]);
      if(this.dead||generation!==this.generation)return;
      this.attempt=await this.api('free-study/start','POST',{cardId:this.card.id,...(this.game?{gameId:this.game.id}:{})});if(this.dead||generation!==this.generation)return;
      if(document.hidden&&!this.game){this.pause();return;}
      this.phase='question';this.started=performance.now();this.renderQuestion();
      if(window.innerWidth<650||this.game)this.root.querySelector('#free-question')?.scrollIntoView({block:'start',behavior:'instant'});
      if(this.attempt.seconds)this.clock=setInterval(()=>{if(this.phase!=='question')return;const left=Math.max(0,this.attempt.seconds-(performance.now()-this.started)/1000);const label=this.root.querySelector('#free-clock');if(label)label.textContent=`${left.toFixed(1)} seconds`;if(!left)this.answer({outcome:'timeout'});},50);
    } catch(e){if(!this.dead&&generation===this.generation){if(this.game){this.finishGame(true);return;}this.running=false;this.phase='idle';this.renderQuestion();this.notice(e.message);}}
  }
  pause() {
    this.running=false;this.clearTimers();
    if(['question','loading'].includes(this.phase)){this.draft=this.root.querySelector('#free-answer')?.value||this.draft||'';this.generation++;this.phase='paused';}
    this.renderQuestion();
  }
  sendAnswer(){if(this.phase!=='question')return;const value=this.root.querySelector('#free-answer').value.trim();if(!/^[a-g](?:#|b|♯|♭)?[0-8]$/i.test(value)){this.notice('Include an octave, for example F4.');return;}this.answer({answer:{kind:'name',value}});}
  async answer(payload,retry=false) {
    if(!retry&&this.phase!=='question')return;this.clearTimers();const generation=this.generation;
    this.pending=retry?this.pending:{attemptId:this.attempt.attemptId,...payload};this.phase='saving';this.renderQuestion();this.renderGame();this.notice('');
    try {
      const result=await this.api('free-study/answer','POST',this.pending);if(this.dead||generation!==this.generation)return;
      if(result.expired){this.finishGame();return;}
      this.previous=result;this.data.stats=result.stats;this.completed++;if(result.outcome==='correct')this.correct++;
      if(this.game){this.game.score=result.gameScore;this.phase='feedback';this.renderGame();this.next();return;}
      this.phase='feedback';this.renderQuestion();
      if(this.running&&!document.hidden)this.advance=setTimeout(()=>this.next(),result.outcome==='correct'?900:2200);
    } catch(e){if(!this.dead&&generation===this.generation){this.running=false;this.phase='error';this.renderQuestion();this.notice(e.message);}}
  }
  async onClick(e) {
    const action=e.target.closest('[data-free]')?.dataset.free;if(!action)return;
    if(action==='start'){if(this.data.settings.seconds==='game')this.startGame();else this.next();}else if(action==='pause')this.pause();else if(action==='resume')this.next(this.phase==='paused');
    else if(action==='stop-game')this.finishGame(true);else if(action==='finish-game')this.finishGame();
    else if(action==='reveal')this.answer({outcome:'reveal'});else if(action==='retry'){this.running=true;this.answer(null,true);}
  }
  async onChange(e) {
    const key=e.target.dataset.freeSetting;if(!key)return;
    const value=key==='seconds'&&e.target.value!=='game'?Number(e.target.value):e.target.value;this.clearTimers();clearInterval(this.gameClock);this.game=null;this.gameResult=null;this.running=false;this.phase='idle';const generation=++this.generation;
    this.root.querySelectorAll('input,button,select').forEach(el=>el.disabled=true);
    try {const data=await this.api('free-study/settings','PUT',{[key]:value});if(this.dead||generation!==this.generation)return;this.data=data;this.previous=null;this.render();}
    catch(e){if(!this.dead&&generation===this.generation){this.render();this.notice(e.message);}}
  }
}
