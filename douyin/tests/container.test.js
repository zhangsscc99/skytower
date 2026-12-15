import { adaptPaint } from '../scripts/adapt-paint.mjs'
import { createAudio } from '../scenes/audio.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { bindInput, pointerToCanvasUV } from '../pointer-coordinates.js'
import { layout, inside } from '../shared/layout.js'
import { resolveEntry } from '../entry.js'
import { createRecords } from '../shared/records.js'

const root = new URL('../', import.meta.url)
const source = path => readFileSync(new URL(path, root), 'utf8')
const hash = path => createHash('sha256').update(readFileSync(new URL(path, root))).digest('hex')
const runtime = ['', 'shared/', 'scenes/'].flatMap(dir => readdirSync(new URL(dir, root))
  .filter(f => /\.(html|css|js)$/.test(f)).map(f => dir + f))

test('the game, renderer, web type and SHA-256 manifest are in sync', () => {
  const message = 'Run node scripts/sync-shared.mjs from douyin/'
  let expected = ''
  for (const file of ['game.js', 'art.js', 'type.css']) {
    const digest = hash('../web/' + file)
    assert.equal(hash('shared/' + file), digest, file + ': ' + message)
    expected += digest + '  shared/' + file + '\n'
  }
  assert.equal(source('SHARED.sha256.txt'), expected, message)
})

test('offline runtime, supported paths, no input fields or business dialogs', () => {
  for (const file of runtime) {
    const text = source(file)
    assert.doesNotMatch(text, /\.clip\s*\(/, file)
    if (file === 'douyin-interact-bridge-sdk.js') continue
    assert.doesNotMatch(text, /https?:\/\/|\bfetch\s*\(|XMLHttpRequest|WebSocket/i, file)
    assert.doesNotMatch(text, /<(input|textarea)|contenteditable|\b(prompt|alert|confirm|showModal|showToast)\s*\(/i, file)
  }
})

test('SDK, classic scripts, lazy detail, one lifecycle, explicit ready and DPR cap', () => {
  const entry = source('index.html')
  assert.match(entry, /douyin-interact-bridge-sdk\.js[^]*shared\/game\.js[^]*paint\.js[^]*type="module" src="main.js"/)
  assert.equal(JSON.parse(source('openplay.json')).detailEntry, 'scenes/detail.js')
  const main = source('main.js')
  assert.match(main, /from '.\/scenes\/feed.js'/)
  assert.match(main, /import\('.\/scenes\/detail.js'\)/)
  assert.match(main, /dy\.deferFeedReady\(\)[^]*current\.render\(\)[^]*ready\(\)/)
  assert.match(main, /dy\.watchSafeArea\(resize\)/)
  assert.match(main, /pointerToCanvasUV\(event, app\.view\)/)
  assert.match(main, /Math.min\(2, window.devicePixelRatio/)
  const code = runtime.filter(p => !p.includes('-sdk.')).map(source).join('\n')
  assert.equal(code.match(/dy\.onLifecycleChange\s*\(/g)?.length, 1)
  assert.doesNotMatch(code, /dy\.on(Show|Hide|SceneChange)\(|visibilitychange/)
  assert.doesNotMatch(source('scenes/feed.js'), /dblclick|touchstart|contextmenu|\.release\(|addEventListener/)
})

const host = {
  safeArea: { left: 12, right: 378, top: 52, bottom: 795 },
  avoidAreas: [
    { left: 329, right: 390, top: 281, bottom: 703 },
    { left: 0, right: 390, top: 725, bottom: 844 }
  ]
}
test('390 × 844, short and tall screens keep a physical center, symmetric HUD and safe controls', () => {
  for (const [w, h, area] of [[390,844], [320,568], [430,932], [390,844,host]]) {
    const { title, header, footer, panel, allowed } = layout(w, h, area)
    assert.equal(title.x, w / 2)
    for (const band of [header, footer, panel]) {
      assert.ok(Math.abs(band.x + 195 * band.s - w / 2) < .01)
    }
    for (const [band, x, y] of [[header,26,48], [footer,320,795], [panel,195,540]]) {
      const p = { x: band.x + band.s*x, y: band.y + band.s*y }
      assert.ok(allowed(p))
      assert.ok(inside(p, x-1, y-1, 2, 2, band))
    }
  }
  const view = layout(390, 844, host)
  assert.equal(view.allowed({ x: 350, y: 450 }), false)
  assert.equal(view.allowed({ x: 195, y: 750 }), false)
})

test('pointer template maps CSS coordinates independently of backing resolution', () => {
  const canvas = { width: 780, height: 1688, getBoundingClientRect: () =>
    ({ left: 13, top: 35, width: 390, height: 844 }) }
  assert.deepEqual(pointerToCanvasUV({ clientX: 208, clientY: 457 }, canvas), { x: .5, y: .5 })
  assert.equal(pointerToCanvasUV({}, canvas), null)
})

test('openfolio.uk enters detail only for explicit preview URLs', () => {
  const url = { hostname: 'openfolio.uk', search: '', hash: '' }
  const feed = { scene: 'feed', preview: false, floor: 0 }
  const detail = { scene: 'detail', preview: true, floor: 0 }
  assert.deepEqual(resolveEntry(null, url), feed)
  assert.deepEqual(resolveEntry(null, { ...url, search: '?scene=feed' }), feed)
  assert.deepEqual(resolveEntry(null, { ...url, search: '?scene=detail' }), detail)
  assert.deepEqual(resolveEntry(null, { ...url, hash: '#detail' }), detail)
  assert.deepEqual(resolveEntry(null, { ...url, search: '?floor=60' }), { ...detail, floor: '60' })
  assert.deepEqual(resolveEntry(null, { ...url, search: '?floor=' }), { ...detail, floor: '' })
})

test('host scene overrides preview and floor, including without a browser location', () => {
  const url = { hostname: 'openfolio.uk', search: '?scene=detail&floor=60', hash: '#detail' }
  for (const scene of ['feed', 'detail']) {
    const expected = { scene, preview: false, floor: 0 }
    assert.deepEqual(resolveEntry(scene, url), expected)
    assert.deepEqual(resolveEntry(scene, undefined), expected)
  }
  assert.deepEqual(resolveEntry(null, undefined), { scene: 'feed', preview: false, floor: 0 })
})

test('cloud read gates saves, preserves a newer local result and ignores demo starts', async t => {
  let resolve, saved = []
  const write = Promise.withResolvers()
  globalThis.dy = {
    request() {},
    loadArchive: () => new Promise(done => { resolve = done }),
    async saveArchive(text) { saved.push(JSON.parse(text)); write.resolve(); return { ok: true } }
  }
  t.after(() => { delete globalThis.dy })
  const records = createRecords((_, floor=0, people=0) => ({ floor, people }), () => {})
  records.record({ floor: 60, people: 240, demo: true })
  records.record({ floor: 12, people: 35 })
  assert.deepEqual(saved, [])
  resolve({ ok: true, exist: true, archive: '{"floor":9,"people":43}' })
  await write.promise
  assert.deepEqual(records.best, { floor: 12, people: 43 })
  assert.deepEqual(saved, [records.best])
})

test('missing cloud transport and blocked storage keep independent bests in memory', t => {
  globalThis.dy = {}
  t.after(() => { delete globalThis.dy })
  const records = createRecords((_, floor=0, people=0) => ({ floor, people }), () => {})
  records.record({ floor: 7, people: 40 })
  records.record({ floor: 9, people: 35 })
  assert.deepEqual(records.best, { floor: 9, people: 40 })
})

test('a late, malformed cloud snapshot cannot replace either local record', async t => {
  const write = Promise.withResolvers()
  globalThis.dy = {
    request() {},
    async loadArchive() {
      return { ok: true, exist: true, archive: '{"floor":100,"people":-1}' }
    },
    async saveArchive(text) { write.resolve(JSON.parse(text)); return { ok: true } }
  }
  t.after(() => { delete globalThis.dy })
  const records = createRecords((_, floor=4, people=16) => ({ floor, people }), () => {})
  assert.deepEqual(await write.promise, { floor: 4, people: 16 })
  assert.deepEqual(records.best, { floor: 4, people: 16 })
})

test('generated renderer tracks R4 and uses only bridge canvas paths', () => {
  const paint = source('paint.js')
  assert.equal(paint, adaptPaint(source('shared/art.js')))
  assert.doesNotMatch(paint, /Path2D|document\.fonts/)
  assert.doesNotMatch(source('main.js'), /canvas\.addEventListener/)
})

test('host touches use logical coordinates, reject multitouch and exclude duplicate pointers', t => {
  const handlers = {}, calls = []
  globalThis.dy = {}
  for (const type of ['Start', 'Move', 'End', 'Cancel']) {
    dy['onTouch' + type] = fn => { handlers[type] = fn }
  }
  globalThis.window = { addEventListener(type, fn) { handlers[type] = fn } }
  t.after(() => { delete globalThis.dy; delete globalThis.window })
  let browser = false
  bindInput((type, e) => calls.push([type, e]), () => browser)
  const point = { identifier: 8, screenX: 195, screenY: 422 }
  const event = { changedTouches: [point], touches: [point], timeStamp: 100 }
  handlers.Start(event)
  handlers.pointerdown({})
  handlers.Move(event)
  handlers.End({ ...event, touches: [] })
  handlers.Start({ ...event, touches: [point, point] })
  handlers.Cancel({ ...event, changedTouches: [] })
  browser = true
  handlers.Start(event)
  handlers.pointerdown({})
  assert.deepEqual(calls.map(([type]) => type),
    ['pointerdown','pointermove','pointerup','pointercancel','pointercancel','pointerdown'])
  const down = calls[0][1]
  assert.equal(down.pointerId, 8)
  assert.equal(down.button, 0)
  assert.deepEqual(pointerToCanvasUV(down, { width: 390, height: 844 }), { x: .5, y: .5 })
})

test('bundled audio reuses clips, loops music and stays paused after leaving detail', t => {
  const players = []
  let begin, end
  globalThis.dy = {
    onAudioInterruptionBegin(fn) { begin = fn },
    onAudioInterruptionEnd(fn) { end = fn },
    createInnerAudioContext() {
      const player = {
        play() { this.playing = true },
        pause() { this.playing = false },
        seek(time) { this.position = time }
      }
      players.push(player)
      return player
    }
  }
  t.after(() => { delete globalThis.dy })
  const audio = createAudio()
  audio.play('release')
  audio.play('release')
  audio.music(true)
  assert.equal(players.length, 2)
  const [fx, music] = players
  assert.equal(fx.position, 0)
  assert.equal(fx.loop, false)
  assert.equal(music.loop, true)
  assert.equal(music.src, 'audio/music.mp3')
  begin()
  assert.ok(!music.playing && !fx.playing)
  end()
  assert.ok(music.playing && !fx.playing)
  begin()
  audio.pause()
  end()
  assert.equal(music.playing, false)
  audio.music(true)
  assert.equal(music.playing, true)
  audio.pause()
  assert.equal(music.playing, false)
  globalThis.dy = {}
  createAudio().play('release')
})
