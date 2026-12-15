import { test, expect } from '@playwright/test'

// Both clients advance on the same frame times, independent of loading speed.
test('R4 and detail match at 0, 50 and 60 floors', async ({ page }, info) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.addInitScript(() => {
    window.requestAnimationFrame = callback => { window.nextFrame = callback; return 1 }
  })
  for (const n of [0, 50, 60]) {
    const frames = []
    for (const route of [new URL('../../web/index.html', import.meta.url).href, '/']) {
      await page.goto(route + '?floor=' + n)
      await page.waitForFunction(() => window.nextFrame && window.skyline?.(), null, { polling: 30 })
      frames.push(await page.evaluate(async () => {
        await document.fonts.ready
        for (let t = 0; t <= 800; t += 40) window.nextFrame(t)
        return document.querySelector('canvas').toDataURL()
      }))
    }
    const { diff, ssim, strip } = await page.evaluate(async frames => {
      const c = document.createElement('canvas')
      c.width = 780 * 3
      c.height = 1688
      const ctx = c.getContext('2d')
      const images = []
      for (let i = 0; i < 2; i++) {
        const img = new Image()
        img.src = frames[i]
        await img.decode()
        ctx.drawImage(img, i * 780, 0)
        images.push(ctx.getImageData(i * 780, 0, 780, c.height).data)
      }
      const heat = ctx.createImageData(780, c.height)
      const [a, b] = images
      let changed = 0, sum = 0, count = 0
      // SSIM on non-overlapping 8 × 8 luminance windows, including partial edges.
      for (let y = 0; y < c.height; y += 8) for (let x = 0; x < 780; x += 8) {
        let u = 0, v = 0, uu = 0, vv = 0, uv = 0, n = 0
        for (let j = y; j < y + 8; j++) for (let i = x; i < Math.min(x + 8, 780); i++) {
          const k = (j * 780 + i) * 4
          const delta = Math.max(...[0,1,2].map(d => Math.abs(a[k+d] - b[k+d])))
          if (delta) changed++
          heat.data[k] = delta * 8
          heat.data[k+3] = 255
          const luma = p => .299 * p[k] + .587 * p[k+1] + .114 * p[k+2]
          const l = luma(a), r = luma(b)
          u += l; v += r; uu += l*l; vv += r*r; uv += l*r; n++
        }
        u /= n; v /= n
        sum += (2*u*v + 6.5025) * (2*(uv/n - u*v) + 58.5225) /
          ((u*u + v*v + 6.5025) * (uu/n + vv/n - u*u - v*v + 58.5225))
        count++
      }
      ctx.putImageData(heat, 1560, 0)
      return {diff: changed / (780*c.height), ssim: sum/count, strip: c.toDataURL()}
    }, frames)
    await info.attach('web-detail-diff-' + n, {
      body: Buffer.from(strip.split(',')[1], 'base64'), contentType: 'image/png'
    })
    console.log('parity', n, diff, ssim)
    expect(diff).toBeLessThanOrEqual(.05)
    expect(ssim).toBeGreaterThanOrEqual(.95)
  }
  expect(errors).toEqual([])
})
