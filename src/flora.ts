import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import { Geo } from './geo.ts'
import { rng } from './util.ts'
import type { Kit } from './kit.ts'
import { SIZE, type Terrain } from './terrain.ts'

export const wind = { t: { value: 0 }, car: { value: new THREE.Vector3(0, -99, 0) } }
const HEAD = '#include <common>\nuniform float wt; uniform vec3 wc; attribute float bend;'
function sway(mat: THREE.Material, squash: boolean) {
  mat.onBeforeCompile = s => {
    s.uniforms.wt = wind.t; s.uniforms.wc = wind.car
    s.vertexShader = s.vertexShader.replace('#include <common>', HEAD).replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wo=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.); float ws=sin(wt*1.6+wo.x*.35+wo.z*.21+position.y*.5)+.5*sin(wt*3.1+wo.x*.9);
      transformed.x+=bend*ws*.09; transformed.z+=bend*ws*.05;
      ${squash ? 'vec2 wd=wo.xz-wc.xz; float wl=length(wd); float wk=smoothstep(2.1,.7,wl)*step(abs(wo.y-wc.y),2.5); transformed.y*=1.-.72*wk; transformed.xz+=normalize(wd+.001)*wk*bend*.5;' : ''}`)
  }
  return mat
}
const R = rng(11)
// One picture for every plant: a spray of leaves, a spray of needles, bark, and a plain white corner.
const PW = 1024, PH = 512
const leafMap = (() => { const t = new THREE.DataTexture(new Uint8Array(PW * PH * 4).fill(255), PW, PH); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; return t })()
function paintLeaves(bark?: HTMLImageElement) {
  const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d', { willReadFrequently: true })!, r = rng(5)
  const leaf = (x: number, y: number, a: number, l: number, w: number) => { const v = 150 + r() * 105 | 0; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .45, -w, l, 0); g.quadraticCurveTo(l * .45, w, 0, 0); g.fill(); g.strokeStyle = `rgba(90,90,90,.5)`; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l, 0); g.stroke(); g.restore() }
  g.strokeStyle = '#777'; for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + r() * .3; g.lineWidth = 3; g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190); g.stroke(); for (let k = 0; k < 11; k++) { const d = 45 + k * 15, s = k % 2 ? .8 : -.8; leaf(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + s + r() * .5 - .25, 44 + r() * 18, 11 + r() * 5) } }
  g.lineWidth = 2; for (let i = 0; i < 7; i++) { const x = 512 + 128, a = i / 7 * 6.283; for (let k = 0; k < 46; k++) { const d = k * 2.4, v = 140 + r() * 110 | 0; g.strokeStyle = `rgb(${v},${v},${v})`; for (const s of [.7, -.7]) { const px = x + Math.cos(a) * d, py = 128 + Math.sin(a) * d; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a + s) * 22, py + Math.sin(a + s) * 22); g.stroke() } } }
  g.fillStyle = '#b0b0b0'; g.fillRect(512, 256, 256, 256); if (bark) { g.filter = 'grayscale(1) brightness(3)'; g.drawImage(bark, 512, 256, 256, 256); g.filter = 'none' }
  g.fillStyle = '#fff'; g.fillRect(960, 448, 64, 64)
  const d = g.getImageData(0, 0, PW, PH).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) d[i] = d[i + 1] = d[i + 2] = 170 // no dark edges round the leaves
  leafMap.image.data!.set(d); leafMap.needsUpdate = true
}
const SPRAY = [0, 0, .5, 1], NEEDLE = [.5, 0, .25, .5]
class Plant {
  g = new Geo(); bend: number[] = []; uv: number[] = []
  constructor() { this.g.fine = true }
  /** Finishes whatever was just added: bark is wrapped loosely, anything else stays plain. */
  pad(v = 0, bark = false) { while (this.bend.length < this.g.p.length / 3) { const i = this.bend.length * 3, p = this.g.p; this.bend.push(v); bark ? this.uv.push(.625 + .11 * Math.sin(p[i] * 5 + p[i + 2] * 4), .75 + .22 * Math.sin(p[i + 1] * 1.3)) : this.uv.push(.97, .94) } }
  limb(pts: [number, number, number][], r0: number, r1: number, c = '#8d7560') { for (let i = 1; i < pts.length; i++) { const k = (i - 1) / (pts.length - 1), n = i / (pts.length - 1); this.g.beam(pts[i - 1], pts[i], r0 + (r1 - r0) * k, c, +((r0 + (r1 - r0) * n) / (r0 + (r1 - r0) * k)).toFixed(2)); this.g.ball(r0 + (r1 - r0) * n, ...pts[i], c) } this.pad(0, true); return this }
  /** Sprays of leaves through a rounded mass. Their light follows the mass, so it shades like foliage. */
  crown(x: number, y: number, z: number, r: number, sy: number, n: number, size: number, lit: string, dark: string, uv = SPRAY) {
    const A = new THREE.Color(lit), B = new THREE.Color(dark), v = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), g = this.g
    for (let i = 0; i < n; i++) {
      const h = 1 - 2 * (i + .5) / n, a = i * 2.39996, q = r * (.5 + .5 * Math.sqrt(R())); v.set(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h))
      t.set(R() - .5, (R() - .5) * .6, R() - .5).normalize(); u.crossVectors(v, t).add(new THREE.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(.9)).normalize(); const s = size * (.7 + R() * .6), k = Math.min(1, Math.max(0, .35 + h * .45 + q / r * .3 + (R() - .5) * .3)) * (q / r)
      const c = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]
      for (const [m, l] of c) { g.p.push(x + v.x * q + (t.x * m + u.x * l) * s, y + v.y * q * sy + (t.y * m + u.y * l) * s * .8, z + v.z * q + (t.z * m + u.z * l) * s); const nn = Math.hypot(v.x, v.y * .9 + .35, v.z); g.n.push(v.x / nn, (v.y * .9 + .35) / nn, v.z / nn); g.c.push(B.r + (A.r - B.r) * k, B.g + (A.g - B.g) * k, B.b + (A.b - B.b) * k); this.bend.push(1); this.uv.push(uv[0] + (m + 1) / 2 * uv[2], uv[1] + (l + 1) / 2 * uv[3]) }
    } return this
  }
}
function treeGeo(t: string) {
  const P = new Plant(), g = P.g, pad = (v = 0) => P.pad(v)
  if (t === 'acacia') {
    P.limb([[0, -.2, 0], [.1, .9, .05], [-.12, 1.8, 0]], .25, .16).limb([[-.12, 1.8, 0], [-.7, 2.8, .2], [-1.6, 3.9, .3]], .13, .05).limb([[-.12, 1.8, 0], [.5, 2.9, -.2], [1.3, 4.1, -.4]], .13, .05).limb([[-.12, 1.8, 0], [0, 3, .5], [.2, 4.3, 1.1]], .1, .04).limb([[-.4, 2.3, .1], [-.5, 3.3, -.6], [-.3, 4.2, -1.3]], .08, .03)
    for (const [x, y, z, r] of [[-1.6, 4.1, .3, 1.5], [1.3, 4.35, -.4, 1.65], [.2, 4.55, 1.1, 1.35], [-.3, 4.5, -1.3, 1.3]]) P.crown(x, y, z, r, .26, 74, .42, '#b4bd62', '#66703a')
  } else if (t === 'oak' || t === 'autumn' || t === 'blossom') {
    const [c, d] = t === 'oak' ? ['#a3bd5c', '#54702f'] : t === 'autumn' ? ['#d98a3c', '#8a4426'] : ['#f0c0cc', '#b07088']
    P.limb([[0, -.2, 0], [.05, 1, .05], [0, 2, 0]], .27, .18).limb([[0, 1.9, 0], [.5, 2.6, .2], [1, 3.3, .5]], .12, .04).limb([[0, 2, 0], [-.45, 2.7, -.2], [-.9, 3.3, -.5]], .12, .04).limb([[0, 2, 0], [.05, 3, 0], [0, 3.9, 0]], .13, .04)
    P.crown(0, 3.9, 0, 1.45, .85, 100, .46, c, d).crown(1.05, 3.3, .5, 1.05, .8, 62, .42, c, d).crown(-.95, 3.2, -.5, 1.1, .8, 62, .42, c, d).crown(.2, 3.1, -1, .85, .8, 40, .4, c, d)
  } else if (t === 'pine') {
    P.limb([[0, -.2, 0], [0, 1.2, 0], [0, 2.4, 0], [0, 3.6, 0], [0, 4.8, 0], [0, 5.4, 0]], .17, .015, '#7d6a5a')
    for (let i = 0; i < 13; i++) { const y = .85 + i * .37, r = 1.45 * (1 - i / 13) + .28, n = Math.max(6, 13 - i); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + i * .7, cx = Math.cos(a), cz = Math.sin(a), w = r * .5, tip = -.42 * r, ph = P.g; for (const [m, l] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { ph.p.push(cx * r * l * 1.1 - cz * w * m, y + tip * l + .18, cz * r * l * 1.1 + cx * w * m); const nn = Math.hypot(1, 1.3); ph.n.push(cx / nn, 1.3 / nn, cz / nn); const s = l * .3 + .35, snow = R() * .35 + (l ? .1 : 0); ph.c.push(.09 * s * 2 + snow * .8, .2 * s * 2 + snow * .8, .13 * s * 2 + snow * .85); P.bend.push(.2 + i * .06); P.uv.push(.625 + m * .12, .25 + (l - .5) * .48) } } }
  }
  else if (t === 'palm') {
    const top = [-.45, 5.4, .1] as const; P.limb([[0, -.2, 0], [-.05, 1, 0], [-.14, 2, .02], [-.24, 3, .05], [-.35, 4.2, .08], [...top]], .27, .17, '#a08a70'); for (let i = 0; i < 26; i++) { const y = i * .2, q = y / 5.4; g.cyl(.27 - q * .06, .1, -.45 * q ** 1.4, y, .1 * q, i % 2 ? '#8a7258' : '#9d8468', { rt: 1.22 }) } P.pad(.05, true)
    // long arching fronds, each a rib with narrow leaflets hanging either side
    for (let i = 0; i < 22; i++) { const a = i * 2.39996, up = 1.1 - (i / 22) * 1.75, L = 2.5 + R() * .5, ca = Math.cos(a), sa = Math.sin(a), at = (u: number) => [top[0] + ca * L * u, top[1] + up * L * .62 * u - u * u * L * .62, top[2] + sa * L * u]
      for (let n = 0; n < 17; n++) { const u = .1 + n / 17 * .9, p = at(u), len = .62 * Math.sin(Math.min(1, u * 1.25 + .12) * 2.6) + .12; for (const m of [-1, 1]) { const x = -sa * m, z = ca * m, w = .05, q = [p[0] + x * len + ca * .28, p[1] - len * .42, p[2] + z * len + sa * .28], v = .55 + .45 * R(); g.p.push(p[0] - ca * w, p[1], p[2] - sa * w, p[0] + ca * w, p[1], p[2] + sa * w, q[0], q[1], q[2]); for (let e = 0; e < 3; e++) { g.n.push(ca * .3, .9, sa * .3); const tipc = e === 2 ? 1.15 : .8; g.c.push(.16 * v * tipc, .25 * v * tipc, .07 * v * tipc); P.bend.push(.2 + u * .9); P.uv.push(.97, .94) } } }
      for (let n = 0; n < 5; n++) g.beam(at(n / 5) as [number, number, number], at((n + 1) / 5) as [number, number, number], .035, '#8a8a4a'); pad(.5) }
    for (let i = 0; i < 26; i++) g.ball(.075, top[0] + Math.cos(i * 2.4) * (.2 + i % 5 * .05), top[1] - .25 - (i % 7) * .09, top[2] + Math.sin(i * 2.4) * (.2 + i % 5 * .05), '#7a3d22'); pad(.1)
  }
  else if (t === 'bare') { const C = '#6a5e58', grow = (p: [number, number, number], a: number, tilt: number, l: number, w: number, d: number) => { const q: [number, number, number] = [p[0] + Math.cos(a) * Math.sin(tilt) * l, p[1] + Math.cos(tilt) * l, p[2] + Math.sin(a) * Math.sin(tilt) * l]; g.beam(p, q, w, C, .62); P.pad(.1 + d * .12, true); if (d < 4) for (let i = 0; i < (d < 2 ? 3 : 2); i++) grow(q, a + i * 2.3 + R() * .9, Math.min(1.25, tilt * .6 + .3 + R() * .35), l * (.66 + R() * .16), w * .6, d + 1) }; grow([0, -.2, 0], 0, .03, 1.9, .2, 0) }
  else if (t === 'bush') { P.crown(0, .45, 0, .75, .75, 60, .3, '#aeb964', '#5d6c34').crown(.6, .35, .3, .55, .75, 34, .27, '#aeb964', '#5d6c34').crown(-.45, .3, .35, .5, .75, 26, .26, '#b9b868', '#666f38') }
  else if (t === 'topiary') { P.limb([[0, -.1, 0], [0, 1, 0]], .09, .07, '#9a8f84'); P.crown(0, 1.75, 0, .86, 1, 150, .22, '#b4d8a8', '#5f8f6c') }
  else if (t === 'reed') { for (let i = 0; i < 9; i++) { const a = i * 2.4, d = .12 * i / 2; g.cyl(.035, 1.3 + (i % 4) * .22, Math.cos(a) * d, 0, Math.sin(a) * d, '#8aa04a', { seg: 4, rz: Math.cos(a) * .1 }) } pad(.7) }
  const q = g.geometry(); q.setAttribute('bend', new THREE.Float32BufferAttribute(P.bend, 1)); q.setAttribute('uv', new THREE.Float32BufferAttribute(P.uv, 2)); return q
}
const geos = new Map<string, THREE.BufferGeometry>(), treeMat = sway(new THREE.MeshStandardMaterial({ vertexColors: true, map: leafMap, alphaTest: .45, side: THREE.DoubleSide, roughness: .85 }), false)
const swayTree = treeMat.onBeforeCompile; treeMat.onBeforeCompile = (s, r) => { swayTree.call(treeMat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;') }
export function plantTrees(k: Kit, group: THREE.Group, RP: typeof RAPIER, world: RAPIER.World) {
  if (!geos.size) { paintLeaves(); const i = new Image(); i.onload = () => paintLeaves(i); i.src = 'tex/bark_d.jpg' }
  const by = new Map<string, typeof k.trees>(); for (const t of k.trees) by.set(t.t, [...(by.get(t.t) ?? []), t])
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color()
  for (const [type, list] of by) {
    let g = geos.get(type); if (!g) geos.set(type, g = treeGeo(type))
    const im = new THREE.InstancedMesh(g, treeMat, list.length); im.castShadow = im.receiveShadow = true
    list.forEach((t, i) => {
      const y = t.y ?? k.t.at(t.x, t.z)
      im.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, y - .1, t.z), q.setFromAxisAngle(up, t.r), new THREE.Vector3(t.s, t.s * (.9 + R() * .25), t.s)))
      im.setColorAt(i, c.setHSL(0, 0, .84 + R() * .16))
      if (type !== 'bush' && type !== 'reed' && t.y === undefined) world.createCollider(RP.ColliderDesc.cylinder(1.5, .3 * t.s).setTranslation(t.x + k.t.def.cx, y + 1.4, t.z + k.t.def.cz))
    })
    im.computeBoundingSphere(); group.add(im)
  }
}
export function plantGrass(t: Terrain, group: THREE.Group, density: number, tall: number, real = false) {
  const p: number[] = [], bend: number[] = [], shade: number[] = []
  if (real) for (let i = 0; i < 10; i++) { const a = i * 2.4 + .4, d = .07 + .075 * Math.sqrt(i), x = Math.cos(a) * d, z = Math.sin(a) * d, cx = Math.cos(a + 1.3) * .024, cz = Math.sin(a + 1.3) * .024, h = .42 + (i * 7 % 5) * .085, l = 1.5 + (i % 3) * .35; p.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x * l, h, z * l); bend.push(0, 0, 1.4); const v = .85 + (i * 3 % 4) * .1; shade.push(.5 * v, .5 * v, 1.5 * v) }
  else for (let i = 0; i < 4; i++) { const a = i * 2.4 + .4, d = .16, x = Math.cos(a) * d, z = Math.sin(a) * d, cx = Math.cos(a + 1.3) * .085, cz = Math.sin(a + 1.3) * .085, h = .5 + (i % 3) * .16; p.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x * 2.3, h, z * 2.3); bend.push(0, 0, 1.6); shade.push(.72, .72, 1.22) }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
  geo.setAttribute('bend', new THREE.Float32BufferAttribute(bend, 1)); geo.setAttribute('color', new THREE.Float32BufferAttribute(shade.flatMap(s => [s, s, s * .94]), 3))
  const mat = sway(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true)
  const orig = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { orig.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;') }
  const C = 37, n = Math.ceil(SIZE / C), out: THREE.InstancedMesh[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color()
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const list: [number, number, number][] = []
    for (let i = 0; i < C * C * density; i++) { const x = -SIZE / 2 + (a + R()) * C, z = -SIZE / 2 + (b + R()) * C; if (Math.abs(x) > SIZE / 2 - 2 || Math.abs(z) > SIZE / 2 - 2) continue; const v = t.grass(x, z); if (v > (real ? .3 : .08) && R() < v) { const y = t.at(x, z); if (y > 1.9) list.push([x, y, z]) } }
    if (!list.length) continue
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.receiveShadow = true
    list.forEach((v, i) => { const s = tall * (.75 + R() * .7); im.setMatrixAt(i, m.compose(new THREE.Vector3(...v), q.setFromAxisAngle(up, R() * 6.28), new THREE.Vector3(s * 1.25, s, s * 1.25))); im.setColorAt(i, t.colour(v[0], v[2], c).multiplyScalar(.97 + R() * .14)) })
    im.computeBoundingSphere(); im.userData.c = [(a + .5) * C - SIZE / 2, (b + .5) * C - SIZE / 2]; group.add(im); out.push(im)
  }
  return out
}
