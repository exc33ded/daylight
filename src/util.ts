export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export function rng(seed: number) { return () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const h2 = (x: number, y: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), f = x - xi, g = y - yi, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g)
  return lerp(lerp(h2(xi, yi), h2(xi + 1, yi), u), lerp(h2(xi, yi + 1), h2(xi + 1, yi + 1), u), v)
}
export type V2 = [number, number]
export function segDist(px: number, pz: number, a: V2, b: V2) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1))
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t)
}
export const angDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
/** Follows a polyline by distance. Closed loops wrap around. */
export class Track {
  pts: V2[]; cum: number[] = [0]; len = 0
  constructor(pts: V2[], public closed = true) {
    this.pts = closed ? [...pts, pts[0]] : pts
    for (let i = 1; i < this.pts.length; i++) this.cum.push(this.len += Math.hypot(this.pts[i][0] - this.pts[i - 1][0], this.pts[i][1] - this.pts[i - 1][1]))
  }
  at(s: number): [number, number, number] {
    s = this.closed ? ((s % this.len) + this.len) % this.len : clamp(s, 0, this.len)
    let lo = 0, hi = this.cum.length - 2
    while (lo < hi) { const m = (lo + hi + 1) >> 1; this.cum[m] <= s ? lo = m : hi = m - 1 }
    const a = this.pts[lo], b = this.pts[lo + 1], t = (s - this.cum[lo]) / (this.cum[lo + 1] - this.cum[lo] || 1)
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.atan2(-(b[1] - a[1]), b[0] - a[0])]
  }
  nearest(x: number, z: number) {
    let best = 1e9, s = 0
    for (let d = 0; d < this.len; d += 2) { const p = this.at(d), q = Math.hypot(p[0] - x, p[1] - z); if (q < best) { best = q; s = d } }
    return { s, d: best }
  }
}
/** Rounds the corners of a polygon so vehicles turn smoothly. */
export function rounded(pts: V2[], r: number, n = 6): V2[] {
  const out: V2[] = []
  pts.forEach((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), q = Math.min(r, la / 2, lb / 2)
    const s: V2 = [p[0] + (a[0] - p[0]) / la * q, p[1] + (a[1] - p[1]) / la * q], e: V2 = [p[0] + (b[0] - p[0]) / lb * q, p[1] + (b[1] - p[1]) / lb * q]
    for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]) }
  })
  return out
}
