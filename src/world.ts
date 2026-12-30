import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { ISLANDS, BRIDGES, DECK } from './layout.ts'
import { Terrain, Painter, makeSea } from './terrain.ts'
import { Kit, kitMaterials, type Barrier, type Glow } from './kit.ts'
import { Crowd } from './people.ts'
import { Traffic } from './traffic.ts'
import { plantTrees, plantGrass } from './flora.ts'
import { Geo, lambert } from './geo.ts'
import { lerp, clamp } from './util.ts'
import type { Models } from './real.ts'
import type { Api, Island } from './islands/common.ts'
import { stone } from './islands/1-stone.ts'
import { cities } from './islands/2-cities.ts'
import { coal } from './islands/3-coal.ts'
import { modern } from './islands/4-modern.ts'
import { ai } from './islands/5-ai.ts'

const MODS: Island[] = [stone, cities, coal, modern, ai]
export interface Isle { terrain: Terrain; group: THREE.Group; crowd: Crowd; traffic: Traffic; grass: THREE.InstancedMesh[]; mod: Island; barriers: Barrier[] }
const rail = (k: Kit, len: number, z: number) => { const p = k.world(0, z); return { x: p[0], y: DECK + .5, z: p[1], hx: len / 2, hy: .7, hz: .25, q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), k.rot) } }
const pause = () => new Promise(r => setTimeout(r))

function propGeo(k: string) {
  const g = new Geo(); g.fine = true
  if (k === 'pot') g.lathe([[0, -.36], [.16, -.36], [.27, -.26], [.33, -.1], [.28, .05], [.16, .14], [.145, .2], [.2, .27], [.17, .27], [.12, .2], [.12, .1], [0, -.2]], 0, 0, 0, '#a85a3a')
  else if (k === 'basket') { const p: [number, number][] = [[0, -.38], [.26, -.38]]; for (let i = 0; i <= 14; i++) p.push([.27 + i * .008 + (i % 2) * .014, -.36 + i * .036]); p.push([.34, .14], [.24, -.32], [0, -.33]); g.lathe(p, 0, 0, 0, '#9c7748') }
  else if (k === 'barrel') g.cyl(.32, .4, 0, -.42, 0, '#8a5a3c', { rt: 1.2 }).cyl(.385, .42, 0, 0, 0, '#8a5a3c', { rt: .84 }).cyl(.4, .07, 0, -.04, 0, '#3a3040')
  else if (k === 'cone') g.box(.6, .07, .6, 0, -.36, 0, '#e8532f').cyl(.24, .7, 0, -.3, 0, '#ff7a3d', { rt: .2 }).cyl(.18, .15, 0, -.06, 0, '#fff4e2', { rt: .8 })
  else g.box(.8, .64, .8, 0, -.32, 0, '#c99a66').box(.82, .05, .16, 0, .29, 0, '#e8d3a8')
  return g.geometry()
}
/** Fire has no surface: it is thick in the middle and gone at the edge. */
const flameMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 n,v,c; varying float h; void main(){ vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.); n=normalMatrix*mat3(instanceMatrix)*normal; v=-p.xyz; c=instanceColor; h=position.y; gl_Position=projectionMatrix*p; }',
  fragmentShader: 'varying vec3 n,v,c; varying float h; void main(){ float a=pow(abs(dot(normalize(n),normalize(v))),1.7)*smoothstep(1.02,.35,h); gl_FragColor=vec4(c*1.25,a*.85);\n#include <colorspace_fragment>\n}' })
export class World {
  isles: Isle[] = []; glows: Glow[] = []; sea!: ReturnType<typeof makeSea>; mats = kitMaterials(); bridgeKit!: Kit; bridges = new THREE.Group()
  lights: THREE.PointLight[] = []; flames!: THREE.InstancedMesh; fires: THREE.Vector3[] = []; puffs!: THREE.InstancedMesh; smoke: { p: THREE.Vector3; r: number }[] = []
  props: { mesh: THREE.InstancedMesh; bodies: RAPIER.RigidBody[] }[] = []; barriers: { b: Barrier; x: number; z: number }[] = []
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private lt = 0
  constructor(public scene: THREE.Scene, public R: typeof RAPIER, public phys: RAPIER.World) {}

  async build(api: Api, low: boolean, free: boolean, opened: (i: number) => boolean, progress: (n: number) => void, body: Float32Array) {
    const { R, phys, scene } = this, props = new Map<string, { x: number; y: number; z: number; ry: number }[]>(), models: { m: string; x: number; y: number; z: number; r: number; s: number; g: THREE.Group }[] = []
    for (let i = 0; i < 5; i++) {
      const def = ISLANDS[i], mod = MODS[i], t = new Terrain(def, i, mod.roads, mod.zones), p = new Painter(mod.base, mod.grass); mod.paint(p)
      scene.add(t.build(p, mod.sand, R, phys, mod.real)); progress((i + .4) / 5); await pause()
      const k = new Kit(t, !!mod.real), crowd = new Crowd(t, mod.era), traffic = new Traffic(t); mod.build(k, crowd, traffic, api)
      const group = k.finish(R, phys, def.cx, def.cz, this.mats); plantTrees(k, group, R, phys); const grass = mod.density ? plantGrass(t, group, mod.density * (low ? .45 : 1), mod.tall, mod.real) : []
      crowd.build(group, R, phys, body); await traffic.build(group, R, phys); scene.add(group)
      for (const q of k.props) props.set(q.kind, [...(props.get(q.kind) ?? []), { ...q, x: q.x + def.cx, z: q.z + def.cz }])
      for (const g of k.glows) this.glows.push({ ...g, x: g.x + def.cx, z: g.z + def.cz })
      for (const f of k.fires) this.fires.push(new THREE.Vector3(f[0] + def.cx, t.at(f[0], f[1]), f[1] + def.cz))
      for (const f of k.smoke) this.smoke.push({ p: new THREE.Vector3(f.x + def.cx, f.y, f.z + def.cz), r: f.r })
      for (const b of k.barriers) this.barriers.push({ b, x: b.x + def.cx, z: b.z + def.cz })
      for (const q of k.models) models.push({ ...q, y: t.at(q.x, q.z), g: group })
      this.isles.push({ terrain: t, group, crowd, traffic, grass, mod, barriers: k.barriers }); progress((i + 1) / 5); await pause()
    }
    await this.buildings(models); this.buildBridges(free, opened)
    this.sea = makeSea(this.isles.map(i => i.terrain)); scene.add(this.sea.mesh)
    for (const [k, list] of props) {
      const mesh = new THREE.InstancedMesh(propGeo(k), lambert(), list.length); mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh)
      const bodies = list.map((p, i) => { const b = phys.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + .45, p.z).setAngularDamping(.8).setLinearDamping(.3)); phys.createCollider(k === 'box' || k === 'cone' ? R.ColliderDesc.cuboid(.3, .34, .3).setMass(.12) : R.ColliderDesc.cylinder(.38, .33).setMass(.14).setRestitution(.2), b); b.sleep(); mesh.setMatrixAt(i, this.m.makeRotationY(p.ry).setPosition(p.x, p.y + .4, p.z)); return b }); this.props.push({ mesh, bodies })
    }
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#ffb45e', 0, 20, 1.7); this.lights.push(l); scene.add(l) }
    this.flames = new THREE.InstancedMesh(new THREE.LatheGeometry([[0, 0], [.2, .06], [.3, .2], [.27, .38], [.16, .62], [.06, .85], [0, 1]].map(p => new THREE.Vector2(...p)), 14), flameMat(), this.fires.length * 4); this.flames.frustumCulled = false; const c = new THREE.Color(); for (let i = 0; i < this.flames.count; i++) this.flames.setColorAt(i, c.set(['#ff4a12', '#ff6a18', '#ff9a2e', '#ffc860'][i % 4])); scene.add(this.flames)
    this.puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#8f8196', transparent: true, opacity: .62 }), 150); this.puffs.frustumCulled = false; scene.add(this.puffs)
  }
  private async buildings(list: { m: string; x: number; y: number; z: number; r: number; s: number; g: THREE.Group }[]) {
    const l = new GLTFLoader(), names = [...new Set(list.map(x => x.m))]
    await Promise.all(names.map(async n => {
      let src: THREE.Mesh | null = null; try { (await l.loadAsync(`kenney/city/${n}.glb`)).scene.traverse(o => { if (o instanceof THREE.Mesh) src ??= o }) } catch { return }
      if (!src) return; const mesh = src as THREE.Mesh, own = list.filter(x => x.m === n), mat = new THREE.MeshLambertMaterial({ map: (mesh.material as THREE.MeshStandardMaterial).map }), im = new THREE.InstancedMesh(mesh.geometry, mat, own.length); mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1)))*1.5+vec3(.1,.06,.05),diffuseColor.rgb,.42);') }; im.castShadow = im.receiveShadow = true; mesh.geometry.computeBoundingBox(); const h = mesh.geometry.boundingBox!.max.y
      own.forEach((o, i) => { this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.r); im.setMatrixAt(i, this.m.compose(this.v.set(o.x, o.y, o.z), this.q, this.s.setScalar(o.s))); this.phys.createCollider(this.R.ColliderDesc.cuboid(o.s * .44, h * o.s / 2, o.s * .44).setTranslation(o.x - 270, o.y + h * o.s / 2, o.z + 270).setRotation(this.q)) })
      im.computeBoundingSphere(); own[0].g.add(im)
    }))
  }
  private buildBridges(free: boolean, opened: (i: number) => boolean) {
    const k = this.bridgeKit = new Kit({ at: () => DECK, def: { cx: 0, cz: 0, entries: [] }, roads: [] } as unknown as Terrain)
    BRIDGES.forEach((b, i) => {
      const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], L = Math.hypot(dx, dz), r = Math.atan2(-dz, dx), w = b.w, part = (at: number, len: number) => {
        k.at(b.a[0] + dx * at, b.a[1] + dz * at, r)
        const deck = ['#b49a92', '#c9a884', '#6d6470', '#d8f0f4', '#6d6470'][i]; k.box(len, .8, w, 0, -.76, 0, deck, { s: true })
        for (const s of [1, -1]) {
          const e = s * (w / 2 - .25)
          if (i === 0) for (let x = -len / 2 + 1; x < len / 2; x += 2.6) k.rock(x + k.R(), e + s * .4 + k.R() * .5 * s, .8 + k.R() * .7, '#a08f9c', -.3)
          else if (i === 1) { k.box(len, .9, .5, 0, 0, e, '#d8b892'); for (let x = -len / 2 + 6; x < len / 2; x += 12) k.box(1, 1.7, .9, x, 0, e, '#c49a72') }
          else if (i === 3) k.box(len, .9, .08, 0, 0, e, '#a8e4e8').box(len, .1, .2, 0, .9, e, '#7fe6d2', { k: 'lit' })
          else for (let x = -len / 2; x < len / 2 - 5; x += 6) k.beam([x, 0, e], [x + 3, 3.4, e], .14, '#4a4356').beam([x + 3, 3.4, e], [x + 6, 0, e], .14, '#4a4356').box(6, .2, .24, x + 3, 3.3, e, '#4a4356')
          k.at(b.a[0] + dx * at, b.a[1] + dz * at, r); k.solids.push(rail(k, len, e))
        }
        if (i === 1) for (let x = -len / 2 + 6; x < len / 2; x += 12) k.box(3, 8, w + .8, x, -8.4, 0, '#c9a884'); if (i === 2 || i === 4) for (let x = -len / 2 + 10; x < len / 2; x += 20) for (const s of [3, -3]) k.beam([x, -9, s * 1.3], [x, -.6, s], .4, '#4a4356')
        if (i === 0) for (let x = -len / 2; x < len / 2; x += 3.2) k.box(2.9, .1, w - 1.4 - k.R(), x, .0, 0, ['#bda59c', '#aa9088', '#c4aca0'][k.R() * 3 | 0]); if (i === 2) for (let x = -len / 2; x < len / 2; x += 1.6) k.box(1.3, .06, w - 1, x, .02, 0, '#7d6a62')
      }
      if (i === 4 && !free) { part(.12, L * .24); part(.88, L * .24); for (const [q, s] of [[.245, 1], [.755, -1]]) k.at(b.a[0] + dx * q, b.a[1] + dz * q, r).box(6, .5, 3, s * 2, -1.6, 1.4, '#6d6470', { rz: -s * .5 }).box(4, .5, 2.6, s * 2.4, -2.4, -2.2, '#6d6470', { rz: -s * .8 }) } else part(.5, L + 2)
      if (i < 4 && !free) { const q = 9 / L; k.at(b.a[0] + dx * q, b.a[1] + dz * q, r + Math.PI / 2).barrier(0, 0, w, '#d8412a', () => opened(i)); k.box(.5, 2.4, .5, w / 2 + .2, 0, 0, '#5a4a5c').box(.5, 2.4, .5, -w / 2 - .2, 0, 0, '#5a4a5c') }
    })
    for (const b of k.barriers) this.barriers.push({ b, x: b.x, z: b.z }); this.bridges = k.finish(this.R, this.phys, 0, 0, this.mats); this.scene.add(this.bridges)
  }
  update(dt: number, t: number, hour: number, car: { pos: THREE.Vector3; speed: number; yaw: number; body: RAPIER.RigidBody }, night: number, clean: number, low: boolean, freeze: number) {
    const p = car.pos, vel = car.body.linvel(); let honk = false
    for (const is of this.isles) {
      const d = is.terrain.def, lx = p.x - d.cx, lz = p.z - d.cz, far = Math.hypot(lx, lz) - d.r; is.group.visible = far < 330
      if (far < 90) { is.crowd.mesh.visible = true; is.crowd.update(dt, t, hour, { x: lx, y: p.y, z: lz, speed: car.speed, yaw: car.yaw, vx: vel.x, vz: vel.z }); honk = is.traffic.update(dt, { x: lx, z: lz }, freeze) || honk } else is.crowd.mesh.visible = false
      const G = low ? 62 : 100; for (const g of is.grass) g.visible = Math.hypot(g.userData.c[0] - lx, g.userData.c[1] - lz) < G
    }
    for (const { b, x, z } of this.barriers) { const d = Math.hypot(p.x - x, p.z - z); if (d < 200) { b.near?.(dt, d); if (b.auto) { const o = b.auto(); if (o || d > 6) b.open = o } b.t = clamp(b.t + (b.open ? dt : -dt) * .9); b.node!.children[0].rotation.z = 0; b.node!.rotation.z = 0; const arm = b.node!.children[0]; arm.position.set(Math.cos(b.t * 1.45) * b.w / 2, Math.sin(b.t * 1.45) * b.w / 2, 0); arm.rotation.z = b.t * 1.45; b.body!.setNextKinematicTranslation({ x, y: b.y + 1 - (b.t > .55 ? 14 : 0), z }) } }
    for (const { mesh, bodies } of this.props) { let ch = false; bodies.forEach((b, i) => { if (b.isSleeping()) return; const o = b.translation(); mesh.setMatrixAt(i, this.m.compose(this.v.copy(o as THREE.Vector3), this.q.copy(b.rotation() as THREE.Quaternion), this.s.setScalar(1))); ch = true; if (o.y < -4) b.sleep() }); if (ch) mesh.instanceMatrix.needsUpdate = true }
    // firelight: the four nearest sources get real lights
    this.lt -= dt; if (this.lt < 0) { this.lt = .35; const near = this.glows.map(g => ({ g, d: Math.hypot(g.x - p.x, g.z - p.z) })).sort((a, b) => a.d - b.d); this.lights.forEach((l, i) => { const g = near[i]?.g; l.userData.g = g; if (g) { l.position.set(g.x, g.y, g.z); l.color.set(g.c); l.distance = g.r } }) }
    for (const l of this.lights) { const g = l.userData.g as Glow | undefined; l.intensity = g ? g.i * (g.fire ? lerp(.3, 1, night) * (.82 + .18 * Math.sin(t * 11 + g.x) * Math.sin(t * 7.3)) : night) : 0 }
    this.fires.forEach((f, i) => { const on = f.distanceToSquared(p) < 32000; for (let k = 0; k < 4; k++) { const h = (1.35 - k * .24) * (.8 + .3 * Math.sin(t * (9 + k * 2) + i * 3 + k * 2)); this.flames.setMatrixAt(i * 4 + k, this.m.compose(this.v.set(f.x + Math.sin(k * 2.3 + i) * .16, f.y + .12, f.z + Math.cos(k * 2.3 + i) * .16), this.q.setFromEuler(new THREE.Euler(Math.sin(t * 6 + k) * .14, k, Math.cos(t * 5 + k) * .14)), this.s.set(1 - k * .2, on ? h : 0, 1 - k * .2))) } }); this.flames.instanceMatrix.needsUpdate = true
    const near = this.smoke.filter(s => s.p.distanceToSquared(p) < 40000).sort((a, b) => b.r - a.r).slice(0, 25); for (let i = 0; i < 150; i++) { const s = near[i / 6 | 0]; if (!s) { this.puffs.setMatrixAt(i, this.m.makeScale(0, 0, 0)); continue } const a = (t * .12 + i * .1667 + (i / 6 | 0) * .37) % 1, k = s.r * (.5 + a * 2.2) * Math.min(1, (1 - a) * 3); this.puffs.setMatrixAt(i, this.m.compose(this.v.set(s.p.x + a * a * s.r * 7 + Math.sin(i * 3 + t * .5) * s.r * .3, s.p.y + a * s.r * 8, s.p.z + a * s.r * 2), this.q.identity(), this.s.setScalar(k))) } this.puffs.instanceMatrix.needsUpdate = true
    const w = lerp(.42, 1.25, Math.max(night, clean)); (this.mats.window as THREE.MeshBasicMaterial).color.setScalar(w); this.sea.mesh.position.set(0, 0, 0)
    return honk
  }
}
