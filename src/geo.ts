import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { noise } from './util.ts'
// A small modelling kit: coloured primitives are baked into one vertex-coloured geometry.
type Tpl = { p: Float32Array; n: Float32Array }
const cache = new Map<string, Tpl>()
function tpl(key: string, make: () => THREE.BufferGeometry, smooth = false): Tpl {
  let t = cache.get(key)
  if (!t) {
    let g = make(); if (g.index) g = g.toNonIndexed()
    if (!smooth) g.computeVertexNormals()
    cache.set(key, t = { p: g.attributes.position.array as Float32Array, n: g.attributes.normal.array as Float32Array })
  }
  return t
}
const cols = new Map<string, THREE.Color>()
export const col = (c: string) => { let k = cols.get(c); if (!k) cols.set(c, k = new THREE.Color(c)); return k }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), NM = new THREE.Matrix3()
export interface Opt { rx?: number; ry?: number; rz?: number; rt?: number; seg?: number; flat?: boolean; sy?: number; sz?: number }

/** Rounds a shape's shading by sharing its vertices. */
export function weld(g: THREE.BufferGeometry) { for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); const m = mergeVertices(g, 1e-3); m.computeVertexNormals(); return m }
/** A boulder: a ball pushed about by noise, with a few flattened faces. */
function boulder(i: number) {
  const g = new THREE.IcosahedronGeometry(1, 6), p = g.attributes.position, v = new THREE.Vector3(), cut = [0, 1, 2, 3, 4].map(k => new THREE.Vector3(Math.sin(k * 2.4 + i * 1.7), Math.cos(k * 1.9 + i) * .7, Math.cos(k * 2.4 + i * 2.3)).normalize())
  for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); let r = .82 + .34 * noise(v.x * 1.4 + i * 7 + v.y, v.z * 1.4 - v.y * .8) + .1 * noise(v.x * 4 + i, v.z * 4 + v.y * 4); for (const c of cut) { const d = v.dot(c); if (d > .72) r = Math.min(r, .74 / d) } v.multiplyScalar(r); p.setXYZ(k, v.x, v.y, v.z) }
  return weld(g)
}
export class Geo {
  /** Rounded corners and smooth curves instead of flat facets. */
  fine = false
  p: number[] = []; n: number[] = []; c: number[] = []; r: number[] = []; s: number[] = []
  base = new THREE.Matrix4()
  put(t: Tpl, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, o: Opt = {}) {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), S.set(sx, sy, sz)).premultiply(this.base)
    NM.getNormalMatrix(M)
    const c = col(color), j = 0.96 + Math.random() * 0.08
    for (let i = 0; i < t.p.length; i += 3) {
      const ty = t.p[i + 1]
      V.set(t.p[i], ty, t.p[i + 2]).applyMatrix4(M); this.p.push(V.x, V.y, V.z)
      V.set(t.n[i], t.n[i + 1], t.n[i + 2]).applyMatrix3(NM).normalize(); this.n.push(V.x, V.y, V.z)
      const k = o.flat ? 1 : j * (0.8 + 0.2 * Math.min(1, Math.max(0, ty))); this.c.push(c.r * k, c.g * k, c.b * k)
    }
    return this
  }
  /** Box, w × h × d, standing on y. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: string, o?: Opt) { 
    if (this.fine && !o?.flat) { const q = [w, h, d].map(n => +n.toFixed(2)), r = Math.min(.1, Math.min(...q) * .22); if (r > .012) return this.put(tpl('r' + q, () => new RoundedBoxGeometry(q[0], q[1], q[2], 1, r).translate(0, q[1] / 2, 0), true), x, y, z, 1, 1, 1, c, o) }
    return this.put(tpl('box', () => new THREE.BoxGeometry().translate(0, .5, 0)), x, y, z, w, h, d, c, o) }
  /** Cylinder, cone (rt 0) or square frustum (seg 4), standing on y. */
  cyl(r: number, h: number, x: number, y: number, z: number, c: string, o: Opt = {}) {
    const rt = o.rt ?? 1, seg = o.seg ?? 9
    if (this.fine && seg !== 4) return this.put(tpl(`s${rt}|${seg}`, () => new THREE.CylinderGeometry(rt, 1, 1, seg < 6 ? 8 : 18, 1).translate(0, .5, 0), true), x, y, z, r, h, r * (o.sz ?? 1), c, o)
    return this.put(tpl(`c${rt}|${seg}`, () => new THREE.CylinderGeometry(rt, 1, 1, seg, 1).rotateY(seg === 4 ? Math.PI / 4 : 0).translate(0, .5, 0)), x, y, z, r, h, r * (o.sz ?? 1), c, o)
  }
  ball(r: number, x: number, y: number, z: number, c: string, o: Opt = {}) { if (this.fine) return this.put(tpl('sball', () => new THREE.SphereGeometry(1, 18, 12), true), x, y, z, r, r * (o.sy ?? 1), r * (o.sz ?? 1), c, o); return this.put(tpl('ball', () => new THREE.IcosahedronGeometry(1, 1)), x, y, z, r, r * (o.sy ?? 1), r * (o.sz ?? 1), c, o) }
  rock(r: number, x: number, y: number, z: number, c: string, o: Opt = {}) { const i = Math.random() * 5 | 0; return this.put(tpl('rock' + i, () => boulder(i), true), x, y, z, r * 1.12, r * 1.12 * (o.sy ?? 1), r * 1.12 * (o.sz ?? 1), c, o) }
  /** Something thrown on a wheel or woven round: [radius, height] from the bottom up. */
  lathe(prof: [number, number][], x: number, y: number, z: number, c: string, o?: Opt) { return this.put(tpl('l' + prof, () => new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(...p)), 24), true), x, y, z, 1, 1, o?.sz ?? 1, c, o) }
  /** Window glass facing +z, standing on y. kind: 0 an old house, 1 a home, 2 an office or shop. */
  pane(w: number, h: number, x: number, y: number, z: number, c: string, kind: number, ry = 0) {
    const s = Math.random() * 97 // each window gets its own room
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { this.r.push(u * w, v * h, w, h); this.s.push(s, kind) }
    return this.put(tpl('pane', () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); return g }), x, y, z, w, h, 1, c, { ry, flat: true })
  }
  /** Gable roof; the ridge runs along x. */
  gable(w: number, h: number, d: number, x: number, y: number, z: number, c: string, o?: Opt) {
    return this.put(tpl('gable', () => { const s = new THREE.Shape([new THREE.Vector2(-.5, 0), new THREE.Vector2(.5, 0), new THREE.Vector2(0, 1)]); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5).rotateY(Math.PI / 2) }), x, y, z, w, h, d, c, o)
  }
  /** Upright disc facing +x: wheels, clock faces. */
  disc(r: number, t: number, x: number, y: number, z: number, c: string, o: Opt = {}) { return this.put(tpl('disc' + (o.seg ?? 14), () => new THREE.CylinderGeometry(1, 1, 1, o.seg ?? 14).rotateZ(Math.PI / 2)), x, y, z, t, r, r, c, o) }
  /** A beam between two points. */
  beam(a: [number, number, number], b: [number, number, number], r: number, c: string, rt = 1) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
    return this.cyl(r, len, a[0], a[1], a[2], c, { rx: e.x, ry: e.y, rz: e.z, seg: 5, rt })
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    if (this.r.length) { g.setAttribute('room', new THREE.Float32BufferAttribute(this.r, 4)); g.setAttribute('seed', new THREE.Float32BufferAttribute(this.s, 2)) }
    return g
  }
}
export const lambert = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }) // named for what it used to be; everything shares it
