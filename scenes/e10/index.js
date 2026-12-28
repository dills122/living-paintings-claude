import * as THREE from 'three'
import {
  COUNT, ROWS, DEEP, YEAR, WALK, treeX, treeZ, potX, potZ, potOrder, potSources, reach, walkerAt, puffs, drift, ground
} from './orchard.js'
import { paintTree, paintFigure, paintProps, generator } from './atlas.js'
import * as glsl from './shaders.js'

const FW = 72, FD = 64 // smoke field cells across and deep
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// 1 between a and b, easing over about an hour at each end.
const bump = (x, a, b) => smooth(a, a + 0.8, x) * (1 - smooth(b - 0.8, b, x))

export function mount(canvas, signal) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.autoClear = false
  const bin = []
  const keep = thing => { bin.push(thing); return thing }
  const scene = new THREE.Scene(), last = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 1, 400)
  const target = keep(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }))
  const quad = keep(new THREE.PlaneGeometry(2, 2))

  // Smoke density, ember glow, pale litter and dark soil, as seen from above.
  const cells = new Uint16Array(FW * FD * 4)
  const density = new Float32Array(FW * FD), glow = new Float32Array(FW * FD)
  const pale = new Float32Array(FW * FD), soil = new Float32Array(FW * FD)
  const fieldMap = keep(new THREE.DataTexture(cells, FW, FD, THREE.RGBAFormat, THREE.HalfFloatType))
  fieldMap.minFilter = fieldMap.magFilter = THREE.LinearFilter

  const shared = {
    uField: { value: fieldMap }, uSky: { value: 1 }, uHaze: { value: 0.0105 }, uMist: { value: 0.03 },
    uDrift: { value: new THREE.Vector2() }, uLamp: { value: new THREE.Vector3() }, uClock: { value: 0 }, uStep: { value: 1 },
    uHorizon: { value: 0.7 }, uAspect: { value: 1.78 }, uDay: { value: 0 }, uDusk: { value: 0 }, uCloud: { value: 0 },
    uSnow: { value: 0 }, uTurn: { value: 0 }, uGreen: { value: 0 }, uMoon: { value: 0 }, uNear: { value: 0 },
    uMown: { value: [0, 0, 0, 0, 0, 0] }, uScythe: { value: new THREE.Vector2(-1, 0) },
    uLean: { value: 0.5 }, uHearth: { value: 1 }
  }
  const material = (source, uniforms = {}, blending = true) => keep(new THREE.ShaderMaterial({
    vertexShader: source.vertex, fragmentShader: source.fragment, uniforms: { ...shared, ...uniforms },
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    blending: blending ? THREE.CustomBlending : THREE.NoBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  }))
  let order = 0
  const add = (geometry, mat, to = scene) => {
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = order++
    to.add(mesh)
    return mesh
  }
  const instances = (base, n, attributes) => {
    const g = keep(new THREE.InstancedBufferGeometry())
    g.index = base.index
    g.attributes.position = base.attributes.position
    g.attributes.uv = base.attributes.uv
    for (const [name, size] of attributes) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size)
      a.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute(name, a)
    }
    g.instanceCount = n
    return g
  }

  // Masks
  const stack = (size, sheets) => {
    const data = new Uint8Array(size * size * 4 * sheets.length)
    sheets.forEach((sheet, i) => data.set(sheet, i * size * size * 4))
    const map = keep(new THREE.DataArrayTexture(data, size, size, sheets.length))
    map.format = THREE.RGBAFormat
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    return map
  }
  const trees = stack(512, [11, 27, 38, 54, 71].map(s => paintTree(512, s, false)).concat([5, 9].map(s => paintTree(512, s, true))))
  const giant = stack(1024, [paintTree(1024, 38, false, 2.2)])
  const people = stack(256, [paintFigure(256, 0.35), paintFigure(256, 1)])
  const things = stack(256, paintProps(256))

  // Back to front
  add(quad, material(glsl.sky, {}, false))
  const plume = keep(new THREE.PlaneGeometry(56, 26))
  plume.translate(0, 13, 0)
  add(plume, material(glsl.chimney)).position.set(-3.9, 18.5, -169)
  add(keep(new THREE.PlaneGeometry(300, 37.5)), material(glsl.plate, { uMask: { value: keep(farPlate()) } })).position.set(0, 17.2, -168)

  const land = keep(new THREE.PlaneGeometry(260, 172, 80, 80))
  {
    const p = land.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getY(i) - 86
      p.setXYZ(i, x, ground(Math.max(-60, Math.min(60, x)), z), z)
    }
  }
  const SPARK = [['aSpark', 4], ['aForm', 2]]
  const sparkMaterial = material(glsl.spark)
  const windowLight = instances(quad, 1, SPARK)
  add(windowLight, sparkMaterial)
  add(land, material(glsl.earth))

  const upright = keep(new THREE.PlaneGeometry(1, 1))
  upright.translate(0, 0.5 - 12 / 512, 0)
  const TREE = [['aPos', 3], ['aLook', 4], ['aAir', 4]]
  const treeMaterial = material(glsl.tree, { uTrees: { value: trees } })
  const propMaterial = material(glsl.prop, { uProps: { value: things } })
  const smokeClock = { value: 0 }
  const smokeMaterial = material(glsl.smoke, { uClock: smokeClock })
  const slice = keep(new THREE.PlaneGeometry(150, 11))
  slice.translate(0, 4.5, 0)
  const addSlice = z => { add(slice, smokeMaterial).position.set(0, 0, z) }

  const ranks = []
  const lit = { value: 1 }, stride = { value: 0 }
  const figureMaterial = material(glsl.figure, { uFigure: { value: people }, uStride: stride, uLit: lit })
  const figureGeometry = keep(new THREE.PlaneGeometry(3.2, 3.2))
  figureGeometry.translate(0, 1.5, 0)
  const PROPS = ROWS * 2 + 3, SPARKS = ROWS + 14
  for (const z of [-120, -114, -109]) addSlice(z)
  for (let d = DEEP - 1; d >= 0; d--) {
    const z = -37 - d * 9
    const rank = {
      d, z, trees: instances(upright, ROWS, TREE), sparks: instances(quad, SPARKS, SPARK),
      props: instances(upright, PROPS, [['aSpot', 4], ['aKind', 3]])
    }
    add(rank.trees, treeMaterial)
    addSlice(z + 1.2)
    add(rank.props, propMaterial)
    addSlice(z + 4)
    addSlice(z + 6.4)
    add(rank.sparks, sparkMaterial)
    rank.figure = add(figureGeometry, figureMaterial)
    ranks.push(rank)
  }
  add(quad, material(glsl.grass))
  const near = instances(upright, 1, TREE)
  add(near, material(glsl.tree, { uTrees: { value: giant }, uNear: { value: 1 } }))

  const finishUniforms = { uScene: { value: target.texture }, uSize: { value: new THREE.Vector2(4, 4) } }
  add(quad, material(glsl.finish, finishUniforms, false), last)

  let portrait = false, reduced = false, gone = false, held = null

  function cell(x, z) {
    const u = Math.max(0, Math.min(FW - 1, Math.round((x + 48) / 96 * FW - 0.5)))
    const v = Math.max(0, Math.min(FD - 1, Math.round((z + 122) / 116 * FD - 0.5)))
    return v * FW + u
  }
  function splat(into, x, z, sigma, amount) {
    const cw = 96 / FW, cd = 116 / FD, reach = sigma * 2.6
    const u0 = Math.max(0, Math.floor((x - reach + 48) / cw)), u1 = Math.min(FW - 1, Math.ceil((x + reach + 48) / cw))
    const v0 = Math.max(0, Math.floor((z - reach + 122) / cd)), v1 = Math.min(FD - 1, Math.ceil((z + reach + 122) / cd))
    const k = 1 / (2 * sigma * sigma)
    for (let v = v0; v <= v1; v++) {
      const dz = (v + 0.5) * cd - 122 - z, row = Math.exp(-dz * dz * k) * amount
      for (let u = u0; u <= u1; u++) {
        const dx = (u + 0.5) * cw - 48 - x
        into[v * FW + u] += row * Math.exp(-dx * dx * k)
      }
    }
  }

  function draw({ day, dayProgress, state, signals }) {
    if (gone) return
    // With reduced motion the picture holds still and is repainted once an hour of its own time.
    const now = Math.floor((day + dayProgress) * 24)
    if (reduced && now === held) return
    held = now
    const shimmer = (a, b) => (reduced ? 0 : Math.sin(a) * Math.sin(b))
    const { doy, daylight, sun } = signals, today = day + dayProgress
    const night = state.night, fire = state.fire, round = state.round
    const { sinceNight: h, sinceFire: hf, sinceRound: hr, sinceMorning: hm } = signals
    // Restarts at three in the morning, when neither cloud nor chimney can be seen.
    const clock = ((today * 24 - 15) % 240 + 240) % 240
    density.fill(0); glow.fill(0); pale.fill(0); soil.fill(0)

    // Seasons
    const flower = smooth(104, 113, doy) * (1 - smooth(148, 168, doy))
    const leaf = smooth(126, 170, doy) * (1 - smooth(298, 326, doy))
    const turn = smooth(268, 294, doy) * (1 - smooth(322, 332, doy))
    const winter = doy > 200 ? smooth(338, 356, doy) : 1 - smooth(54, 76, doy)
    const snow = winter * smooth(0.18, 0.5, signals.snowfall)
    const petals = smooth(136, 156, doy) * (1 - smooth(168, 186, doy))
    const fallen = smooth(298, 318, doy) * (1 - smooth(334, 350, doy))
    const ripe = smooth(206, 250, doy)
    // On nights without pot smoke, pale ground mist takes its place between the rows.
    const smoky = h === null ? 0 : smooth(0.9, 2.5, h) * (1 - smooth(night.hours, night.hours + 5, h))
    const moon = (1 - daylight) * (1 - smoky)
    const dusk = Math.exp(-(((sun - 0.02) / 0.2) ** 2))
    Object.entries({
      uDay: daylight, uDusk: dusk, uCloud: signals.cloud, uSnow: snow, uTurn: turn, uGreen: smooth(116, 160, doy) * (1 - smooth(280, 320, doy)),
      uSky: 0.86 + 0.24 * daylight, uMoon: moon, uMist: 0.012 + 0.034 * signals.mist * (1.25 - daylight) + moon * (0.035 + 0.03 * signals.mist), uClock: clock,
      uHearth: Math.max(0.25 + 0.45 * winter, bump(signals.hour, 5, 9.5), bump(signals.hour, 16, 23)) * (signals.hour > 1.5 && signals.hour < 4.5 ? 0 : 1)
    }).forEach(([name, value]) => { shared[name].value = value })
    state.mown.forEach((when, a) => { shared.uMown.value[a] = Math.max(0, 1 - (today - when) / 26) })

    // The orchardist
    const walker = (hm !== null && walkerAt(state.morning, hm)) || (hr !== null && walkerAt(round, hr)) || null
    const lamp = walker && daylight < 0.45 ? 1 : 0
    shared.uScythe.value.set(-1, 0)
    if (walker && hm === null && round.kind === 'mow' && hr > WALK) {
      const done = hr >= reach(round, round.stops.length - 1)
      if (!done) shared.uScythe.value.set(round.aisle, walker.z)
    }
    if (lamp) splat(glow, walker.x, walker.z, 3.4, 0.62)
    shared.uLamp.value.set(walker?.x ?? 0, walker?.z ?? 0, lamp)
    lit.value = lamp

    // Smoke and embers
    const heat = new Float32Array(COUNT)
    let wind = 0.25 + 0.75 * signals.breeze
    if (night && h < night.hours + 7) {
      for (const [x, z, sigma, s] of puffs(night, potSources(night), h)) splat(density, x, z, sigma, s)
      potOrder(night.rows).forEach((i, k) => {
        const age = h - reach(night, k)
        if (age <= 0) return
        heat[i] = smooth(0, 0.08, age) * (0.72 + 0.5 * Math.exp(-age * 2.2)) * (0.88 + 0.12 * shimmer(h * 41 + k * 2.4, h * 23 + k)) *
          (1 - smooth(night.hours - 1.5, night.hours + 0.6, h))
        if (heat[i] > 0.02) splat(glow, potX(i), potZ(i), 1.75, heat[i] * 0.5)
      })
      shared.uDrift.value.set(...drift(night, h))
      smokeClock.value = h
      wind = Math.cos(night.from + (night.to - night.from) * smooth(night.turn, night.turn + 1, h))
    }
    let blaze = 0
    if (fire && hf < fire.hours + 8) {
      blaze = smooth(0, 0.5, hf) * (1 - smooth(fire.hours - 2.5, fire.hours + 0.5, hf)) * (0.92 + 0.08 * shimmer(hf * 37, hf * 19))
      for (const [x, z, sigma, s] of puffs(fire, [[fire.x, fire.z, 0.1, 2.6]], hf)) splat(density, x, z, sigma, s)
      if (blaze > 0) splat(glow, fire.x, fire.z, 4.2, blaze * 0.9)
      if (!(night && h < night.hours + 7)) {
        shared.uDrift.value.set(...drift(fire, hf))
        smokeClock.value = hf
        wind = Math.cos(fire.from)
      }
    }
    shared.uLean.value = wind

    // What the year has left on the ground
    for (let i = 0; i < COUNT; i++) {
      const x = treeX(i), z = treeZ(i), age = (today - state.planted[i]) / YEAR
      if (state.stump[i]) splat(soil, x, z, 1.7, 0.9)
      else if (age < 5) splat(soil, x, z, 1.5, 1 - age / 5)
      if (petals > 0) splat(pale, x + 0.6, z + 0.8, 2.3, petals * state.bloom[i] * 1.1)
      if (fallen > 0 && !state.stump[i] && age > 6) splat(pale, x + 0.8, z + 0.8, 2.6, fallen * 0.5)
    }
    if (fire) splat(soil, fire.x, fire.z, 1.6, Math.max(0, 1 - (hf - 2) / 700) * smooth(0, 2, hf))

    for (let i = 0; i < FW * FD; i++) {
      cells[i * 4] = THREE.DataUtils.toHalfFloat(Math.min(9, density[i]))
      cells[i * 4 + 1] = THREE.DataUtils.toHalfFloat(Math.min(9, glow[i]))
      cells[i * 4 + 2] = THREE.DataUtils.toHalfFloat(Math.min(2, pale[i]))
      cells[i * 4 + 3] = THREE.DataUtils.toHalfFloat(Math.min(2, soil[i]))
    }
    fieldMap.needsUpdate = true

    const picking = hr !== null && round.kind === 'pick' ? round : null
    const picked = picking ? Math.max(0, Math.min(1, (hr - WALK) / (picking.stops.length * picking.step))) : 0
    const flies = smooth(156, 168, doy) * (1 - smooth(200, 216, doy)) * (1 - smooth(0.0, 0.12, daylight))
    const potsOut = doy > 97 && doy < 170

    for (const rank of ranks) {
      const { aPos, aLook, aAir } = rank.trees.attributes, { aSpark, aForm } = rank.sparks.attributes, { aSpot, aKind } = rank.props.attributes
      let s = 0, p = 0
      const spark = (x, y, z, warmth, glass, size) => { if (s < SPARKS) { aSpark.setXYZW(s, x, y, z, warmth); aForm.setXY(s++, glass, size) } }
      const prop = (kind, x, z, size, alpha = 1, warm = 0, flip = 1) => {
        if (p < PROPS) { aSpot.setXYZW(p, x, ground(x, z), z, size * flip); aKind.setXYZ(p++, kind, alpha, warm) }
      }
      const mine = z => z > rank.z - 3 && z <= rank.z + 6
      for (let r = 0; r < ROWS; r++) {
        const i = rank.d * ROWS + r, x = treeX(i), z = treeZ(i)
        const age = Math.max(0, (today - state.planted[i]) / YEAR), young = age < 7
        const size = state.stump[i] ? 0 : young ? 4.7 + age * 0.42 : 5.8 + 1.5 * Math.min(1, age / 14)
        const full = Math.max(leaf * (0.94 - 0.13 * Math.min(3, state.fails[i])), flower * (0.2 + 0.72 * Math.min(1, state.bloom[i] * 1.5)))
        let veil = 0
        for (let n = 1; n <= 4; n++) veil += density[cell(x * (1 - n * 0.05), z + n * 4)] / 4
        const light = glow[cell(x, z + 1)]
        aPos.setXYZ(r, x, ground(x, z), z)
        aLook.setXYZW(r, young ? 5 + i % 2 : (i * 7 + rank.d) % 5, size, state.bloom[i] * flower, full)
        aAir.setXYZW(r, Math.min(1, veil), light, (i * 0.37) % 1, state.fruit[i] * ripe * (picking?.tree === i ? 1 - picked : 1))
        if (state.stump[i]) prop(1, x, z + 0.3, 2.7, 1, light * 0.4)
        else if (young) prop(0, x + 0.05, z + 0.3, 3.7, 1, light * 0.5)
        const px = potX(i), pz = potZ(i)
        if (heat[i] > 0.02) spark(px, ground(px, pz) + 0.62, pz, heat[i] * 1.25, 0, 4)
        else if (potsOut) prop(4, px, pz, 1.5, 0.9)
        // Fireflies keep to the long grass.
        if (flies > 0 && shared.uMown.value[r + 1] < 0.35) {
          const t = clock * 0.9 + i * 1.7, blink = reduced ? 0.3 : Math.max(0, Math.sin(clock * 7.5 + i * 2.39)) ** 5
          const fx = x + 4.5 + 2.6 * Math.sin(t * 0.7 + i), fz = z + 2 + 2.4 * Math.cos(t * 0.5 + i * 2)
          spark(fx, ground(fx, fz) + 1.1 + 0.7 * Math.sin(t), fz, flies * blink * 0.75, 1, 2.1)
        }
      }
      if (picking && Math.floor(picking.tree / ROWS) === rank.d) {
        const t = picking.tree, way = t % ROWS < 3 ? 1 : -1
        prop(2, potX(t) - 1.1 * way, potZ(t), 5.2, 1, lamp * 0.12, way)
        if (hr > reach(picking, 1)) prop(3, potX(t) + 0.9 * way, potZ(t) + 3.2, 2.6, 1, lamp * 0.12)
      }
      if (fire && mine(fire.z) && hf < 16) {
        prop(5, fire.x, fire.z, 4.6 - 1.8 * smooth(1, fire.hours, hf), 1 - smooth(8, 16, hf), blaze * 0.5)
        if (blaze > 0.02) {
          const y = ground(fire.x, fire.z)
          spark(fire.x, y + 0.9, fire.z + 0.1, blaze * 1.7, 1, 13)
          for (let n = 0; n < 3; n++) spark(fire.x + (n - 1) * 0.75, y + 1.0 + 0.25 * shimmer(hf * 31 + n * 2, hf * 17), fire.z + 0.2, blaze * 1.4, 2, 7.5 + n)
          for (let n = 0; n < 5 && !reduced; n++) {
            const t = (hf * 2.1 + n * 0.2) % 1
            spark(fire.x + t * 5 * wind + Math.sin(n * 9 + hf * 6) * t, y + 1.2 + t * 7, fire.z, blaze * (1 - t) * 0.8, 1, 2)
          }
        }
      }
      const here = walker && mine(walker.z)
      rank.figure.visible = Boolean(here)
      if (here) {
        const y = ground(walker.x, walker.z), way = walker.right ? 1 : -1
        rank.figure.position.set(walker.x, y, walker.z)
        rank.figure.scale.x = way
        stride.value = !reduced && walker.moving && Math.floor((hm ?? hr) * 60) % 2 ? 1 : 0
        if (lamp) spark(walker.x + way * 0.63, y + 1.32, walker.z, 1.9, 1, 7)
      }
      while (s < SPARKS) spark(0, -60, rank.z, 0, 1, 0)
      while (p < PROPS) { aSpot.setXYZW(p, 0, -60, rank.z, 0); aKind.setXYZ(p++, 0, 0, 0) }
      for (const a of [aPos, aLook, aAir, aSpark, aForm, aSpot, aKind]) a.needsUpdate = true
    }

    // The window is seen through whatever smoke lies along the way.
    let across = 0
    for (let n = 0; n < 10; n++) across += density[cell(windowAt[0] * (0.9 - n * 0.07), -112 + n * 6)] / 10
    const awake = night && h < night.hours ? 1 : bump(signals.hour, 16, 23.2) + bump(signals.hour, 4.8, 8)
    windowLight.attributes.aSpark.setXYZW(0, ...windowAt, 1.05 * Math.max(0.5, Math.min(1, awake)) * (1 - 0.7 * Math.min(1, across)) * (1 - 0.92 * daylight))
    windowLight.attributes.aForm.setXY(0, 1, 5)
    windowLight.attributes.aSpark.needsUpdate = windowLight.attributes.aForm.needsUpdate = true

    const spot = portrait ? [9.5, -20, 11] : [17.9, -21, 17]
    near.attributes.aPos.setXYZ(0, spot[0], ground(spot[0], spot[1]) - 0.4, spot[1])
    near.attributes.aLook.setXYZW(0, 0, spot[2], flower * 0.45, Math.max(0.92 * leaf, flower * 0.8))
    near.attributes.aAir.setXYZW(0, 0.85, glow[cell(spot[0], spot[1])], 0.4, 0)
    for (const name of ['aPos', 'aLook', 'aAir']) near.attributes[name].needsUpdate = true

    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(last, camera)
  }
  const windowAt = [-2.5, 12.6, -166]

  function resize({ widthCss, heightCss, dpr }, { renderScale = 1, motion = 'full' } = {}) {
    if (gone) return
    let scale = dpr * renderScale
    scale *= Math.min(1, Math.sqrt(2.6e6 / Math.max(1, widthCss * heightCss * scale * scale)))
    const w = Math.max(1, Math.round(widthCss * scale)), hgt = Math.max(1, Math.round(heightCss * scale))
    reduced = motion === 'reduced'
    held = null
    portrait = widthCss < heightCss
    renderer.setSize(w, hgt, false)
    target.setSize(w, hgt)
    finishUniforms.uSize.value.set(w, hgt)
    camera.aspect = w / hgt
    camera.fov = portrait ? 52 : 31
    camera.position.set(portrait ? -3.4 : 3.2, 18.5, 0)
    camera.rotation.set(portrait ? -0.17 : -0.175, portrait ? 0.05 : -0.012, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const eye = new THREE.Vector3(0, 12.5, -168).project(camera)
    shared.uHorizon.value = eye.y * 0.5 + 0.5
    shared.uAspect.value = camera.aspect
  }

  function dispose() {
    if (gone) return
    gone = true
    signal?.removeEventListener('abort', dispose)
    for (const thing of bin) thing.dispose()
    renderer.dispose()
  }
  signal?.addEventListener('abort', dispose, { once: true })
  return { resize, draw, dispose }
}

// Poplars, a rise and a farmhouse, barely darker than the sky.
function farPlate() {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 256
  const g = c.getContext('2d'), rnd = generator(404)
  g.fillStyle = '#000'
  g.fillRect(0, 0, 2048, 256)
  const at = x => 1024 + x * 2048 / 300
  g.filter = 'blur(2.2px)'
  g.fillStyle = 'rgb(205,205,205)'
  g.beginPath()
  g.moveTo(0, 256)
  for (let x = 0; x <= 2048; x += 16) g.lineTo(x, 190 - 26 * Math.sin(x / 640 + 0.4) - 9 * Math.sin(x / 170))
  g.lineTo(2048, 256)
  g.fill()
  g.fillStyle = 'rgb(255,255,255)'
  for (let i = 0; i < 22; i++) {
    if (i === 5 || i === 9 || i === 10 || i === 15) continue
    g.globalAlpha = 0.5 - i * 0.015
    const x = at(13 + i * 4.3 + (rnd() - 0.5) * 4.6), tall = (66 + rnd() * 34) * (1 - i * 0.022), foot = 196
    for (let k = 0; k < 14; k++) {
      const t = k / 13, w = 13 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) + 1.5
      g.beginPath()
      g.ellipse(x + (rnd() - 0.5) * 4, foot - tall * t, w * (0.7 + rnd() * 0.4), 9, 0, 0, 7)
      g.fill()
    }
  }
  g.globalAlpha = 1
  g.fillStyle = 'rgb(255,255,255)'
  const hx = at(-2.5)
  g.filter = 'blur(1px)'
  g.beginPath()
  g.moveTo(hx - 34, 204); g.lineTo(hx - 34, 168); g.lineTo(hx - 42, 168); g.lineTo(hx - 24, 136); g.lineTo(hx + 34, 136)
  g.lineTo(hx + 50, 168); g.lineTo(hx + 42, 168); g.lineTo(hx + 42, 204); g.fill()
  g.fillRect(hx - 14, 118, 9, 22)
  g.filter = 'blur(2.2px)'
  for (const [x, r] of [[-84, 19], [-108, 13], [78, 15]]) { g.beginPath(); g.ellipse(hx + x, 176, r, r * 1.05, 0, 0, 7); g.fill() }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.NoColorSpace
  return map
}
