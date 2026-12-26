import peaks from './peaks.json'
import type {Note} from './stations'

const tau=Math.PI*2
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const particles=Array.from({length:150},()=>[Math.random(),Math.random(),Math.random(),Math.random()])
function scale(can:HTMLCanvasElement){
  const ratio=Math.min(2,devicePixelRatio)
  can.width=can.clientWidth*ratio
  can.height=can.clientHeight*ratio
  can.getContext('2d')!.setTransform(ratio,0,0,ratio,0,0)
}
export class Visuals {
  private ctx:CanvasRenderingContext2D
  private audio:CanvasRenderingContext2D
  private rings:Note[]=[]
  private w=0
  private h=0
  private last=0
  private lastWave=-1
  private lastStation=-1
  private fps=60
  private slow=0
  private offsetX=0
  private offsetY=0
  private artW=0
  private artH=0
  constructor(readonly sky:HTMLCanvasElement,readonly wave:HTMLCanvasElement){
    this.ctx=sky.getContext('2d')!
    this.audio=wave.getContext('2d')!
    const resize=()=>{
      scale(sky);scale(wave)
      this.w=sky.clientWidth;this.h=sky.clientHeight
      const ratio=this.w<=this.h?9/16:16/9
      this.artW=Math.max(this.w,this.h*ratio);this.artH=this.artW/ratio
      this.offsetX=(this.w-this.artW)*(this.w<=this.h?.5:.64)
      this.offsetY=(this.h-this.artH)*(this.w<=this.h?.47:.56)
      this.lastWave=-1
    }
    resize()
    new ResizeObserver(resize).observe(sky)
    new ResizeObserver(resize).observe(wave)
  }
  progress(id:number,part:number){
    const w=this.wave.clientWidth,h=this.wave.clientHeight
    const x=Math.round(part*w)
    if(this.lastWave===x&&this.lastStation===id)return
    this.lastWave=x;this.lastStation=id
    const c=this.audio
    c.clearRect(0,0,w,h)
    const n=Math.floor(w/(w<320?4:5))
    c.lineWidth=w<320?2:2.5;c.lineCap='round'
    for(let i=0;i<n;i++){
      const xx=(i+.5)*w/n
      c.strokeStyle=xx<=x?'#ffdf60':'rgba(255,255,255,.7)'
      const dy=1+Math.pow(peaks[id][Math.floor(i*256/n)]*.01,1.45)*h*.42
      c.beginPath();c.moveTo(xx,h/2-dy);c.lineTo(xx,h/2+dy);c.stroke()
    }
  }
  ring(note:Note){this.rings.push({...note,t:performance.now()})}
  private starTime=-5000
  shower(t:number){this.starTime=t}
  frame(id:number,now:number){
    const c=this.ctx,w=this.w,h=this.h,t=now*.001
    const dt=now-this.last
    if(dt<1000/this.fps-1)return
    if(dt>28&&dt<200&&this.slow++>35)this.fps=30
    this.last=now
    c.clearRect(0,0,w,h)
    c.fillStyle=c.strokeStyle='#fff'
    if(!motion.matches){
      if(id===0){
        // A loose flock follows a shallow rising arc across the blue sky.
        for(let j=0;j<5;j++){
          const u=(t*.009+.42)%1.35-.11+j*.032
          const x=u*w,y=(.174+.032*Math.sin(j*1.8)+.075*Math.sin(u*8+1))*h
          const d=(j%3+2)*Math.min(3,w/390)
          const lift=d*(.4+.32*Math.sin(t*2+j))
          c.beginPath();c.moveTo(x-d*1.4,y-lift)
          c.quadraticCurveTo(x-d*.5,y-lift*.93,x,y)
          c.quadraticCurveTo(x+d*.72,y-lift*1.6,x+d*1.4,y-lift*1.1)
          c.quadraticCurveTo(x+d*.48,y-lift*.78,x,y+d*.24)
          c.quadraticCurveTo(x-d*.65,y-lift*.74,x-d*1.4,y-lift)
          c.fill()
        }
        particles.forEach(([a,b,r,p])=>{
          const x=this.offsetX+this.artW*(w<=h?.02+.39*a:.09+.41*a)
          const y=this.offsetY+this.artH*(w<=h?.617+.053*b:.672+.10*b)
          if(x<0||x>w)return
          const v=Math.max(0,Math.sin(t*(2+p*3)+a*300))**8
          c.globalAlpha=v;c.fillRect(x,y,3+8*r,1.6)
          if(r>.78)c.fillRect(x+4,y-4*v,1.5,9*v)
        })
      }
      if(id===3){
        const f=(t%13)/1.28
        if(f<1){
          const x=w*(.76-.5*f),y=h*(.07+.27*f)
          const g=c.createLinearGradient(x,y,x+w*.13,y-h*.07)
          g.addColorStop(0,'#fff');g.addColorStop(1,'#ffffff00')
          c.globalAlpha=Math.sin(f*Math.PI);c.strokeStyle=g;c.lineWidth=2
          c.beginPath();c.moveTo(x,y);c.lineTo(x+w*.13,y-h*.07);c.stroke()
        }
      }
      if(id===2){
        c.lineWidth=1.2
        particles.forEach(([a,b,r,p])=>{
          const x=(a*w-t*84%w+w)%w,y=((b+t*(1+r))%1)*h
          c.globalAlpha=.08+.23*p;c.beginPath()
          c.moveTo(x,y);c.lineTo(x-2,y+10+16*r);c.stroke()
        })
      }else{
        const num=id===0?17:id===1?58:100
        for(let i=0;i<num;i++){
          const [a,b,r,p]=particles[i]
          const x=(w*a+t*(9+15*p))%w,y=h*(b+.026*Math.sin(t+r*109))
          c.globalAlpha=Math.max(0,Math.sin(t*1.36+p*64))*.86
          c.fillStyle=id===0?'white':'#ffe484'
          if(id===3){c.shadowColor='#ffd433';c.shadowBlur=8}
          c.beginPath();c.arc(x,y,.5+r*1.7,0,tau);c.fill()
        }
        c.shadowBlur=0
      }
    }
    if(!motion.matches&&now-this.starTime<4500){
      c.lineWidth=1.7
      for(const [a,b,r] of particles.slice(0,35)){
        const v=(now-this.starTime-2600*a)/1500
        if(v<0||v>1)continue
        const x=(b*1.35-v*.45)*w,y=(.05+.6*r+.23*v)*h
        const g=c.createLinearGradient(x,y,x+w*.08,y-h*.04)
        g.addColorStop(0,'#fff');g.addColorStop(.35,'#ffdf65');g.addColorStop(1,'#ffed9f00')
        c.strokeStyle=g;c.globalAlpha=Math.sin(v*Math.PI)
        c.beginPath();c.moveTo(x,y);c.lineTo(x+w*.08,y-h*.04);c.stroke()
        c.fillStyle='#fff';c.beginPath();c.arc(x,y,2,0,tau);c.fill()
      }
    }
    this.rings=this.rings.filter(n=>now-n.t<1200)
    c.strokeStyle=c.fillStyle='white'
    for(const n of this.rings){
      const u=(now-n.t)/1200,x=n.x*w,y=n.y*h
      c.globalAlpha=1-u;c.lineWidth=2-u
      c.beginPath();c.arc(x,y,motion.matches?8:6+Math.sqrt(u)*58,0,tau);c.stroke()
      if(!motion.matches)for(let i=0;i<9;i++){
        const a=i*2.4,d=(24+i*8)*u**.62
        c.beginPath();c.arc(x+Math.cos(a)*d,y+Math.sin(a)*d-u*27,2.9-u*2,0,tau);c.fill()
      }
    }
    c.globalAlpha=1
  }
}
