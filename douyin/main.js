import { resolveEntry } from './entry.js'
import { bindInput, pointerToCanvasUV } from './pointer-coordinates.js'
import { layout } from './shared/layout.js'
import { createRenderer } from './shared/render.js'
import { createScene as createFeed } from './scenes/feed.js'

const ready = dy.deferFeedReady()
const canvas = dy.createCanvas()
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true })
let current, detail, target, previous, frameId
let visible = false, announced = false
const feed = createFeed()
const app = {
  canvas, ctx, floor: 0, preview: false,
  invalidate() {
    if (visible && current && frameId == null) frameId = requestAnimationFrame(frame)
  }
}

function resize(area) {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const width = window.innerWidth, height = window.innerHeight
  const w = Math.round(width * dpr), h = Math.round(height * dpr)
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const fallback = app.preview ? null : {
    safeArea: { left: 12, right: width - 44, top: 60, bottom: height - 90 }
  }
  app.view = layout(width, height, area ?? fallback)
  app.invalidate()
}
dy.watchSafeArea(resize)
window.addEventListener('resize', () => resize(dy.refreshSafeArea()))

function frame(now) {
  frameId = null
  if (!visible || !current) return
  const dt = Math.min(.1, (now - (previous ?? now)) / 1000)
  previous = now
  const active = current.update(dt)
  current.render()
  if (!announced) {
    announced = true
    ready()
    if (target === 'feed') preload()
  }
  if (active) app.invalidate()
  else previous = null
}

bindInput((type, event) => {
  if (!visible || !current?.onPointer) return
  const uv = pointerToCanvasUV(event, app.view)
  const p = uv && { x: uv.x * app.view.width, y: uv.y * app.view.height }
  current.onPointer(type, app.view.allowed(p) ? p : null, event)
}, () => app.preview)

async function loadType() {
  // The web source embeds WOFF2. Use the same CJK outlines in a local OpenType
  // subset with the additional cover glyphs for the bridge.
  try {
    const face = new FontFace('TowerType', 'url(fonts/TowerType.otf)', { weight: 'bold' })
    document.fonts.add(await face.load())
  } catch {
    try { dy.loadFont?.('fonts/TowerType.otf') } catch {}
  }
}
const prepared = loadType().then(() => {
  app.draw = createRenderer(canvas, ctx)
})
let pending
function preload() {
  return pending ??= import('./scenes/detail.js').catch(error => {
    pending = null
    console.warn('详情页加载失败', error)
    return null
  })
}
async function select(name) {
  if (target === name) return
  target = name
  current?.unmount?.()
  current = null
  previous = null
  resize(dy.refreshSafeArea())
  await prepared
  if (name === 'detail' && !detail) {
    const module = await preload()
    if (!module) {
      if (target === name) {
        target = null
        setTimeout(() => { if (!target) select(name) }, 1000)
      }
      return
    }
    detail ??= module.createScene()
  }
  if (target !== name || current) return
  current = name === 'feed' ? feed : detail
  current.mount(app)
  app.invalidate()
}

dy.onLifecycleChange(state => {
  const entry = resolveEntry(state.scene, typeof location === 'undefined' ? null : location)
  if (app.preview && !entry.preview) {
    // A late host scene must not inherit a browser demo, even on detail → detail.
    delete window.skyline
    detail = target = null
  }
  app.preview = entry.preview
  app.floor = entry.floor
  if (app.preview) window.skyline = () => current?.inspect()
  visible = state.visible
  select(entry.scene)
  if (!visible) {
    current?.hide?.()
    if (frameId != null) cancelAnimationFrame(frameId)
    frameId = previous = null
  } else {
    if (state.type === 'show') resize(dy.refreshSafeArea())
    app.invalidate()
  }
})
