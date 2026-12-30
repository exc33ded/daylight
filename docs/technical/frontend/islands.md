---
covers: [src/world.ts, src/islands/*.ts, src/layout.ts, src/kit.ts, src/geo.ts, src/terrain.ts, src/flora.ts, src/real.ts, src/sky.ts, src/gate.ts, src/traffic.ts, vite.config.ts]
---
# Islands

`src/layout.ts` places the five islands and four bridges. Each file in `src/islands` exports an `Island`: its ground colours, roads and zones, a `paint` function for the ground, and a `build` function that places objects with `Kit`, people with `Crowd` and vehicles with `Traffic`. `World` builds them all and updates the ones near the car.

- **Look.** An island with `real: true` gets rounded shapes, photographed materials and thin grass. Only Stone & Fire has it so far. The other islands share its light, ground textures, trees, people and car.
- **Materials.** `surface()` in `src/real.ts` wraps a photographed texture around a shape from three sides and keeps the colour painted underneath.
- **Light.** `Sky` sets the sun, shadows and sky colour from the hour.
- **Bridges.** `Gates` draws the unseen wall halfway across each bridge, and reports when the car goes through.
- **Traffic.** Vehicles follow loops, stop at red signals and stop for the player.

## Loading

`loadModels()` in `src/real.ts` downloads the car, the human body, the sky light, the ground photos and the physics engine, and reports progress. `vite.config.ts` supplies the total size (`__BYTES__`) and makes Rapier use the downloaded engine; the build stops with an error if a new Rapier version stores it differently. `src/main.ts` then calls `compileAsync()` before play, because preparing materials on the first frame froze the page for several seconds.
