[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Anggit98tkj/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Anggit98tkj/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

# Neon Reef Kart GP

A complete, original kart racer that plays offline in a desktop browser.
Three laps of the Coral Crown circuit, a sandy island loop in a bright
lagoon, against seven rival drivers with names, colours and grudges.
You start at the back of the grid. Drift the hairpins to charge a
mini-turbo, grab glowing item crates for comeback weapons, dodge oil
slicks and coral rocks, hit boost pads, and dare the sandbar shortcut
that cuts the coral garden S-bend if you are brave enough.

## How to play

Serve the `game/` folder with any static file server and open
`game/index.html` in desktop Chrome. No network, no build step, no
dependencies. Press Enter to race.

Items are weighted by position, so trailing racers draw stronger gear:
flame boost, triple flame, bubble shield, homing jellyfish and starfish
mines. A hit spins you exactly once, unless a bubble shield pops and
saves you. The HUD shows the lap counter, lap times, live position,
your held item, a drift charge meter, a speedometer and a minimap with
every kart on it. Cross the chequered line first after lap 3 to win
the Reef Cup.

## Controls

- Drive: arrow keys or WASD
- Drift: hold SHIFT while steering, release for the mini-turbo
- Use item: SPACE (or mouse click)
- Pause: P · Restart: R · Mute: M

All sound is synthesized live with WebAudio: engine, drift squeal,
boost whoosh, pickup chimes, countdown beeps and a victory riff.

## Layout

- `game/index.html` — the page; loads `game/src/main.js`
- `game/src/track.js` — Coral Crown circuit spline, shortcut, hazards, scenery
- `game/src/kart.js` — kart physics, drift feel, spins and collisions
- `game/src/ai.js` — rival drivers: racing lines, braking, item tactics
- `game/src/items.js` — item crates, position-weighted draws, projectiles
- `game/src/audio.js` — synthesized WebAudio sound
- `game/src/render.js` — lagoon, circuit, karts, HUD, menu and results
- `game/src/main.js` — race director: states, laps, positions, camera
- `main.ts` — hand-in program; copies `game/` and `screenshots/` out and
  writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game, cover first

Bounty page: https://make.fun/bounty/best-kart-racer-game-20261222-1600
