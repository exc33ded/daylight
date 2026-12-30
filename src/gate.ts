import * as THREE from 'three'
import { BRIDGES, DECK } from './layout.ts'

/** The colour of the age waiting on the far side of each bridge. */
export const GATE = ['#ffc861', '#ff8a4a', '#5fb4ff', '#8ff5e0', '#ffc861']
const HIGH = 17, FRAG = `
uniform float t,hit,near; uniform vec2 at,size; uniform vec3 c; varying vec2 v;
void main(){
  vec2 p=v*size; float d=length(p-at);
  // rings running out from the point the car went through
  float front=hit*26., ring=0.; for(int i=0;i<3;i++){ float q=d-front+float(i)*2.6; ring+=exp(-q*q*2.2)/(1.+float(i)); }
  ring*=step(0.,hit)*max(0.,1.-hit/1.6);
  float glow=step(0.,hit)*exp(-d*.35)*max(0.,1.-hit*1.6);
  // up close it is only just there, like heat over a road
  float haze=(.5+.5*sin(p.x*1.7+sin(p.y*1.3+t*1.6)*1.8+t*.9))*(.5+.5*sin(p.y*2.1-t*1.3+sin(p.x*.9)*1.5));
  float rim=smoothstep(.9,1.,abs(v.x*2.)); float fade=smoothstep(1.,.35,v.y);
  gl_FragColor=vec4(c,clamp((near*(.05+haze*.2+rim*.5)+ring*.95+glow*.8)*fade,0.,1.));
  #include <colorspace_fragment>
}`

/** An unseen wall across the middle of every bridge. It ripples when the car goes through. */
export class Gates {
  list = BRIDGES.map((b, i) => {
    const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], L = Math.hypot(dx, dz), w = b.w + 1
    const u = { t: { value: 0 }, hit: { value: -1 }, near: { value: 0 }, at: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2(w, HIGH) }, c: { value: new THREE.Color(GATE[i]) } }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, HIGH).translate(0, HIGH / 2, 0), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 v; void main(){ v=vec2(uv.x-.5,uv.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: FRAG }))
    mesh.position.set((b.a[0] + b.b[0]) / 2, DECK, (b.a[1] + b.b[1]) / 2); mesh.rotation.y = Math.atan2(dx, dz); mesh.visible = false
    return { mesh, u, ux: dx / L, uz: dz / L, w, side: 0 }
  })
  constructor(scene: THREE.Scene, private free: boolean) { for (const g of this.list) scene.add(g.mesh) }
  /** Returns the bridge whose wall was just crossed, or -1. */
  update(dt: number, t: number, p: THREE.Vector3) {
    let crossed = -1
    this.list.forEach((g, i) => {
      const x = p.x - g.mesh.position.x, z = p.z - g.mesh.position.z, along = x * g.ux + z * g.uz, across = x * g.uz - z * g.ux, d = Math.hypot(x, z), side = Math.sign(along)
      if (g.side && side && side !== g.side && Math.abs(across) < g.w / 2 + .5 && Math.abs(along) < 4) { crossed = i; g.u.hit.value = 0; g.u.at.value.set(across, Math.max(1, p.y - DECK)) }
      g.side = side; if (g.u.hit.value >= 0) { g.u.hit.value += dt; if (g.u.hit.value > 1.6) g.u.hit.value = -1 }
      g.u.t.value = t; g.u.near.value = THREE.MathUtils.smoothstep(d, 8, 60) * -1 + 1; g.mesh.visible = (i < 4 || this.free) && (d < 60 || g.u.hit.value >= 0)
    })
    return crossed
  }
}
