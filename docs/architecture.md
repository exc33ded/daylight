# Architecture

## Overview

Daylight is a single-page browser game served as static files. There is no server and no account: everything runs in the player's browser, and progress is saved there.

## Diagram

```mermaid
flowchart LR
  player[Player] -->|keys and mouse| game[Game loop]
  stories[Stories] -->|text and places| world[World]
  assets[Models, textures, sounds] --> world
  game -->|time, car position| world
  game <-->|forces and positions| physics[Physics engine]
  world -->|solid shapes| physics
  game -->|what is near, what was found| ui[Interface]
  game <-->|progress and settings| save[(Browser storage)]
  world -->|scene| screen[Renderer]
  game --> sound[Sound]
  art[Blender scripts] -.->|built ahead of time| assets
```

## Parts

- **Game loop:** owns the current mode, the clock, the camera and the car. See [driving and the ending](technical/frontend/driving-and-ending.md).
- **World:** builds the five islands, the sea and the bridges, and updates whatever is near the player. See [islands](technical/frontend/islands.md) and [people](technical/frontend/people.md).
- **Stories:** plain data files, separate from the code. See [stories and progress](technical/frontend/stories-and-progress.md).
- **Physics engine:** Rapier. It moves the car, loose objects and people who have been knocked over.
- **Interface:** ordinary HTML and CSS drawn over the 3D picture.
- **Blender scripts:** build the car and the human body. They are run by hand; the game only loads their output.

## How a request flows

Finding a story:

1. The player drives near a floating light, and the interface shows "Discover".
2. The player presses the key. The game marks the story as found and shows its card.
3. Progress is written to browser storage.
4. At six stories on an island, the next bridge opens.

## Design decisions

- **Static files only.** Any static host can serve the game. The trade-off is that progress stays in one browser. Every push to `main` is tested, built and published to GitHub Pages by `.github/workflows/deploy.yml`. The build uses relative links, so it works at any address.
- **Nothing half-ready.** The start button shows the download, and only works once the models, ground photos and physics engine have arrived and the graphics card has prepared its materials. The physics engine is downloaded as its own file, which is smaller than the copy its library keeps inside the script.
- **Rules kept apart from drawing.** Saving, bridges, time and resistance have no graphics in them, so they can be tested directly.
- **One shared figure for all people.** A whole crowd is drawn at once and posed on the graphics card. This keeps large crowds fast, but every person has the same basic body.
- **Feet first.** Walking is worked out from where the foot is planted, then the leg is bent to match, so feet do not slide.
