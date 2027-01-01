import * as THREE from 'three'
import { HOUSES, LONG } from './world.js'
import { drawFacades } from './facades.js'
import { POOL, LIP, layHouses, terraceGeometry, groundGeometries, waterGeometry } from './terrace.js'
import { PATH, waitingPlaces, walk, stage, span, figureTexture, poleTexture, porterVertex, porterFragment } from './porter.js'
import * as glsl from './shaders.js'
import { cat } from './cat.js'

const DAY = 86_400_000
const STEP = 1_800_000 // world time between footfalls, five seconds at 360x
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const mix = (a, b, t) => a + (b - a) * t
const ease = t => t * t * (3 - 2 * t)

// Muted fronts between grey-violet and ochre.
const WALLS = [
  [0.29, 0.27, 0.32], [0.36, 0.32, 0.27], [0.26, 0.275, 0.33], [0.33, 0.285, 0.30], [0.385, 0.335, 0.275],
  [0.26, 0.26, 0.30], [0.335, 0.31, 0.32], [0.30, 0.27, 0.285], [0.365, 0.325, 0.29], [0.265, 0.275, 0.32],
  [0.315, 0.275, 0.295], [0.375, 0.325, 0.265], [0.275, 0.275, 0.315], [0.345, 0.305, 0.30], [0.28, 0.26, 0.31]
]

// Framing for wide and tall windows. Lengths are in CSS pixels of the picture.
// The lens is shifted, not tilted, so every wall stays upright.
function framing(w, h) {
  if (w / h > 0.95) {
    const s = Math.min(h / 900, w / 1330)
    return {
      reach: 1.86, stretch: 1, hand: 0.85, man: 1.12, eye: [0, 7.6, 25.8], focal: 945 * s, horizon: h * 0.462,
      moon: [w / 2, h * 0.2, 110 * s], pool: [w / 2, h * 0.462 + 330 * s, 92 * s], squash: 0.31
    }
  }
  const s = Math.min(w / 390, h / 760)
  return {
    reach: 1.34, stretch: 1.62, hand: 0.42, man: 1.9, eye: [0, 25.5, 46], focal: 602 * s, horizon: h * 0.385,
    moon: [w / 2, h * 0.187, 92 * s], pool: [w / 2, h * 0.385 + 352 * s, 55 * s], squash: 0.23
  }
}

export function mount(canvas, signal) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.autoClear = false
  const owned = [renderer]
  const own = thing => (owned.push(thing), thing)

  const camera = new THREE.PerspectiveCamera()
  const target = samples => own(new THREE.WebGLRenderTarget(4, 4, { samples, type: THREE.UnsignedByteType }))
  const reflection = target(4), picture = target(4)

  const { toneCanvas, lightCanvas } = drawFacades(HOUSES)
  const texture = source => {
    const t = own(new THREE.CanvasTexture(source))
    t.colorSpace = THREE.NoColorSpace
    t.anisotropy = 8
    return t
  }
  const tone = texture(toneCanvas), light = texture(lightCanvas)

  const zeros = () => Array(HOUSES).fill(0)
  const material = (vertexShader, fragmentShader, uniforms, extra) => own(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, side: THREE.DoubleSide, ...extra
  }))
  const u = value => ({ value })
  const shared = {
    uTime: u(0), uNight: u(1), uMist: u(0), uSize: u(new THREE.Vector2()), uDpr: u(1),
    uHorizon: u(0), uPixels: u(new THREE.Vector2()), uHaze: u(new THREE.Vector3()), uPool: u(POOL), uHand: u(1)
  }
  const lit = u(zeros()), pale = u(zeros()), open = u(zeros()), none = u(zeros())
  const lamp = u(new THREE.Vector4()), carry = u(new THREE.Vector3())
  const screen = own(new THREE.PlaneGeometry(2, 2))

  const sky = (slices, memory) => material(glsl.skyVertex, glsl.skyFragment, {
    ...shared, uMoon: u(new THREE.Vector3()), uSlice: slices, uFull: u(1), uMemory: u(memory)
  }, { depthTest: false, depthWrite: false })
  const now = u(zeros()), always = u(Array(HOUSES).fill(1))
  const skyNow = sky(now, 0), skyThen = sky(always, 1)

  const walls = u(WALLS.map(c => new THREE.Vector3(...c)))
  const front = (mirror, isLit, isPale, isOpen) => material(glsl.houseVertex, glsl.houseFragment, {
    ...shared, uMirror: u(mirror), uLit: isLit, uPale: isPale, uOpen: isOpen, uLamp: lamp, uCarry: carry, uWall: walls, uTone: u(tone), uLight: u(light)
  })
  const housesNow = front(1, lit, pale, open)
  // The water only ever knew the first night: no lit window, no bleached wall.
  const housesThen = front(-0.3, none, none, none)

  const mesh = (geometry, mat, order) => {
    const m = new THREE.Mesh(geometry, mat)
    m.frustumCulled = false
    m.renderOrder = order
    return m
  }
  // The cat above, and the cat the water remembers.
  const puss = mirror => mesh(own(new THREE.BufferGeometry()), material(glsl.catVertex, glsl.catFragment, { ...shared, uMirror: u(mirror), uRoof: u(0) }), 3)
  const catNow = puss(1), catThen = puss(-0.3)
  function pose(puss, { place, facing, white, roof }) {
    const g = puss.geometry, put = (name, values, size) => {
      if (!g.attributes[name]) g.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
      else { g.attributes[name].array.set(values); g.attributes[name].needsUpdate = true }
    }
    put('position', place, 3); put('normal', facing, 3); put('aWhite', white, 1)
    puss.material.uniforms.uRoof.value = roof
  }

  const doors = u(Array.from({ length: HOUSES }, () => new THREE.Vector4()))
  const ground = material(glsl.groundVertex, glsl.groundFragment, {
    ...shared, uLit: lit, uPale: pale, uOpen: open, uDoor: doors, uLamp: lamp, uCarry: carry
  },
    { transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
  const steps = u(Array.from({ length: 6 }, () => new THREE.Vector4())), wake = u(1)
  const water = material(glsl.groundVertex, glsl.waterFragment, {
    ...shared, uReflection: u(reflection.texture), uStep: steps, uWake: wake, uLamp: lamp
  })
  const feet = u(new THREE.Vector4(0, 0, 0, 1))
  const cutout = figure => material(porterVertex, porterFragment,
    { ...shared, uFeet: feet, uCut: u(new THREE.Vector4()), uFigure: u(own(figure)) },
    { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
  const figure = cutout(figureTexture()), pole = cutout(poleTexture())
  const paper = material(glsl.skyVertex, glsl.paperFragment, {
    ...shared, uPicture: u(picture.texture), uFall: u(new THREE.Vector4()), uFallId: u(0), uFallTurn: u(0), uFallGlow: u(0),
    uTrail: u(new THREE.Vector4()), uFlame: u(new THREE.Vector4())
  }, { depthTest: false, depthWrite: false })

  const empty = own(new THREE.BufferGeometry())
  const terraceNow = mesh(empty, housesNow, 3), terraceThen = mesh(empty, housesThen, 1)
  const card = own(new THREE.PlaneGeometry(1, 1))
  const above = new THREE.Scene(), below = new THREE.Scene(), final = new THREE.Scene()
  above.add(mesh(screen, skyNow, 0))
  for (const g of groundGeometries()) above.add(mesh(own(g), ground, 1))
  above.add(mesh(own(waterGeometry()), water, 2), terraceNow,
    catNow, mesh(card, pole, 4), mesh(card, figure, 5))
  below.add(mesh(screen, skyThen, 0), terraceThen, catThen)
  final.add(mesh(screen, paper, 0))

  let houses = [], places = [], terrace, reach
  function build(view) {
    if (reach === view.reach) return
    reach = view.reach
    houses = layHouses(reach, view.stretch)
    places = waitingPlaces(houses, view.eye, reach)
    terrace?.dispose()
    terraceNow.geometry = terraceThen.geometry = terrace = terraceGeometry(houses)
    houses.forEach(({ out: [x, z], left, right }, i) =>
      doors.value[i].set((left[0] + right[0]) / 2, (left[1] + right[1]) / 2, -x, -z))
  }

  let view, dpr = 1, width = 1, height = 1, still = false
  const point = new THREE.Vector3()
  const project = (x, y, z) => {
    point.set(x, y, z).project(camera)
    return [(point.x * 0.5 + 0.5) * width, (0.5 - point.y * 0.5) * height]
  }

  function dispose() {
    terrace?.dispose()
    terrace = undefined
    while (owned.length) owned.pop().dispose()
  }
  signal?.addEventListener('abort', dispose, { once: true })

  return {
    resize(size, { renderScale = 1, motion = 'full' } = {}) {
      width = Math.max(1, size.widthCss)
      height = Math.max(1, size.heightCss)
      dpr = Math.min(size.dpr || 1, 2) * renderScale
      still = motion === 'reduced'
      renderer.setPixelRatio(dpr)
      renderer.setSize(width, height, false)
      const W = Math.round(width * dpr), H = Math.round(height * dpr)
      reflection.setSize(W, H)
      picture.setSize(W, H)
      view = framing(width, height)
      build(view)
      shared.uHand.value = view.hand
      camera.position.set(...view.eye)
      camera.updateMatrixWorld()
      const near = 1, far = 200, k = near / view.focal
      camera.projectionMatrix.makePerspective(-width / 2 * k, width / 2 * k, view.horizon * k, (view.horizon - height) * k, near, far)
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      shared.uSize.value.set(width, height)
      shared.uPixels.value.set(W, H)
      shared.uDpr.value = dpr
      shared.uHorizon.value = view.horizon
      skyNow.uniforms.uMoon.value.set(...view.moon)
      skyThen.uniforms.uMoon.value.set(...view.pool)
      housesThen.uniforms.uMirror.value = catThen.material.uniforms.uMirror.value = -view.squash
    },
    draw({ time, day, dayProgress, state, active, signals }) {
      const { night, mist } = signals
      // Wall seconds at the published 360x, wrapped so shader floats stay precise.
      shared.uTime.value = still ? 0 : (time / 360_000) % 3600
      shared.uNight.value = night
      shared.uMist.value = mist
      shared.uHaze.value.set(mix(0.66, 0.40, night), mix(0.62, 0.375, night), mix(0.57, 0.39, night))
      state.slices.forEach((where, i) => {
        now.value[i] = where === 'sky' ? 1 : 0
        lit.value[i] = where === 'house' ? 1 : 0
        pale.value[i] = state.pale[i]
        open.value[i] = 0
      })

      const event = active.find(e => e.type === 'handover')
      const { kind, house, was } = state.tonight
      // Reduced motion shows the same history as a series of held poses, one an hour (ten seconds).
      const hold = (share, hours) => still ? Math.floor(share * hours + 1e-6) / hours : share
      const progress = event ? hold(event.progress, LONG) : 0
      const act = event ? stage(kind, progress) : null
      if (act) {
        open.value[house] = act.door
        if (act.lamp !== null) lit.value[house] = act.lamp
        // Walls change while he stands there, not at the stroke of the hour.
        pale.value[house] = mix(was, state.pale[house], span(progress, 0.2, 0.9))
        if (kind === 'refuse') lit.value[house] = 1 + 0.10 * span(progress, 0.15, 0.3) * (1 - span(progress, 0.7, 0.9))
      }

      const man = view.man, spot = walk(day, hold(dayProgress, 24), places)
      const px = PATH * Math.sin(spot.angle), pz = -PATH * Math.cos(spot.angle)
      // He turns where the rim turns back on screen, not at its true widest point.
      const facing = !spot.walking || Math.cos(spot.angle) > -PATH / view.eye[2] ? 1 : -1
      const bob = spot.walking && !still ? 0.05 * man * Math.abs(Math.sin(time / STEP * Math.PI * 4)) : 0
      const raise = (act?.lift ?? 0) * 1.3 * man
      const side = facing * 0.56 * man
      feet.value.set(px, LIP + bob, pz, facing)
      figure.uniforms.uCut.value.set(1.2 * man, 2.4 * man, 0, 0)
      pole.uniforms.uCut.value.set(2.3 * man, 4.6 * man, 0.56 * man, raise)
      lamp.value.set(px + side, LIP + bob + 1.30 * man, pz, mix(0.45, 1, night))
      const scale = view.focal / (view.eye[2] - pz) // CSS pixels per world unit where he stands
      const flame = project(lamp.value.x, lamp.value.y, pz)
      paper.uniforms.uFlame.value.set(flame[0], flame[1], Math.max(1.6, 0.105 * man * scale), mix(0.7, 1, night))

      // She looks up after a slice while it is in the sky.
      const slice = act?.slice, high = slice?.from === 'sky' ? span(slice.t, 0, 0.1) * (1 - slice.t) : slice?.to === 'sky' ? slice.t * (1 - span(slice.t, 0.9, 1)) : 0
      const since = (day + dayProgress) * DAY
      pose(catNow, cat(since, houses, man, high, still))
      pose(catThen, cat(since, houses, man, 0, still, true))

      const fall = paper.uniforms.uFall.value
      fall.set(0, 0, 1, 0)
      let full = now.value.reduce((sum, here) => sum + here, 0)
      carry.value.set(px, pz, 0)
      if (act?.slice) {
        const { from, to, t } = act.slice, h = houses[house]
        const [mx, my, mr] = view.moon
        const hx = (h.left[0] + h.right[0]) / 2, hz = (h.left[1] + h.right[1]) / 2
        const places = {
          sky: [mx + ((house + 0.5) * 2 / HOUSES - 1) * mr, my, mr],
          pole: [...project(px + side, LIP + 4.95 * man + raise, pz), 0.62 * man * scale],
          window: [...project(hx, h.height * 0.55, hz), 0.17 * h.height * view.focal / (view.eye[2] - hz)]
        }
        const a = places[from], b = places[to], long = from === 'sky' || to === 'sky'
        const arc = long ? Math.sin(Math.PI * t) : 0, lean = Math.sign(places.pole[0] - mx || 1)
        const x = mix(a[0], b[0], t) + arc * mr * 0.42 * lean, y = mix(a[1], b[1], t)
        fall.set(x, y, a[2] * Math.pow(b[2] / a[2], Math.pow(t, long && to === 'pole' ? 1.6 : 0.62)), 1 - (to === 'window' ? span(t, 0.8, 1) : 0) - (from === 'window' ? 1 - span(t, 0, 0.2) : 0))
        paper.uniforms.uTrail.value.set(long ? places.sky[0] : x, long ? my : y, x, y)
        paper.uniforms.uFallId.value = house
        paper.uniforms.uFallTurn.value = arc * 0.55 * lean
        // It brightens only once it is clear of the moon, and dims again as it goes home.
        const clear = from === 'sky' ? span(t, 0, 0.3) : to === 'sky' ? 1 - span(t, 0.7, 1) : 1
        paper.uniforms.uFallGlow.value = clear
        full += 1 - clear
        // Whatever he carries lights the walls and stones around him.
        carry.value.z = from === 'pole' && to === 'sky' ? Math.pow(1 - t, 3) : to === 'pole' ? Math.pow(t, 3) : 1 - t
      }

      skyNow.uniforms.uFull.value = full / HOUSES

      steps.value.forEach((ring, j) => {
        const at = (Math.floor(time / STEP) - j) * STEP, rel = (at - time) / DAY + dayProgress
        const d = day + Math.floor(rel), age = (time - at) / 360_000
        if (still || d < 0) return ring.set(0, 0, 0, 0)
        const foot = walk(d, rel - Math.floor(rel), places)
        const force = (foot.walking ? 1 : 0.35) * Math.min(1, age / 0.8) * Math.exp(-age * 0.10) * clamp((30 - age) / 8)
        ring.set(PATH * Math.sin(foot.angle), -PATH * Math.cos(foot.angle), age * 0.85, force)
      })
      wake.value = still ? 0.4 : 1
      renderer.setRenderTarget(reflection)
      renderer.clear()
      renderer.render(below, camera)
      renderer.setRenderTarget(picture)
      renderer.clear()
      renderer.render(above, camera)
      renderer.setRenderTarget(null)
      renderer.render(final, camera)
    },
    dispose
  }
}
