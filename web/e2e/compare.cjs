// Deterministic frame selection for the review sheets. The E2E tests use
// the browser's normal clock and actual pointer/keyboard input.
const {chromium}=require('playwright')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const docs=resolve(__dirname,'../../docs')
const url=pathToFileURL(resolve(__dirname,'../index.html'))
const inline=bytes=>'data:image/png;base64,'+bytes.toString('base64')
const reference=name=>inline(readFileSync(resolve(docs,'refs',name+'.png')))

async function compare(){
  const browser=await chromium.launch()
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2})
    const sheet=await browser.newPage({viewport:{width:936,height:938}})
    await page.addInitScript(()=>{
      let next
      window.requestAnimationFrame=fn=>{next=fn}
      window.tick=ms=>{
        for(let t=0;t<=ms;t+=40){
          next(t)
          if(location.search==='?floor=10'&&t===1800){
            document.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',bubbles:true}))
          }
        }
      }
    })
    for(const [floor,ms,name,ref,wide] of [
      [10,2560,'day','csmtl/shot4'],
      [50,800,'50','frame-1s','01'],
      [60,760,'60','frame-6s','12']
    ]){
      url.search='?floor='+floor
      await page.goto(url.href)
      await page.evaluate(async time=>{await document.fonts.ready;tick(time)},ms)
      const game=inline(await page.screenshot({scale:'css'}))
      const extra=wide?'<p>视频全景 · ref-'+wide+'</p><img width=475 src="'+reference('seq/ref-'+wide)+'">':''
      await sheet.setContent([
        '<body style="background:#112135;color:#fff4ce;display:flex;gap:26px;margin:15px 20px;font:16px sans-serif;text-align:center">',
        '<section style="width:475px"><p>参考 · '+ref+'</p>',
        '<img style="display:block;width:475px" src="'+reference(ref)+'">'+extra+'</section>',
        '<section><p>网页版 · 390 × 844</p><img src="'+game+'"></section>'
      ].join(''))
      await sheet.screenshot({path:resolve(docs,'compare-'+name+'.png')})
    }
  } finally {
    await browser.close()
  }
}
compare().catch(err=>{console.error(err);process.exitCode=1})
