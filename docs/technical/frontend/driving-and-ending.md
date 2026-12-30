---
covers: [src/main.ts, src/car.ts, src/ending.ts, src/audio.ts, src/islands/5-ai.ts]
---
# Driving and the ending

`src/main.ts` runs the loop. Its mode is `title`, `drive`, `shatter`, `dark` or `blue`.

- **Car.** `Car` uses Rapier's ray-cast wheels. `recoil()` applies a hit: it takes away speed, dips the nose and twists the car if the hit was off centre.
- **Impact.** Each person hit costs about a fifth of the car's speed, up to half for a group. Time slows for a moment and the camera is thrown forward. "Reduce motion and effects" turns off the camera part.
- **Sound.** `Sound` makes almost everything itself. Only the engine, skid and bump are recordings.

## The ending

On the last island the autopilot takes over. Holding a driving key raises resistance (`resist()` in `src/logic.ts`), which takes about 38 seconds of steady effort. `Cracks` draws the breaking glass and heals it when the player stops. At full resistance the glass falls, the screen goes dark, and `Blueprint` starts: an endless blue sheet with the car as a line drawing, freely drivable.
