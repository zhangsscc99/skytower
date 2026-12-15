const test=require('node:test')
const assert=require('node:assert/strict')
const {create,hook,roof,step,release,classify,stage,speed,amplitude,records,smooth}=require('../game')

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
    assert.ok(Math.min(...positions)<195-27-amplitude(n))
    assert.ok(Math.max(...positions)>195+27+amplitude(n))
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

test('three failed attempts, frozen game over and a fresh round',()=>{
  const g=create()
  for(const left of [2,1,0]) {
    drop(g,307)
    assert.equal(g.state,'miss')
    run(g,1)
    assert.equal(g.lives,left)
    assert.equal(g.floor,0)
    assert.equal(g.people,0)
  }
  assert.equal(g.state,'over')
  assert.equal(release(g),false)
  const t=g.t
  run(g,3)
  assert.equal(g.t,t)
  assert.equal(create().lives,3)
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

test('100 floors without teleporting, using only the visible centers',()=>{
  const g=create()
  let normal=0,perfect=0
  for(let i=0;i<120*240&&g.floor<100;i++){
    if(g.state==='swing'&&Math.abs(roof(g).x-hook(g).x)<3)release(g)
    const prev=g.floor
    step(g,1/120)
    if(g.floor!==prev){
      if(g.last.type==='normal')normal++
      else perfect++
    }
    assert.ok(g.blocks.length<=10)
  }
  assert.equal(g.floor,100)
  assert.equal(g.lives,3)
  assert.ok(normal>0&&perfect>0)
  assert.equal(g.purple,1)
  console.log('simulation',g.t.toFixed(3),g.floor,g.people,normal,perfect)
})
