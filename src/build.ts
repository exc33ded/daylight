import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import type { Car } from './car.ts'
import type { Sound } from './audio.ts'
import { VOID_Y } from './ending.ts'
import { angDiff, clamp, lerp, Track, type V2 } from './util.ts'
import { parseBuild, cutPart, joins, extend, climb, share, arc, GROUPS, LINE_KINDS, STAMP_KINDS, MAX_PARTS, type Lead, type Part } from './logic.ts'
import { GIVES, survey, mood, grow, rank, RANKS, type Town } from './city.ts'
import { shape, pictures, HULLS, SOLID, SOFT, LOOSE, MOVES, STOREY, type Drawn } from './shapes.ts'
// The empty sheet: lines that follow the car, things you put down, and the life that turns up in them.
const KEY = 'daylight-build', ERASED = 'daylight-build-erased', Y = VOID_Y
const ICON: Record<string, string> = {
  road: 'M7 21 10 3M17 21 14 3M12 20v-3M12 13v-3M12 7V4', path: 'M9 21c0-6 7-6 5-11S8 6 10 3M14 21c0-5 6-6 4-11s-5-5-4-7', river: 'M3 8c3-3 6 3 9 0s6 3 9 0M3 14c3-3 6 3 9 0s6 3 9 0M3 20c3-3 6 3 9 0s6 3 9 0', rail: 'M8 21 10 3M16 21 14 3M6 18h12M7 13h10M8 8h8M9 4h6', fence: 'M5 20V6l2-2 2 2v14M15 20V6l2-2 2 2v14M2 10h20M2 16h20',
  wall: 'M3 6h18v13H3ZM3 10h18M3 15h18M9 6v4M15 6v4M6 10v5M12 10v5M18 10v5M9 15v4M15 15v4', avenue: 'M6 21v-4M6 5l-4 7h2l-2 5h8l-2-5h2ZM18 21v-4M18 5l-4 7h2l-2 5h8l-2-5h2Z', lights: 'M5 21V5h4v2M13 21V5h4v2M3 21h4M11 21h4',
}
const LABEL: Record<string, string> = { echo: 'Echo ramp', wheel: 'Big wheel', fire: 'Camp fire' }, label = (k: string) => LABEL[k] ?? k[0].toUpperCase() + k.slice(1)
const NOTE: Record<string, string> = { echo: 'Take off from one side and land on the other.', whistle: 'Drive past and it whistles a tune.', deck: 'Drive up with a ramp, or stack them.', room: 'Drive in, or stack them for more floors.', roof: 'Put it on top of a room.', floor: 'They join up side by side.', bridge: 'Good for crossing a river.', ball: 'Drive into it.', blocks: 'Drive into them.', skittles: 'Drive into them.' }
/** What turns up on each kind of line: one for every per metres, at most cap on the whole sheet, none on a line shorter than min. */
const LIFE: Record<string, { per: number; cap: number; min: number }> = { road: { per: 150, cap: 5, min: 50 }, path: { per: 60, cap: 8, min: 14 }, river: { per: 200, cap: 3, min: 40 }, rail: { per: 1e9, cap: 1, min: 30 } }
/** Lines that can leave the ground, and half the width the car can drive on. */
const RAISE: Record<string, number> = { road: 3.2, path: 1.5, rail: 1.5, river: 4 }, HIGHEST = 8
const isBuilding = (k: string) => { const g = GIVES[k]; return !!g && (!!g.home || !!g.jobs) }
/** True if two boxes seen from above, each turned its own way, cover the same ground. A small overlap is let through. */
function overlap(a: THREE.Box3, ax: number, az: number, ar: number, b: THREE.Box3, [bx, bz, br]: number[]) {
  const pts = (q: THREE.Box3, x: number, z: number, r: number) => [[q.min.x, q.min.z], [q.max.x, q.min.z], [q.max.x, q.max.z], [q.min.x, q.max.z]].map(([u, v]) => [x + u * Math.cos(r) + v * Math.sin(r), z - u * Math.sin(r) + v * Math.cos(r)]), A = pts(a, ax, az, ar), B = pts(b, bx, bz, br)
  return [ar, ar + Math.PI / 2, br, br + Math.PI / 2].every(t => { const on = (q: number[][]) => q.map(v => v[0] * Math.cos(t) - v[1] * Math.sin(t)), u = on(A), v = on(B); return Math.min(Math.max(...u), Math.max(...v)) - Math.max(Math.min(...u), Math.min(...v)) > .4 })
}
/** Tightest bend when drawn by hand: a wide line needs more room. */
const TIGHT = (k: string) => k === 'path' ? 2.5 : k === 'rail' ? 9 : 5
/** Square pieces that join edge to edge, and how high their tops are. */
const TILE: Record<string, number> = { floor: .12, deck: STOREY, room: STOREY, roof: 0 }, ALONG = ['ramp', 'echo', 'bridge']
/** Short tunes for the whistle posts, as steps above a note and lengths in seconds. */
const TUNES = [[[0, .18], [4, .18], [7, .18], [12, .5]], [[7, .16], [7, .16], [9, .3], [4, .5]], [[12, .3], [9, .15], [7, .15], [4, .15], [7, .55]], [[0, .15], [7, .3], [5, .15], [4, .15], [0, .5]], [[4, .22], [5, .11], [7, .22], [12, .22], [11, .5]]]
/** A line is drawn a little above what carries it, or it would sink into the bend at the top of a ramp. */
const LIFT = (h: number) => Math.min(.11, .02 + h * .3)
interface Made { part: Part; obj: THREE.Object3D; cols: RAPIER.Collider[]; loose: { body: RAPIER.RigidBody; obj: THREE.Object3D }[]; mv?: THREE.Object3D; t: number; near?: boolean; hop?: number }
interface Mover { key: string; k: string; tr: Track; hs: number[]; loop: boolean; s: number; v: number; lane: number; off: number; obj: THREE.Group; legs: THREE.Object3D[]; fresh: boolean; y: number; vy: number; hop: number; wait: number; loose: number; body?: RAPIER.RigidBody }

export class Build {
  made: Made[] = []; tool = ''; on = false; root = new THREE.Group(); private tip = new THREE.Group(); private bin: Part[] = []; private stroke: Made | null = null; private dirty = 0; private T = 0; private air = 0; private echoT = 0; private lifeT = 0; private lifeN = -1
  above = false; people = 0; private town: Town = survey([]); private best = -1; private townT = 0; private stats = document.querySelector<HTMLElement>('#city')!; private marks: THREE.LineSegments; private ring: THREE.LineSegments; private ringT = 9; private takeoff: THREE.Vector3 | null = null
  private follow = false; private pen: { from: V2 | null; drag: boolean } | null = null; private shown = ''; private level = 0; private own = false; private lead: Lead = { h: 0, g: 0, from: 0, to: 0, hold: 0 }; private ahead: [number[], number[]] = [[], []]; private low = new Map<string, V2[]>(); private tipCol: RAPIER.Collider; private pole: THREE.LineSegments
  movers: Mover[] = []; private group = 0; private pics: Record<string, string> = {}; private ghost: THREE.LineSegments; private ndc = new THREE.Vector2(); private seen = -1e9; private turn = 0; private aim: [number, number, number, number] | null = null
  private line = new THREE.LineBasicMaterial({ color: '#e4f3ff' }); private fill = new THREE.MeshBasicMaterial({ color: '#123f94', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  private flat = Object.fromEntries([['road', '#2a62c4', .85], ['path', '#8db8ee', .45], ['river', '#39a0ee', .5]].map(([k, c, o]) => [k, new THREE.MeshBasicMaterial({ color: c as string, transparent: true, opacity: o as number, depthWrite: false, side: THREE.DoubleSide })]))
  private both = Object.assign(this.fill.clone(), { side: THREE.DoubleSide })
  private bar = document.querySelector<HTMLElement>('#build')!; private hint = document.querySelector<HTMLElement>('#build p')!; private ray = new THREE.Raycaster()
  constructor(scene: THREE.Scene, private R: typeof RAPIER, private phys: RAPIER.World, private car: Car, private cam: THREE.Camera, private canvas: HTMLCanvasElement, private sound: Sound, private place: string) {
    scene.add(this.root, this.tip); this.ghost = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffd057', transparent: true, opacity: .9 })); this.ghost.visible = false; this.ghost.frustumCulled = false; this.pole = new THREE.LineSegments(shape('post').edges, this.ghost.material as THREE.Material); this.pole.visible = false; scene.add(this.ghost, this.pole)
    this.marks = new THREE.LineSegments(new THREE.BufferGeometry(), this.ghost.material as THREE.Material); this.marks.frustumCulled = false
    const c: number[] = []; for (let i = 0; i < 28; i++) for (const j of [i, i + 1]) c.push(Math.cos(j / 14 * Math.PI), 0, Math.sin(j / 14 * Math.PI)); this.ring = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(c, 3)), new THREE.LineBasicMaterial({ color: '#e4f3ff', transparent: true })); this.ring.visible = false; scene.add(this.marks, this.ring)
    this.tipCol = phys.createCollider(R.ColliderDesc.trimesh(new Float32Array([0, Y - 50, 0, 1, Y - 50, 0, 0, Y - 50, 1]), new Uint32Array([0, 1, 2])).setFriction(1)); this.tipCol.setEnabled(false)
    const load = (k: string) => { try { return parseBuild(localStorage.getItem(k)) } catch { return [] } }; for (const p of load(KEY)) this.make(p, true); this.bin = load(ERASED); this.buttons()
    let at: [number, number] | null = null; const move = (e: PointerEvent) => { this.ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); this.seen = performance.now() }, moved = (e: PointerEvent) => !!at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) >= 6
    canvas.addEventListener('pointerdown', e => { at = [e.clientX, e.clientY]; move(e); this.pen = this.byHand && e.button === 0 ? { from: this.point(), drag: false } : null })
    canvas.addEventListener('pointermove', e => { move(e); if (this.pen && !this.pen.drag && moved(e)) { const f = this.pen.from, p = this.stroke?.part[1]; this.pen.drag = true; if (f && !(p && Math.hypot(p[p.length - 2] - f[0], p[p.length - 1] - f[1]) < 8)) this.start(f) } })
    canvas.addEventListener('pointerup', e => {
      move(e); const pen = this.pen, click = !moved(e); at = null; this.pen = null
      if (e.button === 2) { if (click && this.byHand && this.stroke) { this.finish(); this.say(`Finished. Click or drag to start another ${this.tool}.`) } }
      else if (pen?.drag) { this.trace(1.6); this.carry() } else if (pen) this.click(); else if (click && e.button === 0) { this.look(); this.put() }
    })
    canvas.addEventListener('pointercancel', () => { at = null; this.pen = null })
  }
  /** True while a line follows the car: tyre marks would only muddle it. */
  get drawing() { return this.on && this.follow && LINE_KINDS.includes(this.tool) }
  private get pointing() { return this.above || performance.now() - this.seen < 6000 }
  /** True while the mouse draws lines, so the left button must not turn the camera. */
  get byHand() { return this.on && !this.follow && LINE_KINDS.includes(this.tool) }
  show() { if (this.on) return; this.on = true; this.bar.hidden = this.stats.hidden = false; this.count(true); if (!this.tool) this.pick('road') }
  private buttons() {
    const [tabs, box] = this.bar.querySelectorAll('div'), kinds = GROUPS[this.group][1], missing = kinds.filter(k => !ICON[k] && !this.pics[k]); if (missing.length) Object.assign(this.pics, pictures(missing, this.line, this.fill))
    const button = (to: Element, html: string, f: () => void) => { const b = document.createElement('button'); b.innerHTML = html; b.onmousedown = e => e.preventDefault(); b.onclick = f; to.append(b); return b }, svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`
    tabs.replaceChildren(); GROUPS.forEach(([n], i) => button(tabs, n, () => this.open(i)).setAttribute('aria-pressed', String(i === this.group)))
    box.replaceChildren(); kinds.forEach((k, i) => { const b = button(box, `${ICON[k] ? svg(ICON[k]) : `<img src="${this.pics[k]}" alt="" />`}<span>${label(k)}</span><kbd>${(i + 1) % 10}</kbd>`, () => this.pick(k)); b.dataset.k = k; b.setAttribute('aria-pressed', String(k === this.tool)) })
    const v = button(box, svg('M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6') + '<span>Above</span><kbd>V</kbd>', () => this.over()); v.className = 'gap'; v.dataset.v = ''; v.setAttribute('aria-pressed', String(this.above))
    const f = button(box, svg('M4 16v-4l3-5h10l3 5v4ZM7 16v2M17 16v2M4 12h16') + '<span>Follow car</span><kbd>F</kbd>', () => this.toggle()); f.dataset.f = ''; f.setAttribute('aria-pressed', String(this.follow))
    button(box, svg('M12 20V5M6 11l6-6 6 6') + '<span>Higher</span><kbd>T</kbd>', () => this.raise(1)); button(box, svg('M12 4v15M6 13l6 6 6-6') + '<span>Lower</span><kbd>G</kbd>', () => this.raise(-1))
    button(box, svg('M9 20h11M5 14l8-9 6 5-8 10H8l-3-3ZM9 9.5l6 5') + '<span>Erase</span><kbd>Z</kbd>', () => this.erase()).className = 'gap'; button(box, svg('M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3') + '<span>Bring back</span><kbd>X</kbd>', () => this.back())
  }
  open(i: number) { this.group = (i + GROUPS.length) % GROUPS.length; this.buttons(); this.say(`${GROUPS[this.group][0]}: pick one, or press C for the next group.`); this.sound.tone(560, .08, .04, { type: 'triangle' }) }
  /** Looks down on the whole drawing; the car waits meanwhile. */
  over() {
    this.above = !this.above; if (this.above && this.follow) this.toggle(); this.bar.querySelector('[data-v]')?.setAttribute('aria-pressed', String(this.above)); this.sound.tone(this.above ? 440 : 660, .2, .05, { type: 'triangle', to: this.above ? 880 : 330 })
    this.say(this.above ? 'The driving keys move the view. The wheel zooms, and V goes back to the car.' : 'Back in the car.')
  }
  /** Switches between drawing with the mouse and letting the line follow the car. */
  toggle() {
    this.finish(); this.level = 0; this.own = false; this.follow = !this.follow; if (this.follow && this.above) this.over(); this.bar.querySelector('[data-f]')?.setAttribute('aria-pressed', String(this.follow)); this.sound.tone(this.follow ? 660 : 440, .12, .05, { type: 'triangle' })
    this.say(this.follow ? 'Lines now follow the car. F goes back to the mouse.' : 'Lines are drawn with the mouse again.')
  }
  pick(k: string) {
    this.finish(); this.level = 0; this.own = false; this.tool = this.tool === k ? '' : k; this.turn = 0; this.sound.tone(this.tool ? 660 : 440, .12, .05, { type: 'triangle' })
    for (const b of this.bar.querySelectorAll<HTMLElement>('[data-k]')) b.setAttribute('aria-pressed', String(b.dataset.k === this.tool))
    if (STAMP_KINDS.includes(this.tool)) this.ghost.geometry = shape(this.tool).whole.edges
    this.canvas.style.cursor = this.byHand ? 'crosshair' : ''
    this.say(!this.tool ? 'Just driving. Pick something to draw again.' : this.drawing ? `Drive, and the ${this.tool} follow${/s$/.test(this.tool) ? '' : 's'} you.` : this.byHand ? `Drag to draw, or click from point to point.${RAISE[this.tool] ? ' T goes up a floor, G comes down.' : ''}` : `Click to place it, or press ${this.place}. Q turns it. ${NOTE[this.tool] ?? ''}`)
  }
  /** Returns true if the key belonged to the drawing tools. */
  key(code: string) {
    if (!this.on) return false; const n = code.match(/^Digit(\d)$/), k = n && GROUPS[this.group][1][(+n[1] + 9) % 10]
    if (n) { if (k) this.pick(k) } else if (code === 'KeyV') this.over(); else if (code === 'KeyF') this.toggle(); else if (code === 'KeyT') this.raise(1); else if (code === 'KeyG') this.raise(-1); else if (code === 'KeyC') this.open(this.group + 1); else if (code === 'KeyZ') this.erase(); else if (code === 'KeyX') this.back(); else if (code === 'KeyQ') this.turn += Math.PI / 4; else return false
    return true
  }
  /** One floor up or down: for a line, from a little way ahead of the car; for a floor, where it will stand. */
  raise(by: number) {
    const line = !!RAISE[this.tool], L = this.lead; if (!line && !(this.tool in TILE)) return this.say(this.tool ? 'This one stands on whatever is under it. Roads, paths, rails, rivers and floors can be raised.' : 'Pick a road or a floor first.')
    const now = line && !this.own && this.stroke ? Math.round(L.h / STOREY) : this.level, to = clamp(now + by, 0, HIGHEST); if (to === now) return this.say(by > 0 ? 'That is as high as it goes.' : 'It is already on the ground.')
    this.level = to; if (line) { if (!L.hold) { L.from = this.own ? L.to : L.h; L.hold = this.follow ? 6 : 0 } L.to = to * STOREY; this.own = true }
    this.sound.tone(by > 0 ? 440 : 660, .14, .05, { type: 'triangle', to: by > 0 ? 660 : 440 }); this.say(line && !this.follow ? (to ? `Floor ${to}. The next piece ${by > 0 ? 'climbs' : 'comes down'} to it.` : 'The next piece comes down to the ground.') : line ? (to ? `Floor ${to}. Keep driving: the ${this.tool} ${by > 0 ? 'climbs' : 'comes down'} ahead of you.` : `The ${this.tool} comes back to the ground ahead of you.`) : to ? `Floor ${to}. It stands on its own legs.` : 'On the ground.')
  }
  /** The car springs up, and everything near it answers: cars, people and animals hop, loose things bounce. */
  jump() {
    if (!this.car.hop()) return false; this.sound.tone(210, .22, .12, { type: 'triangle', to: 520 }); this.puff(1.4); const c = this.car.pos, late = (x: number, z: number) => { const d = Math.hypot(x - c.x, z - c.z); return d < 45 ? .08 + d * .02 : 0 }
    for (const m of this.movers) { const t = late(m.obj.position.x, m.obj.position.z); if (t && m.k !== 'river' && m.k !== 'rail') m.hop = t }
    for (const m of this.made) if (SOFT.includes(m.part[0])) { const t = late(m.part[1][0], m.part[1][1]); if (t) m.hop = -t }
    return true
  }
  private puff(size: number) { this.ringT = 0; this.ring.position.copy(this.car.pos); this.ring.position.y -= .8; this.ring.userData.size = size }
  /** Keeps track of the air under the car, and makes a landing felt. */
  private flight(dt: number) {
    const c = this.car; if (this.air > .1 && !this.takeoff) this.takeoff = c.pos.clone()
    if (this.takeoff && c.ground > 2) {
      const far = Math.hypot(c.pos.x - this.takeoff.x, c.pos.z - this.takeoff.z), t = this.aloft, hard = clamp(t / 1.2, .2, 1); this.takeoff = null
      if (t > .3) { this.puff(2 + hard * 5); this.sound.strike(.35 * hard); for (const m of this.made) for (const l of m.loose) { const p = l.body.translation(), d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z), k = l.body.mass(); if (d < 14) l.body.applyImpulse({ x: 0, y: k * 6 * hard * (1 - d / 14), z: 0 }, true) } }
      if (this.on && t > .75 && far > 6) this.say(`Jump: ${Math.round(far)} metres, ${t.toFixed(1)} seconds in the air.`)
    }
    this.aloft = this.air || this.aloft; this.ringT += dt; const q = this.ringT / .5; this.ring.visible = q < 1; this.ring.scale.setScalar(1 + this.ring.userData.size * q); (this.ring.material as THREE.LineBasicMaterial).opacity = 1 - q
  }
  private aloft = 0
  /** Counts the town and shows how it is doing. */
  private count(first = false) {
    this.town = survey(this.made.map(m => m.part)); if (first) for (let i = 0; i < 300; i++) this.people = grow(this.town, this.people); else this.people = grow(this.town, this.people)
    const { happy, tip } = mood(this.town, this.people), r = rank(this.people), cell = (t: string, v: string | number) => `<span>${t} <b>${v}</b></span>`; this.stats.innerHTML = `<strong>${RANKS[r][1]}</strong>${cell('People', `${this.people} of ${this.town.has.home}`)}${cell('Jobs', this.town.has.jobs)}${cell('Happy', `${Math.round(happy * 100)}%`)}<em>${tip}</em>`
    if (r > this.best && !first && this.best >= 0) { this.say(r === 1 ? 'The first people have moved in.' : `Your drawing is now a ${RANKS[r][1].toLowerCase()}.`); [523, 659, 784, 1046].forEach((f, i) => this.sound.tone(f, .3, .07, { type: 'triangle', at: i * .11 })) } this.best = Math.max(this.best, r)
    // a yellow mark hangs over every building that no road reaches
    const v: number[] = []; for (const [k, n] of this.town.cut) { const x = n[0], z = n[1], y = Y + (n[3] ?? 0) + shape(k).box.max.y + 1.5; for (const [a, b] of [[1, 0], [0, 1]]) v.push(x, y, z, x + a * .7, y + 1.2, z + b * .7, x + a * .7, y + 1.2, z + b * .7, x, y + 2.4, z, x, y + 2.4, z, x - a * .7, y + 1.2, z - b * .7, x - a * .7, y + 1.2, z - b * .7, x, y, z) }
    this.marks.geometry.dispose(); this.marks.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  }
  put() {
    if (!this.on || !this.aim || !STAMP_KINDS.includes(this.tool)) return; const [x, z, r, h] = this.aim, k = this.tool, c = this.car.pos, dx = c.x - x, dz = c.z - z, b = shape(k).box, lx = dx * Math.cos(r) - dz * Math.sin(r), lz = dx * Math.sin(r) + dz * Math.cos(r)
    if (k !== 'floor' && !(k in TILE && h > c.y - Y + .5) && c.y - Y < h + b.max.y + 1 && lx > b.min.x - 1.7 && lx < b.max.x + 1.7 && lz > b.min.z - 1.7 && lz < b.max.z + 1.7) return this.say('Too close to the car. Move it, or click further away.')
    if (this.made.some(m => m.part[0] === k && Math.hypot(m.part[1][0] - x, m.part[1][1] - z, (m.part[1][3] ?? 0) - h) < .3)) return this.say('There is already one here.')
    if (isBuilding(k) && this.made.some(m => isBuilding(m.part[0]) && Math.abs((m.part[1][3] ?? 0) - h) < 2 && overlap(b, x, z, r, shape(m.part[0]).box, m.part[1]))) return this.say('Something already stands there.')
    // ponytail: loose pieces cost physics time, so there is a limit on sets of them
    if (LOOSE[k] && this.made.filter(m => LOOSE[m.part[0]]).length >= 30) return this.say('That is as many loose things as one sheet can hold.')
    if (!this.room()) return; this.make([k, h ? [x, z, r, h] : [x, z, r]]); this.sound.tone(520, .16, .07, { type: 'triangle', to: 780 }); this.save()
  }
  /** Takes back the last thing only; a line goes a short piece at a time. What is erased is kept, so it can always return. */
  erase() {
    this.end(); this.level = 0; this.own = false; const m = this.made[this.made.length - 1]; if (!m) return this.say('Nothing left to erase.')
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
      if (SOFT.includes(m.part[0])) { const n = m.part[1], dx = n[0] - c.pos.x, dz = n[1] - c.pos.z, d = Math.hypot(dx, dz) || 1, go = Math.max(0, 3.2 - d), e = Math.min(1, dt * 7); m.obj.position.x = lerp(m.obj.position.x, n[0] + dx / d * go, e); m.obj.position.z = lerp(m.obj.position.z, n[1] + dz / d * go, e); if (m.hop !== undefined) { m.hop += dt; m.obj.position.y = Y + (n[3] ?? 0) + Math.max(0, m.hop * (4.4 - 6.5 * m.hop)); if (m.hop > .7) m.hop = undefined } }
      if (m.part[0] === 'whistle') { const d = near(m); if (d < 9 && !m.near) { m.near = true; this.whistle(m.part[1]) } else if (d > 14) m.near = false }
    }
    // the echo ramp: your take-off comes back to you, fainter each time
    this.air = c.ground ? 0 : this.air + dt; this.echoT -= dt
    if (this.air > .12 && this.echoT < 0 && this.made.some(m => m.part[0] === 'echo' && near(m) < 15)) { this.echoT = 2.5; for (let i = 0; i < 5; i++) this.sound.tone(330, .34, .12 * .52 ** i, { type: 'triangle', to: 660, at: i * .3 }) }
    this.flight(dt); this.live(dt); if (this.on && (this.townT -= dt) < 0) { this.townT = 1; this.count() }
    if (!this.on) return; if (this.dirty && (this.dirty += dt) > 3) this.save()
    this.look(); this.ghost.visible = !!this.aim; this.pole.visible = !!this.aim && this.aim[3] > .3; if (this.aim) { this.pole.position.set(this.aim[0], Y, this.aim[1]); this.pole.scale.y = this.aim[3] || 1 } if (this.aim) { this.ghost.position.set(this.aim[0], Y + this.aim[3], this.aim[1]); this.ghost.rotation.y = this.aim[2] }
    if (this.byHand) return this.sketch()
    if (this.own && this.stroke && c.pos.y - Y < this.lead.h - 2) { this.end(); this.own = false; this.level = 0; this.say('Off the edge. Back on the ground.') }
    const x = c.pos.x - c.fwd.x * 1.4, z = c.pos.z - c.fwd.z * 1.4, p = this.stroke?.part, n = p?.[1], dx = n ? n[n.length - 2] - x : 1e9, dz = n ? n[n.length - 1] - z : 1e9, d = Math.hypot(dx, dz)
    if (this.own && d < 8 && dx * c.fwd.x + dz * c.fwd.z > .3) return // backing up along a raised line: leave it as it is
    this.unroll(); if (!this.drawing || d < 1.5) return
    if (this.own && p && n && d < 8) {
      let L = climb(this.lead, d); const s = this.height(x, z, L.h + 1); if (!L.to && !L.hold && L.h <= s + .02) { this.own = false; this.level = 0 }
      if (s > L.h) L = { ...L, h: s }; this.lead = L; n.push(x, z); p[2]!.push(L.h)
    } else {
      if (c.ground < 2) return; const h = this.height(x, z, c.pos.y - Y + 1.2)
      // after a hop the line is filled in over whatever is below, unless there was nothing there to carry it
      if (p && n && d > 3 && d < 30) for (let k = Math.ceil(d / 1.5), i = 1, x0 = n[n.length - 2], z0 = n[n.length - 1]; i < k; i++) { const X = lerp(x0, x, i / k), Z = lerp(z0, z, i / k), last = p[2]!.at(-1)!, y = this.height(X, Z, last + 1.5); if (Math.abs(y - last) > 1) { this.end(); break } n.push(X, Z); p[2]!.push(y) }
      const L = this.lead; this.lead = this.own ? { h, g: 0, from: h, to: L.to, hold: 6 } : { h, g: 0, from: h, to: h, hold: 0 }
      if (!p || !n || !this.stroke || d >= 30 || Math.abs(p[2]!.at(-1)! - h) > 1) {
        if (!this.room()) return; this.end(); const e = this.meet(x, z, h, -1); if (e && e[2] > .3 && !this.own) { this.level = Math.round(e[2] / STOREY); this.own = true; this.lead.to = this.level * STOREY } this.stroke = this.make([this.tool, e ? [e[0], e[1]] : [x, z], [e ? e[2] : h]], true); return
      }
      n.push(x, z); p[2]!.push(h)
    }
    this.redraw(this.stroke!); this.dirty ||= .01
    if (n.length >= 240) { this.end(); if (this.room()) this.stroke = this.make([this.tool, n.slice(-4), p[2]!.slice(-2)], true) } // long roads are kept in pieces, so only the last one is redrawn
  }
  /** Where the mouse points, at the height the line is at. */
  private point(): V2 | null {
    this.ray.setFromCamera(this.ndc, this.cam); const { origin: o, direction: d } = this.ray.ray; if (d.y > -.02) return null
    if (!this.stroke && !this.pen?.drag) { const t = this.phys.castRay(new this.R.Ray(o, d), 400, true, this.R.QueryFilterFlags.ONLY_FIXED); return t && [o.x + d.x * t.timeOfImpact, o.z + d.z * t.timeOfImpact] }
    const t = (Y + (this.own ? this.lead.to : this.lead.h) - o.y) / d.y; return t > 0 && t < 400 ? [o.x + d.x * t, o.z + d.z * t] : null
  }
  /** An end of a line of the same kind near the mouse, and the direction that leads away from that line. */
  private near(x: number, z: number, reach: number) {
    let best = reach, out: { x: number; z: number; h: number; a: number; on: number[] } | null = null
    for (const { part: [k, n, h] } of this.made) if (k === this.tool && n.length > 3) for (const [i, j] of [[0, 1], [n.length / 2 - 1, n.length / 2 - 2]]) { const X = n[i * 2], Z = n[i * 2 + 1], d = Math.hypot(X - x, Z - z); if (d < best) { best = d; out = { x: X, z: Z, h: h?.[i] ?? 0, a: Math.atan2(n[j * 2 + 1] - Z, X - n[j * 2]), on: i ? [n[j * 2], n[j * 2 + 1], n[j * 2 - 2], n[j * 2 - 1]] : n.slice(2, 6) } } }
    return out
  }
  private start([x, z]: V2) {
    this.finish(); if (!this.room()) return; const e = this.near(x, z, 5), h = e ? e.h : this.height(x, z, (this.level ? this.level * STOREY : 60) + 1)
    if (e && h > .3 && !this.level) this.level = Math.round(h / STOREY); this.own = this.level > 0; this.lead = { h, g: 0, from: h, to: this.own ? this.level * STOREY : h, hold: 0 }
    this.stroke = this.make([this.tool, e ? [e.x, e.z] : [x, z], [h]], true); this.heading = e ? e.a : null; this.sound.tone(560, .08, .05, { type: 'triangle' })
  }
  private heading: number | null = null; private goal: number | null = null; private lap: number[] = []
  /** The heights of new points at the end of the line, and how the line stands after them. */
  private plan(n: number[]) {
    let L = this.goal === null || !this.own ? this.lead : { ...this.lead, to: this.goal, hold: 0 }, own = this.own; const q = this.stroke!.part[1], hs: number[] = []; let x = q[q.length - 2], z = q[q.length - 1]
    for (let i = 0; i < n.length; i += 2) {
      const d = Math.hypot(n[i] - x, n[i + 1] - z); x = n[i]; z = n[i + 1]
      if (own) { L = climb(L, d); const s = this.height(x, z, L.h + 1); if (!L.to && L.h <= s + .02) own = false; if (s > L.h) L = { ...L, h: s } } else { const h = this.height(x, z, L.h + 1.2); L = { h, g: 0, from: h, to: h, hold: 0 } }
      hs.push(L.h)
    }
    return { hs, L, own }
  }
  private add(n: number[]) {
    const s = this.stroke; if (!s || !n.length) return; const { hs, L, own } = this.plan(n), p = s.part; if (this.own && !own) this.level = 0; if (this.goal !== null && own) this.level = Math.round(this.goal / STOREY); this.lead = L; this.own = own; p[1].push(...n); p[2]!.push(...hs)
    const [x0, z0, x1, z1] = p[1].slice(-4); this.heading = Math.atan2(z0 - z1, x1 - x0); this.redraw(s); this.dirty ||= .01
    if (p[1].length >= 240 && this.made.length < MAX_PARTS) { this.end(); this.stroke = this.make([this.tool, p[1].slice(-4), p[2]!.slice(-2)], true) }
  }
  /** The curve from the end of the line to the mouse. It catches on the end of another line, or on its own start. */
  private curve(): number[] | null {
    const q = this.stroke?.part[1], p = q && this.point(); if (!q || !p) return null; const x = q[q.length - 2], z = q[q.length - 1], e = this.near(p[0], p[1], 5), hit = !!e && Math.hypot(e.x - x, e.z - z) > 6, t = hit ? [e!.x, e!.z] : p; this.goal = hit ? e!.h : null; this.lap = hit ? e!.on : []
    return Math.hypot(t[0] - x, t[1] - z) > 170 ? null : arc(x, z, this.heading, t[0], t[1], TIGHT(this.tool))
  }
  private click() {
    if (!this.stroke) { const p = this.point(); if (p) { this.start(p); this.carry() } return }
    const q = this.stroke.part[1], p = this.point(); if (p && Math.hypot(p[0] - q[q.length - 2], p[1] - q[q.length - 1]) < 2.5) { this.finish(); return this.say(`Finished. Click or drag to start another ${this.tool}.`) }
    const n = this.curve(); if (!n) return this.say('That turn is too tight. Click further away, or right-click to finish.')
    const lap = this.lap; this.add(n); this.sound.tone(520, .12, .06, { type: 'triangle', to: 700 }); if (!lap.length) return this.carry()
    this.add(lap); this.finish(); this.say('Joined up. Click or drag to start another.') // running on a little covers the seam
  }
  private carry() { if (this.stroke) this.say(this.stroke.part[1].length > 2 ? 'Click to carry on from here, or right-click to finish.' : 'Now click where it should go. Right-click finishes.') }
  /** Lets the line run after the mouse while the button is held, turning no tighter than it should. */
  private trace(gap: number) {
    const p = this.point(), s = this.stroke; this.goal = null; if (!p || !s) return; const q = s.part[1], n: number[] = [], r = TIGHT(this.tool); let x = q[q.length - 2], z = q[q.length - 1], a = this.heading
    for (let i = 0; i < 60; i++) { const d = Math.hypot(p[0] - x, p[1] - z), to = Math.atan2(z - p[1], p[0] - x); if (d < gap) break; const t = a === null ? 0 : angDiff(a, to), most = 1.5 / r; if (gap < 3 && Math.abs(t) > 1.2) break; a = a === null ? to : a + clamp(Math.abs(t) > 1.5 ? Math.sign(t) * most : 3 * Math.sin(t) / d, -most, most); x += Math.cos(a) * 1.5; z -= Math.sin(a) * 1.5; n.push(x, z) }
    this.add(n)
  }
  /** Drawing with the mouse: the line while dragging, or a yellow preview of the next piece. */
  private sketch() {
    this.ahead = [[], []]; this.tipCol.setEnabled(false); if (this.pen?.drag) { this.trace(4); this.tip.visible = false; this.shown = ''; return }
    const q = this.stroke?.part, n = this.curve(); this.tip.visible = !!n; if (!q || !n) return
    const key = `${n.slice(-2).map(v => v.toFixed(1))} ${n.length} ${q[1].length} ${this.lead.to} ${this.tool}`; if (key === this.shown) return; this.shown = key
    this.ink(this.tip, this.tool, [...q[1].slice(-2), ...n], [...q[2]!.slice(-1), ...this.plan(n).hs], q[1].length / 2 - 1, undefined, q[1].length > 3 ? q[1].slice(-4, -2) : undefined); for (const o of this.tip.children) if (o instanceof THREE.LineSegments) o.material = this.ghost.material
  }
  /** The end of a line of the same kind that is close by, behind the car (-1) or ahead of it (1), so that roads join up. */
  private meet(x: number, z: number, h: number, way: number): [number, number, number] | null {
    const f = this.car.fwd; let best = 7, out: [number, number, number] | null = null
    for (const { part: [k, n, hs] } of this.made) if (k === this.tool && n.length > 3) for (const i of [0, n.length / 2 - 1]) { const dx = n[i * 2] - x, dz = n[i * 2 + 1] - z, d = Math.hypot(dx, dz), y = hs?.[i] ?? 0; if (d < best && d > .5 && Math.abs(y - h) < 1 && (dx * f.x + dz * f.z) * way > d * .5) { best = d; out = [n[i * 2], n[i * 2 + 1], y] } }
    return out
  }
  /** Ends a line properly: a raised one keeps the part under the car, and one that nearly touches another is joined to it. */
  private finish() {
    const p = this.stroke?.part; if (p && p[1].length > 3) {
      if (this.own) { p[1].push(...this.ahead[0]); p[2]!.push(...this.ahead[1]) }
      const e = this.follow && this.meet(p[1].at(-2)!, p[1].at(-1)!, p[2]!.at(-1)!, 1); if (e) { p[1].push(e[0], e[1]); p[2]!.push(e[2]) }
      if (e || this.own) { this.redraw(this.stroke!); this.dirty ||= .01 }
    }
    this.end()
  }
  /** Height of the surface below a point, above the sheet. */
  private height(x: number, z: number, top: number, not?: RAPIER.Collider) { const mine = [this.tipCol, this.stroke?.cols[0], not].map(c => c?.handle), h = this.phys.castRay(new this.R.Ray({ x, y: Y + top, z }, { x: 0, y: -1, z: 0 }), top + 1, true, this.R.QueryFilterFlags.ONLY_FIXED, undefined, undefined, undefined, c => !mine.includes(c.handle)); return h ? Math.max(0, top - h.timeOfImpact) : 0 }
  private whistle(n: number[]) { let at = 0; const t = TUNES[Math.abs(Math.round(n[0] * 3 + n[1] * 7)) % TUNES.length]; for (const [s, d] of t) { const f = 1046 * 2 ** (s / 12); this.sound.tone(f * .97, d * 1.25, .06, { to: f, at, a: .03 }); at += d } }
  /** Cars on roads, people on paths, boats on rivers, a train on rails. Worked out again whenever the lines change. */
  private live(dt: number) {
    if ((this.lifeT -= dt) < 0) {
      this.lifeT = 1.5; const lines = this.made.filter(m => LIFE[m.part[0]]), sum = lines.reduce((a, m) => a + m.part[1].length + 1000, 0) + Math.min(9, Math.floor(this.people / 6)) / 10
      if (sum !== this.lifeN) {
        this.lifeN = sum; const chains: Part[] = [], old = new Map(this.movers.map(m => [m.key, m])), now: Mover[] = []
        for (const { part: p } of lines) { const c = chains.find(q => joins(q, p)); if (c) extend(c, p); else chains.push([p[0], [...p[1]], p[2] && [...p[2]]]) }
        this.low.clear(); for (const { part: [, n, h] } of lines) for (let i = 0; i < n.length; i += 2) if ((h?.[i / 2] ?? 0) < .5) { const c = `${Math.floor(n[i] / 5)},${Math.floor(n[i + 1] / 5)}`, l = this.low.get(c); l ? l.push([n[i], n[i + 1]]) : this.low.set(c, [[n[i], n[i + 1]]]) }
        for (const m of lines) if (m !== this.stroke && m.part[2]?.some(h => h > .3)) this.redraw(m) // so that no pillar stands in a road or a river
        const len = (n: number[]) => { let l = 0; for (let i = 2; i < n.length; i += 2) l += Math.hypot(n[i] - n[i - 2], n[i + 1] - n[i - 1]); return l }, counts = new Map<Part, number>()
        for (const [k, { per, cap, min }] of Object.entries(LIFE)) { const c = chains.filter(q => q[0] === k); share(c.map(q => len(q[1])), per, k === 'road' ? Math.min(cap, 1 + Math.floor(this.people / 12)) : k === 'path' ? Math.min(cap, 2 + Math.floor(this.people / 6)) : cap, min).forEach((v, i) => counts.set(c[i], v)) }
        for (const chain of chains) {
          const [k, n, h] = chain
          const pts: V2[] = []; for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]); if (pts.length < 6) continue
          const loop = pts.length > 25 && Math.hypot(pts[0][0] - n[n.length - 2], pts[0][1] - n[n.length - 1]) < 7, tr = new Track(pts, loop), hs = h ?? pts.map(() => 0), count = counts.get(chain)! * (k === 'rail' ? 3 : 1)
          for (let i = 0; i < count; i++) {
            const key = `${k} ${n[0].toFixed(1)} ${n[1].toFixed(1)} ${i}`, q = old.get(key); old.delete(key); if (q) { Object.assign(q, { tr, hs, loop }); now.push(q); continue }
            const obj = new THREE.Group(), legs: THREE.Object3D[] = [], what = k === 'road' ? 'car' : k === 'river' ? 'boat' : k === 'rail' ? (i ? 'wagon' : 'engine') : 'walker'; this.ink3(obj, shape(what)); obj.rotation.order = 'YZX'
            if (k === 'path') for (const s of [-.12, .12]) { const l = new THREE.Group(); l.position.set(0, .84, s); this.ink3(l, shape('leg')); legs.push(l); obj.add(l) }
            this.root.add(obj); now.push({ key, k, tr, hs, loop, s: k === 'rail' ? 14 : tr.len * (i + .3) / count, v: { road: 6, path: 1.3, river: 2.2, rail: 7 }[k]!, lane: { road: 1.6, path: .4, river: 1.6, rail: 0 }[k]!, off: k === 'rail' ? i * 4.5 : 0, obj, legs, fresh: true, y: 0, vy: 0, hop: 0, wait: 0, loose: 0, body: k === 'road' ? this.solidCar() : undefined })
          }
        }
        for (const m of old.values()) { this.root.remove(m.obj); if (m.body) this.phys.removeRigidBody(m.body) } this.movers = now
      }
    }
    const car = this.car, c = car.pos
    for (const m of this.movers) {
      const o = m.obj, dx = c.x - o.position.x, dz = c.z - o.position.z, gap = Math.hypot(dx, dz) || 1, level = Math.abs(o.position.y + .8 - c.y) < 1.8, front = (dx * Math.cos(o.rotation.y) - dz * Math.sin(o.rotation.y)) / gap
      if (m.body && m.loose <= 0 && level && gap < 3.7) { const v = car.body.linvel(), push = -(v.x * dx + v.z * dz) / gap; if (push > 5) this.knock(m, v, push) }
      if (m.loose > 0) { m.loose -= dt; const t = m.body!.translation(); o.position.set(t.x, t.y, t.z); o.quaternion.copy(m.body!.rotation() as THREE.Quaternion); if (m.loose > 0) continue; m.body!.setBodyType(this.R.RigidBodyType.KinematicPositionBased, true); m.y = Math.max(t.y - Y, 0); m.vy = 2.5 }
      // it waits only for what is in front of it
      const stop = m.k !== 'rail' && level && gap < (m.k === 'path' ? 2.6 : 6.5) && front > (m.k === 'path' ? -2 : .3); if (!stop) m.s += m.v * dt; m.wait = stop ? m.wait + dt : 0; if (m.body && m.wait > 2.5) { m.wait = -6; this.sound.honk() }
      const L = m.tr.len, u = (((m.s - m.off) % (2 * L)) + 2 * L) % (2 * L), home = !m.loop && u > L, s = m.loop ? u % L : home ? 2 * L - u : u, p = m.tr.at(s), a = p[2] + (home ? Math.PI : 0), e = m.fresh ? 1 : Math.min(1, dt * (m.k === 'rail' ? 14 : 5))
      const cum = m.tr.cum; let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++; const h0 = m.hs[i] ?? 0, h1 = m.hs[i + 1] ?? m.hs[0] ?? 0, len = cum[i + 1] - cum[i] || 1, h = lerp(h0, h1, (s - cum[i]) / len) + .05, walk = stop ? 0 : Math.sin(m.s * 4.4) * .5
      // height: carried by the road while it rises, free to fly off when it drops away
      if (m.hop > 0 && (m.hop -= dt) <= 0) m.vy = 5.2; m.vy -= 13 * dt; m.y += m.vy * dt; if (m.fresh || m.k === 'river' || m.k === 'rail' || m.y <= h) { m.vy = m.fresh || stop ? 0 : (h1 - h0) / len * m.v * (home ? -1 : 1); m.y = h } m.fresh = false
      o.position.set(lerp(o.position.x, p[0] + Math.sin(a) * m.lane, e), Y + m.y + (m.k === 'river' ? Math.sin(this.T * 1.4 + m.s) * .06 : 0), lerp(o.position.z, p[1] + Math.cos(a) * m.lane, e)); o.rotation.x *= 1 - e; o.rotation.y += angDiff(o.rotation.y, a) * e; o.rotation.z = lerp(o.rotation.z, m.y > h + .05 ? m.vy * .03 : Math.atan((h1 - h0) / len) * (home ? -1 : 1), Math.min(1, dt * 10)); m.legs.forEach((l, j) => l.rotation.z = m.y > h + .05 ? (j ? .7 : -.7) : j ? walk : -walk)
      if (m.body) { m.body.setNextKinematicTranslation(o.position); m.body.setNextKinematicRotation(o.quaternion) }
    }
  }
  private solidCar() { const { R, phys } = this, b = phys.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, Y - 40, 0).setLinearDamping(.3).setAngularDamping(.8)); phys.createCollider(R.ColliderDesc.cuboid(1.8, .55, .8).setTranslation(0, .75, 0).setMass(1.6).setFriction(.5).setRestitution(.25), b); return b }
  /** A hard hit throws a car off its road. After a few seconds it finds its way back. */
  private knock(m: Mover, v: { x: number; z: number }, push: number) {
    const b = m.body!, o = m.obj, side = Math.random() < .5 ? -1 : 1; m.loose = 3.6; b.setBodyType(this.R.RigidBodyType.Dynamic, true); b.setTranslation({ x: o.position.x, y: o.position.y + .1, z: o.position.z }, true); b.setLinvel({ x: v.x * .85, y: 1.5 + push * .22, z: v.z * .85 }, true); b.setAngvel({ x: side * push * .12, y: side * push * .16, z: 0 }, true)
    this.car.recoil(o.position.x, o.position.z, .3); this.sound.strike(clamp(push / 16, .3, 1)); this.puff(3)
  }
  /** The line runs on a little ahead of the car and bends with the steering, so you see where it is going. */
  private unroll() {
    const c = this.car, p = this.stroke?.part; if (!p || !this.drawing) { this.tip.visible = false; this.tipCol.setEnabled(false); this.ahead = [[], []]; return }
    const n = p[1].slice(-2), hs = p[2]!.slice(-1), back = c.along < 0; let a = c.yaw, x = c.pos.x - c.fwd.x * .2, z = c.pos.z - c.fwd.z * .2, h = c.pos.y - Y - .9, L = this.lead; const far = this.own ? 13 : back || c.speed < .3 ? 1 : Math.min(12, 3 + c.speed * .9)
    for (let i = 0; i <= far; i++) {
      if (this.own) { L = climb(L, Math.hypot(x - n[n.length - 2], z - n[n.length - 1])); h = Math.max(L.h, this.height(x, z, L.h + 1)) } else h = this.height(x, z, h + 1.6)
      n.push(x, z); hs.push(h); a += Math.tan(c.steer) * .45; x += Math.cos(a) * 1.5; z -= Math.sin(a) * 1.5
    }
    this.ahead = [n.slice(2, 10), hs.slice(1, 5)]; this.tip.visible = true; const hard = this.ink(this.tip, this.tool, n, hs, p[1].length / 2 - 1, undefined, p[1].length > 3 ? p[1].slice(-4, -2) : undefined)
    // the car already stands on this piece, so it is solid too, and overlaps the finished part a little
    if (this.own) { this.top(this.tool, [...p[1].slice(-10, -2), ...n], [...p[2]!.slice(-5, -1), ...hs], hard); this.tipCol.setShape(new this.R.TriMesh(new Float32Array(hard), Uint32Array.from({ length: hard.length / 3 }, (_, i) => i))) } this.tipCol.setEnabled(this.own)
  }
  private say(t: string) { this.hint.textContent = t.trim() }
  private room() { if (this.made.length < MAX_PARTS) return true; this.say('The sheet is full. Erase something first.'); return false }
  private end() { const s = this.stroke; this.stroke = null; if (s && s.part[1].length < 4) { this.drop(s); this.made.splice(this.made.indexOf(s), 1) } if (this.dirty) this.save() }
  /** Where the next thing would go: under the pointer, or ahead of the car when only the keyboard is used. It may stand on top of something else. */
  private look() {
    this.aim = null; if (!this.on || !STAMP_KINDS.includes(this.tool)) return; const c = this.car, k = this.tool, along = ALONG.includes(k), b = shape(k).box, ahead = 7 + (along ? -b.min.x : b.max.z); let x = c.pos.x + c.fwd.x * ahead, z = c.pos.z + c.fwd.z * ahead, h = -1
    if (this.pointing) {
      this.ray.setFromCamera(this.ndc, this.cam); const { origin: o, direction: d } = this.ray.ray, t = this.phys.castRayAndGetNormal(new this.R.Ray(o, d), 400, true, this.R.QueryFilterFlags.ONLY_FIXED); if (!t) return
      const side = t.normal.y < .9 ? .4 : 0; x = o.x + d.x * t.timeOfImpact + t.normal.x * side; z = o.z + d.z * t.timeOfImpact + t.normal.z * side; h = side ? -1 : Math.max(0, o.y + d.y * t.timeOfImpact - Y); if (h < .01) h = side ? -1 : 0
    }
    if (this.level && k in TILE) { h = this.level * STOREY; const { origin: o, direction: d } = this.ray.ray; if (this.pointing && d.y < 0) { const t = Math.min(400, (Y + h - o.y) / d.y); if (t > 0) { x = o.x + d.x * t; z = o.z + d.z * t } } }
    if (h < 0) h = this.height(x, z, c.pos.y - Y + 1.5)
    if (!this.turn && this.snap(k, x, z, h)) return
    // things face the nearest road, square to it, or the car if there is none; buildings also stand clear of it
    let best = 22, r = along ? c.yaw : Math.round(Math.atan2(c.pos.x - x, c.pos.z - z) / (Math.PI / 12)) * Math.PI / 12, push: V2 | null = null
    if (!along) for (const { part: [w, n] } of this.made) if (w === 'road' || w === 'path' || w === 'river') for (let i = 0; i < n.length; i += 2) {
      const d = Math.hypot(n[i] - x, n[i + 1] - z); if (d >= best) continue; best = d
      const a = Math.max(0, i - 2), e = Math.min(n.length - 2, i + 2), tx = n[e] - n[a], tz = n[e + 1] - n[a + 1], l = Math.hypot(tx, tz) || 1, side = (x - n[i]) * tz - (z - n[i + 1]) * tx < 0 ? -1 : 1, nx = side * tz / l, nz = -side * tx / l, off = (x - n[i]) * nx + (z - n[i + 1]) * nz, need = b.max.z + (w === 'road' ? 4.2 : w === 'path' ? 2 : 5)
      r = Math.atan2(-nx, -nz); push = isBuilding(k) && h < .3 && off < need ? [nx * (need - off), nz * (need - off)] : null
    }
    if (push) { x += push[0]; z += push[1] }
    this.aim = [x, z, angDiff(0, r + this.turn), h]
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
    // a floor in the air gets legs, unless it stands on another one
    if (k in TILE && k !== 'roof' && n[3] > .3 && !this.made.some(o => o !== m && TILE[o.part[0]] > 1 && Math.hypot(o.part[1][0] - n[0], o.part[1][1] - n[1]) < .3 && Math.abs((o.part[1][3] ?? 0) + STOREY - n[3]) < .3)) for (const a of [-4.8, 4.8]) for (const b of [-4.8, 4.8]) { const leg = new THREE.Group(); this.ink3(leg, shape('post')); leg.position.set(a, -n[3], b); leg.scale.y = n[3]; m.obj.add(leg); add(R.ColliderDesc.cuboid(.15, n[3] / 2, .15), [a, -n[3] / 2, b]) }
    if (HULLS[k]) for (const p of HULLS[k]) add(R.ColliderDesc.convexHull(new Float32Array(p.flat())), [0, 0, 0]); else if (solid === 'hull') add(R.ColliderDesc.convexHull(new Float32Array(s.geo.attributes.position.array)), [0, 0, 0]); else for (const b of solid ?? []) add(R.ColliderDesc.cuboid(b[0], b[1], b[2]), b.slice(3))
    return m
  }
  private drop(m: Made) { this.root.remove(m.obj); if (LINE_KINDS.includes(m.part[0])) for (const o of m.obj.children) (o as THREE.Mesh).geometry.dispose(); for (const c of m.cols) this.phys.removeCollider(c, true); for (const l of m.loose) this.phys.removeRigidBody(l.body) }
  private redraw(m: Made) {
    const [k, n, h] = m.part, hard = this.ink(m.obj, k, n, h, 0, m.cols[0]); if (!RAISE[k] || !h?.some(v => v > .3) || n.length < 4) { for (const c of m.cols) this.phys.removeCollider(c, true); m.cols = []; return }
    this.top(k, n, h, hard); const v = new Float32Array(hard), i = Uint32Array.from({ length: v.length / 3 }, (_, i) => i) // reshaping keeps the car up; removing and adding would drop it for a moment
    if (m.cols[0]) m.cols[0].setShape(new this.R.TriMesh(v, i)); else m.cols = [this.phys.createCollider(this.R.ColliderDesc.trimesh(v, i).setFriction(1))]
  }
  /** Adds the surface of a raised line that the car drives on. */
  private top(k: string, n: number[], h: number[], to: number[]) {
    const N = n.length / 2, w = RAISE[k], e = (i: number, o: number) => { const a = Math.max(0, i - 1) * 2, b = Math.min(N - 1, i + 1) * 2, dx = n[b] - n[a], dz = n[b + 1] - n[a + 1], l = Math.hypot(dx, dz) || 1; return [n[i * 2] - dz / l * o, Y + h[i] + LIFT(h[i]), n[i * 2 + 1] + dx / l * o] }
    for (let i = 0; i < N - 1; i++) to.push(...e(i, w), ...e(i, -w), ...e(i + 1, w), ...e(i, -w), ...e(i + 1, -w), ...e(i + 1, w))
  }
  /** Turns a line of points into a drawn road, path, river, railway, fence or row. from keeps dashes and waves in step when a line is drawn in two pieces. */
  private ink(obj: THREE.Object3D, k: string, n: number[], hs: number[] | undefined, from: number, self?: RAPIER.Collider, before?: number[]): number[] {
    for (const o of obj.children) (o as THREE.Mesh).geometry.dispose(); obj.clear()
    const N = n.length / 2, tri: number[] = [], up: number[] = [], L: number[] = [], hard: number[] = []; if (N < 2) return hard
    const y = (i: number) => { const h = hs?.[i] ?? 0; return Y + h + LIFT(h) }
    const at = (i: number, off: number): V2 => { const old = !i && before, a = Math.max(0, i - 1) * 2, b = Math.min(N - 1, old ? 0 : i + 1) * 2, dx = n[b] - (old ? old[0] : n[a]), dz = n[b + 1] - (old ? old[1] : n[a + 1]), l = Math.hypot(dx, dz) || 1; return [n[i * 2] - dz / l * off, n[i * 2 + 1] + dx / l * off] }
    const seg = (i: number, a: number, b = a, h = 0) => { const p = at(i, a), q = at(i + 1, b); L.push(p[0], y(i) + .02 + h, p[1], q[0], y(i + 1) + .02 + h, q[1]) }, quad = (i: number, a: number, b: number, c = a, d = b) => { const p = at(i, a), q = at(i, b), r = at(i + 1, c), s = at(i + 1, d), u = y(i), v = y(i + 1); tri.push(p[0], u, p[1], q[0], u, q[1], r[0], v, r[1], q[0], u, q[1], s[0], v, s[1], r[0], v, r[1]) }
    // where nothing carries a raised line it gets a slab and pillars; clear is the room below it
    const wide = RAISE[k] && k !== 'path' ? RAISE[k] : 1.1, clear = Array.from({ length: N }, (_, i) => RAISE[k] && (hs?.[i] ?? 0) > .3 ? hs![i] - this.height(n[i * 2], n[i * 2 + 1], hs![i] + .2, self) : 0)
    const face = (a: number[], b: number[], c: number[], d: number[]) => up.push(...a, ...b, ...c, ...b, ...d, ...c), D = .35
    const pillar = (x: number, z: number, y0: number, y1: number) => {
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of this.low.get(`${Math.floor(x / 5) + a},${Math.floor(z / 5) + b}`) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < 4.6) return
      const c = [[-.25, -.25], [.25, -.25], [.25, .25], [-.25, .25]]; c.forEach((p, i) => { const q = c[(i + 1) % 4], from = up.length; face([x + p[0], y0, z + p[1]], [x + q[0], y0, z + q[1]], [x + p[0], y1, z + p[1]], [x + q[0], y1, z + q[1]]); hard.push(...up.slice(from)); L.push(x + p[0], y0, z + p[1], x + p[0], y1, z + p[1]) })
    }
    const slab = (i: number) => {
      const e = (j: number, o: number, down: number) => { const p = at(j, o); return [p[0], y(j) - down, p[1]] }, u = Math.min(D, clear[i]), v = Math.min(D, clear[i + 1])
      face(e(i, wide, .02), e(i, -wide, .02), e(i + 1, wide, .02), e(i + 1, -wide, .02)); face(e(i, wide, u), e(i, -wide, u), e(i + 1, wide, v), e(i + 1, -wide, v)); for (const s of [wide, -wide]) { face(e(i, s, 0), e(i, s, u), e(i + 1, s, 0), e(i + 1, s, v)); L.push(...e(i, s, u), ...e(i + 1, s, v)); if (k === 'rail') L.push(...e(i, s, 0), ...e(i + 1, s, 0)) }
      if ((i + from) % 6 === 0 && clear[i] > 1.2) for (const o of wide > 2 ? [wide - .8, .8 - wide] : [0]) { const p = at(i, o); pillar(p[0], p[1], Y + hs![i] - clear[i], y(i) - D) }
    }
    const copy = (what: string, i: number, off: number) => { const s = shape(what), p = at(i, off), c = at(i, 0), r = Math.atan2(c[0] - p[0], c[1] - p[1]), C = Math.cos(r), S = Math.sin(r); for (const [g, to] of [[s.geo, up], [s.edges, L]] as const) { const a = g.attributes.position.array; for (let j = 0; j < a.length; j += 3) to.push(p[0] + a[j] * C + a[j + 2] * S, y(i) + a[j + 1], p[1] - a[j] * S + a[j + 2] * C) } }
    for (let i = 0; i < N - 1; i++) {
      const q = i + from; if (clear[i] > .15 || clear[i + 1] > .15) slab(i)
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
    if (tri.length) { const f = new THREE.Mesh(geo(tri), this.flat[k]); f.renderOrder = -2; f.frustumCulled = false; obj.add(f) } if (up.length) obj.add(new THREE.Mesh(geo(up), this.both)); if (!L.length) return hard
    const l = new THREE.LineSegments(geo(L), this.line); l.frustumCulled = false; obj.add(l); return hard
  }
}
