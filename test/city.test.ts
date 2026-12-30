import test from 'node:test'
import assert from 'node:assert/strict'
import { survey, mood, grow, rank, GIVES } from '../src/city.ts'
import { STAMP_KINDS, type Part } from '../src/logic.ts'
const run = (p: Part[], n = 200) => { const t = survey(p); let a = 0; for (let i = 0; i < n; i++) a = grow(t, a); return a }
const road: Part = ['road', Array.from({ length: 80 }, (_, i) => i % 2 ? 0 : i * .75)], at = (k: string, n = 1): Part[] => Array.from({ length: n }, (_, i) => [k, [i * 2, 8, 0]])
test('homes fill up only when a road reaches them', () => {
  assert.equal(run(at('house')), 0); assert.equal(survey(at('house')).cut.length, 1); assert.match(mood(survey(at('house')), 0).tip, /no road/); assert.equal(run([road, ...at('house')]), 4)
})
test('a town stops growing until it gets what it needs', () => {
  const poor = run([road, ...at('tower', 5)]), rich = run([road, ...at('tower', 5), ...at('office', 4), ...at('market', 4), ...at('solar', 10), ...at('oak', 30), ...at('school', 4), ...at('stadium', 2), ...at('hospital', 2)])
  assert.ok(poor < 30, String(poor)); assert.equal(rich, 300); assert.match(mood(survey([road, ...at('tower', 5)]), poor).tip, /^People need/)
})
test('people leave when their homes go, and every building listed can be placed', () => {
  assert.equal(grow(survey([road]), 1), 0); assert.ok(rank(0) === 0 && rank(60) === 3); for (const k of Object.keys(GIVES)) assert.ok(STAMP_KINDS.includes(k), k)
})
