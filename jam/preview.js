import { createServer } from 'node:http'
import { build } from 'esbuild'
import { scene } from './scene.js'

const id = process.argv[2] ?? 'starter'
const { manifest } = scene(id)
const page = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Living Paintings · Private preview</title>
<style>body{margin:0;background:#142f32;color:white} canvas{display:block;width:100vw;height:100dvh}
pre{white-space:pre-wrap;margin:2rem}</style>
<canvas></canvas><script type="module">
import('/scene.js').then(module => module.start()).catch(err=>{
  const message = document.createElement('pre')
  message.textContent = String(err.stack || err)
  document.body.replaceChildren(message)
  console.error(err)
})
</script></html>`

async function bundle() {
  const { manifest, entry, world } = scene(id)
  const result = await build({
    stdin: { resolveDir: process.cwd(), contents: `
      import { mount } from '${entry}'
      import definition from '${world}'
      import { preview } from './jam/view.js'
      export function start() {
        return preview(${JSON.stringify(manifest)}, definition, mount)
      }` },
    format: 'esm', write: false, bundle: true
  })
  return result.outputFiles[0].contents
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const path = req.url.split('?')[0]
  if (path === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(page)
  if (path !== '/scene.js') return res.writeHead(404).end()
  try {
    const js = await bundle()
    res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(js)
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain' }).end(String(error))
    console.error(error)
  }
})
server.listen(0, '127.0.0.1', () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/'
  console.log('Private review. Reload after edits.')
  for (const time of manifest.reviewUTC) console.log(base + '?at=' + time)
  if (id !== 'starter') console.log('Live', base)
})
