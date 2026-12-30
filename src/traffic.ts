import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Geo, lambert } from './geo.ts'
import { Track, rng, clamp } from './util.ts'
import type { Terrain } from './terrain.ts'

export type VKind = 'cart' | 'loco' | 'wagon' | 'hatch' | 'van' | 'pod' | 'truck0' | 'truck1' | 'truck2' | 'truck3'
const SPEC: Record<string, { len: number; wid: number; h: number }> = { cart: { len: 4.6, wid: 1.7, h: 2 }, loco: { len: 6, wid: 2.2, h: 3 }, wagon: { len: 5, wid: 2.2, h: 2.2 }, hatch: { len: 3.4, wid: 1.6, h: 1.4 }, van: { len: 4.4, wid: 1.8, h: 2.3 }, pod: { len: 3, wid: 1.6, h: 1.6 }, truck: { len: 3.2, wid: 1.9, h: 1.8 } }
const wheels = (g: Geo, xs: number[], z: number, r: number, c = '#2d2434') => { for (const x of xs) for (const s of [1, -1]) g.cyl(r, .22, x, r, s * z - .11 * 0, c, { rx: Math.PI / 2, seg: 12 }) }
function model(k: VKind) {
  const g = new Geo(), w = '#ffffff'
  if (k === 'cart') { // horse in front
    g.box(2, .5, 1.3, -1.1, .75, 0, '#8a5a3c').box(1.8, .5, 1.1, -1.1, 1.2, 0, '#4a3f48'); wheels(g, [-1.7, -.5], .75, .5, '#5a3626')
    g.box(1.3, .55, .5, 1.4, .8, 0, '#7a4a34').box(.35, .7, .3, 2.05, 1.15, 0, '#7a4a34', { rz: -.5 }).box(.5, .26, .24, 2.5, 1.62, 0, '#7a4a34'); for (const x of [.95, 1.85]) for (const s of [.16, -.16]) g.box(.14, .85, .14, x, 0, s, '#5a3626')
    g.box(1.8, .07, .07, .5, .95, .4, '#5a3626').box(1.8, .07, .07, .5, .95, -.4, '#5a3626')
  } else if (k === 'loco') {
    g.box(5.4, .3, 1.9, 0, .7, 0, '#2d2434').cyl(.75, 3.4, 2.4, 1.75, 0, '#3d6b52', { rz: Math.PI / 2, seg: 12 }).box(1.7, 2, 1.9, -1.8, 1, 0, '#3d6b52').box(2, .16, 2.1, -1.8, 3, 0, '#2d2434').cyl(.22, 1, 2, 2.4, 0, '#2d2434', { rt: 1.4 }).ball(.32, .6, 2.55, 0, '#d9a441').box(.25, .5, 1.9, 2.7, .5, 0, '#b8452f'); wheels(g, [-1.8, -.6, .6, 1.8], .95, .55, '#b8452f')
  } else if (k === 'wagon') { g.box(4.4, 1.2, 1.9, 0, .8, 0, '#6b4a44').box(4.1, .5, 1.6, 0, 1.75, 0, '#2d2434'); wheels(g, [-1.4, 1.4], .95, .42) }
  else if (k === 'hatch') { g.box(3.3, .6, 1.55, 0, .32, 0, w).box(1.8, .55, 1.35, -.25, .92, 0, '#39435c').box(1.6, .1, 1.3, -.25, 1.45, 0, w).box(.06, .16, 1.2, 1.66, .55, 0, '#fff2c2').box(.06, .14, 1.2, -1.66, .6, 0, '#e8432f'); wheels(g, [1, -1], .68, .34) }
  else if (k === 'van') { g.box(3, 1.7, 1.75, -.6, .4, 0, w).box(1.2, 1, 1.7, 1.45, .4, 0, w).box(.6, .55, 1.6, 1.3, 1.25, 0, '#39435c').box(.06, .16, 1.3, 2.06, .55, 0, '#fff2c2').box(.06, .14, 1.3, -2.11, .6, 0, '#e8432f'); wheels(g, [1.2, -1.3], .8, .38) }
  else { g.box(2.8, .5, 1.5, 0, .2, 0, '#f6fbfd').ball(1.45, 0, .75, 0, '#bfe6ee', { sy: .52, sz: .56 }).box(2.84, .07, 1.54, 0, .5, 0, '#6fe8d0', { flat: true }) }
  return g.geometry()
}
interface Car1 { k: VKind; loop: Loop; s: number; v: number; i: number; body: RAPIER.RigidBody; gap: number }
export interface Loop { track: Track; cars: Car1[]; speed: number; stops: { s: number; red: () => boolean }[]; yields: boolean; y?: number }

let trucks: Promise<THREE.BufferGeometry[]> | null = null, truckMat: THREE.Material | null = null
export function loadTrucks() {
  const l = new GLTFLoader()
  return trucks ??= Promise.all(['green', 'purple', 'red', 'yellow'].map(async n => {
    const g = await l.loadAsync(`kenney/vehicle-truck-${n}.glb`), parts: THREE.BufferGeometry[] = []; g.scene.updateMatrixWorld(true)
    g.scene.traverse(o => { if (o instanceof THREE.Mesh) { const b = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(b.attributes)) if (!['position', 'normal', 'uv'].includes(k)) b.deleteAttribute(k); parts.push(b); truckMat ??= new THREE.MeshLambertMaterial({ map: (o.material as THREE.MeshStandardMaterial).map }) } })
    return mergeGeometries(parts).rotateY(Math.PI / 2).scale(1.3, 1.3, 1.3)
  }))
}
export class Traffic {
  loops: Loop[] = []; meshes = new Map<VKind, THREE.InstancedMesh>(); counts = new Map<VKind, number>(); R = rng(5); pending: { k: VKind; loop: Loop; s: number; gap: number }[] = []
  constructor(public t: Terrain) {}
  loop(track: Track, kinds: VKind[], speed: number, o: { yields?: boolean; y?: number } = {}) {
    const L: Loop = { track, cars: [], speed, stops: [], yields: o.yields ?? true, y: o.y }; this.loops.push(L)
    kinds.forEach((k, i) => this.pending.push({ k, loop: L, s: i * track.len / kinds.length, gap: 2.2 })); return L
  }
  /** A train: the wagons keep a fixed distance behind the engine. */
  train(track: Track, wagons: number, speed: number) { const L: Loop = { track, cars: [], speed, stops: [], yields: false }; this.loops.push(L); for (let i = 0; i <= wagons; i++) this.pending.push({ k: i ? 'wagon' : 'loco', loop: L, s: track.len - i * 5.7, gap: 0 }); return L }
  async build(group: THREE.Group, R: typeof RAPIER, world: RAPIER.World) {
    if (this.pending.some(p => p.k.startsWith('truck'))) { try { await loadTrucks() } catch { this.pending.forEach(p => { if (p.k.startsWith('truck')) p.k = 'hatch' }) } }
    for (const p of this.pending) {
      const i = this.counts.get(p.k) ?? 0; this.counts.set(p.k, i + 1); const d = SPEC[p.k.replace(/\d/, '')]
      const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0)); world.createCollider(R.ColliderDesc.cuboid(d.len / 2, d.h / 2, d.wid / 2).setTranslation(0, d.h / 2 + .15, 0).setFriction(.2), body)
      p.loop.cars.push({ k: p.k, loop: p.loop, s: p.s, v: p.loop.speed, i, body, gap: p.gap })
    }
    const paint = ['#e8e4e0', '#4f7fb8', '#d95f4a', '#5aa88a', '#e8b84a', '#6a6a80', '#f4f0ea'], c = new THREE.Color()
    for (const [k, n] of this.counts) {
      const tr = k.startsWith('truck'), m = new THREE.InstancedMesh(tr ? (await trucks!)[+k[5]] : model(k), tr ? truckMat! : lambert(), n)
      if (k === 'hatch' || k === 'van') for (let i = 0; i < n; i++) m.setColorAt(i, c.set(paint[this.R() * paint.length | 0]))
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); this.meshes.set(k, m)
    }
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1); private up = new THREE.Vector3(0, 1, 0)
  /** Returns true when a driver is blocked by the player and may want to honk. */
  update(dt: number, car: { x: number; z: number }, freeze = 0) {
    let honk = false
    for (const L of this.loops) {
      const len = L.track.len; let lead: Car1 | null = null
      for (const c of L.cars) {
        const d = SPEC[c.k.replace(/\d/, '')], a = L.track.at(c.s); let want = L.speed * (1 - freeze)
        if (!L.yields) { if (!lead) { c.v = want; c.s = (c.s + c.v * dt) % len; lead = c } else { c.v = lead.v; c.s = lead.s - 5.7 * L.cars.indexOf(c) } }
        else {
          let gap = 1e9
          for (const o of L.cars) if (o !== c) { const g = ((o.s - c.s) % len + len) % len - (d.len + SPEC[o.k.replace(/\d/, '')].len) / 2; if (g > -d.len && g < gap) gap = g }
          for (const s of L.stops) { const g = ((s.s - c.s) % len + len) % len - d.len / 2; if (g < 24 && g > 0 && s.red()) gap = Math.min(gap, g) }
          const dx = car.x - a[0], dz = car.z - a[1], f = dx * Math.cos(a[2]) - dz * Math.sin(a[2]), sd = Math.abs(dx * Math.sin(a[2]) + dz * Math.cos(a[2]))
          if (f > 0 && f < 13 && sd < 1.9) { gap = Math.min(gap, f - d.len / 2 - 1.8); if (gap < 2.4 && c.v < 1) honk = true }
          want *= clamp((gap - c.gap) / 7); c.v += clamp(want - c.v, -14 * dt, 3.2 * dt); c.s = (c.s + Math.max(0, c.v) * dt) % len
        }
        const p = L.track.at(c.s), b = L.track.at(c.s - 1.2), f = L.track.at(c.s + 1.2), ry = Math.atan2(-(f[1] - b[1]), f[0] - b[0]), y = L.y ?? this.t.at(p[0], p[1]) + .05
        this.q.setFromAxisAngle(this.up, ry); this.meshes.get(c.k)!.setMatrixAt(c.i, this.m.compose(this.v.set(p[0], y, p[1]), this.q, this.one))
        c.body.setNextKinematicTranslation({ x: p[0] + this.t.def.cx, y, z: p[1] + this.t.def.cz }); c.body.setNextKinematicRotation(this.q)
      }
    }
    for (const m of this.meshes.values()) m.instanceMatrix.needsUpdate = true
    return honk
  }
}
