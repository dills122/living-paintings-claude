// Serves the built gallery on this computer only: node gallery/serve.mjs [port]
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('./dist/', import.meta.url))
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8' }
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/[/\\]$/, sep + 'index.html')
  const file = join(root, path)
  if (!file.startsWith(root) || !types[extname(file)]) return res.writeHead(404).end()
  try { res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-cache' }).end(await readFile(file)) }
  catch { if (!res.headersSent) res.writeHead(404); res.end() }
})
server.listen(+(process.argv[2] ?? 4310), '127.0.0.1', () => console.log(`Living Paintings: http://127.0.0.1:${server.address().port}/`))
