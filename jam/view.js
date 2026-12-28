import { buildWorld, worldTime } from './runtime.js'

// The review query belongs to this private preview only.
export async function preview(manifest, definition, mount) {
  const canvas = document.querySelector('canvas')
  const world = buildWorld(manifest, definition)
  const at = new URLSearchParams(location.search).get('at')
    ?? (manifest.id === 'starter' ? manifest.reviewUTC[0] : null)
  const fixed = at === null ? null : Date.parse(at)
  const read = () => world.at(fixed ?? worldTime(manifest))
  read()
  const controller = new AbortController()
  const { signal } = controller
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let pending, mounted, last
  const interval = 1000 / 24
  window.addEventListener('pagehide', event => {
    if (event.persisted) return
    controller.abort()
    cancelAnimationFrame(pending)
    mounted?.dispose()
  })
  mounted = await mount(canvas, signal)
  if (signal.aborted) return mounted.dispose()

  function tick(timestamp) {
    if (document.hidden || signal.aborted) return
    if (last === undefined || timestamp - last >= interval) {
      mounted.draw(read())
      last = last === undefined ? timestamp : timestamp - (timestamp - last) % interval
    }
    if (fixed === null) pending = requestAnimationFrame(tick)
  }

  function refresh() {
    cancelAnimationFrame(pending)
    if (document.hidden) return
    mounted.resize({
      widthCss: canvas.clientWidth, heightCss: canvas.clientHeight, dpr: devicePixelRatio
    }, {
      renderScale: 1, motion: motion.matches ? 'reduced' : 'full'
    })
    last = undefined
    tick(performance.now())
  }
  window.addEventListener('resize', refresh, { signal })
  window.addEventListener('pageshow', refresh, { signal })
  document.addEventListener('visibilitychange', refresh, { signal })
  motion.addEventListener('change', refresh, { signal })
  refresh()
}
