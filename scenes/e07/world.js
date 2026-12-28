import { DAY, HOUR } from '../../engine/living-timeline.js'

const YEAR = 365.25
const hours = n => Math.round(n * HOUR)

// The places at the table, in centimetres. side -1 is the top edge of the picture, 1 the bottom.
// mess(y) is how many spills this person manages a year, y years after the first dinner.
export const seats = [
  { id: 'mother', x: 50, side: -1, from: 0, to: 99, kinds: ['coffee', 'wine'], mess: () => 0.75 },
  { id: 'father', x: 50, side: 1, from: 0, to: 99, kinds: ['wine', 'coffee', 'wine'], mess: () => 1.95 },
  { id: 'elder', x: 104, side: -1, from: 1.2, to: 21, kinds: ['soup', 'ink', 'berry', 'soup', 'wine'], mess: y => Math.max(0.9, 10.5 - Math.abs(y - 5) * 1.2) },
  { id: 'younger', x: 106, side: 1, from: 5.5, to: 25, kinds: ['soup', 'berry', 'ink'], mess: y => Math.max(0.6, 5.4 - Math.abs(y - 11) * 0.75) },
  { id: 'grandmother', x: 164, side: 1, from: 0, to: 8.6, kinds: ['coffee'], mess: () => 2.1 },
  { id: 'visitor', x: 160, side: -1, from: 0, to: 99, kinds: ['wine'], mess: () => 0.24 },
  // Many years later somebody small is given the empty place.
  { id: 'grandchild', x: 164, side: 1, from: 26.4, to: 99, kinds: ['soup', 'berry', 'soup', 'ink'], mess: () => 6 }
]

export const present = (seat, years) => years >= seat.from && years < seat.to

const LIMIT = 300
// Year of the feast, and how far down the table the glass stood.
const FEASTS = { 2032: 129, 2037: 90, 2042: 163, 2047: 54, 2055: 190 }

// Finished flowers live in one string. The engine copies state around every rule, and a string copies
// about as cheaply as a number, so thirty years of dinners still replay in a moment.
const pack = s => [s.x, s.y, s.r, s.kind, s.seat, s.day, s.key].join(',') + ';'
export const unpack = text => text.split(';').slice(0, -1).map(line => {
  const [x, y, r, kind, seat, day, key] = line.split(',')
  return { x: +x, y: +y, r: +r, kind, seat, day: +day, key: +key }
})

// Three sittings a day with the needle.
export const sittingsFor = s => 3 * Math.round(4 + s.r * 6.5 + Math.max(0, s.r - 6) * 16)

function place(ctx, seat, size) {
  const { random, state, day } = ctx
  const all = [...unpack(state.finished), ...state.waiting]
  // Of a few candidate spots near the plate, keep the one with the most bare linen around it.
  let best = null
  for (let i = 0; i < 14; i++) {
    const a = random(`spot/${day}/${i}/a`), b = random(`spot/${day}/${i}/b`)
    const reach = Math.sqrt(b), x = seat.x + Math.cos(a * 6.2832) * reach * 31, y = 60 + seat.side * (27 + Math.sin(a * 6.2832) * reach * 21)
    // Bowls and bread fill the middle of the table, so small spills land around them.
    if (Math.abs(y - 60) < 13 + size && x > 66 && x < 142) continue
    let room = 40
    for (const s of all) room = Math.min(room, Math.hypot(s.x - x, s.y - y) - s.r - size)
    if (!best || room > best.room) best = { x, y, room }
  }
  return best ?? { x: seat.x + 19, y: 60 + seat.side * 24 }
}

function spill(ctx, seat, kind, big) {
  const { random, state, day } = ctx
  const u = random(`size/${day}`)
  const r = kind === 'coffee' ? 3.7 : big ? 8.6 + u * 0.6 : 1.9 + 3.6 * u * u
  const { x, y } = big ?? place(ctx, seat, r)
  const stain = {
    x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r: Math.round(r * 100) / 100,
    kind, seat: seat.id, day, key: Math.floor(random(`shape/${day}`) * 1e6)
  }
  // A big stain is mended before the small ones that are waiting, but not before the one in the hoop.
  if (big) state.waiting.splice(state.work > 0 ? 1 : 0, 0, stain)
  else state.waiting.push(stain)
  state.tonight = day
  ctx.after('salt', hours(0.55), null, hours(0.25))
}

const sitting = (from, to) => ({
  at: hours(from), duration: hours(to - from),
  when: ({ state }) => state.waiting.length > 0,
  start({ state }) { state.astray = false },
  end({ state }) {
    if (++state.work < sittingsFor(state.waiting[0])) return
    state.finished += pack(state.waiting.shift())
    state.count++
    state.work = 0
  }
})

const meal = (name, from, to) => ({
  at: hours(from), duration: hours(to - from),
  start({ state }) { state.table = name },
  end({ state }) { state.table = 'bare'; state.tonight = -1; state.salt = false }
})

const feastYear = time => {
  const d = new Date(time)
  return d.getUTCMonth() === 5 && d.getUTCDate() === 23 ? FEASTS[d.getUTCFullYear()] : undefined
}

// The sun slows toward midday and never climbs so high that its patch of light leaves the cloth.
const climb = e => e < 28 ? e : 28 + 12 * (1 - Math.exp((28 - e) / 12))
const clamp = v => Math.max(0, Math.min(1, v))
const SITTINGS = ['mendMorning', 'mendAfternoon', 'mendEvening']

export default {
  maxSteps: 2e6,
  // waiting[0] is the stain in the hoop; work counts sittings already spent on it.
  initial: { finished: '', count: 0, waiting: [], work: 0, table: 'bare', tonight: -1, salt: false, astray: false },
  rules: {
    breakfast: meal('breakfast', 7, 8.75),
    mendMorning: sitting(9.25, 12.25),
    mendAfternoon: sitting(13, 16.75),
    dinner: meal('dinner', 17.25, 20.75),
    mendEvening: sitting(21, 22.75),
    accident: {
      at: [hours(18.6), hours(19.9)], duration: hours(0.5),
      when: ({ state, day, time, random }) => state.count + state.waiting.length < LIMIT && state.waiting.length < 4 &&
        feastYear(time) === undefined &&
        random(`slip/${day}`) * YEAR < seats.reduce((sum, s) => sum + (present(s, day / YEAR) ? s.mess(day / YEAR) : 0), 0),
      start(ctx) {
        const years = ctx.day / YEAR
        const here = seats.filter(s => present(s, years))
        let pick = ctx.random(`who/${ctx.day}`) * here.reduce((sum, s) => sum + s.mess(years), 0)
        const seat = here.find(s => (pick -= s.mess(years)) < 0) ?? here[0]
        spill(ctx, seat, ctx.pick(`what/${ctx.day}`, seat.kinds))
      }
    },
    // Some years, on the night of Sao Joao, a whole glass goes over in the middle of the table.
    feast: {
      at: hours(18.9), duration: hours(0.5),
      when: ({ time }) => feastYear(time) !== undefined,
      start(ctx) {
        const x = feastYear(ctx.time) + (ctx.random('feast/x') - 0.5) * 4
        spill(ctx, { id: 'feast' }, 'wine', { x, y: 59 + ctx.random('feast/y') * 4 })
      }
    },
    // Some nights the cat has the table. If there is mending out, the reel may not stay where it was left.
    cat: {
      at: [hours(23.05), hours(23.5)], duration: [hours(6.2), hours(7)], chance: 0.8,
      end({ state, day, random }) { if (state.waiting.length && random(`reel/${day}`) < 0.7) state.astray = true }
    },
    // Salt goes on, and stays until the table is cleared.
    salt: { start({ state }) { state.salt = true } }
  },
  signals({ time, dayProgress, state, active, drift }) {
    const hour = dayProgress * 24
    const season = Math.cos(2 * Math.PI * ((time / DAY / YEAR) % 1 - 0.47)) // 1 in late June
    const sunset = 18.6 + 1.9 * season, sunrise = 6.9 - 1.4 * season
    const left = sunset - hour, risen = hour - sunrise
    const daylight = clamp(Math.min((risen + 1) / 1.6, (left + 1) / 1.6))

    // One light at a time comes through a window: the morning sun from the east end of the room,
    // the afternoon sun from the west, and the moon first by one and then by the other.
    let west = true, elevation, strength, moon = false
    if (risen > 0 && left > 0) {
      west = hour >= 12.4
      elevation = climb(Math.max(2, (west ? left : risen) * 11.2))
      strength = clamp((west ? left : risen) / 0.7) * clamp(Math.abs(hour - 12.4) / 0.5)
    } else {
      moon = true
      const night = 24 - sunset + sunrise, f = (left < 0 ? hour - sunset : hour + 24 - sunset) / night
      west = f >= 0.5
      elevation = 13 + Math.min(f, 1 - f) * 42
      strength = clamp(Math.min(f, 1 - f) / 0.07) * clamp(Math.abs(f - 0.5) / 0.05)
    }
    const height = west ? (moon ? elevation / 11.2 : left) : (moon ? elevation / 11.2 : risen)

    const sitting = active.find(e => SITTINGS.includes(e.type))
    const table = active.find(e => e.type === 'dinner' || e.type === 'breakfast')
    const since = table ? (time - table.start) / HOUR : 0, until = table ? (table.end - time) / HOUR : 0
    const upset = active.find(e => e.type === 'accident' || e.type === 'feast')
    const cat = active.find(e => e.type === 'cat')
    const salting = active.find(e => e.type === 'salt')
    const current = state.waiting[0]
    // Somebody crosses in front of the window to lay, to clear, and to fetch the salt.
    const pass = salting ? salting.progress : table ? (since < 0.6 ? since / 0.6 : until < 0.5 ? 1 - until / 0.5 : -1) : -1
    const dark = 1 - daylight
    return {
      hour, west, moon, elevation, strength, daylight,
      azimuth: 0.44 - (height - 2) * 0.16,
      cloud: drift('cloud', hours(1.5)),
      breeze: drift('breeze', hours(0.6)),
      lamp: clamp(Math.max(clamp((hour - sunset + 0.5) / 0.35) * clamp((23 - hour) / 0.12), table ? (dark - 0.3) * 2 * clamp(since * 6) * clamp(until * 8) : 0)),
      candle: table?.type === 'dinner' ? clamp((since - 0.75) / 0.05) * clamp((until - 0.3) / 0.04) : 0,
      laid: table ? clamp(Math.min(since / 0.5, until / 0.45)) : 0,
      served: table ? clamp((since - (table.type === 'dinner' ? 0.85 : 0.35)) / 0.1) : 0,
      eaten: table ? clamp((since - (table.type === 'dinner' ? 1.1 : 0.55)) / (table.type === 'dinner' ? 1.5 : 0.9)) : 0,
      pass,
      spreading: upset ? upset.progress : 1,
      stitched: current ? Math.min(1, (state.work + (sitting?.progress ?? 0)) / sittingsFor(current)) : 0,
      sewing: Boolean(sitting),
      cat: cat ? Math.floor(cat.start / DAY) : 0
    }
  }
}
