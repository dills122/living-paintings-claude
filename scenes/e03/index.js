import * as THREE from 'three'
import * as G from './geometry.js'
import * as S from './shaders.js'
import { ARCHES, BANDS } from './world.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const TAU = Math.PI * 2
const onRing = (hour, r) => [Math.sin(hour / 12 * TAU) * r, -Math.cos(hour / 12 * TAU) * r]

// One tiling volume of billow noise, built once from a fixed seed.
function noiseVolume() {
  const n = 64, data = new Uint8Array(n * n * n * 2), rand = G.rng(4121)
  const lattice = f => Float32Array.from({ length: f * f * f * 3 }, rand)
  const cells = [4, 8, 16].map(f => [f, lattice(f)]), values = [4, 8, 16].map(f => [f, lattice(f)])
  const mod = (a, f) => (a % f + f) % f
  const ease = t => t * t * (3 - 2 * t)
  let o = 0
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0, w = 0
    for (let q = 0; q < 3; q++) {
      const amp = [0.58, 0.28, 0.14][q]
      {
        const [f, a] = values[q], X = x / n * f, Y = y / n * f, Z = z / n * f
        const i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), u = ease(X - i), s = ease(Y - j), r = ease(Z - k)
        const at = (di, dj, dk) => a[(mod(i + di, f) + f * (mod(j + dj, f) + f * mod(k + dk, f))) * 3]
        const m = (p, c, t) => p + (c - p) * t
        v += amp * m(m(m(at(0, 0, 0), at(1, 0, 0), u), m(at(0, 1, 0), at(1, 1, 0), u), s), m(m(at(0, 0, 1), at(1, 0, 1), u), m(at(0, 1, 1), at(1, 1, 1), u), s), r)
      }
      const [f, a] = cells[q], X = x / n * f, Y = y / n * f, Z = z / n * f
      const i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z)
      let best = 9
      for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) {
        const id = (mod(i + d, f) + f * (mod(j + b, f) + f * mod(k + c, f))) * 3
        const dx = i + d + a[id] - X, dy = j + b + a[id + 1] - Y, dz = k + c + a[id + 2] - Z
        best = Math.min(best, dx * dx + dy * dy + dz * dz)
      }
      w += amp * (1 - Math.min(1, Math.sqrt(best)))
    }
    data[o++] = Math.min(255, v * 255); data[o++] = Math.min(255, w * 300)
  }
  const t = new THREE.Data3DTexture(data, n, n, n)
  t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.unpackAlignment = 1; t.needsUpdate = true
  return t
}

export function mount(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.autoClear = false
  const bands = new THREE.DataTexture(new Uint8Array(BANDS * ARCHES), BANDS, ARCHES, THREE.RedFormat, THREE.UnsignedByteType)
  bands.unpackAlignment = 1; bands.needsUpdate = true
  const posts = Array.from({ length: 24 }, () => new THREE.Vector4())
  const lans = Array.from({ length: 10 }, () => new THREE.Vector4())
  const U = {
    uCam: { value: V() }, uFire: { value: V() }, uRoof: { value: V() }, uGlow: { value: V() }, uFireDir: { value: new THREE.Vector2() },
    uHour: { value: 0 }, uFlare: { value: 0 }, uPuff: { value: 0 }, uPuffY: { value: 0 }, uLean: { value: new THREE.Vector2() }, uDrops: { value: new THREE.Vector4() },
    uOffA: { value: V() }, uOffM: { value: V() }, uOffE: { value: V() }, uSway: { value: V() }, uHole: { value: V() }, uKiln: { value: new Float32Array(12) }, uGale: { value: 0 }, uSun: { value: 0 },
    uNoise: { value: noiseVolume() }, uPosts: { value: posts }, uLan: { value: lans }, uBands: { value: bands }, uLaid: { value: 0 },
    uRight: { value: V() }, uUp: { value: V() }, uFwd: { value: V() }, uVP: { value: new THREE.Matrix4() },
    uTexel: { value: new THREE.Vector2() }, uK: { value: 1 }, uPx: { value: 900 }, uSteps: { value: 64 }, uSmokeRes: { value: new THREE.Vector2() }
  }
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 1, 4000)
  scene.matrixWorldAutoUpdate = true
  const mats = []
  const mat = id => {
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: S.geoVert, fragmentShader: S.geoFrag, defines: { MAT: id }, side: THREE.DoubleSide })
    mats.push(m); return m
  }
  const add = (geo, material) => { const m = new THREE.Mesh(geo, material); m.frustumCulled = false; scene.add(m); return m }

  add(G.ground(), mat(0))
  const brickwork = mat(1)
  add(G.drum(), brickwork)
  const wood = mat(5), folk = mat(6), lip = mat(7)
  add(new THREE.CircleGeometry(G.R - 0.4, 96).rotateX(-Math.PI / 2).translate(0, G.WALL, 0), mat(2))
  add(G.chimney(), mat(3))
  add(G.viaduct(), mat(4))
  add(new THREE.PlaneGeometry(130, 46).rotateX(-Math.PI / 2).translate(0, -2.5, 46), mat(8))

  // Buildings, stacks and timber: everything that stays put.
  const solid = [], fixedPosts = []
  const put = (geos, x, z, ry, tint, y = 0) => { for (const g of [geos].flat()) solid.push({ geo: G.place(g, x, y, z, ry), tint }) }
  const brickRed = [0.34, 0.15, 0.09], tile = [0.16, 0.10, 0.08], timber = [0.17, 0.12, 0.08], coal = [0.03, 0.028, 0.03]
  solid.push({ geo: G.buttresses(), tint: [0.24, 0.10, 0.065] })
  const house = (x, z, w, h, d, roof, ry, tint = timber) => { const [b, t] = G.gable(w, h, d, roof); put(b, x, z, ry, tint); put(t, x, z, ry, tile) }
  house(-49, 6, 10, 6, 17, 5, 0.32, brickRed)          // pug mill
  put(G.box(2.2, 13, 2.2), -53, 0, 0.32, brickRed)
  house(-40, -9, 7, 4, 9, 3.4, 1.2)
  for (let i = 0; i < 4; i++) house(-66 - i * 9, -22 - i * 15, 5.5, 2.6, 46, 2.4, 1.32) // drying hacks
  house(56, 2, 8, 4.5, 12, 4, -0.5)
  const r = G.rng(77)
  for (const [x, z, ry, n] of [[37, 12, 0.2, 4], [44, 17, 0.25, 3], [40, 3, 0.15, 5], [49, 10, 0.2, 2], [-34, 17, -0.3, 2]]) {
    for (let i = 0; i < n; i++) put(G.box(5 - 0.3 * (r() * 2), 0.62, 2.2), x + r() * 0.2, z, ry, [0.38 + 0.1 * r(), 0.16, 0.09], i * 0.62)
    fixedPosts.push([x, z, 2, n * 0.62])
  }
  for (const [x, z, s] of [[-27, 20, 2.6], [-30.5, 18.5, 1.9], [30, -8, 2.2]]) {
    put(new THREE.ConeGeometry(s, s * 0.75, 9).translate(0, s * 0.33, 0), x, z, 0, coal); fixedPosts.push([x, z, s * 0.6, s * 0.7])
  }
  // The line arrives on an earth bank, seen on very wide screens.
  const { x: bx, z: bz, a: ba } = G.line[0], earth = new THREE.Shape()
  earth.moveTo(-26, 0); earth.lineTo(-3, G.TALL - 0.6); earth.lineTo(3, G.TALL - 0.6); earth.lineTo(26, 0)
  solid.push({ geo: G.place(new THREE.ExtrudeGeometry(earth, { depth: 420, bevelEnabled: false }).rotateY(Math.PI / 2).translate(5, 0, 0), bx, 0, bz, -ba), tint: [0.10, 0.10, 0.06] })
  solid.push({ geo: G.place(G.box(7, G.TALL + 0.4, 7), bx + 3.4 * Math.cos(ba), 0, bz + 3.4 * Math.sin(ba), -ba), tint: [0.5, 0.2, 0.11] })
  // A church and pollards far over the fen give the scale.
  put(G.box(12, 34, 12), -330, -640, 0.2, [0.05, 0.05, 0.06]); put(new THREE.ConeGeometry(8, 20, 4).translate(0, 44, 0), -330, -640, 0.2 + Math.PI / 4, [0.05, 0.05, 0.06]); put(G.box(46, 27, 14), -358, -640, 0.2, [0.05, 0.05, 0.06])
  for (let i = 0; i < 90; i++) { const x = -900 + i * 20 + r() * 14, h = 7 + r() * 9; put(new THREE.SphereGeometry(h, 6, 5), x, -900 - r() * 160, r() * 3, [0.03, 0.035, 0.03]) }
  // Roof furniture: coal heaps and a rail to lean on.
  for (let k = 0; k < 12; k++) { const [x, z] = onRing(k + 0.5, 19.2); put(new THREE.ConeGeometry(0.95, 0.85, 7).translate(0, 0.4, 0), x, z, k, coal, G.WALL) }
  // Centring and scaffold follow the arch in hand, so they are rebuilt separately.
  add(G.merge(solid), wood)

  // The lip of the pit where we stand.
  const edge = new THREE.Shape(), top = x => 10.4 + 5.6 * Math.pow(Math.min(1, Math.abs(x - 11) / 17), 1.5) + 0.35 * Math.sin(x * 1.3) + 0.25 * Math.sin(x * 3.1 + 1)
  edge.moveTo(-40, -8); for (let x = -40; x <= 60; x += 0.5) edge.lineTo(x, top(x)); edge.lineTo(60, -8)
  const near = [{ geo: new THREE.ShapeGeometry(edge).translate(0, 0, 63) }]
  for (let i = 0; i < 520; i++) {
    const x = -14 + r() * 50, h = 0.5 + r() * r() * 1.9, l = (r() - 0.35) * 0.7, w = 0.035 + r() * 0.03, y = top(x) - 0.15
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([x - w, y, 63.05, x + w, y, 63.05, x + l * h, y + h, 63.05], 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(6, 2)); near.push({ geo: g, index: 1 })
  }
  near.push(...G.tree(-4.2, 14.2, 62.4, 5.2, 19).map(part => ({ ...part, index: 2 })))
  const lipGeo = G.merge(near), flex = lipGeo.attributes.idx.array, ys = lipGeo.attributes.position.array
  let blade = 0
  for (let i = 0; i < flex.length; i++) {                      // roots hold still, tips move
    if (flex[i] === 1) flex[i] = blade++ % 3 === 2 ? 0.22 : 0
    else if (flex[i] === 2) flex[i] = Math.pow(Math.max(0, (ys[i * 3 + 1] - 15) / 11), 2) * 0.35
  }
  const bank = add(lipGeo, lip)

  // A horse and cart wait for a load. They are part of the yard, not the clock.
  for (const [g, m] of [[G.horse(), folk], [G.cart(), wood]]) add(G.place(g, 33, 0, 19.5, 2.05, 0, 0, 1.3), m)
  fixedPosts.push([33, 19.5, 0.9, 2.4], [29.1, 21.6, 1.1, 2.2])

  // People by the kiln. Their places follow the fire and the gang opposite it.
  const crew = ['rake', '', 'barrow', 'barrow', 'barrow', 'rake', '', 'barrow'].map((tool, i) => add(G.person(tool, tool === 'rake' ? 0.45 : tool ? 0.18 : 0.02), folk))
  const cars = G.train().map(geo => { const m = add(geo, wood); m.visible = false; return m })
  function runTrain(done, dayProgress) {                          // two crossings a night, fifty seconds each
    const u = [0.08, 0.86].map(at => (dayProgress - at) / 0.0139).find(v => v >= 0 && v <= 1)
    cars.forEach((m, i) => {
      m.visible = done && u !== undefined
      if (!m.visible) return
      const p = G.along((1 - u) * (ARCHES + 6) - 3 + i * 0.95)
      m.position.set(p.x, G.TALL, p.z); m.rotation.set(0, -p.a + Math.PI, 0)
    })
  }
  let scaffold, scaffoldAt = -1
  function buildScaffold(i) {
    if (scaffold) { scene.remove(scaffold); scaffold.geometry.dispose() }
    scaffoldAt = i; scaffold = null
    if (i >= ARCHES) return
    const { x, z, a } = G.line[i], parts = []
    const fit = ([px, py, pz]) => [px * G.SPAN / 11, py, pz]
    const b = (p, q, rad = 0.17) => parts.push({ geo: G.bar(fit(p), fit(q), rad), tint: [0.42, 0.29, 0.17] })
    for (const s of [-1, 1]) {
      const zz = 2.7 * s
      for (let c = 0; c < 4; c++) b([-SPANx(c), 0, zz], [-SPANx(c), 31.5, zz])
      for (let y = 4; y < 31; y += 4.5) b([1, y, zz], [-12, y, zz], 0.13)
      b([0, 0, zz], [-11, 17.5, zz], 0.12); b([-11, 13, zz], [0, 31, zz], 0.12)
    }
    b([-5.5, 0, 0], [-5.5, 37, 0], 0.3); b([-5.5, 36.5, 0], [3, 33.5, 0], 0.2); b([-5.5, 29, 0], [0, 34.6, 0], 0.14); b([2.6, 33.6, 0], [2.6, 22, 0], 0.06)
    scaffold = add(G.place(G.merge(parts), x, 0, z, -a), wood)
  }
  const SPANx = c => c * 11 / 3

  // Screen passes.
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false; flat.add(quad)
  const target = (w, h, type, depth = false, filter = THREE.LinearFilter) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: depth, minFilter: filter, magFilter: filter, generateMipmaps: false })
  const H = THREE.HalfFloatType
  const T = { geo: target(4, 4, H, true, THREE.NearestFilter), smoke: target(4, 4, H), a: target(4, 4, H, false, THREE.LinearFilter), b: target(4, 4, H), c: target(4, 4, H) }
  const pass = (frag, own) => {
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, ...own }, vertexShader: S.quadVert, fragmentShader: frag, depthTest: false, depthWrite: false })
    mats.push(m); return m
  }
  const img = t => ({ uImg: { value: t.texture } })
  const P = {
    smoke: pass(S.smokeFrag, { uGeo: { value: T.geo.texture } }),
    comp: pass(S.compFrag, { uGeo: { value: T.geo.texture }, uSmoke: { value: T.smoke.texture } }),
    water: pass(S.waterFrag, img(T.a)), paint: pass(S.paintFrag, img(T.b)), final: pass(S.finalFrag, img(T.c))
  }
  // Sparks thrown up by each load of coal, placed from the clock alone.
  const SPARKS = 90, sparkPos = new Float32Array(SPARKS * 4), sparkSeed = G.rng(303)
  const sparkRand = Float32Array.from({ length: SPARKS * 4 }, sparkSeed)
  const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 4))
  const sparkMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false,
    vertexShader: 'attribute vec4 position4; uniform float uPx; varying float vW; void main(){ vW=position4.w; gl_Position=projectionMatrix*viewMatrix*vec4(position4.xyz,1.); gl_PointSize=max(1.5,uPx/900.*(1.6+1.8*vW)); }',
    fragmentShader: 'precision highp float; varying float vW; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.42,.10)*vW*4.*smoothstep(.5,.2,r),0.); }' })
  sparkGeo.setAttribute('position4', sparkGeo.attributes.position); mats.push(sparkMat)
  const sparks = new THREE.Points(sparkGeo, sparkMat), sparkScene = new THREE.Scene(); sparks.frustumCulled = false; sparkScene.add(sparks)
  function moveSparks(s) {
    const age = s.feed * 20                                      // real seconds since the coal went in
    for (let i = 0; i < SPARKS; i++) {
      const a = sparkRand[i * 4], b = sparkRand[i * 4 + 1], c = sparkRand[i * 4 + 2], e = sparkRand[i * 4 + 3]
      const t = age - e * 2.2, life = 2 + 4 * c, on = t > 0 && t < life ? 1 - t / life : 0
      const y = (5 + 5 * b) * t - 0.45 * t * t, k = Math.max(0, y), sw = 0.5 + 0.10 * k
      sparkPos[i * 4] = U.uRoof.value.x + (a - 0.35) * 7 * (1 + sw) + U.uLean.value.x * k + Math.sin(t * 3 + a * 20) * 0.5
      sparkPos[i * 4 + 1] = U.uRoof.value.y + y
      sparkPos[i * 4 + 2] = U.uRoof.value.z + (c - 0.5) * 3 * (1 + sw) + U.uLean.value.y * k
      sparkPos[i * 4 + 3] = on
    }
    sparkGeo.attributes.position.needsUpdate = true
  }
  const run = (material, out) => { quad.material = material; renderer.setRenderTarget(out); renderer.render(flat, ortho) }

  let reduced = false, epochDay, bandKey = ''
  function aim(w, h) {
    const aspect = w / h, tall = aspect < 1
    camera.aspect = aspect
    camera.fov = tall ? 66 : 46
    camera.position.set(tall ? 1.6 : 9, 27, 84)
    bank.position.set(tall ? -1.5 : 0, tall ? -3.6 : 0, 0)           // keep more of the pond on a phone
    camera.up.set(0, 1, 0)
    const pitch = (tall ? -9.5 : -11) * Math.PI / 180
    camera.lookAt(camera.position.x, camera.position.y + Math.tan(pitch) * 100, camera.position.z - 100)
    camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    const t = Math.tan(camera.fov * Math.PI / 360)
    camera.matrixWorld.extractBasis(U.uRight.value, U.uUp.value, U.uFwd.value)
    U.uFwd.value.negate(); U.uRight.value.multiplyScalar(t * aspect); U.uUp.value.multiplyScalar(t)
    U.uCam.value.copy(camera.position)
    U.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  }

  return {
    resize({ widthCss, heightCss, dpr }, { renderScale = 1, motion = 'full' } = {}) {
      reduced = motion === 'reduced'
      const want = widthCss * heightCss * dpr * dpr, cap = 1600 * 900
      const k = dpr * renderScale * Math.min(1, Math.sqrt(cap / want))
      const w = Math.max(16, Math.round(widthCss * k)), h = Math.max(16, Math.round(heightCss * k))
      renderer.setPixelRatio(1); renderer.setSize(w, h, false)
      for (const t of [T.geo, T.a, T.b, T.c]) t.setSize(w, h)
      const sw = Math.ceil(w / 2), sh = Math.ceil(h / 2)
      T.smoke.setSize(sw, sh); U.uSmokeRes.value.set(sw, sh)
      U.uTexel.value.set(1 / w, 1 / h); U.uPx.value = h; U.uK.value = Math.max(0.6, Math.sqrt(w * h) / 1200)
      aim(w, h)
    },
    draw({ time, day, dayProgress, state, signals }) {
      const s = signals, hour = s.hour
      const seconds = (day + dayProgress) * 3600                 // seconds as the viewer feels them
      const pace = reduced ? 0.12 : 1, t = seconds * pace, blow = s.blown * pace
      U.uHour.value = hour; U.uGale.value = s.gale; U.uSun.value = s.sun
      const flicker = Math.sin(seconds * 5.1) * Math.sin(seconds * 3.3 + 1)
      U.uFlare.value = reduced ? 0.55 + 0.35 * s.gale : (s.flare * 0.85 + 0.15 * (0.5 + 0.5 * flicker)) * (1 - 0.35 * s.gale) + (0.62 + 0.12 * flicker) * s.gale
      // Smoke: a steady drift plus whatever wind the gales have delivered. Both are totals, so nothing jumps.
      const calm = 0.85 + 0.3 * s.breeze, g = s.gale, wrap = v => v - Math.floor(v)
      U.uLean.value.set(-0.33 * calm * (1 - g) - 2.35 * g, -1.0 * calm * (1 - g) - 0.42 * g)
      const drift = [0.37 * t + 6.5 * blow, -1.5 * t - 0.2 * blow, 1.08 * t + 0.9 * blow]
      const offset = (u, scale, k) => u.value.set(...drift.map((v, i) => wrap(v * k * (scale[i] ?? scale[0]))))
      offset(U.uOffA, [0.0125, 0.0145, 0.0125], 1); offset(U.uOffM, [0.029], 1.15); offset(U.uOffE, [0.075], 1.4)
      const w256 = v => ((v % 256) + 256) % 256
      U.uDrops.value.set(w256(0.05 * t + 0.5 * blow), w256(-0.55 * t), w256(-0.09 * t + 0.9 * blow), w256(0.9 * t))
      U.uSway.value.set(-(0.05 + 2.6 * g), reduced ? 0 : 0.18 + 1.1 * g, wrap(seconds * (0.13) ) * TAU)
      U.uPuff.value = reduced ? 0 : 1.5 * Math.exp(-s.feed * 5) * Math.min(1, s.feed * 30); U.uPuffY.value = s.feed * 20 * 4.2
      for (let k = 0; k < 12; k++) U.uKiln.value[k] = state.kiln[k]
      const [fx, fz] = onRing(hour, G.R + 2.2), len = Math.hypot(fx, fz)
      U.uFire.value.set(fx, 2.6, fz); U.uFireDir.value.set(fx / len, fz / len)
      const [rx, rz] = onRing(hour, 15.5); U.uRoof.value.set(rx, G.WALL + 0.5, rz)
      U.uGlow.value.set(rx + 9 * U.uLean.value.x, 25 - 6 * g, rz + 6 * U.uLean.value.y)

      // Only redraw the ledger of bands when a band has been laid.
      const key = state.laid + '/' + state.black.length + '/' + state.pale.length
      if (key !== bandKey) {
        bandKey = key; bands.image.data.fill(0)
        for (const n of state.black) bands.image.data[n] = 1
        for (const n of state.pale) bands.image.data[n] = 2
        bands.needsUpdate = true; U.uLaid.value = state.laid
      }
      const head = Math.floor(state.laid / BANDS)
      if (head !== scaffoldAt) buildScaffold(head)
      runTrain(head >= ARCHES, dayProgress)

      for (const v of posts) v.set(0, 0, 0, 0)
      for (const v of lans) v.set(0, 0, 0, 0)
      let np = 0, nl = 0
      const post = (x, z, rad, h) => { if (np < 24) posts[np++].set(x, z, rad, h) }
      const lamp = (x, y, z, w = 1) => { if (nl < 10) lans[nl++].set(x, y, z, w) }
      for (const f of fixedPosts) post(...f)
      const stand = (i, h, rad, face, y = 0, size = 1.25) => {
        const [x, z] = onRing(h, rad), m = crew[i]
        m.position.set(x, y, z); m.rotation.set(0, face, 0); m.scale.setScalar(size)
        if (y === 0) post(x, z, 0.42 * size, 1.95 * size)
        return [x, z]
      }
      const out = h => Math.PI - h / 12 * TAU                    // facing away from the kiln
      stand(0, hour + 0.28, G.R + 6.4, out(hour) + Math.PI + 0.5)
      stand(1, hour - 0.34, G.R + 9.5, out(hour) + Math.PI - 0.4)
      // The stoker is at an open hole when the coal goes in, then walks on to the next ring.
      const ring = n => reduced ? 14.9 : 9.9 + 2.5 * (((n % 5) + 5) % 5), step = reduced ? 0 : Math.min(1, Math.max(0, (s.feed - 0.45) / 0.45))
      const walk = step * step * (3 - 2 * step), rh = ring(s.load) + (ring(s.load + 1) - ring(s.load)) * walk
      stand(5, hour + 0.2 + 1.0 / rh, rh, out(hour) + (step > 0 && step < 1 ? 0 : 1.6), G.WALL)
      const [hx, hz] = onRing(hour + 0.12, ring(s.load)); U.uHole.value.set(hx, hz, reduced ? 0.4 : s.flare * (1 - step))
      stand(6, hour - 0.75, 18.8, out(hour) + 1.0, G.WALL)
      // Barrows shuttle between the open doors opposite and the arch in hand.
      const site = G.line[Math.min(head, ARCHES - 1)], [ox, oz] = onRing(hour + 6, G.R + 4)
      for (let j = 0; j < 4; j++) {
        const u = ((t / 46 + j / 4) % 1), go = u < 0.5, q = go ? u * 2 : 2 - u * 2, m = crew[[2, 3, 4, 7][j]]
        const bow = Math.sin(q * Math.PI) * 10, x = ox + (site.x - 4 - ox) * q - bow, z = oz + (site.z + 7 - oz) * q + bow * 0.2
        m.position.set(x, 0, z); m.rotation.set(0, Math.atan2(site.x - ox, site.z - oz) + (go ? 0 : Math.PI), 0); m.scale.setScalar(1.35)
        lamp(x + 0.7, 1.7, z + 0.5, 1)
      }
      lamp(site.x - 5, Math.min(30, (state.laid % BANDS) * 1.25 + 2.2), site.z + 4, 1.5)
      lamp(ox, 2.4, oz, 1.4); lamp(-44.6, 3.6, 14.6, 1.3)

      renderer.setRenderTarget(T.geo); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera)
      run(P.smoke, T.smoke); run(P.comp, T.a)
      if (!reduced) { moveSparks(s); renderer.setRenderTarget(T.a); renderer.render(sparkScene, camera) }
      run(P.water, T.b); run(P.paint, T.c); run(P.final, null)
    },
    dispose() {
      scene.traverse(o => o.geometry?.dispose()); quad.geometry.dispose(); sparkGeo.dispose()
      for (const m of mats) m.dispose()
      for (const t of Object.values(T)) t.dispose()
      U.uNoise.value.dispose(); bands.dispose(); renderer.dispose(); renderer.forceContextLoss()
    }
  }
}
