// Deterministic practice checks, shared by the browser and persistence API.
// Quarter-note units match the lesson player. These are practice targets, not
// an assessment of artistic expression. Physical key duration ignores sustain.
export function practiceSteps(exercise,hand='both') {
  let beat=0;return exercise.events.map((event,index)=>{
    const beats=typeof event==='number'?1:event.playBeats||event.beats||1;
    const notes=typeof event==='number'?(hand==='left'?[]:[{midi:event,hand:'right'}]):['right','left'].filter(h=>hand==='both'||h===hand).flatMap(h=>(event[h]||[]).map(n=>({...n,hand:h})));
    const step={index,start:beat,beats,bar:Math.floor(beat/4)+1,beat:beat%4+1,notes};beat=Math.round((beat+beats)*12)/12;return step;
  });
}
export class PitchFollower {
  constructor(exercise,hand='both') {
    this.steps=practiceSteps(exercise,hand).filter(s=>s.notes.length);this.position=0;this.mistakes=0;this.attacks=new Set();this.correct=0;
  }
  get target(){return this.steps[this.position];}
  get done(){return this.position>=this.steps.length;}
  receive(message,held) {
    if(this.done)return null;
    if(message.type==='controller'&&[120,123].includes(message.controller)){this.attacks.clear();return null;}
    if(message.type==='off'){this.attacks.delete(message.midi);return null;}
    if(message.type!=='on'||message.repeated)return null;
    const expected=new Set(this.target.notes.map(n=>n.midi));
    if(!expected.has(message.midi)){this.mistakes++;return {correct:false,played:message.midi};}
    this.attacks.add(message.midi);
    const heldPitches=new Set(held.map(n=>n.midi));
    if([...expected].every(n=>this.attacks.has(n)&&heldPitches.has(n))){this.correct++;this.position++;this.attacks.clear();return {correct:true,advanced:true};}
    return {correct:true,advanced:false};
  }
}
export function performedNotes(events,duration) {
  const active=new Map(),notes=[],pedal=[];
  for(const event of events){
    const [status,midi,velocity]=event.data,channel=status&15,kind=status&240,key=`${channel}:${midi}`;
    if(kind===176&&midi===64)pedal.push({at:event.at,down:velocity>=64,channel});
    if(kind===144&&velocity>0){
      if(active.has(key))active.get(key).end=event.at;
      const note={midi,channel,velocity,start:event.at,end:duration};notes.push(note);active.set(key,note);
    }else if(kind===128||(kind===144&&velocity===0)){
      if(active.has(key))active.get(key).end=event.at;active.delete(key);
    }else if(kind===176&&(midi===120||midi===123)){
      for(const [id,note]of active)if(note.channel===channel){note.end=event.at;active.delete(id);}
    }
  }
  return {notes,pedal};
}
const average=values=>values.length?values.reduce((s,n)=>s+n,0)/values.length:null;
const percent=(n,d)=>d?Math.round(n/d*100):null;
const rounded=n=>n===null?null:Math.round(n);
export function assessTake({exercise,hand='both',tempo=60,events,duration,mode='timed',rhythm=false,dynamics='off',articulation='off'}) {
  const steps=practiceSteps(exercise,hand),ms=60000/tempo;
  const expected=steps.flatMap(s=>s.notes.map(n=>({...n,start:s.start*ms,end:(s.start+s.beats)*ms,index:s.index,bar:s.bar})));
  const {notes:played,pedal}=performedNotes(events,duration);
  const report={version:1,mode,tempo,expected:expected.length,played:played.length,pedalChanges:pedal.length,velocityRange:played.length?[Math.min(...played.map(n=>n.velocity)),Math.max(...played.map(n=>n.velocity))]:null};
  if(mode==='wait'){
    const follower=new PitchFollower(exercise,hand),held=new Map();
    for(const e of events){const [s,n,v]=e.data,key=`${s&15}:${n}`,on=(s&240)===144&&v>0,off=(s&240)===128||((s&240)===144&&v===0);
      if(on){const repeated=held.has(key);held.set(key,{midi:n});follower.receive({type:'on',midi:n,repeated},[...held.values()]);}
      if(off){held.delete(key);follower.receive({type:'off',midi:n},[...held.values()]);}
      if((s&240)===176&&[120,123].includes(n)){for(const id of held.keys())if(id.startsWith(`${s&15}:`))held.delete(id);follower.attacks.clear();}
    }
    return {...report,steps:follower.steps.length,completedSteps:follower.correct,mistakes:follower.mistakes,complete:follower.done};
  }
  // Match identical pitches near their scored onset. Closest pairs first avoid
  // shifting every later note after an omission. Chords may arrive in any order.
  const candidates=[];
  for(let i=0;i<expected.length;i++)for(let j=0;j<played.length;j++){
    const distance=Math.abs(expected[i].start-played[j].start);
    if(expected[i].midi===played[j].midi&&distance<=Math.max(1500,2*ms))candidates.push({i,j,distance});
  }
  candidates.sort((a,b)=>a.distance-b.distance||a.i-b.i||a.j-b.j);
  const usedExpected=new Set(),usedPlayed=new Set(),pairs=[];
  for(const c of candidates)if(!usedExpected.has(c.i)&&!usedPlayed.has(c.j)){usedExpected.add(c.i);usedPlayed.add(c.j);pairs.push({expected:expected[c.i],played:played[c.j]});}
  report.matched=pairs.length;report.missing=expected.length-pairs.length;report.extra=played.length-pairs.length;
  report.pitchScore=percent(2*pairs.length,expected.length+played.length);
  report.problemBars=[...new Set(expected.filter((_,i)=>!usedExpected.has(i)).map(n=>n.bar))];
  if(rhythm){
    const tolerance=Math.max(80,Math.min(180,ms*.2)),offsets=pairs.map(p=>p.played.start-p.expected.start);
    report.rhythm={toleranceMs:rounded(tolerance),onTime:offsets.filter(n=>Math.abs(n)<=tolerance).length,score:percent(offsets.filter(n=>Math.abs(n)<=tolerance).length,expected.length),averageOffsetMs:rounded(average(offsets)),meanAbsoluteErrorMs:rounded(average(offsets.map(Math.abs))),early:offsets.filter(n=>n< -tolerance).length,late:offsets.filter(n=>n>tolerance).length};
  }
  report.expression={dynamics:null,articulation:null};
  if(dynamics==='even'){
    const velocities=pairs.map(p=>p.played.velocity).sort((a,b)=>a-b),median=velocities.length?velocities[Math.floor(velocities.length/2)]:null;
    report.expression.dynamics={target:'even',median,tolerance:12,score:percent(velocities.filter(v=>Math.abs(v-median)<=12).length,velocities.length),samples:velocities.length};
  }
  if(dynamics==='melody'){
    const right=pairs.filter(p=>p.expected.hand==='right').map(p=>p.played.velocity),left=pairs.filter(p=>p.expected.hand==='left').map(p=>p.played.velocity);
    const r=average(right),l=average(left);
    report.expression.dynamics={target:'melody',rightMean:rounded(r),leftMean:rounded(l),difference:r!==null&&l!==null?rounded(r-l):null,met:r!==null&&l!==null?r-l>=10:null};
  }
  if(articulation!=='off'){
    const lower=articulation==='connected'?.85:.25,upper=articulation==='connected'?1.1:.6;
    const ratios=pairs.map(p=>(p.played.end-p.played.start)/(p.expected.end-p.expected.start));
    report.expression.articulation={target:articulation,lower,upper,score:percent(ratios.filter(r=>r>=lower&&r<=upper).length,ratios.length),averageLengthPercent:rounded(average(ratios.map(n=>n*100))),samples:ratios.length};
  }
  return report;
}
