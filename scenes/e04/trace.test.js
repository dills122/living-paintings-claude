// The lasting change: a household leaves, its fields go to grass and then cedar, the neighbours
// cut water round the gap, and the keeper's walk bends with it. Run with:
//   node --test scenes/e04/trace.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildWorld, worldTime } from '../../jam/runtime.js'
import definition from './world.js'
import { FIELDS, route } from './land.js'

const DAY = 864e5
const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url)))
const fresh = () => buildWorld(manifest, definition)
const [before, during, after] = manifest.reviewUTC.map(Date.parse)
const epoch = Date.parse(manifest.epoch)
const gone = s => s.state.fields.flatMap((f, i) => f.kept ? [] : [i])

test('the three views are the same evening in three different years', () => {
  const views = [before, during, after].map(t => fresh().at(t).signals)
  for (const v of views) {
    assert.ok(Math.abs(v.date - views[0].date) < 1e-6, 'almanac moment differs')
    assert.ok(Math.abs(v.moon - views[0].moon) < 1e-6, 'moon differs')
    assert.ok(v.cloud < 0.05 && v.snow === 0, 'weather is not clear')
  }
})

test('the gap opens after the departure and is still there years later', () => {
  const world = fresh()
  const [a, b, c] = [before, during, after].map(t => structuredClone(world.at(t)))
  assert.equal(gone(a).length, 0)
  assert.ok(a.state.houses.every(h => h.lit))
  const left = world.events(epoch, during).find(e => e.type === 'departure')
  assert.ok(left && left.start > before && left.start < during, 'no departure between the first two views')
  const house = left.data.house
  assert.equal(b.state.houses[house].lit, false)
  assert.ok(gone(b).length >= 4)
  assert.ok(gone(b).every(id => FIELDS[id].owner === house), 'dark fields do not belong to the dark house')
  // Nothing is still happening to these fields, and they are still gone. Only their age has moved.
  for (const id of gone(b)) {
    assert.equal(c.state.fields[id].kept, false)
    assert.equal(c.state.fields[id].since, b.state.fields[id].since)
    assert.ok(id in c.state.ditches, 'no ditch round field ' + id)
    assert.equal(c.signals.water[id], 0, 'a given-up field still holds water')
  }
})

test('the keeper walks a different way because of it', () => {
  const [a, c] = [before, after].map(t => fresh().at(t))
  const moved = c.signals.gates.filter((s, k) => Math.abs(s - a.signals.gates[k]) > 0.05).length
  assert.ok(moved >= 2, 'route did not bend')
  for (let k = 1; k < c.signals.gates.length; k++) {
    const below = FIELDS.find(f => f.k === k - 1 && f.s0 <= c.signals.gates[k] && f.s1 >= c.signals.gates[k])
    if (below) assert.ok(c.state.fields[below.id].kept, 'a gate opens on to a given-up field')
  }
  assert.deepEqual(route(c.state.fields), c.signals.gates)
})

test('a storm interrupts the round, and the burst bank is stone afterwards', () => {
  const world = fresh(), log = world.events(epoch, after)
  const mended = log.filter(e => e.type === 'rebuilt').at(-1), id = mended.data.field
  const storm = log.filter(e => e.type === 'storm' && e.start < mended.start).at(-1)
  // The bank goes five hours in, and the field needs a little over an hour to empty.
  const night = fresh().at(storm.start + 7 * 36e5)
  assert.equal(night.signals.walk, null, 'the keeper went out in the storm')
  assert.equal(night.state.breach.field, id)
  assert.equal(night.signals.water[id], 0)
  const later = fresh().at(mended.start + 300 * DAY).state
  assert.ok(id in later.walls)
})

test('uninterrupted playback matches a fresh direct seek', () => {
  const live = fresh()
  for (let t = before; t < after; t += 7.3 * DAY) live.at(Math.floor(t))
  assert.deepEqual(live.at(after), fresh().at(after))
})

test('a fresh read stays under five seconds at the freeze and 30 days later', t => {
  for (const wall of ['2026-12-28T05:26:00Z', '2027-01-27T05:26:00Z']) {
    const start = performance.now()
    const s = fresh().at(worldTime(manifest, Date.parse(wall)))
    const ms = performance.now() - start
    t.diagnostic(`${wall} -> world ${new Date(s.time).toISOString()}, ${s.state.fields.filter(f => f.kept).length} fields kept, read in ${ms.toFixed(0)} ms`)
    assert.ok(ms < 5000)
  }
})
