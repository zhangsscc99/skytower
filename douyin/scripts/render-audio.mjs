// Render the original triangle arpeggios and exponential envelopes before packaging.
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const rate = 44100
const out = new URL('../audio/', import.meta.url)
mkdirSync(out, { recursive: true })

function render(name, notes, duration, spacing = 0, peak = .048, delay = 0) {
  const loop = name === 'music'
  const length = loop ? notes.length * spacing : delay + (notes.length - 1) * spacing + duration
  const samples = new Float32Array(Math.round(rate * length))
  notes.forEach((hz, i) => {
    const offset = Math.round(rate * (delay + i * spacing))
    for (let n = 0; n < Math.round(rate * duration); n++) {
      const t = n / rate
      const ramp = t < .012 ? t / .012 : (duration - t) / (duration - .012)
      const gain = .0001 * (peak / .0001) ** ramp
      const triangle = 1 - 4 * Math.abs((t * hz + .25) % 1 - .5)
      // Wrap the final note's decay onto the first beat of the music loop.
      samples[(offset + n) % samples.length] += gain * triangle
    }
  })
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(rate),
    '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '96k',
    fileURLToPath(new URL(name + '.mp3', out))], { input: Buffer.from(samples.buffer) })
}

render('release', [392], .09)
render('enable', [660], .13)
render('land', [293, 440], .24, .071)
render('perfect', [523, 659, 784, 1047], .24, .071)
render('collapse', [196, 147, 98, 73, 49], .55, .17, .08, .32)
render('music', [262,392,494,587,330,392,523,494,294,440,494,587,392,330,294,247], .46, .32, .026)
