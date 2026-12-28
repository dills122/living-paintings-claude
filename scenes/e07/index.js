import {
  CanvasTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix2, Mesh, NoColorSpace, OrthographicCamera,
  PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget
} from 'three'
import { EYE, REGION, TABLE, layer, mix } from './kit.js'
import { drawCloth, drawFlower, drawStain } from './sew.js'
import { TALL, drawWare, hoopFits, hoopSize, hotSpots, painter } from './ware.js'
import { light, paint, settle, vertex } from './light.js'
import { sittingsFor, unpack } from './world.js'

const YEAR = 365.25
const HALF = 15 // half the width of a close-up patch, in centimetres
const REAL = 240000 // world milliseconds in one second of looking
const WARE = ['ware', 'seen', 'cast', 'through']
const uniform = value => ({ value })

export function mount(canvas, signal) {
  const small = Math.min(screen.width, screen.height) < 600
  let renderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
  } catch (cause) {
    throw new Error('What Was Spilled needs WebGL 2, which this browser did not provide.', { cause })
  }
  const fine = Math.min(small ? 8 : 12, renderer.capabilities.maxTextureSize / REGION.w), coarse = small ? 5 : 7, close = small ? 12 : 17
  const patchRegion = { x: -HALF, y: -HALF, w: HALF * 2, h: HALF * 2 }
  const layers = {
    cloth: layer(fine), relief: layer(fine), ware: layer(fine, true),
    seen: layer(fine), cast: layer(coarse), through: layer(coarse),
    patch0: layer(close, true, patchRegion), raise0: layer(close, true, patchRegion),
    patch1: layer(close, true, patchRegion), raise1: layer(close, true, patchRegion)
  }
  const textures = {}
  for (const [name, { canvas: source }] of Object.entries(layers)) {
    const t = textures[name] = new CanvasTexture(source)
    t.colorSpace = NoColorSpace
    t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter
    t.premultiplyAlpha = /ware|patch|raise/.test(name)
    t.anisotropy = 4
  }
  const view = { uOrigin: uniform(new Vector2()), uAcross: uniform(new Vector2()), uDown: uniform(new Vector2()), uRegion: uniform(new Vector4(REGION.x, REGION.y, REGION.w, REGION.h)) }
  const pass = (fragmentShader, uniforms) => new ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms, depthTest: false, depthWrite: false })
  const lit = pass(light, {
    ...view, tCloth: uniform(textures.cloth), tRelief: uniform(textures.relief), tWare: uniform(textures.ware),
    tSeen: uniform(textures.seen), tCast: uniform(textures.cast), tThrough: uniform(textures.through),
    tPatch0: uniform(textures.patch0), tPatch1: uniform(textures.patch1), tRaise0: uniform(textures.raise0), tRaise1: uniform(textures.raise1),
    uPatch0: uniform(new Vector4()), uPatch1: uniform(new Vector4()),
    uEye: uniform(new Vector3(EYE.x, EYE.y, EYE.z)), uTable: uniform(new Vector4(TABLE.x, TABLE.y, TABLE.a, TABLE.b)),
    uSunColor: uniform(new Vector3()), uSkyColor: uniform(new Vector3()), uLampColor: uniform(new Vector3()), uCandleColor: uniform(new Vector3()),
    uLamp: uniform(new Vector3()), uCandle: uniform(new Vector3(155, 35, 19.4)), uMoth0: uniform(new Vector3()), uMoth1: uniform(new Vector3()),
    uSteam: uniform(Array.from({ length: 6 }, () => new Vector3())),
    uSun: uniform(new Vector2(-1, 0)), uTan: uniform(0.4), uClock: uniform(0), uBreeze: uniform(0), uTall: uniform(TALL), uPass: uniform(-1), uWall: uniform(-1)
  })
  const targetOf = mips => new WebGLRenderTarget(4, 4, { type: HalfFloatType, generateMipmaps: mips, minFilter: mips ? LinearMipmapLinearFilter : LinearFilter, magFilter: LinearFilter, depthBuffer: false })
  const fresh = targetOf(false)
  let held = targetOf(true), past = targetOf(true)
  const still = pass(settle, { tNow: uniform(fresh.texture), tPast: uniform(null), uKeep: uniform(0) })
  const dabs = pass(paint, { ...view, tLit: uniform(null), uPixels: uniform(new Vector2()), uDensity: uniform(1), uStroke: uniform(1), uTurn: uniform(new Matrix2()), uFocus: uniform(new Vector4(0, 0, 1, 0)) })
  const quad = new Mesh(new PlaneGeometry(2, 2), lit), stage = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false
  stage.add(quad)
  const keys = {}
  let motion = 'full', gone = false, last = null, flowers = [], known = null

  const changed = (name, key) => keys[name] !== key && (keys[name] = key, true)
  function render(material, target) {
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(stage, camera)
  }

  // A stain that is still changing gets its own small, sharp canvas over the cloth.
  function patch(slot, s, key, draw) {
    lit.uniforms['uPatch' + slot].value.set(s?.x ?? 0, s?.y ?? 0, HALF, s ? 1 : 0)
    if (!s || !changed('patch' + slot, key)) return
    const c = layers['patch' + slot], m = layers['raise' + slot]
    c.wipe(); m.wipe()
    draw(c, m, { ...s, x: 0, y: 0 })
    textures['patch' + slot].needsUpdate = textures['raise' + slot].needsUpdate = true
  }

  function refresh({ state, day, signals: s }, clock) {
    const years = day / YEAR
    if (known !== state.finished) { known = state.finished; flowers = unpack(known) }
    const current = state.waiting[0], upset = state.waiting.find(w => w.day === state.tonight)
    const hooped = current && current !== upset ? current : null
    const dry = state.waiting.filter(w => w !== hooped && w !== upset)
    // Washing fades the thread slowly, so the whole cloth is repainted at most once a season.
    if (changed('cloth', `${state.count}/${dry.map(w => w.day)}/${Math.floor(day / 91)}`)) {
      drawCloth(layers.cloth, layers.relief, flowers, dry, day)
      textures.cloth.needsUpdate = textures.relief.needsUpdate = true
    }
    const steps = current ? Math.max(260, sittingsFor(current) * 4) : 1, step = Math.floor(s.stitched * steps)
    patch(0, hooped, `${hooped?.day}/${step}`, (c, m, at) => { drawStain(c, at, 1); drawFlower(c, m, at, step / steps, 0) })
    const grow = Math.round(Math.pow(s.spreading, 0.45) * 60) / 60
    patch(1, upset, `${upset?.day}/${grow}`, (c, m, at) => drawStain(c, at, 1.1, Math.max(0.05, grow), 1))

    // The needle dips and rises while somebody is sewing; otherwise it is parked upright in the cloth.
    const stroke = s.sewing && motion === 'full' ? Math.round((0.5 - 0.5 * Math.cos(clock * 1.9)) * 5) / 5 : 0.2
    const scene = {
      table: state.table, laid: Math.round(s.laid * 14) / 14, served: s.served > 0.5 ? 1 : 0, eaten: Math.round(s.eaten * 8) / 8, years,
      current: hooped, stitched: step / steps, lift: stroke, upset, upsetSize: upset ? upset.r * Math.round(grow * 6) / 6 : 0, salted: state.salt,
      astray: state.astray, cat: s.cat, breath: s.cat && motion === 'full' ? Math.round((0.5 + 0.5 * Math.sin(clock * 1.7)) * 5) / 5 : 0
    }
    const seated = Math.floor(years * 10)
    if (changed('ware', JSON.stringify([scene.table, scene.laid, scene.served, scene.eaten, hooped?.day, scene.stitched, stroke, upset?.day, scene.upsetSize, scene.salted, scene.astray, scene.cat, scene.breath, seated]))) {
      layers.ware.wipe(); layers.seen.wipe('#000'); layers.cast.wipe('#000'); layers.through.wipe('#000')
      drawWare(painter(layers.ware, layers.seen, layers.cast, layers.through), scene)
      for (const name of WARE) textures[name].needsUpdate = true
    }
    const spot = hooped && hoopFits(hooped, state.table, years) ? hooped : upset
    dabs.uniforms.uFocus.value.set(spot?.x ?? -999, spot?.y ?? -999, spot ? hoopSize(spot) + 0.3 : 1, 0)
    const spots = s.served > 0.5 && s.eaten < 0.6 ? hotSpots(state.table, years) : []
    lit.uniforms.uSteam.value.forEach((v, i) => {
      const h = spots[i], f = h ? EYE.z / (EYE.z - h[2]) : 1
      if (h) v.set(EYE.x + (h[0] - EYE.x) * f, EYE.y + (h[1] - EYE.y) * f, 0.75 * (1 - s.eaten / 0.6)); else v.set(0, 0, 0)
    })
  }

  function illuminate(s, clock) {
    const u = lit.uniforms, full = motion === 'full'
    u.uWall.value = s.west ? -1 : 1
    u.uSun.value.set((s.west ? -1 : 1) * Math.cos(s.azimuth), -Math.sin(s.azimuth))
    u.uTan.value = Math.tan(s.elevation * Math.PI / 180)
    const low = 1 - Math.min(1, s.elevation / 45), day = s.daylight
    if (s.moon) u.uSunColor.value.set(0.30, 0.39, 0.55).multiplyScalar(s.strength * (1 - 0.8 * s.lamp))
    else u.uSunColor.value.set(0.88, 0.68 - low * 0.13, 0.38 - low * 0.16).multiplyScalar(s.strength * (1 - 0.3 * Math.max(0, s.cloud - 0.6)))
    const dusk = Math.max(0, 1 - Math.abs(day - 0.5) * 2)
    const [r, g, b] = mix(mix([0.105, 0.135, 0.25], [0.37, 0.39, 0.60], day), [0.36, 0.28, 0.44], dusk * 0.5)
    u.uSkyColor.value.set(r, g, b).multiplyScalar(1 - 0.28 * s.lamp * (1 - day))
    u.uLampColor.value.set(1.06, 0.68, 0.31).multiplyScalar(s.lamp * (1 - 0.45 * day))
    u.uLamp.value.set(EYE.x - 6 + (full ? Math.sin(clock * 0.9) * (1.4 + 2.6 * s.breeze) : 0), EYE.y + (full ? Math.cos(clock * 0.7) * (0.8 + 1.4 * s.breeze) : 0), 62)
    const flicker = full ? 0.86 + 0.09 * Math.sin(clock * 9.1) + 0.07 * Math.sin(clock * 14.7 + 1.3) : 0.9
    u.uCandleColor.value.set(0.80, 0.42, 0.15).multiplyScalar(s.candle * flicker * (1 - 0.72 * day))
    const flying = full && s.lamp > 0.6 && day < 0.4
    const fly = (v, k, on) => v.set(
      EYE.x - 6 + Math.sin(clock * (0.36 + k * 0.09) + k * 2) * (36 + 16 * Math.sin(clock * 0.17 + k)) + Math.sin(clock * 1.9 + k) * 5,
      EYE.y + Math.cos(clock * (0.45 + k * 0.08) + k) * (24 + 9 * Math.cos(clock * 0.21 + k)) + Math.cos(clock * 2.2 + k * 3) * 4,
      on ? 1 + k + Math.sin(clock * 0.8 + k) * 0.8 : 0)
    fly(u.uMoth0.value, 1, flying); fly(u.uMoth1.value, 2.6, flying && s.breeze < 0.55)
    u.uClock.value = clock
    u.uBreeze.value = s.breeze
    u.uPass.value = s.pass
  }

  function dispose() {
    if (gone) return
    gone = true
    signal?.removeEventListener('abort', dispose)
    for (const t of Object.values(textures)) t.dispose()
    for (const { canvas: c } of Object.values(layers)) c.width = c.height = 0
    for (const x of [lit, still, dabs, quad.geometry, fresh, held, past, renderer]) x.dispose()
  }
  signal?.addEventListener('abort', dispose, { once: true })

  return {
    resize({ widthCss, heightCss, dpr }, options = {}) {
      motion = options.motion ?? 'full'
      // The dabs are far coarser than a pixel, so a very dense screen gains nothing beyond this width.
      const ratio = Math.min(dpr, 2, 2400 / Math.max(widthCss, heightCss, 1)) * (options.renderScale ?? 1)
      renderer.setPixelRatio(1)
      renderer.setSize(Math.max(1, Math.round(widthCss * ratio)), Math.max(1, Math.round(heightCss * ratio)), false)
      const { width: w, height: h } = canvas, share = Math.min(1, 1700 / Math.max(w, h))
      const lw = Math.max(1, Math.round(w * share)), lh = Math.max(1, Math.round(h * share))
      for (const t of [fresh, held, past]) t.setSize(lw, lh)
      last = null
      const tall = h > w
      // Straight down, the table can turn with the screen and lose nothing.
      const long = tall ? h : w, short = tall ? w : h
      const density = Math.max(short / (tall ? 119 : 132), long / 246), cx = tall ? Math.max(-8 + long / density / 2, 114) : long / density / 2 - 1
      view.uOrigin.value.set(cx - long / density / 2, tall ? 60 + short / density / 2 : 60 - short / density / 2)
      if (tall) { view.uAcross.value.set(0, -short / density); view.uDown.value.set(long / density, 0) }
      else { view.uAcross.value.set(long / density, 0); view.uDown.value.set(0, short / density) }
      dabs.uniforms.uTurn.value.set(...(tall ? [0, -1, 1, 0] : [1, 0, 0, 1]))
      dabs.uniforms.uPixels.value.set(lw, lh)
      dabs.uniforms.uDensity.value = density * lw / w
      dabs.uniforms.uStroke.value = density
    },
    draw(frame) {
      if (gone) return
      // Seconds of looking, wrapped so the shader keeps its precision.
      const clock = motion === 'reduced' ? 0 : frame.time / REAL % 3600
      refresh(frame, clock)
      illuminate(frame.signals, clock)
      const gap = last === null ? Infinity : (frame.time - last) / REAL
      last = frame.time
      render(lit, fresh)
      still.uniforms.uKeep.value = gap >= 0 && gap < 1.5 ? Math.exp(-gap / 0.2) : 0
      still.uniforms.tPast.value = past.texture
      render(still, held)
      dabs.uniforms.tLit.value = held.texture
      render(dabs, null)
      ;[held, past] = [past, held]
    },
    dispose
  }
}
