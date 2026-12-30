import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import { Geo, lambert, type Opt } from './geo.ts'
import type { Terrain } from './terrain.ts'
import { rng, noise, type V2 } from './util.ts'
import { surface } from './real.ts'
import { weld } from './geo.ts'
import { courses, rooms } from './facade.ts'

export interface Glow { x: number; y: number; z: number; c: string; i: number; r: number; fire?: boolean }
export interface PropDef { kind: string; x: number; y: number; z: number; ry: number }
export interface Barrier { x: number; y: number; z: number; ry: number; w: number; open: boolean; t: number; c: string; auto?: () => boolean; near?: (dt: number, d: number) => void; node?: THREE.Object3D; body?: RAPIER.RigidBody }
type Kind = 'solid' | 'window' | 'lit' | 'rock' | 'bark' | 'hide' | 'brick' | 'mud' | 'block' | 'slate' | 'panel' | 'room' | 'metal' | 'plaster'
/** On a realistic island, what each painted colour is made of, and its natural colour. */
const MADE: Record<string, [Kind, string]> = {
  '#c9785a': ['rock', '#b98d6c'], '#b8694f': ['rock', '#a87b5c'], '#d38a66': ['rock', '#c79c78'], '#b0705a': ['rock', '#a88062'], '#a5654f': ['rock', '#96705a'], '#9a8b97': ['rock', '#a39382'], '#7d7488': ['rock', '#8a8076'], '#8d7f8f': ['rock', '#8f857a'], '#5b5468': ['rock', '#5e5852'],
  '#7a5230': ['bark', '#a5825c'], '#5a3626': ['bark', '#5c4634'], '#7a5a48': ['bark', '#7a6048'],
  '#7a4c34': ['bark', '#8a6a4e'], '#8a5a3c': ['bark', '#96714f'], '#6a4630': ['bark', '#6e5440'], '#a86d42': ['bark', '#a07a55'], '#5a4048': ['bark', '#5c4a42'],
  '#dccbb0': ['rock', '#d2c4aa'], '#e6d8c0': ['rock', '#dccfb6'], '#c4a988': ['rock', '#b9a284'], '#c9b7a4': ['rock', '#c2b49f'], '#8f8690': ['rock', '#8f8a84'], '#9a8c84': ['rock', '#978c80'], '#e2bd80': ['block', '#d3b583'], '#f0cf96': ['block', '#dcc093'], '#d9ab6e': ['block', '#cba673'], '#e8c284': ['block', '#d6b581'], '#f3dcb2': ['block', '#e2cfa9'],
  '#c8674a': ['brick', '#a9654a'], '#d98464': ['brick', '#b87355'], '#a8513a': ['brick', '#8f4e39'], '#a06a58': ['brick', '#96503f'], '#8f5c50': ['brick', '#84473a'], '#ad7862': ['brick', '#a35f49'], '#865448': ['brick', '#743d33'], '#4c4658': ['slate', '#565a66'], '#cb8d55': ['mud', '#b98f63'], '#dfa66c': ['mud', '#c39a6e'],
  '#a5683c': ['hide', '#9a6f49'], '#c99a66': ['hide', '#bd9a70'], '#a5714e': ['hide', '#a37d58'], '#96603f': ['hide', '#8d6a4c'], '#7a4a38': ['hide', '#5f4030'], '#5e372c': ['hide', '#4d3428'], '#9a7050': ['hide', '#96775a'], '#7d5a40': ['hide', '#7b5f47'], '#f1e3cc': ['hide', '#d9ccb2'], '#e2d0b4': ['hide', '#cdbc9d'],
}
type O = Opt & { s?: boolean; k?: Kind }

/** Places coloured primitives on an island, in island-local metres. */
export class Kit {
  chunks = new Map<string, Geo>(); glows: Glow[] = []; fires: V2[] = []; smoke: { x: number; y: number; z: number; r: number; c: string }[] = []
  props: PropDef[] = []; cars: { x: number; y: number; z: number; r: number }[] = []; trees: { t: string; x: number; z: number; s: number; r: number; y?: number }[] = []; barriers: Barrier[] = []
  solids: { x: number; y: number; z: number; hx: number; hy: number; hz: number; q: THREE.Quaternion }[] = []
  R = rng(3); ox = 0; oy = 0; oz = 0; rot = 0; private m = new THREE.Matrix4()
  constructor(public t: Terrain, public fine = false) {}
  /** Moves the origin for the calls that follow; y defaults to the ground. */
  at(x: number, z: number, rot = 0, y?: number) { this.ox = x; this.oz = z; this.oy = y ?? this.t.at(x, z); this.rot = rot; this.m.makeRotationY(rot).setPosition(x, this.oy, z); return this }
  world(x: number, z: number): V2 { const c = Math.cos(this.rot), s = Math.sin(this.rot); return [this.ox + x * c + z * s, this.oz - x * s + z * c] }
  private tint = ''
  private g(k: Kind = 'solid', c = '') {
    this.tint = c; if (this.fine && k === 'solid' && MADE[c]) [k, this.tint] = MADE[c]
    const key = `${k}|${Math.floor(this.ox / 60)}|${Math.floor(this.oz / 60)}`
    let g = this.chunks.get(key); if (!g) { this.chunks.set(key, g = new Geo()); g.fine = this.fine }
    g.base.copy(this.m); return g
  }
  solid(w: number, h: number, d: number, x: number, y: number, z: number, o?: O) {
    const p = new THREE.Vector3(0, h / 2, 0).applyEuler(new THREE.Euler(o?.rx ?? 0, o?.ry ?? 0, o?.rz ?? 0, 'YXZ')).add(new THREE.Vector3(x, y, z)).applyMatrix4(this.m)
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rot).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(o?.rx ?? 0, o?.ry ?? 0, o?.rz ?? 0, 'YXZ')))
    this.solids.push({ x: p.x, y: p.y, z: p.z, hx: w / 2, hy: h / 2, hz: d / 2, q })
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: string, o?: O) { this.g(o?.k, c).box(w, h, d, x, y, z, this.tint || c, o); if (o?.s) this.solid(w, h, d, x, y, z, o); return this }
  cyl(r: number, h: number, x: number, y: number, z: number, c: string, o?: O) { this.g(o?.k, c).cyl(r, h, x, y, z, this.tint || c, o); if (o?.s) this.solid(r * 1.6, h, r * 1.6, x, y, z, o); return this }
  ball(r: number, x: number, y: number, z: number, c: string, o?: O) { const g = this.g(o?.k, c); this.fine && MADE[c]?.[0] === 'rock' ? g.rock(r, x, y, z, this.tint, o) : g.ball(r, x, y, z, this.tint || c, o); if (o?.s) this.solid(r * 1.5, r * 1.6 * (o.sy ?? 1), r * 1.5, x, y - r * .8 * (o.sy ?? 1), z); return this }
  gable(w: number, h: number, d: number, x: number, y: number, z: number, c: string, o?: O) { this.g(o?.k, c).gable(w, h, d, x, y, z, this.tint || c, o); if (o?.s) this.solid(w, h * .6, d * .5, x, y, z); return this }
  lathe(prof: [number, number][], x: number, y: number, z: number, c: string, o?: O) { this.g(o?.k, c).lathe(prof, x, y, z, this.tint || c, o); return this }
  pane(w: number, h: number, x: number, y: number, z: number, kind = 1, c = '#8fa6b8', ry = 0) { this.g('room').pane(w, h, x, y, z, c, kind, ry); return this }
  /** Calls f once for each wall of a w × d block, with the origin at the foot of that wall and +z pointing out. */
  walls(w: number, d: number, f: (len: number, side: number) => void) {
    const { ox, oz, oy, rot } = this
    for (let i = 0; i < 4; i++) { const a = rot + i * Math.PI / 2, q = (i % 2 ? w : d) / 2; this.at(ox + Math.sin(a) * q, oz + Math.cos(a) * q, a, oy); f(i % 2 ? d : w, i) }
    return this.at(ox, oz, rot, oy)
  }
  /** Plain square-edged trim, cheap enough to use by the thousand. */
  trim(w: number, h: number, d: number, x: number, y: number, z: number, c: string, o?: O) { return this.box(w, h, d, x, y, z, c, { flat: true, ...o }) }
  /** A window set back in the wall it stands on: glass, frame, bars, sill and head. bars is panes across and up. */
  opening(x: number, y: number, w: number, h: number, o: { kind?: number; frame?: string; trim?: string; bars?: [number, number]; deep?: number; sill?: boolean; glass?: string } = {}) {
    const f = o.frame ?? '#e9e4da', e = o.deep ?? .13, [a, b] = o.bars ?? [2, 2]
    this.pane(w, h, x, y, .02, o.kind ?? 1, o.glass)
    this.trim(.09, h, e, x - w / 2, y, e / 2, f).trim(.09, h, e, x + w / 2, y, e / 2, f).trim(w, .09, e, x, y + h - .05, e / 2, f).trim(w, .08, e, x, y, e / 2, f)
    for (let i = 1; i < a; i++) this.trim(.045, h, .06, x - w / 2 + i * w / a, y, .05, f)
    for (let i = 1; i < b; i++) this.trim(w, .055, .07, x, y + i * h / b, .055, f)
    if (o.trim) { this.trim(w + .42, .26, e + .05, x, y + h, (e + .05) / 2, o.trim); if (o.sill !== false) this.trim(w + .34, .12, e + .14, x, y - .12, (e + .14) / 2, o.trim) }
    return this
  }
  /** A weathered block of rock in bands; face keeps the front flat enough to paint on. */
  cliff(w: number, h: number, d: number, x: number, y: number, z: number, cs: string[], o?: O & { face?: boolean }) {
    const b = new THREE.BoxGeometry(w, h, d, Math.ceil(w / (this.fine ? .55 : 2.2)), Math.ceil(h / (this.fine ? .5 : 1.5)), Math.ceil(d / (this.fine ? .55 : 2.2))), p = b.attributes.position, sx = this.ox + x, sz = this.oz + z
    for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), n = noise(X * .32 + sx + Y * .7, Z * .32 + sz - Y * .5) - .45, t = Y / h + .5, k = 1 - t * t * .16; p.setXYZ(i, (X + Math.sign(X) * n * 1.6 * Math.min(1, Math.abs(X) * 2 / w + .2)) * k, Y + (t > .98 ? n * 2.4 : 0), o?.face && Z > d / 2 - .01 ? Z : (Z + Math.sign(Z) * n * 1.8) * k) }
    if (this.fine) {
      // worn ledges and cracks, then rounded shading
      for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), a = X * .8 + sx, e = Z * .8 + sz, flat = o?.face && Z > d / 2 - .7, n = noise(a + Y * .5, e - Y * .9) - .5, ledge = Math.sin(Y * 2.1 + noise(a * .3, e * .3) * 5) * .16, l = Math.hypot(X / w, Z / d) + .001; const q = (n * .9 + ledge) * (flat ? 0 : 1); p.setXYZ(i, X + X / w / l * q, Y + (Y > h / 2 - .6 ? n * 1.5 : 0), Z + Z / d / l * q) }
      const g = weld(b).toNonIndexed(); this.g('solid', cs[1]).put({ p: g.attributes.position.array as Float32Array, n: g.attributes.normal.array as Float32Array }, x, y + h / 2, z, 1, 1, 1, this.tint, { ...o, flat: true }); this.solid(w * .96, h, d * .96, x, y, z, o); return this
    }
    const g = b.toNonIndexed(); g.computeVertexNormals(); const P = g.attributes.position.array, N = g.attributes.normal.array, L = cs.map(() => ({ p: [] as number[], n: [] as number[] }))
    for (let i = 0; i < P.length; i += 9) { const l = L[Math.floor((P[i + 1] + P[i + 4] + P[i + 7]) / 3 / 1.7 + 40) % cs.length]; for (let j = 0; j < 9; j++) { l.p.push(P[i + j]); l.n.push(N[i + j]) } }
    L.forEach((l, i) => l.p.length && this.g().put({ p: new Float32Array(l.p), n: new Float32Array(l.n) }, x, y + h / 2, z, 1, 1, 1, cs[i], o)); this.solid(w * .96, h, d * .96, x, y, z, o); return this
  }
  /** Hides stretched over bent poles, with a way in facing +x. */
  dome(r: number, c: string) {
    const g = new THREE.SphereGeometry(1, 40, 16, .36, Math.PI * 2 - .72, 0, Math.PI / 2), p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), a = Math.atan2(Z, X), sag = 1 + .03 * Math.cos(a * 11) * (1 - Y) + .05 * (noise(a * 2 + this.ox, Y * 3) - .5); p.setXYZ(i, X * r * sag * (1 - Y * Y * .08), Y * r * 1.08, Z * r * sag * (1 - Y * Y * .08)) }
    const cap = weld(g.toNonIndexed()).toNonIndexed(); g.computeVertexNormals()
    this.g('hide').put({ p: cap.attributes.position.array as Float32Array, n: cap.attributes.normal.array as Float32Array }, 0, 0, 0, 1, 1, 1, c, { ry: Math.PI, flat: true })
    this.g().ball(r * .93, 0, 0, 0, '#17100c', { sy: 1.02, flat: true })
    for (let i = 0; i < 11; i++) { const a = .42 + i / 10 * (Math.PI * 2 - .84); let q: [number, number, number] | null = null; for (let k = 0; k <= 5; k++) { const e = k / 5 * 1.5, n: [number, number, number] = [Math.cos(a) * Math.cos(e) * r * 1.05, Math.sin(e) * r * 1.13, Math.sin(a) * Math.cos(e) * r * 1.05]; if (q) this.beam(q, n, .045, '#7a5230'); q = n } }
    for (const s of [1, -1]) this.beam([r * .92, 0, s * r * .36], [r * .74, r * .8, s * r * .2], .06, '#7a5230')
    this.solid(r * 1.5, r * 1.6, r * 1.5, 0, 0, 0); return this
  }
  disc(r: number, t: number, x: number, y: number, z: number, c: string, o?: O) { this.g(o?.k).disc(r, t, x, y, z, c, o); return this }
  beam(a: [number, number, number], b: [number, number, number], r: number, c: string) { this.g('solid', c).beam(a, b, r, this.tint || c); return this }
  glow(x: number, y: number, z: number, c = '#ffb45e', i = 30, r = 16, fire = false) { const p = this.world(x, z); this.glows.push({ x: p[0], y: this.oy + y, z: p[1], c, i, r, fire }); return this }
  prop(kind: string, x: number, z: number, y = 0) { const p = this.world(x, z); this.props.push({ kind, x: p[0], y: this.t.at(p[0], p[1]) + y, z: p[1], ry: this.R() * 6 }); return this }
  tree(t: string, x: number, z: number, s = 1) { this.trees.push({ t, x, z, s, r: this.R() * 6 }); return this }
  puff(x: number, y: number, z: number, r: number, c: string) { const p = this.world(x, z); this.smoke.push({ x: p[0], y: this.oy + y, z: p[1], r, c }); return this }
  barrier(x: number, z: number, w: number, c: string, auto?: () => boolean) { const p = this.world(x, z), b: Barrier = { x: p[0], y: this.t.at(p[0], p[1]), z: p[1], ry: this.rot, w, open: false, t: 0, c, auto }; this.barriers.push(b); return b }

  // ---- shared set pieces ----
  campfire(big = 1) {
    this.solid(1.1 * big, .7, 1.1 * big, 0, 0, 0); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; this.ball(.24 * big, Math.cos(a) * .95 * big, .08, Math.sin(a) * .95 * big, '#8d7f8f', { sy: .7 }) }
    for (let i = 0; i < 5; i++) { const a = i * 1.26; this.beam([Math.cos(a) * .7 * big, .05, Math.sin(a) * .7 * big], [-Math.cos(a) * .1, .6 * big, -Math.sin(a) * .1], .09 * big, '#5a3626') }
    this.fires.push([this.ox, this.oz]); return this.glow(0, 1.4, 0, '#ff8f3d', 70 * big, 24, true)
  }
  rock(x: number, z: number, r: number, c = '#9a8b97', y = 0) { return this.ball(r, x, y + r * .25, z, c, { sy: .62 + this.R() * .3, sz: .8 + this.R() * .4, ry: this.R() * 6, s: r > .8 }) }
  fence(pts: V2[], c = '#8a5a3c', h = .9, gap = 2.2) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / gap)), r = Math.atan2(-(b[1] - a[1]), b[0] - a[0])
      this.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, r)
      for (let k = 0; k <= n; k++) this.box(.16, h * 1.15, .16, -l / 2 + k * l / n, 0, 0, c)
      this.box(l, .12, .07, 0, h * .85, 0, c).box(l, .12, .07, 0, h * .45, 0, c); this.solid(l, h, .2, 0, 0, 0)
    } return this
  }
  wall(pts: V2[], h: number, th: number, c: string, top?: string) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), r = Math.atan2(-(b[1] - a[1]), b[0] - a[0])
      this.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, r).box(l + th, h, th, 0, -.4, 0, c, { s: true })
      if (top) for (let k = -l / 2 + .8; k < l / 2; k += 2) this.box(1, .7, th + .1, k, h - .4, 0, top)
    } return this
  }
  /** A brick or plastered house: sash windows with stone heads and sills, a panelled door, gutters, and pots on the chimney. */
  house(w: number, d: number, h: number, wall: string, roof: string, o: { rh?: number; chimney?: boolean; rows?: number; cols?: number; door?: string } = {}) {
    const st = '#cdc3b0', rh = o.rh ?? h * .5, rows = o.rows ?? Math.max(1, Math.round(h / 2.8)), cols = o.cols ?? Math.max(1, Math.round(w / 2.4)), F = h / rows, dr = '#33302e', k: Kind = wall in MADE ? 'solid' : 'plaster', tile: Kind = roof in MADE ? 'solid' : 'slate'
    this.box(w, h + .3, d, 0, -.3, 0, wall, { s: true, k }).trim(w + .12, .55, d + .12, 0, -.3, 0, '#a39a8a', { k: 'block' }).gable(w + .06, rh, d + .8, 0, h, 0, roof, { s: true, k: tile }).trim(w + .1, .12, .22, 0, h + rh - .07, 0, '#4a4c52')
    const at = cols % 2 ? 0 : -w / cols / 2
    this.walls(w, d, (len, s) => {
      if (s % 2) { if (h > 4) this.opening(0, h * .62, .8, 1.2, { trim: st }); return }
      this.trim(len, .12, .2, 0, h - .08, .34, dr).trim(.09, h, .09, len / 2 - .12, 0, .1, dr).trim(len + .02, .16, .1, 0, h - .34, .03, st); if (rows > 1) this.trim(len + .02, .14, .07, 0, F + .15, .02, st)
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = (c + .5) / cols * len - len / 2; if (!r && Math.abs(x - at) < .1) { const D = o.door ?? '#4a2f2a'; this.trim(1, 2.05, .1, x, 0, .02, D); for (const a of [-.23, .23]) for (const b of [.2, 1.05]) this.trim(.32, .72, .04, x + a, b, .08, D); this.pane(1, .4, x, 2.1, .04, 1).trim(.16, 2.65, .2, x - .6, 0, .06, st).trim(.16, 2.65, .2, x + .6, 0, .06, st).trim(1.6, .24, .28, x, 2.55, .08, st).trim(1.5, .18, .55, x, -.05, .3, st).ball(.05, x + .36, 1, .1, '#c9a24a') } else this.opening(x, (r ? F * r + .75 : .95), Math.min(1.05, len / cols * .5), Math.min(1.55, F - 1.35), { trim: st }) }
    })
    if (o.chimney !== false) { const x = w * .5 - .5, y = h + rh * .5; this.box(.95, rh * .5 + 1.3, .75, x, y, 0, '#8f5c50').trim(1.12, .16, .92, x, y + rh * .5 + 1.15, 0, st); for (const a of [-.28, 0, .28]) this.cyl(.12, .5, x + a, y + rh * .5 + 1.3, 0, '#b0694a', { rt: .8 }); this.puff(x, y + rh * .5 + 2.2, 0, .5, '#8d8492') }
    return this
  }
  boulders(cx: number, cz: number, rad: number, n: number, c = '#9a8b97', s = 1) { for (let i = 0; i < n; i++) { const a = this.R() * 6.28, d = rad * (.6 + this.R() * .5), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; this.at(x, z).rock(0, 0, (.3 + this.R() * .9) * s, c) } return this }

  finish(R: typeof RAPIER, world: RAPIER.World, cx: number, cz: number, mats: Record<Kind, THREE.Material>) {
    const g = new THREE.Group(); g.position.set(cx, 0, cz)
    for (const [k, geo] of this.chunks) {
      const kind = k.split('|')[0] as Kind, m = new THREE.Mesh(geo.geometry(), mats[kind])
      if (kind !== 'window' && kind !== 'lit' && kind !== 'room') m.castShadow = m.receiveShadow = true
      g.add(m)
    }
    for (const s of this.solids) world.createCollider(R.ColliderDesc.cuboid(s.hx, s.hy, s.hz).setTranslation(s.x + cx, s.y, s.z + cz).setRotation(s.q).setFriction(.3))
    for (const b of this.barriers) {
      const e = new Geo(); for (let i = 0; i < 6; i++) e.box(b.w / 6, .28, .2, -b.w / 2 + (i + .5) * b.w / 6, .9, 0, i % 2 ? '#fff4e2' : b.c)
      const node = new THREE.Group(), arm = new THREE.Mesh(e.geometry(), mats.solid); arm.position.x = b.w / 2; arm.castShadow = true
      node.add(arm); node.position.set(b.x - Math.cos(b.ry) * b.w / 2, b.y, b.z + Math.sin(b.ry) * b.w / 2); node.rotation.y = b.ry; g.add(node); b.node = node
      b.body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(b.x + cx, b.y + 1, b.z + cz).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.ry)))
      world.createCollider(R.ColliderDesc.cuboid(b.w / 2, 1.4, .15), b.body)
    }
    return g
  }
}
export function kitMaterials() { return { rock: surface('rock', .13, .9, .9), bark: surface('bark', .9, .8, .8), hide: surface('dry', .55, .5, .35, .85), solid: lambert(), window: new THREE.MeshBasicMaterial({ vertexColors: true }), lit: new THREE.MeshBasicMaterial({ vertexColors: true }),
  brick: courses(.34, .12, { joint: .016, tone: 1.45, vary: .5, wear: .3 }), mud: courses(.62, .2, { joint: .03, tone: .84, vary: .16, wear: .45, rough: .98 }), block: courses(1.25, .62, { joint: .03, tone: .62, vary: .2, wear: .32 }),
  slate: courses(.4, .3, { joint: .02, tone: .5, vary: .35, wear: .25, lap: .6, rough: .62 }), panel: courses(3, 1.65, { joint: .035, tone: .6, vary: .05, bond: 0, wear: .1, rough: .5 }), plaster: courses(9, 9, { joint: 0, tone: 1, vary: 0, wear: .16, rough: .95 }), metal: courses(9, 9, { joint: 0, tone: 1, vary: 0, wear: .06, rough: .32, metal: .75 }), room: rooms() } }
