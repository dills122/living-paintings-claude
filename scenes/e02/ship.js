// The parts list of one ship. Each index is one load; every load is always in exactly one place.
export const PANELS = 12, STRAKES = 7
const parts = []
const add = (kind, a = 0, b = 0) => parts.push({ kind, a, b })
// Order of taking: loose gear, light spars, upper planking from the bow, heavy spars, then the face of the ship.
const upper = [], lower = []
for (let s = STRAKES - 1; s >= 0; s--) for (let p = PANELS - 1; p >= 0; p--) (s >= 4 ? upper : lower).push([p, s])
const plank = list => { const x = list.shift(); if (x) add('plank', ...x) }
add('boat', 0); add('yard', 1, 2); add('yard', 2, 2); add('boat', 1); add('yard', 0, 2)
for (let i = 0; i < 9; i++) plank(upper)
add('spar', 2, 2); add('boat', 2); add('yard', 2, 1)
for (let i = 0; i < 9; i++) plank(upper)
add('spar', 0, 2); add('figure'); add('yard', 0, 1)
for (let i = 0; i < 9; i++) plank(upper)
add('spar', 2, 1); add('yard', 2, 0); add('spar', 1, 2); add('yard', 1, 1); add('deck', 1)
while (upper.length) plank(upper)
add('gallery'); add('yard', 0, 0); add('spar', 0, 1); add('spar', 0, 0); add('yard', 1, 0)
for (let i = 0; i < 14; i++) plank(lower)
add('spar', 2, 0); add('spar', 1, 1); add('deck', 0); add('bowsprit')
while (lower.length) plank(lower)
add('spar', 1, 0)
export const PARTS = parts
export const GALLERY = parts.findIndex(p => p.kind === 'gallery')

/** Loads in a finished house, and how many plots the hill has before houses are raised a storey instead. */
export const HOUSE = 10, PLOTS = 18
