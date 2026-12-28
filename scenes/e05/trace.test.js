// The entry's own claims about what lasts. Run: node --test scenes/e05/trace.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { scene } from '../../jam/scene.js'
import { buildWorld, worldTime } from '../../jam/runtime.js'
import definition from './world.js'
import { makeCrowd } from './crowd.js'
import { LAMPS, SPIRE_TOP, STUB_TOP, TREES, shadowFrame, sunAt, towerShade } from './geometry.js'

const { manifest } = scene('e05')
const fresh = () => buildWorld(manifest, definition)
const [before, during, after] = manifest.reviewUTC.map(Date.parse)
const freeze = worldTime(manifest, Date.parse('2026-12-28T05:26:00Z')), month = worldTime(manifest, Date.parse('2027-01-27T05:26:00Z'))
const top = s => s.spire ? SPIRE_TOP : STUB_TOP
const crowd = makeCrowd(manifest.seed), world = fresh()
const settled = at => { const t = Date.parse(at), { state } = world.at(t); return { t, state, f: shadowFrame(sunAt(t)), people: crowd(t, state).filter(p => !p.moving && p.mode !== 'cafe') } }
const inShade = ({ people, f, state }) => people.filter(p => towerShade(p.x, p.y, f, top(state), -.8)).length / people.length

test('the lost spire never comes back, and neither does its shade', () => {
  const states = [before, during, after, freeze, month].map(t => world.at(t).state)
  assert.deepEqual(states.map(s => s.spire), [true, false, false, false, false])
  assert.deepEqual(states.map(s => s.rubble), [false, true, false, false, false])
  assert.equal(states[4].struckAt, states[1].struckAt)
})

test('each plane stands where the spire used to fall at its hour, out of reach of the stub', () => {
  const { plantedAt, struckAt } = world.at(after).state
  assert.ok(struckAt < plantedAt && plantedAt < after)
  for (const tree of TREES) {
    const f = shadowFrame(sunAt(Date.UTC(2028, 5, 21) + tree.hour * 3600000))
    assert.equal(towerShade(tree.x, tree.y, f, SPIRE_TOP), true, 'spire shades tree ' + tree.i)
    assert.equal(towerShade(tree.x, tree.y, f, STUB_TOP), false, 'stub misses tree ' + tree.i)
  }
  // Said plainly: later in the day the wide shaft of the longer shadow does sweep over some of them.
})

test('part of the crowd stops moving over once the trees have grown', () => {
  const share = t => { const c = crowd(t, world.at(t).state); return c.filter(p => p.mode === 'tree').length / c.length }
  assert.equal(share(before), 0)
  assert.equal(share(during), 0)
  assert.ok(share(after) > .15, 'share under trees ' + share(after))
})

test('comfort decides: shade in summer, sun in winter, lamps at night, anywhere under cloud', () => {
  const summer = inShade(settled('2028-06-20T16:00:42Z')), winter = inShade(settled('2036-01-18T13:00:42Z')), cloud = inShade(settled('2036-06-07T14:00:42Z'))
  console.log('share of settled people inside the tower shadow: summer', summer.toFixed(2), 'winter', winter.toFixed(2), 'cloud', cloud.toFixed(2))
  assert.ok(summer > .8 && winter < .1 && cloud < .4)
  const night = settled('2036-06-20T22:30:42Z').people
  const near = night.filter(p => LAMPS.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < 10)).length / night.length
  assert.ok(near > .8, 'near a lamp ' + near)
})

test('a fresh read is quick, and equals a long watch, at the freeze and 30 days later', () => {
  const watched = fresh(), start = Date.parse(manifest.epoch)
  for (const t of [freeze, month]) {
    const t0 = performance.now(), cold = fresh().at(t), ms = performance.now() - t0
    for (let i = 0; i < 400; i++) { const s = start + Math.floor((t - start) * i / 400); if (s > (watched.last ?? 0)) watched.at(s) }
    assert.deepEqual(watched.at(t), cold)
    console.log('cold read of', new Date(t).toISOString(), ms.toFixed(0) + ' ms')
    assert.ok(ms < 5000)
  }
})
