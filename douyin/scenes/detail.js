import { inside } from '../shared/layout.js'
import { createRecords } from '../shared/records.js'
import { createAudio } from './audio.js'

export function createScene() {
  let app, g, records
  const audio = createAudio()
  const ui = { panel: null, sound: true, music: false, get best() { return records.best } }

  function impact() {
    if (g.last.type === 'miss') return
    records.record(g)
    if (!ui.sound) return
    audio.play(g.state === 'collapse' ? 'collapse' : g.last.type === 'perfect' ? 'perfect' : 'land')
  }
  function update(dt) {
    if (ui.panel || g.state === 'gameover') return false
    const last = g.last
    while (dt > 0) {
      const h = Math.min(1 / 120, dt)
      Tower.step(g, h)
      dt -= h
    }
    if (last !== g.last) impact()
    if (g.state === 'gameover') audio.pause()
    return g.state !== 'gameover'
  }
  function onPointer(type, p, event) {
    if (!p || type !== 'pointerdown' || event.isPrimary === false || event.button !== 0) return
    const { panel, header, footer } = app.view
    if (g.state === 'gameover' || ui.panel) {
      if (inside(p, 80, 502, 230, 80, panel)) {
        if (g.state === 'gameover') {
          g = Tower.create()
        }
        ui.panel = null
      } else if (ui.panel === 'pause') {
        if (inside(p, 66, 423, 128, 67, panel)) {
          ui.sound = !ui.sound
          if (ui.sound) audio.play('enable')
        }
        if (inside(p, 196, 423, 128, 67, panel)) ui.music = !ui.music
      }
    } else if (inside(p, 0, 15, 53, 63, header)) pause('help')
    else if (inside(p, 251, 754, 139, 90, footer)) pause()
    else if (Tower.release(g) && ui.sound) audio.play('release')
    if (!ui.panel && g.state !== 'gameover') audio.music(ui.music)
    app.invalidate()
  }
  function pause(panel = 'pause') {
    if (!ui.panel && g.state !== 'gameover') ui.panel = panel
    audio.pause()
  }
  return {
    mount(value) {
      app = value
      g ??= Tower.create(app.floor)
      records ??= createRecords(Tower.records, app.invalidate)
    },
    unmount: pause, hide: pause, cancel() {},
    update, onPointer,
    render() { app.draw(g, ui, app.view) },
    inspect() {
      const { floor, people, score, state, danger, tilt, combo, timer, blue, purple, banner, last } = g
      return { scene: 'detail', floor, people, score, state, danger, tilt, combo, timer, blue, purple,
        banner, last, occupants: g.residents.length, stage: Tower.stage(floor),
        hook: Tower.hook(g), roof: Tower.roof(g), ...ui }
    }
  }
}
