---
covers: [src/main.ts, src/car.ts, src/ending.ts, src/build.ts, src/shapes.ts, src/city.ts, src/audio.ts, src/islands/5-ai.ts]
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

`Build` in `src/build.ts` is the toolbar. `GROUPS` in `src/logic.ts` lists every tool in seven groups. The first group is lines, drawn with the mouse: drag, or click from point to point. `arc()` works out the curve, and `sketch()` shows it before the click. `toggle()` switches to lines that follow the car instead. Everything else is placed with a click or the discover key; `look()` sets buildings square to the nearest road and clear of it. `src/shapes.ts` holds each shape, its solid parts and how it moves.

- **Height.** A placed thing stores how high it stands, and a line stores a height per point, so roads can cross bridges and upper floors. `STOREY` is the one height that ramps, decks, rooms and bridges share.
- **Raised lines.** `raise()` sets the floor that a road, path, rail or river climbs to, and `climb()` in `src/logic.ts` works out the slope. The piece ahead of the car (`unroll()`) starts at the car and is solid, so the car cannot miss it. Reshape its collider rather than replacing it: a new collider is not felt until the next physics step, and the car would drop through. `ink()` adds the slab and pillars, and leaves out pillars that would stand in another line.
- **Joining.** `meet()` finds the end of a nearby line of the same kind, so roads connect when you start or stop.
- **Snapping.** `snap()` lines floors, decks, rooms and roofs up with their neighbours, stacks them, and puts a ramp against the edge of a deck.
- **Life.** `live()` joins the lines into routes and sends cars, walkers, boats and a train along them. `LIFE` sets the limit for the whole sheet: at most five cars, eight walkers, three boats and one train, and fewer in a small town. Cars are solid; `knock()` hands a car to the physics engine after a hard hit, and it returns to its road a few seconds later.
- **Town.** `src/city.ts` adds up what the buildings give (`GIVES`), what people need, and how the number of people changes. Buildings count only within reach of a road or path. It has no drawing code, so it can be tested alone.
- **Jumping and handling.** On the sheet `Car.steady()` gives more grip and keeps the car level in the air. The brake key makes it jump (`Build.jump()`), and nearby cars, people and animals hop too.
- **View from above.** While `Build.above` is set, the driving keys move the camera and the car waits.
- **Loose toys.** The ball, blocks and skittles are physics bodies. A sheet holds at most 30 sets.
- **Sound.** The echo ramp repeats a jump sound, fainter each time. A whistle post plays one of five tunes, chosen by where it stands. Erase takes back only the last thing, or about 12 m of a line (`cutPart()`). Erased pieces are kept, even after new drawing or a reload, and Bring back returns them one by one. No button clears the sheet. Both lists are saved in the browser, under `daylight-build` and `daylight-build-erased`, and `parseBuild()` in `src/logic.ts` drops anything unreadable. It holds up to 600 parts.
