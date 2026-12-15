// Only the two cached HUD strips use drawImage's nine-argument form in R4.
// Reposition those strips and the live combo drawn just after them. All world
// paths, images and physics stay in the original full-screen coordinate system.
export function createRenderer(canvas, ctx) {
  let view, cover, hudDrawn
  function transform(band) {
    const dx = canvas.width / view.width, dy = canvas.height / view.height
    ctx.setTransform(dx * band.s, 0, 0, dy * band.s, dx * band.x, dy * band.y)
  }
  const overrides = {
    drawImage(...args) {
      if (args.length !== 9) return ctx.drawImage(...args)
      if (cover) return
      hudDrawn = true
      transform(args[6] === 0 ? view.header : view.footer)
      ctx.drawImage(...args)
      transform(view.header)
    },
    fillRect(x, y, w, h) {
      // R4 starts help, pause and results with a full-screen dimmer.
      if (hudDrawn && w === 390 && h === 844 && x === 0 && y === 0) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        transform(view.panel)
      } else ctx.fillRect(x, y, w, h)
    }
  }
  const adapter = new Proxy(ctx, {
    set(target, key, value) { target[key] = value; return true },
    get(target, key) {
      if (Object.prototype.hasOwnProperty.call(overrides, key)) return overrides[key]
      const value = target[key]
      if (typeof value !== 'function') return value
      return overrides[key] = value.bind(target)
    }
  })
  const draw = Paint({ get width() { return canvas.width }, get height() { return canvas.height },
    getContext: () => adapter })
  return (g, ui, layout, isCover = false) => {
    view = layout
    cover = isCover
    hudDrawn = false
    draw(g, ui)
  }
}
