// Run from the workspace root: node --test scenes/e08/trace.test.js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildWorld } from '../../jam/runtime.js'
import { layHouses } from './terrace.js'
import definition, { HOUSES, MOON } from './world.js'

const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'))
const DAY = 86_400_000, epoch = Date.parse(manifest.epoch)
const fresh = () => buildWorld(manifest, definition)
const fullMoon = moon => epoch + moon * MOON * DAY + DAY / 24 // one in the morning
const VISIBLE = 0.26 // bleaching the painting shows clearly; see run in shaders.js

test('every missing stripe is in the house that kept it', () => {
  const world = fresh()
  let kept = 0
  for (let moon = 0; moon <= 120; moon++) {
    const { slices, held } = world.at(fullMoon(moon)).state
    for (let i = 0; i < HOUSES; i++) assert.equal(slices[i], held[i] ? 'house' : 'sky')
    kept += held.filter(Boolean).length
  }
  assert.ok(kept > 60, 'refusals happen often enough to be seen')
})

test('a house stays bleached after it gives its slice back', t => {
  const world = fresh()
  let last = world.at(fullMoon(0)).state, found
  for (let moon = 1; moon < 60 && !found; moon++) {
    const { state } = world.at(fullMoon(moon))
    const house = last.held.findIndex((moons, i) => moons >= 3 && state.held[i] === 0)
    if (house >= 0) found = { moon, house, moons: last.held[house] }
    last = state
  }
  assert.ok(found, 'a long refusal ends within sixty moons')
  const { moon, house, moons } = found
  assert.equal(world.at(epoch).state.pale[house], 0, 'the wall starts unbleached')
  const after = fresh().at(fullMoon(moon)).state
  assert.equal(after.slices[house], 'sky')
  assert.ok(after.pale[house] > 0.5)
  const later = fresh().at(fullMoon(moon + 5)).state
  assert.ok(later.pale[house] > VISIBLE, 'still visible five moons later')
  t.diagnostic(`house ${house + 1} refused for ${moons} moons, gave in before full moon ${moon}, ` +
    `bleached ${after.pale[house].toFixed(2)} then and ${later.pale[house].toFixed(2)} five moons on`)
})

test('the three review stills differ only by history', t => {
  const [before, during, after] = manifest.reviewUTC.map(at => fresh().at(Date.parse(at)).state)
  const marked = state => state.pale.map((p, i) => p > VISIBLE ? i + 1 : 0).filter(Boolean)
  const holding = state => state.held.map((m, i) => m ? i + 1 : 0).filter(Boolean)
  assert.deepEqual([marked(before), holding(before)], [[], []])
  assert.ok(holding(during).length > 0)
  assert.deepEqual(holding(after), [])
  assert.ok(after.slices.every(where => where === 'sky'))
  assert.ok(marked(after).length >= 3)
  t.diagnostic(`during: houses ${holding(during)} hold a slice; after: none do, houses ${marked(after)} stay bleached`)
})

test('a fresh read is under five seconds at the freeze and thirty days on', t => {
  for (const [name, wall] of [['freeze', '2026-12-28T05:26:00Z'], ['thirty days on', '2027-01-27T05:26:00Z']]) {
    const at = epoch + (Date.parse(wall) - epoch) * manifest.speed, start = performance.now()
    const { day } = fresh().at(at)
    const ms = performance.now() - start
    assert.ok(ms < 5000)
    t.diagnostic(`${name}: night ${day}, ${ms.toFixed(0)} ms`)
  }
})

// The cat is worked out from the clock, so a fresh copy of her must agree with one that has been running for nights.
const wide = [layHouses(1.86), 1.12], tall = [layHouses(1.34, 1.62), 1.9]

test('the cat never hurries and no part of her jumps', async t => {
  const { PACE, cat, whereabouts } = await import('./cat.js')
  const STEP = 20_000, MINUTE = 60_000
  for (const view of [wide, tall]) {
    let last, shape, fastest = 0, leap = 0
    for (let time = 13.5 * DAY; time < 17 * DAY; time += STEP) { // three short walks and the long way home
      const now = whereabouts(time, ...view)
      if (last) fastest = Math.max(fastest, Math.hypot(...now.p.map((v, i) => v - last.p[i])) / now.size / (STEP / 1000))
      // Every corner of her, on the move and at each change of pose.
      const points = (now.moving || last?.moving || time % (80 * MINUTE) < 15 * MINUTE) && time % (160 * MINUTE) < 80 * MINUTE ? cat(time, ...view).place : null
      if (shape && points) for (let i = 0; i < points.length; i += 3) leap = Math.max(leap, Math.hypot(points[i] - shape[i], points[i + 1] - shape[i + 1], points[i + 2] - shape[i + 2]) / now.size)
      last = now; shape = points
    }
    t.diagnostic(`fastest ${(fastest * 360).toFixed(2)} of her own metres for each second the visitor sees, and no part moves more than ${leap.toFixed(2)} in twenty seconds`)
    assert.ok(fastest <= PACE * 1.6, `she went ${(fastest * 360).toFixed(2)} m for each second the visitor sees`)
    assert.ok(leap < 0.22, `part of her moved ${leap.toFixed(3)} m in twenty seconds`)
  }
})

test('the cat is above the porter at every door, and the water keeps her on the middle roof', async () => {
  const live = await import('./cat.js'), again = await import('./cat.js?fresh')
  for (const view of [wide, tall]) {
    const middle = live.whereabouts(5 * DAY / 24, ...view)
    assert.equal(middle.house, (HOUSES - 1) / 2)
    for (let day = 0; day < 65; day++) for (const hour of [12, 17, 22]) {
      const time = (day + hour / 24) * DAY, now = live.whereabouts(time, ...view)
      assert.ok(!now.moving && now.house === day % HOUSES, `night ${day + 1}, ${hour} h`)
      assert.deepEqual(live.whereabouts(time, ...view, 0, false, true).p, middle.p)
    }
    for (const time of [400.3, 12.24, 207.97, 0.35].map(day => day * DAY)) assert.deepEqual(again.cat(time, ...view), live.cat(time, ...view))
  }
})
