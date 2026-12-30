import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import type { Models } from './real.ts'
import { clamp, lerp, smooth } from './util.ts'
// Suspension and wheel set-up adapted from Bruno Simon's folio-2025 (MIT, see THIRD-PARTY.md).
const WHEELS = [[.92, .74], [.92, -.74], [-.92, .74], [-.92, -.74]], RAD = .42, REST = .62

export class Car {
  body: RAPIER.RigidBody; ctrl: RAPIER.DynamicRayCastVehicleController
  group = new THREE.Group(); chassis = new THREE.Group(); wheels: THREE.Group[] = []; ups: THREE.Object3D[] = []
  lamp = new THREE.SpotLight('#ffe2a8', 0, 60, .62, .6, 1.2)
  pos = new THREE.Vector3(); quat = new THREE.Quaternion(); fwd = new THREE.Vector3(1, 0, 0); yaw = 0
  speed = 0; along = 0; ground = 0; slip = 0; steer = 0; boost = 0; spin = 0; flipped = 0
  input = { gas: 0, turn: 0, brake: false, boost: false }
  top = 14; topBoost = 24; engaged = true; stun = 0; coast = .035; private hopT = 0; private sure = false
  private p0 = new THREE.Vector3(); private q0 = new THREE.Quaternion(); private p1 = new THREE.Vector3(); private q1 = new THREE.Quaternion()
  constructor(R: typeof RAPIER, public world: RAPIER.World, model: Models['car']) {
    this.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setCanSleep(false).setAngularDamping(.6))
    world.createCollider(R.ColliderDesc.cuboid(1.3, .3, .72).setTranslation(0, -.12, 0).setFriction(.25).setRestitution(.15).setMassProperties(2.5, { x: 0, y: -.45, z: 0 }, { x: .8, y: 2, z: 1.6 }, { x: 0, y: 0, z: 0, w: 1 }), this.body)
    world.createCollider(R.ColliderDesc.cuboid(.65, .3, .6).setTranslation(-.34, .4, 0).setFriction(.25).setDensity(0), this.body)
    const c = this.ctrl = world.createVehicleController(this.body)
    WHEELS.forEach(([x, z], i) => {
      c.addWheel({ x, y: 0, z }, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }, REST, RAD)
      c.setWheelFrictionSlip(i, 1.15); c.setWheelMaxSuspensionForce(i, 150); c.setWheelMaxSuspensionTravel(i, 1); c.setWheelSideFrictionStiffness(i, 2.2)
      c.setWheelSuspensionCompression(i, 5); c.setWheelSuspensionRelaxation(i, 3); c.setWheelSuspensionStiffness(i, 30)
    })
    this.chassis.add(model.body); for (let l = 2; l <= 5; l++) this.chassis.add(this.ups[l] = model['up' + l])
    for (let i = 0; i < 4; i++) { const w = new THREE.Group(); w.add(model['wheel' + i]); this.wheels.push(w); this.chassis.add(w) }
    this.lamp.position.set(1.3, .3, 0); this.lamp.target.position.set(12, -1.4, 0); this.chassis.add(this.lamp, this.lamp.target); this.group.add(this.chassis)
  }
  setLevel(l: number) { this.ups.forEach((m, i) => m.visible = i <= l) }
  place(x: number, y: number, z: number, yaw: number) {
    this.body.setTranslation({ x, y, z }, true); this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true)
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    this.read(); this.p0.copy(this.p1); this.q0.copy(this.q1); this.sync(1, 0); this.flipped = 0
  }
  /** Moves the car straight up without disturbing how it is driving. */
  lift(h: number) { const t = this.body.translation(); this.body.setTranslation({ x: t.x, y: t.y + h, z: t.z }, true); this.p0.y += h; this.p1.y += h; this.pos.y += h; this.chassis.position.y += h }
  /** The car takes a blow at a point on its body: it loses speed, dips its nose, and twists if hit off centre. */
  recoil(x: number, z: number, share: number) {
    const b = this.body, v = b.linvel(), m = b.mass(), rx = x - this.p1.x, rz = z - this.p1.z, side = clamp(-rx * this.fwd.z + rz * this.fwd.x, -1, 1), dir = Math.sign(this.along) || 1, hit = Math.min(1, this.speed / 14)
    b.applyImpulse({ x: -v.x * m * share, y: 0, z: -v.z * m * share }, true); this.stun = .3
    // around the car's own axes: nose down (about its side), and round towards the side that was hit
    const a = b.angvel(), dip = -1.9 * hit * dir, yaw = -side * .9 * hit * dir, roll = side * .9 * hit
    b.setAngvel({ x: a.x - this.fwd.z * dip + this.fwd.x * roll, y: a.y + yaw, z: a.z + this.fwd.x * dip + this.fwd.z * roll }, true)
  }
  /** For the open sheet: more grip, stops sooner when you let go, and keeps itself level in the air. */
  steady() { this.sure = true; this.coast = .11; for (let i = 0; i < 4; i++) { this.ctrl.setWheelFrictionSlip(i, 2.1); this.ctrl.setWheelSideFrictionStiffness(i, 2.6) } }
  /** Springs off the ground. Returns false if it is not standing on anything. */
  hop() { if (this.ground < 2 || this.hopT > 0) return false; const v = this.body.linvel(); this.hopT = .5; this.body.setLinvel({ x: v.x, y: Math.max(0, v.y) + 6.6, z: v.z }, true); return true }
  private read() { this.p1.copy(this.body.translation() as THREE.Vector3); this.q1.copy(this.body.rotation() as THREE.Quaternion) }
  step(dt: number) {
    const i = this.input, c = this.ctrl
    this.boost = lerp(this.boost, i.boost && i.gas > 0 ? 1 : 0, dt * 6)
    const top = i.gas < 0 ? 7 : lerp(this.top, Math.max(this.top, this.topBoost), this.boost)
    this.stun = Math.max(0, this.stun - dt); this.hopT -= dt
    let force = (this.stun > 0 ? .15 : 1) * i.gas * (1 + this.boost * 1.2) * 4.6 * smooth(top + .8, top - 2.5, Math.abs(this.along)), brake = i.brake ? .5 : i.gas ? 0 : this.coast
    if (this.along * i.gas < -.8) { brake = .3; force = 0 }
    if (Math.abs(this.along) > top + 1.5) brake = Math.max(brake, .12)
    this.steer = lerp(this.steer, i.turn * lerp(.56, .2, clamp(Math.abs(this.along) / 24)), dt * 9)
    for (let w = 0; w < 4; w++) { c.setWheelEngineForce(w, force); c.setWheelBrake(w, brake); c.setWheelSteering(w, w < 2 ? this.steer : 0) }
    this.p0.copy(this.p1); this.q0.copy(this.q1); c.updateVehicle(dt)
  }
  after(dt: number) {
    this.read(); const v = this.body.linvel(); this.fwd.set(1, 0, 0).applyQuaternion(this.q1)
    this.speed = Math.hypot(v.x, v.z); this.along = v.x * this.fwd.x + v.z * this.fwd.z
    this.slip = Math.abs(-v.x * this.fwd.z + v.z * this.fwd.x); this.ground = 0
    for (let w = 0; w < 4; w++) if (this.ctrl.wheelIsInContact(w)) this.ground++
    const up = 1 - 2 * (this.q1.x ** 2 + this.q1.z ** 2); this.flipped = up < .35 ? this.flipped + dt : 0
    // a gentle push upright in the air, so jumps land well
    if (this.ground === 0 && up > .2) {
      const a = this.body.angvel(); this.body.setAngvel({ x: a.x * .97, y: a.y * .99, z: a.z * .97 }, true)
      // the car's own up direction, tipped back towards straight up; steering turns it a little
      if (this.sure) { const q = this.q1, ux = 2 * (q.x * q.y - q.w * q.z), uz = 2 * (q.y * q.z + q.w * q.x), k = dt * 14; this.body.setAngvel({ x: a.x * .95 - uz * k, y: a.y * .97 + this.input.turn * dt * 2.5, z: a.z * .95 + ux * k }, true) }
    }
  }
  sync(a: number, dt: number) {
    this.pos.lerpVectors(this.p0, this.p1, a); this.quat.slerpQuaternions(this.q0, this.q1, a); this.chassis.position.copy(this.pos); this.chassis.quaternion.copy(this.quat)
    const f = new THREE.Vector3(1, 0, 0).applyQuaternion(this.quat); this.yaw = Math.atan2(-f.z, f.x); this.spin -= this.along * dt / RAD
    this.wheels.forEach((w, i) => { const l = this.ctrl.wheelSuspensionLength(i) ?? REST; w.position.set(WHEELS[i][0], lerp(w.position.y, -l, dt ? .5 : 1), WHEELS[i][1]); w.rotation.set(0, i < 2 ? this.steer : 0, 0); w.children[0].rotation.z = this.spin })
  }
}
/** The car as a technical drawing, for the ending. */
export function blueprintCar(model: Models['car']) {
  const line = new THREE.LineBasicMaterial({ color: '#dff1ff', transparent: true, opacity: .8 }), thin = new THREE.LineBasicMaterial({ color: '#8fc4ff', transparent: true, opacity: .65 }), chassis = new THREE.Group()
  // paper-coloured faces hide the lines behind them, as on a real drawing
  const paper = new THREE.MeshBasicMaterial({ color: '#0b2f78', polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 1.5 }), part = (o: THREE.Object3D, src: THREE.Object3D) => src.traverse(m => { if (m instanceof THREE.Mesh) o.add(new THREE.Mesh(m.geometry, paper), new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 32), line)) })
  part(chassis, model.body)
  const wheels = [0, 1, 2, 3].map(i => { const w = new THREE.Group(), spin = new THREE.Group(); part(spin, model['wheel' + i]); w.add(spin); chassis.add(w); return w })
  const dim: number[] = [], tick = (x: number, y: number, z: number) => dim.push(x - .07, y - .07, z, x + .07, y + .07, z)
  dim.push(-1.33, -1.25, 1.35, 1.33, -1.25, 1.35, -1.33, -1.35, 1.35, -1.33, -.5, 1.35, 1.33, -1.35, 1.35, 1.33, -.5, 1.35, -1.75, -.9, 1.35, -1.75, .7, 1.35, -1.85, .7, 1.35, -1.1, .7, 1.35); tick(-1.33, -1.25, 1.35); tick(1.33, -1.25, 1.35); tick(-1.75, .7, 1.35); tick(-1.75, -.9, 1.35)
  for (const x of [.92, -.92]) dim.push(x - .7, -.62, 1.05, x + .7, -.62, 1.05, x, -1.3, 1.05, x, .1, 1.05)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(dim, 3)); chassis.add(new THREE.LineSegments(g, thin))
  return { chassis, wheels }
}
