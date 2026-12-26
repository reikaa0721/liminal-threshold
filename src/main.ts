import {Radio} from './audio'
import {Visuals} from './art'
import {icon} from './icons'
import {stations,type Note} from './stations'

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const range=(id:string)=>$<HTMLInputElement>(id)
const act=(id:string,fn:()=>void)=>$(id).onclick=fn
const label=(id:string,name:string,title:string)=>{
  $(id).innerHTML=icon(name)
  $(id).title=title
  $(id).setAttribute('aria-label',title)
}
const on=(id:string,value:boolean)=>{
  $(id).classList.toggle('on',value)
  $(id).setAttribute('aria-pressed',String(value))
}
const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
const sky=$<HTMLCanvasElement>('sky')
const fx=new Visuals(sky,$('wave'))
const radio=new Radio()
const panel=$<HTMLDialogElement>('panel')
const main=document.querySelector('main')!
const defaultMix=[...radio.mix]
const defaults=()=>({
  id:0,volume:80,repeat:false,likes:stations.map(()=>false),
  mixes:stations.map(()=>[...defaultMix]),loops:stations.map(()=>[] as Note[])
})
let settings=defaults()
const key='nami.fm.1'
try{
  const v=JSON.parse(localStorage.getItem(key)||'null')
  if(v&&stations[v.id]&&v.volume>=0&&v.volume<=100&&[v.likes,v.mixes,v.loops].every(a=>Array.isArray(a)&&a.length===4)&&
    v.mixes.every((a:number[])=>a.length===4&&a.every(x=>x>=0&&x<=1))&&
    v.loops.every((a:Note[])=>Array.isArray(a)&&a.length<=100&&a.every(n=>n.x>=0&&n.x<=1&&n.y>=0&&n.y<=1&&n.t>=0))) settings=v
}catch{}
let notification=0
function tell(s:string){
  clearTimeout(notification)
  $('toast').textContent=s
  $('toast').classList.add('show')
  notification=window.setTimeout(()=>$('toast').classList.remove('show'),2400)
}
function save(){
  try{localStorage.setItem(key,JSON.stringify(settings))}catch{tell('本次更改仅在当前页面有效')}
}
for(const b of document.querySelectorAll<HTMLElement>('[data-icon]')){
  b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon!))
  b.title=b.getAttribute('aria-label')!
}
$('stations').innerHTML=stations.map((s,i)=>'<button title="'+s.name+'" aria-label="'+s.name+'"><img src="art/'+(i+1)+'t.webp" alt="">'+document.querySelector('.bars')!.outerHTML+'</button>').join('')
const thumbnails=Array.from($('stations').querySelectorAll('button'))
let timerEnd=0,muted=0,scrubbing=false
const current=()=>stations[radio.index]
function position(){
  const t=scrubbing?+range('seek').value:Math.min(current().length,radio.position)
  if(!scrubbing)range('seek').value=String(t)
  if($('elapsed').textContent!==clock(t))$('elapsed').textContent=clock(t)
  fx.progress(radio.index,t/current().length)
}
radio.onChange=()=>{
  const busy=radio.loading||radio.playing
  label('play',busy?'pause':'play',busy?'暂停':'播放')
  on('play',busy)
  $('play').classList.toggle('busy',radio.loading)
  main.classList.toggle('playing',radio.playing)
  position()
}
radio.onError=()=>{if(main.classList.contains('recording'))finish();tell('音频加载失败，请再次点播放重试')}
radio.onEnd=()=>{
  if(main.classList.contains('recording')){
    if(recordingAt!==null)recordingAt-=current().length
    radio.pause()
    radio.seek(0)
    radio.play()
  }else tune(settings.repeat?radio.index:radio.index+1,true)
}
radio.onNote=n=>fx.ring(n)
function updateLike(){
  const liked=settings.likes[radio.index]
  on('like',liked)
  label('like','heart',liked?'取消收藏':'收藏电台')
}
function tune(i:number,play=radio.playing||radio.loading,first=false){
  radio.pause()
  radio.index=settings.id=(i+4)%4
  scrubbing=false
  radio.seek(0)
  radio.mix=settings.mixes[radio.index]
  radio.notes=settings.loops[radio.index]
  radio.adjust()
  const s=current()
  $('title').textContent=s.name
  $('english').textContent=s.english
  $('freq').textContent=s.freq
  $('duration').textContent=clock(s.length)
  range('seek').max=String(s.length)
  thumbnails.forEach((b,k)=>{
    b.setAttribute('aria-current',String(k===radio.index))
    $('scenery').children[k].classList.toggle('active',k===radio.index)
  })
  if(!first&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    $('label').animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:520,easing:'ease-out'})
  }
  updateLike()
  on('record',!!radio.notes.length)
  position()
  if(!first)save()
  if(play)radio.play()
}
thumbnails.forEach((b,k)=>b.onclick=()=>{if(k!==radio.index)tune(k);else if(!radio.playing)radio.play()})
act('prev',()=>tune(radio.index-1))
act('next',()=>tune(radio.index+1))
act('play',()=>radio.loading||radio.playing?radio.pause():radio.play())
act('like',()=>{
  settings.likes[radio.index]=!settings.likes[radio.index]
  updateLike()
  tell(settings.likes[radio.index]?'已收藏「'+current().name+'」':'已取消收藏')
  save()
})
function repeat(){
  on('repeat',settings.repeat)
  label('repeat',settings.repeat?'one':'repeat',settings.repeat?'单曲循环':'顺序循环')
}
act('repeat',()=>{settings.repeat=!settings.repeat;repeat();save();tell($('repeat').title)})
range('seek').oninput=()=>{scrubbing=true;position()}
range('seek').onchange=()=>{
  scrubbing=false
  radio.seek(Math.min(current().length-.08,+range('seek').value))
  position()
}
range('seek').onpointercancel=()=>{scrubbing=false}
function volume(n:number){
  settings.volume=n
  radio.level=n/100
  radio.adjust()
  range('volume').value=String(n)
  range('volume').style.setProperty('--v',n+'%')
  label('mute',n?'sound':'muted',n?'静音':'恢复声音')
}
range('volume').oninput=()=>{volume(+range('volume').value);save()}
act('mute',()=>{const old=settings.volume;volume(old?0:muted||80);muted=old;save()})
act('expand',()=>{main.classList.add('immersive');$('exit').focus()})
act('exit',()=>{main.classList.remove('immersive');$('expand').focus()})
function open(title:string,html:string){
  panel.querySelector('h2')!.textContent=title
  $('content').innerHTML=html
  panel.showModal()
}
panel.setAttribute('aria-labelledby','heading')
panel.querySelector('h2')!.id='heading'
act('close',()=>panel.close())
panel.onclick=e=>{if(e.target===panel){
  const r=panel.getBoundingClientRect()
  if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)panel.close()
}}
act('list',()=>{
  open('电台列表',stations.map((s,i)=>'<button class="station '+(i===radio.index?'on':'')+'" id="s'+i+'"><img src="art/'+(i+1)+'t.webp" alt=""><span><b>'+s.name+'</b><small>FM '+s.freq+' · '+s.bpm+' BPM</small></span>'+(settings.likes[i]?icon('heart'):'')+'</button>').join('')+'<div class="rule"></div><p>'+current().about+'</p><p>滑过风景即兴弹奏，或用键盘 A 到 L 键。空格播放，方向键切台。</p>')
  stations.forEach((_,i)=>act('s'+i,()=>{panel.close();if(i!==radio.index)tune(i,true);else radio.play()}))
})
act('mixer',()=>{
  const names=['音乐',...current().layers,'总音量']
  open('环境混音',names.map((s,i)=>(i===4?'<div class="rule"></div>':'')+'<label>'+s+'<input aria-label="'+s+'" type="range" id="v'+i+'"><output id="o'+i+'"></output></label>').join('')+'<button id="reset">恢复默认混音</button>')
  function redraw(){
    names.forEach((_,i)=>{
      const v=i===4?settings.volume:Math.round(radio.mix[i]*100)
      range('v'+i).value=String(v)
      range('v'+i).style.setProperty('--v',v+'%')
      $('o'+i).textContent=v+'%'
    })
  }
  names.forEach((_,i)=>range('v'+i).oninput=()=>{
    const v=+range('v'+i).value
    if(i===4)volume(v)
    else radio.mix[i]=v/100
    radio.adjust()
    if(!radio.playing)radio.play()
    redraw();save()
  })
  act('reset',()=>{radio.mix=settings.mixes[radio.index]=[...defaultMix];volume(80);redraw();save()})
  redraw()
})
function timer(){
  if(timerEnd&&Date.now()>=timerEnd){
    timerEnd=0
    if(main.classList.contains('recording'))finish()
    radio.pause()
    tell('定时结束，晚安')
  }
  const remain=timerEnd?clock(Math.ceil((timerEnd-Date.now())/1000)):''
  $('timer').innerHTML=icon('moon')+remain
  on('timer',!!timerEnd)
}
act('timer',()=>{
  const minutes=[10,20,30,45,60,0]
  open('定时关闭',minutes.map(m=>'<button id="m'+m+'">'+(m?m+' 分钟':'不定时')+(!m&&!timerEnd?icon('check'):'')+'</button>').join(''))
  minutes.forEach(m=>act('m'+m,()=>{
    timerEnd=m?Date.now()+60000*m:0
    panel.close();timer();tell(m?m+' 分钟后暂停播放':'已取消定时')
  }))
})
setInterval(()=>{if(timerEnd)timer()},500)

// A two-bar loop, saved as normalized points and phase in score seconds.
let recordingAt:number|null=null
let take:Note[]=[]
let waiting=false
function loopUI(){
  const rec=recordingAt!==null
  $('hint').textContent=rec?'录制中 · 滑过风景':waiting?'滑动开始录制两小节':radio.notes.length?'循环播放中 · 点红键重录':'点红键录制两小节'
  $('clear').hidden=rec||waiting||!radio.notes.length
  $('capture').hidden=rec||waiting
  $('measure').style.width='0'
  on('record',!!radio.notes.length)
}
act('record',()=>{
  main.classList.add('recording')
  $('looper').hidden=false
  radio.play();loopUI();$('capture').focus()
})
act('capture',()=>{waiting=true;loopUI()})
function commit(notes:Note[]){
  settings.loops[radio.index]=notes;radio.setNotes(notes);save();loopUI()
}
act('clear',()=>commit([]))
function finish(){
  if(recordingAt!==null||waiting){
    recordingAt=null;waiting=false
    commit(settings.loops[radio.index]);tell('录制已取消')
  }
  main.classList.remove('recording')
  $('looper').hidden=true
  $('record').focus()
}
act('finish',finish)
let streak=0,prior=-1,stamp=0
function touch(x:number,y:number){
  const t=radio.position
  const k=Math.min(14,Math.floor(x*15))
  const now=performance.now()
  streak=(k===prior+1&&now-stamp<850)?streak+1:1
  stamp=now;prior=k
  if(streak===7)fx.shower(now)
  const note={x,y,t:t%radio.period}
  radio.pluck(x,y)
  fx.ring(note)
  if(waiting&&radio.playing){
    waiting=false;recordingAt=t;take=[]
    radio.setNotes([]);loopUI()
  }
  if(recordingAt!==null&&take.length<100)take.push(note)
}
function checkLoop(){
  if(recordingAt===null)return
  const phase=(radio.position-recordingAt)/radio.period
  $('measure').style.width=100*phase+'%'
  if(phase>=1){
    recordingAt=null;commit(take)
    tell(settings.loops.every(n=>n.length)?'四幅风景都记住了你的旋律 ✦':'旋律已保存至「'+current().name+'」')
  }
}
let lastKey=-1,lastTime=0
function point(e:PointerEvent,down=false){
  const x=Math.min(1,Math.max(0,e.clientX/innerWidth)),y=Math.min(1,Math.max(0,e.clientY/innerHeight))
  const k=Math.floor(x*15)
  if(!down&&(lastKey===k||performance.now()-lastTime<52))return
  lastKey=k;lastTime=performance.now();touch(x,y)
}
sky.onpointerdown=e=>{sky.setPointerCapture(e.pointerId);point(e,true)}
sky.onpointermove=e=>{if(sky.hasPointerCapture(e.pointerId))point(e)}
window.addEventListener('keydown',e=>{
  if(panel.open||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLInputElement)return
  if(e.key==='Escape'){
    if(main.classList.contains('recording'))finish()
    else if(main.classList.contains('immersive'))$('exit').click()
  }
  const k='asdfghjkl'.indexOf(e.key.toLowerCase())
  if(k>=0&&!e.repeat)touch((k+3.5)/15,.5)
  if(main.classList.contains('recording'))return
  if(e.key==='ArrowLeft')$('prev').click()
  if(e.key==='ArrowRight')$('next').click()
  if(e.code==='Space'&&!e.repeat&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();$('play').click()}
})
setInterval(()=>{radio.tick();checkLoop();if(!document.hidden&&radio.playing&&!scrubbing)position()},40)
function frame(now:number){
  fx.frame(radio.index,now)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
new ResizeObserver(()=>position()).observe($('wave'))
volume(settings.volume)
repeat()
tune(settings.id,false,true)
