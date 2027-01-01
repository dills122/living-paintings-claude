import { smooth } from './paint.js'
import { camera, drowse, paintBase, paintFront, paintGrain, paintLane, sails } from './plates.js'
import { paintFence, paintLinen, paintMud, ripples, wetReach } from './linen.js'
import { cast, cloudShadows, crows, laneTrack, paintCast, smoke } from './people.js'
import { darkness, makeNight } from './night.js'
import { joinCat } from './cat.js'

const SPEED = 12
const HELD = 30000 // reduced motion holds each picture for 2.5 wall seconds
const LAYERS = ['base', 'linen', 'mud', 'fence', 'lane', 'front', 'behind', 'before', 'grain', 'pale']

export function mount(canvas, signal) {
  const ctx = canvas.getContext('2d', { alpha: false })
  let v, scale = 1, still = false, layers = {}, night, keys = {}, cloth, held

  function release() {
    for (const c of Object.values(layers)) c.canvas.width = c.canvas.height = 0
    night?.release(); layers = {}; night = undefined; keys = {}; held = undefined
  }

  function resize({ widthCss, heightCss, dpr }, { renderScale, motion }) {
    still = motion === 'reduced'; held = undefined
    const next = Math.min(dpr, 2) * renderScale
    const W = Math.max(1, Math.round(widthCss * next)), H = Math.max(1, Math.round(heightCss * next))
    if (v && canvas.width === W && canvas.height === H && next === scale) return
    release()
    scale = next; canvas.width = W; canvas.height = H
    v = camera(widthCss, heightCss)
    for (const name of LAYERS) {
      const p = document.createElement('canvas'); p.width = W; p.height = H
      layers[name] = p.getContext('2d'); layers[name].scale(scale, scale)
    }
    paintBase(layers.base, v); paintLane(layers.lane, v); paintFront(layers.front, v, layers.behind, layers.before); paintGrain(layers.grain, v)
    night = makeNight(v)
  }

  // Repaint a cached layer only when the facts it shows have changed.
  function cached(name, facts, paint) {
    const key = JSON.stringify(facts)
    if (key === keys[name]) return
    keys[name] = key
    layers[name].clearRect(0, 0, v.w, v.h)
    return paint(layers[name])
  }
  const lay = name => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layers[name].canvas, 0, 0); ctx.setTransform(scale, 0, 0, scale, 0, 0) }
  const sway = (name, skew) => {
    const { y, s } = v.willow, top = y - 470 * s
    ctx.setTransform(scale, 0, skew * scale, scale, -skew * top * scale, 0); ctx.drawImage(layers[name].canvas, 0, 0, v.w, v.h)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
  }

  function draw(frame) {
    if (!v || signal?.aborted) return
    const { state, active, time, day, signals } = frame, { hour, wind } = signals
    if (still) {
      const beat = Math.floor(time / HELD)
      if (beat === held) return
      held = beat
    }
    // Gestures run in wall seconds so they look natural beside a 12x day.
    const secs = (still ? Math.floor(time / HELD) * HELD : time) / 1000 / SPEED % 86400
    const work = active.filter(e => ['lay', 'roll', 'wet'].includes(e.type)), mend = active.find(e => e.type === 'mend')
    const chase = active.find(e => e.type === 'escape')
    cached('linen', [state.beds, Math.floor(time / 12e5), work.map(e => [e.type, e.data.b ?? e.data.g, Math.round((e.type === 'wet' ? wetReach(state, e) : e.progress) * 140)])],
      c => { cloth = paintLinen(c, v, frame); keys.mud = undefined })
    cached('mud', [state.trails.length, chase ? Math.round(chase.progress * 160) : Math.floor(time / 36e5)], c => paintMud(c, v, frame, cloth.fouled))
    cached('fence', [state.fence, day, mend ? Math.round(mend.progress * 60) : 0], c => paintFence(c, v, frame))
    const crowd = cast(v, frame, secs)
    const cat = joinCat(v, frame, crowd, secs, still), fires = state.vat.filter(at => time - at < 20 * 36e5).length

    lay('base'); sails(ctx, v, secs, wind)
    lay('linen'); ripples(ctx, cloth.webs, secs, wind); lay('mud')
    const work_ = smooth(5.5, 6.5, hour) * (1 - smooth(19, 20.5, hour))
    smoke(ctx, v, v.farm.chimney, v.px(92) * 0.9, secs, wind, 0.4 * Math.max(smooth(5.4, 6, hour) * (1 - smooth(7.5, 8.5, hour)), smooth(16.8, 17.8, hour) * (1 - smooth(20.8, 21.8, hour))))
    // Fouled webs in the vat keep the fires in, so the wash-house steams harder the day after.
    smoke(ctx, v, v.chimney, v.px(52), secs, wind, 0.5 * work_ + 0.22 * fires)
    paintCast(ctx, v, crowd.meadow, crowd.arcs)
    if (hour > 5 && hour < 21) cloudShadows(ctx, v, secs, smooth(5, 6.5, hour) * (1 - smooth(19.5, 21, hour)))
    lay('fence')
    if (crowd.folk > 0.02) crows(ctx, v, secs)
    const lean = (wind - 0.4) * 0.035 + (0.006 + wind * 0.012) * Math.sin(secs * 0.9) + 0.004 * Math.sin(secs * 2.3)
    night.warmth(ctx, hour)
    sway('behind', -lean); lay('lane'); laneTrack(ctx, v, frame)
    paintCast(ctx, v, crowd.back)
    lay('front'); sway('before', -lean * 1.25)
    drowse(ctx, v, secs, smooth(5.5, 5.9, hour) * (1 - smooth(20.1, 20.6, hour)))
    paintCast(ctx, v, crowd.lane)
    // Only cloth that nothing stands in front of may catch the moon.
    if (darkness(hour) > 0.01) cached('pale', [keys.linen, keys.mud, keys.fence, cat?.key], c => {
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(layers.linen.canvas, 0, 0)
      c.globalCompositeOperation = 'destination-out'
      for (const name of ['mud', 'fence', 'behind', 'lane', 'front', 'before']) c.drawImage(layers[name].canvas, 0, 0)
      c.restore()
      c.globalCompositeOperation = 'destination-out'; cat?.cut(c); c.globalCompositeOperation = 'source-over'
    })
    night.paint(ctx, { hour, secs, lantern: crowd.lantern, linen: layers.pale.canvas })
    ctx.globalAlpha = 1 - 0.55 * darkness(hour); lay('grain'); ctx.globalAlpha = 1
  }

  return { resize, draw, dispose() { release(); v = cloth = undefined; canvas.width = canvas.height = 1 } }
}
