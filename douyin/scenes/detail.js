import { inside } from '../shared/layout.js'
import { createRecords } from '../shared/records.js'

export function createScene() {
  let app, g, records, audio, beat = 0, nextBeat = 0
  const ui = { panel: null, sound: true, music: false, get best() { return records.best } }

  function unlock() {
    try {
      audio ??= dy.getAudioContext?.()
      if (audio?.state === 'suspended') audio.resume().catch(() => {})
    } catch {}
  }
  function tone(hz, duration = .13, delay = 0, volume = .048) {
    if (!audio?.createOscillator || !audio.createGain) return
    const osc = audio.createOscillator(), gain = audio.createGain()
    const start = audio.currentTime + delay
    osc.type = 'triangle'
    osc.frequency.value = hz
    gain.gain.setValueAtTime(.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + .012)
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration)
    osc.connect(gain)
    gain.connect(audio.destination)
    osc.start(start)
    osc.stop(start + duration)
  }
  function impact() {
    if (g.last.type === 'miss') return
    records.record(g)
    if (!ui.sound) return
    if (g.state === 'collapse') {
      const rumble = [196, 147, 98, 73, 49]
      rumble.forEach((hz, i) => tone(hz, .55, .32 + i * .17, .08))
    } else {
      const notes = g.last.type === 'perfect' ? [523, 659, 784, 1047] : [293, 440]
      notes.forEach((hz, i) => tone(hz, .24, i * .071))
    }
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
    if (ui.music && g.t >= nextBeat) {
      const notes = [262,392,494,587,330,392,523,494,294,440,494,587,392,330,294,247]
      tone(notes[beat++ % notes.length], .46, 0, .026)
      nextBeat = g.t + .32
    }
    return g.state !== 'gameover'
  }
  function onPointer(type, p, event) {
    if (!p || type !== 'pointerdown' || event.isPrimary === false || event.button !== 0) return
    const { panel, header, footer } = app.view
    unlock()
    if (g.state === 'gameover' || ui.panel) {
      if (inside(p, 80, 502, 230, 80, panel)) {
        if (g.state === 'gameover') {
          g = Tower.create()
          nextBeat = 0
        }
        ui.panel = null
      } else if (ui.panel === 'pause') {
        if (inside(p, 66, 423, 128, 67, panel)) {
          ui.sound = !ui.sound
          if (ui.sound) tone(660)
        }
        if (inside(p, 196, 423, 128, 67, panel)) ui.music = !ui.music
      }
    } else if (inside(p, 0, 15, 53, 63, header)) ui.panel = 'help'
    else if (inside(p, 251, 754, 139, 90, footer)) ui.panel = 'pause'
    else if (Tower.release(g) && ui.sound) tone(392, .09)
    app.invalidate()
  }
  function pause() {
    if (!ui.panel && g.state !== 'gameover') ui.panel = 'pause'
    audio?.suspend?.().catch(() => {})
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
