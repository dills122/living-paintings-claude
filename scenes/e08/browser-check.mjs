// Start `npm run preview -- e08`, then: node scenes/e08/browser-check.mjs <live url> [picture|motion|lifecycle]
// Reload, resize, reduced motion, hidden tab, repeated opening, context loss and load time in installed Chrome.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const base = process.argv[2], only = process.argv[3]
const part = name => !only || only === name
const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'))
const sleep = ms => new Promise(r => setTimeout(r, ms))
const profile = mkdtempSync(join(tmpdir(), 'e08-check-'))
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
let socket
try {
  const portFile = join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100)
  await sleep(100)
  const port = readFileSync(portFile, 'utf8').split('\n')[0]
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page')
  socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise(r => socket.onopen = r)
  let id = 0
  const waiting = new Map(), problems = []
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) { waiting.get(m.id)(m.result ?? { error: m.error }); waiting.delete(m.id) }
    else if (m.method === 'Log.entryAdded') { if (/webgl|context/i.test(m.params.entry.text)) problems.push(m.params.entry.text) } // leaked contexts are reported here
    else if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description)
    else if (m.method === 'Runtime.consoleAPICalled' && /error|warn/.test(m.params.type)) problems.push(m.params.args.map(a => a.value ?? a.description).join(' '))
  }
  const send = (method, params = {}) => new Promise(r => { waiting.set(++id, r); socket.send(JSON.stringify({ id, method, params })) })
  const run = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  const open = async query => {
    const start = Date.now()
    await send('Page.navigate', { url: base + query })
    while (!await run(`(() => { const c = document.querySelector('canvas'); return !!c && c.width !== 300 })()`)) await sleep(20)
    const ms = Date.now() - start
    await sleep(700)
    return ms
  }
  const shot = async () => (await send('Page.captureScreenshot', { format: 'png' })).data
  // Share of pixels that differ by more than a few levels, decoded in the page.
  const differ = (a, b) => run(`(async () => {
    const read = async s => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob())
      const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data }
    const [a, b] = await Promise.all([read('${a}'), read('${b}')]); if (a.length !== b.length) return 'different sizes'
    let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]) > 9) n++
    return (100 * n / (a.length / 4)).toFixed(3) + '% of pixels' })()`)
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await size(1600, 900)
  const inject = source => send('Page.addScriptToEvaluateOnNewDocument', { source })
  await inject(`(() => { window.__draws = 0; const p = WebGL2RenderingContext.prototype, d = p.drawElements
    p.drawElements = function (...a) { window.__draws++; return d.apply(this, a) } })()`)

  const at = '?at=' + manifest.reviewUTC[1], epoch = Date.parse(manifest.epoch)
  const first = await open(at), one = await shot()
  if (part('picture')) {
  const again = await open(at), two = await shot()
  console.log(`fresh load ${first} ms, reload ${again} ms, picture changed by`, await differ(one, two))
  const later = new Date(epoch + (Date.parse('2027-01-27T05:26:00Z') - epoch) * manifest.speed).toISOString()
  console.log(`fresh load at the instant shown thirty days after the freeze (${later}): ${await open('?at=' + later)} ms`)

  await open(at)
  await size(900, 700); await sleep(500)
  const small = await run(`document.querySelector('canvas').width + 'x' + document.querySelector('canvas').height`)
  await size(390, 844); await sleep(500)
  const phone = await run(`document.querySelector('canvas').width + 'x' + document.querySelector('canvas').height`)
  await size(1600, 900); await sleep(700)
  console.log(`resize 1600x900 to ${small} to ${phone} and back, picture changed by`, await differ(one, await shot()))

  }
  if (part('motion')) for (const value of ['no-preference', 'reduce']) {
    await size(640, 360)
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] })
    await open('')
    let last = await shot(), changes = 0
    for (let i = 0; i < 12; i++) { await sleep(1000); const next = await shot(); if (parseFloat(await differ(last, next)) > 0.02) changes++; last = next }
    console.log(`live, reduced motion ${value}: the picture changed in ${changes} of 12 one-second samples`)
  }
  await send('Emulation.setEmulatedMedia', { features: [] })
  await size(1600, 900)

  if (part('lifecycle')) {
  // Hidden tab: a second tab takes the front, then this one returns.
  await open('')
  const other = await send('Target.createTarget', { url: 'about:blank' })
  await send('Target.activateTarget', { targetId: other.targetId }); await sleep(600)
  let hidden = await run('document.hidden'), how = 'real tab switch'
  if (!hidden) {
    how = 'simulated visibility change'
    await run(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hidden }); window.__hidden = true; document.dispatchEvent(new Event('visibilitychange'))`)
    await sleep(200)
  }
  const d0 = await run('window.__draws'); await sleep(4000); const d1 = await run('window.__draws')
  if (how[0] === 'r') await send('Page.bringToFront')
  else await run(`window.__hidden = false; document.dispatchEvent(new Event('visibilitychange'))`)
  await sleep(1000); const d2 = await run('window.__draws')
  console.log(`hidden tab (${how}): ${d1 - d0} draw calls while hidden for 4 s, ${d2 - d1} in the second after return`)
  await send('Target.closeTarget', { targetId: other.targetId })

  // Repeated opening: the same page mounted and removed in a frame, more often than Chrome allows live contexts.
  await send('Page.navigate', { url: base + 'scene.js' }); await sleep(300)
  const cycles = await run(`(async () => { let drawn = 0
    for (let i = 0; i < 24; i++) { const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;width:480px;height:270px'
      f.src = location.origin + '/'; document.documentElement.append(f)
      const seen = () => { const c = f.contentDocument?.querySelector('canvas'); return !!c && c.width === 480 }
      for (let t = 0; t < 300 && !seen(); t++) await new Promise(r => setTimeout(r, 20))
      if (seen()) drawn++; f.remove() } return drawn })()`)
  console.log(`opened and closed ${cycles} of 24 times, each one mounting`)

  const leaks = problems.filter(p => /too many active/i.test(p)).length
  console.log(`warnings about too many live WebGL contexts: ${leaks}`)

  // Lost and restored graphics context, then the same instant again.
  await open(at)
  const calm = problems.length // losing a context on purpose is logged by the browser
  await run(`(async () => { const x = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context')
    x.loseContext(); await new Promise(r => setTimeout(r, 300)); x.restoreContext(); await new Promise(r => setTimeout(r, 500)); dispatchEvent(new Event('resize')) })()`)
  await sleep(700)
  console.log('context lost and restored, picture changed by', await differ(one, await shot()))
  await inject(`HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, { apply: (f, c, a) => /webgl/.test(a[0]) ? null : Reflect.apply(f, c, a) })`)
  await send('Page.navigate', { url: base }); await sleep(1500)
  console.log('without WebGL 2 the page shows:', (await run(`document.querySelector('pre')?.textContent`) ?? 'nothing').split('\n')[0])
  problems.length = calm
  }
  console.log(problems.length ? 'PAGE MESSAGES ' + [...new Set(problems)].join('\n') : 'no page errors or warnings')
} finally {
  socket?.close()
  const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([gone, sleep(3000)])
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {}
}
