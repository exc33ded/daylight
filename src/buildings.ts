import type { Kit } from './kit.ts'
import type { Crowd } from './people.ts'
import { FAMILY } from './people.ts'
// Buildings for each age, worked from the photographs listed in docs/references.md.
const H = Math.PI / 2, TAU = Math.PI * 2
type P3 = [number, number, number]

// ---- first cities ----
const MUD = ['#b8946c', '#a9845c', '#c3a37c', '#9f7c56'], WOOD = '#7a4c34', DARK = '#1b130e'
const door = (k: Kit, x: number, w = .95, h = 1.85) => { k.trim(w, h, .05, x, 0, .02, DARK).trim(.13, h + .1, .2, x - w / 2, 0, .06, WOOD, { k: 'bark' }).trim(.13, h + .1, .2, x + w / 2, 0, .06, WOOD, { k: 'bark' }).trim(w + .7, .17, .26, x, h, .07, WOOD, { k: 'bark' }).box(w + .5, .16, .6, x, -.04, .3, '#c4a988'); k.trim(w * .92, h - .06, .06, x - w * .2, .02, .32, WOOD, { k: 'bark', ry: -.9 }) }
/** A flat-roofed house: rafters through the wall, small high windows, a parapet, and life on the roof. */
export function mudHouse(k: Kit, x: number, z: number, w: number, d: number, h: number, r = 0, c?: string) {
  const m = c ?? MUD[k.R() * 4 | 0], o = { k: c ? undefined : 'mud' as const }, two = w * d > 38 && k.R() < .55, ribs = k.R() < .4
  k.at(x, z, r).box(w, h + .4, d, 0, -.4, 0, m, { s: true, ...o }).trim(w + .14, .75, d + .14, 0, -.35, 0, '#8d6d4c', { k: 'mud' })
  k.trim(w - .5, .05, d - .5, 0, h, 0, '#b59a70', { k: 'hide' })
  k.walls(w, d, (len, s) => {
    k.box(len + .1, .42, .34, 0, h - .02, -.16, m, o); for (const q of [-1, 1]) k.box(.55, .26, .4, q * (len / 2 - .25), h + .36, -.16, m, o)
    for (let i = 0, n = Math.round(len / .95); i < n; i++) k.cyl(.075, .62, (i + .5) / n * len - len / 2, h - .42, -.12, WOOD, { rx: H, seg: 6, k: 'bark' })
    if (ribs) for (let i = 0, n = Math.round(len / 1.5); i <= n; i++) k.trim(.42, h - .75, .2, i / n * (len - .42) - len / 2 + .21, 0, .06, m, o)
    if (s % 2 === 0) door(k, len * .12)
    for (const q of s % 2 ? [-.24, .24] : [-.3]) { const y = Math.min(h - 1.25, 1.55); k.trim(.56, .62, .05, q * len, y, .02, DARK).trim(.86, .12, .2, q * len, y + .62, .05, WOOD, { k: 'bark' }).trim(.8, .09, .2, q * len, y - .09, .05, WOOD, { k: 'bark' }); for (let i = -1; i < 2; i++) k.trim(.06, .62, .07, q * len + i * .16, y, .05, WOOD, { k: 'bark' }) }
    k.trim(.16, .1, .6, len * .4, h - .08, .2, WOOD, { k: 'bark' })
  })
  if (k.R() < .5) { const X = w * .12, Z = d / 2; k.trim(2.1, .07, 1.5, X, 2.25, Z + .7, '#b89a6a', { k: 'hide', rx: .14 }); for (const s of [-.9, .9]) k.beam([X + s, 0, Z + 1.35], [X + s, 2.2, Z + 1.35], .05, WOOD) }
  if (two) { const W = w * .5, D = d - .7; k.box(W, 2.4, D, -w / 2 + W / 2 + .1, h, 0, m, o).trim(W + .2, .16, D + .2, -w / 2 + W / 2 + .1, h + 2.4, 0, m, o); k.trim(.05, 1.7, .85, .16, h, 0, DARK).trim(.12, .14, 1.3, .16, h + 1.7, 0, WOOD, { k: 'bark' }); for (const s of [-1, 1]) k.trim(.6, .55, .05, -w / 4, h + 1.1, s * (D / 2 + .01), DARK) }
  else if (k.R() < .6) { const X = w * .18, Y = h + 1.85; for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam([X + a * 1.1, h, b * .9], [X + a * 1.1, Y, b * .9], .05, WOOD); k.trim(2.7, .09, 2.3, X, Y, 0, '#b89a6a', { k: 'hide', rx: .06 }) }
  for (let i = 0; i < 3; i++) if (k.R() < .7) k.lathe([[0, 0], [.13, 0], [.24, .16], [.22, .34], [.11, .44], [.15, .5]], w * .3, h + .04, -d * .3 + i * .55, ['#a5603f', '#b8764c', '#8f5236'][i])
  const lx = -w / 2 - .45, lz = -d * .1; for (const s of [0, .5]) k.beam([lx - .3, 0, lz + s], [lx + .3, h + .7, lz + s], .045, WOOD); for (let i = 1; i < h * 2.4; i++) { const t = i / (h * 2.4); k.beam([lx - .3 + t * .6, t * (h + .7), lz], [lx - .3 + t * .6, t * (h + .7), lz + .5], .03, WOOD) }
}
/** Buttressed towers along a city wall. */
export function wallTowers(k: Kit, pts: [number, number][], h: number, c: string) {
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), r = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), n = Math.max(1, Math.round(l / 11))
    for (let j = 0; j <= n; j++) { if (j === n && i < pts.length - 1) continue; const t = j / n; k.at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r).box(3.2, h + 1.6, 3.4, 0, -.5, 0, c, { s: true, k: 'mud' }); k.trim(3.6, .25, 3.8, 0, h + 1, 0, c, { k: 'mud' }); for (const X of [-1.4, 0, 1.4]) for (const Z of [-1.5, 1.5]) k.trim(.75, .5, .5, X, h + 1.2, Z, c, { k: 'mud' }).trim(.4, .35, .5, X, h + 1.7, Z, c, { k: 'mud' }); for (const s of [-1, 1]) k.trim(.28, .9, .05, 0, h * .6, s * 1.71, DARK) }
    k.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, r); for (let q = -l / 2 + 2.6; q < l / 2 - 2; q += 2.2) k.trim(.8, h - 1.1, 2.5, q, -.4, 0, c, { k: 'mud' }) }
}
const beast = (k: Kit, x: number, y: number, z: number, s: number, c: string) => { k.trim(1.1 * s, .42 * s, .1, x, y + .55 * s, z, c).trim(.34 * s, .4 * s, .1, x + .66 * s, y + .8 * s, z, c).trim(.22 * s, .16 * s, .1, x + .88 * s, y + .82 * s, z, c).trim(.09 * s, .6 * s, .1, x - .6 * s, y + .8 * s, z, c, { rz: .5 }); for (const q of [-.45, -.2, .25, .5]) k.trim(.11 * s, .58 * s, .1, x + q * s, y, z, c) }
/** Glazed blue brick, gold bands and walking lions, after the Ishtar Gate. */
export function blueGate(k: Kit, x: number, z: number) {
  const B = '#2c5a94', G = '#d8a441', W = '#e9dfc8'
  for (const s of [-1, 1]) { k.at(x + s * 5.8, z).box(4.2, 10.4, 5.2, 0, -.4, 0, B, { s: true, k: 'brick' })
    k.walls(4.2, 5.2, len => { for (const y of [1, 4.6, 8.9]) k.trim(len + .1, .16, .12, 0, y, .04, G).trim(len + .1, .1, .1, 0, y + .22, .03, W); for (let i = 0; i < 5; i++) k.disc(.13, .07, (i / 4 - .5) * (len - .7), 9.4, .06, i % 2 ? G : W, { ry: H, seg: 8, flat: true }); beast(k, -.1, 1.75, .06, 1.35, G); beast(k, 0, 5.4, .06, 1.35, W); for (const q of [-.36, 0, .36]) k.trim(len * .22, .45, .6, q * len, 10, -.28, B, { k: 'brick' }).trim(len * .12, .4, .6, q * len, 10.45, -.28, B, { k: 'brick' }) }) }
  k.at(x, z).box(7.6, 2.6, 3.6, 0, 7, 0, B, { k: 'brick' }).trim(7.6, .16, 3.8, 0, 7.5, 0, G).trim(7.6, .16, 3.8, 0, 9.1, 0, G); for (let i = 0; i < 5; i++) k.trim(.85, .5, .5, -3 + i * 1.5, 9.6, 1.5, B, { k: 'brick' }).trim(.45, .4, .5, -3 + i * 1.5, 10.1, 1.5, B, { k: 'brick' })
  for (let i = 0; i < 15; i++) { const a = (i + .5) / 15 * Math.PI, R = 3.75; k.trim(.86, .7, 3.7, Math.cos(a) * R, 3.3 + Math.sin(a) * R, 0, i % 2 ? B : '#3f73b0', { rz: a - H, k: 'brick' }); for (const s of [-1, 1]) k.trim(.86, .14, .1, Math.cos(a) * (R - .06), 3.3 + Math.sin(a) * (R - .06), s * 1.88, G, { rz: a - H }) }
  for (const y of [7.95]) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) k.disc(.17, .08, -3 + i, y + .5, s * 1.86, i % 2 ? G : W, { ry: H, seg: 8, flat: true })
}
/** Sloping, buttressed tiers and a walled stair, after the ziggurat of Ur. */
export function ziggurat(k: Kit, x: number, z: number) {
  const T: [number, number, number, number][] = [[30, 22, 0, 6], [21, 14.5, 6, 4], [13.5, 9, 10, 3]]
  k.at(x, z); T.forEach(([w, d, y, h], i) => { const c = ['#b08a60', '#a67c54', '#bb9468'][i], b = .09; k.cyl(w * .7071, h + (i ? 0 : .5), 0, y - (i ? 0 : .5), 0, c, { seg: 4, rt: 1 - b, sz: d / w, k: 'mud' }); k.solid(w, h, d, 0, y, 0)
    k.at(x, z, 0, k.t.at(x, z)).walls(w, d, (len, s) => { const n = Math.round(len / 2.1); for (let j = 0; j <= n; j++) { const q = (j / n - .5) * (len - 1.1), lean = Math.atan2((s % 2 ? w : d) * b / 2, h); k.trim(.95, h - .25, .5, q * .97, y, -.02, c, { rx: -lean, k: 'mud' }); if (j < n) for (const v of [.35, .7]) k.trim(.13, .22, .06, (q + (len - 1.1) / n / 2) * .97, y + h * v, .2 - h * v * Math.tan(lean), DARK) } }); k.at(x, z).trim(w * (1 - b) + .1, .5, .4, 0, y + h, d * (1 - b) / 2 - .2, c, { k: 'mud' }).trim(w * (1 - b) + .1, .5, .4, 0, y + h, -d * (1 - b) / 2 + .2, c, { k: 'mud' }) })
  for (let i = 0; i < 26; i++) k.trim(3.4, .26, .5, 0, i * .235, 19.3 - i * .345, '#c9aa80', { k: 'block' }); k.solid(3.4, .3, 11, 0, 2.7, 15, { rx: .6 })
  for (const s of [-1, 1]) { k.trim(.6, 1.3, 11.4, s * 2, 2.4, 15.1, '#a9845c', { rx: .598, k: 'mud' }); for (let i = 0; i < 22; i++) k.trim(.62, .3, 1.7, s * (14 - i * .56), i * .27, 11.7, '#c9aa80', { k: 'block' }); k.trim(13.6, 1.1, .4, s * 8.2, 2.9, 12.6, '#a9845c', { rz: -s * .45, k: 'mud' }) }
  k.box(7, 3.6, 5, 0, 13, 0, '#2c5a94', { k: 'brick', s: true }); k.at(x, z, 0, k.t.at(x, z) + 13).walls(7, 5, (len, s) => { for (let i = 0; i <= 4; i++) k.trim(.4, 3.5, .18, (i / 4 - .5) * (len - .4), 0, .06, '#3a6aa6', { k: 'brick' }); k.trim(len + .2, .2, .16, 0, 3.3, .05, '#d8a441'); for (let i = 0; i < 5; i++) k.trim(.5, .5, .4, (i / 4 - .5) * (len - .5), 3.6, -.15, '#2c5a94', { k: 'brick' }); if (!s) k.trim(1.3, 2.4, .1, 0, 0, .12, DARK).trim(1.7, .2, .3, 0, 2.4, .1, '#d8a441') })
}
/** A papyrus-headed column with painted bands. */
export const papyrus = (k: Kit, x: number, z: number, h = 6) => { k.lathe([[0, 0], [1, 0], [1, .25], [.74, .3], [.8, 1], [.72, h - 1.6], [.66, h - 1.5], [.7, h - 1.3], [1.12, h - .35], [1.15, h - .15], [.5, h - .1]], x, 0, z, '#dcc093', { k: 'block' }); for (const [y, c] of [[h - 1.62, '#b5502f'], [h - 1.86, '#2f6f96'], [h - 2.1, '#d8a441'], [1.3, '#2f6f96']] as const) k.cyl(.79, .16, x, y, z, c, { seg: 16, flat: true }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.trim(.16, .8, .05, x + Math.cos(a) * .97, h - 1.15, z + Math.sin(a) * .97, i % 2 ? '#3f8a6a' : '#2f6f96', { ry: H - a, rx: .5 }) } k.trim(1.3, .45, 1.3, x, h - .12, z, '#dcc093', { k: 'block' }); k.solid(1.3, h, 1.3, x, 0, z) }

// ---- the age of coal ----
const STONE = '#c6bba6', IRON = '#2a2a2e'
/** A brick cotton mill: piers, rows of arched windows, stone sills, a stair tower and a hoist. */
export function cottonMill(k: Kit, x: number, z: number, w: number, d: number, fl: number, r: number, c: string) {
  const h = fl * 3.4 + .7; k.at(x, z, r).box(w, h, d, 0, -.2, 0, c, { s: true }).trim(w + .3, 1, d + .3, 0, -.4, 0, STONE, { k: 'block' })
  k.gable(w - .6, 2.2, d - .8, 0, h, 0, '#4c4658', { s: true })
  k.walls(w, d, (len, s) => { const n = Math.max(2, Math.round(len / 2.55)), g = len / n
    for (let i = 0; i <= n; i++) k.trim(i % n ? .42 : .9, h - .2, .26, i * g - len / 2 + (i ? i === n ? -.35 : 0 : .35), 0, .08, c, { k: 'brick' })
    k.trim(len + .4, .28, .5, 0, h - .55, .1, STONE, { k: 'rock' }).trim(len + .5, .7, .4, 0, h - .3, -.05, c, { k: 'brick' }).trim(len + .7, .16, .56, 0, h + .4, -.05, STONE, { k: 'rock' })
    for (let f = 0; f < fl; f++) for (let i = 0; i < n; i++) { const X = (i + .5) * g - len / 2, y = 1.15 + f * 3.4; if (!s && !f && i === (n >> 1)) { k.trim(1.7, 2.5, .1, X, 0, .06, '#2f4438').trim(.06, 2.5, .14, X, 0, .07, '#1c2a22').trim(2.1, .3, .3, X, 2.5, .1, STONE); continue }
      k.opening(X, y, 1.25, 1.85, { kind: 0, bars: [3, 4], frame: '#d8d2c2' }); k.trim(1.6, .14, .3, X, y - .14, .1, STONE); for (let j = -2; j <= 2; j++) k.trim(.34, .3, .24, X + j * .31, y + 1.83 - Math.abs(j) * Math.abs(j) * .035, .1, '#b9705a', { rz: -j * .11, k: 'brick' }) }
    k.trim(.13, h, .13, len / 2 - 1.05, 0, .28, IRON) })
  k.at(x, z, r).box(4.4, h + 3.4, 4.4, w / 2 + 1.2, -.2, d / 2 - 2.6, c, { s: true }).trim(4.9, .3, 4.9, w / 2 + 1.2, h + 3, d / 2 - 2.6, STONE).cyl(3.3, 2.2, w / 2 + 1.2, h + 3.3, d / 2 - 2.6, '#565a66', { seg: 4, rt: .1, k: 'slate' }); const p = k.world(w / 2 + 1.2, d / 2 - 2.6), oy = k.oy; k.at(p[0], p[1], r, oy).walls(4.4, 4.4, (_, s) => { if (s === 3) return; for (let f = 0; f <= fl; f++) k.opening(0, 1.6 + f * 3.4, .9, 1.7, { kind: 0, bars: [2, 3], trim: STONE }) })
  k.at(x, z, r).box(1.5, 1.8, 2, w * .3, h - 1.4, d / 2 + .7, '#5c4634', { k: 'bark' }).gable(1.9, .8, 2.3, w * .3, h + .4, d / 2 + .7, '#4c4658', { ry: H }).beam([w * .3, h - 1.3, d / 2 + 1.4], [w * .3, 2.4, d / 2 + 1.4], .025, IRON).box(.8, .7, .8, w * .3, 1.7, d / 2 + 1.4, '#d9cdb4', { k: 'hide' })
}
export function chimneyStack(k: Kit, x: number, z: number, h: number, c: string) {
  k.at(x, z).box(4, 3.4, 4, 0, -.3, 0, c, { s: true }).trim(4.4, .35, 4.4, 0, 3, 0, STONE).cyl(1.65, h - 2.4, 0, 3.3, 0, c, { rt: .62, seg: 18 }); for (const t of [.25, .5, .75]) k.cyl(1.67 * (1 - .38 * t) + .05, .22, 0, 3.3 + (h - 2.4) * t, 0, IRON, { seg: 18 })
  k.cyl(1.12, .5, 0, h + .7, 0, c, { rt: 1.25, seg: 18 }).cyl(1.42, .45, 0, h + 1.2, 0, STONE, { seg: 18 }).cyl(1.2, .7, 0, h + 1.6, 0, c, { rt: .92, seg: 18 }).puff(0, h + 3.4, 0, 2, '#5d5263')
}
export const gasLamp = (k: Kit, x: number, z: number) => { k.at(x, z).lathe([[0, 0], [.24, 0], [.24, .12], [.15, .2], [.15, .7], [.09, .82], [.07, 1], [.055, 3], [.1, 3.05], [.05, 3.15], [.05, 3.3]], 0, 0, 0, IRON).trim(.8, .045, .045, 0, 2.85, 0, IRON).cyl(.15, .52, 0, 3.32, 0, '#ffd27a', { k: 'window', rt: 1.6, seg: 4 }).cyl(.33, .26, 0, 3.84, 0, IRON, { rt: .3, seg: 4 }).ball(.07, 0, 4.14, 0, IRON); for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam([a * .1, 3.3, b * .1], [a * .17, 3.86, b * .17], .018, IRON); return k.glow(0, 3.4, 0, '#ffc46a', 22, 13) }
/** Iron lattice legs and a spoked wheel over the shaft. */
export function headframe(k: Kit, x: number, z: number) {
  const I = '#4a3836', L: [P3, P3][] = []; for (const a of [-1, 1]) { L.push([[a * 2.4, 0, 2.4], [a * 1, 12.4, 1]], [[a * 2.4, 0, -2.4], [a * 1, 12.4, -1]], [[a * 2, 0, -9.5], [a * 1, 12, -1]]) }
  k.at(x, z); for (const [a, b] of L) k.beam(a, b, .17, I); const at = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  for (const [i, j] of [[0, 3], [1, 4], [0, 1], [3, 4], [2, 5], [2, 1], [5, 4]]) for (let q = 0; q < 6; q++) { const t = q / 6, u = (q + 1) / 6; k.beam(at(...L[i], t), at(...L[j], u), .055, I).beam(at(...L[j], t), at(...L[i], u), .055, I).beam(at(...L[i], u), at(...L[j], u), .06, I) }
  k.trim(3.4, .16, 3.4, 0, 12.2, 0, '#5c4a42', { k: 'bark' }); for (const X of [-.55, .55]) { for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, b = (i + 1) / 20 * TAU; k.beam([X, 14.6 + Math.sin(a) * 2, Math.cos(a) * 2], [X, 14.6 + Math.sin(b) * 2, Math.cos(b) * 2], .09, IRON); if (i % 3 === 0) k.beam([X, 14.6, 0], [X, 14.6 + Math.sin(a) * 2, Math.cos(a) * 2], .045, IRON) } k.beam([X, 16.6, 0], [X, 5, -14], .03, IRON) } k.beam([-1, 14.6, 0], [1, 14.6, 0], .14, IRON).beam([-.9, 12.3, 0], [-.9, 14.6, 0], .1, I).beam([.9, 12.3, 0], [.9, 14.6, 0], .1, I)
  k.box(5.4, 2.9, 5.4, 0, -.2, 0, '#865448', { s: true }).trim(5.8, .25, 5.8, 0, 2.7, 0, STONE)
}

// ---- the modern city ----
const ALU = '#aeb4ba', CONC = '#c4c1bb'
const roofTop = (k: Kit, w: number, d: number, h: number) => { k.trim(w - .6, .06, d - .6, 0, h + .02, 0, '#8a8a88'); k.walls(w, d, len => k.trim(len + .1, .85, .3, 0, h, -.12, CONC, { k: 'panel' }).trim(len + .2, .1, .42, 0, h + .85, -.12, ALU)); k.box(w * .38, 2.4, d * .36, -w * .16, h, 0, '#a7a5a2', { k: 'panel' }); for (let i = 0; i < 7; i++) k.trim(w * .38 + .06, .09, d * .36 + .06, -w * .16, h + .4 + i * .27, 0, '#77797c')
  for (let i = 0; i < 4; i++) { const x = w * .24, z = -d * .3 + i * d * .2; k.box(1.3, .9, 1.1, x, h + .15, z, '#c9cccd').cyl(.4, .1, x, h + 1.05, z, '#3b3f44', { seg: 12 }) } k.beam([-w * .16, h + 2.4, 0], [-w * .16, h + 7.5, 0], .06, '#8f9498').ball(.13, -w * .16, h + 7.5, 0, '#ff4a3a', { k: 'lit' }); for (const y of [4, 5.2]) k.trim(1.2, .05, .05, -w * .16, h + y, 0, '#8f9498') }
const shop = (k: Kit, len: number, h: number, awn: boolean) => { const n = Math.max(2, Math.round(len / 3.6)), g = len / n; for (let i = 0; i < n; i++) { const x = (i + .5) * g - len / 2, c = ['#7d2f2c', '#2f5a4a', '#2f4468', '#a8752c', '#4a3a58'][k.R() * 5 | 0], dr = i === n >> 1
  k.pane(g - .7, h - 1.35, x, .35, .03, 2, '#a8b8bc').trim(g - .5, .38, .16, x, 0, .06, '#3b3d40').trim(.4, h, .24, x - g / 2, 0, .06, CONC, { k: 'panel' }).trim(.07, h - 1.35, .1, x + (dr ? .55 : 0), .35, .06, '#2f3236'); if (dr) k.trim(.07, h - 1.35, .1, x - .55, .35, .06, '#2f3236').trim(1.2, .06, .12, x, 2.35, .06, '#2f3236').trim(.05, .6, .12, x + .4, .9, .1, ALU)
  if (awn) { k.trim(g - .35, .55, .14, x, h - .95, .1, c); for (let j = 0; j < 6; j++) k.trim((g - .6) / 6, .05, 1.35, x + ((j + .5) / 6 - .5) * (g - .6), h - 1.05, .72, j % 2 ? '#ece6da' : c, { rx: .42 }); k.trim(g * .45, .2, .05, x, h - .78, .19, '#f3ead6', { k: 'window' }) } else k.trim(g - .3, .12, 1.5, x, h - .75, .75, '#4a4d52') } k.trim(.4, h, .24, len / 2, 0, .06, CONC, { k: 'panel' }) }
/** Three kinds of office block: glass skin (0), stone grid (1), ribbon windows between rounded bands (2). */
export function office(k: Kit, x: number, z: number, w: number, d: number, fl: number, c: string, style: number, awn = false) {
  const F = 3.4, G = 4.4, h = G + (fl - 1) * F; k.at(x, z).box(w - .1, h, d - .1, 0, 0, 0, style === 0 ? '#5a6570' : c, { s: true, k: 'panel' })
  k.walls(w, d, (len, s) => { shop(k, len, G - .2, awn); k.trim(len + .3, .35, .5, 0, G - .3, .05, style === 2 ? '#eceae4' : ALU)
    const n = Math.round(len / (style === 1 ? 2.3 : 1.6)), g = len / n
    for (let f = 0; f < fl - 1; f++) { const y = G + f * F
      if (style === 0) { for (let i = 0; i < n; i++) k.pane(g - .06, F - .75, (i + .5) * g - len / 2, y + .1, .04, 2, c); k.trim(len, .7, .1, 0, y + F - .68, 0, '#4c5762', { k: 'metal' }) }
      else if (style === 1) { for (let i = 0; i < n; i++) { k.pane(g - .75, F - 1.05, (i + .5) * g - len / 2, y + .35, .03, 2, '#9fb0bc').trim(.05, F - 1.05, .08, (i + .5) * g - len / 2, y + .35, .05, '#3f444a') } k.trim(len, .72, .42, 0, y + F - .72, .1, c, { k: 'panel' }) }
      else { for (let i = 0; i < n; i++) k.pane(g - .05, F - 1.35, (i + .5) * g - len / 2, y + .1, -.02, 2, '#8ea3b0').trim(.05, F - 1.35, .07, i * g - len / 2, y + .1, .02, '#3f444a'); if (s % 2 === 0) k.box(w + 1.1, 1.25, d + 1.1, 0, y + F - 1.27, -d / 2, '#e9e6df') } }
    if (style === 0) for (let i = 0; i <= n; i++) k.trim(.07, h - G, .24, i * g - len / 2, G, .1, ALU, { k: 'metal' }); if (style === 1) for (let i = 0; i <= n; i++) k.trim(.62, h - G, .5, i * g - len / 2, G, .1, c, { k: 'panel' }) })
  roofTop(k, w, d, h)
}
/** Flats with someone on every balcony, looking at a phone. */
export function flats(k: Kit, c: Crowd, x: number, z: number, r: number, cols: number, fl: number, wall: string) {
  const cw = 4.6, w = cols * cw, F = 3.3, D = 7, zf = 1.6, h = fl * F + .5, kd = k.R() < .5 ? 'brick' as const : 'panel' as const
  k.at(x, z, r).box(w + .6, h, D, 0, -.1, -D / 2 + zf, wall, { s: true, k: kd }); const oy = k.oy, mid = k.world(0, zf - D / 2); k.at(mid[0], mid[1], r, oy)
  k.walls(w + .6, D, (len, s) => { if (s === 2) for (let f = 0; f < fl; f++) for (let i = 0; i < cols * 2; i++) i % 4 === 1 && !f ? k.trim(1.1, 2.2, .12, (i + .5) * cw / 2 - w / 2, 0, .04, '#39505c') : k.opening((i + .5) * cw / 2 - w / 2, 1 + f * F, 1.2, 1.45, { bars: [2, 1], trim: '#d8d2c6' }); if (s % 2) for (let f = 0; f < fl; f++) k.opening(0, 1 + f * F, 1, 1.45, { bars: [2, 1], trim: '#d8d2c6' }); k.trim(len + .3, .35, .45, 0, h - .1, 0, '#d8d2c6') })
  k.at(mid[0], mid[1], r, oy); roofTop(k, w, D, h); k.at(x, z, r, oy)
  for (let f = 0; f < fl; f++) for (let i = 0; i < cols; i++) { const q = -w / 2 + (i + .5) * cw, y = f * F + .3, col = ['#6d8298', '#a86f4f', '#7a8a6a', '#8f6a72'][(i * 3 + f * 5) % 4]
    k.pane(2.3, 2.35, q - .55, y + .05, zf + .03, 1).trim(.08, 2.4, .14, q - 1.72, y, zf + .06, '#e6e2da').trim(.08, 2.4, .14, q + .62, y, zf + .06, '#e6e2da').trim(2.45, .1, .14, q - .55, y + 2.4, zf + .06, '#e6e2da').trim(.06, 2.35, .1, q - .55, y, zf + .06, '#e6e2da').pane(.9, 1.3, q + 1.4, y + .95, zf + .03, 1).trim(1.05, .1, .18, q + 1.4, y + .86, zf + .07, '#e6e2da')
    k.trim(cw - .5, .2, 1.7, q, y - .2, zf + .85, '#d3cfc7', { k: 'panel' }).trim(cw - .5, .06, .07, q, y + 1.02, zf + 1.66, ALU); if ((i + f) % 3) for (let j = 0; j <= 15; j++) k.trim(.03, 1, .03, q - cw / 2 + .3 + j * (cw - .6) / 15, y, zf + 1.66, '#4a4d52'); else k.trim(cw - .5, .85, .05, q, y + .08, zf + 1.66, col); for (const e of [-1, 1]) k.trim(.06, 1.05, 1.7, q + e * (cw / 2 - .27), y, zf + .85, '#d3cfc7')
    if ((i * 7 + f * 3) % 5 === 0) k.trim(cw - .6, .05, 1.5, q, y + 2.55, zf + .75, col, { rx: .3 }); if ((i + f * 2) % 3 === 0) { k.box(.9, .3, .3, q + 1.3, y + .02, zf + 1.4, '#a5603f'); k.trees.push({ t: 'bush', x: k.world(q + 1.3, zf + 1.4)[0], z: k.world(q + 1.3, zf + 1.4)[1], y: oy + y + .35, s: .5, r: i }) }
    k.trim(.55, .06, .55, q - .3, y + .42, zf + .75, '#4a4d52').trim(.55, .6, .06, q - .3, y + .42, zf + .5, '#4a4d52'); const p = k.world(q - .3, zf + .8), fam = f === 0 && i === 1; c.add(p[0], p[1], 'sitphone', r - H, { y: oy + y, cloth: fam ? { top: FAMILY } : {}, s: fam || (i + f) % 4 === 0 ? .68 : .92 }) }
}
/** Open decks full of parked cars. */
export function carPark(k: Kit, x: number, z: number, w: number, d: number, fl: number) {
  k.at(x, z); k.solid(w, fl * 3, d, 0, 0, 0); for (let f = 0; f <= fl; f++) k.trim(w, .35, d, 0, f * 3 - .1, 0, CONC, { k: 'panel' })
  k.walls(w, d, len => { for (let f = 1; f <= fl; f++) k.trim(len, .95, .18, 0, f * 3 + .1, -.05, '#d6d3cc', { k: 'panel' }); for (let i = 0, n = Math.round(len / 4.4); i <= n; i++) k.trim(.45, fl * 3, .45, (i / n - .5) * (len - .45), 0, -.25, CONC, { k: 'panel' }) })
  for (let f = 0; f <= fl; f++) for (let i = 0; i < Math.floor(w / 2.7) - 1; i++) for (const s of [-1, 1]) if (k.R() < .8) parked(k, -w / 2 + 2.4 + i * 2.7, f * 3 + .25, s * (d / 2 - 2.6), H); k.box(3, 3 * fl + 3.4, 3, w / 2 - 1.6, 0, 0, '#8f979c', { k: 'panel' })
}
/** A parked car: the same model the traffic uses. */
export const parked = (k: Kit, x: number, y: number, z: number, ry: number) => { const p = k.world(x, z); k.cars.push({ x: p[0], y: k.oy + y, z: p[1], r: k.rot + ry }) }

// ---- tomorrow ----
const WHITE = '#eef2f3', MINT = '#7fe6d2'
const lip = (r: number, t = .5): [number, number][] => [[0, 0], [r - .3, 0], [r - .06, .07], [r + .06, t * .45], [r, t * .8], [r - .12, t], [0, t]]
/** Flowing white floors round a glass drum, with planted edges. */
export function flowing(k: Kit, x: number, z: number, q: number, R: number, fl: number, o: { wave?: number; green?: number; turn?: number } = {}) {
  const F = 3.2, n = Math.max(14, Math.round(R * 4.5)), wave = o.wave ?? 0, oy = k.t.at(x, z); let X = 0, Z = 0, r = R
  k.at(x, z, q); for (let f = 0; f <= fl; f++) { const y = f * F, a = f * .42 + (o.turn ?? 0); X = Math.cos(a) * wave * Math.min(1, f / 3); Z = Math.sin(a) * wave * Math.min(1, f / 3); r = R * (1 - .22 * (f / fl) ** 2 * (wave ? 1 : 0) + (wave ? .1 * Math.sin(f * .8 + (o.turn ?? 0)) : 0)); k.at(x, z, q).lathe(lip(+(r + .75).toFixed(2)), X, y - (f ? .1 : 0), Z, WHITE)
    if (f === fl) break; const g = r - .15; for (let i = 0; i < n; i++) { const b = i / n * TAU, W = TAU * g / n; k.pane(W + .02, F - .4, X + Math.sin(b) * g, y + .4, Z + Math.cos(b) * g, 2, '#a9c4cc', b); if (i % 2) k.trim(.06, F - .4, .1, X + Math.sin(b + Math.PI / n) * (g + .03), y + .4, Z + Math.cos(b + Math.PI / n) * (g + .03), '#dfe6e8', { ry: b + Math.PI / n }) }
    if (o.green && f) for (let i = 0; i < n; i++) if (k.R() < o.green) { const b = i / n * TAU + .2, p = k.world(X + Math.sin(b) * (r + .4), Z + Math.cos(b) * (r + .4)); k.trees.push({ t: 'bush', x: p[0], z: p[1], y: oy + y + .35, s: .55 + k.R() * .5, r: i }) } }
  for (let i = 0; i < 6; i++) { const a = i * 1.05, p = k.world(X + Math.cos(a) * r * .6, Z + Math.sin(a) * r * .6); k.trees.push({ t: i % 3 ? 'bush' : 'topiary', x: p[0], z: p[1], y: oy + fl * F + .3, s: .8, r: a }) } k.solid(R * 1.75, fl * F, R * 1.75, 0, 0, 0)
}
/** The tower at the middle of everything: narrow waist, wide watching crown. */
export function spire(k: Kit) {
  const prof: [number, number][] = []; for (let i = 0; i <= 26; i++) { const t = i / 26; prof.push([+(9.5 * (1 - t) ** 2.4 + 2.5 + 3.4 * Math.max(0, t - .72) ** 1.5 * 8).toFixed(2), +(t * 55).toFixed(2)]) } k.at(0, 0).lathe([[0, 0], [15, 0], [15.6, .3], [15.4, .7], [0, .75]], 0, 0, 0, WHITE).lathe(prof, 0, .6, 0, WHITE, { s: true }); k.solid(17, 6, 17, 0, 0, 0); k.solid(6, 55, 6, 0, 0, 0)
  const R = (t: number) => 9.5 * (1 - t) ** 2.4 + 2.5 + 3.4 * Math.max(0, t - .72) ** 1.5 * 8
  for (let j = 0; j < 12; j++) for (let i = 0; i < 26; i++) { const p = (q: number): P3 => { const t = q / 26, a = j / 12 * TAU + t * 2.6; return [Math.cos(a) * (R(t) + .12), .6 + t * 55, Math.sin(a) * (R(t) + .12)] }; k.beam(p(i), p(i + 1), .2, j % 3 ? '#dbe3e6' : MINT) }
  const top = R(1); for (const [y, r] of [[55.4, top + 1.6], [59.4, top + 2.4], [63.2, top + 1]]) k.lathe(lip(+r.toFixed(2), .8), 0, y, 0, WHITE); for (const [y, r] of [[56.2, top + 1], [60.2, top + 1.3]]) for (let i = 0; i < 36; i++) { const b = i / 36 * TAU; k.pane(TAU * r / 36 + .02, 3.2, Math.sin(b) * r, y, Math.cos(b) * r, 2, '#4f6672', b) } k.cyl(top + 2.35, .2, 0, 60.1, 0, MINT, { seg: 20, k: 'lit' }).cyl(1.4, 14, 0, 64, 0, WHITE, { rt: .05, seg: 16 }).ball(.35, 0, 78, 0, '#ff5a5a', { k: 'lit' })
}
/** A steel tree: plants up the trunk, lamps in the branches, cameras under them. */
export function steelTree(k: Kit, x: number, z: number, h = 11) {
  k.at(x, z).lathe([[0, 0], [1.25, 0], [.8, 1.2], [.55, h * .45], [.6, h * .7], [.9, h * .8], [0, h * .8]], 0, 0, 0, '#e3e9eb', { s: true }); const oy = k.oy
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, c = Math.cos(a), s = Math.sin(a); k.beam([c * .6, h * .55, s * .6], [c * 1.5, h * .84, s * 1.5], .06, '#c9d4d8').beam([c * 1.5, h * .84, s * 1.5], [c * 4.2, h, s * 4.2], .05, '#c9d4d8').ball(.09, c * 4.2, h, s * 4.2, MINT, { k: 'lit' }); const b = (i + 1) / 14 * TAU; for (const [r, y] of [[4.2, h], [2.8, h * .92]]) k.beam([c * r, y, s * r], [Math.cos(b) * r, y, Math.sin(b) * r], .035, '#c9d4d8') }
  for (let i = 0; i < 22; i++) { const a = i * 2.4, y = .8 + i * h * .028, r = y < 2 ? .85 : .6; k.trees.push({ t: 'bush', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: oy + y, s: .55, r: a }) } k.ball(.2, 0, h * .8 - .35, 1, '#2a3440').ball(.09, 0, h * .8 - .38, 1.17, '#ff5a5a', { k: 'lit' })
}
