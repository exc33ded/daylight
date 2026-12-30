import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import type { Car } from './car.ts'
import type { Sound } from './audio.ts'
import { VOID_Y } from './ending.ts'
import { angDiff, clamp, lerp, Track, type V2 } from './util.ts'
import { parseBuild, cutPart, joins, extend, GROUPS, LINE_KINDS, STAMP_KINDS, MAX_PARTS, type Part } from './logic.ts'
import { shape, pictures, HULLS, SOLID, SOFT, LOOSE, MOVES, STOREY, type Drawn } from './shapes.ts'
// The empty sheet: lines that follow the car, things you put down, and the life that turns up in them.
const KEY = 'daylight-build', ERASED = 'daylight-build-erased', Y = VOID_Y
const ICON: Record<string, string> = {
  road: 'M7 21 10 3M17 21 14 3M12 20v-3M12 13v-3M12 7V4', path: 'M9 21c0-6 7-6 5-11S8 6 10 3M14 21c0-5 6-6 4-11s-5-5-4-7', river: 'M3 8c3-3 6 3 9 0s6 3 9 0M3 14c3-3 6 3 9 0s6 3 9 0M3 20c3-3 6 3 9 0s6 3 9 0', rail: 'M8 21 10 3M16 21 14 3M6 18h12M7 13h10M8 8h8M9 4h6', fence: 'M5 20V6l2-2 2 2v14M15 20V6l2-2 2 2v14M2 10h20M2 16h20',
  wall: 'M3 6h18v13H3ZM3 10h18M3 15h18M9 6v4M15 6v4M6 10v5M12 10v5M18 10v5M9 15v4M15 15v4', avenue: 'M6 21v-4M6 5l-4 7h2l-2 5h8l-2-5h2ZM18 21v-4M18 5l-4 7h2l-2 5h8l-2-5h2Z', lights: 'M5 21V5h4v2M13 21V5h4v2M3 21h4M11 21h4',
}
const LABEL: Record<string, string> = { echo: 'Echo ramp', wheel: 'Big wheel', fire: 'Camp fire' }, label = (k: string) => LABEL[k] ?? k[0].toUpperCase() + k.slice(1)
const NOTE: Record<string, string> = { echo: 'Take off from one side and land on the other.', whistle: 'Drive past and it whistles a tune.', deck: 'Drive up with a ramp, or stack them.', room: 'Drive in, or stack them for more floors.', roof: 'Put it on top of a room.', floor: 'They join up side by side.', bridge: 'Good for crossing a river.', ball: 'Drive into it.', blocks: 'Drive into them.', skittles: 'Drive into them.' }
const LIFE: Record<string, string> = { road: ' Cars will come.', path: ' People will come and walk on it.', river: ' Boats will come.', rail: ' A train will come.' }
/** Square pieces that join edge to edge, and how high their tops are. */
const TILE: Record<string, number> = { floor: .12, deck: STOREY, room: STOREY, roof: 0 }, ALONG = ['ramp', 'echo', 'bridge']
/** Short tunes for the whistle posts, as steps above a note and lengths in seconds. */
const TUNES = [[[0, .18], [4, .18], [7, .18], [12, .5]], [[7, .16], [7, .16], [9, .3], [4, .5]], [[12, .3], [9, .15], [7, .15], [4, .15], [7, .55]], [[0, .15], [7, .3], [5, .15], [4, .15], [0, .5]], [[4, .22], [5, .11], [7, .22], [12, .22], [11, .5]]]
interface Made { part: Part; obj: THREE.Object3D; cols: RAPIER.Collider[]; loose: { body: RAPIER.RigidBody; obj: THREE.Object3D }[]; mv?: THREE.Object3D; t: number; near?: boolean }
interface Mover { key: string; k: string; tr: Track; hs: number[]; loop: boolean; s: number; v: number; lane: number; off: number; obj: THREE.Group; legs: THREE.Object3D[]; fresh: boolean }

export class Build {
  made: Made[] = []; tool = ''; on = false; root = new THREE.Group(); private tip = new THREE.Group(); private bin: Part[] = []; private stroke: Made | null = null; private dirty = 0; private T = 0; private air = 0; private echoT = 0; private lifeT = 0; private lifeN = -1
  movers: Mover[] = []; private group = 0; private pics: Record<string, string> = {}; private ghost: THREE.LineSegments; private ndc = new THREE.Vector2(); private seen = -1e9; private turn = 0; private aim: [number, number, number, number] | null = null
  private line = new THREE.LineBasicMaterial({ color: '#e4f3ff' }); private fill = new THREE.MeshBasicMaterial({ color: '#123f94', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  private flat = Object.fromEntries([['road', '#2a62c4', .85], ['path', '#8db8ee', .45], ['river', '#39a0ee', .5]].map(([k, c, o]) => [k, new THREE.MeshBasicMaterial({ color: c as string, transparent: true, opacity: o as number, depthWrite: false, side: THREE.DoubleSide })]))
  private both = Object.assign(this.fill.clone(), { side: THREE.DoubleSide })
  private bar = document.querySelector<HTMLElement>('#build')!; private hint = document.querySelector<HTMLElement>('#build p')!; private ray = new THREE.Raycaster()
  constructor(scene: THREE.Scene, private R: typeof RAPIER, private phys: RAPIER.World, private car: Car, private cam: THREE.Camera, private canvas: HTMLCanvasElement, private sound: Sound, private place: string) {
    scene.add(this.root, this.tip); this.ghost = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffd057', transparent: true, opacity: .9 })); this.ghost.visible = false; this.ghost.frustumCulled = false; scene.add(this.ghost)
    const load = (k: string) => { try { return parseBuild(localStorage.getItem(k)) } catch { return [] } }; for (const p of load(KEY)) this.make(p, true); this.bin = load(ERASED); this.buttons()
    let at: [number, number] | null = null; const move = (e: PointerEvent) => { this.ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); this.seen = performance.now() }
    canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', e => { at = [e.clientX, e.clientY]; move(e) }); canvas.addEventListener('pointerup', e => { if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) < 6) { move(e); this.look(); this.put() } at = null })
  }
  /** True while a line follows the car: tyre marks would only muddle it. */
  get drawing() { return this.on && LINE_KINDS.includes(this.tool) }
  show() { if (this.on) return; this.on = true; this.bar.hidden = false; if (!this.tool) this.pick('road') }
  private buttons() {
    const [tabs, box] = this.bar.querySelectorAll('div'), kinds = GROUPS[this.group][1], missing = kinds.filter(k => !ICON[k] && !this.pics[k]); if (missing.length) Object.assign(this.pics, pictures(missing, this.line, this.fill))
    const button = (to: Element, html: string, f: () => void) => { const b = document.createElement('button'); b.innerHTML = html; b.onmousedown = e => e.preventDefault(); b.onclick = f; to.append(b); return b }, svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`
    tabs.replaceChildren(); GROUPS.forEach(([n], i) => button(tabs, n, () => this.open(i)).setAttribute('aria-pressed', String(i === this.group)))
    box.replaceChildren(); kinds.forEach((k, i) => { const b = button(box, `${ICON[k] ? svg(ICON[k]) : `<img src="${this.pics[k]}" alt="" />`}<span>${label(k)}</span><kbd>${(i + 1) % 10}</kbd>`, () => this.pick(k)); b.dataset.k = k; b.setAttribute('aria-pressed', String(k === this.tool)) })
    button(box, svg('M9 20h11M5 14l8-9 6 5-8 10H8l-3-3ZM9 9.5l6 5') + '<span>Erase</span><kbd>Z</kbd>', () => this.erase()).className = 'gap'; button(box, svg('M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3') + '<span>Bring back</span><kbd>X</kbd>', () => this.back())
  }
  open(i: number) { this.group = (i + GROUPS.length) % GROUPS.length; this.buttons(); this.say(`${GROUPS[this.group][0]}: pick one, or press C for the next group.`); this.sound.tone(560, .08, .04, { type: 'triangle' }) }
  pick(k: string) {
    this.end(); this.tool = this.tool === k ? '' : k; this.turn = 0; this.sound.tone(this.tool ? 660 : 440, .12, .05, { type: 'triangle' })
    for (const b of this.bar.querySelectorAll<HTMLElement>('[data-k]')) b.setAttribute('aria-pressed', String(b.dataset.k === this.tool))
    if (STAMP_KINDS.includes(this.tool)) this.ghost.geometry = shape(this.tool).whole.edges
    this.say(!this.tool ? 'Just driving. Pick something to draw again.' : this.drawing ? `Drive, and the ${this.tool} follow${/s$/.test(this.tool) ? '' : 's'} you.${LIFE[this.tool] ?? ''}` : `Click to place it, or press ${this.place}. Q turns it. ${NOTE[this.tool] ?? ''}`)
  }
  /** Returns true if the key belonged to the drawing tools. */
  key(code: string) {
    if (!this.on) return false; const n = code.match(/^Digit(\d)$/), k = n && GROUPS[this.group][1][(+n[1] + 9) % 10]
    if (n) { if (k) this.pick(k) } else if (code === 'KeyC') this.open(this.group + 1); else if (code === 'KeyZ') this.erase(); else if (code === 'KeyX') this.back(); else if (code === 'KeyQ') this.turn += Math.PI / 4; else return false
    return true
  }
  put() {
    if (!this.on || !this.aim || !STAMP_KINDS.includes(this.tool)) return; const [x, z, r, h] = this.aim, k = this.tool, c = this.car.pos, dx = c.x - x, dz = c.z - z, b = shape(k).box, lx = dx * Math.cos(r) - dz * Math.sin(r), lz = dx * Math.sin(r) + dz * Math.cos(r)
    if (k !== 'floor' && !(k in TILE && h > c.y - Y + .5) && c.y - Y < h + b.max.y + 1 && lx > b.min.x - 1.7 && lx < b.max.x + 1.7 && lz > b.min.z - 1.7 && lz < b.max.z + 1.7) return this.say('Too close to the car. Move it, or click further away.')
    if (this.made.some(m => m.part[0] === k && Math.hypot(m.part[1][0] - x, m.part[1][1] - z, (m.part[1][3] ?? 0) - h) < .3)) return this.say('There is already one here.')
    // ponytail: loose pieces cost physics time, so there is a limit on sets of them
    if (LOOSE[k] && this.made.filter(m => LOOSE[m.part[0]]).length >= 30) return this.say('That is as many loose things as one sheet can hold.')
    if (!this.room()) return; this.make([k, h ? [x, z, r, h] : [x, z, r]]); this.sound.tone(520, .16, .07, { type: 'triangle', to: 780 }); this.save()
  }
  /** Takes back the last thing only; a line goes a short piece at a time. What is erased is kept, so it can always return. */
  erase() {
    this.end(); const m = this.made[this.made.length - 1]; if (!m) return this.say('Nothing left to erase.')
    const { rest, off } = cutPart(m.part); this.bin.push(off); if (rest) { m.part = rest; this.redraw(m) } else { this.made.pop(); this.drop(m) }
    this.say(`Erased ${LINE_KINDS.includes(off[0]) ? 'a bit of' : 'the'} ${label(off[0]).toLowerCase()}. X brings it back.`); this.sound.tone(360, .1, .05); this.save()
  }
  back() {
    this.end(); const p = this.bin[this.bin.length - 1]; if (!p) return this.say('Nothing has been erased.')
    const m = this.made.find(q => joins(q.part, p)); if (m) { extend(m.part, p); this.redraw(m) } else { if (!this.room()) return; this.make(p) }
    this.bin.pop(); this.say(this.bin.length ? 'Brought back. X again for more.' : 'Everything is back.'); this.sound.tone(520, .12, .06, { type: 'triangle', to: 700 }); this.save()
  }
  save() {
    this.dirty = 0; const r = (n: number[]) => n.map(v => +v.toFixed(2)), text = (a: Part[]) => JSON.stringify(a.filter(p => p[1].length > 2).map(p => p[2]?.some(v => v > .02) ? [p[0], r(p[1]), r(p[2])] : [p[0], r(p[1])]))
    try { localStorage.setItem(KEY, text(this.made.map(m => m.part))); localStorage.setItem(ERASED, text(this.bin.slice(-MAX_PARTS))) } catch { /* private mode or full: keep drawing without saving */ }
  }
  update(dt: number) {
    this.T += dt; const c = this.car, near = (m: Made) => Math.hypot(m.part[1][0] - c.pos.x, m.part[1][1] - c.pos.z)
    for (const m of this.made) {
      if (m.t < 1) { m.t = Math.min(1, m.t + dt * 2.2); m.obj.scale.y = Math.max(.01, 1 - (1 - m.t) ** 3) }
      if (m.mv) MOVES[m.part[0]](m.mv, this.T + m.part[1][0])
      for (const l of m.loose) { l.obj.position.copy(l.body.translation() as THREE.Vector3); l.obj.quaternion.copy(l.body.rotation() as THREE.Quaternion) }
      if (SOFT.includes(m.part[0])) { const n = m.part[1], dx = n[0] - c.pos.x, dz = n[1] - c.pos.z, d = Math.hypot(dx, dz) || 1, go = Math.max(0, 3.2 - d), e = Math.min(1, dt * 7); m.obj.position.x = lerp(m.obj.position.x, n[0] + dx / d * go, e); m.obj.position.z = lerp(m.obj.position.z, n[1] + dz / d * go, e) }
      if (m.part[0] === 'whistle') { const d = near(m); if (d < 9 && !m.near) { m.near = true; this.whistle(m.part[1]) } else if (d > 14) m.near = false }
    }
    // the echo ramp: your take-off comes back to you, fainter each time
    this.air = c.ground ? 0 : this.air + dt; this.echoT -= dt
    if (this.air > .12 && this.echoT < 0 && this.made.some(m => m.part[0] === 'echo' && near(m) < 15)) { this.echoT = 2.5; for (let i = 0; i < 5; i++) this.sound.tone(330, .34, .12 * .52 ** i, { type: 'triangle', to: 660, at: i * .3 }) }
    this.live(dt)
    if (!this.on) return; if (this.dirty && (this.dirty += dt) > 3) this.save()
    this.look(); this.ghost.visible = !!this.aim; if (this.aim) { this.ghost.position.set(this.aim[0], Y + this.aim[3], this.aim[1]); this.ghost.rotation.y = this.aim[2] }
    this.unroll(); if (!this.drawing) return
    const x = c.pos.x - c.fwd.x * 1.4, z = c.pos.z - c.fwd.z * 1.4, p = this.stroke?.part, n = p?.[1], d = n ? Math.hypot(x - n[n.length - 2], z - n[n.length - 1]) : 1e9
    if (d < 1.5 || c.ground < 2) return; const h = this.height(x, z, c.pos.y - Y + 1.2)
    // after a hop the line is filled in over whatever is below, unless there was nothing there to carry it
    if (p && n && d > 3 && d < 30) for (let k = Math.ceil(d / 1.5), i = 1, x0 = n[n.length - 2], z0 = n[n.length - 1]; i < k; i++) { const X = lerp(x0, x, i / k), Z = lerp(z0, z, i / k), last = p[2]!.at(-1)!, y = this.height(X, Z, last + 1.5); if (Math.abs(y - last) > 1) { this.end(); break } n.push(X, Z); p[2]!.push(y) }
    if (!p || !n || !this.stroke || d >= 30 || Math.abs(p[2]!.at(-1)! - h) > 1) { if (!this.room()) return; this.end(); this.stroke = this.make([this.tool, [x, z], [h]], true); return }
    n.push(x, z); p[2]!.push(h); this.redraw(this.stroke!); this.dirty ||= .01
    if (n.length >= 240) { this.end(); if (this.room()) this.stroke = this.make([this.tool, n.slice(-4), p[2]!.slice(-2)], true) } // long roads are kept in pieces, so only the last one is redrawn
  }
  /** Height of the surface below a point, above the sheet. */
  private height(x: number, z: number, top: number) { const h = this.phys.castRay(new this.R.Ray({ x, y: Y + top, z }, { x: 0, y: -1, z: 0 }), top + 1, true, this.R.QueryFilterFlags.EXCLUDE_DYNAMIC); return h ? Math.max(0, top - h.timeOfImpact) : 0 }
  private whistle(n: number[]) { let at = 0; const t = TUNES[Math.abs(Math.round(n[0] * 3 + n[1] * 7)) % TUNES.length]; for (const [s, d] of t) { const f = 1046 * 2 ** (s / 12); this.sound.tone(f * .97, d * 1.25, .06, { to: f, at, a: .03 }); at += d } }
  /** Cars on roads, people on paths, boats on rivers, a train on rails. Worked out again whenever the lines change. */
  private live(dt: number) {
    if ((this.lifeT -= dt) < 0) {
      this.lifeT = 1.5; const lines = this.made.filter(m => LIFE[m.part[0]]), sum = lines.reduce((a, m) => a + m.part[1].length + 1000, 0)
      if (sum !== this.lifeN) {
        this.lifeN = sum; const chains: Part[] = [], old = new Map(this.movers.map(m => [m.key, m])), now: Mover[] = []
        for (const { part: p } of lines) { const c = chains.find(q => joins(q, p)); if (c) extend(c, p); else chains.push([p[0], [...p[1]], p[2] && [...p[2]]]) }
        for (const [k, n, h] of chains) {
          const pts: V2[] = []; for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]); if (pts.length < 6) continue
          const loop = pts.length > 25 && Math.hypot(pts[0][0] - n[n.length - 2], pts[0][1] - n[n.length - 1]) < 7, tr = new Track(pts, loop), hs = h ?? pts.map(() => 0), per = { road: 45, path: 22, river: 60, rail: 1 }[k]!, count = tr.len < 14 ? 0 : k === 'rail' ? (tr.len > 30 ? 3 : 1) : clamp(Math.round(tr.len / per), 1, 4)
          for (let i = 0; i < count && now.length < 60; i++) {
            const key = `${k} ${n[0].toFixed(1)} ${n[1].toFixed(1)} ${i}`, q = old.get(key); old.delete(key); if (q) { Object.assign(q, { tr, hs, loop }); now.push(q); continue }
            const obj = new THREE.Group(), legs: THREE.Object3D[] = [], what = k === 'road' ? 'car' : k === 'river' ? 'boat' : k === 'rail' ? (i ? 'wagon' : 'engine') : 'walker'; this.ink3(obj, shape(what)); obj.rotation.order = 'YZX'
            if (k === 'path') for (const s of [-.12, .12]) { const l = new THREE.Group(); l.position.set(0, .84, s); this.ink3(l, shape('leg')); legs.push(l); obj.add(l) }
            this.root.add(obj); now.push({ key, k, tr, hs, loop, s: k === 'rail' ? 14 : tr.len * (i + .3) / count, v: { road: 6, path: 1.3, river: 2.2, rail: 7 }[k]!, lane: { road: 1.6, path: .4, river: 1.6, rail: 0 }[k]!, off: k === 'rail' ? i * 4.5 : 0, obj, legs, fresh: true })
          }
        }
        for (const m of old.values()) this.root.remove(m.obj); this.movers = now
      }
    }
    const c = this.car.pos
    for (const m of this.movers) {
      const o = m.obj, stop = Math.hypot(o.position.x - c.x, o.position.z - c.z) < (m.k === 'path' ? 2.6 : 5.5) && Math.abs(o.position.y - c.y) < 2; if (!stop || m.k === 'rail') m.s += m.v * dt
      const L = m.tr.len, u = (((m.s - m.off) % (2 * L)) + 2 * L) % (2 * L), home = !m.loop && u > L, s = m.loop ? u % L : home ? 2 * L - u : u, p = m.tr.at(s), a = p[2] + (home ? Math.PI : 0), e = m.fresh ? 1 : Math.min(1, dt * (m.k === 'rail' ? 14 : 5)); m.fresh = false
      const cum = m.tr.cum; let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++; const h0 = m.hs[i] ?? 0, h1 = m.hs[i + 1] ?? m.hs[0] ?? 0, len = cum[i + 1] - cum[i] || 1, h = lerp(h0, h1, (s - cum[i]) / len), walk = stop ? 0 : Math.sin(m.s * 4.4) * .5
      o.position.set(lerp(o.position.x, p[0] + Math.sin(a) * m.lane, e), Y + h + .05 + (m.k === 'river' ? Math.sin(this.T * 1.4 + m.s) * .06 : 0), lerp(o.position.z, p[1] + Math.cos(a) * m.lane, e)); o.rotation.y += angDiff(o.rotation.y, a) * e; o.rotation.z = Math.atan((h1 - h0) / len) * (home ? -1 : 1); m.legs.forEach((l, j) => l.rotation.z = j ? walk : -walk)
    }
  }
  /** The line runs on a little ahead of the car and bends with the steering, so you see where it is going. */
  private unroll() {
    const c = this.car, p = this.stroke?.part; if (!p) { this.tip.visible = false; return }
    const n = p[1].slice(-2), hs = p[2]!.slice(-1), back = c.along < 0; let a = c.yaw, x = c.pos.x - c.fwd.x * .2, z = c.pos.z - c.fwd.z * .2, h = c.pos.y - Y - .9; const far = back || c.speed < .3 ? 1 : Math.min(10, 2 + c.speed * .8)
    for (let i = 0; i <= far; i++) { n.push(x, z); hs.push(h = this.height(x, z, h + 1.6)); a += Math.tan(c.steer) * .45; x += Math.cos(a) * 1.5; z -= Math.sin(a) * 1.5 }
    this.tip.visible = true; this.ink(this.tip, this.tool, n, hs, p[1].length / 2 - 1)
  }
  private say(t: string) { this.hint.textContent = t.trim() }
  private room() { if (this.made.length < MAX_PARTS) return true; this.say('The sheet is full. Erase something first.'); return false }
  private end() { const s = this.stroke; this.stroke = null; if (s && s.part[1].length < 4) { this.drop(s); this.made.splice(this.made.indexOf(s), 1) } if (this.dirty) this.save() }
  /** Where the next thing would go: under the pointer, or ahead of the car when only the keyboard is used. It may stand on top of something else. */
  private look() {
    this.aim = null; if (!this.on || !STAMP_KINDS.includes(this.tool)) return; const c = this.car, k = this.tool, along = ALONG.includes(k), b = shape(k).box, ahead = 7 + (along ? -b.min.x : b.max.z); let x = c.pos.x + c.fwd.x * ahead, z = c.pos.z + c.fwd.z * ahead, h = -1
    if (performance.now() - this.seen < 6000) {
      this.ray.setFromCamera(this.ndc, this.cam); const { origin: o, direction: d } = this.ray.ray, t = this.phys.castRayAndGetNormal(new this.R.Ray(o, d), 170, true, this.R.QueryFilterFlags.EXCLUDE_DYNAMIC); if (!t) return
      const side = t.normal.y < .9 ? .4 : 0; x = o.x + d.x * t.timeOfImpact + t.normal.x * side; z = o.z + d.z * t.timeOfImpact + t.normal.z * side; h = side ? -1 : Math.max(0, o.y + d.y * t.timeOfImpact - Y); if (h < .01) h = side ? -1 : 0
    }
    if (h < 0) h = this.height(x, z, c.pos.y - Y + 1.5)
    if (!this.turn && this.snap(k, x, z, h)) return
    // things face the nearest road, or the car if there is none
    let best = 18, tx = c.pos.x, tz = c.pos.z; for (const m of this.made) if (['road', 'path', 'river'].includes(m.part[0])) { const n = m.part[1]; for (let i = 0; i < n.length; i += 2) { const q = Math.hypot(n[i] - x, n[i + 1] - z); if (q < best) { best = q; tx = n[i]; tz = n[i + 1] } } }
    const r = along ? c.yaw : Math.round(Math.atan2(tx - x, tz - z) / (Math.PI / 12)) * Math.PI / 12; this.aim = [x, z, angDiff(0, r + this.turn), h]
  }
  /** Floors, decks, rooms and roofs line up with their neighbours; a ramp lines up with the edge of a deck. */
  private snap(k: string, x: number, z: number, h: number) {
    if (!(k in TILE) && k !== 'ramp') return false; let best = k === 'ramp' ? 13 : 12, f: number[] | null = null, on = false
    for (const m of this.made) { const top = TILE[m.part[0]]; if (!top || (k === 'ramp' && top < 1)) continue; const n = m.part[1], b = n[3] ?? 0, d = Math.hypot(n[0] - x, n[1] - z), over = Math.abs(b + top - h) < .15 && top > 1, level = Math.abs(b - h) < .3; if (d < best && (level || (over && k !== 'ramp' && d < 7))) { best = d; f = n; on = over } }
    if (!f) return false; const [fx, fz, r, b = 0] = f, C = Math.cos(r), S = Math.sin(r), lx = (x - fx) * C - (z - fz) * S, lz = (x - fx) * S + (z - fz) * C, wide = Math.abs(lx) > Math.abs(lz), put = (a: number, c: number, turn: number, y: number) => { this.aim = [fx + a * C + c * S, fz - a * S + c * C, angDiff(0, r + turn), y]; return true }
    if (on) { while (this.made.some(m => TILE[m.part[0]] > 1 && Math.hypot(m.part[1][0] - fx, m.part[1][1] - fz, (m.part[1][3] ?? 0) - h) < .3)) h += STOREY; return put(0, 0, 0, h) }
    if (k !== 'ramp') { let i = Math.round(lx / 10), j = Math.round(lz / 10); if (!i && !j) wide ? i = Math.sign(lx) || 1 : j = Math.sign(lz) || 1; return put(i * 10, j * 10, 0, b) }
    const s = Math.sign(wide ? lx : lz) || 1, e = clamp(Math.round((wide ? lz : lx) / 2.5) * 2.5, -2.5, 2.5); return wide ? put(s * 9.5, e, s > 0 ? Math.PI : 0, h) : put(e, s * 9.5, s > 0 ? Math.PI / 2 : -Math.PI / 2, h)
  }
  private ink3(to: THREE.Object3D, d: Drawn) { to.add(new THREE.Mesh(d.geo, this.fill), new THREE.LineSegments(d.edges, this.line)) }
  private make(part: Part, still = false): Made {
    const [k, n] = part, m: Made = { part, obj: new THREE.Group(), cols: [], loose: [], t: still ? 1 : 0 }, { R, phys } = this; this.made.push(m); this.root.add(m.obj)
    if (LINE_KINDS.includes(k)) { this.redraw(m); return m }
    const y = Y + (n[3] ?? 0), q = { x: 0, y: Math.sin(n[2] / 2), z: 0, w: Math.cos(n[2] / 2) }, C = Math.cos(n[2]), S = Math.sin(n[2]), at = (p: number[]) => [n[0] + p[0] * C + p[2] * S, y + p[1], n[1] - p[0] * S + p[2] * C] as const, s = shape(k), l = LOOSE[k]
    if (l) { m.t = 1; for (const p of l.at) { const [a, b, c] = l.half, body = phys.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...at(p)).setRotation(q).setLinearDamping(.25).setAngularDamping(.4)), obj = new THREE.Group(); phys.createCollider((l.kind === 'ball' ? R.ColliderDesc.ball(a) : l.kind === 'pin' ? R.ColliderDesc.cylinder(b, a) : R.ColliderDesc.cuboid(a, b, c)).setMass(l.mass).setFriction(.6).setRestitution(l.kind === 'ball' ? .7 : .15), body); this.ink3(obj, s); m.obj.add(obj); m.loose.push({ body, obj }) } return m }
    this.ink3(m.obj, s); m.obj.position.set(n[0], y, n[1]); m.obj.rotation.y = n[2]; if (s.moving) { m.mv = new THREE.Group(); this.ink3(m.mv, s.moving); m.obj.add(m.mv) }
    const solid = SOLID[k], add = (d: RAPIER.ColliderDesc | null, p: number[]) => { if (d) m.cols.push(phys.createCollider(d.setTranslation(...at(p)).setRotation(q).setFriction(.8))) }
    if (HULLS[k]) for (const p of HULLS[k]) add(R.ColliderDesc.convexHull(new Float32Array(p.flat())), [0, 0, 0]); else if (solid === 'hull') add(R.ColliderDesc.convexHull(new Float32Array(s.geo.attributes.position.array)), [0, 0, 0]); else for (const b of solid ?? []) add(R.ColliderDesc.cuboid(b[0], b[1], b[2]), b.slice(3))
    return m
  }
  private drop(m: Made) { this.root.remove(m.obj); if (LINE_KINDS.includes(m.part[0])) for (const o of m.obj.children) (o as THREE.Mesh).geometry.dispose(); for (const c of m.cols) this.phys.removeCollider(c, true); for (const l of m.loose) this.phys.removeRigidBody(l.body) }
  private redraw(m: Made) { this.ink(m.obj, m.part[0], m.part[1], m.part[2], 0) }
  /** Turns a line of points into a drawn road, path, river, railway, fence or row. from keeps dashes and waves in step when a line is drawn in two pieces. */
  private ink(obj: THREE.Object3D, k: string, n: number[], hs: number[] | undefined, from: number) {
    for (const o of obj.children) (o as THREE.Mesh).geometry.dispose(); obj.clear()
    const N = n.length / 2, tri: number[] = [], up: number[] = [], L: number[] = []; if (N < 2) return
    // raised lines are lifted a little more, or they would sink into the bend at the top of a ramp
    const y = (i: number) => { const h = hs?.[i] ?? 0; return Y + h + (h > .02 ? .11 : .02) }
    const at = (i: number, off: number): V2 => { const a = Math.max(0, i - 1) * 2, b = Math.min(N - 1, i + 1) * 2, dx = n[b] - n[a], dz = n[b + 1] - n[a + 1], l = Math.hypot(dx, dz) || 1; return [n[i * 2] - dz / l * off, n[i * 2 + 1] + dx / l * off] }
    const seg = (i: number, a: number, b = a, h = 0) => { const p = at(i, a), q = at(i + 1, b); L.push(p[0], y(i) + .02 + h, p[1], q[0], y(i + 1) + .02 + h, q[1]) }, quad = (i: number, a: number, b: number, c = a, d = b) => { const p = at(i, a), q = at(i, b), r = at(i + 1, c), s = at(i + 1, d), u = y(i), v = y(i + 1); tri.push(p[0], u, p[1], q[0], u, q[1], r[0], v, r[1], q[0], u, q[1], s[0], v, s[1], r[0], v, r[1]) }
    const copy = (what: string, i: number, off: number) => { const s = shape(what), p = at(i, off), c = at(i, 0), r = Math.atan2(c[0] - p[0], c[1] - p[1]), C = Math.cos(r), S = Math.sin(r); for (const [g, to] of [[s.geo, up], [s.edges, L]] as const) { const a = g.attributes.position.array; for (let j = 0; j < a.length; j += 3) to.push(p[0] + a[j] * C + a[j + 2] * S, y(i) + a[j + 1], p[1] - a[j] * S + a[j + 2] * C) } }
    for (let i = 0; i < N - 1; i++) {
      const q = i + from
      if (k === 'fence') { for (const h of [.5, 1]) seg(i, 3.6, 3.6, h); for (const o of [-.06, .06]) { const p = at(i, 3.6 + o); L.push(p[0], y(i), p[1], p[0], y(i) + 1.25, p[1]) } }
      else if (k === 'wall') { for (const h of [0, .4, .8, 1.2]) seg(i, 3.6, 3.6, h); const p = at(i, 3.6), r = at(i + 1, 3.6), u = y(i), v = y(i + 1); up.push(p[0], u, p[1], r[0], v, r[1], r[0], v + 1.2, r[1], p[0], u, p[1], r[0], v + 1.2, r[1], p[0], u + 1.2, p[1]); for (const h of [0, .4, .8]) { const t = h === .4 ? .5 : 0, mx = lerp(p[0], r[0], t), mz = lerp(p[1], r[1], t); L.push(mx, u + h, mz, mx, u + h + .4, mz) } }
      else if (k === 'avenue') { if (q % 5 === 2) for (const s of [-5, 5]) copy('tree', i, s) }
      else if (k === 'lights') { if (q % 9 === 2) copy('lamp', i, q % 18 > 8 ? 4.2 : -4.2) }
      else if (k === 'rail') { for (const s of [-.75, -.62, .62, .75]) seg(i, s, s, .08); for (const e of [i, i + .5]) { const j = Math.floor(e), t = e - j, a = at(j, 1.15), b = at(j, -1.15), c = at(j + 1, 1.15), d = at(j + 1, -1.15), h = lerp(y(j), y(j + 1), t); L.push(lerp(a[0], c[0], t), h, lerp(a[1], c[1], t), lerp(b[0], d[0], t), h, lerp(b[1], d[1], t)) } }
      else {
        const w = k === 'road' ? 3.2 : k === 'path' ? 1.1 : 4, wave = (j: number) => k === 'river' ? Math.sin((j + from) * .9) * .5 : 0; quad(i, w + wave(i), -w + wave(i), w + wave(i + 1), -w + wave(i + 1)); for (const s of [w, -w]) seg(i, s + wave(i), s + wave(i + 1))
        if (k === 'road') { if (q % 4 < 2) for (const o of [-.09, .09]) seg(i, o) } else if (k === 'river') { for (const o of [-1.9, 0, 1.9]) if ((q + o * 2 + 40) % 6 < 4) seg(i, o + Math.sin(q * .9 + o) * .4, o + Math.sin((q + 1) * .9 + o) * .4) } else if (q % 2) { const p = at(i, w), r = at(i, -w); L.push(p[0], y(i) + .02, p[1], r[0], y(i) + .02, r[1]) }
      }
    }
    const geo = (v: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g }
    if (tri.length) { const f = new THREE.Mesh(geo(tri), this.flat[k]); f.renderOrder = -2; f.frustumCulled = false; obj.add(f) } if (up.length) obj.add(new THREE.Mesh(geo(up), this.both)); if (!L.length) return
    const l = new THREE.LineSegments(geo(L), this.line); l.frustumCulled = false; obj.add(l)
  }
}
