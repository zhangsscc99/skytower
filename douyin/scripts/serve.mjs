import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const types = { '.mp3': 'audio/mpeg', '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
  '.otf': 'font/otf', '.ttf': 'font/ttf', '.json': 'application/json' }

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(req.url.split('?')[0])
    const file = resolve(root, path === '/' ? 'index.html' : '.' + path)
    const type = types[extname(file)]
    if (file.startsWith(root) && !file.includes(sep + 'node_modules' + sep) && type) {
      const data = await readFile(file)
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' })
      return res.end(data)
    }
  } catch {}
  res.writeHead(404).end()
}).listen(4311, '127.0.0.1', () => console.log('城市摩天楼 · 127.0.0.1:4311'))
