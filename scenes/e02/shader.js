export const LIGHTS = 24, SMOKES = 8
export const vertex = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`
export const fragment = `
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform vec2 uSize;          // painting size in design units, y down
uniform float uHz, uF, uCx, uEye, uHillBase, uLevel, uDay, uCover, uBandTop, uBandH;
uniform vec2 uShipBase;      // waterline of the hull: height and slope
uniform vec4 uKeel;          // stern and bow of the hull on the sand, in metres
uniform vec4 uMoon;          // x, y, age, brightness
uniform vec2 uCloud;         // cloud drift, already wrapped to the noise period
uniform float uRipple;       // water phase, wrapped to twice the noise period
uniform vec4 uCutter;        // x, y, strength, -
uniform vec4 uLight[${LIGHTS}];   // x, y, strength, foot
uniform vec2 uLamp[${LIGHTS}];    // size, length of the reflection
uniform vec3 uSun;           // the dim day's sun: x, y, strength
uniform vec3 uSmoke[${SMOKES}];  // chimney x, y, strength
uniform vec4 uWake;          // skiff x, y, heading, strength
uniform float uShift, uStorm, uWind, uDark, uGust;
uniform sampler2D tShip, tHill, tShore, tGlow, tBand;

float h1(vec2 p){ p = mod(p, 256.); vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p, int n){ float a = .5, s = 0., t = 0.; for (int i = 0; i < n; i++){ s += a*vn(p); t += a; p = p*2. + 17.; a *= .52; } return s/t; }

const vec3 SILVER = vec3(.80, .90, .80);
const vec3 EMBER = vec3(1., .56, .20);

// Cloud thickness on a plane overhead. Shared by the sky and by the patches of light on the sand.
float cloudAt(vec2 q, int oct){
  vec2 w = vec2(fbm(q*.8 + uCloud, 3), fbm(q*.8 + uCloud + 41., 3)) - .5;
  float n = fbm(q*vec2(1., 1.25) + w*1.7 + uCloud, oct);
  return smoothstep(.585 - uCover*.40, .785 - uCover*.30, n);
}
vec3 sky(vec2 p, int oct){
  float h = clamp((uHz - p.y)/uHz, 0., 1.);
  vec3 top = mix(vec3(.018,.034,.050), vec3(.085,.115,.135), uDay);
  vec3 mid = mix(vec3(.050,.088,.100), vec3(.235,.275,.270), uDay);
  vec3 low = mix(vec3(.30,.375,.325), vec3(.66,.66,.55), uDay);
  low = mix(low*.60, low, max(uMoon.w, uDay));
  vec3 base = mix(low, mid, smoothstep(0., .42, h));
  base = mix(base, top, smoothstep(.25, 1., h));
  vec2 d = p - uMoon.xy; float r = length(d);
  float halo = uMoon.w*(1.-uDay*.8);
  float deep = 1./(h + .20);
  vec2 q = vec2((p.x - uCx)/520.*deep*.95, deep*2.3);
  float c = cloudAt(q, oct);
  float quiet = smoothstep(.40, .05, p.x/uSize.x)*smoothstep(.25, .7, h);
  c = mix(c, .82, quiet*.75);
  // Second, finer deck for the torn edges near the moon.
  float torn = fbm(vec2(p.x/74., p.y/30.) + uCloud*2. + c, oct);
  c = clamp(c + (torn - .5)*1.35*(1.-quiet*.8)*smoothstep(.0,.35,c)*(1.-smoothstep(.93,1.,c)*.6), 0., 1.);
  c *= 1. - .80*exp(-dot(d,d)/(74.*74.))*smoothstep(1.,.25,torn);
  vec3 col = base;
  col += SILVER*halo*(.40*exp(-r/80.) + .20*exp(-r/300.));
  // Day here is a low sun that never clears the cloud.
  vec2 sd = (p - uSun.xy)*vec2(.62, 1.35); float sr = length(sd); vec3 dawn = vec3(1.0,.80,.52)*uSun.z;
  col += dawn*(.55*exp(-sr/60.) + .26*exp(-sr/190.));
  // Clouds: dark bodies, silver where thin and near the moon.
  float edge = c*(1.-c)*4.;
  vec3 body = mix(top*.75, mid*.70, .35 + .5*torn);
  body = mix(body, low*.55, smoothstep(.24, 0., h));
  body += SILVER*halo*(.10*exp(-r/230.) + .20*exp(-r/70.)*(1.-c*.75));
  vec3 rim = SILVER*halo*edge*(.15 + 1.1*torn)*(.66*exp(-r/160.) + .065*exp(-r/460.));
  body += dawn*(.20*exp(-sr/170.));
  rim += dawn*edge*(.35*exp(-sr/150.) + .05*exp(-sr/420.))*(.3 + torn);
  col = mix(col, body, c*.93) + rim;
  // The disc, with its true phase.
  float R = 15.5; vec2 u = d/R; float in1 = smoothstep(1.06, .94, length(u));
  float k = cos(6.28318*uMoon.z), side = uMoon.z < .5 ? 1. : -1.;
  float lit = smoothstep(-.06, .06, side*u.x - k*sqrt(max(0., 1.-u.y*u.y)));
  col = mix(col, vec3(2.0,1.98,1.70)*(.62+.38*smoothstep(.2,.7,fbm(d*.10+3.,3))), in1*lit*(1.-c*.86)*step(p.y, uHz)*step(5., float(oct))*(1.-uDay*.6)*step(.001, uMoon.w));
  return col;
}

// Terrain of the drained flat: long ridges, pools between them, channels.
float bed(vec2 g){
  vec2 w = vec2(fbm(g*.035 + 11., 2), fbm(g*.035 + 71., 2)) - .5;
  float a = fbm(vec2(g.x*.058 + g.y*.018, g.y*.050) + w*2.6 + 5., 4);
  float b = fbm(vec2(g.x*.30, g.y*.55) + 90., 3);
  return a*.86 + b*.14;
}
vec4 soft(sampler2D t, vec2 p, float lod){ return textureLod(t, vec2(p.x/uSize.x, 1. - p.y/uSize.y), lod); }
vec2 adrift(vec2 p){ return p - vec2(uShift, 0.); }
vec4 layer(sampler2D t, vec2 p){ return texture(t, vec2(p.x/uSize.x, 1. - p.y/uSize.y)); }
vec2 glowAt(vec2 p, float lod){ return vec2(textureLod(tGlow, vec2((p.x - uShift)/uSize.x, 1. - p.y/uSize.y), lod).r, textureLod(tGlow, vec2(p.x/uSize.x, 1. - p.y/uSize.y), lod).g); }
vec4 band(vec2 p){ vec2 q = vec2(p.x/uSize.x, 1. - (p.y - uBandTop)/uBandH); return q.y < 0. || q.y > 1. ? vec4(0) : texture(tBand, q); }

float shipLine(float x){ return uShipBase.x + uShipBase.y*x; }
vec3 mirrored(vec2 p, float shake, float blur){
  // Sky from the horizon, solids from their own waterlines.
  vec3 c = sky(vec2(p.x + shake*.6, max(4., 2.*uHz - p.y - (p.y-uHz)*.85 - abs(shake)*.4)), 3);
  vec2 qh = vec2(p.x + shake, 2.*uHillBase - p.y), qs = vec2(p.x + shake, 2.*shipLine(p.x) - p.y);
  if (p.y > uHillBase) { vec4 t = soft(tHill, qh, 1.5 + blur*2.); c = mix(c, t.rgb/max(t.a,.001)*.7, t.a*(1.-blur*.4)); }
  if (p.y > shipLine(p.x)) { vec4 t = soft(tShip, adrift(qs), 2.5 + blur*2.); c = mix(c, t.rgb/max(t.a,.001)*.7, t.a*(1.-blur*.35)); }
  return c;
}

void main(){
  vec2 p = vec2(vUv.x*uSize.x, (1.-vUv.y)*uSize.y);
  // A slight wander in every edge, fixed to the canvas, keeps the drawing from looking cut.
  vec2 wob = vec2(vn(p*.11), vn(p*.11+60.)) - .5;
  vec2 pw = p + wob*1.1;
  vec3 col;
  vec2 g = vec2(0); float wet = 0., smoke = 0.;
  if (p.y < uHz) col = sky(pw, 6);
  else {
    float dy = max(p.y - uHz, .6), Z = uEye*uF/dy, X = (p.x-uCx)*Z/uF;
    g = vec2(X, Z);
    // The ebb has banked sand along the hull and scoured a pool beyond it.
    vec2 ka = uKeel.xy, kb = uKeel.zw - ka; float kd = length((g - ka - kb*clamp(dot(g-ka,kb)/dot(kb,kb),0.,1.))*vec2(1.,.8));
    float n = bed(g) + .30*smoothstep(15., 3., kd + 5.*(vn(g*.3)-.5)) - .10*smoothstep(8.,0.,abs(kd-20.)), fine = fbm(vec2(p.x*.035/(1.+dy*.006), p.y*.55/(1.+dy*.010)) + vec2(uRipple*.5, uRipple), 3);
    float near = smoothstep(0., 280., dy);
    float line = mix(.40, 1.05, uLevel) + .55*exp(-dy/24.);
    wet = max(smoothstep(-.035, .03, line - n), smoothstep(26., 12., dy));
    float sheen = mix(.50, .22, near);
    // Water, broken by ripples that grow toward the viewer.
    float shake = (fine-.5)*mix(5., 46., near)*(1. + uLevel + 2.*uStorm);
    // Cat's-paws cross the bay on the wind, breaking up every light that lies on the water.
    float gust = smoothstep(.46, .74, vn(vec2(g.x*.030 - uGust, g.y*.022 + 3.)))*(.55 + .45*min(uWind, 1.));
    shake *= 1. + 1.7*gust; fine += .10*gust;
    // The skiff's wake opens behind it and breaks whatever was lying on the water.
    if (uWake.w > 0.) {
      vec2 k = vec2((uWake.x - p.x)*uWake.z, (p.y - uWake.y)*5.);
      float arm = abs(abs(k.y) - k.x*.42 - 2.), wake = uWake.w*smoothstep(0., 12., k.x)*exp(-k.x/210.)*exp(-arm*arm/60.);
      shake += wake*30.*sin(k.x*.32 + k.y); fine += wake*.22;
    }
    vec3 water = mirrored(p, shake, 0.)*mix(.92, .62, near)*(1. - .30*gust);
    // Bare sand, still damp enough to hold a ghost of the sky.
    vec3 sand = mix(vec3(.026,.030,.030), vec3(.058,.054,.045), fbm(g*vec2(.5,1.1)+7., 4));
    sand += vec3(.05,.065,.06)*uDay;
    sand += mirrored(p, (n-.5)*60., 1.)*sheen*.50;
    sand *= (.62 + .8*smoothstep(.44,.66,n))*mix(.35, 1., smoothstep(1., 9., kd));
    // Ripple marks left by the ebb.
    float marks = sin(g.y*3.1 + 9.*vn(g*vec2(.45,.40)) + g.x*.55);
    sand *= 1. + .13*marks*near*smoothstep(.40,.62,vn(g*vec2(.35,.22)+30.));
    // Broken moonlight: each gap in the cloud lights its own stretch of the bay.
    float gap = 1. - cloudAt(vec2(g.x*.0065 + .7, g.y*.0045 + 2.2), 3);
    gap = smoothstep(.30, .85, gap);
    float w = (26. + .44*dy)*clamp(uSize.x/1500., .52, 1.);
    float dxm = (p.x - uMoon.x)/w;
    float path = exp(-dxm*dxm), wide = exp(-dxm*dxm*.10);
    float facet = smoothstep(.45, .66, fine + .10*path);
    float power = uMoon.w*(1.-uDay);
    vec3 lightOnWater = SILVER*power*(path*(.16 + 1.9*facet) + wide*.20*facet)*(.38 + .95*gap);
    vec3 lightOnSand = SILVER*power*(path*.42 + wide*.085*clamp(uSize.x/1500., .4, 1.))*(.25 + gap)*(.62 + .38*smoothstep(-.2,.9,marks))*smoothstep(.40,.62,n+.10*fine);
    float dsx = (p.x - uSun.x)/(w*1.5); float day = uSun.z*exp(-dsx*dsx);
    lightOnWater += vec3(1.,.84,.60)*day*(.10 + .62*facet)*(.3 + .7*gap); lightOnSand += vec3(1.,.84,.60)*day*.16*(.3+gap);
    sand += lightOnSand; water += lightOnWater*mix(1., .8, near);
    col = mix(sand, water, wet);
    // The lip of each pool catches the light.
    float lip = smoothstep(.030, .0, abs(line - n - .012));
    col += SILVER*lip*power*(.05 + .30*path + .07*wide)*(.2+gap)*smoothstep(4., 40., dy);
    // Windows and lanterns lie down in the wet.
    float hold = mix(.30, 1., wet);
    for (int i = 0; i < 5; i++) {
      float sx = shake*.35 + (float(i)-2.)*3.;
      vec2 e = vec2(glowAt(vec2(p.x + sx, 2.*shipLine(p.x) - p.y + float(i-2)*7.), 1.6).r*step(shipLine(p.x), p.y), glowAt(vec2(p.x + sx, 2.*uHillBase - p.y + float(i-2)*6.), 1.6).g*step(uHillBase, p.y));
      col += EMBER*(e.x + e.y)*.34*hold*(.5 + fine);
    }
    for (int i = 0; i < ${LIGHTS}; i++) {
      vec4 L = uLight[i]; if (L.z <= 0.) continue;
      float below = p.y - L.w; if (below < 0.) continue;
      float reach = uLamp[i].y, dx = (p.x + shake*.5 - L.x)/(2.4 + below*.055);
      col += EMBER*L.z*exp(-dx*dx)*exp(-below/reach)*(.18 + 1.5*smoothstep(.42,.66,fine))*mix(.45,1.15,wet);
      vec2 pool = vec2(p.x - L.x, (p.y - L.w)*3.6); col += EMBER*L.z*.16*exp(-dot(pool,pool)/(2.*pow(10. + uLamp[i].x*5., 2.)))*(.5+n);
    }
    // The cutter's light sweeps in low across the water.
    if (uCutter.z > 0.) { float dx = (p.x - uCutter.x + shake*.6)/(6.+dy*.10); col += vec3(.85,.95,1.)*uCutter.z*exp(-dx*dx)*exp(-dy/190.)*(.15 + 1.1*facet); }
  }
  // Far haze gathers where the sea meets the air.
  float hz = exp(-abs(p.y - uHz)/15.);
  col += mix(vec3(.05,.066,.06), vec3(.07), uDay)*hz*(.35 + .65*uMoon.w);

  // Chimney smoke leans with the wind and thins as it climbs.
  for (int i = 0; i < ${SMOKES}; i++) {
    vec3 S = uSmoke[i]; float v = S.y - p.y; if (S.z <= 0. || v < 0. || v > 170.) continue;
    float mid = S.x + uWind*v*(.28 + v*.0035)*(.55 + .9*vn(vec2(S.x*.004 - uGust, 7.))) + (vn(vec2(v*.045 - uRipple*1.5, float(i)*9.)) - .5)*(4. + v*.26);
    float d = (p.x - mid)/(2.4 + v*.115), a = exp(-d*d)*exp(-v/62.)*S.z*(.45 + .9*vn(vec2(p.x*.07, p.y*.09 + uRipple*2.)));
    smoke = max(smoke, a);
  }
  vec4 hill = layer(tHill, pw), ship = layer(tShip, adrift(pw)), folk = band(p)*vec4(vec3(.86), 1.), shore = layer(tShore, pw);
  // Air between the viewer and the headland lifts it slightly off black.
  hill.rgb = hill.rgb*.75 + mix(vec3(.007,.012,.013), vec3(.034,.042,.044), uDay)*hill.a*(1.-smoothstep(uHillBase-330., uHillBase, p.y)*.55);
  ship.rgb = ship.rgb*.72 + mix(vec3(.001,.002,.003), vec3(.018,.024,.026), uDay)*ship.a;
  col = mix(col, hill.rgb/max(hill.a,.001), hill.a);
  col = mix(col, ship.rgb/max(ship.a,.001), ship.a);
  col = mix(col, mix(vec3(.17,.205,.195), vec3(.36,.39,.37), uDay)*(.55 + .6*max(uMoon.w, uDay)), clamp(smoke*.62, 0., .7));
  // Contact shadow under the hull.
  col = mix(col, folk.rgb/max(folk.a,.001), folk.a);

  vec2 e0 = glowAt(p, 0.), e3 = glowAt(p, 3.2), e5 = glowAt(p, 5.2);
  col += EMBER*((e0.x+e0.y)*.42 + (e3.x+e3.y)*.55 + (e5.x+e5.y)*.75);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec4 L = uLight[i]; if (L.z <= 0.) continue;
    float r = length(p - L.xy), s = uLamp[i].x;
    col += EMBER*L.z*(1.6*exp(-r*r/(s*s)) + .30*exp(-r/(s*3.4)) + .05*exp(-r/(s*14.)));
    col += vec3(1.,.86,.6)*L.z*exp(-r*r/(s*s*.4));
  }
  if (uCutter.z > 0.) { float r = length(p - uCutter.xy); col += vec3(.9,.97,1.)*uCutter.z*(1.8*exp(-r*r/7.) + .28*exp(-r/16.) + .10*exp(-r/90.)); }
  col = mix(col, shore.rgb/max(shore.a,.001), shore.a);

  // Paint: soft directional strokes and canvas weave, both fixed in place.
  float stroke = fbm(vec2(p.x*.055 + p.y*.02, p.y*.30), 3) - .5;
  float weave = (vn(p*vec2(1.1,.35)) + vn(p*vec2(.35,1.1)) - 1.);
  col *= 1. + stroke*.26 + weave*.050;
  col += stroke*.006;
  vec2 v = (p/uSize - vec2(.5,.52))*vec2(1.0,1.05); col *= 1. - .55*smoothstep(.30,.86,length(v));
  // On a moonless night the eye opens wider. The painting does too.
  col = 1. - exp(-col*mix(1.72, 2.75, uDark));
  col = pow(max(col, 0.), vec3(.86));
  col = mix(vec3(dot(col, vec3(.3,.59,.11))), col, 1.12);
  col += (h1(gl_FragCoord.xy) - .5)/255.;
  outColor = vec4(col, 1.);
}`
