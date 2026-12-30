import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import '@fontsource/caveat-brush/latin-400.css'
import '@fontsource/alegreya/latin-400.css'
import '@fontsource/alegreya-sans/latin-400.css'
import '@fontsource/alegreya-sans/latin-500.css'
import '@fontsource/alegreya-sans/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './style.css'
import { parseSave, bridgeOpen, tick, resist, cracksAt, tug, TUG, fresh, type Save } from './logic.ts'
import { ISLANDS, BRIDGES, DECK, islandAt, type Entry } from './layout.ts'
import { World } from './world.ts'
import { Sky } from './sky.ts'
import { Car } from './car.ts'
import { Sound } from './audio.ts'
import { UI, $, keyName, timeText } from './ui.ts'
import { Cracks, Blueprint, VOID_Y } from './ending.ts'
import { Build } from './build.ts'
import { Crowd } from './people.ts'
import { Gates, GATE } from './gate.ts'
import { wind } from './flora.ts'
import { loadModels } from './real.ts'
import { LOOP } from './islands/5-ai.ts'
import { Track, lerp, clamp, smooth, angDiff } from './util.ts'

const KEY = 'daylight', store = { get: () => { try { return localStorage.getItem(KEY) } catch { return null } }, set: (s: string) => { try { localStorage.setItem(KEY, s) } catch { /* private mode: play on without saving */ } } }
const save: Save = parseSave(store.get())
if (matchMedia('(prefers-reduced-motion: reduce)').matches && !store.get()) save.opt.calm = true
const known = new Set(ISLANDS.flatMap(i => i.entries.map(e => e.id))), found = new Set(save.found.filter(f => known.has(f)))
const counts = () => ISLANDS.map(i => i.entries.filter(e => found.has(e.id)).length)
type Mode = 'title' | 'drive' | 'blue'
let mode: Mode = 'title', hour = 18.1, wiped = false
const persist = () => { if (wiped) return; save.found = [...found]; if (mode === 'drive') { save.hour = hour; save.pos = [safe.x, safe.z, safe.yaw] } store.set(JSON.stringify(save)) }
const safe = { x: -270 - 67, z: -270 + 97, yaw: 1.5 }

async function boot() {
  const canvas = $<HTMLCanvasElement>('#view'), btn = $<HTMLButtonElement>('#start')
  let renderer: THREE.WebGLRenderer
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !save.opt.low, powerPreference: 'high-performance' }) }
  catch { btn.remove(); $('#small').className = 'err'; $('#small').textContent = 'Daylight needs WebGL, and this browser could not start it. Try a recent version of Chrome, Edge, Firefox or Safari, or turn on hardware acceleration.'; return }
  const models = await loadModels(p => { btn.textContent = p < .995 ? `Loading ${Math.floor(p * 100)}%` : 'Waking up…'; btn.style.setProperty('--p', p * 100 + '%') }); await RAPIER.init()
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .82
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .3, 2000), phys = new RAPIER.World({ x: 0, y: -13, z: 0 }), sky = new Sky(scene, save.opt.low), sound = new Sound(), car = new Car(RAPIER, phys, models.car)
  scene.environment = models.env
  phys.timestep = 1 / 60; scene.add(car.group)
  const world = new World(scene, RAPIER, phys)
  let ui: UI
  await world.build({ hour: () => hour, speed: () => car.speed, toast: (t, k) => { if (mode === 'drive') { ui.toast(t, k); if (t.startsWith('Counted')) { save.counted = true; persist() } } }, sound: n => mode === 'drive' && world.isles[2].group.visible && islandAt(car.pos.x, car.pos.z).i === 2 && sound[n](), counted: () => save.counted || save.free }, save.opt.low, save.free, i => bridgeOpen(i, counts(), save.free), n => btn.textContent = `Building the world, ${Math.round(n * 100)}%`, models.person)
  ui = new UI(save, world.isles.map(i => i.terrain), id => found.has(id))
  const gates = new Gates(scene, save.free); let warp = 0, freeze = 0, lurch = 0, lurchV = 0; const lurchDir = new THREE.Vector3()
  const cracks = new Cracks($<HTMLCanvasElement>('#glass')); let blue: Blueprint | null = null, build: Build | null = null, falling = false, quiet = false, drop = 0, ratio = Math.min(devicePixelRatio, save.opt.low ? 1 : 1.5)
  const ground = (x: number, z: number) => { let h = -6; for (const { terrain: t } of world.isles) { const a = x - t.def.cx, b = z - t.def.cz; if (Math.abs(a) < 184 && Math.abs(b) < 184) h = Math.max(h, t.at(a, b)) } return h }
  const size = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cracks.size() }; size(); addEventListener('resize', size)

  // ---- markers over things you can discover ----
  const marks = ISLANDS.flatMap((d, i) => d.entries.map(e => ({ e, i, x: d.cx + e.x, z: d.cz + e.z, y: ground(d.cx + e.x, d.cz + e.z) })))
  const gem = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.42).scale(1, 1.35, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), marks.length), ringM = new THREE.InstancedMesh(new THREE.RingGeometry(2.3, 2.6, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false, toneMapped: false }), marks.length)
  const tint = () => { const c = new THREE.Color(); marks.forEach((m, i) => { c.set(found.has(m.e.id) ? '#c9a9b8' : '#ffffff'); gem.setColorAt(i, c); ringM.setColorAt(i, c) }); gem.instanceColor!.needsUpdate = ringM.instanceColor!.needsUpdate = true }
  tint(); gem.frustumCulled = ringM.frustumCulled = false; scene.add(gem, ringM)

  // ---- input ----
  const held = new Set<string>(), k = save.opt.keys, alt: Record<string, string> = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'boost', Enter: 'discover' }
  const act = (code: string) => Object.keys(k).find(a => k[a] === code) ?? alt[code], down = (a: string) => held.has(a), DRIVE = ['forward', 'back', 'left', 'right', 'brake', 'boost']
  let orbit = 0, tilt = 0, zoom = 1, drag: [number, number] | null = null, idle = 9
  addEventListener('keydown', e => {
    if (mode === 'title') return
    if (e.code === 'Escape') { if (!ui.open) { e.preventDefault(); pauseMenu() } return }
    if (mode === 'blue' && !ui.open && !e.ctrlKey && !e.metaKey && !e.repeat && build?.key(e.code)) return e.preventDefault()
    const a = act(e.code || 'Key' + e.key.toUpperCase()); if (!a || (ui.open && a !== 'journal')) return
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return
    e.preventDefault(); if (e.repeat) return; held.add(a)
    if (a === 'journal' && mode === 'drive') { const d = $<HTMLDialogElement>('#journal'); d.open ? d.close() : ui.journal() }
    if (a === 'discover') mode === 'blue' ? build?.put() : tryDiscover()
    if (a === 'brake' && mode === 'blue' && build?.jump()) return
    if (a === 'reset' && (mode === 'drive' || mode === 'blue')) reset()
    if (auto && mode === 'drive' && DRIVE.includes(a)) (pushT = 0)
  })
  // E a moment too early still counts; E again closes the card, but not by an accidental double tap
  let wantT = 0
  const tryDiscover = () => { const open = !$('#card').hidden; if (near && !(open && ui.shown === near.id)) { wantT = 0; discover(near) } else if (open) { if (performance.now() - ui.since > 900) ui.hideCard() } else wantT = 1 }
  $('#prompt').onclick = () => tryDiscover()
  addEventListener('keyup', e => { const a = act(e.code || 'Key' + e.key.toUpperCase()); if (a) held.delete(a) }); addEventListener('blur', () => held.clear())
  canvas.addEventListener('contextmenu', e => { if (mode === 'blue') e.preventDefault() }); canvas.addEventListener('pointerdown', e => { if (!(mode === 'blue' && build?.byHand && e.button === 0)) drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId) }); canvas.addEventListener('pointerup', () => drag = null); canvas.addEventListener('pointercancel', () => drag = null)
  canvas.addEventListener('pointermove', e => { if (!drag) return; orbit -= (e.clientX - drag[0]) * .006; tilt = clamp(tilt + (e.clientY - drag[1]) * .004, -.36, .75); drag = [e.clientX, e.clientY]; idle = 0 })
  canvas.addEventListener('wheel', e => { zoom = clamp(zoom * (1 + Math.sign(e.deltaY) * .08), .55, 1.8) }, { passive: true })
  const pauseMenu = () => { held.clear(); $('#toWorld').hidden = mode !== 'blue'; $('#toBlue').hidden = mode !== 'drive' || !save.free; $<HTMLDialogElement>('#pause').showModal() }
  const opt = save.opt, vol = $<HTMLInputElement>('#vol'), calm = $<HTMLInputElement>('#calm'), low = $<HTMLInputElement>('#low'); vol.value = String(opt.vol); calm.checked = opt.calm; low.checked = opt.low; sound.vol = opt.vol
  vol.oninput = () => { opt.vol = +vol.value; sound.setVol(opt.vol); persist() }; calm.onchange = () => { opt.calm = calm.checked; persist() }; low.onchange = () => { opt.low = low.checked; persist(); location.reload() }
  $('#wipe').onclick = () => { wiped = true; const n = fresh(); n.opt = save.opt; store.set(JSON.stringify(n)); try { localStorage.removeItem('daylight-build'); localStorage.removeItem('daylight-build-erased') } catch { /* private mode */ } location.reload() }; $('#toBlue').onclick = () => { $<HTMLDialogElement>('#pause').close(); toBlue(); quiet = true; blue!.draw = 1.5; build!.show() }; $('#toWorld').onclick = () => { save.hour = 6.2; persist(); location.reload() }; ui.keys(persist)

  // ---- state that changes as you play ----
  let near: Entry | null = null, island = -1, level = save.free ? 0 : save.level, auto = false, last = performance.now(), acc = 0, T = 0, saveT = 0, pingT = 8, fineT = 0, honkT = 0, bellH = -1, stuck = 0, bridgeSeen = false, wasGround = 4, vy = 0
  let r = 0, pushT = 9, tugT = 0, tugged = 0, veer = 0, surge = 0, cracked = 0, line = -1, apS = 0, dwell = 0, stop: Entry | null = null, tour = 0
  const path = new Track([[-118, 118], [-72, 72], ...LOOP.pts.slice(0, 1)], false), stops = ISLANDS[4].entries.map(e => ({ e, s: LOOP.nearest(e.x, e.z).s })), pathAt = (s: number) => s < path.len ? path.at(s) : LOOP.at(s - path.len)
  const setLevel = (l: number) => { level = l; car.setLevel(l); if (!save.free) save.level = Math.max(1, l); car.top = l >= 4 ? 11 : 14; car.topBoost = l >= 4 ? 13 : 24; $('#clock').hidden = l < 3; $('#gps').hidden = l < 4; $('#fines').hidden = l < 4 || !save.fines }
  let hitsT = 0; const showHits = () => { const h = $('#hits'); h.classList.add('on'); clearTimeout(hitsT); hitsT = window.setTimeout(() => h.classList.remove('on'), 6000); $('#hits b').textContent = String(save.hits); $('#hits span').textContent = save.hits === 1 ? 'person hit' : 'people hit' }
  const discover = (e: Entry, a = false) => { const n = !found.has(e.id), b = counts(); found.add(e.id); ui.card(e, n, a); if (n) { a ? sound.chime() : sound.found(); tint(); const i = ISLANDS.findIndex(q => q.entries.includes(e)); if (!save.free && i < 4 && !bridgeOpen(i, b, false) && bridgeOpen(i, counts(), false)) setTimeout(() => ui.toast('The next bridge is open.'), 900); ui.place(island, counts()[island], save); persist() } }
  const reset = () => { if (mode === 'blue') car.place(car.pos.x, VOID_Y + 1.3, car.pos.z, car.yaw); else { car.place(safe.x, Math.max(ground(safe.x, safe.z), DECK - .2) + 1.4, safe.z, safe.yaw) } }
  const engage = () => { auto = true; car.top = 9; car.topBoost = 9; $('#prompt').hidden = true; let b = 1e9; for (let s = 0; s < path.len + LOOP.len; s += 2) { const p = pathAt(s), d = Math.hypot(p[0] - car.pos.x, p[1] - car.pos.z); if (d < b) { b = d; apS = s } } if (b > 12) { const p = pathAt(apS); car.place(p[0], DECK + 1.3, p[1], p[2]) } }
  let shake = 0
  const LINES = [[.02, 'Manual input is not required.'], [.2, 'Please do not resist.'], [.36, 'Do not resist. Everyone is comfortable.'], [.62, 'This behaviour has been recorded.'], [.84, 'Stop.']] as const
  /** What the empty sheet says: from when, until when, in seconds. */
  const SAY = [[1.8, 4.8, 'You got out.'], [5.4, 9, 'No road here. No map. Nobody keeping time.'], [9.6, 14, 'Build your own.']] as const, OPEN = 9.6, tone = renderer.toneMapping
  /** The same spot, camera, speed and held keys, but on the empty sheet. */
  const toBlue = () => {
    persist(); mode = 'blue'; auto = false; ui.voice(''); ui.hideCard(); document.body.classList.add('void'); setLevel(0); Crowd.wake = 0; car.top = 15; car.topBoost = 25; car.steady()
    for (const o of car.chassis.children) if (o !== car.lamp) o.visible = false // the lamp must stay: one light fewer makes every material compile again
    drop = VOID_Y - Math.max(ground(car.pos.x, car.pos.z), DECK - .3); car.lift(drop); cam.position.y += drop
    phys.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setTranslation(0, VOID_Y - 1, 0).setFriction(1)); blue = sheet ?? new Blueprint(models.car); build = new Build(blue.scene, RAPIER, phys, car, cam, canvas, sound, keyName(k.discover))
  }
  /** Made while the player still pushes, so nothing has to be prepared at the moment the glass goes. */
  let sheet: Blueprint | null = null
  const prepare = () => { sheet = new Blueprint(models.car); renderer.toneMapping = THREE.NoToneMapping; void renderer.compileAsync(sheet.scene, cam); renderer.toneMapping = tone }
  const breakGlass = () => {
    renderer.render(scene, cam); cracks.draw(1); cracks.shatter(canvas); falling = true; sound.shatter(); sound.silence(.02); save.free = true; save.level = 1; save.pos = null; save.fines = 0; persist(); toBlue(); save.pos = null; persist()
  }
  const NOTES = ['You have 3 new messages.', 'Mum: are you free this weekend?', 'You have not opened the app today.', 'Your parking session is about to end.', 'Reply now: quick question about Monday.', 'Someone you may know posted a photo.', 'Your screen time was up 14% last week.', 'Meeting moved to 18:30.', 'Your payment is due.', 'Rate your last journey.', 'Battery low.', '27 people are looking at this.']

  // ---- start ----
  hour = 18.15; car.place(-270 - 52.6, DECK + 1.2, -270 + 68, 3.9); car.setLevel(level)
  const begin = () => {
    if (mode !== 'title') return; sound.start(); $('#title').classList.add('gone'); document.body.classList.remove('titled'); $('#hud').hidden = false; canvas.focus?.(); btn.blur()
    hour = save.hour; if (save.pos) { safe.x = save.pos[0]; safe.z = save.pos[1]; safe.yaw = save.pos[2] } mode = 'drive'; setLevel(level); reset(); cam.position.copy(car.pos).add(new THREE.Vector3(-20, 16, 20)); if (level === 5) engage(); if (!found.size && !save.free) setTimeout(() => ui.toast('Drive towards the floating lights.'), 5200)
  }
  addEventListener('beforeunload', () => { persist(); build?.save() }); document.addEventListener('visibilitychange', () => { if (document.hidden) persist() })

  const target = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3(), O = new THREE.Object3D(); let lift = 0, wide = 0, camYaw = 2.4, dist = 15, fps = 60, slow = 0
  function step(dt: number) {
    const i = car.input
    if (mode === 'title') { i.gas = i.turn = 0; i.brake = true; i.boost = false }
    else if (auto) {
      const pos = car.pos; let s = apS; while (Math.hypot(pathAt(s)[0] - pos.x, pathAt(s)[1] - pos.z) < 6.5) s += .5; apS = s; const p = pathAt(s), tx = p[0] + Math.sin(p[2]) * veer, tz = p[1] + Math.cos(p[2]) * veer, a = angDiff(car.yaw, Math.atan2(-(tz - pos.z), tx - pos.x)); if (apS > path.len + LOOP.len) { apS -= LOOP.len; tour++; if (r < .02) { ui.voice('Another lap? There is nothing you need to do.'); setTimeout(() => { if (r < .02) ui.voice('') }, 6000) } }
      i.turn = clamp(a * 2.2, -1, 1); i.gas = dwell > 0 ? 0 : clamp(.62 + surge * .6, 0, 1); car.top = 9 + Math.max(0, surge) * 6; i.brake = dwell > 0 || surge < -.45; i.boost = false
    } else {
      const go = mode === 'drive' || mode === 'blue', o = !ui.open && go && !build?.above; i.gas = o ? (down('forward') ? 1 : 0) - (down('back') ? 1 : 0) : 0; i.turn = o ? (down('left') ? 1 : 0) - (down('right') ? 1 : 0) : 0; i.brake = o ? mode === 'drive' && down('brake') : true; i.boost = o && down('boost')
    }
    car.step(dt); phys.step(); car.after(dt)
  }
  function drive(dt: number) {
    const p = car.pos, at = islandAt(p.x, p.z), on = at.d < 4, d = ISLANDS[at.i], lx = p.x - d.cx, lz = p.z - d.cz
    if (at.i !== island && at.d < 0) { island = at.i; document.body.dataset.era = String(save.free ? 0 : Math.max(at.i, level - 1)); ui.arrive(d.name, save.free && at.i === 4 ? 'Your day is your own.' : d.line); ui.place(at.i, counts()[at.i], save); if (at.i === 2) sound.bell(.12) }
    // keep a safe place to return to
    if (car.ground === 4 && car.body.translation().y > 2.2 && car.flipped === 0 && (stuck += dt) > .8) { stuck = 0; if (at.d < -6 || Math.abs(car.body.translation().y - DECK - .9) < .6) { safe.x = p.x; safe.z = p.z; safe.yaw = car.yaw } }
    if (p.y < -.7) { sound.burst(600, .7, .5, 'lowpass'); reset() } else if (car.flipped > 1.6) { car.place(p.x, p.y + 1.2, p.z, car.yaw) }
    // bridges: each crossing changes the car
    if (!save.free) for (let b = 0; b < 4; b++) { const { a, b: e, w } = BRIDGES[b], dx = e[0] - a[0], dz = e[1] - a[1], L = Math.hypot(dx, dz), t = ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / L / L, side = Math.abs((p.x - a[0]) * dz - (p.z - a[1]) * dx) / L
      if (side < w && t > .5 && t < 1.05 && level < b + 2) { setLevel(b + 2); ui.upgrade(level); sound.chime(); persist(); document.body.dataset.era = String(b + 1); setTimeout(() => { if ($('#card').textContent?.includes('Added to your car')) ui.hideCard() }, 9000); if (level === 5) engage() }
      if (side < w && t > -.03 && t < .06 && !bridgeOpen(b, counts(), false) && !bridgeSeen) { bridgeSeen = true; ui.toast(`This bridge opens when you have found 6 things on this island. You have ${counts()[b]}.`); setTimeout(() => bridgeSeen = false, 12000) } }
    // discoveries
    let best = 7.2; near = null; if (!auto) for (const m of marks) { const q = Math.hypot(m.x - p.x, m.z - p.z); if (q < best) { best = q; near = m.e } }
    if (!auto) { ui.prompt(near && $('#card').hidden ? (found.has(near.id) ? 'Read again' : 'Discover') : '', near ? keyName(k.discover) : ''); if (near && (wantT > 0 || down('discover')) && $('#card').hidden && !found.has(near.id)) tryDiscover(); wantT -= dt; if (!near && !$('#card').hidden && ui.shown && performance.now() - ui.since > ui.read) ui.hideCard() }
    ui.car = [p.x, p.z, car.yaw]; const cell = `${Math.round(p.x / 24)},${Math.round(p.z / 24)}`; if (save.seen[save.seen.length - 1] !== cell && !save.seen.includes(cell)) save.seen.push(cell)
    if (level >= 3) { $('#clock').textContent = timeText(hour); const h = Math.floor(hour); if (h !== bellH) { if (bellH >= 0 && at.i === 2 && on && [6, 12, 18].includes(h)) sound.bell(.2); bellH = h } }
    if (level >= 4) {
      let g: [number, number] | null = null, q = 1e9; for (const m of marks) if (m.i === at.i && !found.has(m.e.id)) { const z = Math.hypot(m.x - p.x, m.z - p.z); if (z < q) { q = z; g = [m.x, m.z] } } ui.gps(p.x, p.z, car.yaw, g)
      if (level === 4) { if ((pingT -= dt) < 0) { pingT = 11 + Math.random() * 12; ui.toast(NOTES[Math.random() * NOTES.length | 0]); sound.ping() }
        fineT -= dt; if (at.i === 3 && on && fineT < 0 && car.speed > 2 && world.isles[3].terrain.grass(lx, lz) > .5) { fineT = 22; save.fines += 60; $('#fines').hidden = false; ui.toast('Driving on the grass. Fine: £60. Your number plate was recorded.', 'fine'); sound.shutter(); if (!opt.calm) { $('#edge').animate([{ opacity: .35 }, { opacity: 0 }], 260) } } $('#fines').textContent = `Fines £${save.fines}` }
    }
    if (auto) autopilot(dt)
    if ((saveT += dt) > 6) { saveT = 0; persist() }
  }
  function autopilot(dt: number) {
    // The car answers a key, but it runs on a track nobody can see: held or not, the pull always ends back on it.
    const hold = DRIVE.some(down) && !ui.open, side = (down('right') ? 1 : 0) - (down('left') ? 1 : 0), along = (down('forward') ? 1 : 0) - (down('back') || down('brake') ? 1 : 0), way = side * 2 + along
    if (hold) pushT = 0; pushT += dt; if (!hold || way !== tugged) tugT = 0; tugged = way; const u = hold ? tug(tugT) : 0
    if (hold) { if (tugT % TUG < dt) sound.tone(150, .3, .05, { to: 110 }); if (Math.abs(tugT % TUG - .95) < dt / 2) sound.thud(); tugT += dt }
    veer = lerp(veer, side * u * 3.2, Math.min(1, dt * 6)); surge = lerp(surge, along * u, Math.min(1, dt * 6))
    if (Math.abs(surge) > .02) { const v = car.body.linvel(), q = 1 + surge * dt * (surge < 0 ? 2.6 : 1); car.body.setLinvel({ x: v.x * q, y: v.y, z: v.z * q }, true) }
    const before = r; r = resist(r, pushT < .55, dt); const n = cracksAt(r); if (n > cracked) { sound.tick(r); cracks.hit(r); if (!opt.calm) shake = .1 } cracked = n
    if (dwell > 0) { dwell -= hold ? 9 : dt; if (dwell <= 0) { ui.hideCard(); stop = null } } else if (apS > path.len) { const s = apS - path.len - 6; for (const q of stops) if (q.e !== stop && s >= q.s && s < q.s + 1.5 && tour >= 0 && r < .02) { stop = q.e; dwell = 9.5; discover(q.e, true) } }
    let l = -1; LINES.forEach((x, n) => { if (r >= x[0]) l = n }); if (l !== line) { line = l; ui.voice(l >= 0 ? LINES[l][1] : ''); if (l >= 0) ui.hideCard() } else if (r < before && r < .02) ui.voice('')
    if (r > .3 && !sheet) prepare()
    Crowd.wake = smooth(.42, .8, r); cracks.draw(r); if (r >= 1) breakGlass()
  }
  function frame(now: number) {
    requestAnimationFrame(frame); const raw = Math.min(.1, (now - last) / 1000); last = now; if (document.hidden) return; const paused = ui?.open && mode !== 'title', dt = paused ? 0 : raw * (freeze > 0 ? .12 : 1); freeze = Math.max(0, freeze - raw); T += dt; wind.t.value = T
    if (mode !== 'title') { fps = lerp(fps, 1 / Math.max(raw, .001), .04); slow = fps < 40 ? slow + raw : 0; if (slow > 3 && ratio > .8) { ratio -= .2; slow = 0; size() } }
    if (falling && !cracks.fall(raw, opt.calm)) { falling = false; cracks.clear(); sound.mute = false; sound.setVol(opt.vol) }
    acc = Math.min(acc + dt, .1); while (acc >= 1 / 60) { vy = car.body.linvel().y; step(1 / 60); acc -= 1 / 60; if (car.ground > 2 && wasGround < 2 && vy < -4) sound.bump(-vy * .03); wasGround = car.ground }
    car.sync(acc * 60, dt); const p = car.pos
    if (mode === 'blue') { blue!.update(dt, car, !build!.drawing); build!.update(dt); if (blue!.draw > OPEN) build!.show(); const say = !quiet && SAY.find(x => blue!.draw >= x[0] && blue!.draw < x[1]), box = $('#say'); box.classList.toggle('on', !!say); if (say && box.textContent !== say[2]) box.textContent = say[2]; sound.engineOnly(car.speed, car.input.gas); if (p.y < VOID_Y - 3) reset(); camera(raw); blue!.trace(renderer, scene, cam, drop, tone); renderer.render(blue!.scene, cam); return }
    if (mode === 'drive') { hour = tick(hour, dt); drive(dt) } if ((mode as Mode) === 'blue') return
    const at = islandAt(p.x, p.z), nearI = (i: number) => smooth(110, -10, Math.hypot(p.x - ISLANDS[i].cx, p.z - ISLANDS[i].cz) - ISLANDS[i].r), smoke = nearI(2), clean = nearI(4)
    camera(raw); sky.update(hour, p, cam.position, smoke, clean); wind.car.value.copy(p); scene.environmentIntensity = lerp(.46, .05, sky.night)
    Crowd.hittable = mode === 'drive' && !auto; const honk = world.update(dt, T, hour, car, sky.night, clean, opt.low, Crowd.wake); honkT -= dt; if (honk && honkT < 0 && at.i === 3) { honkT = 4 + Math.random() * 4; sound.honk() }
    if (Crowd.blows.length) {
      const hard = clamp(car.speed / 16, .3, 1); save.hits += Crowd.blows.length; showHits(); persist(); sound.strike(hard)
      // each person takes about a fifth of the car's speed; a whole crowd cannot take more than half at once
      const share = Math.min(.5, .22 * Crowd.blows.length) / Crowd.blows.length; for (const b of Crowd.blows) car.recoil(b.x, b.z, share); Crowd.blows.length = 0
      freeze = .05 + .04 * hard
      if (!opt.calm) { lurchDir.set(car.fwd.x, -.25, car.fwd.z).multiplyScalar(Math.sign(car.along) || 1); lurchV = 15 * hard; shake = .16 + .2 * hard; $('#hits').animate([{ scale: 1.35 }, { scale: 1 }], 260) }
    }
    const gate = gates.update(dt, T, p)
    if (gate >= 0 && mode === 'drive') { sound.portal(); if (!opt.calm) { warp = 1; shake = .3; $('#edge').animate([{ opacity: .6, background: GATE[gate] }, { opacity: 0, background: GATE[gate] }], { duration: 900, easing: 'ease-out' }) } }
    const u = world.sea.u; u.t.value = T; u.fc.value.copy(sky.horizon); u.sky.value.copy(sky.zenith); u.fr.value.set(sky.fog.near, sky.fog.far); u.lum.value = lerp(1, .45, sky.night)
    car.lamp.intensity = level >= 3 ? 260 * sky.night : 0
    marks.forEach((m, i) => { const q = Math.hypot(m.x - p.x, m.z - p.z), f = found.has(m.e.id), s = q < 190 && !(m.i === 4 && !save.free) && mode === 'drive' ? 1 : 0; O.position.set(m.x, m.y + 4 + Math.sin(T * 2 + i) * .25, m.z); O.rotation.set(0, T * 1.4, 0); O.scale.setScalar(s * (f ? .55 : 1.15)); O.updateMatrix(); gem.setMatrixAt(i, O.matrix); O.position.y = m.y + .14; O.scale.setScalar(s * (f ? .6 : 1) * (1 + Math.sin(T * 2.4) * .04)); O.updateMatrix(); ringM.setMatrixAt(i, O.matrix) }); gem.instanceMatrix.needsUpdate = ringM.instanceMatrix.needsUpdate = true
    if (mode === 'drive') { let fd = 1e9; for (const f of world.fires) fd = Math.min(fd, f.distanceTo(p)); sound.update(dt, { speed: car.speed, gas: car.input.gas, slip: car.ground ? car.slip : 0, island: at.i, near: smooth(30, -20, at.d), shore: smooth(-45, 0, at.d), fire: smooth(22, 4, fd), hour, night: sky.night, strain: r * 2 }) }
    renderer.render(scene, cam)
  }
  function camera(dt: number) {
    const p = car.pos; idle += dt
    if (warp > 0) { warp = Math.max(0, warp - dt * 1.1); cam.fov = 42 + 26 * warp * warp; cam.updateProjectionMatrix() }
    if (mode === 'title') { const a = 2.05 + Math.sin(T * .07) * .16; target.set(-270 - 60, DECK + 1.6, -270 + 65); cam.position.set(target.x + Math.cos(a) * 21, DECK + 6.2, target.z + Math.sin(a) * 21); look.copy(target).add(new THREE.Vector3(-3.5, 1.4, -1)); cam.lookAt(look); return }
    if (car.speed > 1.5 && idle > 1.2) { orbit *= 1 - Math.min(1, dt * 1.3); tilt *= 1 - Math.min(1, dt * .8) }
    const dir = car.along < -1.5 && !auto ? car.yaw : car.yaw; camYaw += angDiff(camYaw, dir) * Math.min(1, dt * (.7 + Math.min(car.speed, 16) * .14)); wide = lerp(wide, build?.on ? 1 : 0, Math.min(1, dt * 1.2)); const a = camYaw + orbit, pitch = clamp(.46 + wide * .16 + tilt, .08, 1.3), D = (14.5 + car.speed * .16) * zoom * (1 + wide * .55)
    target.set(p.x, p.y + 1.1, p.z); want.set(-Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch))
    const aim = (pt: number) => want.set(-Math.cos(a) * Math.cos(pt), Math.sin(pt), Math.sin(a) * Math.cos(pt)), free = () => { const h = phys.castRay(new RAPIER.Ray(target, want), D, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC); return h ? h.timeOfImpact - .6 : D }
    // look over walls and roofs before moving in close
    let L = D; if (mode === 'drive') { let up = 0, best = -1; for (const e of [0, .22, .44, .66, .88]) { aim(Math.min(1.42, pitch + e)); const f = free(); if (f > best + 1.5) { best = f; up = e } if (f >= D * .9) break } lift = lerp(lift, up, Math.min(1, dt * 3.5)); aim(Math.min(1.42, pitch + lift)); L = Math.max(4.5, Math.max(free(), Math.min(best, dist))) } else if (lift > .001) { lift = lerp(lift, 0, Math.min(1, dt * 1.5)); aim(Math.min(1.42, pitch + lift)) }
    dist = lerp(dist, L, Math.min(1, dt * (L < dist ? 12 : 2.2))); cam.position.copy(target).addScaledVector(want, dist); if (mode === 'drive') cam.position.y = Math.max(cam.position.y, ground(cam.position.x, cam.position.z) + 1.2)
    // you are thrown forward as the car checks, then settle back
    if (lurch || lurchV) { const h = Math.min(dt, .033); lurchV += (-150 * lurch - 15 * lurchV) * h; lurch += lurchV * h; if (Math.abs(lurch) + Math.abs(lurchV) < .01) lurch = lurchV = 0; cam.position.addScaledVector(lurchDir, lurch) }
    shake = Math.max(0, shake - dt); if (shake > 0) cam.position.add(new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(shake * .7))
    look.copy(target).add(new THREE.Vector3(car.fwd.x * 2.4, 1.1 - wide * 3, car.fwd.z * 2.4)); 
    // from above: the keys slide the view over the drawing, and the camera swings up and back down
    const over = mode === 'blue' && !!build?.above; if (over && !swoop) { eye.set(p.x, p.z); planYaw = camYaw } swoop = clamp(swoop + (over ? dt : -dt) * 1.6)
    if (swoop) {
      const b = planYaw + orbit, v = over && !ui.open ? 38 * zoom * (down('boost') ? 2.2 : 1) * dt : 0, fw = ((down('forward') ? 1 : 0) - (down('back') ? 1 : 0)) * v, rt = ((down('right') ? 1 : 0) - (down('left') ? 1 : 0)) * v, t = swoop * swoop * (3 - 2 * swoop)
      eye.x += Math.cos(b) * fw + Math.sin(b) * rt; eye.y += -Math.sin(b) * fw + Math.cos(b) * rt; want.set(eye.x - Math.cos(b) * 34 * zoom, VOID_Y + 68 * zoom, eye.y + Math.sin(b) * 34 * zoom); cam.position.lerp(want, t); look.lerp(want.set(eye.x, VOID_Y, eye.y), t)
    }
    cam.lookAt(look)
  }
  let swoop = 0, planYaw = 0; const eye = new THREE.Vector2()
  // The graphics card needs seconds to prepare every material. Done in the background, or the first frame freezes the page.
  btn.textContent = 'Almost ready…'
  await Promise.race([renderer.compileAsync(scene, cam), new Promise(r => setTimeout(r, 20000))])
  requestAnimationFrame(frame); await new Promise(r => requestAnimationFrame(() => setTimeout(r)))
  btn.disabled = false; btn.textContent = save.free ? 'Drive free' : found.size ? 'Keep driving' : 'Start driving'; btn.onclick = begin; btn.focus({ focusVisible: false } as FocusOptions)
  // Only when run on your own computer: jump straight to any island. Progress is not saved after a jump.
  if (import.meta.env.DEV) {
    const AT = [[-67, 97, 1.5], [10, 4, Math.PI / 2], [18, 1, Math.PI], [-62, 30, 0], [0, 0, 0]], bar = document.createElement('nav'); bar.id = 'jump'; bar.setAttribute('aria-label', 'Jump to an island')
    const add = (t: string, f: () => void) => { const b = document.createElement('button'); b.textContent = t; b.tabIndex = -1; b.onmousedown = e => e.preventDefault(); b.onclick = () => { if (mode === 'drive') f() }; bar.append(b) }
    ISLANDS.forEach((d, i) => add(d.name, () => {
      wiped = true; auto = false; r = dwell = veer = surge = 0; line = -1; stop = null; cracks.clear(); ui.voice(''); ui.hideCard(); held.clear(); const [x, z, y] = AT[i]; safe.x = d.cx + x; safe.z = d.cz + z; safe.yaw = y; setLevel(i + 1); reset(); if (i === 4) { car.sync(0, 0); engage() } camYaw = i === 4 ? car.yaw : y
    })); add('Day', () => hour = 14); add('Night', () => hour = 21); add('Blueprint', () => { wiped = true; toBlue(); quiet = true; blue!.draw = 1.5; build!.show() }); document.body.append(bar)
  }
  if (import.meta.env.DEV) Object.assign(window, { D: { car, save, world, phys, found, renderer, cam, sky, scene, ui, begin, discover, setLevel, engage, marks, get mode() { return mode }, get r() { return r }, set r(v: number) { r = v }, get hour() { return hour }, set hour(v: number) { hour = v }, get fps() { return fps }, get ratio() { return ratio }, get auto() { return auto }, get build() { return build }, get blue() { return blue }, orbit: (a: number, t = 0, z = 1) => { orbit = a; tilt = t; zoom = z; idle = -999 }, go: (x: number, z: number, y = 0) => { car.place(x, Math.max(ground(x, z), DECK) + 1.3, z, y); camYaw = y } } })
}
boot().catch(e => { console.error(e); const b = $<HTMLButtonElement>('#start'); b.textContent = 'Something went wrong. Reload'; b.disabled = false; b.onclick = () => location.reload() })
