// MIDI input shared by the live keyboard and lesson pitch practice.
// Ports are never closed here: the recorder may be listening to the same port.
export class MidiInput {
  constructor({onMessage=()=>{}, onReset=()=>{}, onStatus=()=>{}}={}) {
    Object.assign(this,{onMessage,onReset,onStatus});
    this.ports=[];this.version=0;
    this.message=event=>this.onMessage(event.data);
    this.changed=()=>this.refresh().catch(error=>this.onStatus(this.ports,this.input,error.message));
  }
  async connect(preferred='') {
    if (!navigator.requestMIDIAccess) throw Error('MIDI is unavailable here. Open this site in Chrome or Brave.');
    if (!this.access) {
      const access=await navigator.requestMIDIAccess({sysex:false});
      if(this.disposed)return;
      this.access=access;access.addEventListener('statechange',this.changed);
    }
    this.preferred=preferred||this.preferred;
    await this.refresh();
  }
  async refresh() {
    this.ports=[...this.access.inputs.values()].filter(port=>port.state==='connected');
    const port=this.ports.find(p=>p.id===this.preferred)||this.ports[0];
    if(port===this.input){this.onStatus(this.ports,this.input);return;}
    await this.select(port?.id||'');
  }
  async select(id) {
    const version=++this.version;
    this.input?.removeEventListener('midimessage',this.message);
    this.input=null;this.onReset();
    const port=this.ports.find(p=>p.id===id);
    if(port) {
      // Attach before open(), whose statechange event can otherwise recurse.
      this.input=port;this.preferred=id;
      try { await port.open(); }
      catch(error) {if(version===this.version)this.input=null;throw error;}
      if(this.disposed||version!==this.version)return;
      if(port.state==='connected')port.addEventListener('midimessage',this.message);
      else this.input=null;
    }
    if(!this.disposed)this.onStatus(this.ports,this.input);
  }
  destroy() {
    this.disposed=true;this.version++;
    this.input?.removeEventListener('midimessage',this.message);
    this.access?.removeEventListener('statechange',this.changed);
    this.input=null;this.onReset();
  }
}

export class MidiKeys {
  constructor(){this.notes=new Map();this.pedals=new Set();}
  clear(){this.notes.clear();this.pedals.clear();}
  get held(){return [...this.notes.values()].filter(n=>n.held);}
  message(data) {
    if(data?.[0]===255){this.clear();return {type:'reset'};}
    if(data?.length!==3||!Array.from(data).every(Number.isInteger))return null;
    const [status,n,value]=data,kind=status&240,channel=status&15,key=`${channel}:${n}`;
    if(status<128||status>239||n<0||n>127||value<0||value>127)return null;
    if(kind===144&&value>0) {
      const repeated=this.notes.get(key)?.held||false;
      this.notes.set(key,{key,midi:n,channel,velocity:value,held:true});
      return {type:'on',key,midi:n,channel,velocity:value,repeated};
    }
    if(kind===128||(kind===144&&value===0)) {
      const note=this.notes.get(key);
      if(note) {note.held=false;if(!this.pedals.has(channel))this.notes.delete(key);}
      return {type:'off',key,midi:n,channel};
    }
    if(kind!==176)return null;
    if(n===64) {
      if(value>=64)this.pedals.add(channel);else this.pedals.delete(channel);
    } else if(n===121)this.pedals.delete(channel);
    else if(n===120||n===123) {
      for(const [id,note] of this.notes)if(note.channel===channel){
        note.held=false;if(n===120)this.notes.delete(id);
      }
    } else return null;
    if(!this.pedals.has(channel))for(const [id,note] of this.notes)if(note.channel===channel&&!note.held)this.notes.delete(id);
    return {type:'controller',controller:n,channel};
  }
}
