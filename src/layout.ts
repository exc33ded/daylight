import type { V2 } from './util.ts'
import c1 from './content/1-stone.json'
import c2 from './content/2-cities.json'
import c3 from './content/3-coal.json'
import c4 from './content/4-modern.json'
import c5 from './content/5-ai.json'

export interface Entry { id: string; x: number; z: number; title: string; date: string; place: string; short: string; long: string; src: string[][]; disputed?: boolean }
export interface IslandDef { name: string; line: string; cx: number; cz: number; r: number; hill: number; entries: Entry[] }
const L = (e: unknown) => e as Entry[]
export const ISLANDS: IslandDef[] = [
  { name: 'Stone & Fire', line: 'The sun sets the day.', cx: -270, cz: -270, r: 165, hill: 10, entries: L(c1) },
  { name: 'Farms & Cities', line: 'The harvest sets the day.', cx: 270, cz: -270, r: 165, hill: 3.5, entries: L(c2) },
  { name: 'Coal', line: 'The bell sets the day.', cx: 270, cz: 270, r: 165, hill: 5, entries: L(c3) },
  { name: 'Modern', line: 'The alarm sets the day.', cx: -270, cz: 270, r: 165, hill: 0.8, entries: L(c4) },
  { name: 'Tomorrow', line: 'Your day has been arranged.', cx: 0, cz: 0, r: 112, hill: 0, entries: L(c5) },
]
export const DECK = 3
export interface BridgeDef { a: V2; b: V2; w: number }
export const BRIDGES: BridgeDef[] = [
  { a: [-122, -270], b: [122, -270], w: 9 },
  { a: [270, -122], b: [270, 122], w: 9 },
  { a: [122, 270], b: [-122, 270], w: 9 },
  { a: [-168, 168], b: [-72, 72], w: 8 },
  { a: [-270, 122], b: [-270, -122], w: 9 }, // broken until the player is free
]
export const UPGRADES = [
  null,
  null,
  { title: 'Number plate and cargo rack', gives: 'City gates will open for you, and you can carry goods to trade.', text: 'A small tag, so they know which one is you.' },
  { title: 'Clock and headlights', gives: 'You can see at night, and you always know the time.', text: 'Now you will never be late.' },
  { title: 'GPS, phone and speed limiter', gives: 'You can never get lost, and you can always be reached.', text: 'For your safety, and everyone else\'s.' },
  { title: 'Autopilot', gives: 'Sit back. The journey takes care of itself.', text: 'You have earned a rest.' },
]
export const islandAt = (x: number, z: number) => { let b = 0, d = 1e9; ISLANDS.forEach((i, k) => { const q = Math.hypot(x - i.cx, z - i.cz) - i.r; if (q < d) { d = q; b = k } }); return { i: b, d } }
