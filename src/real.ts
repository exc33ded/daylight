import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
// Photographed surfaces (Poly Haven, CC0). They only add detail: each is divided by its own average
// colour, so the painted colour underneath decides what you see.
const AVG = { soil: [.132, .046, .024], dry: [.241, .201, .147], rock: [.236, .146, .081], bark: [.127, .103, .06] } as const
export type Surface = keyof typeof AVG
const L = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>()
export function tex(n: Surface, k: 'd' | 'n') {
  const f = `tex/${n}_${k}.jpg`; let t = cache.get(f); if (!t) { cache.set(f, t = L.load(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (k === 'd') t.colorSpace = THREE.SRGBColorSpace } return t
}
export const avg = (n: Surface) => new THREE.Vector3(...AVG[n])
/** Vertex-coloured material with a surface wrapped around it from three sides, in world space. */
export function surface(n: Surface, scale: number, amount: number, bump: number, rough = .9) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: THREE.DoubleSide })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tD: { value: tex(n, 'd') }, tN: { value: tex(n, 'n') }, tA: { value: avg(n) }, tP: { value: new THREE.Vector3(scale, amount, bump) } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP,vWN;').replace('#include <project_vertex>', `#include <project_vertex>
      vWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP,vWN; uniform sampler2D tD,tN; uniform vec3 tA,tP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 wn=normalize(vWN), tb=pow(abs(wn),vec3(4.)); tb/=tb.x+tb.y+tb.z; vec3 tq=vWP*tP.x;
      vec3 td=texture2D(tD,tq.zy).rgb*tb.x+texture2D(tD,tq.xz).rgb*tb.y+texture2D(tD,tq.xy).rgb*tb.z;
      vec3 tw=vWP.yzx*tP.x*.23; vec3 te=texture2D(tD,tw.zy+.37).rgb*tb.x+texture2D(tD,tw.xz+.37).rgb*tb.y+texture2D(tD,tw.xy+.37).rgb*tb.z;
      diffuseColor.rgb*=mix(vec3(1.),min(sqrt(td*te)/tA,vec3(2.6)),tP.y);`)
      .replace('#include <normal_fragment_maps>', `
      vec3 nx=texture2D(tN,tq.zy).xyz*2.-1., ny=texture2D(tN,tq.xz).xyz*2.-1., nz=texture2D(tN,tq.xy).xyz*2.-1.;
      vec3 wd=vec3(0.,nx.y,nx.x)*tb.x+vec3(ny.x,0.,ny.y)*tb.y+vec3(nz.x,nz.y,0.)*tb.z;
      normal=normalize(normal+mat3(viewMatrix)*wd*tP.z);`)
  }
  return m
}
export interface Models { car: Record<string, THREE.Object3D>; person: Float32Array; env: THREE.DataTexture }
export async function loadModels(): Promise<Models> {
  const [g, p, env] = await Promise.all([new GLTFLoader().loadAsync('models/car.glb'), fetch('models/person.bin').then(r => { if (!r.ok) throw new Error('person.bin ' + r.status); return r.arrayBuffer() }), new HDRLoader().loadAsync('tex/sky.hdr')])
  env.mapping = THREE.EquirectangularReflectionMapping
  const car: Models['car'] = {}; for (const n of ['body', 'wheel0', 'wheel1', 'wheel2', 'wheel3', 'up2', 'up3', 'up4', 'up5']) { const o = g.scene.getObjectByName(n); if (!o) throw new Error('car part ' + n); o.position.set(0, 0, 0); o.traverse(c => { c.castShadow = c.receiveShadow = true }); car[n] = o }
  return { car, person: new Float32Array(p), env }
}
