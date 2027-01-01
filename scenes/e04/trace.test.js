// The lasting change: a household leaves, its fields go to grass and then cedar, the neighbours
// cut water round the gap, and the keeper's walk bends with it. Run with:
//   node --test scenes/e04/trace.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildWorld, worldTime } from '../../jam/runtime.js'
import definition from './world.js'
import { FIELDS, route, layout } from './land.js'
import { catAt, SECOND, PACE } from './cat.js'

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

test('the cat walks everywhere she goes, through storms and a household leaving', async () => {
  const world = fresh(), log = world.events(epoch, after + 9 * 365 * DAY), { catAt: again } = await import('./cat.js?another-look')
  const storms = log.filter(e => e.type === 'storm').slice(-2).map(e => e.start), moves = log.filter(e => e.type === 'departure' || e.type === 'arrival').slice(-3).map(e => e.start)
  const starts = [...storms, ...moves].map(t => t - 1.2 * DAY).sort((a, b) => a - b)
  for (const aspect of [16 / 9, 390 / 844]) {
    const land = layout(aspect)
    let seen = 0, looks = 0
    for (const from of starts) {
      let was = null
      for (let t = Math.floor(from); t < from + 3 * DAY; t += 30000) {
        const frame = world.at(t), q = catAt(frame, land)
        if (was) {
          const step = Math.hypot(q.x - was.x, q.y - was.y) / q.s / 30000 * SECOND
          assert.ok(step < 1.6 * PACE, `${step.toFixed(2)} metres a second at ${new Date(t).toISOString()}`)
          assert.ok(Math.abs(q.shown - was.shown) < 0.25, 'she vanished')
        }
        was = q; looks++
        if (q.shown > 0.5 && q.x > 20 && q.x < land.W - 20 && q.y - 0.3 * q.s < 880) seen++
        if (looks % 997 === 0) assert.deepEqual(again(fresh().at(t), layout(aspect)), q, 'a fresh look differs')
      }
    }
    assert.ok(seen / looks > 0.5)
    console.log(`  on view ${Math.round(100 * seen / looks)}% of the time at ${aspect.toFixed(2)}`)
  }
})
