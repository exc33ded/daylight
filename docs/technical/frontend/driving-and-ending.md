---
covers: [src/main.ts, src/car.ts, src/ending.ts, src/build.ts, src/shapes.ts, src/audio.ts, src/islands/5-ai.ts]
---
# Driving and the ending

`src/main.ts` runs the loop. Its mode is `title`, `drive` or `blue`.

- **Car.** `Car` uses Rapier's ray-cast wheels. `recoil()` applies a hit: it takes away speed, dips the nose and twists the car if the hit was off centre.
- **Impact.** Each person hit costs about a fifth of the car's speed, up to half for a group. Time slows for a moment and the camera is thrown forward. "Reduce motion and effects" turns off the camera part.
- **Sound.** `Sound` makes almost everything itself. Only the engine, skid and bump are recordings.

## The ending

On the last island the autopilot takes over. Holding a driving key raises resistance (`resist()` in `src/logic.ts`), which takes about 16 seconds of steady effort. The car does answer: `tug()` moves it toward the key for a moment, then brings it back to its track although the key is still down. The car asks the player not to resist before the first crack; `cracksAt()` allows five in all. `Cracks` draws the breaking glass and heals it when the player stops. At full resistance the glass falls and `Blueprint` is already behind it: an endless blue sheet with the car as a line drawing.

The change is seamless because `toBlue()` in `src/main.ts` lifts the car and camera straight up to the sheet (`VOID_Y`) and keeps speed, direction and held keys. `Blueprint.trace()` goes on drawing the old world for a few seconds, reduces it to outlines and rubs them out. Never remove a light from the old scene at this point: every material would compile again and freeze the page.

## Drawing on the sheet

`Build` in `src/build.ts` is the toolbar. `GROUPS` in `src/logic.ts` lists every tool in six groups. The first group is lines, which follow the car and run on a little ahead of it; everything else is placed with a click or the discover key. `src/shapes.ts` holds each shape, its solid parts and how it moves.

- **Height.** A placed thing stores how high it stands, and a line stores a height per point, so roads can cross bridges and upper floors. `STOREY` is the one height that ramps, decks, rooms and bridges share.
- **Snapping.** `snap()` lines floors, decks, rooms and roofs up with their neighbours, stacks them, and puts a ramp against the edge of a deck.
- **Life.** `live()` joins the lines into routes and sends cars, walkers, boats and a train along them.
- **Loose toys.** The ball, blocks and skittles are physics bodies. A sheet holds at most 30 sets.
- **Sound.** The echo ramp repeats a jump sound, fainter each time. A whistle post plays one of five tunes, chosen by where it stands. Erase takes back only the last thing, or about 12 m of a line (`cutPart()`). Erased pieces are kept, even after new drawing or a reload, and Bring back returns them one by one. No button clears the sheet. Both lists are saved in the browser, under `daylight-build` and `daylight-build-erased`, and `parseBuild()` in `src/logic.ts` drops anything unreadable. It holds up to 600 parts.
