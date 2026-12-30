// How a person walks and runs. The foot comes first: it lands on the heel, stays put while the body passes over it,
// rolls onto the ball and pushes off. Hip and knee are then solved from where the foot is, so planted feet cannot slide.
// The walk's numbers were fitted to published hip, knee and ankle curves (test/gait.test.ts keeps them close).
// Lengths are for a body of size 1 (art/person.py); angles are radians, forward and toe-up positive.
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t // own copies: node's test runner cannot load util.ts

export const N = 96, ROWS = 16, V0 = .3, DV = .3 // samples per stride; one row per walking speed, from V0 m/s up
const HIP = .92, THIGH = [.012, -.42], SHANK = [-.022, -.41], L1 = Math.hypot(...THIGH), L2 = Math.hypot(...SHANK), A1 = Math.atan2(THIGH[0], -THIGH[1]), A2 = Math.atan2(SHANK[0], -SHANK[1])
const HEEL = [.05, .09], BALL = [-.11, .09] // the ankle, seen from the heel and from the ball of the foot
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x) }
const runs = (v: number) => v > 2.2
const strideAt = (v: number) => runs(v) ? .3 + .5 * v : 1.13 * Math.sqrt(v), dutyAt = (v: number) => runs(v) ? .4 - .045 * (v - 2.4) : .656 - .055 * v
const row = (v: number) => clamp((v - V0) / DV, 0, ROWS - 1)
/** Ground covered by one full stride (two steps), at a pace in body-sizes. */
export const strideLength = (v: number) => { const r = row(v), i = Math.floor(r), at = (i: number) => strideAt(V0 + Math.min(i, ROWS - 1) * DV); return lerp(at(i), at(i + 1), r - i) }
export const rowOf = (v: number) => (row(v) + .5) / ROWS

const roll = (p: number, [x, y]: number[]) => [x * Math.cos(p) - y * Math.sin(p), x * Math.sin(p) + y * Math.cos(p)]
/** The ankle (seen from the hip's place on the ground) and the foot's tilt, at u through the stride. */
export function foot(v: number, u: number): { x: number; y: number; tilt: number; planted: boolean } {
  const run = runs(v), L = strideAt(v), d = dutyAt(v), up = run ? .08 : .363 * Math.min(1, v / 1.1), off = run ? -1.05 : -.98 * Math.min(1, .45 + v / 2), x0 = L * (run ? d * .4 : .261)
  const stance = (u: number) => {
    const tilt = u < .1 ? up * (1 - ease(u / .1)) : off * (run ? clamp((u / d - .42) / .58) ** 1.6 : clamp((u / d - .62) / .38) ** 2.6), at = x0 - L * u
    const [x, y] = tilt >= 0 ? roll(tilt, HEEL) : roll(tilt, BALL); return { x: at + x - (tilt >= 0 ? HEEL : BALL)[0], y, tilt, planted: true }
  }
  if (u <= d) return stance(u)
  const s = (u - d) / (1 - d), a = stance(d), b = stance(0), e = 1e-3, p = stance(d - e), k = 1 - d
  const h = (a: number, ma: number, b: number, mb: number) => { const q = s * s, c = q * s; return (2 * c - 3 * q + 1) * a + (c - 2 * q + s) * ma + (3 * q - 2 * c) * b + (c - q) * mb }
  const x = h(a.x, (a.x - p.x) / e * k * (run ? .8 : 1.3), b.x, -L * k * (run ? .1 : .3)), y = h(a.y, (a.y - p.y) / e * k * (run ? .7 : 1.2), b.y, run ? -.25 : -.06) + (run ? .15 * Math.sin(Math.PI * s ** .7) : .067 * Math.min(1, v) * Math.sin(Math.PI * s ** .487) ** 2)
  return { x, y, tilt: lerp(off, up, ease(s / (run ? .95 : 1))) - (run ? .5 : .12) * Math.sin(Math.PI * clamp(s / .6)), planted: false }
}
/** Hip, knee and ankle bend, and how far the hips are below standing height. */
export function joints(v: number, u: number, drop: number): [number, number, number, number] {
  const f = foot(v, u), y0 = HIP - drop, tx = f.x + THIGH[0] + SHANK[0], ty = f.y - y0, dist = Math.min(Math.hypot(tx, ty), (L1 + L2) * .9995)
  const thigh = Math.atan2(tx, -ty) + Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1)), shank = Math.atan2(tx - L1 * Math.sin(thigh), -(ty + L1 * Math.cos(thigh)))
  const hip = thigh - A1, knee = hip - (shank - A2); return [hip, knee, f.tilt - hip + knee, -drop]
}
/** Hip height over the stride: highest over a straight leg in a walk, highest in the air in a run. */
export function drops(v: number) {
  const d = dutyAt(v), b = runs(v) ? -.026 : .004 + .011 * Math.min(1.4, v), wave = (u: number) => b * Math.cos(4 * Math.PI * (u - d / 2)); let low = 0
  for (let i = 0; i <= 60; i++) { const u = i / 60 * d, f = foot(v, u), x = f.x + THIGH[0] + SHANK[0], reach = (L1 + L2) * (runs(v) ? .985 : .997); low = Math.max(low, HIP + wave(u) - f.y - Math.sqrt(Math.max(0, reach * reach - x * x))) }
  return (u: number) => low - wave(u)
}
/** Every pose the crowd shader needs: N steps through the stride by ROWS speeds. */
export function table() {
  const t = new Float32Array(N * ROWS * 4)
  for (let r = 0; r < ROWS; r++) { const v = V0 + r * DV, drop = drops(v); for (let i = 0; i < N; i++) { const u = (i + .5) / N; t.set(joints(v, u, drop(u)), (r * N + i) * 4) } }
  return t
}
