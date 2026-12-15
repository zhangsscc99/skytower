'use strict'
const Tower = (() => {
  const WIDTH = 68, HEIGHT = 73, PERFECT = 10, WINDOW = 4
  const SETTLE = .41, COLLAPSE = 1.35
  const clamp = (x, a=0, b=1) => Math.min(b, Math.max(a, x))
  const smooth = t => clamp(t)**2 * (3 - 2 * clamp(t))
  const speed = n => Math.min(2.85, 1.22 + .020 * n)
  const amplitude = n => n < 60 ? .20 * n : Math.min(46, 32 + (n-60)*.58)
  const stage = n => n >= 60 ? 'stars' : n >= 50 ? 'blue' : 'city'
  const classify = dx => Math.abs(dx) <= PERFECT ? 'perfect' :
    Math.abs(dx) <= WIDTH/2 ? 'normal' : 'miss'
  const key = 'skyline.records.v1'
  function records(storage, floor=0, people=0) {
    let data
    try { data = JSON.parse(storage.getItem(key)) } catch {}
    const valid = v => Number.isSafeInteger(v) && v > 0 ? v : 0
    const best = {floor:Math.max(floor, valid(data?.floor)), people:Math.max(people, valid(data?.people))}
    try { if (floor || people) storage.setItem(key, JSON.stringify(best)) } catch {}
    return best
  }
  function create(floor=0) {
    floor = clamp(Math.floor(Number(floor)) || 0, 0, 9999)
    return {
      floor, people:floor*4, score:floor*10, danger:0, t:0, phase:.58, state:'swing',
      combo:0, timer:0, tilt:0, kick:0, bias:0, scroll:0, pan:0,
      blocks:Array.from({length:Math.min(floor+1,10)},(_,i)=>({x:0,n:floor-i})),
      skyTime:0,blue:floor>=50?1:0, purple:floor>=60?1:0,
      banner:floor===50||floor===60?2.3:0, age:10, last:null, fall:null,
      residents:floor?[{side:-1,born:-.28,n:floor},{side:1,born:-.07,n:floor}]:[], demo:floor>0
    }
  }
  function hook(g) {
    const x = 130*Math.sin(g.phase)
    const y=377 + 8*Math.sin(g.t*.92) - x*x/740
    return {x:195+x, y, angle:-Math.atan2(x,y)}
  }
  function sway(g) {
    return amplitude(g.floor) + g.danger * (.1 + .001 * Math.min(60,g.floor))
  }
  function roof(g) {
    const a = sway(g), wave = Math.sin(g.t*(g.floor>=60?2.06:1.58))
    const impulse = g.kick * Math.sin(g.age*12) * Math.exp(-g.age*3.3)
    return {x:195+g.bias+g.pan+wave*a+impulse, y:512+g.scroll,
      angle:g.tilt + wave*a*.0032 + impulse*.004}
  }
  function release(g) {
    if (g.state!=='swing') return false
    g.state='drop'
    g.fall={...hook(g),vy:0,elapsed:0}
    return true
  }
  // Opposing offsets can balance the lean, but both weaken the stack.
  function balance(g, shift) {
    if (!shift) {
      const repaired=Math.max(0,g.danger-14)
      g.tilt=repaired ? g.tilt*repaired/g.danger : 0
      g.danger=repaired
      return
    }
    const offset=(Math.abs(shift)-PERFECT)/(WIDTH/2-PERFECT)
    const height=(1+.005*Math.min(g.floor,60))*(g.floor>=60?1.8:1)
    const load=22*offset*height
    g.danger=Math.min(100,g.danger+load)
    g.tilt=clamp(g.tilt+Math.sign(shift)*load*.0016,-.16,.16)
  }
  function land(g, dx) {
    const type = classify(dx)
    g.age=0
    g.last={type, dx, count:0}
    if (type==='miss') {
      g.kick=0 // Resetting age must not replay the previous impact.
      g.combo=g.timer=0
      g.state='miss'
      g.fall.dir=Math.sign(dx)
      return
    }
    const perfect = type==='perfect'
    if (perfect) {
      g.combo++
      g.timer=WINDOW
    } else g.combo=g.timer=0
    const count=perfect ? 4+Math.min(6,g.combo-1) : Math.abs(dx)<22 ? 3 : 2
    g.last.count=count
    g.people+=count
    g.score+=perfect ? 20+5*(g.combo-1) : 10
    g.floor++
    if (g.floor===50||g.floor===60) {g.banner=2.3;g.skyTime=0}
    // Store each visible layer relative to the newest roof. Recenter the camera
    // without erasing the actual offsets between neighboring floors.
    const shift=perfect ? 0 : dx
    for (const b of g.blocks) b.x-=shift
    g.blocks.unshift({x:0,n:g.floor})
    g.blocks.length=Math.min(10,g.blocks.length)
    g.pan=shift+g.bias
    g.bias=clamp(g.pan*.48,-27,27)
    g.pan-=g.bias
    g.scroll=HEIGHT
    g.kick=shift*.72
    balance(g,shift)
    g.state=g.danger>=100?'collapse':'settle'
    g.fall=null
    for(let i=0;i<2;i++) g.residents.push({side:i?1:-1,born:g.t+i*.14,n:g.floor})
  }
  function step(g, dt) {
    if(g.state==='gameover') return
    g.t+=dt
    g.skyTime+=dt
    g.age+=dt
    g.phase+=dt*speed(g.floor)
    g.timer=Math.max(0,g.timer-dt)
    if(!g.timer) g.combo=0
    g.banner=Math.max(0,g.banner-dt)
    if(g.floor>=50) g.blue=clamp(g.blue+dt/1.35)
    if(g.floor>=60) g.purple=clamp(g.purple+dt/1.8)
    g.residents=g.residents.filter(r=>g.t-r.born<2.4)
    if(g.state==='drop') {
      const f=g.fall
      f.elapsed+=dt
      f.vy+=2450*dt
      f.y+=f.vy*dt
      f.angle*=Math.exp(-9*dt)
      const goal=roof(g)
      if(f.y+HEIGHT/2>=goal.y) {
        f.y=goal.y-HEIGHT/2
        land(g,f.x-goal.x)
      }
    } else if(g.state==='miss') {
      const f=g.fall
      f.x+=f.dir*245*dt
      f.angle+=f.dir*dt*5
      f.y+=dt*(250+1400*g.age)
      if(g.age>=.72) {
        g.fall=null
        g.state='swing'
      }
    } else if(g.state==='settle'||g.state==='collapse') {
      const progress=smooth(g.age/SETTLE)
      g.scroll=HEIGHT*(1-progress)
      g.pan*=Math.exp(-dt*12)
      if(g.age>=SETTLE) {
        g.pan=0
        if(g.state==='settle') g.state='swing'
        else if(g.age>=SETTLE+COLLAPSE) g.state='gameover'
      }
    }
  }
  return {WIDTH,HEIGHT,WINDOW,SETTLE,COLLAPSE,PERFECT,clamp,smooth,speed,amplitude,sway,stage,classify,create,hook,roof,release,step,records}
})()
if(typeof module!=='undefined') module.exports=Tower
