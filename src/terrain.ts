import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import { noise, smooth, lerp, segDist, clamp, rng, type V2 } from './util.ts'
import { tex, avg } from './real.ts'
import { ISLANDS, BRIDGES, DECK, type IslandDef } from './layout.ts'

export const SIZE = 370, N = 148, CELL = SIZE / N
export interface Road { pts: V2[]; w: number; c?: string; loop?: boolean }
export interface Zone { x: number; z: number; r: number; y?: number }

/** Paints ground colour and, in parallel, how much grass grows there. */
export class Painter {
  cv = document.createElement('canvas'); gv = document.createElement('canvas'); g: CanvasRenderingContext2D; m: CanvasRenderingContext2D
  R = rng(7); static PX = 1024
  constructor(base: string, grass: number) {
    for (const c of [this.cv, this.gv]) c.width = c.height = Painter.PX
    this.g = this.cv.getContext('2d')!; this.m = this.gv.getContext('2d', { willReadFrequently: true })!
    for (const c of [this.g, this.m]) { c.scale(Painter.PX / SIZE, Painter.PX / SIZE); c.translate(SIZE / 2, SIZE / 2); c.lineCap = c.lineJoin = 'round' }
    this.each(base, grass, c => c.fillRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE))
  }
  each(color: string, grass: number, f: (c: CanvasRenderingContext2D) => void) {
    this.g.fillStyle = this.g.strokeStyle = color; f(this.g)
    const v = Math.round(grass * 255); this.m.fillStyle = this.m.strokeStyle = `rgb(${v},${v},${v})`; f(this.m)
  }
  blob(x: number, z: number, r: number, color: string, grass: number, soft = true) {
    this.each(color, grass, c => {
      c.beginPath()
      for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 2, q = r * (0.86 + 0.28 * noise(Math.cos(a) * 1.7 + x, Math.sin(a) * 1.7 + z)); c.lineTo(x + Math.cos(a) * q, z + Math.sin(a) * q) }
      if (soft) { c.globalAlpha = .35; c.lineWidth = 3; c.stroke(); c.globalAlpha = 1 } c.fill()
    }); return this
  }
  rect(x: number, z: number, w: number, d: number, color: string, grass = 0, rot = 0) { this.each(color, grass, c => { c.save(); c.translate(x, z); c.rotate(-rot); c.fillRect(-w / 2, -d / 2, w, d); c.restore() }); return this }
  line(pts: V2[], w: number, color: string, grass = 0, dash?: number[]) { this.each(color, grass, c => { c.lineWidth = w; c.setLineDash(dash ?? []); c.beginPath(); pts.forEach(p => c.lineTo(p[0], p[1])); c.stroke(); c.setLineDash([]) }); return this }
  /** Ploughed field with rows. */
  field(x: number, z: number, w: number, d: number, soil: string, crop: string, rot = 0) {
    this.rect(x, z, w, d, soil, 0, rot)
    this.g.save(); this.g.translate(x, z); this.g.rotate(-rot); this.g.fillStyle = crop
    for (let i = -w / 2 + .8; i < w / 2; i += 1.6) this.g.fillRect(i, -d / 2 + .5, .8, d - 1)
    this.g.restore(); return this
  }
  speckle(colors: string[], n: number, a = .16) { for (let i = 0; i < n; i++) { const g = this.g; g.globalAlpha = a; g.fillStyle = colors[i % colors.length]; g.beginPath(); g.ellipse((this.R() - .5) * SIZE, (this.R() - .5) * SIZE, 1 + this.R() * 7, 1 + this.R() * 4, this.R() * 3, 0, 7); g.fill() } this.g.globalAlpha = 1; return this }
}

export class Terrain {
  h = new Float32Array((N + 1) * (N + 1)); mesh!: THREE.Mesh; paint!: Painter
  mask!: Uint8ClampedArray; rgb!: Uint8ClampedArray
  constructor(public def: IslandDef, idx: number, public roads: Road[], zones: Zone[]) {
    const { cx, cz, r, hill } = def
    const segs: [V2, V2, number][] = []
    for (const q of roads) for (let i = 1; i < q.pts.length + (q.loop ? 1 : 0); i++) segs.push([q.pts[i - 1], q.pts[i % q.pts.length], q.w / 2 + 1])
    // the approach to every bridge stays level with the deck
    for (const b of BRIDGES) for (const [e, o] of [[b.a, b.b], [b.b, b.a]] as const) { const x = e[0] - cx, z = e[1] - cz; if (Math.hypot(x, z) < r + 5) { const l = Math.hypot(o[0] - e[0], o[1] - e[1]), ux = (o[0] - e[0]) / l, uz = (o[1] - e[1]) / l; segs.push([[x - ux * 22, z - uz * 22], [x + ux * 2, z + uz * 2], 7]) } }
    const zs = [...zones, ...def.entries.map(e => ({ x: e.x, z: e.z, r: 7, y: undefined }))]
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = -SIZE / 2 + i * CELL, z = -SIZE / 2 + j * CELL, d = Math.hypot(x, z), a = Math.atan2(z, x)
      const R = r - 10 + 20 * noise(Math.cos(a) * 3 + idx * 9, Math.sin(a) * 3 + 5) * (idx === 4 ? 0 : 1)
      const land = smooth(R + 6, R - 14, d)
      let f = 1
      for (const s of segs) f = Math.min(f, smooth(s[2], s[2] + 11, segDist(x, z, s[0], s[1])))
      let y = DECK + hill * (noise(x / 38 + idx * 7, z / 38) * 1.5 + noise(x / 15, z / 15 + idx) * .3 - .45) * smooth(R - 10, R - 45, d)
      y = Math.max(y, 1.6)
      for (const q of zs) { const k = smooth(q.r + 10, q.r, Math.hypot(x - q.x, z - q.z)); y = lerp(y, q.y ?? DECK, k) }
      y = lerp(-6, y, land)
      this.h[j * (N + 1) + i] = lerp(DECK, y, f)
    }
  }
  /** Height at island-local coordinates, matching the mesh triangles closely. */
  at(x: number, z: number) {
    const u = clamp((x + SIZE / 2) / CELL, 0, N - .001), v = clamp((z + SIZE / 2) / CELL, 0, N - .001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * (N + 1) + i, h = this.h
    return lerp(lerp(h[k], h[k + 1], f), lerp(h[k + N + 1], h[k + N + 2], f), g)
  }
  private px(x: number, z: number) { const q = Painter.PX / SIZE; return (clamp((z + SIZE / 2) * q | 0, 0, Painter.PX - 1) * Painter.PX + clamp((x + SIZE / 2) * q | 0, 0, Painter.PX - 1)) * 4 }
  grass(x: number, z: number) { return this.mask[this.px(x, z)] / 255 }
  colour(x: number, z: number, o: THREE.Color) { const k = this.px(x, z), d = this.rgb; return o.setRGB(d[k] / 255, d[k + 1] / 255, d[k + 2] / 255, THREE.SRGBColorSpace) }
  build(paint: Painter, sand: string, R: typeof RAPIER, world: RAPIER.World, real = false) {
    this.paint = paint
    this.mask = paint.m.getImageData(0, 0, Painter.PX, Painter.PX).data; this.rgb = paint.g.getImageData(0, 0, Painter.PX, Painter.PX).data
    const g = new THREE.PlaneGeometry(SIZE, SIZE, N, N).rotateX(-Math.PI / 2), p = g.attributes.position
    for (let k = 0; k < p.count; k++) p.setY(k, this.h[k])
    g.computeVertexNormals(); g.computeBoundingSphere()
    const map = new THREE.CanvasTexture(paint.cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.flipY = true
    const mat = new THREE.MeshStandardMaterial({ map, roughness: .95 }), gm = new THREE.CanvasTexture(paint.gv)
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { sand: { value: new THREE.Color(sand) }, gm: { value: gm }, sD: { value: tex('soil', 'd') }, sN: { value: tex('soil', 'n') }, dD: { value: tex('dry', 'd') }, dN: { value: tex('dry', 'n') }, sA: { value: avg('soil') }, dA: { value: avg('dry') }, wild: { value: new THREE.Vector2(real ? .006 : 0, real ? .75 : .3) } })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY=position.y; vP=position.xz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY; varying vec2 vP; uniform vec2 wild; uniform vec3 sand,sA,dA; uniform sampler2D gm,sD,sN,dD,dN; float gk;').replace('#include <map_fragment>', `
      vec3 s1=texture2D(sD,vP*.21).rgb, s2=texture2D(sD,vP.yx*.047).rgb, d1=texture2D(dD,vP*.16).rgb, d2=texture2D(dD,vP.yx*.039).rgb;
      vec2 ju=vMapUv+(d1.rg-.22)*wild.x; diffuseColor*=texture2D(map,ju); gk=smoothstep(.15,.75,texture2D(gm,ju).r)*smoothstep(1.,1.9,vY);
      vec3 soilK=mix(s1/sA,s2/sA,.4), dryK=mix(d1/dA,d2/dA,.4); vec3 gd=mix(mix(vec3(dot(soilK,vec3(.333))),soilK,.35),dryK,max(gk,1.-smoothstep(1.,1.9,vY)));
      diffuseColor.rgb=mix(sand,diffuseColor.rgb,smoothstep(1.,1.9,vY)); diffuseColor.rgb*=mix(vec3(1.),min(gd,vec3(2.2)),wild.y)*mix(.55,1.,smoothstep(-1.2,.5,vY));`)
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'vec3 gn=mix(texture2D(sN,vP*.21).xyz,texture2D(dN,vP*.16).xyz,gk)*2.-1.; normal=normalize(normal+mat3(viewMatrix)*vec3(gn.x,0.,gn.y)*.8);')
    }
    this.mesh = new THREE.Mesh(g, mat); this.mesh.receiveShadow = true
    this.mesh.position.set(this.def.cx, 0, this.def.cz)
    const hs = new Float32Array(this.h.length)
    for (let c = 0; c <= N; c++) for (let r = 0; r <= N; r++) hs[c * (N + 1) + r] = this.h[r * (N + 1) + c]
    world.createCollider(R.ColliderDesc.heightfield(N, N, hs, { x: SIZE, y: 1, z: SIZE }).setTranslation(this.def.cx, 0, this.def.cz).setFriction(1))
    return this.mesh
  }
}

export function makeSea(terrains: Terrain[]) {
  const W = 1400, K = 400, d = new Uint8Array(K * K)
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
    const x = (i + .5) / K * W - W / 2, z = (j + .5) / K * W - W / 2; let h = -6
    for (const t of terrains) { const lx = x - t.def.cx, lz = z - t.def.cz; if (Math.abs(lx) < SIZE / 2 && Math.abs(lz) < SIZE / 2) h = Math.max(h, t.at(lx, lz)) }
    d[j * K + i] = clamp((h + 6) / 8) * 255
  }
  const tex = new THREE.DataTexture(d, K, K, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true
  const u = { t: { value: 0 }, hm: { value: tex }, fc: { value: new THREE.Color() }, fr: { value: new THREE.Vector2(100, 400) }, sky: { value: new THREE.Color() }, lum: { value: 1 } }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `varying vec3 w; uniform float t,lum; uniform sampler2D hm; uniform vec3 fc,sky; uniform vec2 fr;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 q=w.xz/${W}.+.5; float b=(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.))))?texture2D(hm,q).r*8.-6.:-6.; float dep=-b;
      float k=n(w.xz*.12+t*.12); vec3 c=mix(vec3(.12,.62,.62),vec3(.02,.17,.36),smoothstep(.2,5.,dep+k)); c=mix(c,sky,.22+.12*k);
      float dist=length(w-cameraPosition), near=1.-smoothstep(60.,190.,dist);
      float r=n(w.xz*vec2(.5,1.3)+vec2(t*.5,t*.2)); c+=near*smoothstep(.76,.8,r)*.16;
      float wave=dep+.35*n(w.xz*.35+t*.25); float f=smoothstep(.45,.2,wave)+smoothstep(.09,.0,abs(fract(wave*.8-t*.12)-.5))*smoothstep(1.9,.5,wave)*.7; c=mix(c,vec3(1.,.98,.94),clamp(f,0.,1.)*.85);
      c*=lum; c=mix(c,fc,smoothstep(fr.x,fr.y,dist)); gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }` }))
  m.renderOrder = -1
  return { mesh: m, u }
}
