function title(ctx, box) {
  ctx.save()
  ctx.translate(box.x, box.y)
  ctx.scale(box.scale, box.scale)
  ctx.font = 'bold 58px TowerType, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const letters = [...'城市摩天楼']
  for (const [ink, width, depth] of [
    ['#fffaf0', 18, 4], ['#522609', 13, 5], ['#ce550e', 10, 3],
    ['#793413', 8, 0], ['#fffbbb', 4, 0], ['#ffbd1c', 1.4, 0]
  ]) {
    letters.forEach((letter, i) => {
      const k = i - 2
      ctx.save()
      ctx.translate(k * 61, k * k * 3 + depth)
      ctx.rotate(k * .073)
      ctx.lineWidth = width
      ctx.strokeStyle = ink
      ctx.strokeText(letter, 0, 0)
      if (width < 2) {
        const gold = ctx.createLinearGradient(0, -30, 0, 25)
        gold.addColorStop(0, '#fff988')
        gold.addColorStop(.5, '#ffdd34')
        gold.addColorStop(1, '#ff9c0b')
        ctx.fillStyle = gold
        ctx.fillText(letter, 0, 0)
      }
      ctx.restore()
    })
  }
  ctx.restore()
}

export function createScene() {
  const g = Tower.create(4)
  let app, lastView
  const heading = dy.createCanvas()
  // The host owns the only Feed button and sends the scene change.
  return {
    mount(value) { app = value },
    update(dt) {
      g.t += dt
      g.phase = .46 * Math.cos(g.t * 1.1)
      g.residents[0].born = g.t - .64 - .08 * Math.sin(g.t * 2)
      g.residents[1].born = g.t - .48 - .11 * Math.cos(g.t * 1.6)
      return true
    },
    render() {
      const { ctx, canvas, view } = app
      app.draw(g, {}, view, true)
      ctx.setTransform(canvas.width / view.width, 0, 0, canvas.height / view.height, 0, 0)
      // Cache the outlined glyphs while the hook swings behind them.
      if (lastView !== view) {
        lastView = view
        heading.width = canvas.width
        heading.height = Math.ceil(132 * canvas.height / view.height)
        const text = heading.getContext('2d')
        text.scale(canvas.width / view.width, canvas.height / view.height)
        title(text, { ...view.title, y: 58 })
      }
      ctx.drawImage(heading, 0, view.title.y - 58, view.width, 132)
    }
  }
}
