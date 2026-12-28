// One live painting at a time. Opening another releases the previous one first.
const interval = 1000 / 24
const motion = matchMedia('(prefers-reduced-motion: reduce)')

export function play(id, stage, { onReady, onError }) {
  const controller = new AbortController()
  const { signal } = controller
  const canvas = document.createElement('canvas')
  stage.replaceChildren(canvas)
  let painting, clock, pending, last, size, onScreen = true

  function tick(timestamp) {
    if (document.hidden || !onScreen || signal.aborted) return
    if (last === undefined || timestamp - last >= interval) {
      painting.draw(clock.frame())
      last = last === undefined ? timestamp : timestamp - (timestamp - last) % interval
    }
    pending = requestAnimationFrame(tick)
  }

  function refresh() {
    cancelAnimationFrame(pending)
    if (document.hidden || !onScreen || signal.aborted) return
    size = canvas.clientWidth + 'x' + canvas.clientHeight
    painting.resize(
      { widthCss: canvas.clientWidth, heightCss: canvas.clientHeight, dpr: Math.min(devicePixelRatio, 2) },
      { renderScale: 1, motion: motion.matches ? 'reduced' : 'full' }
    )
    last = undefined
    tick(performance.now())
  }

  function stop() {
    if (signal.aborted) return
    controller.abort()
    cancelAnimationFrame(pending)
    painting?.dispose()
    painting = undefined
    canvas.remove()
  }

  async function start() {
    const entry = await import(`./entries/${id}.js`)
    // Let the loading message reach the screen before the first read of the world blocks the page.
    await new Promise(done => setTimeout(done, 60))
    if (signal.aborted) return
    clock = entry.open()
    clock.frame()
    const mounted = await entry.mount(canvas, signal)
    if (signal.aborted) return mounted.dispose()
    painting = mounted
    // Follow the frame's size, and stop drawing while the painting is scrolled out of view.
    const frame = new ResizeObserver(() => { if (size !== canvas.clientWidth + 'x' + canvas.clientHeight) refresh() })
    const view = new IntersectionObserver(([entry]) => { if (onScreen !== entry.isIntersecting) { onScreen = entry.isIntersecting; refresh() } })
    frame.observe(canvas); view.observe(canvas)
    signal.addEventListener('abort', () => { frame.disconnect(); view.disconnect() })
    addEventListener('pageshow', refresh, { signal })
    document.addEventListener('visibilitychange', refresh, { signal })
    motion.addEventListener('change', refresh, { signal })
    refresh()
    onReady(clock)
  }

  start().catch(error => {
    if (signal.aborted) return
    console.error(error)
    stop()
    onError()
  })
  return stop
}
