// node --test scenes/e01/trace.test.js
// The trace: a tank's shadow stays on the wall after the tank has gone.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildWorld, worldTime } from '../../jam/runtime.js'
import definition from './world.js'
import { covers, isUnderCoat, outlines, shade, spared, wallAt } from './memory.js'
import { DROP, onWall, hull, stageParts, sunSlope, tankStage, loftParts, loftPlace } from './space.js'

const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url)))
const fresh = () => buildWorld(manifest, definition)
const [before, during, after] = manifest.reviewUTC.map(Date.parse)
const DAY = 864e5
// Two spots at the same height: the heart of the tank's shadow, and open wall beside it.
const HEART = [11.5, 5], OPEN = [8.0, 9.5]

// Is something standing in the way of the sun at this spot right now?
function shadedNow(point, snap) {
  const beam = { s: sunSlope(snap.dayProgress * 24), k: DROP }
  const parts = [...loftParts(loftPlace(snap.state.loft)), ...(snap.state.tank.up ? stageParts(tankStage(0)) : [])]
  return covers(point, parts.map(part => hull(part.map(p => onWall(p, beam)))))
}

test('before, during and after tell one story', () => {
  const [a, b, c] = [before, during, after].map(t => fresh().at(t))
  assert.equal(a.state.tank.up, true)
  assert.ok(b.active.some(e => e.type === 'tankDown'), 'the middle frame shows the tank coming down')
  assert.equal(c.state.tank.up, false)
  assert.equal(a.dayProgress, c.dayProgress, 'before and after share an hour, so the live sun is identical')
})

test('the shadow stays after its tank is gone', () => {
  const a = fresh().at(before), c = fresh().at(after)
  assert.equal(shadedNow(HEART, a), true, 'the standing tank shades the spot')
  assert.equal(shadedNow(HEART, c), false, 'nothing shades it afterwards')
  const heart = wallAt(HEART, c.state, c.day), open = wallAt(OPEN, c.state, c.day)
  assert.ok(open - heart > 0.6, `expected a strong mark, got open ${open.toFixed(3)} and heart ${heart.toFixed(3)}`)
  const weeks = fresh().at(after + 60 * DAY)
  assert.equal(weeks.state.tank.up, false)
  assert.ok(wallAt(OPEN, weeks.state, weeks.day) - wallAt(HEART, weeks.state, weeks.day) > 0.5, 'still there two months on')
})

test('an ordinary wall has no such mark', () => {
  const c = fresh().at(after), never = structuredClone(c.state)
  never.spans = never.spans.filter(s => s.kind !== 'tank')
  assert.ok(Math.abs(wallAt(HEART, never, c.day) - wallAt(OPEN, never, c.day)) < 1e-9)
})

test('the mark is made of even steps', () => {
  const c = fresh().at(after), span = shade(c.state, c.day).find(s => s.kind === 'tank')
  const shapes = outlines(span), counts = new Set()
  for (let x = 7.5; x < 15; x += 0.05) counts.add(shapes.filter(s => covers([x, 5], s)).length)
  assert.deepEqual([...counts].sort(), [0, 1, 2, 3, 4, 5])
  assert.ok(spared(c.state.coat, span, c.day) > 0.9)
})

test('painting covers the old mark, except behind the loft', () => {
  const world = fresh(), start = Date.parse(manifest.epoch)
  const job = world.events(start, start + 400 * DAY).find(e => e.type === 'repaint')
  const old = fresh().at(job.start - 1), now = fresh().at(job.end)
  assert.notEqual(now.state.coat.color, old.state.coat.color)
  assert.equal(now.state.under, old.state.coat.color)
  assert.deepEqual(now.state.spans, [])
  assert.equal(now.state.coat.loftSlot, old.state.loft.slot)
  const loft = { 0: [4, 1], 1: [18, 1], 2: [22, 1] }[old.state.loft.slot]
  assert.equal(isUnderCoat(loft, now.state), true)
  assert.equal(isUnderCoat(HEART, now.state), false)
})

test('crews and rain keep the birds in', () => {
  const world = fresh(), start = Date.parse(manifest.epoch), log = world.events(start, start + 300 * DAY)
  const crews = log.filter(e => ['tankDown', 'tankUp', 'repaint', 'loftMove'].includes(e.type)), flights = log.filter(e => e.type.startsWith('flock'))
  assert.ok(flights.length > 300)
  assert.ok(flights.every(f => !crews.some(c => f.start >= c.start && f.start < c.end)))
  const cursor = fresh()
  assert.ok(flights.every(f => cursor.at(f.start).signals.wet === 0))
  assert.ok(flights.length < 4 * 300, 'some flights are missed')
})

test('continuous playback, a fresh seek and a rewind agree', () => {
  const live = fresh()
  for (let t = before; t < after; t += 3.7 * 36e5) live.at(Math.floor(t))
  assert.deepEqual(live.at(after), fresh().at(after))
  assert.deepEqual(live.at(during), fresh().at(during))
})

test('a fresh page reads the whole history quickly', t => {
  for (const now of ['2026-12-28T05:26:00Z', '2027-01-27T05:26:00Z']) {
    const begin = performance.now(), snap = fresh().at(worldTime(manifest, Date.parse(now))), ms = performance.now() - begin
    t.diagnostic(`${now}: world day ${snap.day}, cold read ${ms.toFixed(0)} ms`)
    assert.ok(ms < 5000)
  }
})

// The cat is worked out from the clock, so a fresh copy of her must agree with one that has been running for days.
const home = (loft, slot, tank) => ({ loft, slot, tank }), birds = { up: 0, at: [0, 0, 0] }

test('the cat never hurries and no part of her jumps', async t => {
  const { PACE, cat, whereabouts } = await import('./cat.js')
  const STEP = 5000, from = after - 2 * DAY, seen = new Set()
  for (const [yard, birds, days] of [[home({ x: 16.1, z: 0 }, 1, false), { up: 0, at: [0, 0, 0] }, 3], [home({ x: 2.3, z: 0 }, 0, true), { up: 1, at: [6, 12, 5] }, 1], [home({ x: 20.4, z: 0 }, 2, false), { up: 1, at: [20, 12, 5] }, 1]]) {
    let last, shape, fastest = 0, leap = 0
    for (let time = from; time < from + days * DAY; time += STEP) {
      const now = whereabouts(time, yard, birds)
      if (last) fastest = Math.max(fastest, Math.hypot(...now.p.map((v, i) => v - last.p[i])) / (STEP / 1000))
      // Every corner of her, on the move and for a while in each hour of rest.
      const points = now.moving || last?.moving || time % 36e5 < 24e4 ? cat(time, yard, birds).faces.flatMap(f => f.points) : null
      if (shape && points) leap = points.reduce((most, p, i) => Math.max(most, Math.hypot(p[0] - shape[i][0], p[1] - shape[i][1], p[2] - shape[i][2])), leap)
      seen.add(now.where); last = now; shape = points
    }
    assert.ok(fastest <= PACE * 1.01, `she went ${fastest.toFixed(4)} m/s`)
    assert.ok(leap < 0.22, `part of her moved ${leap.toFixed(3)} m in five seconds`) // a paw swinging forward is the quickest thing about her
    t.diagnostic(`fastest ${(fastest * 120).toFixed(2)} m for each second the visitor sees, and no part moves more than ${leap.toFixed(2)} m in five seconds`)
  }
  assert.ok(seen.has('shelf') && seen.has('lamp') && seen.size > 4, 'she uses the shelf, the lamplight and the roof')
})

test('a fresh cat is the same cat, and she keeps out of the rain', async () => {
  const live = await import('./cat.js'), again = await import('./cat.js?fresh')
  const yard = home({ x: 16.1, z: 0 }, 1, false), world = fresh()
  let wet = 0, under = 0
  for (let time = before; time < before + 30 * DAY; time += 11 * 6e4) {
    const now = live.whereabouts(time, yard, birds)
    if (time % 7 === 0) assert.deepEqual(again.whereabouts(time, yard, birds), now)
    if (world.at(time).signals.wet > 0.9) { wet++; under += now.where === 'shelf' }
  }
  assert.deepEqual(again.whereabouts(before, yard, birds), live.whereabouts(before, yard, birds))
  assert.ok(under / wet > 0.9, `under the shelf for ${(100 * under / wet).toFixed(0)}% of the rain`)
})
