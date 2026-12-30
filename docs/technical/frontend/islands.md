---
covers: [src/buildings.ts, src/facade.ts, src/world.ts, src/islands/*.ts, src/layout.ts, src/kit.ts, src/geo.ts, src/terrain.ts, src/flora.ts, src/real.ts, src/sky.ts, src/gate.ts, src/traffic.ts, vite.config.ts]
---
# Islands

`src/layout.ts` places the five islands and four bridges. Each file in `src/islands` exports an `Island`: its ground colours, roads and zones, a `paint` function for the ground, and a `build` function that places objects with `Kit`, people with `Crowd` and vehicles with `Traffic`. `World` builds them all and updates the ones near the car.

- **Look.** An island with `real: true` gets rounded shapes, photographed materials and thin grass. All islands get detailed buildings; the flag also strengthens the ground texture.
- **Materials.** `surface()` in `src/real.ts` wraps a photographed texture around a shape from three sides and keeps the colour painted underneath.
- **Buildings.** `src/buildings.ts` holds the houses, mills, offices, flats and towers. `src/facade.ts` draws brick, slate and stone courses, and `rooms()` works out a furnished room behind each window pane in the shader, so a window costs only two triangles. Windows light up at dusk. What they were modelled on is listed in [references](../../references.md).
- **Light.** `Sky` sets the sun, shadows and sky colour from the hour.
- **Bridges.** `Gates` draws the unseen wall halfway across each bridge, and reports when the car goes through.
- **Traffic.** Vehicles follow loops, stop at red signals and stop for the player. Parked cars use the same model.

## Loading

`loadModels()` in `src/real.ts` downloads the car, the human body, the sky light, the ground photos and the physics engine, and reports progress. `vite.config.ts` supplies the total size (`__BYTES__`) and makes Rapier use the downloaded engine; the build stops with an error if a new Rapier version stores it differently. `src/main.ts` then calls `compileAsync()` before play, because preparing materials on the first frame froze the page for several seconds.
