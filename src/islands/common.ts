import type { Kit } from '../kit.ts'
import type { Crowd, Era } from '../people.ts'
import type { Traffic } from '../traffic.ts'
import type { Painter, Road, Zone } from '../terrain.ts'
import { rng, segDist, noise } from '../util.ts'

export interface Api { hour: () => number; speed: () => number; toast: (t: string, kind?: string) => void; sound: (n: 'whistle' | 'bell') => void; counted: () => boolean }
export interface Island {
  era: Era; base: string; grass: number; density: number; tall: number; real?: boolean; sand: string; roads: Road[]; zones: Zone[]
  paint: (p: Painter) => void
  build: (k: Kit, c: Crowd, t: Traffic, api: Api) => void
}
/** Scatters trees and rocks wherever nothing else is. */
export function scatter(k: Kit, kinds: string[], n: number, seed: number, o: { clump?: number; keep?: [number, number, number][]; area?: [number, number, number]; s?: number } = {}) {
  const R = rng(seed), put: [number, number][] = []; let tries = n * 14
  while (put.length < n && tries--) {
    const [ax, az, ar] = o.area ?? [0, 0, 158], a = R() * 6.283, d = Math.sqrt(R()) * ar, x = ax + Math.cos(a) * d, z = az + Math.sin(a) * d
    if (k.t.at(x, z) < 2.2 || !kinds.includes('pine') && k.t.grass(x, z) < .3 || noise(x / 26 + seed, z / 26) < (o.clump ?? .42)) continue
    if (k.t.def.entries.some(e => Math.hypot(e.x - x, e.z - z) < 8.5)) continue
    if (k.t.roads.some(r => r.pts.some((p, i) => i && segDist(x, z, r.pts[i - 1], p) < r.w / 2 + 2.2))) continue
    if (k.solids.some(s => Math.hypot(s.x - x, s.z - z) < Math.max(s.hx, s.hz) + 2.4) || (o.keep ?? []).some(q => Math.hypot(q[0] - x, q[1] - z) < q[2]) || put.some(p => Math.hypot(p[0] - x, p[1] - z) < 3.4)) continue
    put.push([x, z]); const t = kinds[R() * kinds.length | 0], s = (.8 + R() * .6) * (o.s ?? 1)
    if (t === 'rock') k.at(x, z).rock(0, 0, .5 + R() * 1.5); else k.tree(t, x, z, s)
  }
}
