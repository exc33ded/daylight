import * as THREE from 'three'
import { lerp } from './util.ts'
import { col } from './geo.ts'
// hour, sun colour, sun strength, shadow tint, bounce tint, fill strength, horizon, zenith
type Key = [number, string, number, string, string, number, string, string]
const KEYS: Key[] = [
  [0, '#8fa6d8', 1.0, '#4a5a86', '#2a2c3c', 1.3, '#1f2a48', '#0a1024'],
  [4.8, '#8fa6d8', 0.9, '#54628e', '#33323f', 1.3, '#3a4468', '#141c3a'],
  [6, '#ffa56a', 2.6, '#8f9cc4', '#7a5f50', 1.2, '#f2b58e', '#6f86b4'],
  [8.5, '#ffd6a0', 5.2, '#93b0dc', '#7a6248', .95, '#dfe0d8', '#6f9fd0'],
  [13, '#ffecd0', 5.8, '#9dbce6', '#84694c', .95, '#cfdfe8', '#4f8cc8'],
  [16.5, '#ffc587', 5.6, '#8fa9d8', '#806248', .95, '#ecd9bc', '#6a94c4'],
  [18.6, '#ff8f4e', 3.1, '#7f88b4', '#7a5644', 1.2, '#f0a77c', '#5a6ca0'],
  [20.2, '#a884a8', 1.1, '#54608e', '#40384a', 1.25, '#5f5a80', '#1f2850'],
  [21.5, '#8fa6d8', 1.0, '#4a5a86', '#2a2c3c', 1.3, '#1f2a48', '#0a1024'],
  [24, '#8fa6d8', 1.0, '#4a5a86', '#2a2c3c', 1.3, '#1f2a48', '#0a1024'],
]
export class Sky {
  sun = new THREE.DirectionalLight(); hemi = new THREE.HemisphereLight()
  fog = new THREE.Fog('#fff', 100, 430)
  horizon = new THREE.Color(); zenith = new THREE.Color(); night = 0
  dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  dir = new THREE.Vector3()
  constructor(scene: THREE.Scene, low: boolean) {
    const s = this.sun
    s.castShadow = true; s.shadow.mapSize.setScalar(low ? 1024 : 2048); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05
    Object.assign(s.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 10, far: 260 })
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { h: { value: this.horizon }, z: { value: this.zenith }, d: { value: this.dir }, s: { value: new THREE.Color() }, n: { value: 0 } },
      vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 v; uniform vec3 h,z,d,s; uniform float n;
        float r(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); }
        void main(){ vec3 e=normalize(v); float t=pow(clamp(e.y*1.6,0.,1.),.7); vec3 c=mix(h,z,t);
        float a=max(dot(e,d),0.); c+=s*(pow(a,12.)*.22+smoothstep(.9985,.9992,a)*1.2);
        vec3 g=floor(e*150.); c+=n*step(.9975,r(g))*smoothstep(.05,.3,e.y)*r(g+3.);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        }` }))
    this.dome.renderOrder = -10; this.dome.frustumCulled = false
    scene.fog = this.fog; scene.add(s, s.target, this.hemi, this.dome)
  }
  /** smoke and clean are 0..1 weights for the coal island and the never-dark island. */
  update(hour: number, at: THREE.Vector3, cam: THREE.Vector3, smoke: number, clean: number) {
    let i = 0; while (KEYS[i + 1][0] <= hour && i < KEYS.length - 2) i++
    const a = KEYS[i], b = KEYS[i + 1], t = (hour - a[0]) / (b[0] - a[0])
    const mix = (o: THREE.Color, k: number) => o.copy(col(a[k] as string)).lerp(col(b[k] as string), t)
    mix(this.sun.color, 1); mix(this.hemi.color, 3); mix(this.hemi.groundColor, 4); mix(this.horizon, 6); mix(this.zenith, 7)
    this.sun.intensity = lerp(a[2], b[2], t); this.hemi.intensity = lerp(a[5], b[5], t)
    this.night = hour < 5 ? 1 : hour < 6.5 ? (6.5 - hour) / 1.5 : hour > 20 ? 1 : hour > 18 ? (hour - 18) / 2 : 0
    const day = hour > 5.4 && hour < 20.4, ang = day ? (hour - 5.4) / 15 * Math.PI : (((hour + 3.6) % 24) / 9) * Math.PI
    this.dir.set(Math.cos(ang) * 0.8, Math.max(0.42, Math.sin(ang)) , 0.55).normalize()
    if (smoke > 0) {
      const sm = col(this.night > .5 ? '#2c2738' : '#a8917f')
      this.horizon.lerp(sm, smoke * .7); this.zenith.lerp(sm, smoke * .6); this.sun.intensity *= 1 - smoke * .28
    }
    if (clean > 0) {
      this.horizon.lerp(col('#eaf6f6'), clean); this.zenith.lerp(col('#b9dfe8'), clean); this.sun.color.lerp(col('#ffffff'), clean)
      this.sun.intensity = lerp(this.sun.intensity, 2.4, clean); this.hemi.color.lerp(col('#c4dcf4'), clean); this.hemi.groundColor.lerp(col('#c8d4dc'), clean); this.hemi.intensity = lerp(this.hemi.intensity, 2.2, clean)
      this.dir.lerp(new THREE.Vector3(.3, .9, .3).normalize(), clean).normalize(); this.night *= 1 - clean
    }
    this.fog.color.copy(this.horizon); this.fog.near = lerp(110, 45, smoke); this.fog.far = lerp(460, 330, smoke)
    this.sun.position.copy(at).addScaledVector(this.dir, 130); this.sun.target.position.copy(at)
    const u = this.dome.material.uniforms; u.s.value.copy(this.sun.color); u.n.value = this.night
    this.dome.position.copy(cam)
  }
}
