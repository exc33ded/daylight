import { ISLANDS, UPGRADES, type Entry } from './layout.ts'
import { KEYS, NEED, type Save } from './logic.ts'
import { SIZE, type Terrain } from './terrain.ts'
export const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T
const el = (tag: string, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e }
export const keyName = (c: string) => c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('Arrow', '')
export const timeText = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`
const W = 1000, S = 720 // map metres, map pixels

export class UI {
  base = document.createElement('canvas'); land = document.createElement('canvas'); tab = 0; pick = ''; arriveT = 0
  /** Which story is on the card, since when, and how long it stays after you drive away. */
  shown = ''; since = 0; read = 0
  constructor(public save: Save, terrains: Terrain[], public isFound: (id: string) => boolean) {
    // silhouettes of the islands, used by the journal map and the GPS
    for (const [cv, paper] of [[this.base, true], [this.land, false]] as const) {
      cv.width = cv.height = S; const g = cv.getContext('2d')!, im = g.createImageData(S, S)
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const x = (i / S - .5) * W, z = (j / S - .5) * W; let h = -9, sea = true
        for (const t of terrains) { const a = x - t.def.cx, b = z - t.def.cz; if (Math.abs(a) < SIZE / 2 && Math.abs(b) < SIZE / 2) { h = Math.max(h, t.at(a, b)); sea = false } }
        void sea; const k = (j * S + i) * 4, edge = Math.abs(h - .6) < .8, c = paper ? (edge ? [92, 58, 78] : h > .6 ? [232, 190, 128] : [196, 214, 200]) : h > .6 ? [70, 78, 104] : [35, 38, 58]
        im.data.set([...c, 255], k)
      } g.putImageData(im, 0, 0)
      g.strokeStyle = paper ? '#c08a5c' : '#aab2d0'; g.lineJoin = g.lineCap = 'round'; for (const t of terrains) for (const r of t.roads) { g.lineWidth = Math.max(2.4, r.w * S / W); g.beginPath(); for (const p of r.pts) g.lineTo((p[0] + t.def.cx) / W * S + S / 2, (p[1] + t.def.cz) / W * S + S / 2); if (r.loop) g.closePath(); g.stroke() }
    }
    document.querySelectorAll<HTMLDialogElement>('dialog').forEach(d => { d.addEventListener('click', e => { if (e.target === d || (e.target as HTMLElement).closest('[data-close]')) d.close() }) })
  }
  get open() { return !!document.querySelector('dialog[open]') }
  arrive(name: string, line: string) { const a = $('#arrive'); a.replaceChildren(el('b', name), el('i', line)); a.classList.add('on'); clearTimeout(this.arriveT); this.arriveT = window.setTimeout(() => a.classList.remove('on'), 4200) }
  place(i: number, n: number, k: Save) { const d = ISLANDS[i]; $('#place strong').textContent = d.name; $('#place span').textContent = n < NEED && i < 4 && !k.free ? `${n} of ${NEED} found to open the next bridge` : `${n} of ${d.entries.length} found` }
  card(e: Entry, isNew: boolean, auto = false) {
    const c = $('#card'); c.replaceChildren(el('h2', e.title), el('div', `${auto ? 'Recommended for you. ' : ''}${e.date}, ${e.place}`, 'meta'), el('p', e.short)); if (e.disputed) c.append(el('span', 'Historians disagree about this', 'debate'))
    if (!auto) { const f = el('footer'), b = el('button', 'Read more'), x = el('button', 'Close'); b.onclick = () => { this.pick = e.id; this.tab = ISLANDS.findIndex(i => i.entries.includes(e)); this.journal() }; x.onclick = () => this.hideCard(); f.append(b, x); c.append(f) }
    c.hidden = false; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; void isNew; this.shown = e.id; this.since = performance.now(); this.read = 3000 + e.short.split(' ').length * 260
  }
  upgrade(l: number) { const u = UPGRADES[l]!, c = $('#card'); c.replaceChildren(el('div', 'Added to your car', 'meta'), el('h2', u.title), el('p', u.gives), el('p', u.text, 'take')); c.hidden = false; this.shown = ''; this.since = performance.now() }
  hideCard() { $('#card').hidden = true }
  toast(t: string, kind = '') { const b = $('#toasts'), d = el('div', t, kind); b.append(d); while (b.children.length > 4) b.firstChild!.remove(); setTimeout(() => d.remove(), 5200) }
  voice(t: string) { const v = $('#voice'); if (t) v.replaceChildren(el('span', t)); v.classList.toggle('on', !!t) }
  prompt(t: string, key = '') { const p = $('#prompt'); p.hidden = !t; if (t && p.dataset.t !== t + key) { p.dataset.t = t + key; p.replaceChildren(...(key ? [el('kbd', key)] : []), ' ' + t) } }
  journal(map = false) {
    const d = $<HTMLDialogElement>('#journal'), s = this.save, tabs = $('#tabs'); if (map) this.tab = 5; tabs.replaceChildren()
    ;[...ISLANDS.map(i => i.name), 'Map'].forEach((n, i) => { const b = el('button', i > 4 || i === 0 || ISLANDS[i].entries.some(e => this.isFound(e.id)) || s.level > i || s.free ? n : 'Unknown'); if (i < 5) b.append(el('small', ` ${ISLANDS[i].entries.filter(e => this.isFound(e.id)).length}/${ISLANDS[i].entries.length}`)); b.setAttribute('aria-current', String(i === this.tab)); b.onclick = () => { this.tab = i; this.pick = ''; this.journal() }; tabs.append(b) })
    const body = $('#jbody'); body.replaceChildren()
    if (this.tab === 5) { const w = el('div', '', 'map'), c = document.createElement('canvas'); this.map(c); w.append(c); body.append(w) } else {
      const list = ISLANDS[this.tab].entries, ol = el('ol'), art = el('article'), got = list.filter(e => this.isFound(e.id)), cur = got.find(e => e.id === this.pick) ?? got[0]
      list.forEach(e => { const li = el('li'); if (this.isFound(e.id)) { const b = el('button', e.title); b.setAttribute('aria-current', String(e === cur)); b.onclick = () => { this.pick = e.id; this.journal() }; li.append(b) } else { li.className = 'no'; li.textContent = 'Not found yet' } ol.append(li) })
      if (cur) { art.append(el('h3', cur.title), el('div', `${cur.date}, ${cur.place}`, 'meta'), el('p', cur.short), el('p', cur.long)); if (cur.disputed) art.append(el('span', 'Historians disagree about this', 'debate')); const ul = el('ul'); cur.src.forEach(([t, u]) => { const li = el('li'), a = el('a', t) as HTMLAnchorElement; a.href = u; a.target = '_blank'; a.rel = 'noopener'; li.append(a); ul.append(li) }); art.append(ul) }
      else art.append(el('h3', 'Nothing here yet'), el('p', 'Drive towards the floating lights and stop beside one to add it to your journal.'))
      body.append(ol, art)
    }
    if (!d.open) d.showModal()
  }
  car: [number, number, number] = [0, 0, 0]
  /** Hand-drawn map: only the parts you have driven through are filled in. */
  map(c: HTMLCanvasElement) {
    c.width = c.height = S; const g = c.getContext('2d')!, P = (v: number) => (v / W + .5) * S
    g.fillStyle = '#f3e2c0'; g.fillRect(0, 0, S, S); g.save(); g.beginPath(); for (const k of this.save.seen) { const [x, z] = k.split(',').map(Number); g.moveTo(P(x * 24) + 34, P(z * 24)); g.arc(P(x * 24), P(z * 24), 34, 0, 7) } g.clip(); g.drawImage(this.base, 0, 0); g.restore()
    g.fillStyle = '#5c3a4e'; g.textAlign = 'center'; ISLANDS.forEach((d, i) => { if (i && this.save.level <= i && !this.save.free) return; g.font = '30px "Caveat Brush"'; g.fillText(d.name, P(d.cx), P(d.cz) + 8); for (const e of d.entries) if (this.isFound(e.id)) { g.beginPath(); g.arc(P(d.cx + e.x), P(d.cz + e.z), 5, 0, 7); g.fill() } })
    const [x, z, y] = this.car; g.translate(P(x), P(z)); g.rotate(-y); g.fillStyle = '#d8412a'; g.beginPath(); g.moveTo(14, 0); g.lineTo(-9, 9); g.lineTo(-4, 0); g.lineTo(-9, -9); g.fill()
  }
  gps(x: number, z: number, yaw: number, to: [number, number] | null) {
    const c = $<HTMLCanvasElement>('#gps'), g = c.getContext('2d')!, k = 2.1, q = W / S; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#23263a'; g.fillRect(0, 0, 360, 360); g.translate(180, 230); g.rotate(yaw - Math.PI / 2); g.scale(k, k); g.translate(-x, -z)
    g.imageSmoothingEnabled = true; g.drawImage(this.land, -W / 2, -W / 2, S * q, S * q); if (to) { g.strokeStyle = '#4fc3ff'; g.lineWidth = 3.4; g.setLineDash([7, 4]); g.beginPath(); g.moveTo(x, z); g.lineTo(to[0], to[1]); g.stroke(); g.setLineDash([]); g.fillStyle = '#ffd057'; g.beginPath(); g.arc(to[0], to[1], 6, 0, 7); g.fill() }
    g.setTransform(1, 0, 0, 1, 180, 230); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 13); g.lineTo(0, 6); g.lineTo(-12, 13); g.fill()
  }
  keys(change: () => void) {
    const box = $('#keys'), names: Record<string, string> = { forward: 'Forward', back: 'Backward', left: 'Left', right: 'Right', brake: 'Brake', boost: 'Faster', discover: 'Discover', journal: 'Journal', reset: 'Put car back' }; box.replaceChildren()
    for (const k in KEYS) { const b = el('button', keyName(this.save.opt.keys[k])); b.onclick = () => { b.textContent = 'Press a key'; addEventListener('keydown', e => { e.preventDefault(); e.stopImmediatePropagation(); if (e.code !== 'Escape' && !Object.entries(this.save.opt.keys).some(([o, c]) => o !== k && c === e.code)) this.save.opt.keys[k] = e.code; change(); this.keys(change) }, { once: true, capture: true }) }; box.append(el('span', names[k]), b) }
  }
}
