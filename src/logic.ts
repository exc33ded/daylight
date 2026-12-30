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

/** Resistance, 0 to 1. Holding a key counts the same as tapping it. About 38 s of steady effort breaks the glass. */
export const RESIST_TIME = 38
export const resist = (r: number, pushing: boolean, dt: number) =>
  Math.max(0, Math.min(1, r + (pushing ? dt / RESIST_TIME : -dt / (RESIST_TIME * 1.6))))
