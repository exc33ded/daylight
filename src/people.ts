import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import { Geo } from './geo.ts'
import { rng, clamp, lerp, angDiff, Track, type V2 } from './util.ts'
import { within } from './logic.ts'
import { N, ROWS, table, rowOf, strideLength } from './gait.ts'
import type { Terrain } from './terrain.ts'

export interface Cloth { skin: string; top: string; bot: string; hair: string; skirt: number; hat: 0 | 1 | 2 | 3 }
export type Act = 'stand' | 'talk' | 'sit' | 'work' | 'knead' | 'dance' | 'phone' | 'sitphone' | 'lie' | 'wave' | 'look' | 'arms'
export interface Person {
  x: number; z: number; ry: number; act: Act; cloth: Cloth; s: number; y?: number; prop?: 0 | 1 | 2 | 3
  hours?: [number, number]; night?: { x: number; z: number; ry?: number; act: Act } | null
  track?: Track; off?: number; sp?: number; play?: [number, number, number]
  // live state
  cx: number; cz: number; cr: number; dx: number; dz: number; ph: number
  fear: number; calm: number; run: number; child: boolean; lx: number; lz: number; v: number; step: number; amp: number; jog: number; tv: number; down: boolean
  lane: number; side: number; th?: number; mate?: Person; peers?: Person[] // where across the path, who beside them, who else is on it
  rest: number; wait: number; up: number; mark: number; tag?: THREE.Sprite; lq: THREE.Quaternion; lc: THREE.Vector3; body?: RAPIER.RigidBody
}
/** What the car felt: where along its side the person was, and how hard. */
export interface Blow { x: number; y: number; z: number; speed: number }
export interface Near { x: number; y: number; z: number; speed: number; yaw: number; vx: number; vz: number }
const MARK = 9 // seconds the mark stays over someone after they are back on their feet
const MID = .95, BODIES = 24 // height of a body's centre; how many fallen people stay solid per island
const SKIN = ['#8a5138', '#a5653f', '#6b3d2c', '#c98b5e', '#e0ac7e', '#f0c49c']
export type Era = 'stone' | 'city' | 'coal' | 'modern' | 'ai'
const PAL: Record<Era, { top: string[]; bot: string[]; skirt: number[]; hat: (0 | 1 | 2 | 3)[]; skin: number }> = {
  stone: { top: ['#8d6a48', '#6d4f38', '#a5855e', '#5e4634'], bot: ['#6e503a', '#80603f'], skirt: [.62, .7], hat: [0, 0, 3], skin: 4 },
  city: { top: ['#f1e4cc', '#e8d3a8', '#d9b48a', '#c96f4a', '#5f86a8'], bot: ['#e8d8b8', '#d8bd8c'], skirt: [1, .8, 1], hat: [0, 0, 3, 0], skin: 5 },
  coal: { top: ['#5a4a52', '#6b5a4a', '#4a4f62', '#7a5a52', '#8b8078'], bot: ['#3f3844', '#4d4048', '#5a4a44'], skirt: [0, 1, 0], hat: [1, 3, 1], skin: 6 },
  modern: { top: ['#e8e4e0', '#4f7fb8', '#d95f4a', '#5aa88a', '#e8b84a', '#4a4a5e', '#9a6ab8'], bot: ['#3a4562', '#2f2f3c', '#8a8078'], skirt: [0, 0, 0, .55], hat: [0], skin: 6 },
  ai: { top: ['#eef3f6', '#e2eaf0'], bot: ['#d5dfe8', '#e2eaf0'], skirt: [0], hat: [0], skin: 6 },
}
const HAIR = ['#2b1d1c', '#3d2723', '#55352a', '#1f1a22']
/** The family wears coral on every island, so you can always find them. */
export const FAMILY = '#b03a22'

// ---- one figure, posed in the vertex shader ----
/** The body from art/person.py, plus the things people wear and carry. */
function figure(body: Float32Array) {
  const g = new Geo(), part: number[] = [], tone: number[] = [], w = '#ffffff'; g.fine = true
  for (let i = 0; i < body.length; i += 8) { g.p.push(body[i], body[i + 1], body[i + 2]); g.n.push(body[i + 3], body[i + 4], body[i + 5]); g.c.push(1, 1, 1); part.push(body[i + 6]); tone.push(body[i + 7]) }
  const mark = (p: number, t: number) => { while (part.length < g.p.length / 3) { part.push(p); tone.push(t) } }
  g.lathe([[.2, .34], [.205, .36], [.2, .55], [.192, .72], [.188, .88], [.165, 1.02], [.155, 1.1]], 0, 0, 0, w, { flat: true, sz: 1 }); mark(6, 1)
  g.box(.02, .15, .075, .075, .7, -.255, w); mark(7, 5)
  g.cyl(.018, .7, .1, .77, -.255, w, { rz: -1.2, seg: 5 }); mark(8, 6); g.box(.09, .1, .15, .72, 1, -.255, w); mark(8, 7)
  g.cyl(.15, .2, 0, 1.81, 0, w, { rt: 1.35 }); mark(9, 6)
  g.cyl(.115, .08, .01, 1.76, 0, w, { rt: .92 }); g.box(.1, .015, .16, .13, 1.765, 0, w); mark(10, 2)
  g.cyl(.27, .13, 0, 1.76, 0, w, { rt: .3 }); mark(11, 6)
  g.ball(.062, -.105, 1.79, 0, w); mark(12, 3)
  const q = g.geometry(); q.deleteAttribute('color'); q.setAttribute('piece', new THREE.Float32BufferAttribute(part.flatMap((p, i) => [p, tone[i]]), 2)); return q // graphics cards allow 16 inputs per vertex, and this is close
}
const VERT = `
attribute vec2 piece; attribute vec3 iSkin,iTop,iBot,iHair; attribute vec4 iPose,iStyle,iGait;
varying vec3 vTone; varying float vLit;
void turn(inout vec3 p,inout vec3 n,vec2 o,float a){ float c=cos(a),s=sin(a); mat2 r=mat2(c,s,-s,c); p.xy=r*(p.xy-o)+o; n.xy=r*n.xy; }
// iGait: where in the stride (0..1), which row of the walking table (speed), how much of a step it is, forward lean
uniform sampler2D gaitMap;
vec4 stride(float u){ return textureLod(gaitMap,vec2(u,iGait.y),0.)*iGait.z; }
float running(){ return smoothstep(.4,.52,iGait.y)*iGait.z; }
void leg(inout vec3 p,inout vec3 n,float u,float a,float side){ float y=p.y; vec3 g=stride(u).xyz+vec3(a,0.,0.); if(iStyle.w>.5) g=vec3(.9+.6*iStyle.w,.9+.6*iStyle.w,0.);
  else if(iStyle.w<-.01) g=vec3(2.1,2.4,.3)*-iStyle.w; // getting up
  else { turn(p,n,vec2(.1,.02),clamp(g.y-g.x-g.z,0.,1.)*.85*smoothstep(.08,.125,p.x)*step(y,.1)); p.z-=side*mix(.03,.055,running())*iGait.z*smoothstep(.95,.3,y); }
  turn(p,n,vec2(-.01,.09),g.z*smoothstep(.14,.07,y)); turn(p,n,vec2(.012,.5),-g.y*smoothstep(.57,.43,y)); turn(p,n,vec2(0.,.92),g.x*smoothstep(1.,.82,y)); }
void arm(inout vec3 p,inout vec3 n,float a,float y){ turn(p,n,vec2(-.012,1.11),(.2+max(a,0.)*.42+running()*1.1)*smoothstep(1.17,1.05,y)); turn(p,n,vec2(0.,1.41),a*.72*smoothstep(1.5,1.34,y)); }
void pose(inout vec3 p, inout vec3 n){
  float on=1.; float tone=piece.y; int k=int(piece.x+.5); vec2 nk=vec2(-.01,1.5);
  if(k==0){ if(tone>.5) p+=n*.014; }
  else if(k==1) leg(p,n,iGait.x,iPose.x,1.); else if(k==2) leg(p,n,iGait.x+.5,-iPose.x,-1.);
  else if(k==3) arm(p,n,iPose.y,p.y); else if(k==4) arm(p,n,iPose.z,p.y);
  else if(k==5) turn(p,n,nk,iPose.w);
  else if(k==6){ on=step(.05,iStyle.x); p.y=1.1-(1.1-p.y)*mix(.35,1.,iStyle.x); p.z*=1.14; p.x*=.95+.05*sin(atan(p.z,p.x)*9.); p.y+=.03*sin(atan(p.z,p.x)*5.)*step(p.y,.5); turn(p,n,vec2(0.,1.),iStyle.w>.5?1.15*smoothstep(1.,.7,p.y):iStyle.w<-.01?-1.7*iStyle.w*smoothstep(1.,.6,p.y):mix(stride(iGait.x+.5).x-iPose.x,stride(iGait.x).x+iPose.x,smoothstep(-.12,.12,p.z))*.72*smoothstep(1.02,.7,p.y)); }
  else if(k==7){ on=1.-step(.5,abs(iStyle.z-1.)); arm(p,n,iPose.z,0.); } else if(k==8){ on=1.-step(.5,abs(iStyle.z-2.)); arm(p,n,iPose.z,0.); }
  else if(k==9){ on=1.-step(.5,abs(iStyle.z-3.)); turn(p,n,nk,iPose.w); }
  else { on=1.-step(.5,abs(iStyle.y-float(k-9))); turn(p,n,nk,iPose.w); }
  if(tone>7.5&&tone<9.5&&bare<.5) p+=n*.008;
  // shoulders turn against the hips, weight goes over the standing foot, and the body leans into its speed
  float c1=cos(iGait.x*6.2832)*iGait.z*.42, tw=(k==0||k==3||k==4)?-c1*.3*smoothstep(1.,1.4,p.y):(k==1||k==2||k==6)?c1*.12*smoothstep(.5,.95,p.y):0., tc=cos(tw), ts=sin(tw);
  p.xz=mat2(tc,-ts,ts,tc)*p.xz; n.xz=mat2(tc,-ts,ts,tc)*n.xz;
  p.y+=p.z*cos((iGait.x-.2)*6.2832)*iGait.z*(.11*smoothstep(.55,.92,p.y)*smoothstep(1.2,1.02,p.y)-.05*smoothstep(1.2,1.4,p.y)*step(p.y,1.5)); // the hip drops on the side of the swinging leg, the shoulders answer
  p.z+=cos((iGait.x-.3)*6.2832)*iGait.z*.02*smoothstep(0.,.9,p.y); if(iStyle.w<.5) p.y+=stride(iGait.x).w; p.x+=max(0.,p.y-.92)*iGait.w;
  p*=on;
}`
const TONE = `int tk=int(piece.y+.5); vec3 shoe=vec3(.045,.03,.022); vTone=tk==0?iSkin:tk==1?iTop:tk==2?iBot:tk==3?iHair:tk==4?vec3(.02,.014,.012):tk==5?vec3(.55,.8,1.):tk==6?vec3(.22,.13,.07):tk==8?(bare>.5?iSkin:iTop):tk==9?(bare>.5?iSkin:iBot):tk==10?(bare>.5?iSkin:shoe):vec3(.3,.28,.27); vLit=tk==5?1.:0.;`
let gaitMap: THREE.DataTexture | null = null
function gaitTexture() {
  const t = new THREE.DataTexture(Uint16Array.from(table(), THREE.DataUtils.toHalfFloat), N, ROWS, THREE.RGBAFormat, THREE.HalfFloatType) // half floats, because every card can blend between them
  t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t
}
function materials(bare: boolean) {
  const m = new THREE.MeshStandardMaterial({ roughness: .72 }), V = `#include <common>\nuniform float bare;` + VERT, u = { value: bare ? 1 : 0 }, map = { value: gaitMap ??= gaitTexture() }
  m.onBeforeCompile = s => {
    s.uniforms.bare = u; s.uniforms.gaitMap = map
    s.vertexShader = s.vertexShader.replace('#include <common>', V).replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal; vec3 pp=position; pose(pp,objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed=pp;' + TONE)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone; varying float vLit;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vTone;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vTone*vLit*1.3;')
  }
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  d.onBeforeCompile = s => { s.uniforms.bare = u; s.uniforms.gaitMap = map; s.vertexShader = s.vertexShader.replace('#include <common>', V).replace('#include <begin_vertex>', 'vec3 transformed=position; vec3 dn=normal; pose(transformed,dn);') }
  return { m, d }
}
let badge: THREE.Texture | null = null
function drawBadge() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.fillStyle = '#c22a1e'; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.fill()
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(56, 28, 16, 44, 8); g.fill(); g.beginPath(); g.arc(64, 92, 10, 0, 7); g.fill()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
let shape: THREE.BufferGeometry | null = null; const shared: { m: THREE.Material; d: THREE.Material }[] = []

export class Crowd {
  list: Person[] = []; R = rng(21); mesh!: THREE.InstancedMesh; pose!: THREE.InstancedBufferAttribute; gait!: THREE.InstancedBufferAttribute; style!: THREE.InstancedBufferAttribute
  static blows: Blow[] = [] // people knocked down since the game last looked
  static hittable = false // only while the player is the one driving
  private fallen: Person[] = []; private phys!: RAPIER.World; private rap!: typeof RAPIER
  static wake = 0 // 0..1: how far people look up from what they were doing (the ending)
  constructor(public t: Terrain, public era: Era) {}
  cloth(over: Partial<Cloth> = {}): Cloth {
    const p = PAL[this.era], pick = <T>(a: T[]) => a[this.R() * a.length | 0]
    return { skin: SKIN[this.R() * p.skin | 0], top: pick(p.top), bot: pick(p.bot), hair: pick(HAIR), skirt: pick(p.skirt), hat: pick(p.hat), ...over }
  }
  add(x: number, z: number, act: Act, ry: number, o: Partial<Omit<Person, 'cloth'>> & { cloth?: Partial<Cloth> } = {}) {
    const p: Person = { night: null, ...o, x, z, act, ry, cloth: this.cloth(o.cloth), s: (o.s ?? 1) * (.94 + this.R() * .12), cx: x, cz: z, cr: ry, dx: 0, dz: 0, ph: this.R() * 6, fear: 0, calm: 0, run: 0, lx: x, lz: z, v: 0, step: this.R(), amp: 0, jog: 0, tv: 0, child: (o.s ?? 1) < .8, down: false, lane: 0, side: 0, rest: 0, wait: 0, up: 0, mark: 0, lq: new THREE.Quaternion(), lc: new THREE.Vector3() }
    this.list.push(p); return p
  }
  /** n people around a point, facing it. */
  ring(x: number, z: number, r: number, n: number, act: Act, o: Parameters<Crowd['add']>[4] = {}) { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + .3; this.add(x + Math.cos(a) * r, z + Math.sin(a) * r, act, Math.PI - a, o) } return this }
  walk(pts: V2[], n: number, o: Parameters<Crowd['add']>[4] & { closed?: boolean } = {}) { const t = new Track(o.closed ? pts : [...pts, ...pts.slice(1, -1).reverse()]); const peers: Person[] = []
    for (let i = 0; i < n; i++) { const p = this.add(pts[0][0], pts[0][1], 'stand', 0, { ...o, track: t, off: this.R() * t.len, sp: .9 + this.R() * .5 }); p.peers = peers; p.lane = p.side = .3 + this.R() * .9; if (i % 3 === 1 && o.act !== 'phone') p.mate = peers[i - 1]; peers.push(p) } // people who know each other walk side by side
    return this }
  play(x: number, z: number, r: number, n: number, o: Parameters<Crowd['add']>[4] = {}) { for (let i = 0; i < n; i++) this.add(x, z, 'stand', 0, { s: .66, ...o, play: [x, z, r * (.6 + this.R() * .5)], off: i / n * 6.28 + this.R(), sp: (i % 3 ? 1 : -1) * (.5 + this.R() * .25) }); return this }
  build(group: THREE.Group, R: typeof RAPIER, phys: RAPIER.World, body: Float32Array) {
    this.rap = R; this.phys = phys
    shape ??= figure(body); const bare = this.era === 'stone' ? 1 : 0, mat = shared[bare] ??= materials(!!bare)
    const n = this.list.length, g = shape.clone(), c = new THREE.Color()
    for (const [name, key] of [['iSkin', 'skin'], ['iTop', 'top'], ['iBot', 'bot'], ['iHair', 'hair']] as const) { const a = new Float32Array(n * 3); this.list.forEach((p, i) => c.set(p.cloth[key]).toArray(a, i * 3)); g.setAttribute(name, new THREE.InstancedBufferAttribute(a, 3)) }
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.style = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
    this.gait = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.gait.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iGait', this.gait)
    this.pose.setUsage(THREE.DynamicDrawUsage); this.style.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPose', this.pose); g.setAttribute('iStyle', this.style)
    this.mesh = new THREE.InstancedMesh(g, mat.m, n); this.mesh.customDepthMaterial = mat.d; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
    group.add(this.mesh)
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private k = new THREE.Vector3()
  /** The car hits someone: they become a loose body in the physics world, and everyone nearby runs. */
  private knock(p: Person, car: Near) {
    const { rap: R, phys } = this, d = this.t.def, x = p.cx + p.dx, z = p.cz + p.dz, h = p.s, j = () => Math.random() - .5, up = Math.min(5.5, 1.6 + car.speed * .2)
    this.q.setFromEuler(this.e.set(0, p.cr, 0, 'YXZ'))
    const b = p.body = phys.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x + d.cx, (p.y ?? this.t.at(x, z)) + MID * h + .15, z + d.cz).setRotation(this.q).setLinearDamping(.25).setAngularDamping(2).setCcdEnabled(true))
    phys.createCollider(R.ColliderDesc.capsule(.55 * h, .26 * h).setMass(.32).setFriction(.9).setRestitution(.1), b)
    b.setLinvel({ x: car.vx * .95 + j() * 1.5, y: up, z: car.vz * .95 + j() * 1.5 }, true)
    b.setAngvel({ x: car.vz * .45 + j() * 3, y: j() * 5, z: -car.vx * .45 + j() * 3 }, true)
    p.down = true; p.rest = p.up = 0; p.wait = 2.5 + Math.random() * 3; p.mark = MARK; p.mate = undefined; Crowd.blows.push({ x: x + d.cx, y: car.y, z: z + d.cz, speed: car.speed }); this.fallen.push(p); for (const q of this.list) if (Math.hypot(q.cx + q.dx - x, q.cz + q.dz - z) < 18 && !q.fear) { q.calm = .12 + Math.random() * .5; q.fear = 4 + Math.random() * 2 }
    // ponytail: the oldest bodies stop being solid but stay where they fell
    const solid = this.fallen.filter(f => f.body); if (solid.length > BODIES) { phys.removeRigidBody(solid[0].body!); solid[0].body = undefined }
  }
  /** Draw someone who has been hit: limbs loose while they tumble, then a rest, then back on their feet. */
  private lie(p: Person, i: number, t: number, dt: number, car: Near) {
    const b = p.body, d = this.t.def; let v = 0
    if (b) { const o = b.translation(), l = b.linvel(); v = Math.hypot(l.x, l.y, l.z); p.lq.copy(b.rotation() as THREE.Quaternion); p.lc.set(o.x - d.cx, o.y, o.z - d.cz); if (o.y < -5) { this.phys.removeRigidBody(b); p.body = undefined } }
    if (p.up > 0) return this.rise(p, i, dt)
    const f = Math.min(1, v / 7), w = Math.sin(t * 15 + p.ph) * f; if (v < .5) p.rest += dt; else p.rest += dt * .25
    if (p.rest > p.wait && Math.hypot(p.lc.x - car.x, p.lc.z - car.z) > 3) {
      if (p.body) { this.phys.removeRigidBody(p.body); p.body = undefined }
      this.fallen = this.fallen.filter(q => q !== p); if (this.t.at(p.lc.x, p.lc.z) < 0) { p.down = false; p.dx = p.dz = 0; return } // fell in the sea: found again at home
      p.up = 1e-3
    }
    this.v.set(0, -MID * p.s, 0).applyQuaternion(p.lq).add(p.lc); this.mesh.setMatrixAt(i, this.m.compose(this.v, p.lq, this.k.setScalar(p.s)))
    this.gait.setXYZW(i, .3, 0, 0, 0); this.pose.setXYZW(i, w * .8, 1.1 + w * 1.3, 2 - w * 1.1, -.25 + w * .5); this.style.setXYZW(i, p.cloth.skirt, p.cloth.hat, 0, 0)
  }
  /** Curl up from the ground onto the feet, steady for a moment, then stand. */
  private rise(p: Person, i: number, dt: number) {
    p.up = Math.min(1, p.up + dt / 2.6); const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x) }, k = p.up, a = ease(k / .48), c = k < .56 ? a : 1 - ease((k - .56) / .44)
    const head = this.v.set(0, 1, 0).applyQuaternion(p.lq), hx = head.x, hz = head.z, back = this.k.set(1, 0, 0).applyQuaternion(p.lq).y > 0 ? -1 : 1, yaw = Math.atan2(-hz * back, hx * back) // from the back you sit up facing your feet, from the front you push up
    const x = p.lc.x, z = p.lc.z, y = this.t.at(x, z), hip = lerp(p.lc.y, y + (.42 * Math.cos(2.1 * c) + .41 * Math.cos(.3 * c) + .09) * p.s, a)
    this.q.setFromEuler(this.e.set(0, yaw, 0, 'YXZ')); this.q.slerpQuaternions(p.lq, this.q.clone(), a)
    this.v.set(0, -.92 * p.s, 0).applyQuaternion(this.q); this.v.x += x; this.v.y += hip; this.v.z += z
    this.mesh.setMatrixAt(i, this.m.compose(this.v, this.q, this.k.setScalar(p.s))); this.gait.setXYZW(i, .3, 0, 0, .45 * c * a)
    this.pose.setXYZW(i, 0, lerp(1.1, 1.3 * c, a), lerp(2, .9 * c, a), lerp(-.25, -.3 * c, a)); this.style.setXYZW(i, p.cloth.skirt, p.cloth.hat, 0, -Math.max(c, .011))
    if (k >= 1) { p.down = false; p.dx = x - p.cx; p.dz = z - p.cz; p.lx = x; p.lz = z; p.cr = yaw; p.v = p.amp = p.jog = p.run = p.fear = 0 }
  }
  /** A small mark over anyone who has been hit. It fades some time after they are up again. */
  private flag(p: Person, x: number, y: number, z: number, t: number, gone: number) {
    if (p.mark <= 0 || gone) { if (p.tag) { p.tag.removeFromParent(); p.tag.material.dispose(); p.tag = undefined } return }
    if (!p.tag) { p.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: badge ??= drawBadge(), toneMapped: false, fog: false, depthWrite: false })); this.mesh.parent!.add(p.tag) }
    p.tag.position.set(x, y + .06 * Math.sin(t * 3 + p.ph), z); p.tag.scale.setScalar(.52); p.tag.material.opacity = clamp(p.mark / 2.5)
  }
  /** Walk along a path as people do: on the right, not in single file, beside a friend, going round anyone slower. */
  private stroll(p: Person, dt: number, t: number, want: number) {
    const T = p.track!, m = p.mate; if (m?.down) p.mate = undefined
    let goal = p.side + .16 * Math.sin(t * .13 + p.ph * 3)
    if (p.mate) { goal = m!.lane + (m!.side > .75 ? -.72 : .72); want = 0; p.tv = m!.tv; p.off = m!.off! - .12 }
    else {
      for (const o of p.peers!) if (o !== p && o.mate !== p && !o.down) { const gap = ((o.off! - p.off!) % T.len + T.len) % T.len; if (gap > 0 && gap < 2.2 && Math.abs(o.lane - p.lane) < .6) { goal = o.lane + (o.lane > .8 ? -.75 : .75); if (gap < .9) want = Math.min(want, o.tv * .9) } }
      p.tv = lerp(p.tv, want, Math.min(1, dt * 3)); p.off = p.off! + p.tv * dt
    }
    p.lane += clamp(goal - p.lane, -.45 * dt, .45 * dt)
    // corners are cut a little, and turning round takes a moment
    const a = T.at(p.off! - .8), b = T.at(p.off! + .8), h = T.at(p.off!)[2]; p.th ??= h; const turn = angDiff(p.th, h); p.th += clamp(turn * Math.min(1, dt * 4), -1.9 * dt, 1.9 * dt)
    p.cx = (a[0] + b[0]) / 2 + Math.sin(p.th) * p.lane; p.cz = (a[1] + b[1]) / 2 + Math.cos(p.th) * p.lane
  }
  /** car position is island-local. */
  update(dt: number, t: number, hour: number, car: Near) {
    const wake = Crowd.wake
    this.list.forEach((p, i) => {
      if (p.down) { this.lie(p, i, t, dt, car); return this.flag(p, p.lc.x, p.lc.y + (.9 + .95 * p.up) * p.s, p.lc.z, t, 0) }
      let act = p.act, tx = p.x, tz = p.z, tr = p.ry, walking = 0, hide = false
      const awake = p.hours ? within(hour, ...p.hours) : this.era === 'modern' || this.era === 'ai' ? true : within(hour, 5.6, 20.6)
      const jx = p.cx + p.dx - car.x, jz = p.cz + p.dz - car.z, jd = Math.hypot(jx, jz)
      if (!awake) { if (p.night) { tx = p.night.x; tz = p.night.z; tr = p.night.ry ?? tr; act = p.night.act } else hide = true }
      if (awake && p.track) {
        this.stroll(p, dt, t, jd > 2.4 && wake < .6 ? p.sp! * (1 - wake) * (1 + .07 * Math.sin(t * .23 + p.ph)) : 0); tr = p.th!; walking = jd > 2.4 && wake < .6 ? 1 : 0; act = p.act
      } else if (awake && p.play) {
        const [x, z, r] = p.play; p.off! += p.sp! * dt * 1.5; const w = r * (1 + .35 * Math.sin(p.off! * 3 + p.ph)); const nx = x + Math.cos(p.off!) * w, nz = z + Math.sin(p.off!) * w; tr = Math.atan2(-(nz - p.cz), nx - p.cx); p.cx = nx; p.cz = nz; walking = 2
      } else {
        const d = Math.hypot(tx - p.cx, tz - p.cz)
        if (d > .15) { const s = Math.min(1, dt * 1.6 / d); tr = Math.atan2(-(tz - p.cz), tx - p.cx); p.cx += (tx - p.cx) * s; p.cz += (tz - p.cz) * s; walking = 1; act = 'stand' }
      }
      // step out of the way of the car
      let alarm = 0
      const fast = car.speed > 3, off = Math.hypot(p.dx, p.dz), move = (x: number, z: number, v: number) => { const l = Math.hypot(x, z) || 1; p.dx += x / l * v * dt; p.dz += z / l * v * dt }
      p.calm = Math.max(0, p.calm - dt); if (!p.calm) p.fear = Math.max(0, p.fear - dt); p.run = lerp(p.run, p.fear > 0 && !p.calm ? 1 : 0, Math.min(1, dt * 4)) // a moment to notice, then up to speed
      if (hide) { /* indoors */ }
      else if (p.child || !Crowd.hittable || !fast) {
        // children always get clear, and nobody is hurt by a slow car or by the autopilot
        if (p.child && fast && jd < 3 + car.speed * .3) { const s = Math.sign(jz * car.vx - jx * car.vz) || 1; move(-car.vz * s, car.vx * s, 9); alarm = 1 }
        if (jd < 3) { move(jx, jz, (3 - jd) * (2.5 + car.speed)); alarm = car.speed > 2 ? 1 : 0 }
      } else {
        const c = Math.cos(car.yaw), s = -Math.sin(car.yaw)
        if (Math.abs(jx * c + jz * s) < 1.65 && Math.abs(jz * c - jx * s) < 1.05 && Math.abs(car.y - 1 - (p.y ?? this.t.at(p.cx + p.dx, p.cz + p.dz))) < 1.6) { this.knock(p, car); return this.lie(p, i, t, 0, car) }
        if (jd < 2 + car.speed * .35) { move(jx, jz, 2.4); alarm = 1 }
      }
      if (p.fear > 0 && !p.calm && !hide && !alarm) { if (off < 9) { move(jx, jz, 3.7 * p.run); tr = Math.atan2(-jz, jx); walking = 2 } }
      else if (!alarm && jd > 3 && off > .05) { move(-p.dx, -p.dz, Math.min(1.4, off / (dt || 1))); if (!walking) { tr = Math.atan2(p.dz, -p.dx); walking = 1 } }
      if (wake > .5 && !hide) tr = Math.atan2(jz, -jx)
      // the stride comes from the ground actually covered, so feet stay where they are put
      const gx = p.cx + p.dx, gz = p.cz + p.dz, mx = gx - p.lx, mz = gz - p.lz, md = Math.hypot(mx, mz), real = dt > 0 && md < 1 ? md / dt : 0; p.lx = gx; p.lz = gz
      p.v = lerp(p.v, Math.min(real, 6), Math.min(1, dt * 9)); const pace = p.v / p.s, going = pace > .22 && !hide
      p.jog = lerp(p.jog, going ? clamp((pace - 2) / .6) : 0, Math.min(1, dt * 6)); p.amp = lerp(p.amp, going ? 1 : 0, Math.min(1, dt * 7))
      if (p.amp > .02) p.step = (p.step + Math.min(2.4, pace / strideLength(pace)) * dt) % 1
      if (going && md > .002 && !(wake > .5)) tr = Math.atan2(-mz, mx)
      p.cr += angDiff(p.cr, tr) * Math.min(1, dt * (going ? 9 : 4))
      const w = Math.sin(t * (walking === 2 ? 13 : 8) * (p.sp ? Math.abs(p.sp) * .5 + .6 : 1) + p.ph), b = Math.sin(t * 2 + p.ph)
      const sw = Math.cos((p.step - .05) * 6.2832) * p.amp * lerp(.1 + .28 * Math.min(1.6, pace), .85, p.jog) * (.8 + .07 * p.ph), still = 1 - p.amp
      if (going && !walking) walking = 1
      let leg = 0, al = -sw + still * b * .03, ar = p.prop === 3 ? 3 + b * .02 : sw - still * b * .03, head = b * .04 - p.jog * .1, sit = 0, lie = 0, hop = 0
      const phone = () => { ar = 1.25; al = .35; head = -.5 }
      if (!walking || act === 'phone') switch (act) {
        case 'talk': al = .5 + Math.sin(t * 3 + p.ph) * .5; ar = .2; head = Math.sin(t * 2.4 + p.ph) * .1; break
        case 'sit': sit = 1; al = ar = .7; break
        case 'work': { const k = (Math.sin(t * 5 + p.ph) + 1) / 2; ar = .7 + k * 1.5; al = .5; head = -.25; break }
        case 'knead': al = .9 + w * .25; ar = .9 - w * .25; head = -.35; break
        case 'dance': al = 2 + b * .7; ar = 2 - b * .7; hop = Math.abs(Math.sin(t * 5 + p.ph)) * .16; leg = w * .3; break
        case 'phone': phone(); break
        case 'sitphone': sit = 1; phone(); break
        case 'lie': lie = 1; break
        case 'wave': ar = 2.6 + Math.sin(t * 8 + p.ph) * .35; break
        case 'look': head = .3; break
        case 'arms': al = ar = 1.5; break
      }
      if (alarm && !going) { al = ar = 2.3 + w * .15; head = .1 }
      if (p.mark > 0) { p.mark -= dt; if (p.mark > MARK - 3.5 && !going) { ar = 2.9; head = -.2 } } // rubbing a sore head
      if (wake > 0 && !lie) { const k = clamp(wake * 2.2 - (i % 7) * .16); head = lerp(head, .12, k); ar = lerp(ar, 0, k * .7) }
      const x = p.cx + p.dx, z = p.cz + p.dz, y = (p.y !== undefined && Math.hypot(p.dx, p.dz) < 1.5 ? p.y : this.t.at(x, z)) + hop * p.s - sit * (this.era === 'stone' ? .72 : .5) * p.s + lie * .22, s = hide ? 0 : p.s; this.flag(p, x, y + 2.1 * p.s, z, t, hide ? 1 : 0)
      this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(0, p.cr, lie * 1.5, 'YXZ')), this.k.set(s, s, s)); this.mesh.setMatrixAt(i, this.m)
      this.gait.setXYZW(i, p.step, rowOf(pace), sit || lie ? 0 : p.amp, sit || lie ? 0 : p.amp * .03 + p.jog * .14 + still * Math.sin(t * .7 + p.ph) * .012); this.pose.setXYZW(i, leg, al, ar, head); this.style.setXYZW(i, p.cloth.skirt, p.cloth.hat, p.prop ?? (act === 'phone' || act === 'sitphone' ? 1 : act === 'work' ? 2 : 0), sit * (this.era === 'stone' ? 2 : 1))
    })
    this.mesh.instanceMatrix.needsUpdate = this.gait.needsUpdate = this.pose.needsUpdate = this.style.needsUpdate = true
  }
}
