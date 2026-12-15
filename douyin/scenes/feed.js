import { inside } from '../shared/layout.js'

// Keep the maximum excursion, even when a drag ends at its starting point.
export function singleTap() {
  let down
  const cancel = () => { down = null }
  function handle(type, p, event, box) {
    const { pointerId, timeStamp } = event
    if (type === 'pointercancel' || !p || event.isPrimary === false) return cancel()
    const hit = inside(p, box.x, box.y, box.w, box.h)
    if (type === 'pointerdown') {
      down = !down && hit && event.button === 0 ? { ...p, pointerId, timeStamp } : null
      return
    }
    if (!down || down.pointerId !== pointerId) return
    if (!hit || timeStamp - down.timeStamp >= 400 ||
        Math.hypot(p.x - down.x, p.y - down.y) > 9) return cancel()
    if (type === 'pointerup') {
      cancel()
      return true
    }
  }
  return { handle, cancel }
}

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

// Only the loopback preview emulates the platform's single entry button.
function startButton(ctx, { x, y, w, h }) {
  const cx = x + w / 2, cy = y + h / 2
  const gold = ctx.createLinearGradient(0, cy - 32, 0, cy + 32)
  gold.addColorStop(0, '#fff59a')
  gold.addColorStop(.6, '#ffcf33')
  gold.addColorStop(1, '#ff9e12')
  for (const [dy, color, edge, weight] of [[5, '#dc630c', '#fff8de', 9],
    [5, '#dc630c', '#743216', 4], [0, gold, '#743216', 4]]) {
    ctx.beginPath()
    ctx.roundRect(x + 5, cy - 32 + dy, w - 10, 64, 29)
    ctx.fillStyle = color
    ctx.fill()
    ctx.strokeStyle = edge
    ctx.lineWidth = weight
    ctx.stroke()
  }
  ctx.font = 'bold 30px TowerType, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#6b2c09'
  ctx.fillText('开始盖楼', cx - 10, cy, w - 60)
  ctx.beginPath()
  ctx.moveTo(cx + 66, cy - 10)
  ctx.lineTo(cx + 79, cy)
  ctx.lineTo(cx + 66, cy + 10)
  ctx.closePath()
  ctx.fill()
}

export function createScene() {
  const tap = singleTap()
  const g = Tower.create(4)
  let app, pending, lastView
  const heading = document.createElement('canvas')
  function cancel() {
    tap.cancel()
    clearTimeout(pending)
    pending = null
  }
  return {
    mount(value) { app = value },
    unmount: cancel,
    lostCapture: tap.cancel,
    cancel,
    onPointer(type, p, event) {
      if (!app.preview) return
      if (type === 'pointerdown' && pending != null) return cancel()
      if (tap.handle(type, p, event, app.view.cta)) {
        pending = setTimeout(() => app.enterDetail(), 260)
      }
    },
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
      if (app.preview) startButton(ctx, view.cta)
    },
    inspect: () => ({ scene: 'feed', cta: app.view.cta, title: app.view.title })
  }
}
