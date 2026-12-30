import type { Island } from './common.ts'
import { scatter } from './common.ts'
import type { Kit } from '../kit.ts'
import { FAMILY, type Crowd } from '../people.ts'
import { Track, rounded, type V2 } from '../util.ts'
import type { Road } from '../terrain.ts'
const G = [-90, -30, 30, 90], AS = '#56525f'
const roads: Road[] = [...G.map(x => ({ pts: [[x, -90], [x, 90]] as V2[], w: 9 })), ...G.map(z => ({ pts: [[-90, z], [90, z]] as V2[], w: 9 })), { pts: [[90, 0], [184, 0]], w: 9 }, { pts: [[90, -90], [122, -122]], w: 8 }, { pts: [[-30, -90], [0, -120], [0, -184]], w: 7 }]
const tower = (k: Kit, x: number, z: number, w: number, d: number, fl: number, c: string, glass = '#7f9cc4') => { const h = fl * 3.3 + 1; k.at(x, z).box(w, h, d, 0, 0, 0, c, { s: true }).box(w + .3, .7, d + .3, 0, h, 0, '#eae6e2').box(w * .3, 1.6, d * .3, w * .15, h + .6, 0, '#9a94a4'); for (let f = 0; f < fl; f++) for (const s of [1, -1]) { const n = Math.round(w / 2.6), m = Math.round(d / 2.6); for (let i = 0; i < n; i++) { const lit = k.R() < .55; k.box(w / n - .6, 1.9, .14, (i + .5) / n * w - w / 2, 1.4 + f * 3.3, s * d / 2, lit ? (k.R() < .4 ? '#bfe2ff' : '#ffe3b0') : glass, { k: lit ? 'window' : 'solid' }) } for (let i = 0; i < m; i++) { const lit = k.R() < .55; k.box(.14, 1.9, d / m - .6, s * w / 2, 1.4 + f * 3.3, (i + .5) / m * d - d / 2, lit ? '#ffe3b0' : glass, { k: lit ? 'window' : 'solid' }) } } }
/** Flats with the front wall missing, so you can see everyone scrolling. */
const flats = (k: Kit, c: Crowd, x: number, z: number, r: number, cols: number, fl: number, wall: string) => { const cw = 4.6, w = cols * cw, d = 6; k.at(x, z, r).box(w + .6, fl * 3.4 + .6, d - 3, 0, 0, -1.6, wall, { s: true }).box(w + .9, .5, d + .5, 0, fl * 3.4, 0, '#eae6e2'); k.solid(w + .6, fl * 3.4, d, 0, 0, 0); const oy = k.oy
  k.windows(w, 6.2, 1.4, fl, cols * 2, 1.2, 1.5, 3.4, .5, '#eae6e2')
  for (let f = 0; f < fl; f++) { k.at(x, z, r).box(w + .6, .3, d, 0, f * 3.4 + .35, 0, '#eae6e2'); for (let i = 0; i <= cols; i++) k.box(.3, 3.4, d - .2, -w / 2 + i * cw, f * 3.4, 0, wall)
    for (let i = 0; i < cols; i++) { const q = -w / 2 + (i + .5) * cw, y = f * 3.4 + .65, hue = ['#5a7ab8', '#e8a868', '#7a6ab0', '#c98a7a'][(i * 3 + f * 5) % 4]; k.box(cw - .3, 2.7, .1, q, y, -.05, hue, { k: 'window' }).box(2, .45, .9, q - .3, y, .9, ['#4a5a78', '#8a5a5a', '#5a7a68'][(i + f) % 3]).box(2, .9, .25, q - .3, y, .5, ['#4a5a78', '#8a5a5a', '#5a7a68'][(i + f) % 3]); const p = k.world(q - .3 + ((i + f) % 2 ? .4 : -.3), 1.05), fam = f === 0 && i === 1; c.add(p[0], p[1], 'sitphone', r - Math.PI / 2, { y: oy + y - .02, cloth: fam ? { top: FAMILY } : {}, s: fam || (i + f) % 4 === 0 ? .68 : .92 }) } } }
const cam = (k: Kit, x: number, z: number, r: number) => k.at(x, z, r).cyl(.1, 4.6, 0, 0, 0, '#6a6478').box(1.1, .1, .1, .5, 4.5, 0, '#6a6478').box(.6, .26, .26, 1.1, 4.2, 0, '#f0ece8', { rz: -.3 }).box(.06, .16, .16, 1.42, 4.12, 0, '#ff3b3b', { k: 'lit' })
const light = (k: Kit, x: number, z: number, r: number) => k.at(x, z, r).cyl(.1, 5.4, 0, 0, 0, '#6a6478').box(2, .12, .14, .9, 5.3, 0, '#6a6478').box(.8, .1, .3, 1.7, 5.2, 0, '#fff0c8', { k: 'window' }).glow(1.7, 4.6, 0, '#ffe6b8', 26, 15)
export const modern: Island = {
  era: 'modern', base: '#8fb058', grass: .9, density: 1.1, tall: .5, sand: '#ecd2a0', roads,
  zones: [{ x: 0, z: 0, r: 96 }, { x: 106, z: 54, r: 30 }, { x: 112, z: -16, r: 14 }],
  paint(p) {
    p.speckle(['#9cbc62', '#7fa24e'], 500, .2); const pave = '#c9c2c4'
    for (const r of roads) p.line(r.pts, r.w + 5, pave, 0); p.rect(0, 0, 60, 60, pave).rect(0, -60, 60, 60, pave).rect(60, -60, 60, 60, pave).rect(60, 60, 60, 60, '#b5adb2').rect(60, 0, 60, 60, '#8a8490').rect(0, 60, 56, 40, '#9fbf62', .9).rect(107, 54, 28, 56, '#b5adb2').rect(112, -16, 24, 16, pave).rect(-60, 60, 34, 30, pave)
    for (const r of roads) p.line(r.pts, r.w, AS, 0); for (const r of roads) p.line(r.pts, .22, '#f4ead8', 0, [2.4, 2.4])
    p.g.fillStyle = '#f4ead8'; for (const x of G) for (const z of G) for (const [dx, dz, h] of [[7, 0, 1], [-7, 0, 1], [0, 7, 0], [0, -7, 0]]) { if (Math.abs(x + dx) > 92 || Math.abs(z + dz) > 92) continue; for (let i = -3.6; i < 4; i += 1.2) h ? p.g.fillRect(x + dx - 1.1, z + i, 2.2, .6) : p.g.fillRect(x + i, z + dz - 1.1, .6, 2.2) }
    for (let i = 0; i < 14; i++) { p.g.fillRect(40 + i * 3, -22, .18, 6); p.g.fillRect(40 + i * 3, 4, .18, 6) }
  },
  build(k, c, t, api) {
    // offices
    tower(k, -12, -8, 15, 14, 9, '#a9a2b6'); tower(k, 12, 6, 14, 14, 13, '#8e9ab8'); tower(k, -13, 13, 12, 10, 6, '#c9b8b0'); tower(k, -14, -60, 15, 16, 11, '#9aa4b8'); tower(k, 6, -72, 16, 12, 7, '#b8a8a4'); tower(k, 50, -72, 14, 14, 15, '#8a92b0'); tower(k, 72, -46, 14, 13, 8, '#b4aeb8'); tower(k, 48, -46, 13, 12, 10, '#a4b0bc')
    // desks on the pavement: nobody looks up
    for (let i = 0; i < 6; i++) { const x = -8 + i * 2.6; k.at(x, 25).box(1.8, .8, .9, 0, 0, 0, '#d8d0cc', { s: true }).box(.8, .55, .07, 0, .95, .1, '#9fd4ff', { k: 'lit' }); c.add(x, 23.6, 'sitphone', -1.57) }
    k.at(26, -22).cyl(.4, 1.1, 0, 0, 0, '#8a8490', { rt: .9 }).box(.44, 2.2, .3, 0, 1.1, 0, '#e8e2da', { s: true }).box(.3, .4, .1, 0, 2.6, .16, '#5b5468').cyl(.05, .9, .12, 3.3, 0, '#2d2434'); c.add(23.6, -20, 'talk', 2, { prop: 1 })
    for (let i = 0; i < 9; i++) c.add(12 + (i % 3) * 2.2, -57 + (i / 3 | 0) * 2, 'sitphone', 1.57); k.at(14, -54).box(8, .5, .6, 0, 0, 0, '#8a5a3c'); k.at(18, -66).box(3, 2.4, .3, 0, .6, 0, '#2d2434', { s: true }).box(2.7, 2, .34, 0, .8, 0, '#ff8a6a', { k: 'lit' })
    k.at(-42, -66).box(6, 3.4, .3, 0, 1, 0, '#eae6e2', { s: true }); for (let i = 0; i < 7; i++) k.box(.5, 2.8 - i * .24, .4, -2.4 + i * .8, 1.2, 0, i % 2 ? '#4f7fb8' : '#d95f4a', { flat: true })
    // plaza furniture
    for (const [x, z] of [[-1, -18], [-1, -8], [2, 18], [-2, 4], [22, 20], [22, -10], [-22, 2], [-2, -46], [6, -50], [-4, -58], [22, -46], [36, -60], [60, -60], [60, -36], [62, -82], [40, -84], [80, -64]]) { k.at(x, z).box(2.4, .6, 2.4, 0, 0, 0, '#a8a0ac', { s: true }).box(2, .1, 2, 0, .56, 0, '#6d5a42').box(1.8, .4, .6, 2.6, 0, 0, '#8a5a3c'); k.tree(x % 4 ? 'oak' : 'blossom', x, z, .8); c.add(x + 2.6, z, 'sitphone', 1.57) }
    // car park and commuters stuck in it
    k.at(64, 20).box(26, 6.5, 12, 0, 0, 0, '#c9c2c4', { s: true }).windows(26, 12, 1, 2, 8, 2.4, 1.6, 3.2, .8); for (let i = 0; i < 9; i++) k.at(42 + i * 4.4, -13, 1.57).box(3.1, .7, 1.5, 0, .25, 0, ['#4f7fb8', '#d95f4a', '#e8e4e0', '#5aa88a'][i % 4], { s: true }).box(1.7, .55, 1.3, -.2, .95, 0, '#39435c')
    // factory
    k.at(117, 52, 1.57).box(34, 8, 16, 0, 0, 0, '#b8aeb0', { s: true }).windows(34, 16, 2, 1, 11, 2, 2.6, 3, .8); for (let i = 0; i < 5; i++) k.gable(6.6, 2.6, 16, -13.4 + i * 6.7, 8, 0, '#8a8490'); k.at(100, 48).box(1, .6, 18, 0, 0, 0, '#5b5468', { s: true }); for (let i = 0; i < 5; i++) { k.at(100, 41 + i * 3.6).box(1.3, .5 + i * .12, 2.3, 0, .6, 0, '#2d2434'); c.add(98.4, 41 + i * 3.6, 'work', 0, { cloth: { bot: '#4a5a78', top: '#4a5a78' } }) }
    k.at(108, 76, 0).house(6, 5, 3.2, '#e8dcc8', '#a8513a', { rows: 1 }); c.add(106, 71.6, 'knead', -1.57, { cloth: { top: '#4a4a5e', hat: 1 } }); c.add(107.4, 71.8, 'stand', -1.57, {}); c.add(108.6, 71.6, 'stand', 3, { cloth: { hat: 3 } })
    k.at(114, -22).box(16, 7, 6, 0, 0, 0, '#e8e2da', { s: true }).gable(17, 2.4, 7, 0, 7, 0, '#8a8490'); for (let i = 0; i < 6; i++) k.cyl(.4, 6.4, -6.6 + i * 2.6, 0, 4, '#f4f0ea'); k.box(17, .7, 2.4, 0, 6.4, 3.6, '#f4f0ea')
    // homes: Kenney's CC0 buildings
    let n = 0; for (const [x, z, r] of [[-76, -78, 0], [-62, -78, 0], [-46, -78, 0], [-76, -46, 2], [-46, -46, 2], [-76, -16, 0], [-60, -16, 0], [-44, -16, 0], [-44, 16, 2], [-60, 16, 2], [-108, -60, 1], [-108, -40, 1], [-108, -18, 1], [-108, 46, 1], [-108, 64, 1], [-104, 84, 1], [-70, 106, 2], [-50, 106, 2], [-10, 106, 2]]) k.models.push({ m: 'building-small-' + 'abcd'[n++ % 4], x, z, r: r * Math.PI / 2, s: 10 })
    // the empty playground
    k.at(-104, 20); k.box(.14, 2.6, .14, -2, 0, 0, '#d95f4a').box(.14, 2.6, .14, 2, 0, 0, '#d95f4a').box(4.2, .14, .14, 0, 2.6, 0, '#d95f4a'); for (const s of [-1, 1]) k.box(.05, 1.9, .05, s, .7, 0, '#5b5468').box(.6, .08, .4, s, .7, 0, '#39435c'); k.at(-106, 28, .6).box(1, .14, 4, 0, 1, .4, '#e8b84a', { rx: .5 }).box(.9, 2, .9, 0, 0, -1.8, '#4f7fb8'); k.at(-100, 29).cyl(1.6, .2, 0, .2, 0, '#5aa88a', { seg: 12 }); c.add(-95.6, 27, 'phone', 1, { s: .68 }); k.at(-95, 27).box(1.8, .45, .5, 0, 0, .8, '#8a5a3c')
    // hospital, clinic
    k.at(-62, 62).box(26, 11, 14, 0, 0, 0, '#f0ece8', { s: true }).windows(26, 14, 1.4, 3, 9, 1.6, 1.7, 3.3, .7); for (const s of [7.1, -7.1]) k.box(3, 1, .2, 8, 8.6, s, '#e8432f', { k: 'lit' }).box(1, 3, .22, 8, 7.6, s, '#e8432f', { k: 'lit' }); c.add(-37, 41.4, 'arms', 2.6, { cloth: { top: '#ffffff', bot: '#ffffff' } }); c.add(-38.6, 42, 'stand', 0, { s: .6 }); c.add(-40, 41, 'stand', 0, {}); c.play(-73, 43.6, 3, 6); c.add(-69, 40, 'wave', 2)
    // flats
    flats(k, c, 0, 78, Math.PI, 9, 5, '#a86a5e'); flats(k, c, 58, 78, Math.PI, 9, 6, '#7a86a0'); flats(k, c, 0, 46, 0, 8, 4, '#b89a78'); flats(k, c, 58, 42, Math.PI, 8, 4, '#8a7a9a'); flats(k, c, 34, 108, Math.PI, 6, 3, '#9a8a80'); flats(k, c, -104, 0, Math.PI / 2, 4, 3, '#a8928a')
    k.at(-20, 58).box(1.6, 1.1, .7, 0, 0, 0, '#8a5a3c', { s: true }).box(.6, .06, .9, 0, 1.1, 0, '#2d2434'); c.add(-18, 60, 'phone', 2); c.add(-22, 60, 'sit', .8)
    for (const x of G) for (const z of G) { if (x === -30 || z === 30) cam(k, x + 6, z + 6, x + z); light(k, x - 6, z - 6, 0); if (Math.abs(x) < 90) light(k, x + 30, z - 5.6, -1.57) }
    // pavements
    for (const [a, b] of [[-36, 36], [-24, 24]]) for (const s of [a, b]) { c.walk([[a, s], [b, s]], 9, { act: 'phone' }); c.walk([[s, a], [s, b]], 9, { act: 'phone' }) } c.walk([[-84, -84], [84, -84], [84, 84], [-84, 84]], 26, { closed: true, act: 'phone' }); for (let i = 0; i < 9; i++) c.add(33 + i * 1.1, 36, 'phone', 0); k.at(40, 38).box(5, .1, 1.8, 0, 2.6, 0, '#4f7fb8').box(.1, 2.6, .1, -2.3, 0, 0, '#5b5468').box(.1, 2.6, .1, 2.3, 0, 0, '#5b5468')
    c.add(-24, 36.6, 'phone', 1.57, { cloth: { top: FAMILY } }); c.add(-25.6, 36.6, 'phone', 1.57, { cloth: { top: FAMILY } })
    // traffic: two rings, both directions, always queueing
    const red = (o: number) => () => (api.hour() * 60 + o) % 22 < 10
    const ring = (h: number, cw: boolean, kinds: Parameters<typeof t.loop>[1], v: number) => { const p: V2[] = [[-h, -h], [h, -h], [h, h], [-h, h]], tr = new Track(rounded(cw ? p : p.reverse(), 7)), L = t.loop(tr, kinds, v); for (const [x, z] of [[0, -h], [h, 0], [0, h], [-h, 0], [30, -h], [h, 30], [-30, h], [-h, -30]]) if (Math.abs(x) < h - 8 && Math.abs(z) < h - 8 || h > 60) L.stops.push({ s: tr.nearest(x, z).s, red: red(x + z) }); return L }
    const mix = (n: number) => Array.from({ length: n }, (_, i) => (['hatch', 'truck0', 'hatch', 'van', 'truck2', 'hatch', 'truck1', 'hatch', 'truck3', 'van'] as const)[i % 10])
    ring(92.2, true, mix(38), 9); ring(87.8, false, mix(34), 9); ring(32.2, true, mix(16), 7); ring(27.8, false, mix(13), 7)
    for (let i = 0; i < 10; i++) k.at(85 + (i % 5) * .2, -8 + i * 1.7).prop('cone', 0, 0); for (let i = 0; i < 8; i++) k.at(94 + i % 3, 34 + i).prop('box', 0, 0)
    for (let i = 0; i < 16; i++) { k.tree('oak', -24 + (i % 8) * 6.8, i < 8 ? 57 : 65, .9) } for (const x of G) for (let i = 0; i < 6; i++) if (Math.abs(x) === 90) k.tree(i % 2 ? 'blossom' : 'oak', x + Math.sign(x) * 8.5, -75 + i * 30, .85)
    scatter(k, ['oak', 'blossom', 'bush', 'oak'], 90, 71, { clump: .36, keep: [[0, 0, 60], [104, 54, 26], [112, -18, 14]], s: .95 })
  },
}
