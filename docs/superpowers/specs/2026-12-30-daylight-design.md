# Daylight (working title): Design

Date: 2026-12-30
Status: awaiting user review

## 1. What it is

A single-player browser driving game about how ordinary people's daily lives changed, from the Stone Age to the AI age. The player drives one small car across five connected islands and discovers real history.

**Hidden message:** we started free and were slowly captured, one reasonable step at a time.
**Spine:** who owns your time?

The message is never stated in the game. It is carried by the controls, the car, the clock, the buildings and the people.

### Success criteria

- About two hours to explore fully (20-30 minutes per island). This is a target to check in playtests.
- 75-100 sourced discoveries in total.
- 60 fps at 1080p on an ordinary laptop with integrated graphics.
- Runs as static files on Vercel's free tier.

### Out of scope

Multiplayer, accounts, a backend, walking, enterable interiors, combat, touch controls (possible later), translations.

## 2. World map

A ring that leads inward, in one continuous sea. No level select.

```
      [1 STONE & FIRE] ===causeway===> [2 FARMS & CITIES]
             :                                  ||
             : broken bridge               stone bridge
             :                                  ||
             :           ( 5 AI )               ||
             :          /  TOWER                ||
             :     glass bridge                 \/
      [4 MODERN] <=====iron viaduct====== [3 COAL]
```

- Bridges open in order and then stay open. Each needs 6 discoveries on the current island.
- Islands are free to roam in any direction.
- The bridge from 4 to 1 is broken. Island 1's fires are visible from Island 4, but the only way back is around the ring.
- The central tower is visible from every island: a faint shape at first, clearer with each age.
- Fog and distance hide loading.
- The journal contains a hand-drawn map that fills in with exploration. GPS replaces it on Island 4.

## 3. Islands

Regions are chosen for variety. Exact sites are confirmed during each island's research.

| | 1. Stone & Fire | 2. Farms & Cities | 3. Coal | 4. Modern | 5. AI |
|---|---|---|---|---|---|
| Candidate districts | African savanna camp, painted caves, ice-age hunting camp | Mesopotamia, Indus Valley, Egypt | British mill town, colliery, railway town | Suburb, office district, motorway, apartment blocks | Automated housing, logistics hub, the tower |
| Time set by | Sun, seasons, fire | Harvest, calendar, tax | Factory bell, shift, railway time | Alarm, traffic, notifications | Algorithm |
| Day and night | Long and natural | Natural | Smoke-dimmed, gaslit nights | Night lit by screens | Never dark |
| Terrain and roads | No roads | Paths, fences, walls | Roads, rails, timed gates | Lanes, signals, jams | One permitted route |
| Who watches | Nobody | Census takers, tax records, gate guards | Foreman's window, punch clock | Cameras, phones, plate readers | The tower, everything |
| Sound | Birds, fire, voices | Market, animals, tools | Bells, engines, steam | Traffic, notifications | A clean hum |

Early life must not be romanticised. Hunger, injury and child death appear alongside freedom, and later ages show real gains such as medicine, literacy and safety.

## 4. The car

One car throughout, driven by a visitor from outside time. Upgrades arrive when crossing a bridge and stay on when returning to earlier islands.

| Island | Upgrade | Gives | Takes |
|---|---|---|---|
| 1 | None | Go anywhere | Nothing |
| 2 | Number plate, cargo rack | City access | You are counted and taxed |
| 3 | Clock, headlights | Clear night driving | Gates run on a schedule |
| 4 | GPS, phone, speed limiter | Never lost | Pings, lanes, traffic |
| 5 | Autopilot | No effort | The steering wheel |

Each upgrade must feel useful when received.

**Controls:** WASD or arrows to drive, Space to brake, mouse to look, E to discover, J for journal, R to reset the car, Esc to pause. Keys can be remapped.

## 5. Discoveries and journal

History comes in three layers:

1. **See it:** scenes in the world, such as knapping, harvesting, weaving, queueing.
2. **Find it:** 15-20 discovery spots per island. Stop, press E, read a short text of at most 60 words.
3. **Dig deeper:** the journal holds a longer entry, dates, place and source links.

Each island includes at least one discovery about sleep and one about who controlled time.

### Accuracy rules

- Wikipedia is for finding topics. Every published claim is checked against at least one stronger source (museum, university, academic paper, or primary source).
- Disputed claims are labelled as disputed.
- Robert Owen's "eight hours" slogan is presented as a campaign against longer factory days, not as the origin of a restriction.
- Early people are not shown sleeping at sunset. Evenings around the fire are shown instead.

## 6. People

- Stylized low-poly figures with accurate clothing, tools and activities.
- Simple daily routines driven by the island clock: a list of places and actions by time of day.
- No AI-generated dialogue and no backend.
- **The recurring family** appears on every island, recognisable by a consistent colour and silhouette. The child plays freely on Island 1, helps in the fields on 2, works on 3, sits behind a window with a phone on 4, and is still and silent on 5.

## 7. The ending

Starts when autopilot engages on Island 5.

1. Player input is rejected: a thud, and the wheel twitches and corrects itself.
2. Continued input produces a faint glass tick and a hairline crack on screen.
3. The system responds politely, then more firmly. When input stops, cracks slowly heal.
4. With sustained resistance, cracks spread, sound builds, and people look up from their phones.
5. The glass shatters. Black. Silence.
6. A blue blueprint appears: an empty grid and the car as a technical line drawing. No islands, roads, people or sound except the engine.
7. The player has full control with no limits. The only marks in the world are the car's own tracks. There is no end screen; Esc offers a return to the world.

If the player never resists, the car loops indefinitely.

**Resistance rule:** one value from 0 to 1. Driving input raises it, whether tapped or held; no input lowers it. At 1 the glass shatters. Starting target is about 40 seconds of sustained resistance, tuned by playtest.

**Accessibility:** holding a key works as well as pressing repeatedly. No rapid flashing. Sound cues have visual equivalents. Reduced motion removes camera shake.

The blueprint should have its own look and must not copy The Matrix's falling green code.

## 8. Technology

TypeScript, Vite, Three.js, Rapier physics, plain HTML and CSS for the interface. Current versions and APIs are checked against documentation during planning.

Rejected: Unity (heavier web download) and React Three Fiber (an extra layer with no clear benefit here).

### Parts

| Part | Job | Depends on |
|---|---|---|
| Car | Physics, input, upgrades | Rapier |
| World | Load and unload islands, bridges, sea | Three.js |
| Clock | Time of day, light, schedules | None |
| People | Routines, instanced rendering | Clock |
| Discoveries | Spots, prompts, unlocks | Content data |
| Journal | Entries, map | Discoveries, save |
| Sound | Ambience and cues | Clock, World |
| Save | Read and write progress | localStorage |
| Ending | Resistance, cracks, blueprint | Car, Sound |

Historical content lives in data files, one per island, separate from game code.

### Performance

- Only the current island and its neighbours are loaded in detail. Distant ones use a simple silhouette.
- People, plants and repeated buildings use instancing.
- Models are compressed. Target first load is under 15 MB, with later islands streamed.

### Failure handling

- No WebGL: show a clear message.
- Corrupt or missing save: start fresh without crashing.
- Island fails to load: keep the bridge closed and offer a retry.
- Car stuck or in the sea: return it to the last safe position.

## 9. Testing

- Automated: save and load, bridge unlocking, clock schedules, resistance rule, and a content check that every discovery has text, a date, a place and a source.
- Manual: driving feel, frame rate on an ordinary laptop, and playtests to see whether players sense the message without being told.

## 10. Build order

Each stage gets its own plan and must be playable before the next begins.

1. **Island 1 to finished quality:** car, clock, people, discoveries, journal, map, save, sound, live on Vercel. Includes a rough prototype of the glass crack.
2. **Island 2**
3. **Island 3**
4. **Island 4**
5. **Island 5 and the full ending**

The first plan covers stage 1 only.

## As built (differences from the plan above)

- All five islands and the ending were built together, not in stages, and load at once.
- Scenery is made in code; only trucks, small houses and three sounds are existing CC0 files (see `THIRD-PARTY.md`).
- Some stories cite only Wikipedia, which is weaker than the source rule above.
