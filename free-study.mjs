import {createHash,randomUUID} from 'node:crypto';
import {makeCards,parsePitch,reachedLesson,reviewStore} from './flashcards.mjs';

const empty=()=>({version:1,settings:{clef:'treble',scope:'covered',seconds:0,gameInput:'name'},answers:[],games:[]});
export const freeNotePool=(cards,settings,reached)=>cards.filter(c=>c.kind==='note'&&c.direction==='forward'&&(settings.clef==='both'||c.clef===settings.clef)&&(settings.scope==='all'||((c.guidedLesson??c.lesson)>0&&(c.guidedLesson??c.lesson)<=reached)));
const gameKey=(pool,input)=>input+':'+createHash('sha256').update(pool.map(c=>c.id).sort().join('\n')).digest('hex');
const gameView=(game,time)=>({...game,status:game.status==='active'&&time>=game.endsAt?'completed':game.status,remainingMs:Math.max(0,game.endsAt-time),score:game.correct-game.wrong});
const gameRecords=(s,key,time)=>{
  const completed=s.games.filter(g=>g.key===key).map(g=>gameView(g,time)).filter(g=>g.status==='completed');
  return {best:completed.reduce((best,g)=>!best||g.score>best.score?g:best,null),recent:completed.slice(-5).reverse()};
};
export function freeStudyService({directory,notes,progress,now=Date.now}) {
  const cards=makeCards(notes),store=reviewStore(directory,'free-study.json',empty),attempts=new Map(),gameAttempts=new Map();
  const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
  const stats=s=>({answered:s.answers.length,correct:s.answers.filter(a=>a.outcome==='correct').length});
  const overview=async()=>{
    const [s,p]=await Promise.all([store.read(),progress()]),reached=reachedLesson(p),pool=freeNotePool(cards,s.settings,reached),time=now(),key=gameKey(pool,s.settings.gameInput);
    return {settings:s.settings,reached,pool,stats:stats(s),gameRecords:gameRecords(s,key,time),activeGame:s.games.map(g=>gameView(g,time)).find(g=>g.key===key&&g.status==='active')||null};
  };
  const settings=async data=>{
    const allowed={clef:['treble','bass','both'],scope:['covered','all'],seconds:[0,3,5,8,10,15,20,30,'game'],gameInput:['name','midi']};
    if(Object.entries(data).some(([key,value])=>!allowed[key]?.includes(value)))fail(400,'Choose an available free-study setting.');
    await store.update(s=>Object.assign(s.settings,data));return overview();
  };
  const start=async(cardId,gameId)=>{
    const d=await overview(),card=cards.find(c=>c.id===cardId);
    let game;
    if(gameId){
      const s=await store.read();game=s.games.find(g=>g.id===gameId);
      if(!game||gameView(game,now()).status!=='active')fail(409,'This game has ended.');
      if(!game.cardIds.includes(cardId))fail(400,'Choose a note in this game’s pool.');
    }else if(d.settings.seconds==='game')fail(400,'Start a 30-second game first.');
    else if(!d.pool.some(c=>c.id===cardId))fail(400,'Choose a note in the current free-study pool.');
    const time=now();for(const [id,a] of attempts)if(time-a.started>86400000)attempts.delete(id);
    const attemptId=randomUUID(),seconds=game?0:d.settings.seconds;
    attempts.set(attemptId,{card,started:time,seconds,gameId});if(game)gameAttempts.set(gameId,attemptId);
    return {attemptId,seconds};
  };
  const report=(s,g,time)=>{
    const game=gameView(g,time),records=gameRecords(s,g.key,time);
    const prior=s.games.filter(other=>other.id!==g.id&&other.key===g.key).map(other=>gameView(other,time)).filter(other=>other.status==='completed');
    return {game,...records,newBest:game.status==='completed'&&prior.every(other=>game.score>other.score)};
  };
  const startGame=async()=>{
    const p=await progress();return store.update(s=>{
      const reached=reachedLesson(p),pool=freeNotePool(cards,s.settings,reached),time=now(),key=gameKey(pool,s.settings.gameInput);
      if(s.settings.seconds!=='game')fail(400,'Select the 30-second game.');
      if(!pool.length)fail(400,'There are no notes in this pool yet.');
      const active=s.games.find(g=>g.key===key&&gameView(g,time).status==='active');
      if(active)return report(s,active,time); // A retried start must not reset the clock.
      for(const g of s.games)if(g.status==='active')g.status=time>=g.endsAt?'completed':'stopped';
      const game={id:randomUUID(),key,clef:s.settings.clef,scope:s.settings.scope,reached,input:s.settings.gameInput,cardIds:pool.map(c=>c.id),startedAt:time,endsAt:time+30000,status:'active',correct:0,wrong:0};
      s.games.push(game);return report(s,game,time);
    });
  };
  const finishGame=async({gameId,stop=false})=>store.update(s=>{
    const g=s.games.find(g=>g.id===gameId);if(!g)fail(404,'Game not found.');const time=now();
    if(g.status==='active')g.status=time>=g.endsAt?'completed':stop?'stopped':'active';
    return report(s,g,time);
  });
  const answer=async data=>{
    const receivedAt=now();
    return store.update(s=>{
      const prior=s.answers.find(a=>a.attemptId===data.attemptId);if(prior)return {...prior,stats:stats(s)};
      const a=attempts.get(data.attemptId);if(!a)fail(409,'This question expired. Start another free-study question.');
      const game=a.gameId?s.games.find(g=>g.id===a.gameId):null;
      if(game){
        if(gameView(game,receivedAt).status!=='active')return {expired:true,...report(s,game,receivedAt)};
        if(gameAttempts.get(game.id)!==data.attemptId)fail(409,'This game has moved to another note.');
        if(data.answer&&data.answer.kind!==game.input)fail(400,'Use the answer input selected for this game.');
      }
      let pitch=null,entered=null,correct=false;
      if(data.answer?.kind==='name') {
        entered=data.answer.value;
        if(typeof entered!=='string'||entered.length>10||parsePitch(entered)===null)fail(400,'Enter a note and octave, such as F4.');
        pitch=parsePitch(entered);correct=entered.trim().toUpperCase()===a.card.noteName;
      } else if(data.answer?.kind==='midi') {
        pitch=data.answer.value;if(!Number.isInteger(pitch)||pitch<0||pitch>127)fail(400,'Invalid MIDI note.');correct=pitch===a.card.noteMidi;
      } else if(!['reveal','timeout'].includes(data.outcome))fail(400,'Enter the note or show its answer.');
      const elapsedMs=Math.max(0,receivedAt-a.started),timeout=data.outcome==='timeout'||(a.seconds>0&&elapsedMs>=a.seconds*1000);
      const outcome=timeout?'timeout':pitch===null?'revealed':correct?'correct':'incorrect';
      const result={attemptId:data.attemptId,cardId:a.card.id,clef:a.card.clef,noteName:a.card.noteName,answer:pitch,answerText:entered,outcome,elapsedMs,at:receivedAt};
      if(game){result.gameId=game.id;if(correct&&outcome==='correct')game.correct++;else game.wrong++;gameAttempts.delete(game.id);result.gameScore=game.correct-game.wrong;}
      s.answers.push(result);return {...result,stats:stats(s)};
    });
  };
  return {overview,settings,start,answer,startGame,finishGame,snapshot:()=>store.read(),async route({req,url,body,reply}) {
    if(!url.pathname.startsWith('/api/free-study'))return false;
    if(req.method==='GET'&&url.pathname==='/api/free-study')reply(200,await overview());
    else if(req.method==='PUT'&&url.pathname==='/api/free-study/settings')reply(200,await settings(await body(req)));
    else if(req.method==='POST'&&url.pathname==='/api/free-study/start'){const data=await body(req);reply(200,await start(data.cardId,data.gameId));}
    else if(req.method==='POST'&&url.pathname==='/api/free-study/answer')reply(200,await answer(await body(req)));
    else if(req.method==='POST'&&url.pathname==='/api/free-study/game/start')reply(200,await startGame());
    else if(req.method==='POST'&&url.pathname==='/api/free-study/game/finish')reply(200,await finishGame(await body(req)));
    else fail(404,'Free-study route not found.');return true;
  }};
}
