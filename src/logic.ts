// Pure game rules. No rendering, no browser, so they can be tested directly.
export const NEED = 6 // discoveries on an island before its bridge opens

export const ISLAND_COUNT = 5
export interface Save {
  v: 1; found: string[]; level: number; free: boolean; hour: number
  pos: [number, number, number] | null; seen: string[]; counted: boolean; fines: number; hits: number
  opt: { vol: number; calm: boolean; low: boolean; keys: Record<string, string> }
}
export const KEYS: Record<string, string> = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', brake: 'Space', boost: 'ShiftLeft',
  discover: 'KeyE', journal: 'KeyJ', reset: 'KeyR',
}
export const fresh = (): Save => ({ v: 1, found: [], level: 1, free: false, hour: 16.4, pos: null, seen: [], counted: false, fines: 0, hits: 0, opt: { vol: 0.7, calm: false, low: false, keys: { ...KEYS } } })

/** Never throws: anything unreadable becomes a new game, and odd fields fall back to defaults. */
export function parseSave(raw: string | null): Save {
  const d = fresh()
  if (!raw) return d
  try {
    const s = JSON.parse(raw)
    if (s?.v !== 1) return d
    const strs = (a: unknown) => Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : []
    const num = (n: unknown, lo: number, hi: number, f: number) => typeof n === 'number' && n >= lo && n <= hi ? n : f
    const pos = Array.isArray(s.pos) && s.pos.length === 3 && s.pos.every((n: unknown) => Number.isFinite(n)) ? s.pos : null
    const keys = { ...KEYS }
    for (const k in KEYS) if (typeof s.opt?.keys?.[k] === 'string') keys[k] = s.opt.keys[k]
    return {
      v: 1, found: [...new Set(strs(s.found))], level: Math.round(num(s.level, 1, 5, 1)), free: s.free === true,
      hour: num(s.hour, 0, 24, d.hour), pos, seen: strs(s.seen), counted: s.counted === true, fines: num(s.fines, 0, 1e9, 0), hits: num(s.hits, 0, 1e9, 0),
      opt: { vol: num(s.opt?.vol, 0, 1, 0.7), calm: s.opt?.calm === true, low: s.opt?.low === true, keys },
    }
  } catch { return d }
}

/** Bridge i leaves island i. Freed players may go anywhere. */
export const bridgeOpen = (i: number, foundPerIsland: number[], free: boolean) => free || foundPerIsland[i] >= NEED

/** Hours advance; nights pass faster than days so nobody waits long for a gate. */
export const tick = (hour: number, dt: number) => (hour + dt * (hour > 21 || hour < 5 ? 0.09 : 0.045)) % 24
export const within = (h: number, a: number, b: number) => a <= b ? h >= a && h < b : h >= a || h < b

/** Resistance, 0 to 1. Holding a key counts the same as tapping it. About 16 s of steady effort breaks the glass. */
export const RESIST_TIME = 16
export const resist = (r: number, pushing: boolean, dt: number) =>
  Math.max(0, Math.min(1, r + (pushing ? dt / RESIST_TIME : -dt / (RESIST_TIME * 1.6))))
/** The first crack comes only after the car has asked you not to resist; then a few more, evenly, until the glass goes. */
export const cracksAt = (r: number) => r < .42 ? 0 : 1 + Math.floor((r - .42) / .12)
/** How far a held key moves the car, 0 to 1: it answers, then the track takes it back, though the key is still down. */
export const TUG = 3
export const tug = (t: number) => { const u = t % TUG, s = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c) }; return s(u / .5) * (1 - s((u - .85) / .8)) }

/** One thing the player drew. A line holds x, z, x, z…; anything placed holds x, z, which way it faces and how high it stands. A line that leaves the ground also lists its height at each point. */
export type Part = [kind: string, n: number[], h?: number[]]
export const GROUPS: [string, string[]][] = [
  ['Lines', ['road', 'path', 'river', 'rail', 'fence', 'wall', 'avenue', 'lights']],
  ['Floors', ['floor', 'deck', 'room', 'roof', 'ramp', 'echo', 'bridge', 'hill']],
  ['Buildings', ['house', 'shop', 'tower', 'school', 'barn', 'windmill', 'castle', 'lighthouse', 'arch', 'lamp']],
  ['Nature', ['tree', 'oak', 'flowers', 'rock', 'pond', 'dog', 'sheep', 'horse']],
  ['People', ['person', 'bench', 'table', 'fire', 'tent', 'swing', 'kite', 'balloon', 'whistle']],
  ['Play', ['ball', 'blocks', 'skittles', 'wheel', 'slide', 'flag']],
]
export const LINE_KINDS = GROUPS[0][1], STAMP_KINDS = GROUPS.slice(1).flatMap(g => g[1]), MAX_PARTS = 600
/** Never throws: parts that make no sense are left out. */
export function parseBuild(raw: string | null): Part[] {
  try {
    const a: unknown = JSON.parse(raw ?? '[]'), nums = (n: unknown): n is number[] => Array.isArray(n) && n.every(v => typeof v === 'number' && Math.abs(v) < 5000)
    return (Array.isArray(a) ? a : []).filter((p): p is Part => Array.isArray(p) && nums(p[1]) && (STAMP_KINDS.includes(p[0]) ? p[1].length === 3 || p[1].length === 4 : LINE_KINDS.includes(p[0]) && p[1].length >= 4 && p[1].length % 2 === 0 && (p[2] === undefined || nums(p[2]) && p[2].length === p[1].length / 2))).slice(0, MAX_PARTS)
  } catch { return [] }
}
/** Splits off what one press of Erase removes: a placed thing whole, a line about 12 m at a time. Both pieces of a line keep the point where they meet. */
export function cutPart(p: Part): { rest: Part | null; off: Part } {
  const [k, n, h] = p; if (!LINE_KINDS.includes(k) || n.length <= 20) return { rest: null, off: p }
  return h ? { rest: [k, n.slice(0, -16), h.slice(0, -8)], off: [k, n.slice(-18), h.slice(-9)] } : { rest: [k, n.slice(0, -16)], off: [k, n.slice(-18)] }
}
/** True if an erased piece of line carries on from the end of this one. */
export const joins = ([k, n, h]: Part, [pk, p, ph]: Part) => k === pk && LINE_KINDS.includes(k) && Math.hypot(n[n.length - 2] - p[0], n[n.length - 1] - p[1], (h?.at(-1) ?? 0) - (ph?.[0] ?? 0)) < .02
/** Adds a piece to the end of the line it joins. */
export function extend(a: Part, b: Part) { if (a[2] || b[2]) a[2] = [...(a[2] ?? Array(a[1].length / 2).fill(0)), ...(b[2] ?? Array(b[1].length / 2).fill(0)).slice(1)]; a[1].push(...b[1].slice(2)) }
