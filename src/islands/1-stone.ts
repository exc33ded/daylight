import type { Island } from './common.ts'
import { scatter } from './common.ts'
import type { Kit } from '../kit.ts'
import { FAMILY } from '../people.ts'

const hut = (k: Kit, x: number, z: number, r = 2.1, c = '#c9a97e') => k.at(x, z, Math.atan2(-(66 - z), -62 - x)).dome(r, c)
const rack = (k: Kit, x: number, z: number, r: number) => k.at(x, z, r).beam([-1.4, 0, .5], [-1.4, 2, 0], .07, '#7a5230').beam([-1.4, 0, -.5], [-1.4, 2, 0], .07, '#7a5230').beam([1.4, 0, .5], [1.4, 2, 0], .07, '#7a5230').beam([1.4, 0, -.5], [1.4, 2, 0], .07, '#7a5230').beam([-1.6, 1.95, 0], [1.6, 1.95, 0], .06, '#7a5230').box(1.1, 1.3, .06, -.6, .6, 0, '#a5683c').box(.9, 1.1, .06, .7, .8, 0, '#c99a66')
const mammoth = (k: Kit, x: number, z: number, r: number, s: number) => {
  k.at(x, z, r); const c = '#7a4a38', d = '#5e372c', B = (q: number, X: number, Y: number, Z: number, col = c, o = {}) => k.ball(q * s, X * s, Y * s, Z * s, col, o), A = (a: number[], b: number[], w: number, col: string) => k.beam(a.map(n => n * s) as [number, number, number], b.map(n => n * s) as [number, number, number], w * s, col)
  // high shoulders, sloping back, domed head
  B(1.35, .35, 2.35, 0, c, { sy: .95, sz: .72, s: true }); B(1.15, -.75, 2.05, 0, c, { sy: .95, sz: .75 }); B(.85, .95, 2.95, 0, c, { sy: .85, sz: .75 }); B(.78, 1.95, 2.85, 0, c, { sy: 1.1, sz: .8 }); B(.42, 1.85, 3.6, 0, d, { sy: .9 }); B(1.25, 0, 1.75, 0, d, { sy: .75, sz: .62 })
  for (const X of [.85, -1.15]) for (const Z of [.5, -.5]) { B(.5, X, 1.5, Z, c, { sy: 1.5, sz: .75 }); k.cyl(.34 * s, 1.3 * s, X * s, 0, Z * s, d, { rt: 1.15 }); B(.36, X + .05, .12, Z, d, { sy: .5 }) }
  let q = [2.5, 2.6, 0]; for (let i = 1; i < 8; i++) { const n = [2.5 + .38 * Math.sin(i * .5), 2.6 - i * .31, 0]; A(q, n, .27 - i * .022, c); q = n } // trunk
  for (const e of [1, -1]) { B(.42, 1.65, 2.75, .66 * e, d, { sy: 1.25, sz: .16 }); let t = [2.35, 2.3, .34 * e]; for (let i = 1; i < 10; i++) { const w = i * .3, n = [2.35 + 1.5 * Math.sin(w * .75), 2.3 - 1.15 * Math.sin(w * .95) + w * w * .1, (.34 + .55 * Math.sin(w)) * e]; A(t, n, .13 - i * .01, '#f1e3cc'); t = n } B(.05, 2.55, 3, .42 * e, '#0c0806') }
  A([-1.85, 2.2, 0], [-2.05, 1.2, 0], .06, d)
}
const hand = (k: Kit, x: number, y: number, z: number, c: string, bg: string, r: number) => { k.disc(.42, .1, x, y, z, bg, { ry: Math.PI / 2, seg: 9, flat: true }); k.box(.26, .28, .1, x, y - .16, z + .04, c, { rz: r, flat: true }); for (let i = 0; i < 4; i++) k.box(.05, .24, .1, x - .1 + i * .068 - Math.sin(r) * .2, y + .1, z + .04, c, { rz: r + (i - 1.5) * -.12, flat: true }); k.box(.05, .18, .1, x + .15, y - .1, z + .04, c, { rz: r - .9, flat: true }) }
const dog = (k: Kit, x: number, z: number, r: number, s = 1) => {
  k.at(x, z, r); const c = '#9a7050', d = '#7d5a40', B = (q: number, X: number, Y: number, Z: number, col = c, o = {}) => k.ball(q * s, X * s, Y * s, Z * s, col, o), A = (a: number[], b: number[], w: number, col = c) => k.beam(a.map(n => n * s) as [number, number, number], b.map(n => n * s) as [number, number, number], w * s, col)
  B(.2, .2, .55, 0, c, { sy: 1.05, sz: .8 }); B(.19, 0, .55, 0, c, { sy: .85, sz: .75 }); B(.17, -.22, .56, 0, c, { sy: .95, sz: .8 }); A([.3, .6, 0], [.46, .78, 0], .09); B(.125, .5, .82, 0, c, { sy: .95, sz: .85 }); A([.55, .8, 0], [.72, .76, 0], .05, d); B(.025, .73, .775, 0, '#0c0806')
  for (const e of [1, -1]) { A([.47, .9, .07 * e], [.44, 1.02, .085 * e], .035, d); B(.014, .595, .86, .06 * e, '#0c0806'); A([.24, .5, .1 * e], [.22, .25, .1 * e], .045); A([.22, .25, .1 * e], [.24, .02, .1 * e], .03, d); A([-.26, .52, .1 * e], [-.34, .27, .1 * e], .055); A([-.34, .27, .1 * e], [-.28, .02, .1 * e], .03, d) }
  A([-.36, .62, 0], [-.52, .8, 0], .035); A([-.52, .8, 0], [-.5, .95, 0], .03, d)
}
const RC = ['#c9785a', '#b8694f', '#d38a66']
const bone = '#f1e3cc'

export const stone: Island = {
  era: 'stone', real: true, base: '#84743c', grass: .92, density: 1.7, tall: 1, sand: '#c9ab80',
  roads: [ // not roads: only ground worn bare by feet, and the approaches to the two crossings
    { pts: [[128, 0], [164, 0]], w: 7 }, { pts: [[0, 128], [0, 164]], w: 7 },
  ],
  zones: [{ x: -62, z: 72, r: 22 }, { x: 80, z: -78, r: 34 }, { x: 92, z: 40, r: 24 }],
  paint(p) {
    p.speckle(['#a0904e', '#6f7238', '#94743f'], 900, .2)
    const dirt = '#94582f'
    p.blob(-62, 68, 17, dirt, 0).blob(-36, 84, 9, dirt, 0).blob(-88, 58, 10, dirt, .2).blob(-28, 112, 9, '#8a5a38', 0).blob(38, 82, 10, dirt, .1).blob(-8, 128, 9, '#a5583a', 0)
    p.line([[-62, 68], [-36, 84], [-28, 112], [-8, 126]], 3.4, dirt, .15).line([[-62, 66], [-88, 58], [-114, 48]], 3, dirt, .15).line([[-62, 66], [-64, 10], [-60, -58]], 3.2, dirt, .15).line([[-36, 84], [38, 82], [92, 44], [140, 0], [184, 0]], 3.4, dirt, .15).line([[-60, 0], [40, -30], [56, -50]], 3, dirt, .15)
    p.blob(-76, -70, 28, '#97653f', .05).blob(-110, -42, 15, '#97653f', .1).blob(80, -80, 54, '#e9eefb', 0).blob(80, -80, 44, '#f6f9ff', 0); p.blob(92, 42, 21, '#b59a78', 0)
    p.g.strokeStyle = 'rgba(90,60,45,.4)'; p.g.lineWidth = .3; for (let i = 0; i < 90; i++) { const x = 75 + p.R() * 34, z = 26 + p.R() * 32; p.g.beginPath(); p.g.moveTo(x, z); p.g.lineTo(x + p.R() * 6 - 3, z + p.R() * 6 - 3); p.g.stroke() }
  },
  build(k, c) {
    // savanna camp
    k.at(-62, 66).campfire(1.25); c.ring(-62, 66, 3.1, 5, 'sit', { hours: [0, 24] }); c.add(-58.6, 68.6, 'knead', 2.6); c.add(-65, 62.4, 'talk', -.8)
    hut(k, -76, 74); hut(k, -73, 83, 1.8, '#b5946c'); hut(k, -60, 82, 2.2, '#d0b186'); hut(k, -49, 74, 1.8); rack(k, -52, 60, .6); rack(k, -70, 56, -.4)
    for (const [x, z] of [[-55, 78], [-57, 57], [-68, 78], [-66, 57]]) k.at(x, z).prop('basket', 0, 0)
    c.play(-50, 50, 5, 6); c.add(-50, 50, 'stand', 0, { s: .66, play: [-50, 50, 4], off: 2, sp: .6, cloth: { top: FAMILY } }); c.add(-55.5, 55, 'wave', .5, { cloth: { top: FAMILY, hat: 3 } }); c.add(-58, 59.6, 'work', .8, { cloth: { top: FAMILY } })
    // stories by the fire
    k.at(-36, 84).campfire(1); c.ring(-36, 84, 2.7, 7, 'sit', { hours: [0, 24] }); c.add(-33.8, 80.6, 'arms', 2.2, { hours: [0, 24] }); for (let i = 0; i < 5; i++) { const a = i * 1.25; k.at(-36 + Math.cos(a) * 4.6, 84 + Math.sin(a) * 4.6, a).cyl(.24, 1.8, -.9, .2, 0, '#7a5230', { rz: -Math.PI / 2 }) }
    // sleep
    hut(k, -92, 52, 2); hut(k, -96, 62, 1.8); for (const [x, z, r] of [[-86, 62, .4], [-84.6, 63.4, .6], [-90, 65, 2]]) { k.at(x, z, r).box(2, .1, .9, .5, 0, 0, '#c99a66'); c.add(x, z, 'lie', r, { hours: [0, 24] }) }
    // free time under the acacias
    k.tree('acacia', -103, 101, 1.5).tree('acacia', -92, 108, 1.3); c.ring(-100, 103, 2.2, 4, 'sit'); c.add(-94, 101, 'dance', 2); c.add(-93, 98.6, 'dance', 3); c.add(-95.6, 104, 'dance', 1); c.add(-104, 95, 'lie', 1)
    // the small graves
    for (let i = 0; i < 6; i++) { k.at(-119 + (i % 3) * 3, 44 + (i / 3 | 0) * 3.4, .2).ball(.75, 0, 0, 0, '#b5533a', { sy: .4, sz: .6 }); for (let j = 0; j < 7; j++) k.rock(Math.cos(j * .9) * .95, Math.sin(j * .9) * .7, .16, '#e8dccb'); for (let j = 0; j < 3; j++) k.ball(.1, -.2 + j * .2, .36, .1, ['#ffd23e', '#ff8ab0', '#ffffff'][j]) }
    c.add(-111, 46, 'sit', 2.8, { hours: [0, 24], cloth: { hat: 3 } })
    // toolmakers
    c.add(-31, 113, 'work', .3); c.add(-26, 115, 'work', 2); c.add(-25, 110, 'sit', 2.8); k.at(-28, 113).rock(0, 1.6, 1, '#7d7488').rock(-1.6, 0, .6, '#7d7488').rock(1.4, .3, .5, '#7d7488'); for (let i = 0; i < 26; i++) k.at(-28 + (k.R() - .5) * 6, 112 + (k.R() - .5) * 6).ball(.12, 0, .04, 0, '#5b5468', { sy: .4 })
    // ochre workshop beneath an overhang
    k.at(-14, 134, .6).rock(0, 0, 4, '#b0705a').rock(3.6, .6, 2.6, '#a5654f').cliff(8, 1.6, 5, 1.4, 3, -1, RC, { rz: .1 }); for (const x of [-9, -7]) k.at(x, 129).ball(.42, 0, .1, 0, '#e6d4e0', { sy: .45 }).ball(.32, 0, .2, 0, '#d8402a', { sy: .4 }); c.add(-6, 131, 'knead', 2.4); c.add(-11, 130, 'sit', .4)
    // painted cliffs
    k.at(-76, -78); k.cliff(26, 9, 8, 0, -1, -3, RC, { face: true }).cliff(17, 6, 8, -6, 7, -5, RC).cliff(9, 4, 6, 7, 7, -5, RC).cliff(12, 13, 10, -17, -1, -5, RC, { ry: .3 }).cliff(9, 7, 9, 16, -1, -5, RC, { ry: -.3 })
    const hc = ['#e6d6ba', '#8f3325', '#b0692e', '#d8c4a4']; for (let i = 0; i < 34; i++) hand(k, -11 + (i % 12) * 1.9 + k.R(), 1.5 + (i / 12 | 0) * 1.35 + k.R() * .6, 1.05 - (i / 12 | 0) * .09, i % 3 ? '#a27a5c' : hc[i % 4], i % 3 ? hc[i % 4] : '#8f4a3a', (k.R() - .5) * .8)
    c.add(-78, -72.4, 'arms', Math.PI / 2); c.add(-73, -72, 'arms', Math.PI / 2, { s: .66 }); c.add(-71, -71, 'look', Math.PI / 2)
    k.at(-46, -86, -.2).cliff(20, 8, 9, 0, -1, 0, RC).cliff(12, 5, 7, -2, 6, -1, RC); k.boulders(-60, -72, 20, 16, '#b8694f', 1.3)
    k.at(-42, -76).campfire(.8); c.add(-44, -78.6, 'arms', 0, { hours: [0, 24] }); c.ring(-41, -75, 2.6, 5, 'sit', { hours: [0, 24] }); c.add(-38, -79, 'dance', 2); c.add(-47, -73, 'dance', 0)
    // cave mouth
    k.at(-102, -92, .3).cliff(6, 9, 9, -6.6, -1, 0, RC).cliff(6, 9, 9, 6.6, -1, 0, RC).cliff(19, 6, 10, 0, 6.4, 0, RC).box(9, 8, 1, 0, -1, -3.5, '#4a2c36', { s: true }); for (let i = 0; i < 16; i++) k.box(.07, 1 + k.R() * 1.4, .1, -3 + i * .4, 1.2 + k.R() * 2.4, -2.95, '#e2b490', { rz: Math.sin(i) * .5, flat: true }); k.glow(0, 2, -1, '#ff9a4a', 26, 12, true)
    c.add(-102, -91, 'arms', 1.8, { hours: [0, 24] }); c.add(-102.1, -91, 'arms', 1.8, { s: .5, y: 4.35, hours: [0, 24] }); c.add(-99, -89, 'arms', 1.5, { s: .6, hours: [0, 24] })
    // care
    k.at(-122, -38).rock(0, -3, 3.4, '#b0705a').rock(-2, 1, 2.4, '#a5654f').box(2.4, .12, 1.2, 3, 0, 0, '#a5683c'); c.add(-119.6, -38, 'sit', 0, { hours: [0, 24], cloth: { hair: '#cfc4c0' } }); c.add(-117.6, -39.4, 'arms', 2.9); c.add(-118, -35.8, 'knead', 2.2); k.at(-117.6, -33.4).campfire(.6)
    // ice age
    k.at(76, -94); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28; if (Math.abs(a - 1.57) < .3) continue; k.beam([Math.cos(a) * 5.4, -.2, Math.sin(a) * 5.4], [Math.cos(a) * 4.7, 2.6, Math.sin(a) * 4.7], .26, bone).beam([Math.cos(a) * 4.7, 2.5, Math.sin(a) * 4.7], [Math.cos(a) * 1.6, 4.6, Math.sin(a) * 1.6], .17, bone).ball(.55, Math.cos(a) * 5.6, .3, Math.sin(a) * 5.6, i % 2 ? '#e2d0b4' : bone, { sy: .8 }) } k.ball(4.6, 0, .2, 0, '#96603f', { sy: .92, s: true }).box(1.8, 2.3, .6, 0, 0, 4.4, '#2e1b26').glow(0, 1.6, 6, '#ff9a4a', 40, 15, true)
    for (const s of [1.3, -1.3]) k.beam([s, 0, 5.2], [s * 1.7, 2, 5.8], .2, bone).beam([s * 1.7, 2, 5.8], [s * .3, 3.6, 5.4], .15, bone)
    k.at(84, -84).campfire(1.1); c.ring(84, -84, 2.8, 4, 'sit', { hours: [0, 24], cloth: { hat: 3, skirt: .9, top: '#7a5a48' } }); mammoth(k, 122, -96, 2.4, 1.25); mammoth(k, 128, -82, 2.8, 1); mammoth(k, 116, -108, 1.9, .7); mammoth(k, 60, -128, .3, 1.15)
    k.at(48, -72, .5).cyl(2.6, 3.6, 0, 0, 0, '#a5714e', { rt: .1, seg: 8, s: true }).box(1, 1.7, .4, 0, 0, 2.05, '#2e1b26', { rx: -.4 }); c.add(53, -63.4, 'knead', 1.8, { cloth: { hat: 3 } }); c.add(50, -64, 'knead', .5, { cloth: { hat: 3 } }); rack(k, 58, -70, 1); rack(k, 45, -62, 2.2)
    dog(k, 106, -68, 2.2); dog(k, 102, -70, .5, .55); c.add(103.4, -69.2, 'sit', 2.9, { hours: [0, 24], s: .7 }); c.add(107, -64, 'sit', 2.6, { cloth: { hat: 3 } }); dog(k, 66, -78, 1); c.play(94, -76, 4, 3)
    // footprints on the lake bed
    for (let t = 0; t < 4; t++) for (let i = 0; i < 17; i++) { const x = 77 + i * 1.9, z = 32 + t * 5 + Math.sin(i * .35 + t) * 2 + (i % 2) * .5; k.at(x, z, .1).box(.44, .03, .2, 0, .01, 0, '#a8754f', { flat: true }).box(.13, .03, .24, .3, .01, 0, '#a8754f', { flat: true }) } c.walk([[78, 34], [96, 37], [110, 46], [96, 52], [80, 50]], 5, { closed: true, s: .75 })
    // bread
    k.at(38, 80).cyl(1.7, .35, 0, -.05, 0, '#6b5a66', { seg: 12 }).campfire(.75); for (let i = 0; i < 4; i++) k.ball(.34, 2.2 + i * .5, .12, 1.2, '#e0a860', { sy: .3 }); c.add(41, 82.5, 'knead', 2.7); c.add(35, 82, 'knead', .6); c.add(36, 77.6, 'arms', -.9); for (let i = 0; i < 46; i++) k.tree('reed', 46 + k.R() * 17, 74 + k.R() * 18, .8 + k.R() * .4)
    k.tree('oak', 30, 90, 1.3).tree('oak', 45, 98, 1.4).tree('oak', 26, 72, 1.1)
    // the crossing that does not reach
    k.at(0, 150).rock(6, 0, 1.6).rock(-6, 1, 1.9).rock(5.5, -9, 1.2).rock(-6, -10, 1.4)
    k.boulders(142, 0, 11, 10); c.walk([[-60, 40], [-64, 8], [-58, -34], [-20, -10], [-24, 40]], 6, { closed: true, prop: 3 })
    scatter(k, ['pine'], 90, 4, { area: [80, -82, 62], clump: .3 }); scatter(k, ['acacia', 'acacia', 'rock', 'bush'], 80, 9, { clump: .46, keep: [[80, -80, 62], [92, 42, 24], [-76, -78, 24], [-62, 92, 12]], s: 1.15 }); scatter(k, ['bush', 'bush', 'rock', 'oak'], 110, 12, { clump: .4, keep: [[80, -80, 60], [92, 42, 24], [-76, -78, 20], [-62, 92, 12]] })
  },
}
