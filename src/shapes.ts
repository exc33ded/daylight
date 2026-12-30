import * as THREE from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Geo } from './geo.ts'
// Everything that can be placed on the blueprint: its lines, its solid parts and what moves.
const C = '#fff', TAU = Math.PI * 2
/** Height of one storey. Ramps, decks and rooms all agree on it, so they fit together. */
export const STOREY = 2.8
type P3 = [number, number, number]
/** Half sizes and centre of a solid box. */
export type Solid = [number, number, number, number, number, number]
const wedge = (x0: number, x1: number, h: number, w = 2.5): P3[] => [[x0, 0, -w], [x0, 0, w], [x1, 0, -w], [x1, 0, w], [x1, h, -w], [x1, h, w]]
const ring = (r: number, y: number, n = 12): P3[] => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * r, y, Math.sin(i / n * TAU) * r])
const slab = (x: number, y: number): P3[] => [-1, 1].flatMap(a => [-1, 1].flatMap(b => [y - .25, y].map((h): P3 => [a * x, h, b * 2.5])))
/** Shapes made of simple solids that the car can drive over. */
export const HULLS: Record<string, P3[][]> = {
  ramp: [wedge(-4.5, 4.5, STOREY)], echo: [wedge(-14, -5, 2.3), wedge(14, 5, 2.3)], bridge: [wedge(-14, -5, STOREY), slab(5, STOREY), wedge(14, 5, STOREY)],
  hill: [[...ring(9, 0), ...ring(7, 1), ...ring(4.4, 1.9), ...ring(1.8, 2.3)]], rock: [[[1.6, 0, .4], [.5, 0, 1.4], [-1.3, 0, 1], [-1.5, 0, -.8], [.3, 0, -1.4], [1.2, 1.1, .3], [.2, 1.7, .5], [-.9, 1.4, .1], [-.4, 1.2, -.9], [.8, .9, -.8]]],
}
const deckTop: Solid = [5, .125, 5, 0, STOREY - .125, 0], posts: Solid[] = [-1, 1].flatMap(a => [-1, 1].map((b): Solid => [.15, 1.275, .15, a * 4.8, 1.275, b * 4.8]))
/** Solid parts of the rest. 'hull' wraps the whole shape; anything not listed can be driven through. */
export const SOLID: Record<string, 'hull' | Solid[]> = {
  floor: [[5, .06, 5, 0, .06, 0]], deck: [deckTop, ...posts], room: [deckTop, [.12, 1.275, 5, 4.88, 1.275, 0], [.12, 1.275, 5, -4.88, 1.275, 0]], roof: 'hull',
  house: [[3.5, 1.9, 3, 0, 1.9, 0]], tower: [[4, 13, 4, 0, 13, 0]], shop: [[4, 2.1, 3, 0, 2.1, 0]], school: [[7, 2.2, 3.5, 0, 2.2, 0]], flats: [[6, 8, 4, 0, 8, 0]], office: [[5, 17, 5, 0, 17, 0]], market: [[5.5, 1.6, 3.5, 0, 1.6, 0]], factory: [[7, 2.6, 5, 0, 2.6, 0], [.8, 6, .8, 5, 6, -3]], hospital: [[7, 5, 4, 0, 5, 0]], station: [[8, 2.4, 3, 0, 2.4, 0]], hall: [[5, 3, 4, 0, 3, 0]], stadium: 'hull', fountain: [[2.6, .5, 2.6, 0, .5, 0]], solar: [[3, .9, 1.4, 0, .9, 0]], barn: 'hull', windmill: 'hull', castle: 'hull', lighthouse: 'hull', arch: [[.6, 2.5, .6, -3.6, 2.5, 0], [.6, 2.5, .6, 3.6, 2.5, 0]],
  lamp: [[.12, 2, .12, 0, 2, 0]], tree: [[.3, 1.5, .3, 0, 1.5, 0]], oak: [[.35, 1.5, .35, 0, 1.5, 0]], bench: 'hull', table: 'hull', tent: 'hull', whistle: [[.12, 1.5, .12, 0, 1.5, 0]], wheel: [[2.6, 1, 1.3, 0, 1, 0]], slide: 'hull', flag: [[.1, 2, .1, 0, 2, 0]],
}
/** These step out of the car's way. */
export const SOFT = ['person', 'dog', 'sheep', 'horse']
/** Loose pieces the car can knock about: where each one starts, and its half size. */
export const LOOSE: Record<string, { at: P3[]; half: P3; kind: 'ball' | 'box' | 'pin'; mass: number }> = {
  ball: { at: [[0, 1.3, 0]], half: [1.3, 1.3, 1.3], kind: 'ball', mass: .12 },
  blocks: { at: [4, 3, 2, 1].flatMap((n, y) => Array.from({ length: n }, (_, i): P3 => [(i - (n - 1) / 2) * 1.25, y * 1.2 + .6, 0])), half: [.6, .6, .6], kind: 'box', mass: .06 },
  skittles: { at: [1, 2, 3, 4].flatMap((n, r) => Array.from({ length: n }, (_, i): P3 => [(i - (n - 1) / 2) * 1.1, .8, 1.5 - r])), half: [.28, .8, .28], kind: 'pin', mass: .04 },
}
/** Parts that move by themselves, and how. */
export const MOVES: Record<string, (o: THREE.Object3D, t: number) => void> = {
  windmill: (o, t) => { o.position.set(0, 8.2, 2.7); o.rotation.z = t * .7 }, wheel: (o, t) => { o.position.set(0, 7.6, 0); o.rotation.z = t * .22 }, balloon: (o, t) => { o.position.set(Math.sin(t * .3) * .6, 5 + Math.sin(t * .5) * .8, 0) },
  kite: (o, t) => { o.rotation.set(Math.sin(t * .9) * .12, 0, Math.sin(t * .7) * .16) }, swing: (o, t) => { o.position.y = 2.7; o.rotation.x = Math.sin(t * 1.9) * .5 }, fire: (o, t) => { o.scale.set(1, .85 + Math.sin(t * 9) * .1 + Math.sin(t * 14.3) * .08, 1); o.position.y = .2 },
  lighthouse: (o, t) => { o.position.y = 12.9; o.rotation.y = t * .8 }, flag: (o, t) => { o.position.y = 4.6; o.rotation.y = Math.sin(t * 1.3) * .3 },
}
const legs = (g: Geo, x: number, z: number, h: number, w: number) => { for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(w, h, w, a * x, 0, b * z, C) }
const DRAW: Record<string, (g: Geo) => void> = {
  floor: g => { g.box(10, .12, 10, 0, 0, 0, C); for (const q of [-2.5, 0, 2.5]) g.box(.05, .02, 10, q, .12, 0, C).box(10, .02, .05, 0, .12, q, C) },
  deck: g => { g.box(10, .25, 10, 0, STOREY - .25, 0, C); for (const p of posts) g.box(.3, STOREY - .25, .3, p[3], 0, p[5], C); for (const q of [-2.5, 0, 2.5]) g.box(.05, .02, 10, q, STOREY, 0, C) },
  room: g => { g.box(10, .25, 10, 0, STOREY - .25, 0, C); for (const s of [-1, 1]) { g.box(.24, STOREY - .25, 10, s * 4.88, 0, 0, C); for (const z of [-2.6, 0, 2.6]) g.box(.3, 1.2, 1.5, s * 4.88, .9, z, C) } },
  roof: g => g.gable(10.8, 3.4, 10.8, 0, 0, 0, C),
  house: g => { g.box(7, 3.8, 6, 0, 0, 0, C).gable(7.8, 2.6, 7, 0, 3.8, 0, C).box(.9, 2.2, .9, 2.2, 5, -1, C).box(1.2, 2.3, .12, 0, 0, 3.02, C); for (const s of [1, -1]) for (const x of [-2.2, 2.2]) g.box(1.4, 1.3, .12, x, 1.2, s * 3.02, C).box(.05, 1.3, .16, x, 1.2, s * 3.04, C); g.box(2.2, .2, 1.2, 0, 0, 3.7, C) },
  shop: g => { g.box(8, 4.2, 6, 0, 0, 0, C).box(8.4, .3, 6.4, 0, 4.2, 0, C).box(3.2, 2.2, .12, -2, .6, 3.02, C).box(1.3, 2.6, .12, 2.4, 0, 3.02, C).box(6, .8, .2, 0, 3.3, 3.05, C); for (let i = 0; i < 6; i++) g.box(1.2, .06, 1.3, -3 + i * 1.2, 2.95, 3.6, C, { rx: .35 }) },
  tower: g => { g.box(8, 26, 8, 0, 0, 0, C).box(3, 2.4, 3, -1, 26, 0, C).box(2.6, 2.8, .2, 0, 0, 4.02, C); for (let i = 1; i <= 8; i++) g.box(8.5, .22, 8.5, 0, i * 3.2, 0, C); for (let i = -1; i <= 1; i++) for (const s of [1, -1]) g.box(.12, 22, .1, i * 2, 3.4, s * 4.03, C).box(.1, 22, .12, s * 4.03, 3.4, i * 2, C) },
  school: g => { g.box(14, 4.4, 7, 0, 0, 0, C).gable(14.6, 2.4, 7.8, 0, 4.4, 0, C).box(2.2, 3.4, 2.2, 0, 5.6, 0, C).cyl(1.8, 1.6, 0, 9, 0, C, { rt: 0, seg: 4 }).box(1.8, 2.6, .12, 0, 0, 3.52, C); for (const s of [1, -1]) for (const x of [-5.4, -3, 3, 5.4]) g.box(1.3, 1.9, .12, x, 1.3, s * 3.52, C) },
  barn: g => { g.box(9, 3.6, 7, 0, 0, 0, C).gable(9.6, 3.4, 8, 0, 3.6, 0, C).box(3.4, 3, .12, 0, 0, 3.52, C); for (const s of [-1, 1]) g.box(.12, 4.4, .06, 0, -.6, 3.6, C, { rz: s * .85 }) },
  windmill: g => g.cyl(2.8, 7.6, 0, 0, 0, C, { rt: .68, seg: 8 }).cyl(2.1, 1.8, 0, 7.6, 0, C, { rt: 0, seg: 8 }).box(1.2, 2.2, .3, 0, 0, 2.7, C).box(.3, .3, 1.4, 0, 8.05, 2, C),
  castle: g => { g.box(12, 5, 1, 0, 0, 5.5, C).box(12, 5, 1, 0, 0, -5.5, C).box(1, 5, 12, 5.5, 0, 0, C).box(1, 5, 12, -5.5, 0, 0, C).box(3, 3.6, .3, 0, 0, 6.02, C); for (const a of [-1, 1]) for (const b of [-1, 1]) { g.cyl(1.7, 7.4, a * 5.7, 0, b * 5.7, C, { seg: 8 }).cyl(2.1, 2.6, a * 5.7, 7.4, b * 5.7, C, { rt: 0, seg: 8 }) } for (let i = -2; i <= 2; i++) for (const s of [1, -1]) g.box(1, .8, 1, i * 2, 5, s * 5.5, C) },
  lighthouse: g => g.cyl(2.4, 12, 0, 0, 0, C, { rt: .62, seg: 10 }).cyl(2, .3, 0, 12, 0, C, { seg: 10 }).cyl(1.1, 1.7, 0, 12.3, 0, C, { seg: 8 }).cyl(1.5, 1.2, 0, 14, 0, C, { rt: 0, seg: 8 }).box(1.1, 2.2, .2, 0, 0, 2.35, C),
  arch: g => { for (const s of [-1, 1]) g.box(1.2, 5, 1.2, s * 3.6, 0, 0, C); g.box(9, 1.3, 1.5, 0, 5, 0, C).box(7, .7, 1.2, 0, 6.3, 0, C) },
  flats: g => { g.box(12, 16, 8, 0, 0, 0, C).box(3, 2, 3, 3, 16, 0, C).box(2, 2.4, .12, 0, 0, 4.02, C); for (let i = 1; i < 5; i++) { g.box(12.3, .16, 8.3, 0, i * 3.2, 0, C); for (const s of [1, -1]) for (const x of [-4, 4]) g.box(2.6, .9, 1, x, i * 3.2, s * 4.4, C) } },
  office: g => { g.box(10, 34, 10, 0, 0, 0, C).box(6, 5, 6, 0, 34, 0, C).box(.2, 7, .2, 0, 39, 0, C).box(3.4, 3, .2, 0, 0, 5.02, C); for (let i = -2; i <= 2; i++) for (const s of [1, -1]) g.box(.14, 30, .1, i * 2, 4, s * 5.03, C).box(.1, 30, .14, s * 5.03, 4, i * 2, C) },
  market: g => { g.gable(11.6, 2.2, 8, 0, 3.2, 0, C); for (const x of [-5.3, 0, 5.3]) for (const z of [-3.3, 3.3]) g.box(.3, 3.2, .3, x, 0, z, C); for (const x of [-3.4, 0, 3.4]) for (const z of [-1.8, 1.8]) g.box(2.4, .9, 1.2, x, 0, z, C) },
  factory: g => { g.box(14, 5, 10, 0, 0, 0, C); for (const x of [-4.7, 0, 4.7]) g.gable(4.6, 1.8, 10, x, 5, 0, C, { ry: 0 }); g.cyl(.9, 13, 5, 0, -3, C, { rt: .7, seg: 8 }).cyl(.9, 11, 2, 0, -3, C, { rt: .7, seg: 8 }).box(3.4, 3.4, .12, -3, 0, 5.02, C); for (const x of [1, 3.4, 5.6]) g.box(1.5, 1.4, .12, x, 1.8, 5.02, C) },
  hospital: g => { g.box(14, 10, 8, 0, 0, 0, C).box(4.4, 3, 2.4, 0, 0, 5, C).box(.7, 2.6, .16, 0, 6.6, 4.04, C).box(2.6, .7, .16, 0, 7.55, 4.04, C); for (const s of [1, -1]) for (const y of [1.4, 4.4, 7.4]) for (const x of [-5.4, -3.2, 3.2, 5.4]) g.box(1.3, 1.4, .12, x, y, s * 4.02, C) },
  station: g => { g.box(16, 4.2, 6, 0, 0, 0, C).gable(16.6, 2, 6.8, 0, 4.2, 0, C).box(2.6, 8.6, 2.6, 0, 0, 2, C).cyl(2, 1.6, 0, 8.6, 2, C, { rt: 0, seg: 4 }).cyl(.8, .12, 0, 7, 3.3, C, { rx: Math.PI / 2, seg: 10 }).box(1.4, 2.6, .12, 0, 0, 3.34, C); for (const x of [-6, -3.6, 3.6, 6]) g.box(1.4, 2.4, .12, x, 1, 3.02, C) },
  hall: g => { g.box(10, 5, 7, 0, 0, -.5, C).box(11, .5, 2.6, 0, 5, 3.2, C).gable(11, 1.8, 9.4, 0, 5.5, 0, C).box(10.4, .4, 3, 0, 0, 3.8, C); for (const x of [-4.4, -2.2, 2.2, 4.4]) g.cyl(.32, 4.6, x, .4, 4, C, { seg: 7 }); g.box(1.8, 3, .12, 0, .4, 3.02, C).cyl(1.5, 2.2, 0, 6.6, 0, C, { rt: .8, seg: 10 }) },
  stadium: g => { for (const [r, y, h] of [[9, 0, 2.4], [10.2, 2.4, 2], [11.4, 4.4, 2]]) for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; g.box(1.2, h, r * .32, Math.cos(a) * r * 1.2, y, Math.sin(a) * r * .85, C, { ry: -a }) } g.box(15, .04, 9, 0, 0, 0, C).box(.08, .05, 9, 0, 0, 0, C) },
  fountain: g => g.cyl(2.8, .7, 0, 0, 0, C, { seg: 12 }).cyl(.35, 1.8, 0, .7, 0, C, { seg: 8 }).cyl(.4, .35, 0, 2.3, 0, C, { rt: 3.4, seg: 10 }).cyl(.1, 1, 0, 2.6, 0, C, { seg: 5 }),
  solar: g => { for (const x of [-2, 0, 2]) { g.box(1.8, .1, 2.6, x, 1, 0, C, { rx: .5 }).box(.12, 1, .12, x, 0, 0, C); g.box(.04, .12, 2.6, x, 1.01, 0, C, { rx: .5 }) } },
  lamp: g => g.cyl(.22, .3, 0, 0, 0, C, { seg: 6 }).box(.12, 4.6, .12, 0, 0, 0, C).box(.1, .1, 1.5, 0, 4.5, .7, C).box(.34, .16, .7, 0, 4.36, 1.3, C),
  tree: g => { g.cyl(.24, 1.6, 0, 0, 0, C, { seg: 6 }); for (let i = 0; i < 3; i++) g.cyl(1.9 - i * .45, 2.3, 0, 1.4 + i * 1.35, 0, C, { rt: 0, seg: 7 }) },
  oak: g => g.cyl(.34, 2.2, 0, 0, 0, C, { seg: 6 }).cyl(1.3, 1.1, 0, 1.9, 0, C, { rt: 1.8, seg: 7 }).cyl(2.34, 1.2, 0, 3, 0, C, { rt: .9, seg: 7 }).cyl(2.1, 1.2, 0, 4.2, 0, C, { rt: .4, seg: 7 }),
  flowers: g => { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .35 + i * .15, h = .5 + i % 3 * .18; g.box(.04, h, .04, Math.cos(a) * r, 0, Math.sin(a) * r, C).cyl(.1, .16, Math.cos(a) * r, h, Math.sin(a) * r, C, { rt: 2, seg: 5 }) } },
  pond: g => { for (const [r, y] of [[5, .04], [3.6, .05], [1.9, .06]]) g.cyl(r, .01, 0, y, 0, C, { seg: 14, sz: .7 }); for (const x of [-4.4, 4.2]) for (let i = 0; i < 3; i++) g.box(.05, 1 + i * .2, .05, x + i * .2, 0, 1.4 - i * .3, C) },
  dog: g => { g.box(.8, .32, .3, 0, .4, 0, C).box(.34, .3, .28, .52, .62, 0, C).box(.2, .14, .16, .76, .64, 0, C).box(.3, .07, .07, -.5, .66, 0, C, { rz: -.6 }); legs(g, .3, .09, .4, .1) },
  sheep: g => { g.cyl(.42, .96, 0, .32, 0, C, { rt: .8, seg: 7, sz: .7 }).box(.32, .3, .24, .56, .82, 0, C); legs(g, .24, .14, .34, .1) },
  horse: g => { g.box(1.6, .62, .5, 0, 1, 0, C).box(.34, .95, .28, .84, 1.4, 0, C, { rz: -.45 }).box(.64, .28, .24, 1.28, 2.1, 0, C, { rz: -.35 }).box(.1, .8, .1, -.9, .8, 0, C, { rz: -.25 }); legs(g, .64, .16, 1, .14) },
  person: g => { body(g); for (const s of [-.12, .12]) g.box(.17, .84, .2, s, 0, 0, C) },
  bench: g => { g.box(2.2, .1, .6, 0, .45, 0, C).box(2.2, .6, .08, 0, .6, -.3, C, { rx: -.15 }); for (const s of [-.9, .9]) g.box(.1, .45, .5, s, 0, 0, C) },
  table: g => { g.box(2.4, .1, 1, 0, .8, 0, C); for (const s of [-1, 1]) g.box(2.4, .08, .4, 0, .45, s, C).box(.12, .8, 1.8, s * .8, 0, 0, C) },
  fire: g => { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; g.box(.4, .24, .34, Math.cos(a) * .9, 0, Math.sin(a) * .9, C, { ry: -a }) } for (const r of [0, 1, 2]) g.box(1.3, .15, .15, 0, .08, 0, C, { ry: r * 1.05 }) },
  tent: g => g.gable(4, 2.4, 3.6, 0, 0, 0, C, { ry: Math.PI / 2 }),
  swing: g => { for (const s of [-1.5, 1.5]) for (const q of [-1, 1]) g.beam([s, 0, q * .9], [s, 2.8, 0], .06, C); g.box(3.2, .12, .12, 0, 2.7, 0, C) },
  kite: g => { body(g); for (const s of [-.12, .12]) g.box(.17, .84, .2, s, 0, 0, C) },
  balloon: g => g.cyl(.3, .3, 0, 0, 0, C, { seg: 6 }).box(.03, 4, .03, 0, .3, 0, C),
  whistle: g => g.box(.16, 3, .16, 0, 0, 0, C).cyl(.26, .12, 0, 0, 0, C, { seg: 6 }).box(1.7, 1.1, .12, 0, 2.6, 0, C).cyl(.16, .1, -.35, 2.85, .1, C, { seg: 6, rt: 1 }).box(.05, .62, .05, -.2, 2.9, .1, C).box(.05, .62, .05, .36, 2.95, .1, C).box(.6, .09, .05, .08, 3.46, .1, C).cyl(.16, .1, .2, 2.9, .1, C, { seg: 6 }),
  wheel: g => { for (const z of [-1.2, 1.2]) for (const s of [-1, 1]) g.beam([s * 3.4, 0, z], [0, 7.6, z], .14, C); g.beam([0, 7.6, -1.5], [0, 7.6, 1.5], .2, C).box(6, .3, 3, 0, 0, 0, C) },
  slide: g => { g.box(1.2, .1, 1.2, -1.6, 2.2, 0, C).box(3.7, .1, .9, .5, 1.05, 0, C, { rz: -.64 }); for (const s of [-.5, .5]) g.box(.1, 2.9, .1, -2.1, 0, s, C).box(.1, 2.2, .1, -1.1, 0, s, C); for (let i = 1; i < 6; i++) g.box(.08, .08, 1, -2.1, i * .38, 0, C) },
  flag: g => g.box(.12, 6, .12, 0, 0, 0, C).cyl(.4, .2, 0, 0, 0, C, { seg: 6 }),
}
const octa = new THREE.OctahedronGeometry(1), OCTA = { p: octa.attributes.position.array as Float32Array, n: octa.attributes.normal.array as Float32Array }
const MOVING: Record<string, (g: Geo) => void> = {
  windmill: g => { g.box(.5, .5, .4, 0, -.25, 0, C); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); g.beam([0, 0, .1], [c * 5, s * 5, .1], .07, C); for (let j = 1; j <= 5; j++) g.beam([c * j, s * j, .1], [c * j - s * 1.1, s * j + c * 1.1, .1], .035, C); g.beam([c - s * 1.1, s + c * 1.1, .1], [c * 5 - s * 1.1, s * 5 + c * 1.1, .1], .035, C) } },
  wheel: g => { const n = 12; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; for (const z of [-.9, .9]) g.beam([Math.cos(a) * 6.2, Math.sin(a) * 6.2, z], [Math.cos(b) * 6.2, Math.sin(b) * 6.2, z], .07, C); g.beam([0, 0, 0], [Math.cos(a) * 6.2, Math.sin(a) * 6.2, .9], .035, C).beam([0, 0, 0], [Math.cos(a) * 6.2, Math.sin(a) * 6.2, -.9], .035, C); g.put(OCTA, Math.cos(a) * 6.2, Math.sin(a) * 6.2, 0, .62, .62, .62, C) } },
  balloon: g => { g.cyl(.7, 1.4, 0, 2, 0, C, { rt: 3.3, seg: 10 }).cyl(2.31, 1.6, 0, 3.4, 0, C, { rt: 1.08, seg: 10 }).cyl(2.5, 1.7, 0, 5, 0, C, { rt: .35, seg: 10 }).box(1.2, .8, 1.2, 0, 0, 0, C); for (const a of [-1, 1]) for (const b of [-1, 1]) g.beam([a * .55, .8, b * .55], [a * .5, 2, b * .5], .025, C) },
  kite: g => { g.beam([.35, 1.3, 0], [3, 8, 0], .015, C).put(OCTA, 3, 8, 0, .8, 1.2, .06, C, { rz: -.4 }); for (let i = 0; i < 4; i++) g.box(.3, .12, .04, 2.6 - i * .28, 6.6 - i * .42, 0, C, { rz: i }) },
  swing: g => { for (const s of [-.4, .4]) g.box(.04, 2.1, .04, s, -2.1, 0, C); g.box(.95, .08, .4, 0, -2.15, 0, C) },
  fire: g => g.cyl(.5, 1.5, 0, 0, 0, C, { rt: 0, seg: 5 }).cyl(.28, 1, .3, 0, .2, C, { rt: 0, seg: 5 }).cyl(.25, .9, -.28, 0, -.12, C, { rt: 0, seg: 5 }),
  lighthouse: g => { for (const s of [-1, 1]) for (const [y, z] of [[-.1, -.1], [.7, .1], [-1.2, -1.6], [1.4, 1.6]]) if (Math.abs(z) > 1) g.beam([0, .3, 0], [s * 16, .3 + y, z], .02, C) },
  flag: g => { for (let i = 0; i < 3; i++) g.box(.8, 1.2, .04, .5 + i * .78, 0, Math.sin(i * 1.4) * .12, C, { ry: i % 2 ? .3 : -.3 }) },
}
function body(g: Geo) { g.box(.44, .68, .26, 0, .82, 0, C).box(.12, .66, .15, -.3, .82, 0, C).box(.12, .66, .15, .3, .82, 0, C).cyl(.15, .3, 0, 1.55, 0, C, { seg: 6 }) }
/** Traffic for the lines you draw. They face +x. */
const TRAFFIC: Record<string, (g: Geo) => void> = {
  car: g => { g.box(3.6, .6, 1.6, 0, .35, 0, C).box(1.9, .55, 1.4, -.2, .95, 0, C); for (const x of [-1.1, 1.1]) for (const s of [-1, 1]) g.cyl(.34, .16, x, .34, s * .72 - .08, C, { rx: Math.PI / 2, seg: 8 }) },
  boat: g => { g.box(3, .5, 1.3, -.3, .05, 0, C).cyl(.65, .5, 1.2, .05, 0, C, { seg: 6 }).box(.08, 3, .08, .1, .5, 0, C).gable(.05, 2.3, 1.9, -.05, .9, .1, C) },
  engine: g => { g.box(4.2, .4, 1.7, 0, .5, 0, C).cyl(.65, 2.5, 1.9, 1.5, 0, C, { rz: Math.PI / 2, seg: 8 }).box(1.4, 1.9, 1.7, -1.3, .9, 0, C).cyl(.2, .8, 1.4, 2.1, 0, C, { seg: 6, rt: 1.4 }); for (const x of [-1.4, 0, 1.4]) for (const s of [-1, 1]) g.cyl(.4, .1, x, .4, s * .85 - .05, C, { rx: Math.PI / 2, seg: 8 }) },
  wagon: g => { g.box(3.8, 1.5, 1.7, 0, .6, 0, C).box(4, .15, 1.8, 0, 2.1, 0, C); for (const x of [-1.2, 0, 1.2]) for (const s of [-1, 1]) g.box(.7, .6, .08, x, 1.2, s * .86, C); for (const x of [-1.2, 1.2]) for (const s of [-1, 1]) g.cyl(.36, .1, x, .36, s * .85 - .05, C, { rx: Math.PI / 2, seg: 8 }) },
  post: g => g.box(.3, 1, .3, 0, 0, 0, C),
  walker: g => { const q = new Geo(); body(q); turned(g, q) }, leg: g => g.box(.2, .84, .17, 0, -.84, 0, C),
}
const turned = (g: Geo, q: Geo) => { for (let i = 0; i < q.p.length; i += 3) { g.p.push(q.p[i + 2], q.p[i + 1], -q.p[i]); g.n.push(0, 1, 0); g.c.push(1, 1, 1) } }
const bare = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const o = new THREE.BufferGeometry(); o.setAttribute('position', (g.index ? g.toNonIndexed() : g).attributes.position); return o }
export interface Drawn { geo: THREE.BufferGeometry; edges: THREE.BufferGeometry }
export interface Shape extends Drawn { moving?: Drawn; /** Everything in its first position, for the preview and the button. */ whole: Drawn; box: THREE.Box3 }
const cache = new Map<string, Shape>(), drawn = (geo: THREE.BufferGeometry, angle = 24): Drawn => ({ geo, edges: new THREE.EdgesGeometry(geo, angle) })
const from = (f: (g: Geo) => void) => { const g = new Geo(); f(g); return bare(g.geometry()) }
const loose = (k: string) => { const l = LOOSE[k], [x, y, z] = l.half; return bare(l.kind === 'ball' ? new THREE.IcosahedronGeometry(x, 1) : l.kind === 'pin' ? new THREE.CylinderGeometry(x * .5, x, y * 2, 7) : new THREE.BoxGeometry(x * 2, y * 2, z * 2)) }
export function shape(k: string): Shape {
  let s = cache.get(k); if (s) return s
  const l = LOOSE[k], base = l ? loose(k) : HULLS[k] ? mergeGeometries(HULLS[k].map(p => bare(new ConvexGeometry(p.map(q => new THREE.Vector3(...q)))))) : from(DRAW[k] ?? TRAFFIC[k]), round = k === 'ball' || k === 'hill' ? 5 : 24, d = drawn(base, round), mv = MOVING[k] && drawn(from(MOVING[k]))
  let whole = d; if (l) whole = drawn(mergeGeometries(l.at.map(p => base.clone().translate(...p))), round); else if (mv) { const o = new THREE.Object3D(); MOVES[k](o, 0); o.updateMatrix(); whole = drawn(mergeGeometries([base, mv.geo.clone().applyMatrix4(o.matrix)])) }
  base.computeBoundingBox(); if (l) whole.geo.computeBoundingBox(); cache.set(k, s = { ...d, moving: mv, whole, box: (l ? whole.geo : base).boundingBox! }); return s
}
/** Small pictures of the shapes for the buttons. */
export function pictures(kinds: string[], line: THREE.Material, fill: THREE.Material) {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200), out: Record<string, string> = {}; r.setSize(96, 72)
  for (const k of kinds) { const { geo, edges } = k === 'lighthouse' ? shape(k) : shape(k).whole, b = new THREE.Sphere(); geo.computeBoundingBox(); const box = geo.boundingBox!, size = box.getSize(new THREE.Vector3()); box.getCenter(b.center); const h = Math.max(size.y * .5 + (size.x + size.z) * .17, (size.x + size.z) * .28) * 1.08; Object.assign(cam, { left: -h * 4 / 3, right: h * 4 / 3, top: h, bottom: -h }); cam.updateProjectionMatrix(); cam.position.copy(b.center).add(new THREE.Vector3(45, 34, 62)); cam.lookAt(b.center); scene.clear(); scene.add(new THREE.Mesh(geo, fill), new THREE.LineSegments(edges, line)); r.render(scene, cam); out[k] = r.domElement.toDataURL() }
  r.dispose(); r.forceContextLoss(); return out
}
