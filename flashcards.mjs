import {matchesTheoryAnswer, staffStep, parseKeyName, acceptsMidiAnswer} from './public/flashcard-input.js';
import {createEmptyCard, fsrs} from 'ts-fsrs';
import {readFile, writeFile, mkdir, rename, copyFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID, createHash} from 'node:crypto';

const DAY=86400000;
export const defaultSettings=()=>({throughLesson:null,categories:null,autoAddCategories:false,autoCategoriesFrom:null,excludedCategories:[],direction:'both',newPerDay:10,noteSeconds:5,answerMode:'name',songPacks:[]});
export const emptyReviews=()=>({version:1,settings:defaultSettings(),cards:{},reviews:[]});
const berlin=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
// Calendar arithmetic keeps the 04:00 boundary correct on both DST changes.
export function reviewDay(time) {
  const p=Object.fromEntries(berlin.formatToParts(time).map(v=>[v.type,v.value]));
  const date=new Date(Date.UTC(+p.year,+p.month-1,+p.day-(+p.hour<4?1:0)));
  return date.toISOString().slice(0,10);
}
export function studyDayStart(day,offset=0) {
  const date=new Date(day+'T04:00:00Z');date.setUTCDate(date.getUTCDate()+offset);
  const target=+date;let time=target;
  for(let i=0;i<3;i++) {
    const p=Object.fromEntries(berlin.formatToParts(time).map(v=>[v.type,v.value]));
    time+=target-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour);
  }
  return time;
}
const pitchClasses={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
export function parsePitch(value) {
  const match=String(value).trim().toUpperCase().replaceAll('♯','#').replaceAll('♭','B').match(/^([A-G])([#B]?)([0-8])$/);
  return match ? 12*(Number(match[3])+1)+pitchClasses[match[1]]+(match[2]==='#'?1:match[2]==='B'?-1:0) : null;
}
// The original deck also contains extension material tagged to tentative
// lesson numbers. Automatic study should unlock only what the guide teaches.
// An explicit deck limit still uses the original library tags.
const guidedTopics = new Map(Object.entries({
  13:'dominant7-formula spell-c7 spell-f7 spell-g7 visual-chord-c7 bass-f3 bass-g3',
  14:'blues-form blues-three-chords blues-vs-functional bass-c4',
  15:'swing-eighths swing-not-fixed',
  16:'minor-pentatonic-formula c-minor-pentatonic c-blues-scale motif call-response',
  17:'seventh-formula-major-seventh seventh-spell-major-seventh seventh-formula-minor-seventh seventh-spell-minor-seventh visual-chord-cmaj7 visual-chord-cm7',
  18:'ii-v-i-c guide-tones dm-g-guide',
  19:'lead-sheet',
  20:'alberti-bass',
  21:'arpeggio bass-a3',
  22:'rhythm-offbeat eighth-rest-shape',
  23:'synth-oscillator synth-filter synth-attack synth-release',
  24:'key-not-first-note analysis-bass treble-e5 treble-g5 bass-b3 sixteenth-note-shape eighth-sixteenth-ratio'
}).flatMap(([lesson,ids])=>ids.split(' ').map(id=>[id,Number(lesson)])));
function guidedLesson(note) {
  const original=note.pack==='course'?note.lesson:note.alsoLesson;
  return original && original<=12 ? original : guidedTopics.get(note.id)??0;
}
export function makeCards(notes,answers={}) {
  return notes.flatMap(note=>['forward',...(note.reverse?['reverse']:[])].map(direction=>{
    const pitch=note.id.match(/^(treble|bass)-([a-g][2-5])$/);
    const exactNote=direction==='forward'&&!!pitch;
    const clefDrawing=direction==='reverse'&&(note.id.match(/^(treble|bass)-clef-name$/)?.[1]||note.id.match(/^(alto|tenor)-name$/)?.[1]);
    return {id:`${note.id}:${direction}`,factId:note.reviewGroup||note.id,direction,acceptedAnswers:answers[`${note.id}:${direction}`]||(direction==='forward'?note.answerVariants:[])||[],guidedLesson:guidedLesson(note),lesson:note.lesson,alsoLesson:note.alsoLesson,pack:note.pack,topic:note.topic,
      front:clefDrawing?`Draw the <b>${clefDrawing} clef</b> on the staff.`:pitch&&direction==='reverse'?`Place <b>${pitch[2].toUpperCase()}</b> on the ${pitch[1]} staff.`:note.keyboard&&direction==='reverse'?`Select a <b>${note.answerVariants[0]}</b> on the keyboard. Any octave is fine.`:direction==='forward'?(exactNote?note.front.replace('include the octave if you know it','include the octave, e.g. F4'):note.front):note.reverse,
      back:direction==='forward'?note.back:note.reverseAnswer,extra:note.extra,source:note.source,
      category:pitch?pitch[1]+'-notes':note.topic==='staff'?'staff-basics':note.topic,clef:pitch?.[1]||null,noteName:pitch?.[2].toUpperCase()||null,noteMidi:pitch?parsePitch(pitch[2]):null,drawClef:clefDrawing||null,keyboard:note.keyboard||null,staffStep:pitch?staffStep(pitch[2]):null,kind:clefDrawing?'clef-drawing':pitch?(exactNote?'note':'staff-location'):note.keyboard?(direction==='forward'?'key-name':'key-location'):'recall'};
  }));
}
// The same FSRS model family used by Bunny Geo; keep the library version pinned.
const scheduler=fsrs({request_retention:.9,enable_fuzz:false,enable_short_term:true,learning_steps:['1m','10m'],relearning_steps:['10m']});
export function schedule(previous, grade, now) {
  const rating={again:1,hard:2,good:3,easy:4}[grade];
  if(!rating)throw Error('Unknown review grade.');
  const memory=previous?.memory?{...previous.memory,due:new Date(previous.memory.due),...(previous.memory.last_review?{last_review:new Date(previous.memory.last_review)}:{})}:createEmptyCard(new Date(now));
  const next=scheduler.repeat(memory,new Date(now))[rating];
  return {memory:next.card,due:+next.card.due,lastReviewed:now};
}
export function reachedLesson(progress) {return Math.min(24,Math.max(1,progress.activeLesson||1,...(progress.completed||[])));}
export function matches(card,settings,reached) {
  const limit=settings.throughLesson??reached;
  const lesson=settings.throughLesson==null?card.guidedLesson:(card.pack==='course'?card.lesson:card.alsoLesson);
  const included=limit===99 || (lesson>0 && lesson<=limit) || settings.songPacks.includes(card.pack);
  return included && (settings.categories===null||settings.categories.includes(card.category)) && (settings.direction==='both'||card.direction===settings.direction);
}
// A chosen starter set grows when later lessons introduce material in another
// category. Explicit exclusions win, so progress never re-enables a paused topic.
export function selectedCategories(cards,settings,reached) {
  const selected=new Set(settings.categories??cards.map(c=>c.category));
  const limit=settings.throughLesson??reached,from=settings.autoCategoriesFrom;
  if(settings.autoAddCategories&&Number.isInteger(from))for(const card of cards) {
    const lesson=settings.throughLesson==null?card.guidedLesson:(card.pack==='course'?card.lesson:card.alsoLesson);
    if((lesson>from&&lesson<=limit)||(limit===99&&card.pack==='advanced'))selected.add(card.category);
  }
  for(const id of settings.excludedCategories||[])selected.delete(id);
  return [...selected].sort();
}
const orderKey=(day,id)=>createHash('sha256').update(day+id).digest('hex');
export function queueFor(cards,state,reached,now) {
  const day=reviewDay(now),today=state.reviews.filter(r=>reviewDay(r.at)===day),resolved={...state.settings,categories:selectedCategories(cards,state.settings,reached)},selected=cards.filter(c=>matches(c,resolved,reached));
  const seen=new Map(today.map(r=>[r.factId,r.cardId]));
  const buried=card=>seen.has(card.factId)&&seen.get(card.factId)!==card.id;
  const available=selected.filter(c=>!buried(c)),nextDay=studyDayStart(day,1);
  const learning=c=>[1,3].includes(state.cards[c.id]?.memory?.state);
  const isDue=c=>state.cards[c.id]&&(learning(c)?state.cards[c.id].due<=now:state.cards[c.id].due<nextDay);
  const due=available.filter(isDue).sort((a,b)=>state.cards[a.id].due-state.cards[b.id].due||orderKey(day,a.id).localeCompare(orderKey(day,b.id)));
  const newToday=today.filter(r=>r.wasNew).length,newAllowance=Math.max(0,state.settings.newPerDay-newToday);
  const candidates=available.filter(c=>!state.cards[c.id]).sort((a,b)=>orderKey(day,a.id).localeCompare(orderKey(day,b.id)));
  // Reserve existing facts first: introducing their reverse must not bury a due review.
  const facts=new Set(available.filter(c=>isDue(c)||(learning(c)&&state.cards[c.id].due<=now+600000)).map(c=>c.factId));
  const newCards=candidates.filter(c=>{if(facts.has(c.factId))return false;facts.add(c.factId);return true;}).slice(0,newAllowance);
  const dueFacts=new Set(),distinctDue=due.filter(c=>{if(dueFacts.has(c.factId))return false;dueFacts.add(c.factId);return true;});
  // Like Bunny Geo, finish learning steps up to ten minutes early after the normal queue.
  const early=available.filter(c=>learning(c)&&state.cards[c.id].due>now&&state.cards[c.id].due<=now+600000&&!dueFacts.has(c.factId))
    .sort((a,b)=>state.cards[a.id].due-state.cards[b.id].due).filter(c=>{if(dueFacts.has(c.factId))return false;dueFacts.add(c.factId);return true;});
  const byId=new Map(cards.map(c=>[c.id,c])),recent=today.slice(-2).map(r=>byId.get(r.cardId)?.direction);
  const mix=list=>{const pool=[...list],out=[];while(pool.length){const repeated=recent.length>=2&&recent.at(-1)===recent.at(-2),index=repeated?pool.findIndex(c=>c.direction!==recent.at(-1)):0;const [c]=pool.splice(index<0?0:index,1);out.push(c);recent.push(c.direction);}return out;};
  const queue=[...mix(newCards),...mix(distinctDue),...mix(early)].map(c=>c.id);
  const future=available.filter(c=>state.cards[c.id]&&!isDue(c)).map(c=>learning(c)?state.cards[c.id].due:studyDayStart(reviewDay(state.cards[c.id].due))).filter(t=>t>now);
  return {queue,stats:{total:cards.length,selected:selected.length,learned:selected.filter(c=>state.cards[c.id]).length,
    due:distinctDue.length,review:distinctDue.filter(c=>!learning(c)).length,learning:distinctDue.filter(learning).length+early.length,learningEarly:early.length,
    newAvailable:newCards.length,newRemaining:newAllowance,newToday,reviewedToday:today.length,
    buried:selected.filter(buried).length,nextDue:future.length?Math.min(...future):null,dayEnds:nextDay}};
}
export function reviewStore(directory,filename='flashcards.json',initial=emptyReviews) {
  const file=path.join(directory,filename);let writing=Promise.resolve();
  const read=async()=>{try{const saved=JSON.parse(await readFile(file,'utf8'));const defaults=initial();return {...defaults,...saved,settings:{...defaults.settings,...saved.settings}};}catch(error){if(error.code==='ENOENT')return initial();throw error;}};
  return {
    read:async()=>{await writing;return read();},
    update(change){const job=writing.then(async()=>{const state=await read();const result=await change(state);await mkdir(directory,{recursive:true});
      const temporary=file+'.tmp';await writeFile(temporary,JSON.stringify(state,null,2)+'\n',{mode:0o600});
      try{await copyFile(file,path.join(directory,filename.replace(/\.json$/,'.previous.json')));}catch(error){if(error.code!=='ENOENT')throw error;}
      await rename(temporary,file);return result;});writing=job.catch(()=>{});return job;}
  };
}
export function flashcardService({directory,notes,answers={},progress,now=Date.now}) {
  const cards=makeCards(notes,answers),byId=new Map(cards.map(c=>[c.id,c])),store=reviewStore(directory),attempts=new Map();
  const categories=[...new Set(cards.map(c=>c.category))].sort();
  const reject=(status,message)=>{throw Object.assign(Error(message),{status});};
  const overview=async()=>{const [state,p]=await Promise.all([store.read(),progress()]),reached=reachedLesson(p),time=now();
    return {settings:state.settings,reached,categories,selectedCategories:selectedCategories(cards,state.settings,reached),...queueFor(cards,state,reached,time),cards,history:state.reviews.slice(-30).reverse(),serverTime:time};};
  const settings=async data=>{
    if(Object.keys(data).some(k=>!Object.hasOwn(defaultSettings(),k)))reject(400,'Unknown flashcard setting.');
    if(data.autoCategoriesFrom!==undefined||data.excludedCategories!==undefined)reject(400,'Use the category controls to update automatic progression.');
    if(data.autoAddCategories!==undefined&&typeof data.autoAddCategories!=='boolean')reject(400,'Choose whether to add later categories automatically.');
    if(data.throughLesson!==undefined&&data.throughLesson!==null&&![...Array.from({length:24},(_,i)=>i+1),99].includes(data.throughLesson))reject(400,'Choose a lesson limit.');
    if(data.categories!==undefined&&data.categories!==null&&(!Array.isArray(data.categories)||data.categories.some(c=>!categories.includes(c))))reject(400,'Choose available categories.');
    for(const [name,values] of Object.entries({direction:['both','forward','reverse'],answerMode:['name','piano']}))if(data[name]!==undefined&&!values.includes(data[name]))reject(400,`Invalid ${name}.`);
    if(data.newPerDay!==undefined&&(!Number.isInteger(data.newPerDay)||data.newPerDay<0||data.newPerDay>100))reject(400,'Choose 0–100 new cards per day.');
    if(data.noteSeconds!==undefined&&![0,3,5,8,10,15,20,30].includes(data.noteSeconds))reject(400,'Choose an available time limit.');
    if(data.songPacks!==undefined&&(!Array.isArray(data.songPacks)||data.songPacks.some(p=>!['fur-elise','journey'].includes(p))))reject(400,'Choose an available song pack.');
    const reached=reachedLesson(await progress());
    await store.update(s=>{
      const current=s.settings,before=selectedCategories(cards,current,reached);
      if(data.categories!==undefined) {
        if(data.categories===null)current.excludedCategories=[];
        else if(current.autoAddCategories) {
          const removed=before.filter(id=>!data.categories.includes(id));
          current.excludedCategories=[...new Set([...current.excludedCategories,...removed])].filter(id=>!data.categories.includes(id));
        } else current.excludedCategories=current.excludedCategories.filter(id=>!data.categories.includes(id));
      }
      if(data.autoAddCategories===true&&current.autoCategoriesFrom===null)current.autoCategoriesFrom=reached;
      if(data.autoAddCategories===false&&data.categories===undefined) {
        // Turning automatic mode off freezes the current effective selection.
        current.categories=before.filter(id=>cards.some(c=>c.category===id&&matches(c,{...current,categories:null},reached)));
      }
      Object.assign(current,data);
    });return overview();
  };
  const start=async cardId=>{
    const data=await overview();if(!data.queue.includes(cardId))reject(409,'This card is no longer due. Refresh the review queue.');
    const state=await store.read(),card=byId.get(cardId),time=now();
    for(const [id,a] of attempts)if(time-a.started>DAY)attempts.delete(id);
    const id=randomUUID(),seconds=['note','key-name'].includes(card.kind)?data.settings.noteSeconds:0;
    attempts.set(id,{cardId,started:time,seconds,revision:state.cards[cardId]?.lastAttempt||null});
    return {attemptId:id,seconds,intervals:Object.fromEntries(['again','hard','good','easy'].map(g=>[g,schedule(state.cards[cardId],g,time).due-time]))};
  };
  const validateAttempt=(s,attempt,time)=>{
    if(!attempt)reject(409,'This question expired. Start it again; your saved reviews are safe.');
    const card=byId.get(attempt.cardId),old=s.cards[card.id];
    if((old?.lastAttempt||null)!==attempt.revision)reject(409,'This card has already been reviewed in another tab. Refresh the queue.');
    if(s.reviews.some(r=>reviewDay(r.at)===reviewDay(time)&&r.factId===card.factId&&r.cardId!==card.id))reject(409,'A related card was reviewed today. This card will return another day.');
    return card;
  };
  const evaluateAnswer=(card,attempt,data,time)=>{
    if(card.kind==='clef-drawing')reject(400,'Compare your drawing and rate your recall.');
    if(data.answer?.kind==='midi'&&!acceptsMidiAnswer(card))reject(400,card.kind==='key-name'?'Type the highlighted key’s name. MIDI cannot answer this naming question.':'Answer using the question’s input.');
    let outcome,answer=null,answerText=null,textMatch=null,spellingCorrect=true;
    const elapsed=Math.max(0,time-attempt.started);
    if(card.kind==='note') {
      if(data.answer?.kind==='midi') {
        if(!Number.isInteger(data.answer.value)||data.answer.value<0||data.answer.value>127)reject(400,'Invalid MIDI note.');
        answer=data.answer.value;
      } else if(data.answer?.kind==='name') {
        if(typeof data.answer.value!=='string'||data.answer.value.length>10||parsePitch(data.answer.value)===null)reject(400,'Enter a note and octave, such as F4.');
        answer=parsePitch(data.answer.value);spellingCorrect=data.answer.value.trim().toUpperCase()===card.noteName;
      } else if(!['timeout','reveal'].includes(data.outcome))reject(400,'Answer the note or show its answer.');
      const timedOut=data.outcome==='timeout'||(attempt.seconds>0&&elapsed>=attempt.seconds*1000);
      outcome=timedOut?'timeout':answer===null?'revealed':answer===card.noteMidi&&spellingCorrect?'correct':'incorrect';
    } else if(card.kind!=='recall') {
      let correct=false;
      if(data.answer?.kind==='staff'&&card.kind==='staff-location') {
        answer=data.answer.value;
        if(!Number.isInteger(answer)||answer<14||answer>42)reject(400,'Select a line or space on the staff.');
        correct=answer===card.staffStep;
      } else if(data.answer?.kind==='name'&&card.kind==='key-name') {
        answerText=String(data.answer.value??'').trim();answer=parseKeyName(answerText);
        if(answer===null)reject(400,'Enter a note name, such as A, F# or Gb. No octave is needed.');
        correct=answer===card.keyboard.pitchClass;
      } else if(data.answer?.kind==='midi'&&card.kind==='key-location') {
        answer=data.answer.value;
        if(!Number.isInteger(answer)||answer<0||answer>127)reject(400,'Select or play a piano key.');
        correct=answer%12===card.keyboard.pitchClass;
      } else if(!['timeout','reveal'].includes(data.outcome))reject(400,'Answer using the question’s input.');
      const timedOut=data.outcome==='timeout'||(attempt.seconds>0&&elapsed>=attempt.seconds*1000);
      outcome=timedOut?'timeout':answer===null?'revealed':correct?'correct':'incorrect';

    } else {
      if(!card.acceptedAnswers.length)reject(400,'Reveal this card and rate your recall.');
      if(data.outcome==='reveal')outcome='revealed';
      else {
        if(data.answer?.kind!=='text'||typeof data.answer.value!=='string'||!data.answer.value.trim()||data.answer.value.length>2000)reject(400,'Enter an answer of up to 2000 characters.');
        answerText=data.answer.value.trim();textMatch=matchesTheoryAnswer(answerText,card.acceptedAnswers);outcome=textMatch?'correct':'incorrect';
      }
    }
    return {outcome,answer,answerText,textMatch,elapsedMs:elapsed};
  };
  const check=async data=>{
    const state=await store.read(),prior=state.reviews.find(r=>r.attemptId===data.attemptId);if(prior)return prior;
    const attempt=attempts.get(data.attemptId),time=now(),card=validateAttempt(state,attempt,time);
    // Freeze the first submitted answer and its deadline, including retries. Time
    // spent choosing a rating must never turn a correct answer into a timeout.
    attempt.checked??=evaluateAnswer(card,attempt,data,time);
    return {...attempt.checked,attemptId:data.attemptId};
  };
  const review=async data=>store.update(s=>{
    const prior=s.reviews.find(r=>r.attemptId===data.attemptId);if(prior)return prior;
    const attempt=attempts.get(data.attemptId),time=now(),card=validateAttempt(s,attempt,time),old=s.cards[card.id];
    let grade=data.grade,result;
    if(attempt.checked||!['recall','clef-drawing'].includes(card.kind)) {
      result=attempt.checked||evaluateAnswer(card,attempt,data,time);
      if(result.outcome!=='correct')grade='again';
      else if(!attempt.checked&&grade===undefined)grade='good'; // Older clients submit once.
    } else {
      let answerText=null,textMatch=null;
      if(data.answer!==undefined) {
        if(data.answer?.kind!=='text'||typeof data.answer.value!=='string'||data.answer.value.length>2000)reject(400,'Write an answer of up to 2000 characters.');
        answerText=data.answer.value.trim();textMatch=matchesTheoryAnswer(answerText,card.acceptedAnswers);
      }
      result={outcome:'self-rated',answer:null,answerText,textMatch,elapsedMs:Math.max(0,time-attempt.started)};
    }
    if(!['again','hard','good','easy'].includes(grade))reject(400,'Choose Again, Hard, Good or Easy.');
    if(card.kind==='clef-drawing'&&data.drawing!==undefined) {
      const strokes=data.drawing;
      if(!Array.isArray(strokes)||strokes.length>64||strokes.some(stroke=>!Array.isArray(stroke)||stroke.length>4096||stroke.some(point=>!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)||point[0]<0||point[0]>540||point[1]<0||point[1]>260))||strokes.reduce((n,stroke)=>n+stroke.length,0)>4096)reject(400,'Invalid drawing.');
      result.drawing=strokes;
    }
    result={...result,attemptId:data.attemptId,cardId:card.id,factId:card.factId,at:time,day:reviewDay(time),wasNew:!old,grade};
    s.cards[card.id]={...schedule(old,grade,time),lastAttempt:data.attemptId};result.due=s.cards[card.id].due;s.reviews.push(result);return result;
  });
  return {overview,settings,start,check,review,snapshot:()=>store.read(),async route({req,url,body,reply}){
    if(!url.pathname.startsWith('/api/flashcards'))return false;
    if(req.method==='GET'&&url.pathname==='/api/flashcards')reply(200,await overview());
    else if(req.method==='PUT'&&url.pathname==='/api/flashcards/settings')reply(200,await settings(await body(req)));
    else if(req.method==='POST'&&url.pathname==='/api/flashcards/start')reply(200,await start((await body(req)).cardId));
    else if(req.method==='POST'&&url.pathname==='/api/flashcards/check')reply(200,await check(await body(req)));
    else if(req.method==='POST'&&url.pathname==='/api/flashcards/review')reply(200,await review(await body(req)));
    else reject(404,'Flashcard route not found.');return true;
  }};
}
