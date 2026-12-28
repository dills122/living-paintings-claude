// A painting's clock. Live follows the shared clock at the artist's speed.
// Choosing another speed carries on from the same instant in a private copy of the world.
// Adapted from upgrade/jam/playback.js in github.com/dills122/living-paintings.
export function playback(manifest, build, worldTime, now = Date.now) {
  const live = build()
  let local, anchor, origin, rate = manifest.speed
  const at = wall => Math.floor(local ? origin + (wall - anchor) * rate : worldTime(manifest, wall))
  return {
    get rate() { return rate },
    get isLive() { return !local },
    time: () => at(now()),
    frame() { return (local ?? live).at(at(now())) },
    select(next) {
      if (next === rate) return
      const wall = now(), instant = at(wall)
      if (!local) { const copy = build(); copy.at(instant); local = copy }
      // Building the copy takes a moment, so restart the count now to avoid a skip.
      origin = instant; anchor = now(); rate = next
    },
    rejoin() { local = undefined; rate = manifest.speed }
  }
}
