import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import { Geo, lambert } from './geo.ts'
import { Track, rng, clamp } from './util.ts'
import type { Terrain } from './terrain.ts'

export type VKind = 'cart' | 'loco' | 'wagon' | 'hatch' | 'van' | 'pod'
const SPEC: Record<VKind, { len: number; wid: number; h: number }> = { cart: { len: 4.6, wid: 1.7, h: 2 }, loco: { len: 6, wid: 2.2, h: 3 }, wagon: { len: 5, wid: 2.2, h: 2.2 }, hatch: { len: 3.8, wid: 1.66, h: 1.45 }, van: { len: 4.6, wid: 1.8, h: 2.3 }, pod: { len: 3, wid: 1.6, h: 1.6 } }
const wheels = (g: Geo, xs: number[], z: number, r: number, c = '#2d2434') => { for (const x of xs) for (const s of [1, -1]) g.cyl(r, .22, x, r, s * z - .11 * 0, c, { rx: Math.PI / 2, seg: 12 }) }
function model(k: VKind) {
  const g = new Geo(), w = '#ffffff'; g.fine = true
  if (k === 'cart') { // horse in front
    g.box(2, .5, 1.3, -1.1, .75, 0, '#8a5a3c').box(1.8, .5, 1.1, -1.1, 1.2, 0, '#4a3f48'); wheels(g, [-1.7, -.5], .75, .5, '#5a3626')
    const H = '#6b4430', M = '#2a1c16'; g.ball(.72, 1.42, 1.18, 0, H, { sy: .5, sz: .42 }).ball(.4, .98, 1.24, 0, H, { sz: .78 }).ball(.38, 1.9, 1.2, 0, H, { sz: .74 }).beam([1.95, 1.3, 0], [2.42, 1.92, 0], .22, H, .62).ball(.27, 2.6, 1.9, 0, H, { sy: .56, sz: .5, rz: -.75 }).ball(.13, 2.76, 1.72, 0, '#4a2f24', { sz: .8 })
    for (const s of [1, -1]) { g.beam([2.42, 2, s * .07], [2.44, 2.2, s * .09], .05, H, .2); for (const [x, f] of [[1.9, .1], [.92, -.12]]) g.beam([x, 1.12, s * .2], [x + f, .58, s * .19], .13, H, .6).beam([x + f, .58, s * .19], [x + f * .4, .1, s * .19], .07, H, .8).cyl(.09, .11, x + f * .4, 0, s * .19, M, { rt: .8, seg: 8 }) }
    for (let i = 0; i < 6; i++) g.ball(.11, 1.98 + i * .085, 1.52 + i * .115, 0, M, { sz: .45 }); g.beam([.62, 1.4, 0], [.42, .6, 0], .1, M, .3).cyl(.36, .12, 1.98, 1.3, -.06, M, { rx: Math.PI / 2, seg: 14 })
    g.box(1.8, .07, .07, .5, .95, .4, '#5a3626').box(1.8, .07, .07, .5, .95, -.4, '#5a3626')
  } else if (k === 'loco') {
    g.box(5.4, .3, 1.9, 0, .7, 0, '#2d2434').cyl(.75, 3.4, 2.4, 1.75, 0, '#3d6b52', { rz: Math.PI / 2, seg: 12 }).box(1.7, 2, 1.9, -1.8, 1, 0, '#3d6b52').box(2, .16, 2.1, -1.8, 3, 0, '#2d2434').cyl(.22, 1, 2, 2.4, 0, '#2d2434', { rt: 1.4 }).ball(.32, .6, 2.55, 0, '#d9a441').box(.25, .5, 1.9, 2.7, .5, 0, '#b8452f'); wheels(g, [-1.8, -.6, .6, 1.8], .95, .55, '#b8452f')
  } else if (k === 'wagon') { g.box(4.4, 1.2, 1.9, 0, .8, 0, '#6b4a44').box(4.1, .5, 1.6, 0, 1.75, 0, '#2d2434'); wheels(g, [-1.4, 1.4], .95, .42) }
  else if (k === 'hatch') {
    // lower body, then cabin glass, then roof and pillars; wheels sit in dark arches
    g.box(3.7, .42, 1.62, 0, .34, 0, w).box(3.5, .2, 1.56, 0, .72, 0, w).box(1.15, .1, 1.5, 1.2, .86, 0, w, { rz: -.05 }).box(.5, .12, 1.5, -1.58, .86, 0, w).box(1.95, .5, 1.36, -.32, .88, 0, '#161b22').box(.75, .06, 1.34, .82, 1.08, 0, '#161b22', { rz: -.75 }).box(.6, .06, 1.34, -1.42, 1.08, 0, '#161b22', { rz: .95 }).box(1.5, .1, 1.34, -.3, 1.36, 0, w)
    for (const q of [1, -1]) { g.box(.08, .56, .06, -.35, .86, q * .69, w).box(.09, .6, .06, .62, .84, q * .68, w, { rz: .7 }).box(.09, .56, .06, -1.24, .84, q * .68, w, { rz: -.6 }).box(.16, .12, .2, .62, .95, q * .86, w).box(.3, .13, .34, 1.72, .62, q * .56, '#f4f1e2').box(.1, .16, .32, -1.82, .68, q * .58, '#b3241c').box(3.4, .05, .03, 0, .62, q * .815, '#2a2d31').box(.16, .04, .03, -.1, .82, q * .815, '#2a2d31'); for (const x of [1.12, -1.12]) g.cyl(.39, .05, x, .36, q * .79 - .025, '#0f1012', { rx: Math.PI / 2, seg: 14 }) }
    g.box(.08, .16, .9, 1.84, .44, 0, '#17191c').box(.05, .13, .5, -1.86, .46, 0, '#e8e4d8'); wheels(g, [1.12, -1.12], .72, .33, '#1b1c1f'); for (const x of [1.12, -1.12]) for (const q of [1, -1]) g.cyl(.19, .04, x, .33, q * .84 - .02, '#b9bdc2', { rx: Math.PI / 2, seg: 10 })
  } else if (k === 'van') {
    g.box(4.5, .5, 1.8, 0, .36, 0, w).box(3.1, 1.35, 1.78, -.68, .8, 0, w).box(1, .55, 1.72, 1.6, .7, 0, w, { rz: -.12 }).box(.95, .06, 1.6, 1.32, 1.6, 0, '#161b22', { rz: -.95 }).box(.9, .5, 1.74, .9, 1.35, 0, '#161b22').box(1, .12, 1.7, .72, 2.04, 0, w); for (const q of [1, -1]) { g.box(.16, .16, .36, 2.18, .68, q * .62, '#f4f1e2').box(.06, .34, .14, -2.26, .8, q * .78, '#b3241c').box(.18, .26, .2, 1.25, 1.35, q * .98, '#1b1c1f').box(.03, 1.1, .03, -.1, .85, q * .9, '#3a3d42').box(4.3, .14, .04, 0, .44, q * .9, '#2a2d31'); for (const x of [1.4, -1.4]) { g.cyl(.43, .05, x, .39, q * .89 - .025, '#0f1012', { rx: Math.PI / 2, seg: 14 }); g.cyl(.2, .04, x, .37, q * .95 - .02, '#b9bdc2', { rx: Math.PI / 2, seg: 10 }) } }
    g.box(.03, 1.2, .03, -2.25, .8, 0, '#3a3d42').box(.08, .2, 1.1, 2.24, .44, 0, '#17191c'); wheels(g, [1.4, -1.4], .82, .37, '#1b1c1f')
  }
  else { g.box(2.8, .5, 1.5, 0, .2, 0, '#f6fbfd').ball(1.45, 0, .75, 0, '#bfe6ee', { sy: .52, sz: .56 }).box(2.84, .07, 1.54, 0, .5, 0, '#6fe8d0', { flat: true }) }
  return g.geometry()
}
interface Car1 { k: VKind; loop: Loop; s: number; v: number; i: number; body: RAPIER.RigidBody; gap: number }
export interface Loop { track: Track; cars: Car1[]; speed: number; stops: { s: number; red: () => boolean }[]; yields: boolean; y?: number }

export class Traffic {
  loops: Loop[] = []; meshes = new Map<VKind, THREE.InstancedMesh>(); counts = new Map<VKind, number>(); R = rng(5); pending: { k: VKind; loop: Loop; s: number; gap: number }[] = []
  constructor(public t: Terrain) {}
  loop(track: Track, kinds: VKind[], speed: number, o: { yields?: boolean; y?: number } = {}) {
    const L: Loop = { track, cars: [], speed, stops: [], yields: o.yields ?? true, y: o.y }; this.loops.push(L)
    kinds.forEach((k, i) => this.pending.push({ k, loop: L, s: i * track.len / kinds.length, gap: 2.2 })); return L
  }
  /** A train: the wagons keep a fixed distance behind the engine. */
  train(track: Track, wagons: number, speed: number) { const L: Loop = { track, cars: [], speed, stops: [], yields: false }; this.loops.push(L); for (let i = 0; i <= wagons; i++) this.pending.push({ k: i ? 'wagon' : 'loco', loop: L, s: track.len - i * 5.7, gap: 0 }); return L }
  build(group: THREE.Group, R: typeof RAPIER, world: RAPIER.World, parked: { x: number; y: number; z: number; r: number }[]) {
    for (const p of this.pending) {
      const i = this.counts.get(p.k) ?? 0; this.counts.set(p.k, i + 1); const d = SPEC[p.k]
      const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0)); world.createCollider(R.ColliderDesc.cuboid(d.len / 2, d.h / 2, d.wid / 2).setTranslation(0, d.h / 2 + .15, 0).setFriction(.2), body)
      p.loop.cars.push({ k: p.k, loop: p.loop, s: p.s, v: p.loop.speed, i, body, gap: p.gap })
    }
    const paint = ['#d8d9d8', '#33506f', '#8f2a24', '#4a5a50', '#1f2225', '#7d8388', '#eceae4', '#a08a5c'], c = new THREE.Color(), gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .15 })
    if (parked.length) { const m = new THREE.InstancedMesh(model('hatch'), gloss, parked.length); parked.forEach((p, i) => { m.setMatrixAt(i, this.m.compose(this.v.set(p.x, p.y, p.z), this.q.setFromAxisAngle(this.up, p.r), this.one)); m.setColorAt(i, c.set(paint[this.R() * paint.length | 0])) }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); group.add(m) }
    for (const [k, n] of this.counts) {
      const m = new THREE.InstancedMesh(model(k), k === 'hatch' || k === 'van' ? gloss : lambert(), n)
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
        const d = SPEC[c.k], a = L.track.at(c.s); let want = L.speed * (1 - freeze)
        if (!L.yields) { if (!lead) { c.v = want; c.s = (c.s + c.v * dt) % len; lead = c } else { c.v = lead.v; c.s = lead.s - 5.7 * L.cars.indexOf(c) } }
        else {
          let gap = 1e9
          for (const o of L.cars) if (o !== c) { const g = ((o.s - c.s) % len + len) % len - (d.len + SPEC[o.k].len) / 2; if (g > -d.len && g < gap) gap = g }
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
