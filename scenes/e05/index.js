import * as THREE from 'three'
import { AXIS_Y, EYE, FACADE_Y, LAMPS, PITCH, RUBBLE, SPIRE_TOP, STUB_TOP, TREES, canopy, ground, hasher, leaves, project, shadowFrame, towerShade } from './geometry.js'
import { makeCrowd } from './crowd.js'
import { hex, mix, town } from './town.js'
import { look } from './world.js'
import manifest from './manifest.json' with { type: 'json' }

const SEED = manifest.seed
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ramp = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const num = v => v.toFixed(3)

// ---------- shaders ----------
const HEAD = `precision highp float; precision highp int;`
const CROP = `uniform vec4 uCrop; vec4 place(vec2 p){ return vec4((p - uCrop.xy) / uCrop.zw, 0., 1.); }`

// One bristled dab. Color goes to the first target, paint thickness to the second.
const DAB_FRAG = `${HEAD}
in vec2 vUv; in vec4 vColor; in float vSeed; in float vAspect;
uniform sampler2D uNoise;
layout(location=0) out vec4 oColor; layout(location=1) out vec4 oPaint;
void main(){
  float bristle = texture(uNoise, vec2(vUv.x * .035 * vAspect + vSeed * 7.3, vUv.y * .16 + vSeed * 3.1)).r;
  float grit = texture(uNoise, vec2(vUv.x * .22 * vAspect + vSeed, vUv.y * .30 + vSeed * 5.)).g;
  // Rounded belly, dry ragged tail.
  float px = max(0., abs(vUv.x) * vAspect - (vAspect - 1.)), r = length(vec2(px, vUv.y));
  float edge = .66 + .42 * (bristle - .3) - .10 * grit;
  float side = 1. - smoothstep(edge, edge + .24, r);
  float a = vColor.a * side * smoothstep(.02, .30, bristle + .40 - .36 * smoothstep(.1, 1., vUv.x));
  if (a < .01) discard;
  oColor = vec4(vColor.rgb * (1. + (bristle - .5) * .30 + (grit - .5) * .12), a);
  oPaint = vec4(vec3(.25 + .75 * bristle * side), a);
}`

// The tower as its shadow knows it: height along the shadow, width across it.
const TOWER = `
uniform vec4 uDir;       // dx, dy, tan(elevation), top
uniform float uBell, uShadow, uDay, uSeason;
float halfW(float z){
  float top = uDir.w;
  if (z < 0. || z > top) return -3.;
  if (z < 3.) return 12.; if (z < 40.) return 10.4; if (z < 42.5) return 12.4; if (z < 60.) return 9.2; if (z < 62.5) return 11.;
  if (top < 70.) return 7. + 1.2 * sin(z * 5.);
  if (z < 86.) return 8.2 * (1. - (z - 62.5) / 25.);
  if (z < 90.) return sqrt(max(0., 4.4 - (z - 88.) * (z - 88.))) + .3;
  return z > 92. && z < 94. ? 2.6 : .7;
}
// signed meters in the plane of the silhouette: positive is shade
float silhouette(float v, float z){
  float s = halfW(z) - abs(v);
  s = min(s, uDir.w - z);
  float arch = z < 52. ? min(6.3 - abs(v), z - 44.5) : 6.3 - length(vec2(v, z - 52.));
  if (arch > 0.) {
    vec2 b = vec2(v, z - 57.2); float c = cos(uBell), k = sin(uBell); b = vec2(c * b.x - k * b.y, k * b.x + c * b.y);
    float y = -b.y, bell = y < 1.5 ? .5 : y < 8. ? mix(1.3, 3.1, smoothstep(.55, 1., (y - 1.5) / 6.5)) + .7 * smoothstep(1.5, 3.2, y) : y < 9.4 ? .75 : -2.;
    s = max(-arch, min(bell - abs(b.x), 9.4 - y));
  }
  return s;
}
vec2 along(vec2 p){ vec2 q = p - vec2(0., ${num(AXIS_Y)}); return vec2(dot(q, uDir.xy), q.x * uDir.y - q.y * uDir.x); }`

// How paving looks once it knows how shaded it is. By night, lamps take the place of the sun.
const STONE = `
uniform vec2 uLamps[${LAMPS.length}]; uniform float uLampOn; uniform vec3 uTint;
vec3 stone(vec3 sun, vec3 shade, vec2 p, float s, float jitter){
  float inside = smoothstep(-.12, .12, s) , rim = exp(-abs(s) * .55);
  vec3 lit = sun * (1. + .05 * rim) * mix(vec3(.95, .97, 1.03), vec3(1.), uSeason), dark = mix(shade, shade * vec3(.86, .86, 1.04), rim * .8);
  vec3 grey = mix(sun, shade, .24) * vec3(.99, 1., 1.03);
  vec3 day = mix(grey, mix(lit, dark, inside), uShadow) * uTint;
  if (uDay > .995) return day;
  vec3 pale = mix(sun * vec3(.35, .43, .67), shade * vec3(.55, .66, .92), .30), deep = shade * vec3(.31, .33, .56);
  vec3 night = mix(pale, deep, clamp(.26 - .20 * uShadow + inside * uShadow * .95, 0., 1.));
  float glow = smoothstep(84.5, 91.5, p.y + jitter * 3.) * .85;
  for (int i = 0; i < ${LAMPS.length}; i++) { vec2 e = p - uLamps[i]; glow = max(glow, 1. - smoothstep(1.5, 10.5, length(e * vec2(1., 1.1)) + jitter * 4.5)); }
  glow *= uLampOn;
  night = mix(night, sun * mix(vec3(.86, .56, .42), vec3(1.05, .86, .56), glow), smoothstep(0., .55, glow));
  return mix(night, day, uDay);
}`

const VARY = `out vec2 vUv; out vec4 vColor; out float vSeed; out float vAspect;`

// Paving: the stroke never moves. It asks where the shadow is and chooses its color.
const PAVE_VERT = `${HEAD}
in vec2 position; in vec2 aAt; in vec2 aWorld; in vec4 aShape; in vec3 aSun; in vec3 aShade;
${CROP}${TOWER}${STONE}
uniform vec4 uTrees[7]; uniform float uScar;
${VARY}
void main(){
  vec2 w = along(aWorld);
  float jitter = aShape.w, s = silhouette(w.y, w.x * uDir.z) + jitter;
  for (int i = 0; i < 7; i++) { vec4 t = uTrees[i]; if (t.z > 0.) { vec2 e = aWorld - t.xy; float al = dot(e, uDir.xy), ac = e.x * uDir.y - e.y * uDir.x;
    s = max(s, t.z * (1. + .25 * jitter) - length(vec2(al / t.w, ac)) + jitter * .8); } }
  vec3 sun = aSun, shade = aShade;
  // Where the spire landed the stones were relaid, a little wrong.
  float scar = uScar * (1. - smoothstep(4.2, 4.6, length((aWorld - vec2(${num(RUBBLE.x)}, ${num(RUBBLE.y)})) * vec2(1., .9)) + jitter * 1.6));
  sun = mix(sun, vec3(.80, .76, .83) + (sun - .85) * .5, scar * .85); shade = mix(shade, shade * .82, scar);
  float ca = cos(aShape.z), sa = sin(aShape.z);
  vec2 t = vec2(ca, sa), n = vec2(-sa, ca);
  vUv = position; vColor = vec4(stone(sun, shade, aWorld, s, jitter), .96); vSeed = fract(aAt.x * 13.7 + aAt.y * 91.3); vAspect = aShape.x / aShape.y;
  gl_Position = place(aAt + t * position.x * aShape.x + n * position.y * aShape.y);
}`

// A smaller brush that follows the belfry and spire, where the drawing has to hold.
const FINE_VERT = `${HEAD}
in vec2 position; in vec2 aTower; in vec4 aShape; in vec3 aSun; in vec3 aShade;
${CROP}${TOWER}${STONE}
${VARY}
void main(){
  float z = aTower.x, v = aTower.y, u = z / uDir.z, s = silhouette(v, z);
  vec2 p = vec2(u * uDir.x + v * uDir.y, ${num(AXIS_Y)} + u * uDir.y - v * uDir.x);
  bool belfry = z > 43.5 && z < 60. && abs(v) < 8.;
  if (uShadow < .05 || p.y > ${num(FACADE_Y)} || p.y < 1. || s > 1.6 || (s < -.75 && !(belfry && abs(v) < 6.3)) || (s > .9 && !belfry)) { gl_Position = vec4(2., 2., 0., 1.); return; }
  float cp = ${num(Math.cos(PITCH))}, sp = ${num(Math.sin(PITCH))}, d = p.y * cp + ${num(EYE * Math.sin(PITCH))};
  vec2 at = vec2(p.x / d, (p.y * sp - ${num(EYE * Math.cos(PITCH))}) / d);
  // Follow the nearest edge: along the shadow on its sides, across it on ledges and sills.
  float e = .25; vec2 g = vec2(silhouette(v + e, z) - silhouette(v - e, z), silhouette(v, z + e) - silhouette(v, z - e));
  vec2 k = normalize(vec2(-g.y, g.x) + vec2(.0001, .02));
  vec2 dir = vec2(k.y * uDir.x + k.x * uDir.y, k.y * uDir.y - k.x * uDir.x);
  vec2 t = normalize(vec2(dir.x * d - p.x * dir.y * cp, ${num(EYE)} * dir.y)), n = vec2(-t.y, t.x);
  float size = 62. / d;
  vUv = position; vColor = vec4(stone(aSun, aShade, p, s, aShape.w), .93 * smoothstep(.05, .3, uShadow)); vSeed = aShape.z; vAspect = aShape.x / aShape.y;
  gl_Position = place(at + (t * position.x * aShape.x + n * position.y * aShape.y) * size);
}`

const SEGMENT = `
  vec2 a = aSeg.xy, b = aSeg.zw, d = b - a; float len = max(length(d), 1e-5); vec2 t = d / len, n = vec2(-t.y, t.x);
  float w = aExtra.x, half_ = len * .5 + w * .55;
  vUv = position; vSeed = aExtra.y; vAspect = half_ / w;
  gl_Position = place((a + b) * .5 + t * position.x * half_ + n * position.y * w);`

const DAB_VERT = `${HEAD}
in vec2 position; in vec4 aSeg; in vec4 aColor; in vec2 aExtra;
${CROP}
${VARY}
void main(){ vColor = aColor; ${SEGMENT} }`

const TOWN_VERT = `${HEAD}
in vec2 position; in vec4 aSeg; in vec4 aColor; in vec2 aExtra; in vec4 aPlace;
${CROP}${TOWER}
uniform vec3 uLight, uSky; uniform float uWindows, uArcades, uLampOn;
${VARY}
void main(){
  vec3 c = aColor.rgb; float kind = aPlace.w;
  if (kind < -.5) c *= mix(uSky, uSky * vec3(.82, .84, .90), 1. - uShadow * uDay);
  else {
    vec2 q = along(aPlace.xy); float s = silhouette(q.y, aPlace.z + q.x * uDir.z);
    float inside = smoothstep(-.2, .2, s + (aExtra.y - .5) * 1.2) * uShadow;
    c *= uLight * mix(vec3(1.), vec3(.56, .58, .90), inside * (.35 + .65 * uDay)) * mix(vec3(.88, .89, .95), vec3(1.), mix(1., uShadow, uDay));
    // Shopfronts and lamps wash the lower walls in the evening.
    float wash = uLampOn * smoothstep(9., 0., aPlace.z) * step(aPlace.y, ${num(FACADE_Y + 4)}) * .8;
    c = mix(c, aColor.rgb * vec3(1., .74, .48), wash);
    if (kind >= 3. && kind - 3. < uArcades) c = mix(vec3(.98, .72, .36), vec3(1., .88, .58), fract(kind * 7.));
    else if (kind >= 1. && kind < 3. && kind - 1. < uWindows) c = mix(vec3(.96, .66, .32), vec3(1., .86, .55), fract(kind * 9.));
  }
  vColor = vec4(c, aColor.a); ${SEGMENT}
}`

const POST_FRAG = `${HEAD}
in vec2 vUv; uniform sampler2D uColor, uPaint, uColor2, uPaint2, uNoise; uniform vec2 uSize; uniform float uPx, uMix, uFlash;
out vec4 o;
float thick(vec2 p){ float a = texture(uPaint, p).r; return uMix > 0. ? mix(a, texture(uPaint2, p).r, uMix) : a; }
void main(){
  vec2 e = uPx / uSize;
  float hx = thick(vUv + vec2(e.x, 0.)) - thick(vUv - vec2(e.x, 0.));
  float hy = thick(vUv + vec2(0., e.y)) - thick(vUv - vec2(0., e.y));
  vec3 c = texture(uColor, vUv).rgb;
  if (uMix > 0.) c = mix(c, texture(uColor2, vUv).rgb, uMix);
  vec2 p = vUv * uSize / uPx;
  float weave = sin(p.x * 2.1 + sin(p.y * .11) * .6) * sin(p.y * 2.1 + sin(p.x * .13) * .6) * texture(uNoise, p / 61.).g;
  c *= 1. + clamp((hy - hx * .7) * .27, -.13, .13) + weave * .030 * (1.4 - thick(vUv));
  c += (texture(uNoise, p / 256.).g - .5) * .022;
  c = mix(c, c * vec3(.94, 1., 1.12) + vec3(.03, .05, .10), uFlash);
  o = vec4(clamp(c, 0., 1.), 1.);
}`
const POST_VERT = `${HEAD} in vec2 position; out vec2 vUv; void main(){ vUv = position * .5 + .5; gl_Position = vec4(position, 0., 1.); }`

const COATS = [0x3c4377, 0x4b4f8d, 0x2f5a78, 0x5a4a80, 0x6d4668, 0x35506a, 0x7a4c5c, 0x456f74, 0x514468].map(hex)
const BRIGHT = [0xf4ead8, 0xe9c36b, 0xd97f6a, 0xf1d2c4, 0x9fc3d0, 0xf7f1e2, 0xe3a08c].map(hex)
const HATS = [0xf6e6b8, 0xe9cf98, 0x3f3c66, 0xf8f0dc, 0x8a5a58].map(hex)
const PARASOLS = [0xfdf4e0, 0xf6dc9a, 0xf3c9bd, 0xcfe2e6, 0xfaf0d6].map(hex)
const SKIN = hex(0xd99e80), VIOLET = hex(0x6a66a6), BLUE = hex(0x5a6fb0)
const SUNNY = [0xfaebc6, 0xf8dfb0, 0xfbf0d4, 0xf6d3a2, 0xf3c5a2, 0xfbe7a6, 0xecd8d0].map(hex)
const SHADY = [0x6f6cb0, 0x5d74b6, 0x807bc0, 0x5a8fa6, 0x927ab4, 0x565a9c, 0x6a86c0].map(hex)

// Reduced motion shows the same history as a sequence of slow dissolves between still pictures.
const STILL = 10 * 60000, DISSOLVE = .30

export function mount(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.autoClear = false
  const h = hasher(SEED + '/paint'), crowd = makeCrowd(SEED)
  const camera = new THREE.Camera(), trash = []
  const keep = x => (trash.push(x), x)

  // Tiling value noise in two octave mixes, made once from the seed.
  const N = 256, lattice = (cells, id) => {
    const f = new Float32Array(N * N)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = x / N * cells, gy = y / N * cells, ix = Math.floor(gx), iy = Math.floor(gy)
      const fx = gx - ix, fy = gy - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
      const v = (a, b) => h(a % cells, b % cells, id)
      f[y * N + x] = (v(ix, iy) * (1 - sx) + v(ix + 1, iy) * sx) * (1 - sy) + (v(ix, iy + 1) * (1 - sx) + v(ix + 1, iy + 1) * sx) * sy
    }
    return f
  }
  const n1 = lattice(32, 201), n2 = lattice(64, 202), n3 = lattice(128, 203), pixels = new Uint8Array(N * N * 4)
  for (let i = 0; i < N * N; i++) {
    pixels[i * 4] = 255 * (n1[i] * .45 + n2[i] * .35 + n3[i] * .2); pixels[i * 4 + 1] = 255 * (n2[i] * .4 + n3[i] * .6); pixels[i * 4 + 3] = 255
  }
  const noise = keep(new THREE.DataTexture(pixels, N, N))
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping
  noise.magFilter = noise.minFilter = THREE.LinearFilter
  noise.needsUpdate = true

  const V3 = () => ({ value: new THREE.Vector3(1, 1, 1) }), F = v => ({ value: v })
  const uniforms = {
    uCrop: { value: new THREE.Vector4(0, 0, 1, .56) }, uNoise: F(noise), uLight: V3(), uSky: V3(), uTint: V3(),
    uDir: { value: new THREE.Vector4() }, uBell: F(0), uShadow: F(1), uDay: F(1), uSeason: F(1), uScar: F(0), uLampOn: F(0), uWindows: F(0), uArcades: F(0),
    uTrees: { value: TREES.map(() => new THREE.Vector4()) }, uLamps: { value: LAMPS.map(([x, y]) => new THREE.Vector2(x, y)) }
  }
  const material = (vertexShader) => keep(new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader, fragmentShader: DAB_FRAG, uniforms, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
  }))
  const quad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])
  const instanced = (names, count) => {
    const g = keep(new THREE.InstancedBufferGeometry()), arrays = {}
    g.setAttribute('position', new THREE.BufferAttribute(quad, 2))
    g.boundingSphere = new THREE.Sphere()
    for (const [name, size] of names) g.setAttribute(name, new THREE.InstancedBufferAttribute(arrays[name] = new Float32Array(count * size), size))
    g.instanceCount = count
    return [g, arrays]
  }
  const scene = new THREE.Scene()
  const layer = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o }

  // ---- paving ----
  {
    const list = []
    const pass = (count, len, wid, vivid) => {
      const cols = Math.round(Math.sqrt(count * 2.7 / 1.45)), rows = Math.round(count / cols)
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const id = list.length, X = -1.35 + 2.7 * (i + h(id, 1)) / cols, Y = -1.24 + 1.47 * (j + h(id, 2)) / rows
        const [x, y] = ground(X, Y)
        if (y > FACADE_Y + 2) continue
        // Calçada waves, softened into two families of tint.
        const wave = (y + 2.1 * Math.sin(x * .33)) / 9, band = wave - Math.floor(wave) < .34
        const scale = 1.3 - .75 * (Y + .56), drift = .5 + .25 * Math.sin(x * .061 + 1.3) + .25 * Math.sin(y * .083 + x * .027)
        let s = mix(SUNNY[Math.floor(h(id, 3) ** 1.35 * 7)], mix(hex(0xfbeccb), hex(0xf6d7ae), drift), .30), d = SHADY[Math.floor(h(id, 4) ** 1.1 * 7)]
        if (band) { s = mix(s, hex(0xdcbcbc), .38 + .10 * h(id, 5)); d = mix(d, hex(0x454a8c), .38) }
        if (h(id, 6) < vivid) { s = mix(s, hex(h(id, 7) < .5 ? 0xf0b48c : 0xc3cbe4), .55); d = mix(d, hex(h(id, 7) < .4 ? 0xb8839f : 0x4f9aa8), .6) }
        const slope = 2.1 * .33 * Math.cos(x * .33) * .55, v = (h(id, 8) - .5) * .06
        list.push([X, Y, x, y, len * scale * (.7 + .6 * h(id, 9)), wid * scale * (.75 + .5 * h(id, 10)), Math.atan(slope) + (h(id, 11) - .5) * .46, (h(id, 12) - .5) * .7,
          ...s.map(c => c + v), ...d.map(c => c + v)])
      }
    }
    pass(10000, .027, .0115, .02); pass(24000, .0155, .0060, .09); pass(24000, .0092, .0038, .17)
    const [g, a] = instanced([['aAt', 2], ['aWorld', 2], ['aShape', 4], ['aSun', 3], ['aShade', 3]], list.length)
    list.forEach((s, i) => { a.aAt.set(s.slice(0, 2), i * 2); a.aWorld.set(s.slice(2, 4), i * 2); a.aShape.set(s.slice(4, 8), i * 4); a.aSun.set(s.slice(8, 11), i * 3); a.aShade.set(s.slice(11, 14), i * 3) })
    layer(g, material(PAVE_VERT), 1)
  }
  {
    const count = 9000, [g, a] = instanced([['aTower', 2], ['aShape', 4], ['aSun', 3], ['aShade', 3]], count)
    for (let i = 0; i < count; i++) {
      const id = 200000 + i, bell = i < count * .5
      a.aTower.set(bell ? [43 + 18 * h(id, 1), (h(id, 2) * 2 - 1) * 8] : [38 + 59 * h(id, 1), (h(id, 2) * 2 - 1) * 13], i * 2)
      a.aShape.set([.0062 + .004 * h(id, 3), .0027 + .0012 * h(id, 4), h(id, 5), (h(id, 6) - .5) * .5], i * 4)
      const v = (h(id, 7) - .5) * .05
      a.aSun.set(mix(SUNNY[Math.floor(h(id, 8) ** 1.1 * 7)], h(id, 10) < .3 ? hex(0xe9c4b0) : hex(0xf8dfb8), .45).map(c => c + v), i * 3); a.aShade.set(SHADY[Math.floor(h(id, 9) ** 1.1 * 7)].map(c => c + v), i * 3)
    }
    layer(g, material(FINE_VERT), 2)
  }

  // ---- town, then everything that moves ----
  {
    const strokes = town(SEED), [g, a] = instanced([['aSeg', 4], ['aColor', 4], ['aExtra', 2], ['aPlace', 4]], strokes.length)
    strokes.forEach((s, i) => { a.aSeg.set(s.slice(0, 4), i * 4); a.aColor.set([s[5], s[6], s[7], s[9]], i * 4); a.aExtra.set([s[4], s[8]], i * 2); a.aPlace.set(s.slice(10, 14), i * 4) })
    layer(g, material(TOWN_VERT), 3)
  }
  const CAP = 18000, [liveG, liveA] = instanced([['aSeg', 4], ['aColor', 4], ['aExtra', 2]], CAP)
  for (const k in liveA) liveG.attributes[k].setUsage(THREE.DynamicDrawUsage)
  layer(liveG, material(DAB_VERT), 4)
  let n = 0, tint = [1, 1, 1]
  const add = (ax, ay, bx, by, w, c, seed, alpha = .96) => {
    if (n >= CAP) return
    const { aSeg, aColor, aExtra } = liveA, i = n * 4
    aSeg[i] = ax; aSeg[i + 1] = ay; aSeg[i + 2] = bx; aSeg[i + 3] = by
    aColor[i] = c[0] * tint[0]; aColor[i + 1] = c[1] * tint[1]; aColor[i + 2] = c[2] * tint[2]; aColor[i + 3] = alpha
    aExtra[n * 2] = w; aExtra[n * 2 + 1] = seed; n++
  }

  // ---- varnish: relief and weave. Two sheets, so reduced motion can dissolve between them ----
  const sheets = [0, 1].map(() => keep(new THREE.WebGLRenderTarget(4, 4, { count: 2, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })))
  const post = new THREE.Scene(), full = keep(new THREE.BufferGeometry())
  const pu = { uColor: F(null), uPaint: F(null), uColor2: F(null), uPaint2: F(null), uNoise: F(noise), uSize: { value: new THREE.Vector2() }, uPx: F(1), uMix: F(0), uFlash: F(0) }
  full.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2))
  full.boundingSphere = new THREE.Sphere()
  const varnish = new THREE.Mesh(full, keep(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: POST_VERT, fragmentShader: POST_FRAG, uniforms: pu, depthTest: false, depthWrite: false })))
  varnish.frustumCulled = false; post.add(varnish)

  // ---- light on moving things ----
  let L     // this picture's light: { f, top, day, shadow, sunny, lamps, ambient }
  function lightAt(x, y) {
    if (L.day > .995) return L.ambient
    let k = clamp((y - 84) / 7) * .85
    for (const [lx, ly] of LAMPS) k = Math.max(k, 1 - ramp(2, 11, Math.hypot(x - lx, y - ly)))
    k *= L.lamps
    return [L.ambient[0] + (1.0 - L.ambient[0]) * k, L.ambient[1] + (.84 - L.ambient[1]) * k, L.ambient[2] + (.60 - L.ambient[2]) * k]
  }

  function figure(p) {
    const { id, x, y } = p, { f, top, sunny } = L
    const shade = L.day < .4 || !sunny || p.mode === 'cafe' || towerShade(x, y, f, top)
    const tall = (p.seated ? 1.15 : 1.75) * 1.22
    const foot = project(x, y, 0), head = project(x, y, tall), u = 1.22 / foot[2]
    const cool = c => shade && L.day > .4 ? mix(c, VIOLET, .17).map(v => v * .95) : c
    tint = lightAt(x, y)
    if (!shade) {
      const l = Math.min(3.4, tall / f.tan), tip = project(x + f.dx * l, y + f.dy * l, 0)
      add(foot[0], foot[1], tip[0], tip[1], .23 * u, h(id, 30) < .5 ? VIOLET : BLUE, h(id, 31), .9 * L.shadow)
    } else add(foot[0] - .2 * u, foot[1], foot[0] + .5 * u, foot[1] + .12 * u, .17 * u, hex(0x44468a), h(id, 31), .6)
    const coat = cool(h(id, 32) < .36 ? BRIGHT[Math.floor(h(id, 33) * 7)] : COATS[Math.floor(h(id, 33) * 9)])
    const lean = (h(id, 34) - .5) * .5 * u, my = foot[1] + (head[1] - foot[1]) * .45, ny = foot[1] + (head[1] - foot[1]) * .84
    const skirt = cool(h(id, 35) < .42 ? BRIGHT[Math.floor(h(id, 36) * 7)] : COATS[Math.floor(h(id, 36) * 9)])
    const flare = (h(id, 48) - .5) * .34 * u, broad = (.24 + .14 * h(id, 37)) * u
    add(foot[0] + flare, foot[1] + .12 * u, foot[0] + lean * .5, my, broad * .9, skirt, h(id, 38))
    add(foot[0] + lean * .3 - flare * .5, my - .06 * u, foot[0] + lean, ny, broad, coat, h(id, 39))
    // one touch of light or reflected violet, set beside the coat and not on it
    const side = h(id, 49) < .5 ? -1 : 1
    add(foot[0] + side * .20 * u, my + .1 * u, foot[0] + lean + side * .16 * u, ny - .05 * u, .09 * u, shade ? mix(coat, hex(0x9db4e6), .6) : hex(0xffe9b8), h(id, 40), .9)
    const hx = foot[0] + lean, hy = head[1]
    if ((!shade && L.warm && id >= 5000 && h(id, 41) < .45) || (L.rain > .3 && p.mode !== 'cafe' && h(id, 41) < .6)) {
      const c = L.rain > .3 ? COATS[Math.floor(h(id, 42) * 9)] : PARASOLS[Math.floor(h(id, 42) * 5)], py = hy + .35 * u
      add(hx - .5 * u, py, hx + .5 * u, py + .08 * u, .46 * u, cool(c), h(id, 43))
      add(hx + .1 * u, py - .20 * u, hx + .60 * u, py - .12 * u, .16 * u, cool(mix(c, VIOLET, .45)), h(id, 44), .85)
    } else {
      const hat = h(id, 46)
      add(hx, hy - .14 * u, hx + .03 * u, hy, .17 * u, cool(SKIN), h(id, 45))
      if (hat < .5) add(hx - .20 * u, hy + .06 * u, hx + .18 * u, hy + (.02 + .12 * h(id, 50)) * u, .13 * u, cool(HATS[Math.floor(hat * 10)]), h(id, 47))
      else add(hx - .06 * u, hy + .06 * u, hx + .08 * u, hy + .04 * u, .14 * u, hex(hat < .8 ? 0x4a3f63 : 0x8a5f58), h(id, 47))
    }
  }

  function tree(t, years, leaf) {
    const { r, h: high } = canopy(years), { f } = L, id = 9000 + t.i * 500, foot = project(t.x, t.y, 0), d = foot[2]
    const crown = project(t.x, t.y, high * .6)
    tint = lightAt(t.x, t.y)
    if (years < 2.5) { // a stake and a collar of turned earth say that somebody planted this
      const s = project(t.x + .7, t.y, 2.6), b = project(t.x + .7, t.y, 0)
      add(b[0], b[1], s[0], s[1], .10 / d, hex(0xb98a62), h(id, 20)); add(foot[0] - .9 / d, foot[1], foot[0] + .9 / d, foot[1], .55 / d, hex(0x8a6272), h(id, 21))
    }
    add(foot[0], foot[1], crown[0], crown[1], (.12 + r * .055) / d, hex(0x6b5a78), h(id, 1))
    add(foot[0] - .05 / d, foot[1], crown[0] - .05 / d, crown[1], (.05 + r * .02) / d, hex(0xd9b48c), h(id, 2), .8)
    // The bare drawing underneath, seen again every winter.
    if (leaf.full < .95) {
      const bare = 1 - leaf.full
      for (let i = 0; i < 7 + r * 3; i++) {
        const a = h(id + i, 12) * 6.283, k = .35 + .5 * h(id + i, 13), z = high * (.7 + .5 * h(id + i, 14)), fork = project(t.x, t.y, high * (.32 + .3 * h(id + i, 15)))
        const E = project(t.x + Math.cos(a) * r * k * .5, t.y + Math.sin(a) * r * k * .5, high * .3 + z * .45), P = project(t.x + Math.cos(a) * r * k * .8, t.y + Math.sin(a) * r * k * .8, z)
        const c = hex(h(id + i, 16) < .7 ? 0x6b5a78 : 0xb98f80)
        add(fork[0], fork[1], E[0], E[1], (.05 + .014 * r) / d, c, h(id + i, 17), .9); add(E[0], E[1], P[0], P[1], (.04 + .008 * r) / d, c, h(id + i, 19), .85)
      }
      for (let i = 0; i < 26 * r * bare; i++) {
        const a = h(id + i, 24) * 6.283, k = Math.sqrt(h(id + i, 25)) * .92, z = high * (.62 + .5 * h(id + i, 26) * (1.2 - k)), P = project(t.x + Math.cos(a) * r * k, t.y + Math.sin(a) * r * k, z), g = 1.1 + (h(id + i, 27) - .5) * 1.8, l = .36 / d
        add(P[0] - l * Math.cos(g), P[1] - l * Math.sin(g), P[0] + l * Math.cos(g), P[1] + l * Math.sin(g), .15 / d, hex([0xa7808c, 0xc9a08c, 0x8b7aa4, 0xd8b59a][Math.floor(h(id + i, 28) * 4)]), h(id + i, 29), .55)
      }
    }
    const count = Math.round((40 + 330 * Math.min(1, r / 5)) * leaf.full), list = []
    for (let i = 0; i < count; i++) {
      const a = h(id + i, 3) * 6.283, c = h(id + i, 4) * 2 - 1, q = Math.sqrt(1 - c * c), k = .62 + .42 * h(id + i, 5)
      const m = [Math.cos(a) * q, Math.sin(a) * q, c], lump = 1 + .22 * Math.sin(a * 3 + t.i) * q
      const P = project(t.x + m[0] * r * k * lump, t.y + m[1] * r * k * lump, high * .66 + m[2] * r * .72 * k)
      const lit = L.sunny ? -m[0] * f.dx * .62 - m[1] * f.dy * .45 + m[2] * .72 + (h(id + i, 6) - .5) * .5 : m[2] * .5 + (h(id + i, 6) - .5) * .4
      const v = h(id + i, 7)
      let c1 = lit > .45 ? mix(hex(0xb9cc55), hex(0xf0e28a), v * .8) : lit > 0 ? mix(hex(0x6fa35a), hex(0xa4bd58), v) : mix(hex(0x3f7a72), hex(0x4f5f98), v * .9)
      if (h(id + i, 18) < leaf.turned) c1 = lit > .45 ? mix(hex(0xf2c14e), hex(0xf8e08a), v) : lit > 0 ? mix(hex(0xd98a3e), hex(0xe8b04a), v) : mix(hex(0xa8584a), hex(0x6a5a98), v * .8)
      list.push([m[1] * -.4 + c * .8 + h(id + i, 8) * .5, P, c1, i])
    }
    list.sort((p, q) => p[0] - q[0])
    for (const [, P, c, i] of list) {
      const l = (.34 + .3 * h(id + i, 9)) * (.45 + r / 9) / d, g = .7 + (h(id + i, 10) - .5) * 1.6
      add(P[0] - l * Math.cos(g), P[1] - l * Math.sin(g), P[0] + l * Math.cos(g), P[1] + l * Math.sin(g), l * .52, c, h(id + i, 11))
    }
  }

  function pigeons(since, time) {
    // Struck bell: up off the paving, round once, and down again.
    const there = ramp(.35, .75, L.day) * (1 - ramp(0, .2, L.rain))
    if (there < .02) return
    const up = since < 9 ? Math.sin(Math.min(1, since / 9) * Math.PI) ** .6 : 0, { f } = L
    const hour = Math.floor(time / 3600000), landing = ramp(1, 9, since), stray = (h(hour - 1, 72) + (h(hour, 72) - h(hour - 1, 72)) * landing - .5) * 4, u = 47 / f.tan, cx = u * f.dx - 15, cy = Math.min(84, AXIS_Y + u * f.dy - 2)
    tint = L.ambient
    for (let i = 0; i < 70; i++) {
      const a = h(i, 70) * 6.283 + (hour % 1000) * 4.95 + Math.min(9, since) * .55, r = (1.5 + 6.5 * Math.sqrt(h(i, 71))) * (1 + 1.1 * up)
      const x = cx + Math.cos(a) * r * 1.25 + stray, y = cy + Math.sin(a) * r, z = up * (4 + 9 * h(i, 73))
      const P = project(x, y, z), S = project(x + f.dx * z / f.tan, y + f.dy * z / f.tan, 0), w = 1 / P[2]
      add(S[0] - .28 * w, S[1], S[0] + .28 * w, S[1], .13 * w, VIOLET, h(i, 74), (.55 * L.shadow + .1) * there)
      const c = h(i, 75) < .6 ? hex(0xfffaf0) : hex(0x8d94bd), flap = up ? .5 * Math.sin(since * 40 + i) : 0
      add(P[0] - .5 * w, P[1] + flap * .4 * w, P[0] + .02 * w, P[1], .15 * w, c, h(i, 76), .96 * there)
      add(P[0], P[1], P[0] + .5 * w, P[1] + flap * .4 * w, .15 * w, c, h(i, 77), .96 * there)
    }
  }

  function lamp(x, y) {
    const a = project(x, y, 0), b = project(x, y, 5.4), d = a[2], { f } = L
    tint = L.ambient
    if (L.sunny) { const l = Math.min(14, 5.4 / f.tan), s = project(x + f.dx * l, y + f.dy * l, 0); add(a[0], a[1], s[0], s[1], .13 / d, VIOLET, .3, .85 * L.shadow); add(s[0] - .3 / d, s[1], s[0] + .3 / d, s[1], .35 / d, VIOLET, .6, .85 * L.shadow) }
    add(a[0], a[1], b[0], b[1], .15 / d, hex(0x3f5a6c), .4)
    if (L.lamps > .02) { // halo in broken touches around a white heart
      tint = [1, 1, 1]
      for (let i = 0; i < 12; i++) { const q = i / 12 * 6.283 + x, r = (.9 + .7 * h(i, 21)) / d; add(b[0] + Math.cos(q) * r, b[1] + .7 / d + Math.sin(q) * r, b[0] + Math.cos(q + .5) * r, b[1] + .7 / d + Math.sin(q + .5) * r, .30 / d, hex(i % 3 ? 0xf6b75c : 0xf9dc92), h(i, 22), .62 * L.lamps) }
      add(b[0], b[1] + .2 / d, b[0], b[1] + .9 / d, .62 / d, hex(0xfff6d8), .7, L.lamps)
    } else add(b[0], b[1], b[0], b[1] + .7 / d, .42 / d, hex(0xfaf0d0), .7)
    tint = L.ambient
    add(b[0] - .3 / d, b[1] + 1.05 / d, b[0] + .3 / d, b[1] + 1.05 / d, .16 / d, hex(0x3f5a6c), .8)
  }

  function rubble() {
    // The spire, in pieces, with its gilded ball, behind a rope.
    tint = lightAt(RUBBLE.x, RUBBLE.y)
    const { f } = L, stones = []
    for (let i = 0; i < 130; i++) {
      const a = h(i, 80) * 6.283, r = 4.6 * h(i, 81) ** .9, z = 3.4 * Math.max(0, 1 - r / 4.4) ** .8 * (.5 + .5 * h(i, 82))
      stones.push([RUBBLE.x + Math.cos(a) * r * 1.2, RUBBLE.y + Math.sin(a) * r * .8, z, i])
    }
    stones.sort((p, q) => q[1] - p[1])
    for (const [x, y, z, i] of stones) {
      const P = project(x, y, z), w = 1 / P[2], g = (h(i, 83) - .5) * 1.8, l = (.3 + .5 * h(i, 84)) * w
      add(P[0], P[1] - .3 * w, P[0] + (f.dx + .3) * w, P[1] + f.dy * .3 * w, .3 * w, VIOLET, h(i, 85), .8)
      add(P[0] - l * Math.cos(g), P[1] - l * Math.sin(g), P[0] + l * Math.cos(g), P[1] + l * Math.sin(g), (.3 + .25 * h(i, 86)) * w, hex([0xe8c9a0, 0xb98f8a, 0xf6e6cc, 0x8f86ad, 0xc9705a][Math.floor(h(i, 87) * 5)]), h(i, 88))
    }
    // The tip of the spire came down nearly whole. Anyone can see what it was part of.
    const at = (k, side, lift = 0) => project(RUBBLE.x - 3.4 + 7.6 * k - .5 * side, RUBBLE.y - 1.2 - 2.2 * k + side * 1.5, .6 + 1.2 * (1 - k) * (side + 1) + lift)
    const T = at(1, 0), w = 1 / T[2]
    add(...at(0, -1).slice(0, 2), ...at(.95, -.2).slice(0, 2), .9 * w, VIOLET, .21, .9)
    for (let i = 0; i <= 10; i++) {
      const v = i / 5 - 1, A = at(0, v), tone = v > .3 ? mix(hex(0xf4c9a0), hex(0xfbe6c4), h(i, 92)) : v > -.4 ? hex(0xd98a68) : hex(0x8d6a98)
      add(A[0], A[1], A[0] + (T[0] - A[0]) * .52, A[1] + (T[1] - A[1]) * .52, .30 * w, tone, h(i, 93)); add(A[0] + (T[0] - A[0]) * .45, A[1] + (T[1] - A[1]) * .45, T[0], T[1], .19 * w, tone, h(i, 94))
    }
    const G = [T[0] + .8 * w, T[1] - .15 * w], gold = hex(0xe2a63c)
    add(G[0] - .2 * w, G[1], G[0] + .2 * w, G[1], .85 * w, gold, .3); add(G[0] - .3 * w, G[1] + .3 * w, G[0], G[1] + .35 * w, .28 * w, hex(0xfff0b8), .6)
    add(G[0] + .7 * w, G[1], G[0] + 3 * w, G[1] - .5 * w, .17 * w, gold, .4); add(G[0] + 1.9 * w, G[1] + .7 * w, G[0] + 1.6 * w, G[1] - 1.2 * w, .17 * w, gold, .5)
    let last
    for (let i = 0; i <= 9; i++) {
      const a = i / 9 * 6.283, x = RUBBLE.x + 8.2 * Math.cos(a), y = RUBBLE.y + 7 * Math.sin(a), p = project(x, y, 0), t = project(x, y, 1.5), m = 1 / p[2]
      add(p[0], p[1], t[0], t[1], .13 * m, hex(0xc4574c), h(i, 89))
      if (last) { const c = [(last[0] + t[0]) / 2, (last[1] + t[1]) / 2 - .4 * m]; add(last[0], last[1], c[0], c[1], .07 * m, hex(0xf6ead0), h(i, 90)); add(c[0], c[1], t[0], t[1], .07 * m, hex(0xc4574c), h(i, 91)) }
      last = t
    }
  }

  function rain(amount, since, still) {
    tint = [1, 1, 1]
    for (let i = 0; i < 620 * amount; i++) {
      const fall = still ? 0 : since * (1.6 + h(i, 93)), X = -1.1 + 2.5 * h(i, 94), Y = .55 - 1.7 * ((h(i, 95) + fall) % 1), l = .030 + .03 * h(i, 96)
      add(X, Y, X - l * .22, Y - l, .0014, hex(0xa9b6dc), h(i, 97), .5)
    }
  }

  // ---- one picture ----
  const under = new THREE.Color()
  function paint(sheet, time, state, seen, still) {
    const { sun, moon, cover, treeYears, sinceBell } = seen, flash = still ? 0 : seen.flash
    const top = state.spire ? SPIRE_TOP : STUB_TOP, leaf = leaves(time)
    const daylight = ramp(-6, 6, sun.el), day = Math.max(daylight, flash), low = (1 - ramp(6, 34, sun.el)) * daylight
    const bySun = ramp(1.5, 8, sun.el) * (1 - cover), byMoon = (1 - ramp(-6, -2.5, sun.el)) * ramp(4, 14, moon.el) * (.25 + .75 * moon.phase) * (1 - .85 * cover)
    const shadow = flash > .02 ? flash : sun.el > 0 ? bySun : byMoon
    const f = flash > .02 ? shadowFrame({ az: 20, el: 49 }) : shadowFrame(sun.el > 0 ? sun : moon)
    const season = clamp(sun.season * .5 + .5), lamps = (1 - ramp(-1, 5, sun.el)) * (1 - .9 * flash), dim = 1 - .09 * cover
    // Low sun turns the whole square to apricot and rose; night to slate blue.
    const warm = [1 + .09 * low, 1 - .07 * low, 1 - .20 * low], night = [.30 + .06 * moon.phase, .35 + .07 * moon.phase, .58 + .08 * moon.phase]
    const ambient = warm.map((v, i) => night[i] + (v * dim - night[i]) * day)
    L = { f, top, day, shadow, sunny: shadow > .25 && day > .4, lamps, ambient, warm: sun.season > -.1, rain: seen.rain }
    const u = uniforms
    u.uDir.value.set(f.dx, f.dy, f.tan, top)
    u.uShadow.value = shadow; u.uDay.value = day; u.uSeason.value = season; u.uLampOn.value = lamps
    u.uTint.value.set(...warm.map(v => v * dim)); u.uLight.value.set(...ambient)
    const dusk = Math.exp(-((sun.el - 1) ** 2) / 40)
    u.uSky.value.set(.16 + .84 * day + .10 * dusk, .21 + .79 * day - .10 * dusk, .42 + .58 * day - .14 * dusk)
    u.uBell.value = still || sinceBell >= 8 ? 0 : .42 * Math.cos(sinceBell * 3.1) * (1 - sinceBell / 8) * ramp(0, .5, sinceBell)
    u.uScar.value = state.plantedAt !== null ? 1 : 0
    const evening = (sun.hour - 12 + 24) % 24 + 12     // 12..36
    u.uArcades.value = lamps * (evening < 25 ? .9 : evening < 30 ? .12 : .3)
    u.uWindows.value = lamps * (evening < 22 ? .52 : evening < 26 ? .52 - .11 * (evening - 22) : evening < 29 ? .06 : .22)
    const c = canopy(treeYears)
    TREES.forEach((t, i) => {
      const lift = c.h * .66 / f.tan, on = state.plantedAt !== null && shadow > .02
      u.uTrees.value[i].set(t.x + f.dx * lift, t.y + f.dy * lift, on ? c.r * .95 * (.25 + .75 * leaf.full) : 0, Math.min(2.2, .8 + .55 / f.tan))
    })

    n = 0
    const things = []
    for (const p of crowd(time, state)) if (p.y > 2.5 && p.y < FACADE_Y) things.push([p.y, figure, p])
    if (state.plantedAt !== null) for (const t of TREES) things.push([t.y, t => tree(t, treeYears, leaf), t])
    for (const l of LAMPS) things.push([l[1], l => lamp(...l), l])
    if (state.rubble) things.push([RUBBLE.y, rubble])
    things.sort((a, b) => b[0] - a[0])
    for (const [, draw, what] of things) draw(what)
    pigeons(still ? 30 : sinceBell, time)
    if (seen.rain > .01) rain(seen.rain, sinceBell, still)
    liveG.instanceCount = n
    for (const k in liveA) { const a = liveG.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
    under.setRGB(.95 * ambient[0], .88 * ambient[1], .79 * ambient[2], THREE.LinearSRGBColorSpace)
    renderer.setRenderTarget(sheet)
    renderer.setClearColor(under, 1); renderer.clear()
    renderer.render(scene, camera)
    pu.uFlash.value = flash
  }
  function show(a, b, k) {
    pu.uColor.value = a.textures[0]; pu.uPaint.value = a.textures[1]; pu.uColor2.value = b.textures[0]; pu.uPaint2.value = b.textures[1]; pu.uMix.value = k
    renderer.setRenderTarget(null)
    renderer.render(post, camera)
  }

  let reduced = false, held = null, front = 0
  // After a lost graphics context Three.js uploads everything again; held pictures must be repainted.
  const restored = () => { held = null }
  canvas.addEventListener('webglcontextrestored', restored)
  return {
    resize({ widthCss, heightCss, dpr }, { renderScale = 1, motion = 'full' } = {}) {
      const ratio = Math.min(dpr, 2) * renderScale
      const width = Math.max(1, Math.round(widthCss * ratio)), height = Math.max(1, Math.round(heightCss * ratio))
      renderer.setPixelRatio(1); renderer.setSize(width, height, false)
      for (const s of sheets) s.setSize(width, height)
      pu.uSize.value.set(width, height); pu.uPx.value = Math.max(1, ratio * .9)
      reduced = motion === 'reduced'; held = null
      const aspect = width / height, wide = clamp((aspect - .5) / 1.1)
      // Same picture plane, different crop. Tall screens see more of the foot of the shadow.
      const hw = Math.max(.42, Math.min(1.12, .60 * aspect)), hh = hw / aspect, top = .72 - .215 * wide
      uniforms.uCrop.value.set(.24 - .10 * wide, top - hh, hw, hh)
    },
    draw({ time, state, signals }) {
      if (!reduced) { paint(sheets[0], time, state, signals, false); return show(sheets[0], sheets[0], 0) }
      const step = Math.floor(time / STILL)
      if (held !== step) {
        const first = held === null
        front = 1 - front; held = step
        const t = Math.max(step * STILL, state.struckAt ?? 0, state.plantedAt ?? 0)
        paint(sheets[front], t, state, look(t, state), true)
        if (first) paint(sheets[1 - front], t, state, look(t, state), true)
      }
      const k = ramp(0, DISSOLVE, time / STILL - step)
      show(sheets[1 - front], sheets[front], Math.max(k, 1e-4))
    },
    dispose() {
      canvas.removeEventListener('webglcontextrestored', restored)
      renderer.setRenderTarget(null)
      for (const x of trash) x.dispose()
      trash.length = 0
      renderer.dispose()
    }
  }
}
