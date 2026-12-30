import { LINE_KINDS, type Part } from './logic.ts'
// How the drawn town lives: homes bring people, and people need things.
type Good = 'home' | 'jobs' | 'food' | 'power' | 'green' | 'school' | 'fun' | 'care'
/** What each building gives. The first group only works within reach of a road or path. */
export const GIVES: Record<string, Partial<Record<Good, number>>> = {
  house: { home: 4 }, flats: { home: 30 }, tower: { home: 60 }, castle: { home: 8, jobs: 4, fun: 20 }, shop: { jobs: 4, food: 25 }, market: { jobs: 8, food: 80 }, barn: { jobs: 4, food: 30 }, school: { jobs: 8, school: 80 }, office: { jobs: 50 }, factory: { jobs: 30 }, hospital: { jobs: 20, care: 250 }, station: { jobs: 6, fun: 20 }, hall: { jobs: 10, fun: 10 }, stadium: { jobs: 10, fun: 250 }, windmill: { jobs: 1, power: 40 }, lighthouse: { jobs: 1 },
  solar: { power: 30 }, tent: { home: 1 }, fountain: { fun: 25 }, wheel: { fun: 60 }, slide: { fun: 10 }, swing: { fun: 10 }, bench: { fun: 2 }, table: { fun: 4 }, tree: { green: 4 }, oak: { green: 5 }, flowers: { green: 3 }, pond: { green: 12 },
}
const REACH = 22, FREE = ['solar', 'tent', 'fountain', 'wheel', 'slide', 'swing', 'bench', 'table', 'tree', 'oak', 'flowers', 'pond']
/** What people need, from what size of town, and how much each. */
const NEEDS: { good: Good; from: number; each: number; tip: string }[] = [
  { good: 'jobs', from: 4, each: .5, tip: 'work: build a shop, an office or a factory' }, { good: 'food', from: 8, each: 1, tip: 'food: build a shop, a barn or a market' }, { good: 'power', from: 16, each: 1, tip: 'power: build a windmill or solar panels' }, { good: 'green', from: 24, each: .5, tip: 'green: plant trees, or draw an avenue' },
  { good: 'school', from: 40, each: 1, tip: 'a school' }, { good: 'fun', from: 60, each: 1, tip: 'something to enjoy: a fountain, a big wheel or a stadium' }, { good: 'care', from: 100, each: 1, tip: 'a hospital' },
]
export const RANKS: [number, string][] = [[0, 'Empty sheet'], [1, 'First homes'], [12, 'Hamlet'], [50, 'Village'], [150, 'Town'], [400, 'City'], [1000, 'Great city']]
export const rank = (people: number) => RANKS.reduce((a, r, i) => people >= r[0] ? i : a, 0)
export interface Town { has: Record<Good, number>; cut: Part[] }
/** Adds up what the drawing offers, and lists the buildings no road or path reaches. */
export function survey(parts: Part[]): Town {
  const has: Town['has'] = { home: 0, jobs: 0, food: 0, power: 0, green: 0, school: 0, fun: 0, care: 0 }, cut: Part[] = [], ways = parts.filter(p => p[0] === 'road' || p[0] === 'path')
  for (const p of parts) {
    if (p[0] === 'avenue') has.green += p[1].length / 5; const g = GIVES[p[0]]; if (!g || LINE_KINDS.includes(p[0])) continue
    if (!FREE.includes(p[0]) && !ways.some(([, n]) => { for (let i = 0; i < n.length; i += 2) if (Math.hypot(n[i] - p[1][0], n[i + 1] - p[1][1]) < REACH) return true; return false })) { cut.push(p); continue }
    for (const k in g) has[k as Good] += g[k as Good]!
  }
  return { has, cut }
}
/** How content the people are, from 0 to 1, and what to build next. */
export function mood({ has, cut }: Town, people: number) {
  const on = NEEDS.filter(n => people >= n.from).map(n => ({ ...n, met: Math.min(1, has[n.good] / (people * n.each)) })), happy = on.length ? on.reduce((a, n) => a + n.met, 0) / on.length : 1, worst = on.reduce((a, n) => n.met < (a?.met ?? 1) ? n : a, undefined as (typeof on)[number] | undefined)
  return { happy, tip: cut.length ? `${cut.length === 1 ? 'One building has' : `${cut.length} buildings have`} no road. Draw one past it.` : !has.home ? 'Draw a road, then put houses beside it.' : worst && worst.met < .95 ? `People need ${worst.tip}.` : people >= has.home ? 'Everyone is content. Build more homes.' : 'People are moving in.' }
}
/** The number of people a moment later: they come while there is room and life is good, and leave when it is not. */
export function grow(town: Town, people: number): number {
  const { happy } = mood(town, people), some = Math.max(2, Math.round(people * .08)), room = town.has.home; return people > room ? Math.max(room, people - some * 2) : happy >= .7 ? Math.min(room, people + some) : happy < .5 ? Math.max(0, people - 1) : people
}
