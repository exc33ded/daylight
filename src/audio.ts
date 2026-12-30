import { clamp } from './util.ts'
// Everything except the engine, skid and bump (Kenney, CC0) is synthesised, so there is almost nothing to download.
export class Sound {
  ctx: AudioContext | null = null; out!: GainNode; noiseBuf!: AudioBuffer; vol = .7
  engine?: { src: AudioBufferSourceNode; g: GainNode }; skid?: { src: AudioBufferSourceNode; g: GainNode }; hit?: AudioBuffer
  beds: Record<string, GainNode> = {}; t = { bird: 0, note: 0, bell: 0 }; step = 0; mute = false
  start() {
    if (this.ctx) { void this.ctx.resume(); return }
    const c = this.ctx = new AudioContext(); this.out = c.createGain(); this.out.gain.value = this.vol; this.out.connect(c.destination)
    const b = this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.bed('sea', 420, 'lowpass', .5); this.bed('fire', 1500, 'bandpass', .6); this.bed('city', 170, 'lowpass', .8); this.bed('steam', 2600, 'highpass', .4)
    const hum = c.createGain(); hum.gain.value = 0; hum.connect(this.out); for (const f of [110, 165.2, 220.6, 440.4]) { const o = c.createOscillator(); o.frequency.value = f; const g = c.createGain(); g.gain.value = f > 300 ? .06 : .2; o.connect(g).connect(hum); o.start() } this.beds.hum = hum
    const load = async (n: string) => c.decodeAudioData(await (await fetch(`kenney/${n}.ogg`)).arrayBuffer())
    const loop = (buf: AudioBuffer) => { const src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; src.loop = true; g.gain.value = 0; src.connect(g).connect(this.out); src.start(); return { src, g } }
    load('engine').then(b => this.engine = loop(b)).catch(() => {}); load('skid').then(b => this.skid = loop(b)).catch(() => {}); load('impact').then(b => this.hit = b).catch(() => {})
  }
  private bed(name: string, f: number, type: BiquadFilterType, q: number) { const c = this.ctx!, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.out); s.start(0, Math.random()); this.beds[name] = g }
  setVol(v: number) { this.vol = v; if (this.ctx) this.out.gain.setTargetAtTime(this.mute ? 0 : v, this.ctx.currentTime, .05) }
  tone(f: number, dur: number, v: number, o: { type?: OscillatorType; to?: number; at?: number; a?: number } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + (o.at ?? 0), s = c.createOscillator(), g = c.createGain(); s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + dur)
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.a ?? .005)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(g).connect(this.out); s.start(t); s.stop(t + dur + .05)
  }
  burst(f: number, dur: number, v: number, type: BiquadFilterType = 'bandpass', q = 1, at = 0) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(fl).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur) }
  bump(v: number) { if (!this.ctx || !this.hit) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.hit; s.playbackRate.value = .8 + Math.random() * .4; g.gain.value = clamp(v, .05, .7); s.connect(g).connect(this.out); s.start() }
  found() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .9, .11, { at: i * .09, type: 'triangle' })) }
  bell(v = .2) { [1, 2.02, 2.76, 4.1, 5.4].forEach((k, i) => this.tone(196 * k, 3.4 / (1 + i * .5), v / (1 + i * 1.3))) }
  ping() { this.tone(1318, .22, .09); this.tone(1760, .32, .08, { at: .1 }) }
  honk() { this.tone(370, .35, .05, { type: 'sawtooth' }); this.tone(466, .35, .05, { type: 'sawtooth' }) }
  shutter() { this.burst(3800, .05, .3); this.burst(2600, .07, .25, 'bandpass', 1, .09) }
  whistle() { this.tone(620, .9, .06, { type: 'triangle', a: .1 }); this.tone(780, .9, .05, { type: 'triangle', a: .1 }) }
  chime() { [784, 988, 1175].forEach((f, i) => this.tone(f, 1.6, .06, { at: i * .16 })) }
  /** A body against the bonnet: a deep thump, a slap of metal, a rattle after. */
  strike(v: number) { this.tone(78, .34, .75 * v, { to: 32 }); this.burst(170, .16, .9 * v, 'lowpass'); this.burst(1150, .07, .35 * v, 'bandpass', .8); this.burst(2600, .22, .1 * v, 'bandpass', 2, .06); this.bump(.65 * v) }
  /** Passing through the unseen wall on a bridge. */
  portal() { this.tone(70, 1.1, .4, { to: 34 }); this.tone(190, .9, .12, { to: 1150, type: 'triangle', a: .2 }); this.burst(700, 1.1, .35, 'bandpass', .7); [1568, 2093, 2637, 3136].forEach((f, i) => this.tone(f, 1.5, .035, { at: .18 + i * .07 })) }
  /** The car refusing you. */
  thud() { this.tone(92, .22, .5, { to: 46 }); this.burst(240, .1, .25, 'lowpass') }
  /** Glass giving way a little; r is how close it is to breaking. */
  tick(r: number) { const n = 1 + Math.floor(r * 5); for (let i = 0; i < n; i++) { const f = 2300 + Math.random() * 4200, at = i * .035 + Math.random() * .04; this.tone(f, .12 + r * .3, .05 + r * .09, { at }); this.tone(f * 1.53, .1 + r * .2, .03 + r * .05, { at }); this.burst(6500, .05, .12 + r * .25, 'highpass', 1, at) } if (r > .55) this.tone(70, .5, r * .35, { to: 38 }) }
  shatter() { this.burst(3000, .9, .9, 'highpass'); this.burst(900, .5, .7, 'lowpass'); this.tone(60, 1, .7, { to: 28 }); for (let i = 0; i < 46; i++) this.tone(1800 + Math.random() * 6500, .15 + Math.random() * .7, .07, { at: Math.random() * 1.3 }) }
  silence(t = .05) { if (!this.ctx) return; for (const g of Object.values(this.beds)) g.gain.setTargetAtTime(0, this.ctx.currentTime, t); this.skid?.g.gain.setTargetAtTime(0, this.ctx.currentTime, t); this.mute = true }
  engineOnly(speed: number, gas: number) { if (!this.ctx || !this.engine) return; const n = this.ctx.currentTime; this.engine.g.gain.setTargetAtTime(.07 + Math.abs(gas) * .1 + speed * .004, n, .08); this.engine.src.playbackRate.setTargetAtTime(.6 + speed * .055, n, .1) }
  update(dt: number, s: { speed: number; gas: number; slip: number; island: number; near: number; shore: number; fire: number; hour: number; night: number; strain: number }) {
    if (!this.ctx) return; const n = this.ctx.currentTime, set = (k: string, v: number) => this.beds[k].gain.setTargetAtTime(v, n, .6), on = (i: number) => s.island === i ? s.near : 0
    if (s.island === 4 && this.engine) { this.engine.g.gain.setTargetAtTime(.012, n, .4); this.engine.src.playbackRate.setTargetAtTime(1.5, n, .3) } else this.engineOnly(s.speed, s.gas)
    this.skid?.g.gain.setTargetAtTime(clamp((s.slip - 3) * .05, 0, .22), n, .06)
    set('sea', .05 + s.shore * .16); set('fire', s.fire * .16); set('city', on(3) * .5 + on(2) * .22); set('steam', on(2) * .018); set('hum', on(4) * .07 * (1 + s.strain))
    // birds by day, crickets at night
    this.t.bird -= dt; if (this.t.bird < 0) { const w = [1, .6, .1, .12, 0][s.island] * s.near; this.t.bird = .5 + Math.random() * 2.4; if (Math.random() < w) { if (s.night > .5) for (let i = 0; i < 4; i++) this.tone(4200, .04, .018, { at: i * .07 }); else { const f = 2000 + Math.random() * 1800; for (let i = 0; i < 1 + Math.random() * 4; i++) this.tone(f * (1 + Math.random() * .2), .13, .03, { at: i * .16, to: f * (.8 + Math.random() * .6) }) } } }
    // sparse music: warm and wandering at first, strict and thin by the end
    this.t.note -= dt; if (this.t.note < 0) {
      const S = [[220, 261.6, 293.7, 329.6, 392, 440, 523.3], [220, 246.9, 277.2, 329.6, 370, 440, 493.9], [196, 233.1, 261.6, 293.7, 349.2, 392], [261.6, 293.7, 329.6, 392, 440], [440, 440, 440, 659.3]][s.island]
      if (s.island === 0) { this.t.note = .35 + Math.random() * 1.5; if (Math.random() < .75) this.tone(S[Math.random() * S.length | 0], 1.7, .045, { type: 'triangle' }) }
      else if (s.island === 1) { this.t.note = [.4, .4, .8][Math.random() * 3 | 0]; if (Math.random() < .6) this.tone(S[Math.random() * S.length | 0], 1.1, .032, { type: 'triangle' }) }
      else if (s.island === 2) { this.t.note = .5; this.step++; if (this.step % 4 !== 3) this.tone(S[(this.step * 2) % 5], .8, .026, { type: 'triangle' }); if (this.step % 2) this.burst(260, .07, .05, 'lowpass') }
      else if (s.island === 3) { this.t.note = .26; this.step++; if (this.step % 16 < 11) this.tone(S[(this.step * 3) % 5] * 2, .2, .014, { type: 'square' }) }
      else { this.t.note = 2; this.tone(S[this.step++ % 4], 1.9, .018, { a: .5 }) }
    }
  }
}
