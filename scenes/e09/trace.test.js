// node --test scenes/e09/trace.test.js
// The sow's visit must outlast the sow: mud, wash order, lost whiteness and one new hurdle.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildWorld, worldTime } from '../../jam/runtime.js'
import definition from './world.js'
import { crossings, RIPE } from './layout.js'
import { catAt, TOP_SPEED } from './cat.js'

const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url)))
const world = () => buildWorld(manifest, definition)
const [before, during, after] = manifest.reviewUTC.map(Date.parse)
const DAY = 864e5
const muddy = state => state.beds.flatMap((bed, b) => bed.mud === null ? [] : [b])

test('a stranger can read the escape from what is left', t => {
  const w = world()
  const [a, b, c] = [before, during, after].map(at => w.at(at))
  const [escape] = w.events(before, during).filter(e => e.type === 'escape')
  assert.ok(escape, 'an escape starts between the first two stills')
  const run = escape.data
  assert.equal(muddy(a.state).length, 0, 'clean before')
  assert.equal(a.state.fence[run.hurdle].down, false)
  assert.ok(b.active.some(e => e.type === 'escape'), 'she is loose in the second still')
  assert.equal(b.state.fence[run.hurdle].down, true)
  // After: nobody is running, the marks remain and lie only on her line.
  assert.ok(!c.active.some(e => ['escape', 'lead', 'mend'].includes(e.type)), 'the activity is over')
  const line = crossings(run).map(x => x.b)
  assert.ok(muddy(c.state).length >= 4 && muddy(c.state).every(x => line.includes(x)), 'mud stays on webs she crossed')
  assert.equal(c.state.fence[run.hurdle].set, escape.start >= before ? a.day : -1, 'one hurdle is new')
  assert.ok(c.state.fence.every((h, i) => i === run.hurdle || h.set < a.day), 'and it is the only new one')
  t.diagnostic(`hurdle ${run.hurdle}, webs crossed ${line.join(' ')}, still muddy ${muddy(c.state).join(' ')}`)
})

test('the scar shrinks by two webs an evening and those start again from brown', t => {
  const w = world(), [escape] = w.events(before, during).filter(e => e.type === 'escape')
  const noon = escape.start - (escape.start - Date.parse(manifest.epoch)) % DAY + DAY / 2
  const counts = []
  for (let d = 0; d < 5; d++) counts.push(muddy(w.at(noon + d * DAY).state).length)
  const first = counts[0]
  assert.deepEqual(counts, [0, 1, 2, 3, 4].map(d => Math.max(0, first - 2 * d)))
  const line = crossings(escape.data).map(x => x.b).slice(0, 2)
  const later = w.at(noon + 4 * DAY).state, was = w.at(before).state
  for (const b of line) assert.ok(!later.beds[b].web || later.beds[b].n < was.beds[b].n, `web ${b} lost its whiteness`)
  t.diagnostic(`muddy webs at noon on five days: ${counts.join(', ')}`)
})

test('a crew that ran after her falls a wetting behind', () => {
  const w = world(), [escape] = w.events(before, during).filter(e => e.type === 'escape')
  const { missed } = w.at(during).state
  assert.ok(missed.length > 0)
  const wets = w.events(escape.start - 36e5, escape.start).filter(e => e.type === 'wet' && missed.includes(e.data.g))
  assert.ok(wets.length > 0)
  for (const e of wets) {
    const x = w.at(e.start).state.beds, y = w.at(e.end).state.beds
    for (let b = e.data.g * 4; b < e.data.g * 4 + 4; b++) assert.equal(y[b].n, x[b].n, `web ${b} missed its wetting`)
  }
})

test('history stays in bounds and loads fast at the freeze and 30 days on', t => {
  for (const wall of ['2026-12-28T05:26:00Z', '2027-01-27T05:26:00Z']) {
    const at = worldTime(manifest, Date.parse(wall)), t0 = performance.now(), { state, day } = world().at(at), ms = performance.now() - t0
    assert.ok(ms < 5000)
    assert.ok(state.beds.every(bed => bed.n >= 0 && bed.n <= RIPE) && state.fence.every(h => h.set <= day))
    assert.ok(state.trails.length < 6 && state.vat.length <= 4)
    t.diagnostic(`${wall} is meadow day ${day}: read in ${ms.toFixed(0)} ms, ${state.escapes} escapes, ${state.sold} webs sold, ${state.washed} rewashed`)
  }
})

test('the cat sleeps on clean dry cloth, moves over before it is wetted and never jumps in time', t => {
  const w = world(), step = 2000, dawn = before - (before - Date.parse(manifest.epoch)) % DAY
  let last, asleep = 0, all = 0
  for (let d = -6; d < 8; d++) {
    const from = dawn + d * DAY, wets = w.events(from - DAY, from + DAY).filter(e => e.type === 'wet')
    for (let minute = from; minute < from + DAY; minute += 6e4) {
      const { cat, beds } = w.at(minute).state, when = new Date(minute).toISOString(), place = cat.findLast(s => s.at <= minute)
      for (let at = minute; at < minute + 6e4; at += step) {
        const now = catAt(cat, at)
        if (last) assert.ok(Math.hypot(now.x - last.x, now.z - last.z, now.up - last.up) <= TOP_SPEED * step, 'no jump at ' + when)
        last = now
      }
      all++
      if (catAt(cat, minute).curl < 1) continue
      asleep++
      assert.ok(beds[place.b].web && beds[place.b].mud === null, 'on clean cloth at ' + when)
      assert.ok(!wets.some(e => e.data.g === place.b >> 2 && e.start <= minute && e.end + 36e5 > minute), 'on dry cloth at ' + when)
    }
  }
  for (const at of [before, during, after, dawn + 5 * 36e5, dawn + 17.5 * 36e5 + 9 * 6e4]) assert.deepEqual(world().at(at).state.cat, w.at(at).state.cat)
  t.diagnostic(`asleep ${Math.round(100 * asleep / all)}% of the time`)
})
