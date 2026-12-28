// Every painting: changing speed must never move the picture in time.  node --test gallery/playback.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
const dir = new URL('./dist/entries/', import.meta.url)
for (const file of readdirSync(dir)) test(file, async () => {
  const { open } = await import(new URL(file, dir)); let wall = Date.parse('2026-12-28T05:26:00Z')
  const clock = open(() => wall), speed = clock.rate, start = clock.time(), before = structuredClone(clock.frame())
  clock.select(1); assert.equal(clock.time(), start); assert.deepEqual(clock.frame(), before)
  wall += 5000; assert.equal(clock.time(), start + 5000); clock.frame()
  clock.select(speed * 2); assert.equal(clock.time(), start + 5000)
  wall += 1000; assert.equal(clock.time(), start + 5000 + 2000 * speed); clock.frame()
  clock.rejoin(); assert.ok(clock.isLive); assert.equal(clock.time(), start + 6000 * speed); clock.frame()
})
