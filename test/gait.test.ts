import test from 'node:test'; import assert from 'node:assert/strict'
import { drops, foot, joints, strideLength } from '../src/gait.ts'
const turn = (p: number[], o: number[], a: number) => { const x = p[0] - o[0], y = p[1] - o[1]; return [x * Math.cos(a) - y * Math.sin(a) + o[0], x * Math.sin(a) + y * Math.cos(a) + o[1]] }
test('planted feet stay where they are put', () => {
  for (const v of [.6, 1.2, 1.8, 3, 4.5]) {
    const drop = drops(v); let lo = 9, hi = -9, low = 9, bend = 0
    for (let i = 0; i < 200; i++) {
      const u = i / 200, f = foot(v, u), dr = drop(u), [h, k, a] = joints(v, u, dr), L = strideLength(v)
      const at = (p: number[]) => { const q = turn(turn(turn(p, [-.01, .09], a), [.012, .5], -k), [0, .92], h); return [q[0], q[1] - dr] }
      const heel = at([-.06, 0]), ball = at([.1, 0]); low = Math.min(low, heel[1], ball[1]); bend = Math.max(bend, k); assert.ok(k > -.03, `knee bends backwards at ${v} ${u}: ${k}`)
      if (f.planted) { const x = (f.tilt > 0 ? heel[0] + .16 : ball[0]) + L * u; lo = Math.min(lo, x); hi = Math.max(hi, x) }
    }
    console.log(`${v} m/s: slide ${((hi - lo) * 100).toFixed(1)} cm, lowest ${(low * 100).toFixed(1)} cm, knee ${(bend * 57.3).toFixed(0)} deg, hips drop ${(drop(0) * 100).toFixed(1)}..${(drop(.3) * 100).toFixed(1)} cm`)
    assert.ok(hi - lo < .01, `foot slides ${hi - lo} at ${v}`); assert.ok(low > -.015, `foot goes ${low} into the ground at ${v}`)
  }
})
test('the walk stays close to published joint angles', () => {
  // degrees at 0, 10 … 100% of a stride for a normal adult walk: hip and knee bend, ankle up
  const real = [[30, 26, 17, 6, -4, -10, -4, 14, 27, 32, 30], [5, 18, 18, 9, 5, 12, 38, 60, 46, 14, 5], [0, -6, 3, 8, 10, 6, -17, -8, 0, 1, 0]], drop = drops(1.3)
  for (let i = 0; i <= 10; i++) joints(1.3, i / 10, drop(i / 10)).slice(0, 3).forEach((a, k) => assert.ok(Math.abs(a * 57.3 - real[k][i]) < 11, `joint ${k} at ${i * 10}%: ${(a * 57.3).toFixed(0)} instead of ${real[k][i]}`))
})
