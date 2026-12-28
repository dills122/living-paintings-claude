// Every material writes three quantities, not a colour:
//   red = value (0 dark, 1 light), green = coolness (0 umber, 1 grey-blue), blue = ember light.
// The final pass turns them into a five-step tonal palette, so nothing can leave the range.
const noise = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6,1.2,-1.2,1.6) * p + 7.3; a *= 0.5; } return s / 0.9375; }
`
const field = `
uniform sampler2D uField;
vec2 fieldAt(vec2 xz){ return texture2D(uField, vec2((xz.x + 48.0) / 96.0, (xz.y + 122.0) / 116.0)).xy; }
float land(vec2 p){ float run = abs(p.y + 48.0), c = min(run, 55.0), near = max(0.0, p.y + 28.0), wide = min(34.0, abs(p.x + 16.0));
  return 0.0012*c*c + 0.04*(run-c) + 0.0034*wide*wide + 0.012*near*near; }
`
const haze = `
uniform float uHaze;
float hazeAt(float z){ return 1.0 - exp(-max(0.0, -z - 20.0) * uHaze); }
`

export const sky = {
  vertex: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragment: noise + `varying vec2 vUv; uniform float uHorizon, uAspect, uSky, uDay, uDusk, uCloud, uClock;
  void main(){
    float h = (vUv.y - uHorizon) / (1.0 - uHorizon);
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    float drag = fbm(p * vec2(1.5, 7.0) + 3.0) - 0.5;
    float bank = smoothstep(0.40, 0.78, fbm(p * vec2(1.1, 3.4) + vec2(11.0, 2.0))) * smoothstep(0.30, 0.95, vUv.x);
    float low = exp(-max(h, 0.0) * 2.7);
    float v = mix(0.52, 0.90, low) + drag * 0.055 - bank * 0.075 * smoothstep(0.05, 0.5, h);
    float side = exp(-pow((vUv.x - 0.40) * 2.0, 2.0));
    v += side * low * 0.06;
    // Broad, slow cloud by day. The left side is left almost empty.
    vec2 c = p * vec2(0.9, 2.7) - vec2(uClock * 0.045, 0.0);
    float mass = smoothstep(0.42 - 0.12 * uCloud, 0.80, fbm(c + fbm(c * 1.9) * 0.6));
    v += uDay * (0.16 + 0.05 * low - mass * (0.10 + 0.10 * uCloud) * smoothstep(0.02, 0.3, h) * mix(0.45, 1.0, vUv.x));
    v -= (1.0 - uDay) * (1.0 - uDusk) * 0.055;
    float gold = uDusk * low * (0.35 + 0.65 * side);
    v += gold * 0.05;
    gl_FragColor = vec4(v * uSky, mix(0.62, 0.16, low * (0.55 + 0.45 * side)) * (1.0 - 0.5 * uDusk), gold * 0.20, 1.0);
  }`
}

export const plate = {
  vertex: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragment: noise + `varying vec2 vUv; uniform sampler2D uMask; uniform float uSky, uDay, uSnow;
  void main(){
    float a = texture2D(uMask, vUv).r;
    a *= 0.70 + 0.35 * fbm(vUv * vec2(160.0, 18.0));
    float foot = smoothstep(0.42, 0.04, vUv.y);
    float v = (mix(0.50, 0.66, foot) + 0.10 * uDay + 0.10 * uSnow * foot) * uSky;
    a *= 0.80;
    gl_FragColor = vec4(v * a, 0.5 * a, 0.0, a);
  }`
}

export const earth = {
  vertex: `varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  fragment: noise + field + haze + `varying vec3 vW; uniform float uSky, uDay, uSnow, uClock, uGreen, uMoon; uniform float uMown[6]; uniform vec2 uScythe;
  void main(){
    vec2 g = vW.xz;
    float blades = fbm(g * vec2(2.6, 0.9)), patchy = fbm(g * 0.22 + 4.0);
    float v = 0.20 + 0.17 * (patchy - 0.35) + 0.12 * (blades - 0.5);
    float aisle = exp(-pow(mod(g.x + 4.5, 9.0) - 4.5, 2.0) * 0.22);
    v += 0.055 * aisle;
    vec4 f = texture2D(uField, vec2((g.x + 48.0) / 96.0, (g.y + 122.0) / 116.0));
    // A cut strip stays pale until the grass comes back.
    float a = (g.x + 31.5) / 9.0, id = floor(a), inside = smoothstep(0.17, 0.25, abs(fract(a) - 0.5) + 0.02 * blades);
    float cut = 0.0;
    for (int i = 0; i < 6; i++) if (float(i) == id) cut = max(uMown[i], step(0.0, uScythe.x) * step(abs(float(i) - uScythe.x), 0.1) * smoothstep(uScythe.y - 1.0, uScythe.y + 1.0, g.y));
    cut *= (1.0 - inside) * smoothstep(-108.0, -102.0, g.y) * smoothstep(-29.0, -32.0, g.y);
    float windrow = 0.6 + 0.8 * smoothstep(0.35, 0.65, vnoise(vec2(g.x * 2.2, g.y * 0.5)));
    v += 0.20 * cut * windrow;
    v -= 0.05 * uGreen * (1.0 - cut);
    v += uMoon * (0.13 + 0.08 * patchy);
    float bits = smoothstep(0.44, 0.66, fbm(g * vec2(5.5, 3.1)));
    v = mix(v, 0.13, min(1.0, f.a) * 0.75);
    v += min(1.0, f.b) * bits * 0.34;
    v += uDay * (0.10 - 0.10 * smoothstep(0.45, 0.7, fbm(g * 0.03 - vec2(uClock * 0.16, 0.0))));
    float drifted = uSnow * (0.70 + 0.5 * patchy) * (1.0 - 0.75 * min(1.0, f.a * 1.2)) * (1.0 - 0.6 * min(1.0, f.g));
    v = mix(v, 0.76 + 0.12 * patchy + 0.12 * uDay + 0.05 * (blades - 0.5), min(0.93, drifted));
    float d = hazeAt(g.y);
    v = mix(v, 0.62 + 0.10 * uDay, d);
    float edge = smoothstep(-172.0, -118.0, g.y + 16.0 * (patchy - 0.5));
    float lit = f.y * (0.75 + 0.5 * blades);
    gl_FragColor = vec4(v * uSky * edge, mix(mix(0.28, 0.40, d), 0.95, 0.85 * min(1.0, drifted)) * edge, lit * 0.75 * (1.0 - d * 0.5) * edge, edge);
  }`
}

export const tree = {
  vertex: `attribute vec3 aPos; attribute vec4 aLook; attribute vec4 aAir;
  varying vec2 vUv; varying vec4 vLook, vAir; varying float vZ;
  void main(){ vUv = uv; vLook = aLook; vAir = aAir; vZ = aPos.z;
    vec3 p = aPos + vec3(position.x * aLook.y, position.y * aLook.y, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
  fragment: noise + haze + `
  precision highp sampler2DArray;
  uniform sampler2DArray uTrees; uniform float uSky, uDay, uTurn, uSnow, uNear, uMoon;
  varying vec2 vUv; varying vec4 vLook, vAir; varying float vZ;
  void main(){
    float kind = floor(vLook.x + 0.5), bloom = vLook.z, full = vLook.w, veil = vAir.x, glow = vAir.y;
    vec2 q = vUv * 9.0 + kind * 17.0 + vAir.z * 31.0;
    vec2 wob = (vec2(fbm(q), fbm(q + 5.2)) - 0.5) * (0.018 + 0.03 * veil);
    float far = hazeAt(vZ);
    vec4 m = texture(uTrees, vec3(vUv + wob, kind), 0.6 * veil);
    float scrub = fbm(q * vec2(1.3, 2.6)) - 0.5;
    float w = 0.13 + 0.26 * veil + 0.12 * far + 0.20 * uNear;
    float th = mix(1.05, 0.36, full);
    float crown = smoothstep(th - w, th + w, m.g + scrub * 0.42) * mix(0.0, 0.97, smoothstep(0.0, 0.35, full));
    float wood = smoothstep(0.05, mix(0.40, 0.62, full), m.r) * (1.0 - 0.45 * veil);
    wood *= mix(1.0, smoothstep(0.17, 0.05, abs(vUv.x - 0.5)), smoothstep(0.45, 0.8, full));
    float shade = m.a * smoothstep(0.35, 0.95, vUv.y);
    float v = 0.115 + 0.13 * shade + 0.05 * scrub;
    v += 0.07 * uDay * shade + uTurn * (0.10 + 0.10 * shade);
    float flecks = smoothstep(1.14 - 0.62 * bloom, 1.36 - 0.62 * bloom, m.b + 0.32 * shade + 0.5 * scrub) * step(0.03, bloom);
    v = mix(v, 0.40 + 0.52 * shade, flecks * 0.92);
    float apples = smoothstep(0.74, 0.84, m.b + 0.30 * scrub) * step(0.02, vAir.w) * (1.0 - uNear) * smoothstep(0.0, 0.5, vAir.w) * crown;
    float woodOnly = wood * (1.0 - crown);
    // Fine twigs read as a grey breath around a bare tree.
    float twigs = smoothstep(0.15, 0.85, m.g + 0.2 * scrub) * (0.15 + 0.06 * uMoon) * (1.0 - smoothstep(0.2, 0.7, full));
    float a = max(max(crown, wood), twigs);
    v = mix(v, 0.13 - 0.07 * uMoon, woodOnly);
    v -= 0.05 * uMoon * (1.0 - full);
    v = mix(v, 0.62 + 0.1 * uDay, uSnow * smoothstep(0.35, 0.8, m.a + 0.3 * scrub) * max(crown, wood * 0.7) * 0.55);
    float under = smoothstep(0.62, 0.12, vUv.y);
    float e = glow * under * (0.35 + 0.65 * wood) * 0.62 + apples * (0.12 + 0.34 * uDay) + uTurn * crown * shade * 0.055;
    v = mix(v, 0.52 + 0.12 * uDay, far * (0.86 - 0.34 * uMoon));
    a *= 1.0 - 0.28 * far;
    a *= smoothstep(0.012, 0.05, vUv.y);
    // The nearest tree is half lost in the dark air around the viewer.
    float lost = uNear * (0.18 + 0.50 * smoothstep(0.62, 0.12, vUv.y + 0.35 * (vUv.x - 0.3)) + 0.22 * scrub);
    a *= 1.0 - lost;
    v = mix(v, 0.24, uNear * 0.35);
    gl_FragColor = vec4(v * uSky * a, mix(0.18, 0.5, max(far, flecks * 0.55)) * a, e * a, a);
  }`
}

export const smoke = {
  vertex: `varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
  fragment: noise + field + haze + `varying vec3 vW; uniform vec2 uDrift; uniform vec3 uLamp; uniform float uDay, uMoon, uSky, uMist, uStep, uClock;
  void main(){
    vec2 p = vW.xz;
    float gy = land(p), h = vW.y - gy;
    vec2 swim = p - uDrift;
    float n = fbm(vec2(swim.x * 0.16 + swim.y * 0.11, vW.y * 0.42 + swim.y * 0.31 - uClock * 0.25));
    float fine = fbm(vec2(swim.x * 0.55, vW.y * 1.25 + swim.y * 0.5));
    vec2 f = fieldAt(p + (n - 0.5) * vec2(7.0, 5.0));
    // Smoke spreads flat beneath the cold air: one level, whatever the ground does.
    float lid = max(4.7, gy + 2.5) + (n - 0.5) * 2.6;
    float under = smoothstep(lid + 0.75, lid - 0.9, vW.y) * smoothstep(-0.2, 0.9, h);
    float dens = f.x * (0.35 + 1.25 * smoothstep(0.22, 0.75, n)) * (0.78 + 0.44 * fine);
    // The lamp and the pots each burn a small hollow in it.
    vec2 away = p - uLamp.xy - vec2(0.0, 4.0);
    dens *= (1.0 - 0.86 * uLamp.z * exp(-dot(away * vec2(0.36, 0.17), away * vec2(0.36, 0.17)))) * (1.0 - 0.80 * min(1.0, f.y * 1.5));
    float mist = uMist * (0.5 + n) * smoothstep(3.6, 0.0, h) * smoothstep(-0.2, 0.6, h);
    float a = 1.0 - exp(-(dens * 0.62 + mist) * under * uStep);
    float crest = smoothstep(lid - 2.8, lid + 0.2, vW.y);
    float v = mix(0.56, 0.88, crest) + 0.07 * (fine - 0.5) + 0.05 * uDay + 0.16 * uMoon * (1.0 - crest);
    v = mix(v, 0.74, hazeAt(p.y) * 0.6);
    float e = f.y * (1.0 - 0.75 * crest) * (0.55 + 0.7 * n);
    gl_FragColor = vec4(v * uSky * a, mix(0.62, 0.40, crest) * a, e * a * 0.9, a);
  }`
}

export const spark = {
  vertex: `attribute vec4 aSpark; attribute vec2 aForm; varying vec2 vUv; varying float vHeat, vGlass;
  void main(){ vUv = uv * 2.0 - 1.0; vHeat = aSpark.w;
    // 0 is an open pot, 1 is glass or a loose spark, 2 is bare flame.
    vGlass = aForm.x;
    vec4 c = viewMatrix * vec4(aSpark.xyz, 1.0); c.xy += position.xy * aForm.y; gl_Position = projectionMatrix * c; }`,
  fragment: noise + `varying vec2 vUv; varying float vHeat, vGlass;
  void main(){
    float r = length(vUv), lamp = 1.0 - min(1.0, abs(vGlass - 1.0)), hot = min(1.0, vHeat);
    // A pot is a squat dark can with a leaning flame. The lamp is a small round glass.
    vec2 q = vUv + vec2(0.02 * sin(vUv.y * 30.0), 0.0);
    float width = 0.052 * smoothstep(0.150, 0.0, q.y) * smoothstep(-0.035, 0.02, q.y);
    float flame = smoothstep(width + 0.012, width - 0.012, abs(q.x)) * step(0.001, width);
    float glass = smoothstep(0.046, 0.024, length(vUv * vec2(1.0, 0.78)));
    float core = mix(flame, glass, lamp);
    float can = step(vGlass, 0.5) * smoothstep(0.052, 0.036, abs(vUv.x)) * smoothstep(-0.135, -0.120, vUv.y) * smoothstep(0.0, -0.02, vUv.y) * hot;
    float halo = exp(-r * r * 16.0) * 0.42 + exp(-r * r * 5.0) * 0.14 * smoothstep(1.0, 0.6, r);
    float e = (core * 1.25 + halo * (1.0 - 0.7 * can)) * vHeat;
    float a = max(core * 0.8 * hot, can * 0.85);
    gl_FragColor = vec4(core * 0.55 * vHeat + can * 0.06, 0.0, e, a);
  }`
}

export const figure = {
  vertex: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragment: noise + `precision highp sampler2DArray; uniform sampler2DArray uFigure; uniform float uStride, uSky, uLit; varying vec2 vUv;
  void main(){
    float m = texture(uFigure, vec3(vUv + (vnoise(vUv * 30.0) - 0.5) * 0.012, uStride)).r;
    float a = smoothstep(0.25, 0.75, m);
    float rim = smoothstep(0.42, 0.72, vUv.x) * smoothstep(0.15, 0.55, vUv.y);
    gl_FragColor = vec4(0.10 * uSky * a, 0.1 * a, rim * 0.55 * uLit * a, a);
  }`
}

export const grass = {
  vertex: sky.vertex,
  fragment: noise + `varying vec2 vUv; uniform float uAspect, uSky;
  void main(){
    float a = 0.0, tone = 0.0;
    float bank = 0.035 + 0.075 * smoothstep(0.35, 1.0, vUv.x) + 0.02 * vnoise(vec2(vUv.x * uAspect * 3.0, 1.0));
    for (int i = 0; i < 4; i++) {
      float k = 47.0 + float(i) * 23.0, lean = (float(i) - 1.4) * 0.22;
      float x = (vUv.x * uAspect - vUv.y * vUv.y * lean * 3.0 - vUv.y * lean * 0.3) * k + float(i) * 7.7, id = floor(x);
      float r = hash(vec2(id, float(i) + 3.0)), t = vUv.y / (bank * (0.45 + 1.05 * r));
      float w = 0.30 * (1.0 - t) + 0.02;
      float b = smoothstep(w + 0.16, w - 0.10, abs(fract(x) - 0.5 + (r - 0.5) * 0.3)) * step(t, 1.0) * (1.0 - 0.75 * t) * step(0.22, r);
      a = max(a, b * 0.85); tone += b * r * 0.05;
    }
    a = max(a, smoothstep(bank * 0.75, 0.0, vUv.y) * 0.9);
    gl_FragColor = vec4((0.12 + tone) * uSky * a, 0.15 * a, 0.0, a);
  }`
}

export const finish = {
  vertex: sky.vertex,
  fragment: noise + `varying vec2 vUv; uniform sampler2D uScene; uniform vec2 uSize; uniform float uDay, uDusk;
  vec3 ramp(float v, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e){
    float x = clamp(v, 0.0, 1.0) * 4.0;
    return x < 1.0 ? mix(a,b,x) : x < 2.0 ? mix(b,c,x-1.0) : x < 3.0 ? mix(c,d,x-2.0) : mix(d,e,x-3.0);
  }
  void main(){
    // Brush: each short stroke picks up paint from slightly beside itself. Fixed to the canvas.
    vec2 px = vUv * uSize / uSize.y;
    float which = smoothstep(0.42, 0.58, fbm(px * 5.0));
    vec2 dir = normalize(mix(vec2(1.0, 0.05), vec2(0.975, -0.22), step(0.5, which))), side = vec2(-dir.y, dir.x);
    vec2 s = vec2(dot(px, dir), dot(px, side));
    float bristle = vnoise(s * vec2(38.0, 260.0)), body = vnoise(s * vec2(24.0, 92.0) + 9.0);
    vec2 pull = dir * (body - 0.5) * 0.0070 + side * (bristle - 0.5) * 0.0034;
    pull *= mix(0.30, 1.0, smoothstep(0.03, 0.22, vUv.y));
    pull.x *= uSize.y / uSize.x;
    vec3 c = texture2D(uScene, vUv + pull).rgb;
    vec3 n = texture2D(uScene, vUv + pull * 0.25 + vec2(0.0, 0.6) / uSize).rgb;
    c.rg = mix(c.rg, n.rg, 0.35);
    c.b = mix(c.b, n.b, 0.6);
    float v = c.r + (bristle - 0.5) * 0.022 + (body - 0.5) * 0.024;
    // Canvas weave.
    vec2 th = px * 1130.0;
    v += (sin(th.x) * sin(th.y)) * 0.006;
    vec2 q = vUv - vec2(0.5, 0.52);
    v *= 1.0 - 0.34 * dot(q, q) ;
    // Pull towards five close values without hard steps.
    float steps = 5.0, k = v * steps - 0.5, near = floor(k + 0.5);
    v = mix(v, (near + 0.5 + 0.5 * tanh((k - near) * 3.0) / tanh(1.5)) / steps, 0.30);
    vec3 warm = ramp(v, vec3(.070,.061,.045), vec3(.170,.158,.108), vec3(.345,.335,.235), vec3(.545,.525,.390), vec3(.760,.720,.555));
    vec3 cool = ramp(v, vec3(.058,.066,.068), vec3(.130,.158,.158), vec3(.280,.330,.322), vec3(.470,.520,.490), vec3(.690,.715,.650));
    vec3 col = mix(warm, cool, clamp(c.g / max(0.25, 1.0), 0.0, 1.0));
    col = mix(col, warm * vec3(1.10, 1.0, 0.84), 0.55 * uDusk);
    float e = max(0.0, c.b);
    vec3 ember = mix(vec3(.80,.43,.155) * (0.50 + 0.75 * v), vec3(1.0,.78,.44), smoothstep(0.45, 1.5, e));
    col = mix(col, ember, 1.0 - exp(-e * 1.25));
    gl_FragColor = vec4(pow(col, vec3(0.90)), 1.0);
  }`
}

// Stakes, stumps, ladders, crates, pots and brush: red is shape, green is tone.
export const prop = {
  vertex: `attribute vec4 aSpot; attribute vec3 aKind; varying vec2 vUv; varying vec3 vKind; varying float vZ;
  void main(){ vUv = uv; vKind = aKind; vZ = aSpot.z;
    gl_Position = projectionMatrix * viewMatrix * vec4(aSpot.xyz + vec3(position.x * aSpot.w, position.y * abs(aSpot.w), 0.0), 1.0); }`,
  fragment: noise + haze + `precision highp sampler2DArray; uniform sampler2DArray uProps; uniform float uSky, uDay;
  varying vec2 vUv; varying vec3 vKind; varying float vZ;
  void main(){
    vec4 m = texture(uProps, vec3(vUv + (vnoise(vUv * 24.0) - 0.5) * 0.008, floor(vKind.x + 0.5)));
    float a = smoothstep(0.2, 0.7, m.r) * vKind.y, far = hazeAt(vZ);
    float v = m.g / max(m.r, 0.3) * (0.92 + 0.16 * uDay);
    v = mix(v, 0.6, far * 0.6);
    gl_FragColor = vec4(v * uSky * a, 0.25 * a, vKind.z * a, a);
  }`
}

// A thread of chimney smoke, which shows what the wind is doing.
export const chimney = {
  vertex: plate.vertex,
  fragment: noise + `varying vec2 vUv; uniform float uClock, uLean, uSky, uDay, uHearth;
  void main(){
    float t = vUv.y, x = (vUv.x - 0.5) * 2.0;
    float path = uLean * 0.80 * pow(t, 0.75) + (fbm(vec2(t * 3.0 - uClock * 1.6, 2.0)) - 0.5) * 0.30 * t;
    float w = 0.018 + 0.17 * t;
    float body = exp(-pow((x - path) / w, 2.0));
    float puff = 0.35 + 1.1 * smoothstep(0.3, 0.72, fbm(vec2(x * 5.0, t * 6.0 - uClock * 3.2)));
    float a = clamp(body * puff * (1.0 - t) * smoothstep(0.0, 0.03, t), 0.0, 1.0) * 0.55 * uHearth;
    float v = mix(0.80, 0.98, uDay);
    gl_FragColor = vec4(v * uSky * a, 0.35 * a, 0.0, a);
  }`
}
