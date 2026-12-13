[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/canbejo/lantern-grid/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/canbejo/lantern-grid/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Built for [make.fun](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

# LANTERN GRID — Carry the Light, Blind the Dark

An original offline isometric turn-based tactics game built with vanilla JavaScript, HTML5 Canvas, and WebAudio synthesis. Command the **Lantern Guard** across eight nocturnal maps against the **Shadow Force**, where every lantern radius, drop of oil, and patch of darkness changes movement cost, stealth, and combat power.

## Core Causal Mechanic

1. **Lantern units expand the lit zone** — Lantern Keepers project a warm amber light pool (radius 3) occluded by walls; lantern fuel drains 1 per round (empty lanterns shrink to radius 1 until refilled by an Oil Runner).
2. **Lit tiles cost 1 move; dark tiles cost 2 and hide enemies** — Stepping through lantern light is swift; entering deep teal darkness costs double movement and conceals Shadow units until lantern light or an adjacent guard exposes them (`REVEALED IN LANTERN LIGHT +2 DAMAGE`).
3. **Attacks from light hit harder; shadow units strike from dark** — Lantern Guard attacks from lit tiles deal `+2 DMG` (plus `+2 DMG` against revealed foes), while Shadow Force units gain `+2 DMG` and `+10% HIT` when striking from darkness.

## Content Counts

- **6 Unit Types** (each with a Lantern Guard class and a labeled Shadow Force variant):
  1. **Lantern Keeper** / *Gloom Bearer* — Light radius 3, fuel gauge (6/6), **Solar Flare** (+2 light radius & reveal/burn AoE).
  2. **Spear Warden** / *Dusk Lancer* — Range 1–2 cardinal reach, **Skewer Line** (pierces 2 tiles in a line).
  3. **Bow Sighter** / *Night Archer* — Range 2–4 (needs lit target for full damage; +1 range on High Ground), **Guiding Shot** (reveals target or ignites distant oil barrel).
  4. **Oil Runner** / *Wick Siphoner* — Fast move 6, **Refill & Pitch** (refills adjacent ally lantern to 6/6 + Oiled; shadow variant steals 2 fuel).
  5. **Bell Monk** / *Dirge Chanter* — **Resonant Toll** (+4 HP heal ring and stuns lit enemies within 2 tiles).
  6. **Mirror Scout** / *Prism Stalker* — **Reflected Beam** (projects a 4-tile cardinal beam of light from a lit tile).
- **8 Named Maps**: Wickgate Causeway, Saltbell Courtyard, Cinder Kilns, Drowned Belfry, Mirror Cloister, Ashwater Ford, Obsidian Terrace, Sanctum of the Last Wick.
- **12 Campaign Encounters** across 4 objective types: *Defeat All*, *Light the Shrine*, *Survive 6 Rounds*, and *Protect the Lantern Keeper*, with campaign unlock and best-score persistence in `localStorage`.
- **Terrain & Statuses**: High Ground (`+1 Range`, `+1 DMG`), Water (`+1 Move`), Walls (block move & sight), Shrines (`+3 HP` in light), Oil Barrels (ignite into `3x3` burning light pools for 2 rounds), plus `Stunned`, `Burning`, `Revealed`, and `Oiled`.

## Rules & Controls

- **Turn Order**: Initiative bar across the top shows the next 8 activations ordered by Speed.
- **Activation Rule**: `MOVE -> ACT` (move within blue range, then attack/use ability in red/gold range, or act in place). Defenders in range counterattack if not stunned.
- **Mouse**: Click units/tiles to select, move, aim, and confirm; hover enemies to preview the Combat Forecast.
- **Keyboard**:
  - `Arrows` / `WASD`: Move tactical cursor
  - `Enter`: Select / confirm move, attack, or ability
  - `1` / `2`: Switch between Attack and Ability mode
  - `Tab`: Cycle to next ready Guard unit
  - `Space`: End current activation (Wait)
  - `Esc`: Cancel mode / return to Campaign Atlas
  - `M`: Toggle synthesized WebAudio sound

## Running Locally

```bash
node serve.ts
# Open http://localhost:8080
```

Deterministic showcase URLs:
- `http://localhost:8080/?shot=play&seed=7`
- `http://localhost:8080/?shot=maps&seed=7`
- `http://localhost:8080/?shot=roster&seed=7`
- `http://localhost:8080/?shot=start&seed=7`

Package dossier locally:
```bash
MAKEFUN_OUTPUT_DIR=/tmp/out-tactics node main.ts
```
