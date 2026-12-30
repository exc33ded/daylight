import type { Island } from './common.ts'
import { FAMILY } from '../people.ts'
import { flowing, spire, steelTree } from '../buildings.ts'
import { Track, type V2 } from '../util.ts'
export const RING = 62
const circle = (r: number, n = 72): V2[] => Array.from({ length: n }, (_, i) => { const a = Math.PI * .75 + i / n * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r] })
/** Clockwise from the south-west, where the glass bridge lands. */
export const LOOP = new Track(circle(RING))
const W = '#f2f7f9', G = '#c9d6dd', T = '#7fe6d2'
export const ai: Island = {
  era: 'ai', base: '#cbd8de', grass: 0, density: 0, tall: .3, sand: '#e8eef1',
  roads: [{ pts: circle(RING), w: 8, loop: true }, { pts: [[-120, 120], [-44, 44]], w: 8 }], zones: [{ x: 0, z: 0, r: 104 }],
  paint(p) {
    p.each('#dde8ec', 0, c => { c.lineWidth = 9; c.beginPath(); c.arc(0, 0, RING, 0, 7); c.stroke() }); p.line([[-130, 130], [-44, 44]], 8.4, '#dde8ec')
    const g = p.g; g.strokeStyle = T; g.lineWidth = .5; g.beginPath(); g.arc(0, 0, RING, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-130, 130); g.lineTo(-44, 44); g.stroke()
    g.strokeStyle = '#b9cad2'; g.lineWidth = .16; for (let i = -112; i <= 112; i += 4) { g.beginPath(); g.moveTo(i, -112); g.lineTo(i, 112); g.moveTo(-112, i); g.lineTo(112, i); g.stroke() }
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; p.rect(Math.cos(a) * 50, Math.sin(a) * 50, 5, 5, '#b8e6cf', 0, -a) }
  },
  build(k, c, t) {
    // the tower you could always see
    spire(k)
    // identical homes, everyone facing the same way
    for (const [r, n] of [[38, 14], [88, 30]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283 + .1; if (r > 60 && Math.abs(a - 2.356) < .16) continue; const x = Math.cos(a) * r, z = Math.sin(a) * r, q = Math.PI - a + (r < 60 ? Math.PI : 0), tall = r > 60 && i % 3 === 1
      flowing(k, x, z, q, tall ? 3.7 : 2.6, tall ? 9 + i * 7 % 6 : 2, { wave: tall ? .7 : 0, green: tall ? .4 : .22, turn: tall ? i : 0 }); const e = tall ? 4.7 : 3.5; k.at(x, z, q).box(.12, 1.7, 1.5, e, .8, 1.5, '#8fc8e8', { k: 'lit' }).box(.2, 1.9, 1.7, e - .1, .7, 1.5, W); const p = k.world(e + 1.1, .6); c.add(p[0], p[1], 'stand', q, { hours: [0, 24], prop: 0, cloth: i % 14 === 5 ? { top: FAMILY } : {} }) }
    // stations: one per recommended item
    k.t.def.entries.forEach((e, i) => { let a = Math.atan2(e.z, e.x); if (Math.abs(a - 2.356) < .16) a += .2; const x = Math.cos(a) * 71, z = Math.sin(a) * 71, q = Math.PI - a; k.at(x, z, q).box(.5, 4.4, 5.4, 0, .4, 0, W, { s: true }).box(2.4, .22, 6, .9, 4.8, 0, W).box(.5, .5, 5.6, -.7, 0, 0, W).box(.1, 3.6, 4.8, .28, .8, 0, ['#6fb8e8', '#7fe6d2', '#a8b8f0'][i % 3], { k: 'lit' }).box(1.4, .4, 6, 0, 0, 0, G); for (let j = 0; j < 5; j++) { const p = k.world(3.2, -2.4 + j * 1.2); c.add(p[0], p[1], j % 2 ? 'phone' : 'stand', q + Math.PI, { hours: [0, 24], s: i === 6 && j === 2 ? .66 : 1, cloth: i === 6 && j < 3 ? { top: FAMILY } : {} }) } })
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; k.tree('topiary', Math.cos(a) * 50, Math.sin(a) * 50, 1.2) } for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; if (Math.abs(a - 2.356) < .2) continue; k.tree('topiary', Math.cos(a) * 99, Math.sin(a) * 99, 1.2) }
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .13; steelTree(k, Math.cos(a) * 25, Math.sin(a) * 25, i % 2 ? 9 : 12) }
    t.loop(new Track(circle(45)), Array(7).fill('pod'), 4)
  },
}
