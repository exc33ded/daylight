# Daylight

**Five islands. One small car. About a million years.**

Daylight is a 3D driving game that runs in the browser. You drive across five connected islands, each one an age of human history, and find out how ordinary people spent their days: when they slept, how they worked, and who decided what time it was.

![The title screen: a small yellow car beside a camp fire at dusk](docs/media/title.jpg)

## Play it

**[Play in your browser](https://exc33ded.github.io/daylight/)**. It needs a computer with a keyboard, and the first load takes a moment.

To run it yourself, you need [Node.js](https://nodejs.org) 22 or newer and a desktop browser with WebGL 2, such as Chrome, Edge or Firefox.

```
npm install
npm run dev
```

Open the address it prints. It is best with a keyboard and sound on.

| Key | What it does |
|---|---|
| WASD or arrows | Drive |
| Shift | Go faster |
| Space | Brake |
| Mouse drag, wheel | Look around, zoom |
| E | Discover a story |
| J | Open the journal |
| R | Put the car back on its wheels |
| Esc | Pause, sound, change keys, reduce motion, lighter graphics |

Progress is saved in your browser.

## The islands

| | |
|---|---|
| ![Stone & Fire](docs/media/camp.jpg) **Stone & Fire.** The sun sets the day. | ![Farms & Cities](docs/media/cities.jpg) **Farms & Cities.** Fields, walls and the first records. |
| ![Coal](docs/media/coal.jpg) **Coal.** Mills, terraces and the factory bell. | ![Modern](docs/media/modern.jpg) **Modern.** Traffic, offices and screens. |
| ![Tomorrow](docs/media/tomorrow.jpg) **Tomorrow.** Everything is arranged for you. | ![Night at the camp](docs/media/night.jpg) **Night falls** on every island in its own way. |

## What is in it

- **76 real stories**, each with its sources. Stop at a floating light and press E for a short version; the journal has the longer one with links.
- **A car with weight.** Suspension, skids, jumps and collisions run on a real physics engine. The car gains something at every bridge.
- **People who live there.** They work, talk, cook, play and sleep by the hour. Their steps are fitted to published measurements of how people really walk. Friends walk side by side, and everyone goes round slower people.
- **Consequences.** Hit someone and the car jolts and they fall. After a while they get up and walk off, with a mark over their head that fades. A counter slides in, then hides again. Children always get out of the way.
- **Bridges you can feel.** Find six stories and the next bridge opens. Something happens halfway across.
- **An ending** worth reaching.

| | |
|---|---|
| ![A discovery](docs/media/discover.jpg) A story by the fire | ![Someone walking home](docs/media/people.jpg) Carrying baskets home |
| ![A bridge](docs/media/bridge.jpg) Crossing into another age | ![Two friends walking](docs/media/pairs.jpg) Friends walk side by side |
| ![Hitting someone](docs/media/hit.jpg) Hit someone and it is counted | ![Getting up](docs/media/getting-up.jpg) They get back up, marked for a while |

<details>
<summary><b>Pictures of the ending (spoiler)</b></summary>

| | |
|---|---|
| ![Breaking glass](docs/media/glass.jpg) | ![The blueprint world](docs/media/blueprint.jpg) |

</details>

## Where it stands

The whole game can be played from start to finish. All five islands have detailed buildings with rooms behind the windows, modelled on [real places](docs/references.md). There are no touch controls yet.

In testing it ran at 72 frames per second at 1920×1080 on all five islands, on one desktop computer. If yours struggles, turn on "Lighter graphics" in the pause menu.

## For developers

```
npm test         # rules, content, saved progress and walking checks
npm run build    # type-check, then build a static site into dist/
npm run preview  # serve the finished build
```

Built with [three.js](https://threejs.org), [Rapier](https://rapier.rs) physics, TypeScript and Vite. There is no server: `dist/` is a plain static site that any static host can serve. Every push to `main` is tested and published to GitHub Pages by `.github/workflows/deploy.yml`.

| Folder | What is there |
|---|---|
| `src/islands` | One file per island |
| `src/content` | The stories and their sources |
| `src/gait.ts` | How people walk and run: the foot is placed first, then the knee and hip are solved from it |
| `src/car.ts`, `src/people.ts`, `src/traffic.ts` | The car, the crowds, the traffic |
| `src/buildings.ts`, `src/facade.ts` | The buildings of each age; brick, stone and the rooms behind windows |
| `src/ending.ts`, `src/build.ts`, `src/shapes.ts`, `src/city.ts` | The ending, and the drawing tools after it |
| `art` | Blender scripts that build the car and the human body, and early look tests in `art/direction` |
| `docs/superpowers/specs` | The original design document |

`node scripts/check-sources.mjs` checks numbers in the stories against the pages they cite.

## Credits

Inspired by [Bruno Simon's portfolio](https://bruno-simon.com). The car's physics set-up is adapted from his open-source code (MIT). Engine, skid and bump sounds are by Kenney (CC0), and textures and sky are from Poly Haven (CC0). Full details are in [THIRD-PARTY.md](THIRD-PARTY.md).
