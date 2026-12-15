import {test,expect} from '@playwright/test'
const publicRoot='https:'+'//openfolio.uk/skytower-dy/'
const localRoot='http:'+'//127.0.0.1:4311/'
const state=p=>p.evaluate(()=>skyline())
const pixel=(page,x=12,y=98)=>page.evaluate(([x,y])=>{
  const c=document.querySelector('canvas')
  return [...c.getContext('2d').getImageData(x*c.width/390,y*c.height/844,1,1).data]
},[x,y])

let errors
test.beforeEach(async({page})=>{
  errors=[]
  // Keep the public origin and subpath in Chromium, serving only local files.
  await page.route(publicRoot+'**', async route=>{
    const local=route.request().url().replace(publicRoot,localRoot)
    await route.fulfill({response:await route.fetch({url:local})})
  })
  page.on('request',r=>{
    const url=new URL(r.url())
    if(!url.href.startsWith(localRoot)&&!url.href.startsWith(publicRoot)&&!['file:','data:'].includes(url.protocol))
      errors.push('external request '+url)
  })
  // Observe the actual text drawn on the HUD, including its offscreen cache.
  await page.addInitScript(()=>{
    window.labels=new Set()
    const ctx=CanvasRenderingContext2D.prototype,draw=ctx.fillText
    ctx.fillText=function(text,...args){
      labels.add(text)
      return draw.call(this,text,...args)
    }
  })
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(async({page})=>{
  expect(errors).toEqual([])
  expect(await page.evaluate(()=>[...labels].join(' '))).not.toMatch(/命|次数|掉落三次|[−-]1/)
})

async function openDetail(page, route='/?scene=detail') {
  await page.goto(route)
  await page.waitForFunction(()=>window.skyline?.()?.scene==='detail' && window.labels.has('危险'))
}

async function pixels(page) {
  const stats=await page.evaluate(()=>{
    const c=document.querySelector('canvas')
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let lit=0
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]&&data[i]+data[i+1]+data[i+2]>18&&data[i]+data[i+1]+data[i+2]<760)lit++
    }
    return {size:[c.clientWidth,c.clientHeight,c.width,c.height],ratio:lit*4/data.length}
  })
  console.log('canvas',stats)
  expect(stats.size).toEqual([390,844,780,1688])
  expect(stats.ratio).toBeGreaterThan(.95)
}

test('bare URLs wait for the host on both public and loopback origins',async({page})=>{
  for(const url of [publicRoot, '/']){
    await page.goto(url)
    await page.waitForFunction(()=>labels.has('楼'))
    await pixels(page)
    expect(await page.evaluate(()=>typeof window.skyline)).toBe('undefined')
    expect(await page.evaluate(()=>labels.has('开始盖楼'))).toBe(false)
    await observeHostGame(page)
    await page.touchscreen.tap(195,737)
    await page.mouse.click(195,420)
    await page.waitForTimeout(350)
    expect(await page.evaluate(()=>window.hostGame)).toBeUndefined()
  }
})

test('public detail previews accept both touch and mouse releases',async({page})=>{
  await stepFrames(page)
  for(const [suffix,floor] of [['?scene=detail',0],['#detail',0],['?floor=60',60]]){
    const g=await openStepped(page,publicRoot+suffix)
    expect(await page.evaluate(()=>location.hostname)).toBe('openfolio.uk')
    expect(g).toMatchObject({scene:'detail',floor,state:'swing',panel:null})
    await page.touchscreen.tap(195,540)
    expect((await state(page)).state).toBe('drop')
    await page.evaluate(()=>until(g=>g.state==='swing'))
    await page.mouse.click(195,540)
    expect((await state(page)).state).toBe('drop')
  }
})

async function openStepped(page, route='/?scene=detail') {
  await page.goto(route)
  await page.waitForFunction(()=>window.hasFrame(),null,{polling:25})
  return page.evaluate(()=>until(()=>true))
}

test('ten real taps, combo, residents and local best',async({page})=>{
  await stepFrames(page)
  await openStepped(page)
  await pixels(page)
  // The windows start empty and light up with the combo.
  expect((await pixel(page,84,731))[0]).toBeLessThan(120)
  let perfect=0
  for(let n=1;n<=10;n++){
    await page.evaluate(()=>until(g=>g.state==='swing'&&Math.abs(g.hook.x-g.roof.x)<6,50))
    await page.touchscreen.tap(193,657)
    const g=await page.evaluate(()=>until(g=>g.state!=='drop'))
    expect(g.floor).toBe(n)
    expect(g.occupants).toBeGreaterThan(0)
    if(g.last.type==='perfect'){
      perfect++
      expect(g.timer).toBeGreaterThan(0)
      expect(g.combo).toBeGreaterThanOrEqual(1)
      expect((await pixel(page,84,731-24*(Math.min(3,g.combo)-1)))[0]).toBeGreaterThan(210)
      const [r,green,b]=await pixel(page,134,48)
      expect(r>220&&green>190&&b<180).toBeTruthy()
    }
  }
  const g=await state(page)
  console.log('tap',g.floor,g.people,'perfect',perfect)
  expect(perfect).toBeGreaterThan(0)
  await openStepped(page)
  expect((await state(page)).best).toEqual({floor:10,people:g.people})
})
test('miss, keep building, topple on offsets and restart immediately',async({page})=>{
  await stepFrames(page)
  await openStepped(page)
  expect(await state(page)).not.toHaveProperty('lives')
  expect(await page.evaluate(()=>[...labels])).toEqual(expect.arrayContaining(['危险','%']))
  for(let i=0;i<20;i++){
    await page.evaluate(()=>until(g=>g.state==='swing'&&Math.abs(g.hook.x-195)>86,100))
    await page.mouse.click(155,580)
    await page.evaluate(()=>{
      until(g=>g.state==='miss',100)
      until(g=>g.state==='swing',100)
    })
    expect(await state(page)).toMatchObject({floor:0,danger:0,people:0})
  }
  console.log('20 misses', (await state(page)).state)
  for(let i=0;i<25;i++){
    await page.evaluate(()=>until(g=>{
      const dx=Math.abs(g.hook.x-g.roof.x)
      return g.state==='swing'&&dx>=23&&dx<=30
    },30))
    await page.mouse.click(155,580)
    await page.evaluate(()=>until(g=>['settle','miss','collapse'].includes(g.state)))
    if((await state(page)).state==='collapse')break
  }
  const fallen=await state(page)
  expect(fallen).toMatchObject({state:'collapse',danger:100})
  expect(fallen.floor).toBeGreaterThan(0)
  expect(fallen.best).toEqual({floor:fallen.floor,people:fallen.people})
  const midway=await page.evaluate(()=>{
    for(let i=0;i<17;i++)until(()=>true,50)
    return skyline().state
  })
  expect(midway).toBe('collapse')
  await page.evaluate(()=>{
    until(g=>g.state==='gameover')
    window.requestAnimationFrame=window.nativeFrame
  })
  expect(await page.evaluate(()=>[...labels])).toEqual(expect.arrayContaining([
    '塔倒了！','建造层数','入住人数','最高层数','最多住户','重新盖楼'
  ]))
  console.log('collapse',fallen.floor,fallen.people)
  await page.evaluate(()=>{
    window.restartPaint=new Promise(resolve=>{
      addEventListener('pointerdown',e=>{
        const start=e.timeStamp
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          resolve({elapsed:performance.now()-start,state:skyline().state})
        }))
      },{capture:true,once:true})
    })
  })
  const start=performance.now()
  await page.touchscreen.tap(195,540)
  const {elapsed,state:after}=await page.evaluate(()=>restartPaint)
  console.log('restart ms',elapsed.toFixed(1),'round trip',(performance.now()-start).toFixed(1))
  expect(after).toBe('swing')
  expect(elapsed).toBeLessThan(300)
  expect(await state(page)).toMatchObject({danger:0,tilt:0,people:0,floor:0,score:0,combo:0,timer:0,last:null,best:fallen.best})
})
// Step the placement scenarios on the actual RAF loop with fixed timestamps.
// This controls timing only. Every release still needs a browser input event.
// Restore native RAF at gameover, before measuring wall-clock restart latency.
async function stepFrames(page) {
  await page.addInitScript(()=>{
    window.nativeFrame=window.requestAnimationFrame
    let next, now=0
    window.requestAnimationFrame=fn=>{ next=fn; return 1 }
    window.until=(match,step=40)=>{
      for(let i=0;i<200;i++){
        next(now+=step)
        const g=skyline()
        if(match(g))return g
      }
      throw new Error('Expected frame never appeared')
    }
    window.hasFrame=()=>!!next
  })
}

test('city, airplane and starlight canvas samples',async({page})=>{
  await stepFrames(page)
  for(const [floor,stage] of [[49,'city'],[50,'blue'],[55,'blue'],[59,'blue'],[60,'stars']]){
    const g=await openStepped(page,'/?floor='+floor)
    expect(g).toMatchObject({stage,floor})
    if([50,60].includes(floor)){
      expect(g.banner).toBeGreaterThan(0)
      expect(await page.evaluate(()=>[...labels])).toContain(floor+'层')
    }
    const rgba=await pixel(page)
    const [r,green,b,a]=rgba
    console.log('floor',floor,stage,rgba.join(','))
    expect(a).toBe(255)
    if(floor===49)expect(r>27&&green>32&&b>72).toBeTruthy()
    else if(floor<60)expect(r<14&&green<26&&b>=30&&b<60).toBeTruthy()
    else expect(r>=34&&green<28&&b>40&&b<69).toBeTruthy()
    if(floor===49||floor===59){
      const key=floor===49?'blue':'purple'
      expect(g[key]).toBe(0)
      await page.evaluate(()=>until(g=>Math.abs(g.hook.x-g.roof.x)<6,25))
      await page.touchscreen.tap(193,657)
      const samples=await page.evaluate(k=>{
        const values=[]
        const first=until(g=>g.state!=='drop')
        until(g=>{ values.push(g[k]); return g[k]===1 })
        return {first,values}
      },key)
      expect(samples.first.floor).toBe(floor+1)
      expect(samples.first.banner).toBeGreaterThan(0)
      expect(samples.first[key]).toBeLessThan(.1)
      expect(samples.values.length).toBeGreaterThan(30)
      let previous=samples.first[key]
      for(const value of samples.values){
        expect(value).toBeGreaterThan(previous)
        expect(value-previous).toBeLessThan(.04)
        previous=value
      }
      expect(previous).toBe(1)
      console.log('transition',floor+1,samples.values.length,'frames')
      expect(await page.evaluate(()=>[...labels])).toContain((floor+1)+'层')
      expect((await state(page)).best).toEqual({floor:0,people:0})
    }
  }
})
test('hash entry, help, pause controls and resume',async({page})=>{
  await openDetail(page,'/#detail')
  await page.mouse.click(26,48)
  expect((await state(page)).panel).toBe('help')
  await page.waitForFunction(()=>[...labels].join(' ').includes('塔倒了才结束'))
  await page.mouse.click(200,539)
  await page.mouse.click(308,799)
  await page.mouse.click(110,452)
  await page.mouse.click(249,451)
  expect(await state(page)).toMatchObject({panel:'pause',sound:false,music:true})
  await page.touchscreen.tap(195,540)
  await page.evaluate(()=>addEventListener('pointerdown',()=>{window.onRelease=skyline().state},{once:true}))
  await page.touchscreen.tap(180,540)
  expect(await page.evaluate(()=>window.onRelease)).toBe('drop')
})
for (const scene of ['feed','detail']) test('five second main thread budget '+scene,async({page})=>{
  if (scene==='detail') await openDetail(page)
  else {
    await page.goto('/')
    await page.waitForFunction(()=>window.labels.has('楼'))
  }
  const session=await page.context().newCDPSession(page)
  await session.send('Performance.enable')
  const measure=async()=>(await session.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value
  const before=await measure()
  await page.waitForTimeout(5000)
  const delta=await measure()-before
  console.log(scene,'TaskDuration 5s',delta.toFixed(4))
  expect(delta).toBeLessThanOrEqual(3)
})

test('host lifecycle, asymmetric safe area, archive merge and no second CTA',async({page})=>{
  await page.addInitScript(()=>{
    const host=window.mockHost={ready:0,saved:[],area:{
      safeArea:{left:12,top:68,right:378,bottom:735},
      avoidAreas:[{left:329,right:390,top:320,bottom:706}]
    }}
    window.__dyDeferFeedReady=()=>()=>{host.ready++;host.title=labels.has('楼')}
    window.tt={
      createCanvas(){return document.body.appendChild(document.createElement('canvas'))},
      onGameContainerEvent(name,fn){host.scene=fn;fn({scene:'feed'})},
      onShow(fn){host.show=fn},onHide(fn){host.hide=fn},
      getSystemInfoSync(){return host.area},
      onSafeAreaChange(fn){host.layout=fn},
      callGameContainerMethod({success}){success({data:{aid:'preview'}})},
      request({success,data}){
        if(data.archive)host.saved.push(JSON.parse(data.archive))
        success({statusCode:200,data:{exist:true,update_time:1,archive:JSON.stringify({floor:3,people:28})}})
      }
    }
    localStorage.setItem('skyline.records.v1',JSON.stringify({floor:6,people:15}))
  })
  await page.goto('/?scene=detail&floor=60')
  await page.waitForFunction(()=>mockHost.ready)
  expect(await page.evaluate(()=>[mockHost.ready,mockHost.title,labels.has('开始盖楼')])).toEqual([1,true,false])
  expect(await page.evaluate(()=>typeof window.skyline)).toBe('undefined')
  await observeHostGame(page)
  await page.evaluate(()=>mockHost.scene({scene:'detail'}))
  await page.waitForFunction(()=>mockHost.saved.length)
  expect(await page.evaluate(()=>mockHost.saved)).toEqual([{floor:6,people:28}])
  expect(await page.evaluate(()=>[hostGame.floor,Tower.roof(hostGame).x])).toEqual([0,195])
  await page.touchscreen.tap(355,450)
  expect(await page.evaluate(()=>hostGame.state)).toBe('swing')
  await page.touchscreen.tap(79,101)
  await page.waitForFunction(()=>labels.has('盖楼指南'))
  const pausedAt=await page.evaluate(()=>hostGame.t)
  await page.touchscreen.tap(195,504)
  await page.waitForFunction(t=>hostGame.t>t,pausedAt)
  await page.evaluate(()=>{mockHost.hide();mockHost.show()})
  await page.waitForFunction(()=>labels.has('已暂停'))
  await page.evaluate(()=>{
    labels.clear()
    mockHost.scene({scene:'feed'})
  })
  await page.waitForFunction(()=>labels.has('楼'))
  await page.evaluate(()=>{
    labels.clear()
    mockHost.area.avoidAreas=[]
    mockHost.layout(mockHost.area)
    mockHost.scene({scene:'detail'})
  })
  await page.waitForFunction(()=>labels.has('已暂停'))
  expect(await page.evaluate(()=>mockHost.ready)).toBe(1)
})

// Host sessions have no debug hook. Observe the game created after the scene event.
async function observeHostGame(page){
  await page.evaluate(()=>{
    const create=Tower.create
    Tower.create=floor=>window.hostGame=create(floor)
  })
}

test('late host detail takes over a running floor preview',async({page})=>{
  await page.addInitScript(()=>{
    window.tt={
      createCanvas(){return document.body.appendChild(document.createElement('canvas'))},
      onGameContainerEvent(name,fn){window.sendScene=fn},
      onTouchStart(fn){window.sendTouch=fn},
      onTouchMove(){},onTouchEnd(){},onTouchCancel(){}
    }
  })
  await openDetail(page,'/?floor=60')
  expect((await state(page)).floor).toBe(60)
  await observeHostGame(page)
  await page.evaluate(()=>sendScene({scene:'detail'}))
  await page.waitForFunction(()=>window.hostGame?.floor===0)
  expect(await page.evaluate(()=>typeof window.skyline)).toBe('undefined')
  await page.mouse.click(195,540)
  expect(await page.evaluate(()=>hostGame.state)).toBe('swing')
  expect(await page.evaluate(()=>{
    const touch={identifier:1,clientX:195,clientY:540}
    sendTouch({changedTouches:[touch],touches:[touch]})
    return hostGame.state
  })).toBe('drop')
})

test('local MP3 playback, pause and resume through the SDK',async({page})=>{
  await page.addInitScript(()=>{
    window.tracks={}
    const play=HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play=function(){
      tracks[this.src.split('/').pop()]=this
      return play.call(this)
    }
  })
  await openDetail(page)
  await page.touchscreen.tap(308,799)
  await page.touchscreen.tap(110,452)
  await page.touchscreen.tap(110,452)
  await page.waitForFunction(()=>tracks['enable.mp3']?.currentTime>0)
  await page.touchscreen.tap(249,451)
  await page.touchscreen.tap(195,540)
  await page.waitForFunction(()=>tracks['music.mp3']?.currentTime>.1)
  expect(await page.evaluate(()=>tracks['music.mp3'].loop)).toBe(true)
  await page.touchscreen.tap(308,799)
  const paused=await page.evaluate(()=>tracks['music.mp3'].currentTime)
  expect(await page.evaluate(()=>tracks['music.mp3'].paused)).toBe(true)
  await page.touchscreen.tap(195,540)
  await page.waitForFunction(t=>tracks['music.mp3'].currentTime>t,paused)
  await page.touchscreen.tap(193,657)
  await page.waitForFunction(()=>tracks['release.mp3']?.currentTime>0)
})
