import * as THREE from 'three'
import { smooth } from './util.ts'
import { blueprintCar, type Car } from './car.ts'
import type { Models } from './real.ts'
type P = [number, number]
/** Cracks drawn over the screen. They fade as resistance falls, so the glass really does heal. */
export class Cracks {
  g: CanvasRenderingContext2D; lines: { at: number; pts: P[]; w: number }[] = []; shards: { p: P[]; c: P; v: P; a: number; s: number }[] = []; img: HTMLCanvasElement | null = null; T = 0; last = -1
  constructor(public cv: HTMLCanvasElement) { this.g = cv.getContext('2d')! }
  size() { const d = Math.min(devicePixelRatio, 1.5); this.cv.width = innerWidth * d; this.cv.height = innerHeight * d; this.last = -1 }
  hit(r: number) {
    const W = 1, seed: P = this.lines.length && Math.random() < .8 ? this.pick() : [.5 + (Math.random() - .5) * .7, .5 + (Math.random() - .5) * .7], n = 3
    for (let i = 0; i < n; i++) this.grow(seed, Math.random() * 6.28, (.08 + r * .26) * W, r, 1 + r * 1.6, 0); this.last = -1
  }
  private pick(): P { const l = this.lines[Math.random() * this.lines.length | 0]; return l.pts[l.pts.length - 1] }
  private grow(p: P, a: number, len: number, at: number, w: number, d: number) {
    const pts: P[] = [p]; let [x, y] = p; const k = 3 + Math.floor(Math.random() * 4)
    for (let i = 0; i < k; i++) { a += (Math.random() - .5) * .8; x += Math.cos(a) * len / k; y += Math.sin(a) * len / k * 1.6; pts.push([x, y]); if (d < 1 && Math.random() < .3) this.grow([x, y], a + (Math.random() < .5 ? .8 : -.8), len * .5, at, w * .6, d + 1) }
    this.lines.push({ at, pts, w })
  }
  draw(r: number) {
    if (Math.abs(r - this.last) < .004) return; this.last = r; const { g, cv } = this; g.clearRect(0, 0, cv.width, cv.height); this.lines = this.lines.filter(l => r > l.at - .12)
    g.lineCap = 'round'
    for (const [dx, c, k] of [[1.5, '20,30,60', .5], [0, '255,255,255', .95]] as const) for (const l of this.lines) { const o = smooth(l.at - .12, l.at - .01, r) * k; g.strokeStyle = `rgba(${c},${o})`; g.lineWidth = l.w * cv.width / 1500 + .4; g.beginPath(); for (const p of l.pts) g.lineTo(p[0] * cv.width + dx, p[1] * cv.height + dx); g.stroke() }
  }
  shatter(src: HTMLCanvasElement) {
    const W = this.cv.width, H = this.cv.height, c = this.img = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; x.drawImage(src, 0, 0, W, H); x.drawImage(this.cv, 0, 0)
    const nx = 15, ny = 9, q: P[][] = []; for (let j = 0; j <= ny; j++) { q[j] = []; for (let i = 0; i <= nx; i++) q[j][i] = [(i + (i % nx ? (Math.random() - .5) * .8 : 0)) / nx * W, (j + (j % ny ? (Math.random() - .5) * .8 : 0)) / ny * H] }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (const p of [[q[j][i], q[j][i + 1], q[j + 1][i]], [q[j][i + 1], q[j + 1][i + 1], q[j + 1][i]]]) { const m: P = [(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3], dx = m[0] - W / 2, dy = m[1] - H / 2; this.shards.push({ p, c: m, v: [dx * (.5 + Math.random()), dy * (.4 + Math.random()) - H * .15], a: 0, s: (Math.random() - .5) * 5 }) }
    this.T = 0
  }
  /** The glass falls off whatever is already behind it. Returns false once the last shard has gone. */
  fall(dt: number, calm: boolean) {
    this.T += dt; const { g, cv } = this, k = this.T; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height)
    if (calm) { g.globalAlpha = Math.max(0, 1 - k); g.drawImage(this.img!, 0, 0); g.globalAlpha = 1 }
    else for (const s of this.shards) { const x = s.c[0] + s.v[0] * k, y = s.c[1] + s.v[1] * k + cv.height * 1.1 * k * k; if (y > cv.height * 1.3) continue; const a = s.s * k; g.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x, y); g.beginPath(); for (const p of s.p) g.lineTo(p[0] - s.c[0], p[1] - s.c[1]); g.closePath(); g.save(); g.clip(); g.drawImage(this.img!, -s.c[0], -s.c[1]); g.restore(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke() }
    g.setTransform(1, 0, 0, 1, 0, 0); return k < 2
  }
  clear() { this.g.clearRect(0, 0, this.cv.width, this.cv.height); this.lines = []; this.shards = []; this.img = null }
}

export const VOID_Y = 600
/** After the glass: an endless drawing sheet, the car, and the marks it leaves. */
export class Blueprint {
  scene = new THREE.Scene(); car: ReturnType<typeof blueprintCar>; draw = 0; n = 0; last = new THREE.Vector3(1e9, 0, 0); static MAX = 60000
  tracks: THREE.LineSegments; pos = new Float32Array(Blueprint.MAX * 12); prev: number[] | null = null; grid: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  /** The world that was here, reduced to its outlines. They are rubbed out over a few seconds. */
  ghost: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; static GHOST = 6.5
  constructor(model: Models['car']) {
    this.car = blueprintCar(model)
    this.scene.background = new THREE.Color('#0b2f78'); this.scene.add(this.car.chassis)
    this.grid = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, extensions: {} as never, uniforms: { r: { value: 0 }, c: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: `varying vec3 w; uniform float r; uniform vec3 c; float L(float s,float k){ vec2 q=w.xz/s, f=abs(fract(q-.5)-.5)/fwidth(q); return (1.-min(min(f.x,f.y)/k,1.)); }
        void main(){ float d=length(w.xz-c.xz); float a=(L(2.,1.)*.16*smoothstep(120.,20.,d)+L(10.,1.3)*.34)*smoothstep(420.,60.,d)*smoothstep(r,r-14.,d); gl_FragColor=vec4(.62,.82,1.,a); #include <colorspace_fragment>
        }`.replace('; #include', ';\n#include') })); this.scene.add(this.grid)
    this.ghost = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { m: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D m; uniform vec2 px; uniform float k; float l(float x,float y){ return dot(texture2D(m,v+vec2(x,y)*px).rgb,vec3(.3,.55,.15)); }
        void main(){ float a=l(-1.,-1.),b=l(0.,-1.),c=l(1.,-1.),d=l(-1.,0.),e=l(1.,0.),f=l(-1.,1.),g=l(0.,1.),h=l(1.,1.); float s=length(vec2(c+2.*e+h-a-2.*d-f,f+2.*g+h-a-2.*b-c));
        gl_FragColor=vec4(.78,.9,1.,smoothstep(.1+k*.7,.42+k*1.1,s)*(1.-k)*.9); }` })); this.ghost.frustumCulled = false; this.ghost.renderOrder = -9; this.scene.add(this.ghost)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0)
    this.tracks = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .85 })); this.tracks.frustumCulled = false; this.scene.add(this.tracks)
  }
  /** Draws the old world, copies the picture, and hands it to the ghost layer. */
  trace(renderer: THREE.WebGLRenderer, old: THREE.Scene, cam: THREE.Camera, drop: number, tone: THREE.ToneMapping) {
    const u = this.ghost.material.uniforms, s = renderer.getDrawingBufferSize(new THREE.Vector2()), on = this.ghost.visible = this.draw < Blueprint.GHOST; let t = u.m.value as THREE.FramebufferTexture | null
    if (!on) { t?.dispose(); u.m.value = null; return }
    if (!t || t.image.width !== s.x || t.image.height !== s.y) { t?.dispose(); u.m.value = t = new THREE.FramebufferTexture(s.x, s.y); u.px.value.set(1.2 / s.x, 1.2 / s.y) }
    cam.position.y -= drop; cam.updateMatrixWorld(); renderer.toneMapping = tone; renderer.render(old, cam); renderer.copyFramebufferToTexture(t); renderer.toneMapping = THREE.NoToneMapping; cam.position.y += drop; cam.updateMatrixWorld(); u.k.value = Math.max(0, this.draw - 1.5) / (Blueprint.GHOST - 1.5)
  }
  update(dt: number, car: Car, marks: boolean) {
    this.draw += dt; const c = this.car.chassis; c.position.copy(car.pos); c.quaternion.copy(car.quat); car.wheels.forEach((w, i) => { this.car.wheels[i].position.copy(w.position); this.car.wheels[i].rotation.copy(w.rotation); this.car.wheels[i].children[0].rotation.copy(w.children[0].rotation) })
    this.grid.position.set(car.pos.x, VOID_Y, car.pos.z); this.grid.material.uniforms.c.value.copy(car.pos); this.grid.material.uniforms.r.value = 14 + this.draw ** 2 * 22
    if (car.pos.distanceTo(this.last) > .35 && car.ground > 1) {
      const s = new THREE.Vector3(0, 0, .74).applyQuaternion(car.quat), y = VOID_Y + .03, now = [car.pos.x + s.x, y, car.pos.z + s.z, car.pos.x - s.x, y, car.pos.z - s.z]
      if (marks && this.prev && car.pos.distanceTo(this.last) < 4) { const k = (this.n % Blueprint.MAX) * 12; this.pos.set([this.prev[0], y, this.prev[2], now[0], y, now[2], this.prev[3], y, this.prev[5], now[3], y, now[5]], k); this.n++; const a = this.tracks.geometry.attributes.position as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(k, 12); a.needsUpdate = true; this.tracks.geometry.setDrawRange(0, Math.min(this.n, Blueprint.MAX) * 4) }
      this.prev = now; this.last.copy(car.pos)
    }
  }
}
