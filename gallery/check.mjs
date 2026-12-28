// Opens every painting in turn, several rounds, in headless Chrome and looks for leaks and errors.
//   node gallery/serve.mjs   then   node gallery/check.mjs [url] [rounds] [shots folder]
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [base = 'http://127.0.0.1:4310/', rounds = 3, shots] = process.argv.slice(2)
const sleep = ms => new Promise(r => setTimeout(r, ms)), profile = mkdtempSync(join(tmpdir(), 'lp-gallery-'))
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0',
  '--user-data-dir=' + profile, '--no-first-run', '--hide-scrollbars', '--window-size=1600,900', 'about:blank'], { stdio: 'ignore' })
let socket
try {
  const file = join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 100 && !existsSync(file); i++) await sleep(100)
  await sleep(150)
  const tabs = await (await fetch(`http://127.0.0.1:${readFileSync(file, 'utf8').split('\n')[0]}/json`)).json()
  socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise(r => { socket.onopen = r })
  let id = 0; const waiting = new Map(), problems = new Map()
  const note = text => problems.set(text, (problems.get(text) ?? 0) + 1)
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id) }
    else if (m.method === 'Runtime.exceptionThrown') note('exception: ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 300))
    else if (m.method === 'Runtime.consoleAPICalled' && /error|warning/.test(m.params.type)) note(m.params.type + ': ' + m.params.args.map(a => a.description ?? a.value).join(' ').slice(0, 300))
    else if (m.method === 'Log.entryAdded' && /error|warning/.test(m.params.entry.level)) note('log: ' + m.params.entry.text.slice(0, 300))
  }
  const send = (method, params = {}) => new Promise(ok => { waiting.set(++id, m => ok(m.result)); socket.send(JSON.stringify({ id, method, params })) })
  const run = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value
  for (const d of ['Runtime', 'Page', 'Log', 'Performance', 'HeapProfiler']) await send(d + '.enable')
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__gl = []; window.__raf = 0
    // From the very first live frame, measure how much the picture changes between frames (0 to 255).
    new MutationObserver(() => {
      const c = document.querySelector('#stage canvas'); if (!c || !/^e/.test(document.body.dataset.ready) || document.body.dataset.ready === 'error') return
      const small = Object.assign(document.createElement('canvas'), { width: 96, height: 54 }), g = small.getContext('2d', { willReadFrequently: true })
      const take = () => { g.drawImage(c, 0, 0, 96, 54); return g.getImageData(0, 0, 96, 54).data }
      const start = performance.now(), changes = window.__changes = []; let last = take()
      const next = () => { if (!c.isConnected || performance.now() - start > 1200) return
        const now = take(); let sum = 0; for (let i = 0; i < now.length; i++) sum += Math.abs(now[i] - last[i])
        if (sum) { changes.push(sum / (now.length * .75)); last = now } requestAnimationFrame(next) }
      requestAnimationFrame(next)
    }).observe(document, { subtree: true, attributeFilter: ['data-ready'] })
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, options) { const c = get.call(this, type, /webgl/.test(type) ? { ...options, preserveDrawingBuffer: true } : options); if (/webgl/.test(type) && c && !__gl.some(r => r.deref() === c)) __gl.push(new WeakRef(c)); return c }
    const raf = window.requestAnimationFrame; window.requestAnimationFrame = f => raf(t => { __raf++; f(t) })` })
  await send('Page.navigate', { url: base })
  await sleep(1500)
  const ids = await run(`[...document.querySelectorAll('#wall a')].map(a => a.dataset.id + ' ' + a.hash.slice(1))`)
  if (shots) { mkdirSync(shots, { recursive: true }); writeFileSync(join(shots, 'wall.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')) }
  for (let round = 1; round <= rounds; round++) {
    const times = [], jumps = []
    for (const pair of ids) {
      const [entry, slug] = pair.split(' ')
      const t = Date.now()
      await run(`location.hash = '#${slug}'`)
      if (await run(`!document.getElementById('still').hidden`)) note(`${entry}: a saved still is showing`)
      while (!await run(`document.body.dataset.ready === '${entry}'`) && Date.now() - t < 15000) await sleep(50)
      times.push(entry + ' ' + (Date.now() - t) + ' ms')
      await sleep(1400)
      const changes = await run('window.__changes ?? []'), most = Math.max(...changes)
      jumps.push(`${entry} ${changes[0]?.toFixed(2)}/${most.toFixed(2)} (${changes.length})`)
      if (!changes.length) note(`${entry}: the picture did not move`)
      if (most > 8) note(`${entry}: the picture jumped by ${most.toFixed(1)} in one frame`)
      const canvases = await run(`document.querySelectorAll('canvas').length`)
      if (canvases !== 1) note(`${entry}: ${canvases} canvases on the page`)
      if (shots && round === 1) writeFileSync(join(shots, entry + '.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
    }
    // Leave quickly during loading, which must also cancel cleanly.
    await run(`location.hash = '#${ids[0].split(' ')[1]}'; setTimeout(() => location.hash = '#${ids[1 % ids.length].split(' ')[1]}', 20); setTimeout(() => location.hash = '', 120)`)
    await sleep(1200)
    const before = await run('__raf'); await sleep(500); const frames = await run('__raf') - before
    await send('HeapProfiler.collectGarbage'); await sleep(200)
    const m = Object.fromEntries((await send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]))
    const live = await run(`__gl.filter(r => r.deref() && !r.deref().isContextLost()).length + ' of ' + __gl.length`)
    console.log(`round ${round}: ${times.join(', ')}\n  first/largest change between frames: ${jumps.join(', ')}\n  back home, one painting on: ${frames} frames in half a second, ${live} WebGL contexts live, heap ${(m.JSHeapUsedSize / 1e6).toFixed(1)} MB, ${m.JSEventListeners} listeners, ${m.Nodes} nodes`)
  }
  if (shots) for (const [name, width, height, hash] of [['full-home', 1280, 800, ''], ['full-piece', 1280, 800, '#moon-fields'], ['pane-home', 720, 800, ''], ['phone-home', 390, 844, ''], ['phone-piece', 390, 844, '#everyone-moves-over']]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
    await run(`location.hash = '${hash}'; document.querySelectorAll('img').forEach(i => i.loading = 'eager')`); await sleep(1800)
    const wide = await run('document.documentElement.scrollWidth'), tall = await run('document.documentElement.scrollHeight')
    const blank = await run(`[...document.images].filter(i => i.offsetParent && !(i.complete && i.naturalWidth)).map(i => i.src.split('/').pop()).join(' ')`)
    if (blank) note(`${name}: images not loaded: ${blank}`)
    const slider = await run(`document.getElementById('speed').getBoundingClientRect().width`)
    if (hash && slider < 100) note(`${name}: speed slider is only ${slider}px wide`)
    if (wide > width) note(`${name}: page is ${wide}px wide on a ${width}px screen`)
    writeFileSync(join(shots, name + '.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: tall, scale: 1 } })).data, 'base64'))
  }
  for (const [text, n] of problems) console.log(`PROBLEM ×${n} ${text}`)
  if (!problems.size) console.log('No page errors or warnings')
} finally {
  socket?.close(); const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([gone, sleep(3000)])
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {}
}
