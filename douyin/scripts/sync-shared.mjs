import { adaptPaint } from './adapt-paint.mjs'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const root = new URL('../', import.meta.url)
await mkdir(new URL('shared/', root), { recursive: true })
let manifest = ''
for (const file of ['game.js', 'art.js', 'type.css']) {
  const path = 'shared/' + file
  const target = new URL(path, root)
  await copyFile(new URL('../web/' + file, root), target)
  const digest = createHash('sha256').update(await readFile(target)).digest('hex')
  manifest += digest + '  ' + path + '\n'
}
await writeFile(new URL('SHARED.sha256.txt', root), manifest)
process.stdout.write(manifest)

const art = await readFile(new URL('shared/art.js', root), 'utf8')
await writeFile(new URL('paint.js', root), adaptPaint(art))
