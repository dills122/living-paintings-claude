// Drives desktop Chrome on macOS through what a visitor's browser does to the piece: a lost graphics context, twenty
// openings and closings, a hidden tab, resizing, reduced motion and no WebGL. Pictures are compared pixel for pixel.
//   npm run preview -- e02                                  (in one terminal)
//   node scenes/e02/browser.check.mjs http://127.0.0.1:PORT/  (the live address it prints)
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
const [base] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms))
const profile = mkdtempSync(join(tmpdir(), 'e02-check-'))
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--hide-scrollbars', '--window-size=1600,900', 'about:blank'], { stdio: 'ignore' })
try {
  const file = join(profile, 'DevToolsActivePort'); for (let i = 0; i < 100 && !existsSync(file); i++) await sleep(100); await sleep(150)
  const port = readFileSync(file, 'utf8').split('\n')[0]
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r)
  let id = 0; const wait = new Map(), errors = []
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { wait.get(m.id)(m.result ?? m.error); wait.delete(m.id) } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description) ; else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map(a => a.value ?? a.description).join(' ')) }
  const send = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  const run = async e => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value
  const shot = async () => { const b = Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'); return createHash('sha256').update(b).digest('hex').slice(0, 12) }
  const size = (w, h, d = 1) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: d, mobile: false })
  const load = async u => { await send('Page.navigate', { url: u }); for (let i = 0; i < 60; i++) { await sleep(120); if (await run(`(()=>{const c=document.querySelector('canvas');return document.readyState==='complete'&&c&&c.width!==300})()`)) break } await sleep(900) }
  await send('Runtime.enable'); await send('Page.enable'); await size(1600, 900)
  const pin = t => run(`Date.now=()=>${t}`), T0 = Date.parse('2026-12-28T05:26:00Z'), T1 = Date.parse('2026-12-28T05:31:00Z')
  await load(base)
  console.log('renderer:', await run(`(()=>{const g=document.querySelector('canvas').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e.UNMASKED_RENDERER_WEBGL)})()`))
  console.log('frame pacing over 8 s:', await run(`new Promise(done=>{const g=[];let l=performance.now(),s=l;(function f(t){g.push(t-l);l=t;t-s<8000?requestAnimationFrame(f):done((g.shift(),g.sort((a,b)=>a-b),'median '+g[g.length>>1].toFixed(1)+' ms, p95 '+g[Math.floor(g.length*.95)].toFixed(1)+' ms, worst '+g.at(-1).toFixed(1)+' ms, '+g.length+' frames'))})(s)})`))
  // Context loss and recovery, with the clock pinned so that the two pictures must match.
  await pin(T0); await sleep(500); const c0 = await shot()
  await run(`window.x=document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');x.loseContext()`); await sleep(500); const lost = await run(`document.querySelector('canvas').getContext('webgl2').isContextLost()`)
  await run(`x.restoreContext()`); await sleep(1500); const c1 = await shot(); console.log('context lost (' + lost + ') and restored:', c0 === c1 ? 'IDENTICAL' : 'DIFFERENT')
  // Open and close twenty times in one page.
  const heap = async () => { await send('HeapProfiler.collectGarbage'); const { metrics } = await send('Performance.getMetrics'); return (metrics.find(m => m.name === 'JSHeapUsedSize').value / 1048576).toFixed(1) + ' MB' }
  await send('Performance.enable'); await load(base)
  const cycle = n => run(`(async()=>{const m=await import('/scene.js');for(let i=0;i<${n};i++){window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false}));const c=document.createElement('canvas');document.querySelector('canvas').replaceWith(c);await m.start();await new Promise(r=>setTimeout(r,160))}})()`)
  await cycle(4); const h0 = await heap(); await cycle(16); const h1 = await heap()
  await pin(T0); await sleep(600); const re = await shot()
  console.log('opened and closed 20 times: heap after 4', h0, 'after 20', h1 + ', picture against a single opening:', re === c0 ? 'IDENTICAL' : 'DIFFERENT')
  // Hide, let time pass, resume.
  await load(base); await run(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))`)
  await sleep(300); const s0 = await shot(); await sleep(1500); console.log('hidden: nothing drawn', s0 === await shot())
  await pin(T1); await run(`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))`); await sleep(900); const resumed = await shot()
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `Date.now=()=>${T1}` })
  await load('about:blank'); await load(base); const opened = await shot(); console.log('resumed against opened fresh, same moment:', resumed === opened ? 'IDENTICAL' : 'DIFFERENT')
  await size(390, 844); await sleep(700); await size(1024, 768, 2); await sleep(700); await size(1600, 900); await sleep(900); console.log('resized to phone, 1024x768@2 and back:', (await shot()) === opened ? 'IDENTICAL' : 'DIFFERENT')
  const reduce = v => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: v }] })
  await reduce('reduce'); await sleep(900); const r0 = await shot(); await reduce('no-preference'); await sleep(900)
  console.log('reduced motion draws its own picture:', r0 !== opened, 'and turning it off returns to the first:', (await shot()) === opened ? 'IDENTICAL' : 'DIFFERENT')
  console.log('page errors so far:', errors.length ? [...new Set(errors)].slice(0, 5) : 'none')
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `const G=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return /webgl/.test(k)?null:G.call(this,k,...a)}` })
  await load(base); console.log('without WebGL the page says:', JSON.stringify((await run('document.body.innerText'))?.slice(0, 160)))
  ws.close()
} finally { const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([gone, sleep(3000)]); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {} }
