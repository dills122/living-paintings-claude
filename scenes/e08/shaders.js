// Shared by every material. Colours are display values, mixed as pigment.
const common = /* glsl */ `
precision highp float;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
const vec3 CREAM = vec3(1., .925, .74);
const vec3 AMBER = vec3(1., .66, .30);
const vec3 BONE = vec3(.800,.775,.735);
`
const N = 15

// Sky, sea and one moon. Drawn once as it is, once as the water remembers it.
export const skyVertex = /* glsl */ `void main(){ gl_Position = vec4(position.xy, 1., 1.); }`
export const skyFragment = /* glsl */ `${common}
uniform vec2 uSize; uniform float uDpr, uHorizon, uNight, uTime, uMemory, uMist;
uniform vec3 uMoon; uniform float uSlice[${N}], uFull;
out vec4 outColor;
float slice(int i){ return i < 0 || i > ${N - 1} ? 0. : uSlice[i]; }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  float up = (uHorizon - p.y) / uHorizon;
  float grain = fbm(vec2(p.x * .022 + fbm(p * .006) * 2.2, p.y * .0032 + 3.));
  float veil = fbm(vec2(p.x * .0028 - uTime * .010, p.y * .008));

  vec3 topNight = vec3(.115,.150,.190), midNight = vec3(.270,.295,.340), lowNight = vec3(.610,.545,.465);
  vec3 topDay = vec3(.315,.335,.365), midDay = vec3(.475,.462,.455), lowDay = vec3(.735,.655,.555);
  vec3 top = mix(topDay, topNight, uNight), mid = mix(midDay, midNight, uNight), low = mix(lowDay, lowNight, uNight);
  float h = clamp(up + (veil - .5) * .16 + (grain - .5) * .09, 0., 1.);
  vec3 c = mix(low, mid, smoothstep(.0, .46, h));
  c = mix(c, top, smoothstep(.36, 1.05, h));
  c *= .955 + .10 * grain;

  // The sea is the same air, laid flat and a little colder.
  if (p.y > uHorizon && uMemory < .5) {
    float d = (p.y - uHorizon) / uSize.y;
    float bands = noise(vec2(p.x * .010 + uTime * .02, p.y * .35 / (.12 + d * 3.)));
    c = mix(low * vec3(.90,.93,.98), mid * vec3(.82,.90,.93), smoothstep(.0, .24, d));
    c = mix(c, low, .75 * exp(-d * 60.));
    c *= .93 + .11 * bands;
  }
  // The remembered sky is paler and has no weather in it.
  if (uMemory > .5) {
    float d = clamp((p.y - uMoon.y) / uSize.y * 3. + .5, 0., 1.);
    c = mix(vec3(.475,.500,.535), vec3(.36,.40,.46), d) * (.965 + .07 * grain);
    c = mix(c, c * vec3(1.20,1.17,1.12), 1. - uNight);
  }

  vec2 q = (p - uMoon.xy) / uMoon.z;
  float r = length(q), aa = 1.4 / (uMoon.z * uDpr);
  float strength = mix(.62, 1., uNight) * (.35 + .65 * uFull);
  c += CREAM * strength * (.22 * exp(-max(r - 1., 0.) * 1.5) + .11 * exp(-max(r - 1., 0.) * .42));

  if (r < 1. + aa) {
    float w = sqrt(max(1. - q.y * q.y, 1e-4));
    float f = clamp((q.x / w + 1.) * .5, 0., 1.) * ${N}.;
    float fw = ${N}. * .5 / w * aa * 1.3;
    int i = int(min(floor(f), ${N - 1}.));
    float t = f - float(i), a = slice(i);
    float on = a;
    if (t < fw) on = mix(mix(slice(i - 1), a, .5), a, t / fw);
    else if (1. - t < fw) on = mix(mix(slice(i + 1), a, .5), a, (1. - t) / fw);
    float seam = 1. - (.10 - .10 * uMemory) * (1. - smoothstep(0., fw * 1.8, min(t, 1. - t)));
    float maria = fbm(q * 2.3 + 4.);
    vec3 face = CREAM * (1.03 - .11 * smoothstep(.40, .75, maria)) * (1. - .10 * r * r) * seam;
    // Where a slice is missing the disc is an absence, darker than the air.
    vec3 gone = mix(c * .70, vec3(.158,.188,.232), .55 * uNight) * (.95 + .10 * grain);
    // A hairline keeps the whole disc's edge, so a slice missing from the limb is still a gap.
    gone = mix(gone, CREAM * .74, .66 * smoothstep(1. - 3.2 * aa, 1. - 1.2 * aa, r));
    c = mix(c, mix(gone, face, on), 1. - smoothstep(1. - aa, 1. + aa, r));
  }
  outColor = vec4(c, 1.);
}`

export const houseVertex = /* glsl */ `
in float aHouse; in float aKind; in float aTall; in vec2 aUv;
uniform float uMirror; uniform float uLit[${N}]; uniform float uPale[${N}]; uniform float uOpen[${N}]; uniform vec3 uWall[${N}];
out vec2 vUv; out vec2 vCell; out vec3 vWorld; out vec3 vWall; out vec4 vGlow; flat out float vKind; flat out float vPale; flat out float vTall; flat out float vOpen;
void main(){
  int i = int(aHouse + .5);
  vKind = aKind; vPale = uPale[i]; vTall = aTall; vOpen = uOpen[i]; vWall = uWall[i]; vCell = aUv;
  vUv = vec2((aHouse + aUv.x) / ${N}., aUv.y);
  vGlow = vec4(uLit[i], i > 0 ? uLit[i-1] : 0., i < ${N - 1} ? uLit[i+1] : 0., aHouse);
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position.x, position.y * uMirror, position.z, 1.);
}`
export const houseFragment = /* glsl */ `${common}
in vec2 vUv; in vec2 vCell; in vec3 vWorld; in vec3 vWall; in vec4 vGlow; flat in float vKind; flat in float vPale; flat in float vTall; flat in float vOpen;
uniform sampler2D uTone, uLight; uniform vec4 uLamp; uniform vec3 uCarry; uniform float uNight, uMirror, uTime, uMist;
uniform vec3 uHaze;
out vec4 outColor;
void main(){
  float chalk = fbm(vec2(vWorld.x * 3.1 + vWorld.z * 2.3, vWorld.y * 1.1) + vGlow.w * 9.);
  vec3 c;
  float dim = mix(1.12, .66, uNight);
  if (vKind < .5) {
    float tone = texture(uTone, vUv).r;
    vec4 l = texture(uLight, vUv);
    // Kept moonlight bleaches outward from the window: first a patch, then the whole front.
    vec2 off = vec2((vCell.x - .5) * 3.4, vWorld.y - .55 * vTall);
    off.y *= off.y < 0. ? .72 : 1.;
    float reachOut = length(off) + (chalk - .5) * 1.3 + (tone - .5) * .7;
    float edge = 1.2 + (vPale - .16) * 1.30 * vTall * .60;
    float run = smoothstep(edge + .35, edge - 1.0, reachOut) * smoothstep(.14, .26, vPale);
    float tide = smoothstep(.7, .0, abs(edge - .5 - reachOut)) * run;
    vec3 wall = mix(vWall * .74, BONE * (.90 + .16 * vPale + .10 * tide), run * .94);
    wall *= 1. - .20 * run * (1. - uNight);
    c = wall * dim * (.42 + 1.16 * tone) * (.86 + .28 * chalk);
    c *= mix(.50, 1.08, smoothstep(0., .62, vCell.y));
    float spill = vGlow.y * smoothstep(.55, 0., vCell.x) + vGlow.z * smoothstep(.45, 1., vCell.x);
    c += wall * CREAM * spill * .22 * smoothstep(1., .2, vCell.y);
    c += (wall * .85 + .10) * CREAM * l.g * vGlow.x * 1.10;
    vec3 glass = mix(vec3(.085,.095,.135), vec3(.20,.22,.27), 1. - uNight);
    c = mix(c, glass, step(.05, l.r) * (1. - vGlow.x));
    c = mix(c, CREAM * (1.05 - .10 * chalk), l.r * vGlow.x);
    c = mix(c, CREAM * .96, l.b * vOpen);
  } else if (vKind < 1.5) {
    c = mix(vWall * .86, BONE * .82, smoothstep(.42, .80, vPale + (chalk - .5) * .3)) * dim * (.40 + .34 * chalk) * mix(.80, 1.22, smoothstep(.1, 1., vCell.y));
    c = mix(c, uHaze, .07 + .10 * smoothstep(.25, .0, vCell.y));
  } else {
    float course = .5 + .5 * sin(vCell.y * 74.);
    c = mix(vec3(.125,.130,.180), vec3(.30,.31,.35), 1. - uNight) * (.80 + .34 * chalk + .10 * course);
    // A house that has kept its slice for long goes white to the ridge.
    float frost = smoothstep(.36, .72, vPale + (chalk - .5) * .34 - .10 * vCell.x);
    c = mix(c, BONE * mix(.86, .66, uNight) * (.70 + .34 * chalk + .06 * course), frost * .92);
    c += vec3(.10,.095,.085) * smoothstep(.80, 1., vCell.y);
  }
  float far = smoothstep(-2., -17., vWorld.z);
  c = mix(c, uHaze, far * .13 + .16 * smoothstep(1.6, 0., vWorld.y) * far);
  // Ground mist gathers against the walls and thins above the doors.
  float low = smoothstep(3.0, 0., vWorld.y + 1.1 * (noise(vWorld.xz * .55 + vec2(uTime * .05, 0.)) - .5));
  if (uMirror > 0.) c = mix(c, uHaze * 1.04, low * (.20 + .16 * uMist));
  // The porter's lamp, and the slice he carries, light whatever they pass.
  if (uMirror > 0.) {
    vec3 face = c * 1.5 + .045;
    float near = length((vWorld - uLamp.xyz) * vec3(1., .62, 1.));
    c += face * AMBER * uLamp.w * (.95 * exp(-near * .62));
    c += face * CREAM * uCarry.z * exp(-length((vWorld.xz - uCarry.xy)) * .42) * 1.1;
  }
  if (uMirror < 0.) c = mix(c, vec3(.17,.19,.25), .30);
  outColor = vec4(c, 1.);
}`

// The cat on the roofs. Her reflection keeps its own height while the roofs under it are squashed.
export const catVertex = /* glsl */ `
in float aWhite; uniform float uMirror, uRoof; out vec3 vWorld; out vec3 vNormal; flat out float vWhite;
void main(){
  vWorld = position; vNormal = normal; vWhite = aWhite;
  float y = uMirror > 0. ? position.y : uMirror * uRoof - (position.y - uRoof);
  gl_Position = projectionMatrix * viewMatrix * vec4(position.x, y, position.z, 1.);
}`
export const catFragment = /* glsl */ `${common}
in vec3 vWorld; in vec3 vNormal; flat in float vWhite; uniform float uNight, uMirror; uniform vec3 uHaze; out vec4 outColor;
void main(){
  vec3 c = mix(vec3(.50,.27,.12), vec3(.74,.69,.60), vWhite) * mix(1.12, .66, uNight) * (.62 + .40 * max(normalize(vNormal).y, 0.));
  c = mix(c, uHaze, smoothstep(-2., -17., vWorld.z) * .10);
  if (uMirror < 0.) c = mix(c, vec3(.17,.19,.25), .30);
  outColor = vec4(c, 1.);
}`

export const groundVertex = /* glsl */ `
out vec3 vWorld;
void main(){ vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`
export const groundFragment = /* glsl */ `${common}
in vec3 vWorld;
uniform float uNight, uLit[${N}], uPale[${N}], uOpen[${N}], uTime; uniform vec4 uLamp; uniform vec3 uCarry; uniform vec4 uDoor[${N}]; uniform float uPool; uniform vec3 uHaze;
out vec4 outColor;
void main(){
  vec2 p = vWorld.xz; float r = length(p), a = atan(p.x, -p.y);
  float ring = r * 1.45, rowId = floor(ring);
  float count = floor(6.2831 * max(rowId, 1.) / 1.45 * .95);
  float col = a / 6.28318 * count + .5 * mod(rowId, 2.);
  vec2 cell = vec2(fract(col), fract(ring));
  float w1 = fwidth(ring), w2 = fwidth(col) ;
  float joint = max(smoothstep(.07 + w1, .0, min(cell.y, 1. - cell.y)), smoothstep(.05 + w2, .0, min(cell.x, 1. - cell.x)));
  joint *= smoothstep(.75, .15, max(w1, w2));
  float stone = hash(vec2(rowId, floor(col)));
  float chalk = fbm(p * 1.7);
  vec3 base = mix(vec3(.47,.45,.43), vec3(.235,.225,.262), uNight);
  vec3 c = base * (.88 + .15 * stone + .26 * (chalk - .5)) * mix(1.06, .74, smoothstep(2., 14., p.y));
  c *= 1. - .19 * joint;
  float light = 0., stain = 0.;
  for (int i = 0; i < ${N}; i++) {
    vec2 d = p - uDoor[i].xy, n = uDoor[i].zw;
    float along = dot(d, n), across = abs(dot(d, vec2(-n.y, n.x)));
    // The same months of light leave a pale tongue from the door to the water.
    float tongue = .62 + .10 * max(along, 0.) + (chalk - .5) * .7;
    stain = max(stain, smoothstep(.10, .50, uPale[i]) * smoothstep(tongue + .25, tongue, across) * step(-.2, along) * step(along, 6.5));
    light += uOpen[i] * 1.2 * smoothstep(-.1, .3, along) * smoothstep(.75, .3, across) * exp(-max(along, 0.) * .5);
    float wide = .42 + .16 * max(along, 0.);
    light += uLit[i] * smoothstep(-.1, .3, along) * smoothstep(wide * 1.5, wide * .55, across) * exp(-max(along, 0.) * .30);
  }
  c = mix(c, BONE * mix(.98, .60, uNight) * (.80 + .20 * stone + .22 * (chalk - .5)) * (1. - .22 * joint), stain * .88);
  c += (base * 1.7 + .16) * CREAM * light * (.72 + .3 * stone) * (1. - .3 * joint) * mix(.6, 1., uNight);
  // The round water lends its first-night light to the rim.
  float side = vWorld.y > .02 ? 1. : 0.;
  c += vec3(.19,.20,.20) * exp(-abs(r - uPool) * 1.5) * mix(.45, 1., side) * (.75 + .4 * chalk);
  if (vWorld.y > .30) c = mix(c, mix(mix(vec3(.55,.53,.51), vec3(.335,.330,.360), uNight), BONE * mix(1.04, .86, uNight), stain * .9) * (.86 + .28 * chalk + .06 * stone), .78) * (1. - .30 * smoothstep(.05, .0, min(cell.x, 1. - cell.x)));
  if (vWorld.y > .30) c += vec3(.42,.40,.36) * CREAM * light * .55 * (.8 + .3 * chalk);
  vec3 face = c * 1.7 + .05;
  float near = length(vWorld - uLamp.xyz);
  c += face * AMBER * uLamp.w * (1.1 * exp(-near * .75));
  c += face * CREAM * uCarry.z * exp(-length(p - uCarry.xy) * .5) * 1.2;
  c = mix(c, uHaze, .12 * smoothstep(-4., -18., p.y));
  // The paving gives out into the sea without a wall.
  float lap = r + (noise(p * .9 + uTime * .05) - .5) * .16;
  float edge = smoothstep(18.26, 18.14, lap);
  c = mix(c, vec3(.52,.51,.50) * mix(1.3, .85, uNight), .55 * smoothstep(17.6, 17.7, r));
  c *= 1. - .35 * smoothstep(18.0, 18.2, lap);
  outColor = vec4(c * edge, edge);
}`

export const waterFragment = /* glsl */ `${common}
in vec3 vWorld;
uniform sampler2D uReflection; uniform vec2 uPixels; uniform float uDpr, uHand, uTime, uPool, uNight, uWake; uniform vec4 uStep[6]; uniform vec4 uLamp;
out vec4 outColor;
void main(){
  vec2 uv = gl_FragCoord.xy / uPixels;
  // Each footfall on the rim sends one ring across; rings bend what the water remembers.
  float slow = 0., crest = 0.;
  for (int i = 0; i < 6; i++) {
    float d = length(vWorld.xz - uStep[i].xy) - uStep[i].z;
    float w = exp(-d * d * 1.5) * uStep[i].w;
    slow += sin(d * 5.) * w; crest += exp(-d * d * 26.) * uStep[i].w;
  }
  // Flat strokes slide sideways, more freely toward the near edge.
  vec2 s = gl_FragCoord.xy / uDpr;
  float loose = .35 + .65 * smoothstep(-6., 9., vWorld.z);
  float drift = noise(vec2(s.x * .010 + uTime * .12, s.y * .085 - uTime * .16)) - .5 + .35 * (noise(vec2(s.x * .02, s.y * .21 + uTime * .3)) - .5);
  vec2 bend = vec2(drift * 9. * loose * uWake + slow * 5., slow * 5.) * uHand * uDpr / uPixels;
  vec3 c = texture(uReflection, uv + bend).rgb;
  c *= .97 + .05 * noise(vec2(vWorld.x * .8, vWorld.z * 7.));
  c += vec3(.120,.116,.104) * crest;
  c += AMBER * uLamp.w * .16 * exp(-length(vWorld.xz - uLamp.xz) * .9);
  float rim = length(vWorld.xz);
  c *= mix(.62, 1., smoothstep(uPool, uPool - 1.1, rim));
  outColor = vec4(c, 1.);
}`

// Last pass: the slice in the air, then stable paper tooth and hand-drawn edges.
export const paperFragment = /* glsl */ `${common}
uniform sampler2D uPicture; uniform vec2 uSize; uniform float uDpr, uNight, uHand;
uniform vec4 uFall; uniform float uFallId, uFallTurn, uFallGlow; uniform vec4 uTrail; uniform vec4 uFlame;
out vec4 outColor;
void main(){
  vec2 px = gl_FragCoord.xy / uDpr;
  vec2 wob = vec2(noise(px * .33) + .5 * noise(px * .9), noise(px * .33 + 40.) + .5 * noise(px * .9 + 9.)) - .75;
  wob *= uHand;
  vec2 uv = (px + wob) / uSize;
  vec3 c = texture(uPicture, uv).rgb;
  vec2 p = vec2(px.x, uSize.y - px.y) + wob * .8;
  float f = length(p - uFlame.xy) / uFlame.z;
  c += AMBER * uFlame.w * (.34 * exp(-f * .55) + .9 * exp(-f * f * 1.6));
  c = mix(c, vec3(1., .80, .44), uFlame.w * smoothstep(1., .55, f));
  if (uFall.w > 0.) {
    vec2 ab = uTrail.zw - uTrail.xy, ap = p - uTrail.xy;
    float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1.), 0., 1.);
    float d = length(ap - ab * t);
    c += CREAM * uFall.w * uFallGlow * .085 * exp(-d / (uFall.z * .10)) * t * t;
    vec2 q = p - uFall.xy; float cs = cos(uFallTurn), sn = sin(uFallTurn);
    q = mat2(cs, -sn, sn, cs) * q / uFall.z;
    c += CREAM * uFall.w * uFallGlow * (.30 * exp(-length(q * vec2(1.6, .75)) * 3.2) + .10 * exp(-length(q) * 1.2));
    float mid = (uFallId + .5) * 2. / ${N}. - 1.;
    float w = sqrt(max(1. - q.y * q.y, 1e-4));
    float f = ((q.x + mid) / w + 1.) * .5 * ${N}. - uFallId;
    float aa = ${N}. * .5 / w / uFall.z;
    float on = smoothstep(-aa, aa, f) * smoothstep(-aa, aa, 1. - f) * step(abs(q.y), .998);
    c = mix(c, CREAM * mix(.93, 1.04, uFallGlow), on * uFall.w);
  }
  float tooth = .55 * hash(floor(px * 1.0)) + .45 * noise(px * .75);
  float laid = fbm(vec2(px.x * .32, px.y * .030)) - .47;
  float l = dot(c, vec3(.3,.59,.11));
  float bite = mix(.105, .055, smoothstep(.55, .95, l));
  c *= 1. + (tooth - .5) * bite * 1.15 + laid * .075;
  c += (tooth - .5) * .016;
  vec2 v = px / uSize - .5;
  c *= 1. - .30 * dot(v, v);
  outColor = vec4(c, 1.);
}`
