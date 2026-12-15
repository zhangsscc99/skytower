'use strict'
;(() => {
  const canvas=document.querySelector('canvas')
  const draw=Paint(canvas)
  let storage
  try { storage=localStorage } catch {}
  let g=Tower.create(new URLSearchParams(location.search).get('floor'))
  const ui={panel:null,best:Tower.records(storage),music:false,sound:true}
  let audio,previous,beat=0,nextBeat=0
  function unlock() {
    try {
      audio??=new AudioContext()
      if(audio.state==='suspended') audio.resume().catch(()=>{})
    } catch {}
  }
  function tone(hz,duration=.13,delay=0,volume=.048) {
    if(!audio)return
    const osc=audio.createOscillator(),gain=audio.createGain()
    const start=audio.currentTime+delay
    osc.type='triangle'
    osc.frequency.value=hz
    gain.gain.setValueAtTime(.0001,start)
    gain.gain.exponentialRampToValueAtTime(volume,start+.012)
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration)
    osc.connect(gain).connect(audio.destination)
    osc.start(start)
    osc.stop(start+duration)
  }
  function onImpact() {
    if(g.last.type==='miss')return
    if(!g.demo) {
      ui.best=Tower.records(storage,Math.max(g.floor,ui.best.floor),Math.max(g.people,ui.best.people))
    }
    if(ui.sound) {
      if(g.state==='collapse'){
        const rumble=[196,147,98,73,49]
        rumble.forEach((hz,i)=>tone(hz,.55,.32+i*.17,.08))
        return
      }
      const notes=g.last.type==='perfect'?[523,659,784,1047]:[293,440]
      notes.forEach((hz,i)=>tone(hz,.24,i*.071))
    }
  }
  function frame(now) {
    if(!ui.panel&&g.state!=='gameover') {
      let dt=Math.min(.1,(now-(previous??now))/1000)
      const was=g.last
      while(dt>0){
        const h=Math.min(1/120,dt)
        Tower.step(g,h)
        dt-=h
      }
      if(g.last!==was)onImpact()
      if(ui.music&&g.t>=nextBeat){
        const notes=[262,392,494,587,330,392,523,494,294,440,494,587,392,330,294,247]
        tone(notes[beat++%notes.length],.46,0,.026)
        nextBeat=g.t+.32
      }
      draw(g,ui)
    }
    previous=now
    requestAnimationFrame(frame)
  }
  function resize(){
    const width=Math.min(innerWidth,innerHeight*390/844)
    const dpr=Math.min(2,devicePixelRatio||1)
    canvas.width=Math.round(width*dpr)
    canvas.height=Math.round(width*844/390*dpr)
    canvas.style.width=width+'px'
    canvas.style.height=width*844/390+'px'
    draw(g,ui)
  }
  function panel(p) {
    ui.panel=p
    previous=null
    draw(g,ui)
  }
  function act(x,y,key=false) {
    const inside=(l,t,r,b)=>x>=l&&x<=r&&y>=t&&y<=b
    unlock()
    if(g.state==='gameover'||ui.panel) {
      if(key||inside(80,502,310,582)){
        if(g.state==='gameover'){
          g=Tower.create()
          nextBeat=0
        }
        panel(null)
      }else if(ui.panel==='pause'){
        if(inside(66,423,194,490)){
          ui.sound=!ui.sound
          if(ui.sound)tone(660)
        }
        if(inside(196,423,324,490))ui.music=!ui.music
        draw(g,ui)
      }
    } else if(inside(0,15,53,78)) panel('help')
    else if(inside(251,754,390,844)) panel('pause')
    else if(Tower.release(g)&&ui.sound) tone(392,.09)
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return
    e.preventDefault()
    const b=canvas.getBoundingClientRect()
    act((e.clientX-b.left)*390/b.width,(e.clientY-b.top)*844/b.height)
  })
  addEventListener('keydown',e=>{
    if(e.repeat)return
    if(e.code==='Space'||e.key==='Enter') {
      e.preventDefault()
      act(195,440,true)
    } else if(g.state!=='gameover'&&['Escape','p','P','?'].includes(e.key))
      panel(ui.panel?null:e.key==='?'?'help':'pause')
  })
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&!ui.panel&&g.state!=='gameover')panel('pause')
  })
  addEventListener('resize',resize)
  resize()
  document.fonts.ready.then(()=>draw(g,ui))
  requestAnimationFrame(frame)
  window.skyline=()=>({
    floor:g.floor,score:g.score,people:g.people,danger:g.danger,tilt:g.tilt,combo:g.combo,timer:g.timer,
    state:g.state,stage:Tower.stage(g.floor),blue:g.blue,purple:g.purple,
    hook:Tower.hook(g),roof:Tower.roof(g),last:g.last&&{...g.last},banner:g.banner,
    occupants:g.residents.length,panel:ui.panel,best:{...ui.best},sound:ui.sound,music:ui.music
  })
})()
