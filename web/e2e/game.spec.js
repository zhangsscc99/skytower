const {test,expect}=require('@playwright/test')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const state=p=>p.evaluate(()=>skyline())
const pixel=(page,x=12,y=98)=>page.evaluate(([x,y])=>{
  const c=document.querySelector('canvas')
  return [...c.getContext('2d').getImageData(x*c.width/390,y*c.height/844,1,1).data]
},[x,y])

let errors
test.beforeEach(async({page})=>{
  errors=[]
  page.on('request',r=>{
    const url=new URL(r.url())
    if(url.origin!=='http:'+'//127.0.0.1:4310'&&!['file:','data:'].includes(url.protocol))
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

test('ten real taps, combo, residents and local best',async({page})=>{
  await page.goto('/')
  // The windows start empty and light up with the combo.
  expect((await pixel(page,84,731))[0]).toBeLessThan(120)
  let perfect=0
  for(let n=1;n<=10;n++){
    await page.waitForFunction(()=>{
      const g=skyline()
      return g.state==='swing'&&Math.abs(g.hook.x-g.roof.x)<7
    })
    await page.touchscreen.tap(193,657)
    await page.waitForFunction(n=>skyline().floor===n||skyline().state==='miss',n)
    const g=await state(page)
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
  await page.reload()
  expect((await state(page)).best).toEqual({floor:10,people:g.people})
})
test('miss, keep building, topple on offsets and restart immediately',async({page})=>{
  await page.goto('/')
  expect(await state(page)).not.toHaveProperty('lives')
  expect(await page.evaluate(()=>[...labels])).toEqual(expect.arrayContaining(['危险','%']))
  for(let i=0;i<3;i++){
    await page.waitForFunction(()=>skyline().state==='swing'&&Math.abs(skyline().hook.x-195)>86)
    await page.mouse.click(155,580)
    await page.waitForFunction(()=>skyline().state==='miss')
    await page.waitForFunction(()=>skyline().state==='swing')
    expect(await state(page)).toMatchObject({floor:0,danger:0,people:0})
  }
  for(let i=0;i<25;i++){
    await page.waitForFunction(()=>{
      const g=skyline(),dx=Math.abs(g.hook.x-g.roof.x)
      return g.state==='swing'&&dx>=23&&dx<=29
    })
    await page.mouse.click(155,580)
    await page.waitForFunction(()=>['settle','miss','collapse'].includes(skyline().state))
    if((await state(page)).state==='collapse')break
  }
  const fallen=await state(page)
  expect(fallen).toMatchObject({state:'collapse',danger:100})
  expect(fallen.floor).toBeGreaterThan(0)
  expect(fallen.best).toEqual({floor:fallen.floor,people:fallen.people})
  await page.waitForTimeout(850)
  expect((await state(page)).state).toBe('collapse')
  await page.waitForFunction(()=>skyline().state==='gameover')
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
test('city, airplane and starlight canvas samples',async({page})=>{
  for(const [floor,stage] of [[49,'city'],[50,'blue'],[55,'blue'],[59,'blue'],[60,'stars']]){
    await page.goto('/?floor='+floor)
    const g=await state(page)
    expect(g).toMatchObject({stage,floor})
    if([50,60].includes(floor))expect(g.banner).toBeGreaterThan(0)
    const rgba=await pixel(page)
    const [r,green,b,a]=rgba
    console.log('floor',floor,stage,rgba.join(','))
    expect(a).toBe(255)
    if(floor===49)expect(r>27&&green>32&&b>72).toBeTruthy()
    else if(floor<60)expect(r<14&&green<26&&b>=30&&b<60).toBeTruthy()
    else expect(r>=34&&green<28&&b>40&&b<69).toBeTruthy()
  }
})
test('direct file, help, pause controls and keyboard',async({page})=>{
  await page.goto(pathToFileURL(resolve('index.html')).href)
  await page.mouse.click(26,48)
  expect((await state(page)).panel).toBe('help')
  expect(await page.evaluate(()=>[...labels].join(' '))).toContain('塔倒了才结束')
  await page.mouse.click(200,539)
  await page.mouse.click(308,799)
  await page.mouse.click(110,452)
  await page.mouse.click(249,451)
  expect(await state(page)).toMatchObject({panel:'pause',sound:false,music:true})
  await page.keyboard.press('Escape')
  await page.keyboard.press('Space')
  expect((await state(page)).state).toBe('drop')
})
test('five second main thread budget',async({page})=>{
  await page.goto('/')
  const session=await page.context().newCDPSession(page)
  await session.send('Performance.enable')
  const measure=async()=>(await session.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value
  const before=await measure()
  await page.waitForTimeout(5000)
  const delta=await measure()-before
  console.log('TaskDuration 5s',delta.toFixed(4))
  expect(delta).toBeLessThanOrEqual(3)
})
