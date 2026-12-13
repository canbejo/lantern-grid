// Deterministic ?shot=play|maps|roster|start&seed=7 presets for rich, crisp showcase renders.

import { createUnitInstance } from './unit-catalog.js';
import { createBattleState, refreshSelectionOverlays } from './game-state.js';
import { refreshLightAndReveals } from './light-field.js';
import { buildCombatForecast } from './combat.js';

export function buildShotPreset(shotName, seed = 7) {
  const mode = (shotName || '').toLowerCase();

  const progress = {
    unlockedEncounterIndex: 5,
    clearedEncounters: {
      e01: 1240,
      e02: 1180,
      e03: 1310,
      e04: 1150,
    },
    clearedMaps: {
      wickgate: 1240,
      saltbell: 1180,
      cinder_kilns: 1310,
      drowned_belfry: 1150,
    },
  };

  if (mode === 'maps') {
    return {
      screen: 'maps',
      progress,
      selectedMapIndex: 3,
      selectedEncounterIndex: 4,
      battle: createBattleState('e01', seed),
      isDeterministicShot: true,
    };
  }

  if (mode === 'roster') {
    return {
      screen: 'roster',
      progress,
      selectedUnitIndex: 0,
      battle: createBattleState('e01', seed),
      isDeterministicShot: true,
    };
  }

  if (mode === 'start') {
    return {
      screen: 'start',
      progress,
      showHowToPlay: false,
      battle: createBattleState('e01', seed),
      isDeterministicShot: true,
    };
  }

  if (mode === 'play') {
    // Rich mid-action Round 4 showcase on Wickgate Causeway:
    // 5 Lantern Guard vs 6 Shadow units (3 already defeated out of 6 on objective -> "Defeat the shadow force 3/6"),
    // Lantern Keeper selected with fuel 4/6, amber lit zone + ignited barrel pool vs deep teal dark,
    // blue move range + red attack range + live combat forecast + "REVEALED IN LANTERN LIGHT +2 DAMAGE" callout.
    const state = createBattleState('e01', seed);
    state.round = 4;
    state.totalEnemiesInitial = 6;
    state.stats.enemiesDefeated = 3;
    state.stats.alliesLost = 0;
    state.stats.barrelsIgnited = 1;

    // Ignite the northern oil barrel for a dramatic second light pool
    if (state.grid.tiles[1]?.[2]) {
      state.grid.tiles[1][2].barrelIntact = false;
      state.grid.tiles[1][2].ignitedRounds = 2;
    }

    // Arrange 5 Lantern Guard and 6 Shadow Force units so Lantern Keeper is NOW in slot 0
    // (faster units have already acted this round), standing unobstructed in the amber pool
    // with crisp blue move tiles, red attack range onto Dusk Lancer, and fuel gauge at 4/6.
    const customUnits = [
      // 5 Lantern Guard units
      Object.assign(createUnitInstance({ id: 'p1', typeId: 'keeper', team: 'player', x: 3, y: 3, facing: 1 }), {
        hp: 14, fuel: 4, maxFuel: 6, moved: false, acted: false,
      }),
      Object.assign(createUnitInstance({ id: 'p2', typeId: 'warden', team: 'player', x: 4, y: 3, facing: 1 }), {
        hp: 15, acted: false,
      }),
      Object.assign(createUnitInstance({ id: 'p3', typeId: 'sighter', team: 'player', x: 1, y: 3, facing: 1 }), {
        hp: 13, acted: true,
      }),
      Object.assign(createUnitInstance({ id: 'p4', typeId: 'runner', team: 'player', x: 2, y: 5, facing: 1 }), {
        hp: 12, acted: true,
      }),
      Object.assign(createUnitInstance({ id: 'p5', typeId: 'monk', team: 'player', x: 1, y: 2, facing: 1 }), {
        hp: 14, acted: true,
      }),
      // 6 Shadow Force units (2 revealed at lit perimeter, 4 lurking in dark flanks)
      Object.assign(createUnitInstance({ id: 'e1', typeId: 'warden', team: 'enemy', x: 5, y: 3, facing: -1 }), {
        hp: 11, wasHidden: false, statuses: { stunned: 0, burning: 1, revealed: 2, oiled: 0 }, acted: false,
      }),
      Object.assign(createUnitInstance({ id: 'e2', typeId: 'runner', team: 'enemy', x: 3, y: 5, facing: -1 }), {
        hp: 9, wasHidden: false, statuses: { stunned: 0, burning: 0, revealed: 1, oiled: 0 }, acted: true,
      }),
      Object.assign(createUnitInstance({ id: 'e3', typeId: 'sighter', team: 'enemy', x: 8, y: 1, facing: -1 }), {
        hp: 13, wasHidden: true, acted: true,
      }),
      Object.assign(createUnitInstance({ id: 'e4', typeId: 'mirror', team: 'enemy', x: 8, y: 4, facing: -1 }), {
        hp: 14, wasHidden: true, acted: true,
      }),
      Object.assign(createUnitInstance({ id: 'e5', typeId: 'monk', team: 'enemy', x: 7, y: 6, facing: -1 }), {
        hp: 12, wasHidden: true, acted: false,
      }),
      Object.assign(createUnitInstance({ id: 'e6', typeId: 'keeper', team: 'enemy', x: 9, y: 3, facing: -1 }), {
        hp: 16, wasHidden: true, acted: false,
      }),
    ];

    state.units = customUnits;
    state.activeUnitId = 'p1';
    state.selectedUnitId = 'p1';
    state.actionMode = 'move_or_attack';
    state.cursor = { x: 5, y: 3 };

    refreshLightAndReveals(state, false);
    refreshSelectionOverlays(state);

    const keeper = state.units[0];
    const target = state.units[5];
    state.forecast = buildCombatForecast(state, keeper, target, { mode: 'attack' });
    state.callout = {
      text: 'REVEALED IN LANTERN LIGHT +2 DAMAGE',
      subtext: 'Dusk Lancer exposed at the amber perimeter',
      x: target.x,
      y: target.y,
      ttl: 99,
    };
    state.log = [
      'Dusk Lancer revealed (+2 DMG)!',
      'North oil barrel ignited (3x3).',
      'Round 4: Guard holds causeway.',
    ];

    return {
      screen: 'play',
      progress,
      battle: state,
      isDeterministicShot: true,
    };
  }

  return null;
}
