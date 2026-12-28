import * as THREE from 'three'
import { MOON, ERRAND, LONG, errand } from './world.js'
import { POOL } from './terrace.js'

const TAU = Math.PI * 2
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = t => t * t * (3 - 2 * t)
export const span = (x, a, b) => ease(clamp((x - a) / (b - a)))
export const PATH = POOL + 0.45 // he walks on the stone lip

// Where he waits for each house: the point on the rim that looks nearest its door from `eye`.
export function waitingPlaces(houses, eye, reach) {
  const limit = Math.min(1.75, reach + 0.1)
  return houses.map(({ left, right }) => {
    const door = (left[0] + right[0]) / 2 / (eye[2] - (left[1] + right[1]) / 2)
    let best = 0, miss = Infinity
    for (let a = -limit; a <= limit; a += 0.004) {
      const off = Math.abs(PATH * Math.sin(a) / (eye[2] + PATH * Math.cos(a)) - door)
      if (off < miss) [best, miss] = [a, off]
    }
    return best
  })
}

// Where the porter is: an angle around the basin, zero at the far side, growing to the right.
// Outside the errand he walks once round the whole rim to the next door.
export function walk(day, dayProgress, places) {
  const hour = dayProgress * 24, end = ERRAND + LONG
  const door = d => places[errand((d + MOON) % MOON).house]
  if (hour >= ERRAND && hour < end) return { angle: door(day), walking: false }
  const next = hour >= end ? day + 1 : day
  const u = ((hour - end + 24) % 24) / (24 - LONG)
  const from = door(next - 1), to = door(next) + TAU
  return { angle: from + (to - from) * (0.7 * u + 0.3 * ease(u)), walking: true }
}

// The errand in stages, as shares of its ten hours.
export function stage(kind, progress) {
  const p = progress, busy = kind !== 'pass'
  let lift = busy ? span(p, 0.03, 0.13) * (1 - span(p, 0.90, 0.99)) : 0
  let door = 0, lamp = null, slice = null
  if (kind === 'give') {
    door = span(p, 0.05, 0.12) * (1 - span(p, 0.93, 0.99))
    slice = p < 0.70 ? { from: 'sky', to: 'pole', t: span(p, 0.12, 0.66) } : { from: 'pole', to: 'window', t: span(p, 0.72, 0.90) }
    lamp = span(p, 0.84, 0.95)
  } else if (kind === 'take') {
    door = span(p, 0.05, 0.12) * (1 - span(p, 0.42, 0.50))
    slice = p < 0.36 ? { from: 'window', to: 'pole', t: span(p, 0.13, 0.33) } : { from: 'pole', to: 'sky', t: span(p, 0.38, 0.97) }
    lamp = 1 - span(p, 0.08, 0.20)
  } else if (kind === 'refuse') {
    // He knocks at the window three times. The door never opens.
    const knock = clamp((p - 0.18) / 0.5)
    if (knock > 0 && knock < 1) lift -= 0.34 * Math.pow(Math.abs(Math.sin(knock * Math.PI * 3)), 3)
  }
  return { lift, door, lamp, slice }
}

function sheet(paint) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  paint(c.getContext('2d'))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  return t
}

// A porter in a long coat and a wide hat, small enough to give the houses their height.
export const figureTexture = () => sheet(g => {
  const coat = () => {
    g.beginPath()
    g.moveTo(66, 424)
    g.bezierCurveTo(72, 330, 78, 250, 84, 190)
    g.bezierCurveTo(88, 152, 108, 136, 132, 134)
    g.bezierCurveTo(160, 136, 172, 156, 180, 182)
    g.lineTo(236, 232)
    g.lineTo(228, 254)
    g.lineTo(178, 226)
    g.bezierCurveTo(182, 300, 190, 360, 200, 424)
    g.closePath()
  }
  g.fillStyle = 'rgb(26,23,30)' // boots, mid-stride
  g.beginPath(); g.moveTo(96, 415); g.lineTo(82, 494); g.lineTo(106, 508); g.lineTo(76, 508); g.lineTo(70, 496); g.lineTo(78, 415); g.fill()
  g.beginPath(); g.moveTo(152, 415); g.lineTo(162, 496); g.lineTo(194, 502); g.lineTo(194, 509); g.lineTo(144, 509); g.lineTo(130, 415); g.fill()
  g.fillStyle = 'rgb(47,40,47)'
  coat()
  g.fill()
  g.save()
  coat()
  g.clip()
  g.fillStyle = 'rgba(0,0,0,.34)' // back of the coat, away from the lamp
  g.beginPath(); g.moveTo(50, 430); g.lineTo(80, 130); g.lineTo(118, 130); g.quadraticCurveTo(104, 280, 118, 430); g.fill()
  g.strokeStyle = 'rgba(0,0,0,.4)'
  g.lineWidth = 5
  g.beginPath(); g.moveTo(146, 170); g.quadraticCurveTo(146, 300, 156, 430); g.stroke()
  g.strokeStyle = 'rgba(255,205,130,.75)'
  g.lineWidth = 9
  coat()
  g.save(); g.beginPath(); g.rect(150, 130, 106, 300); g.clip(); coat(); g.stroke(); g.restore()
  g.restore()
  g.fillStyle = 'rgb(120,96,80)' // a little of the face
  g.beginPath(); g.ellipse(138, 110, 17, 24, 0, 0, 7); g.fill()
  g.fillStyle = 'rgb(40,34,41)' // muffler, then the hat
  g.beginPath(); g.ellipse(132, 134, 27, 12, 0.05, 0, 7); g.fill()
  g.beginPath(); g.ellipse(134, 92, 56, 10, -0.05, 0, 7); g.fill()
  g.beginPath(); g.moveTo(103, 90); g.bezierCurveTo(104, 50, 112, 44, 134, 44); g.bezierCurveTo(156, 44, 162, 52, 164, 90); g.fill()
})

// The pole, with a shallow hook to carry a slice and a lamp hung where the hand is.
export const poleTexture = () => sheet(g => {
  g.strokeStyle = 'rgb(24,21,28)'
  g.lineWidth = 6
  g.beginPath(); g.moveTo(128, 510); g.lineTo(128, 50); g.stroke()
  g.lineWidth = 5
  g.beginPath(); g.arc(128, 14, 36, Math.PI * 0.94, Math.PI * 0.06, true); g.stroke()
})

export const porterVertex = /* glsl */ `
uniform vec4 uFeet; uniform vec4 uCut; out vec2 vUv;
void main(){
  vUv = vec2(uFeet.w > 0. ? uv.x : 1. - uv.x, uv.y);
  float side = uFeet.w > 0. ? 1. : -1.;
  vec3 p = vec3(uFeet.x + side * uCut.z + position.x * uCut.x, uFeet.y + uCut.w + (position.y + .5) * uCut.y, uFeet.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
export const porterFragment = /* glsl */ `
in vec2 vUv; uniform sampler2D uFigure; uniform float uNight; uniform vec3 uHaze; uniform vec4 uFeet; out vec4 outColor;
void main(){
  vec4 t = texture(uFigure, vUv);
  vec3 c = mix(t.rgb, uHaze, .10 * smoothstep(0., -11., uFeet.z));
  outColor = vec4(c * t.a, t.a);
}`
