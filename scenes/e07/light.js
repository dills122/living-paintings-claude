export const vertex = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const common = `
precision highp float;
varying vec2 vUv;
uniform vec2 uOrigin, uAcross, uDown; // screen to cloth, in centimetres
uniform vec4 uRegion;
vec2 toCloth(vec2 uv) { return uOrigin + uAcross * uv.x + uDown * (1.0 - uv.y); }
vec2 toTex(vec2 p) { vec2 t = (p - uRegion.xy) / uRegion.zw; return vec2(t.x, 1.0 - t.y); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`

// Pass 1: the room's light on the cloth and everything standing on it.
export const light = common + `
uniform sampler2D tCloth, tRelief, tWare, tSeen, tCast, tThrough, tPatch0, tPatch1, tRaise0, tRaise1;
uniform vec4 uPatch0, uPatch1; // centre, half size, on or off
uniform vec3 uEye, uSunColor, uSkyColor, uLampColor, uCandleColor;
uniform vec4 uTable;
uniform vec3 uLamp, uCandle, uMoth0, uMoth1;
uniform vec3 uSteam[6];
uniform vec2 uSun; // horizontal direction toward the sun or moon
uniform float uTan, uClock, uBreeze, uTall, uPass, uWall;

float tableEdge(vec2 p, float grow) {
  vec2 q = abs(p - uTable.xy) / (uTable.zw + grow);
  return (pow(pow(q.x, 2.7) + pow(q.y, 2.7), 1.0 / 2.7) - 1.0) * uTable.w;
}
vec2 inPatch(vec2 p, vec4 a) { vec2 t = (p - a.xy) / (2.0 * a.z) + 0.5; return vec2(t.x, 1.0 - t.y); }
float has(vec2 t, vec4 a) { return a.w * step(0.0, t.x) * step(t.x, 1.0) * step(0.0, t.y) * step(t.y, 1.0); }
float relief(vec2 p) {
  float v = texture2D(tRelief, toTex(p)).r;
  vec2 a = inPatch(p, uPatch0), b = inPatch(p, uPatch1);
  if (has(a, uPatch0) > 0.0) { vec4 c = texture2D(tRaise0, a); v = v * (1.0 - c.a) + c.r; }
  if (has(b, uPatch1) > 0.0) { vec4 c = texture2D(tRaise1, b); v = v * (1.0 - c.a) + c.r; }
  return v;
}
vec3 clothAt(vec2 p) {
  vec3 v = texture2D(tCloth, toTex(p)).rgb;
  vec2 a = inPatch(p, uPatch0), b = inPatch(p, uPatch1);
  if (has(a, uPatch0) > 0.0) { vec4 c = texture2D(tPatch0, a); v = v * (1.0 - c.a) + c.rgb; }
  if (has(b, uPatch1) > 0.0) { vec4 c = texture2D(tPatch1, b); v = v * (1.0 - c.a) + c.rgb; }
  return v;
}
float bar(float v, float at, float half_, float soft) { return 1.0 - smoothstep(half_ - soft, half_ + soft, abs(v - at)); }
// Light that finds its way through a window: panes, bars, the camellia outside, and anyone who crosses it.
// uWall is -1 for the west window at the left end of the room and 1 for the east window at the right.
float crossing = 0.0;
float window(vec2 p, float h) {
  float x = uWall < 0.0 ? p.x : 268.0 - p.x;
  float s = (x + 40.0) / max(0.05, abs(uSun.x));
  vec2 w = vec2(p.y + uSun.y * s, h + uTan * s);
  float soft = 0.35 + s * 0.0065;
  float v = smoothstep(-76.0 - soft, -76.0 + soft, w.x) * (1.0 - smoothstep(76.0 - soft, 76.0 + soft, w.x));
  v *= smoothstep(8.0 - soft, 8.0 + soft, w.y) * (1.0 - smoothstep(101.0 - soft, 101.0 + soft, w.y));
  if (v <= 0.0) return 0.0;
  for (int i = 0; i < 4; i++) v *= 1.0 - bar(w.x, -54.0 + 33.0 * float(i), 1.9, soft);
  for (int i = 0; i < 2; i++) v *= 1.0 - bar(w.y, 39.0 + 31.0 * float(i), 1.9, soft);
  vec2 move = vec2(sin(uClock * 1.13) + 0.5 * sin(uClock * 2.41 + w.y * 0.05), cos(uClock * 1.57) * 0.6) * (0.5 + 1.9 * uBreeze);
  vec2 l = w + move * (0.4 + 0.6 * noise(w * 0.05)) + (uWall < 0.0 ? 0.0 : 210.0);
  float leaves = noise(l * 0.115 + 4.0) * 0.6 + noise(l * 0.29 + 9.0) * 0.4;
  float grow = 0.2 + 0.46 * smoothstep(12.0, 80.0, length((w - vec2(2.0, 54.0)) * vec2(1.0, 1.1)));
  v *= mix(1.0, smoothstep(-0.07, 0.07, leaves - grow + 0.12), 0.72);
  if (uPass >= 0.0) {
    float at = mix(-118.0, 118.0, uPass), bob = 1.6 * abs(sin(uPass * 22.0)), blur = 0.9 + soft * 1.1;
    float head = 1.0 - smoothstep(8.5 - blur, 8.5 + blur, length((w - vec2(at, 84.0 + bob)) * vec2(1.0, 0.8)));
    vec2 b = vec2(abs(w.x - at), w.y - 72.0 - bob);
    float body = (1.0 - smoothstep(-blur, blur, b.y)) * (1.0 - smoothstep(17.0 - blur, 17.0 + blur, b.x + pow(max(0.0, b.y + 13.0) / 13.0, 2.0) * 12.0));
    crossing = max(head, body);
    v *= 1.0 - 0.94 * crossing;
  }
  return v;
}
vec3 blocked(vec2 p, float h, vec2 dir, float climb, float reach, float dither, float spread) {
  vec3 got = vec3(1.0);
  for (int i = 0; i < 44; i++) {
    float t = (float(i) + dither) / 44.0, s = 0.5 + reach * pow(t, 1.7), ray = h + 0.22 + s * climb;
    if (ray > uTall) break;
    vec2 u = toTex(p + dir * s);
    float hit = smoothstep(0.0, 0.22 + s * spread, texture2D(tCast, u).r * uTall - ray);
    if (hit > 0.0) { vec3 c = texture2D(tThrough, u).rgb; got = min(got, mix(vec3(1.0), c * c, hit)); }
  }
  return got;
}
// A moth close to the bulb throws two large soft wings onto the linen.
float moth(vec2 p, vec3 m) {
  if (m.z <= 0.0) return 1.0;
  vec2 d = p - m.xy; float a = m.z * 0.7; d = vec2(cos(a) * d.x + sin(a) * d.y, -sin(a) * d.x + cos(a) * d.y);
  float flap = 0.45 + 0.55 * abs(sin(uClock * 5.2 + m.z));
  vec2 w = vec2(abs(d.x) / flap - 5.0, d.y + abs(d.x) * 0.25);
  float wing = 1.0 - smoothstep(0.45, 1.25, length(w / vec2(7.4, 5.6)));
  float body = 1.0 - smoothstep(0.4, 1.3, length(d / vec2(1.5, 5.0)));
  return 1.0 - 0.8 * max(wing, body);
}
void main() {
  vec2 p = toCloth(vUv), t = toTex(p), e = vec2(0.17, 0.0);
  vec4 ware = texture2D(tWare, t);
  float h = texture2D(tSeen, t).r * uTall;
  vec3 albedo = clothAt(p) * (1.0 - ware.a) + ware.rgb;
  albedo = pow(albedo, vec3(2.2));
  float edge = tableEdge(p, 0.0), onTable = 1.0 - smoothstep(5.8, 6.6, edge);
  float up = max(h, 0.0);
  bool floor_ = onTable < 0.5 && h < 0.5;
  if (floor_) up = -74.0;
  vec2 q = uEye.xy + (p - uEye.xy) * (1.0 - up / uEye.z);

  // Slope: weave and stitches up close, the sides of tall things further out.
  vec2 d1 = vec2(relief(p + e.xy) - relief(p - e.xy), relief(p + e.yx) - relief(p - e.yx)) * 1.05;
  vec2 g = e * 2.0;
  vec2 d2 = vec2(texture2D(tSeen, toTex(p + g.xy)).r - texture2D(tSeen, toTex(p - g.xy)).r, texture2D(tSeen, toTex(p + g.yx)).r - texture2D(tSeen, toTex(p - g.yx)).r) * uTall / (4.0 * e.x);
  vec2 slope = d1 / (2.0 * e.x) * (1.0 - ware.a) + clamp(d2, -2.5, 2.5) * step(0.02, ware.a) * 0.55;
  vec3 n = normalize(vec3(-slope, 1.0)), sun = normalize(vec3(uSun, uTan));
  float face = clamp(dot(n, sun) / sun.z, 0.0, 2.1);
  float dither = 0.5 + 0.5 * (noise(p * 3.1) - 0.5);

  vec3 direct = vec3(0.0);
  float pane = window(q, up);
  if (pane > 0.002) {
    if (floor_) direct = vec3(pane * smoothstep(-3.0, 4.0, tableEdge(q + uSun * 74.0 / uTan, 5.0)));
    else direct = pane * blocked(q, up, uSun, uTan, min(98.0, uTall / uTan), dither, 0.034) * face;
  }

  float near = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785; vec2 o = vec2(cos(a), sin(a));
    near += clamp((texture2D(tCast, toTex(q + o * 2.2)).r * uTall - up) / 5.0, 0.0, 1.0) * (0.6 + 0.5 * max(0.0, dot(o, uSun)));
    near += clamp((texture2D(tCast, toTex(q + o * 5.5)).r * uTall - up) / 14.0, 0.0, 1.0) * (0.5 + 0.6 * max(0.0, dot(o, uSun)));
  }
  float open = 1.0 - (floor_ ? 0.0 : min(0.62, near * 0.075));

  // The lamp overhead: a warm pool, with every shadow pointing away from its middle.
  vec3 warm = vec3(0.0);
  if (uLampColor.r > 0.004) {
    vec3 l = vec3(uLamp.xy - q, uLamp.z - up); float d = max(length(l.xy), 0.01);
    float fall = pow(uLamp.z * uLamp.z / dot(l, l), 1.15), lean = clamp(dot(n, normalize(l)) / (l.z / length(l)), 0.0, 1.7);
    vec3 pass = floor_ ? vec3(smoothstep(-2.0, 3.0, tableEdge(q + l.xy * 74.0 / l.z, 5.0))) : blocked(q, up, l.xy / d, l.z / d, min(d, 42.0), dither, 0.06);
    warm += uLampColor * fall * lean * pass * moth(q, uMoth0) * moth(q, uMoth1) * mix(1.0, open, 0.5);
  }
  if (uCandleColor.r > 0.004) {
    vec3 l = vec3(uCandle.xy - q, uCandle.z - up); float d = max(length(l.xy), 0.01);
    if (!floor_) warm += uCandleColor / (1.0 + dot(l, l) / 520.0) * (d < 3.0 ? vec3(1.0) : blocked(q, up, l.xy / d, l.z / d, max(0.5, min(d - 7.5, 50.0)), dither, 0.05));
  }

  // Skylight from the window side, dimmer deeper into the room and close under things.
  float depth = mix(1.04, 0.72, smoothstep(0.0, 235.0, p.x + (p.y - 60.0) * 0.3));
  vec3 sky = uSkyColor * depth * open * (0.8 + 0.2 * dot(n, normalize(vec3(uSun, 0.8))) / 0.62);
  if (floor_) sky *= 0.9 - 0.4 * (1.0 - smoothstep(6.0, 15.0, edge));
  sky *= 1.0 - 0.3 * (1.0 - smoothstep(-3.0, 0.5, -edge)) * onTable;
  // Whoever stands at the window also stands in front of the sky.
  sky *= 1.0 - 0.34 * crossing;
  // Lit linen throws a little warmth back.
  vec3 bounce = (uSunColor * vec3(0.10, 0.075, 0.05) + uLampColor * 0.05) * (floor_ ? 0.3 : 1.0);
  vec3 all = sky + bounce + uSunColor * direct + warm;
  vec3 col = albedo * all;

  for (int i = 0; i < 6; i++) {
    vec3 s = uSteam[i]; if (s.z <= 0.0) continue;
    vec2 d = p - s.xy; float along = dot(d, vec2(0.8, -0.6)), across = dot(d, vec2(0.6, 0.8));
    if (along < -3.0 || along > 17.0 || abs(across) > 7.0) continue;
    float curl = noise(vec2(along * 0.24 - uClock * 0.9, float(i) * 5.0)) - 0.5;
    float w = 1.3 + max(0.0, along) * 0.2, wisp = exp(-pow((across - curl * (2.0 + along * 0.45)) / w, 2.0));
    wisp *= smoothstep(-3.0, 1.0, along) * (1.0 - smoothstep(5.0, 17.0, along)) * (0.35 + 0.9 * noise(vec2(along * 0.5 - uClock * 1.7, across * 0.7 + float(i))));
    col = mix(col, all * 0.9, min(0.55, wisp * s.z));
  }
  if (uCandleColor.r > 0.004) {
    vec2 at = uEye.xy + (uCandle.xy - uEye.xy) * uEye.z / (uEye.z - uCandle.z);
    vec2 d = p - at; float r = length(d * vec2(1.0, 1.0));
    col += vec3(1.6, 1.0, 0.35) * exp(-r * r / 0.9) * 1.4 + vec3(0.5, 0.24, 0.07) * exp(-r * 0.32) * 0.5;
  }
  col = col / (1.0 + max(vec3(0.0), col - 0.75) * 0.55);
  gl_FragColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), 1.0);
}`

// Between: let a change settle over about a second, so nothing on the table simply blinks into place.
export const settle = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tNow, tPast;
uniform float uKeep;
void main() { gl_FragColor = vec4(mix(texture2D(tNow, vUv).rgb, texture2D(tPast, vUv).rgb, uKeep), 1.0); }`

// Pass 2: the same picture laid down again in dabs fixed to the cloth.
export const paint = common + `
uniform sampler2D tLit;
uniform vec2 uPixels;
uniform float uDensity; // lit pixels per centimetre
uniform float uStroke; // screen pixels per centimetre
uniform mat2 uTurn; // cloth direction to screen direction
uniform vec4 uFocus;
vec3 litAt(vec2 cloth, float lod) {
  vec2 d = uTurn * (cloth - toCloth(vec2(0.5)));
  return textureLod(tLit, vec2(0.5) + d * uDensity / uPixels * vec2(1.0, -1.0), lod).rgb;
}
vec4 dabs(vec2 p, float size, float lod, float stretch, float colour, float seed) {
  vec2 g = p / size, id = floor(g);
  vec3 sum = vec3(0.0); float total = 0.0, cover = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = id + vec2(x, y); vec2 r = hash2(c + seed);
    vec2 at = c + 0.15 + 0.7 * r;
    float a = 0.75 + (noise(at * size * 0.045 + seed) - 0.5) * 3.4 + (hash(c + seed + 7.0) - 0.5) * 0.9;
    vec2 d = g - at; d = vec2(cos(a) * d.x + sin(a) * d.y, -sin(a) * d.x + cos(a) * d.y);
    float m = length(d / vec2(0.78 * stretch, 0.40));
    float bristle = noise(vec2(d.x * 3.0, d.y * 15.0) + c * 7.0) * 0.28;
    float k = 1.0 - smoothstep(0.62, 1.0, m + bristle);
    if (k <= 0.0) continue;
    vec3 col = litAt(at * size, lod);
    float l = dot(col, vec3(0.3, 0.6, 0.1));
    float pick = hash(c * 1.7 + seed + 3.0), amt = colour * (0.55 + 0.9 * (1.0 - abs(l - 0.5) * 1.3));
    // Broken colour: rose, green, blue and gold laid side by side, averaging back to the tone they stand on.
    vec3 shift = pick < 0.27 ? vec3(0.085, -0.03, -0.012) : pick < 0.5 ? vec3(-0.06, 0.04, -0.015) : pick < 0.77 ? vec3(-0.05, -0.012, 0.085) : vec3(0.055, 0.03, -0.085);
    col += shift * amt + (hash(c + seed + 21.0) - 0.5) * 0.055 * colour;
    float w = k * exp(hash(c + seed + 13.0) * 5.0);
    sum += col * w; total += w; cover = max(cover, k);
  }
  return vec4(sum / max(total, 1e-4), cover);
}
void main() {
  vec2 p = toCloth(vUv);
  float px = uDensity, scale = max(1.0, 6.2 / uStroke);
  vec3 sharp = litAt(p, 0.0), soft = litAt(p, 3.2);
  float detail = smoothstep(0.035, 0.17, length(sharp - soft));
  float focus = 1.0 - smoothstep(uFocus.z * 0.92, uFocus.z * 1.5, distance(p, uFocus.xy));
  float calm = mix(0.62, 1.0, smoothstep(0.42, 0.8, dot(soft, vec3(0.3, 0.6, 0.1))));
  vec4 a = dabs(p, 3.4 * scale, log2(px * scale * 1.6), 1.15, calm, 3.0);
  vec4 b = dabs(p, 1.75 * scale, log2(px * scale * 0.7), 1.1, calm, 41.0);
  vec4 c = dabs(p, 0.92 * scale, max(0.0, log2(px * scale * 0.26)), 1.15, 0.8, 97.0);
  vec3 col = mix(soft, a.rgb, a.a);
  col = mix(col, b.rgb, b.a * 0.82);
  col = mix(col, c.rgb, c.a * mix(0.62, 0.95, detail));
  col = mix(col, sharp, clamp(detail * 0.5 + focus * 0.34, 0.0, 0.8));
  // Canvas tooth and a slow fall-off toward the corners.
  float tooth = noise(gl_FragCoord.xy * 0.55) - 0.5;
  col += tooth * 0.022;
  vec2 v = vUv - 0.5; col *= 1.0 - dot(v, v) * 0.34;
  gl_FragColor = vec4(col, 1.0);
}`
