import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parseSave, fresh, bridgeOpen, tick, within, resist, RESIST_TIME, cracksAt, tug, TUG, parseBuild, cutPart, joins, extend, climb, share, arc, type Part, KEYS, NEED } from '../src/logic.ts'

test('save survives a round trip and rejects junk', () => {
  const s = { ...fresh(), found: ['a', 'b'], level: 3, hits: 7, pos: [1, 2, 3] as [number, number, number] }
  assert.deepEqual(parseSave(JSON.stringify(s)), s)
  for (const bad of [null, '', '{', '[]', 'null', '{"v":9}', '{"v":1,"found":5,"level":"x","pos":[1],"hour":99}']) assert.deepEqual(parseSave(bad), fresh())
  assert.deepEqual(parseSave('{"v":1,"opt":{"keys":{"forward":"KeyI","evil":"x"}}}').opt.keys, { ...KEYS, forward: 'KeyI' })
})
test('bridges open at the threshold, or when free', () => {
  assert.equal(bridgeOpen(0, [NEED - 1, 0, 0, 0, 0], false), false)
  assert.equal(bridgeOpen(0, [NEED, 0, 0, 0, 0], false), true)
  assert.equal(bridgeOpen(1, [16, 0, 0, 0, 0], false), false)
  assert.equal(bridgeOpen(2, [0, 0, 0, 0, 0], true), true)
})
test('clock wraps and schedules cross midnight', () => {
  assert.ok(tick(23.999, 1) < 1)
  assert.ok(within(23, 22, 5) && within(2, 22, 5) && !within(12, 22, 5) && within(8, 6, 20) && !within(20, 6, 20))
})
test('resistance: sustained effort breaks, letting go heals', () => {
  let r = 0, t = 0
  while (r < 1 && t < 100) { r = resist(r, true, 1 / 60); t += 1 / 60 }
  assert.ok(Math.abs(t - RESIST_TIME) < 0.5)
  r = 0.5; for (let i = 0; i < 60 * 60; i++) r = resist(r, false, 1 / 60)
  assert.equal(r, 0)
})
test('every discovery is complete, sourced and in reach', () => {
  const ids = new Set<string>(), dir = new URL('../src/content/', import.meta.url)
  let n = 0
  for (const [f, max] of [['1-stone', 150], ['2-cities', 150], ['3-coal', 150], ['4-modern', 150], ['5-ai', 95]] as const) {
    const list = JSON.parse(fs.readFileSync(new URL(f + '.json', dir), 'utf8'))
    assert.ok(list.length >= 12)
    assert.ok(list.some((e: any) => /sleep/i.test(e.title + e.short)), f + ' needs a sleep entry')
    for (const e of list) {
      n++
      assert.ok(!ids.has(e.id), 'duplicate ' + e.id); ids.add(e.id)
      for (const k of ['title', 'date', 'place', 'short', 'long']) assert.ok(e[k]?.length > 3, e.id + ' ' + k)
      assert.ok(e.short.split(/\s+/).length <= 60, e.id + ' too long')
      assert.ok(e.src.length && e.src.every((s: string[]) => s[0] && s[1].startsWith('https://')), e.id + ' source')
      assert.ok(Math.hypot(e.x, e.z) < max, e.id + ' off the island')
    }
  }
  assert.ok(n >= 75)
})

test('autopilot: a held key moves the car, then the track takes it back', () => {
  assert.equal(tug(0), 0); assert.ok(tug(.7) > .95); assert.ok(tug(1.8) < .01); assert.ok(tug(TUG + .7) > .95)
  assert.equal(cracksAt(.4), 0); assert.equal(cracksAt(.43), 1); assert.ok(cracksAt(.999) <= 6)
})

test('a saved drawing loads, and nonsense in it is left out', () => {
  const good = [['road', [0, 0, 2, 2]], ['house', [1, 2, .5]], ['deck', [1, 2, .5, 2.8]], ['road', [0, 0, 2, 2], [0, 1]]]
  assert.deepEqual(parseBuild(JSON.stringify([...good, ['road', [1, 2, 3]], ['house', [1]], ['nonsense', [1, 2, 3]], ['road', [0, 0, 2, 2], [1]], ['tree', [1, 'x', 3]], ['tree', [1, 9e9, 3]], 5, null])), good)
  for (const bad of [null, '', '{', '{}', '5', 'null']) assert.deepEqual(parseBuild(bad), [])
})

test('erasing takes a little at a time, and bringing back restores it exactly', () => {
  const road: Part = ['road', Array.from({ length: 80 }, (_, i) => i)], bin: Part[] = []; let left: Part | null = road
  while (left) { const c: ReturnType<typeof cutPart> = cutPart(left); bin.push(c.off); left = c.rest }
  assert.ok(bin.length >= 4); let back = bin.pop()!
  while (bin.length) { const p = bin.pop()!; assert.ok(joins(back, p)); back = ['road', [...back[1], ...p[1].slice(2)]] }
  assert.deepEqual(back, road); assert.equal(cutPart(['house', [1, 2, 3]]).rest, null)
})

test('a raised line keeps its heights when erased and brought back', () => {
  const n = Array.from({ length: 80 }, (_, i) => i), road: Part = ['road', n, n.slice(0, 40)], { rest, off } = cutPart(road)
  assert.ok(rest && joins(rest, off)); extend(rest, off); assert.deepEqual(rest, road)
})

test('a raised road reaches its floor smoothly, stays there, and comes back down', () => {
  let a = { h: 0, g: 0, from: 0, to: 2.8, hold: 5 }, top = 0; assert.equal(climb(a, 4.9).h, 0)
  for (let i = 0; i < 30; i++) { const b = climb(a, 1.5); assert.ok(b.h >= a.h - 1e-9 && Math.abs(b.h - a.h) < .4 && Math.abs(b.g - a.g) < .1); a = b; top = Math.max(top, a.h) }
  assert.equal(a.h, 2.8); assert.ok(top < 2.85); a = { ...a, to: 0, hold: 0 }; for (let i = 0; i < 30; i++) a = climb(a, 1.5); assert.equal(a.h, 0)
})

test('traffic is shared between roads and never crowds them', () => {
  assert.deepEqual(share([100], 150, 5, 50), [1]); assert.deepEqual(share([20], 150, 5, 50), [0]); assert.deepEqual(share([400, 100, 30], 150, 5, 50), [3, 1, 0])
  assert.equal(share(Array(40).fill(300), 150, 5, 50).reduce((a, b) => a + b), 5)
})

test('a curve leaves in the right direction and ends exactly where it was clicked', () => {
  for (const [a, tx, tz] of [[0, 30, 0], [0, 20, -20], [0, 20, 20], [Math.PI / 2, 25, -5], [0, -10, 30]]) {
    const p = arc(0, 0, a, tx, tz, 4)!; assert.ok(Math.hypot(p.at(-2)! - tx, p.at(-1)! - tz) < 1e-6); assert.ok(Math.abs(Math.atan2(-p[1], p[0]) - a) < .2)
    for (let i = 2; i < p.length; i += 2) assert.ok(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) < 2.3)
  }
  assert.equal(arc(0, 0, 0, 0, 3, 4), null); assert.equal(arc(0, 0, 0, -30, 0, 4), null); assert.ok(arc(0, 0, null, -30, 0, 4))
})
