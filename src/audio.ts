import {stations, type Note} from './stations'

async function bytes(n:number) {
  if(location.protocol!=='file:'){
    const r=await fetch('music/'+n+'.mp3')
    if(!r.ok) throw new Error('music '+r.status)
    return r.arrayBuffer()
  }
  return new Promise<ArrayBuffer>((resolve,reject)=>{
    const script=document.createElement('script')
    const w=window as Window & {songData?:(k:number,b:string)=>void}
    w.songData=(k,b)=>{
      if(n===k) resolve(Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer)
    }
    script.src='music/'+n+'.mp3.js'
    script.onload=()=>script.remove()
    script.onerror=()=>{script.remove();reject(new Error('Missing MP3'))}
    document.head.append(script)
  })
}
function gain(dest:AudioNode,value:number){
  const g=new GainNode(dest.context,{gain:value})
  g.connect(dest)
  return g
}
function smooth(g:GainNode,value:number,time=.04){
  g.gain.setTargetAtTime(value,g.context.currentTime,time)
}
// Damped harmonics. Use the same envelope for bells, droplets and finger notes.
function strike(out:AudioNode,freq:number,t:number,level:number,tail:number,pan=0,ratio=2.01){
  const c=out.context
  const stereo=new StereoPannerNode(c,{pan})
  stereo.connect(out)
  for(const [h,v,length] of [[1,1,tail],[ratio,.24,tail*.48],[3,.08,tail*.36]]){
    const osc=new OscillatorNode(c,{frequency:freq*h})
    const g=gain(stereo,0)
    g.gain.setValueAtTime(0,t)
    g.gain.linearRampToValueAtTime(level*v,t+.009)
    g.gain.exponentialRampToValueAtTime(.00001,t+length)
    osc.connect(g)
    osc.start(t); osc.stop(t+length+.01)
  }
}
export class Radio {
  private ctx?:AudioContext
  private master!:GainNode
  private score!:GainNode
  private env:GainNode[]=[]
  private atmosphere?:GainNode
  private waves:AudioScheduledSourceNode[]=[]
  private song?:AudioBufferSourceNode
  private cache?:{id:number,data:AudioBuffer}
  private started=0
  private offset=0
  private serial=0
  private queue=Promise.resolve()
  private noise!:AudioBuffer
  private nextAccent=0
  private nextLoop:number[]=[]
  index=0
  playing=false
  loading=false
  level=.8
  mix=[.85,.45,.32,.37]
  notes:Note[]=[]
  onEnd=()=>{}
  onError=()=>{}
  onChange=()=>{}
  onNote=(_note:Note)=>{}
  get period(){return 480/stations[this.index].bpm}
  get position(){return this.offset+(this.playing?this.ctx!.currentTime-this.started:0)}
  unlock(){
    if(!this.ctx){
      const c=this.ctx=new AudioContext()
      this.master=gain(c.destination,this.level)
      this.score=gain(this.master,this.mix[0])
      this.noise=c.createBuffer(1,c.sampleRate*7,c.sampleRate)
      const a=this.noise.getChannelData(0)
      for(let j=0;j<a.length;j++)a[j]=Math.random()*2-1
    }
    if(this.ctx.state!=='running') void this.ctx.resume()
    return this.ctx
  }
  adjust(){
    if(!this.ctx)return
    smooth(this.master,this.level)
    smooth(this.score,this.mix[0])
    this.env.forEach((g,i)=>smooth(g,this.mix[i+1]))
  }
  // Two filtered noise beds with different swell cycles plus sparse transients.
  private soundscape(c:AudioContext){
    this.atmosphere=gain(this.master,0)
    this.env=this.mix.slice(1).map(v=>gain(this.atmosphere!,v))
    smooth(this.atmosphere,1,.4)
    const id=this.index
    const beds=[
      [[1400,.19,.143],[290,.21,.069]],
      [[3200,.058,.314],[430,.22,.095]],
      [[3800,.14,.027],[95,.46,.055]],
      [[920,.069,.275],[360,.094,.079]]
    ][id]
    beds.forEach(([frequency,volume,rate],i)=>{
      const node=new AudioBufferSourceNode(c,{buffer:this.noise,loop:true,playbackRate:i?.87:1})
      const filter=new BiquadFilterNode(c,{type:'lowpass',frequency})
      const bus=gain(this.env[i],volume)
      const lfo=new OscillatorNode(c,{frequency:rate})
      const mod=new GainNode(c,{gain:volume*(id===2&&!i?.12:.69)})
      lfo.connect(mod).connect(bus.gain)
      node.connect(filter).connect(bus)
      node.start(0,i*3);lfo.start()
      this.waves.push(node,lfo)
    })
    this.nextAccent=c.currentTime+1.4
    this.nextLoop=this.notes.map(n=>((n.t-this.offset)%this.period+this.period)%this.period+c.currentTime)
    this.tick()
  }
  tick(){
    if(!this.ctx||!this.playing)return
    const now=this.ctx.currentTime
    if(now>=this.nextAccent){
      const g=this.env[2], rnd=Math.random(), pan=rnd*1.6-.8
      if(this.index===0){
        for(let i=0;i<5;i++) strike(g,741,now+i*.55,.039,1.1,.5,2.68)
        this.nextAccent=now+19+10*rnd
      }else if(this.index===1){
        strike(g,[880,1046,1175,1397,1568][Math.floor(rnd*5)],now,.038,3,pan,2.74)
        this.nextAccent=now+.6+4*Math.random()
      }else if(this.index===2){
        strike(g,460+900*Math.random(),now,.025,.26,pan,1.5)
        this.nextAccent=now+.08+rnd*.9
      }else{
        for(let i=0;i<4;i++)strike(g,3600+rnd*120,now+i*.065,.017,.11,pan)
        this.nextAccent=now+.4+rnd*2
      }
    }
    this.nextLoop.forEach((time,i)=>{
      if(time<now+.045){
        if(time>now-.15){
          const n=this.notes[i]
          this.pluck(n.x,n.y,Math.max(time,now))
          this.onNote(n)
        }
        this.nextLoop[i]+=this.period*Math.max(1,Math.ceil((now-time)/this.period))
      }
    })
  }
  setNotes(notes:Note[]){
    this.notes=notes
    this.nextLoop=notes.map(n=>this.ctx!.currentTime+((n.t-this.position)%this.period+this.period)%this.period)
  }
  pluck(x:number,y:number,when?:number){
    const c=when?this.ctx!:this.unlock()
    const key=Math.min(14,Math.floor(x*15))
    const midi=stations[this.index].root+[0,2,4,7,9][key%5]+12*Math.floor(key/5)
    strike(this.master,440*2**((midi-69)/12),when??c.currentTime,.108-y*.064,2.5,x*1.5-.75)
  }
  pause(){
    this.serial++
    if(this.playing){
      this.offset=this.position
      const t=this.ctx!.currentTime
      this.song!.onended=null
      this.song!.stop(t+.09)
      smooth(this.trackBus!,0,.017)
      smooth(this.atmosphere!,0,.025)
      this.waves.forEach(w=>w.stop(t+.16))
      this.waves=[]
    }
    this.playing=this.loading=false
    this.onChange()
  }
  private trackBus?:GainNode
  seek(t:number){
    const resume=this.playing||this.loading
    this.pause()
    this.offset=t
    if(resume)this.play()
  }
  play(){
    if(this.playing||this.loading)return
    const c=this.unlock(), id=this.index, token=++this.serial
    this.loading=true
    this.onChange()
    this.queue=this.queue.then(async()=>{
      if(this.serial!==token)return
      if(this.cache?.id!==id){
        const data=await c.decodeAudioData(await bytes(id+1))
        this.cache={id,data}
      }
      if(this.serial!==token)return
      this.song=new AudioBufferSourceNode(c,{buffer:this.cache.data})
      this.trackBus=gain(this.score,0)
      this.song.connect(this.trackBus)
      smooth(this.trackBus,1,.035)
      this.started=c.currentTime
      this.playing=true
      this.loading=false
      this.song.onended=()=>{if(token===this.serial)this.onEnd()}
      this.song.start(0,this.offset)
      this.soundscape(c)
      this.onChange()
    }).catch(e=>{
      if(this.serial===token){this.pause();this.onError();console.warn(e)}
    })
  }
}
