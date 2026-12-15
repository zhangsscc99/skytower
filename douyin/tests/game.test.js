import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'

const Tower=runInThisContext('(() => {' + readFileSync(new URL('../shared/game.js',import.meta.url),'utf8')+'\nreturn Tower})()')
const {create,hook,roof,step,release,classify,stage,speed,amplitude,sway,records,smooth}=Tower

function run(g,time){
  for(let i=0;i<Math.round(time*120);i++)step(g,1/120)
}
function drop(g,x){
  g.phase=Math.asin((x-195)/130)
  assert.ok(release(g))
  assert.equal(release(g),false)
  run(g,.4)
}

test('hook moves faster with altitude and covers every stable target',()=>{
  for(const n of [0,1,10,40,59,60,70,150,9999]) {
    if(n<80)assert.ok(speed(n+1)>speed(n))
    const g=create(n)
    g.phase=0
    step(g,.01)
    assert.ok(Math.abs((hook(g).x-195)/.01-130*speed(n))<.1)
    const positions=[]
    for(let i=0;i<800;i++){
      step(g,.01)
      positions.push(hook(g).x)
    }
    assert.ok(Math.min(...positions)<195-27-sway({...g,danger:100}))
    assert.ok(Math.max(...positions)>195+27+sway({...g,danger:100}))
  }
})

test('both edges include perfect at 10 and a safe half-width at 34',()=>{
  for(const sign of [-1,1]){
    assert.equal(classify(sign*10),'perfect')
    assert.equal(classify(sign*10.01),'normal')
    assert.equal(classify(sign*34),'normal')
    assert.equal(classify(sign*34.01),'miss')
  }
})

test('perfect placements reset the clock and grow score and population',()=>{
  const g=create()
  drop(g,195)
  assert.equal(g.people,4)
  assert.equal(g.score,20)
  assert.equal(g.combo,1)
  assert.equal(g.residents.length,2)
  assert.ok(g.timer>3.7&&g.timer<=4)
  run(g,.7)
  drop(g,195)
  assert.equal(g.people,9)
  assert.equal(g.score,45)
  assert.equal(g.combo,2)
  run(g,4)
  assert.equal(g.timer,0)
  assert.equal(g.combo,0)
  assert.equal(g.residents.length,0)
  drop(g,195)
  assert.equal(g.people,13)
})

test('offset is preserved after camera movement and shakes the tower',()=>{
  const g=create()
  drop(g,195)
  run(g,.6)
  drop(g,220)
  assert.equal(g.floor,2)
  assert.equal(g.people,6)
  assert.equal(g.score,30)
  assert.equal(g.timer,0)
  assert.ok(g.blocks[1].x < -24)
  assert.ok(roof(g).angle>.04)
  const before=roof(g).x
  run(g,.6)
  assert.ok(Math.abs(roof(g).x-before)>5)
  assert.equal(g.scroll,0)
})

test('no life counter and repeated misses never affect the tower',()=>{
  const g=create()
  assert.ok(!('lives' in g))
  assert.ok(!('LIVES' in Tower))
  drop(g,222)
  run(g,.7)
  const {floor,people,score,tilt,danger}=g
  assert.ok(danger>0)
  for(let i=0;i<40;i++){
    drop(g,i%2?65:325)
    assert.equal(g.state,'miss')
    assert.equal(g.last.count,0)
    assert.equal(g.kick,0)
    run(g,.8)
    assert.equal(g.state,'swing')
    assert.equal(g.fall,null)
    assert.deepEqual([g.floor,g.people,g.score,g.tilt,g.danger],[floor,people,score,tilt,danger])
  }
  drop(g,roof(g).x)
  assert.equal(g.floor,2)
  assert.equal(g.last.type,'perfect')
  console.log('40 misses',floor,people,danger.toFixed(2),'then',g.floor,g.last.type)
})

test('misses at high altitude and red danger never push the tower over',()=>{
  const g=create(60)
  for(let i=0;i<200&&g.danger<80;i++){
    drop(g,roof(g).x+18)
    run(g,.8)
  }
  assert.equal(g.state,'swing')
  assert.ok(g.danger>=80)
  const {floor,people,danger,tilt}=g
  for(let i=0;i<1000;i++){
    drop(g,i%2?65:325)
    assert.equal(g.state,'miss')
    run(g,.8)
    assert.equal(g.state,'swing')
  }
  assert.deepEqual([g.floor,g.people,g.danger,g.tilt],[floor,people,danger,tilt])
  console.log('1000 high misses',g.floor,g.people,g.danger.toFixed(2),g.state)
})

test('larger offsets add more danger, perfect hits straighten the tower',()=>{
  const small=create(),g=create()
  drop(small,207)
  drop(g,225)
  assert.ok(g.danger>small.danger)
  for(let i=0;i<3;i++){
    run(g,.7)
    drop(g,roof(g).x+27)
    assert.equal(g.last.type,'normal')
  }
  const peak=g.danger
  assert.ok(peak>50)
  while(g.danger>0){
    const {danger,tilt}=g
    run(g,1.5)
    drop(g,roof(g).x)
    assert.equal(g.last.type,'perfect')
    assert.equal(g.danger,Math.max(0,danger-14))
    assert.ok(Math.abs(g.tilt)<Math.abs(tilt))
  }
  assert.equal(Math.abs(g.tilt),0)
  assert.equal(sway(g),amplitude(g.floor))
  console.log('recovery',peak.toFixed(2),'to',g.danger,'in',g.combo,'perfect hits')
})

test('same-side offsets increase tilt and sway until collapse, then gameover',()=>{
  for(const sign of [-1,1]){
    const g=create(),storage={getItem(){return this.value},setItem(k,v){this.value=v}}
    for(let i=0;i<15;i++){
      const {danger,tilt}=g, before=sway(g)
      drop(g,roof(g).x+sign*26)
      assert.equal(g.last.type,'normal')
      assert.ok(g.danger>danger)
      assert.ok(sign*g.tilt>sign*tilt)
      assert.ok(sway(g)>before)
      if(g.state==='collapse')break
      run(g,1)
      assert.equal(g.state,'swing')
    }
    assert.equal(g.danger,100)
    assert.equal(g.state,'collapse')
    assert.equal(release(g),false)
    run(g,1)
    assert.equal(g.state,'collapse')
    run(g,1)
    assert.equal(g.state,'gameover')
    assert.equal(release(g),false)
    const t=g.t
    run(g,3)
    assert.equal(g.t,t)
    records(storage,g.floor,g.people)
    const fresh=create()
    assert.deepEqual([fresh.floor,fresh.people,fresh.danger,fresh.tilt,fresh.combo],[0,0,0,0,0])
    assert.deepEqual(records(storage,fresh.floor,fresh.people),{floor:g.floor,people:g.people})
    console.log('offset',sign*26,'collapse floor',g.floor,'people',g.people)
  }
})

test('same error costs more from the 60th placement',()=>{
  const a=create(58),b=create(59)
  drop(a,225)
  drop(b,225)
  assert.ok(Math.abs(a.last.dx-b.last.dx)<.2)
  assert.ok(b.danger>a.danger*1.75)
})

test('seeded random release times topple the tower in finite play',()=>{
  let seed=42
  const floors=[]
  for(let round=0;round<100;round++){
    const g=create()
    for(let attempt=0;attempt<1500&&g.state==='swing';attempt++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      run(g,seed/2**32*2.5)
      release(g)
      run(g,1.2)
    }
    assert.equal(g.state,'collapse')
    run(g,1.2)
    assert.equal(g.state,'gameover')
    floors.push(g.floor)
  }
  floors.sort((a,b)=>a-b)
  console.log('random',floors.length,'min',floors[0],'median',(floors[49]+floors[50])/2,'max',floors.at(-1))
})

test('50 and 60 are exact thresholds and direct entry uses settled palettes',()=>{
  assert.deepEqual([49,50,59,60,61].map(stage),['city','blue','blue','stars','stars'])
  for(const [n,k] of [[50,'blue'],[60,'purple']]){
    assert.equal(create(n)[k],1)
    const g=create(n-1)
    assert.equal(g[k],0)
    drop(g,195)
    assert.equal(g.floor,n)
    assert.ok(g.banner>2)
    let last=0
    for(let i=0;i<40;i++){
      const v=smooth(g[k])
      assert.ok(v>=last&&v-last<.15)
      last=v
      run(g,.05)
    }
    assert.equal(last,1)
  }
})
test('large jump at 60, monotone through 70, bounded later',()=>{
  assert.ok(amplitude(60)>2.5*amplitude(59))
  for(let n=60;n<70;n++)assert.ok(amplitude(n+1)>amplitude(n))
  assert.equal(amplitude(999),46)
  const span=n=>{
    const g=create(n),xs=[]
    for(let i=0;i<600;i++){run(g,1/120);xs.push(roof(g).x)}
    return Math.max(...xs)-Math.min(...xs)
  }
  assert.ok(span(60)>span(59)*2.5)
})
test('separate records survive reload, corrupt or inaccessible storage',()=>{
  const storage={getItem(){return this.value},setItem(k,v){this.value=v}}
  records(storage,12,31)
  records(storage,10,42)
  assert.deepEqual(records(storage),{floor:12,people:42})
  storage.value='bad'
  assert.deepEqual(records(storage),{floor:0,people:0})
  assert.deepEqual(records(null,9,10),{floor:9,people:10})
})

function track(lead){
  const g=create()
  let normal=0,perfect=0,previous=roof(g).x
  for(let i=0;i<120*240&&g.floor<100&&g.state!=='gameover';i++){
    const x=roof(g).x, target=x+lead*120*(x-previous)
    previous=x
    if(g.state==='swing'&&Math.abs(target-hook(g).x)<3)release(g)
    const prev=g.floor
    step(g,1/120)
    if(g.floor!==prev){
      if(g.last.type==='normal')normal++
      else perfect++
    }
    assert.ok(g.blocks.length<=10)
  }
  assert.ok(normal>0&&perfect>0)
  assert.equal(g.purple,1)
  console.log('tracking',lead,g.t.toFixed(3),g.floor,g.people,normal,perfect)
  return g
}

test('tracking current center risks collapse, anticipating sway can reach 100',()=>{
  const direct=track(0)
  assert.equal(direct.state,'gameover')
  assert.ok(direct.floor>=60)
  const ahead=track(.125)
  assert.equal(ahead.floor,100)
  assert.ok(ahead.danger<100)
})
