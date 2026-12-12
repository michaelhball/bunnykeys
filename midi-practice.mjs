import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {assessTake} from './public/midi-assessment.js';
import {validMidiEvent} from './public/midi.js';
export function midiPracticeService({directory,course}) {
  const file=path.join(directory,'midi-practice.json');let writing=Promise.resolve();
  const read=async()=>{try{return JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return {version:1,sessions:[]};throw e;}};
  const summary=take=>{const{events,exercise,...info}=take;return info;};
  return {
    snapshot:async()=>{await writing;return read();},
    async route({req,url,body,reply,fail}) {
      if(url.pathname!=='/api/midi-practice')return false;
      if(req.method==='GET'){reply(200,{sessions:(await read()).sessions.map(summary)});return true;}
      if(req.method!=='POST')return false;
      const data=await body(req,262144);
      const lesson=(await course()).lessons.find(l=>l.id===data.lessonId&&l.file);
      const exercise=data.studyId==='main'?lesson?.exercise:lesson?.studies?.find(s=>s.id===data.studyId)?.exercise;
      if(!exercise||!/^[a-zA-Z0-9-]{10,80}$/.test(data.id)||!['both','left','right'].includes(data.hand)||!['wait','timed'].includes(data.mode))fail(400,'Choose an available lesson exercise and hand.');
      if(!Number.isInteger(data.tempo)||data.tempo<30||data.tempo>180||typeof data.rhythm!=='boolean'||!['off','even','melody'].includes(data.dynamics)||!['off','connected','detached'].includes(data.articulation))fail(400,'Invalid MIDI assessment settings.');
      if(!Number.isFinite(data.duration)||data.duration<0||data.duration>600000||!Array.isArray(data.events)||data.events.length>5000||data.events.some((e,i)=>!validMidiEvent(e,data.duration)||(i>0&&e.at<data.events[i-1].at)))fail(400,'Invalid MIDI take.');
      if(typeof data.finished!=='boolean')fail(400,'Specify whether this take finished.');
      const job=writing.then(async()=>{
        const saved=await read(),existing=saved.sessions.find(s=>s.id===data.id);if(existing)return summary(existing);
        const take={id:data.id,createdAt:new Date().toISOString(),lessonId:lesson.id,studyId:data.studyId,title:exercise.title,hand:data.hand,mode:data.mode,tempo:data.tempo,rhythm:data.rhythm,dynamics:data.dynamics,articulation:data.articulation,duration:data.duration,finished:data.finished,events:data.events,exercise};
        take.report=assessTake(take);saved.sessions.unshift(take);await mkdir(directory,{recursive:true});
        const temp=file+`.${process.pid}.tmp`;await writeFile(temp,JSON.stringify(saved)+'\n',{mode:0o600});await rename(temp,file);return summary(take);
      });writing=job.catch(()=>{});reply(201,await job);return true;
    }
  };
}
