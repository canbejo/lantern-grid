// Unified mouse and keyboard input handling for all screens and tactical grid actions.

import { ENCOUNTERS, MAPS } from './map-catalog.js';
import { endCurrentActivation, performPlayerAction, refreshSelectionOverlays, updateForecastForCursor } from './game-state.js';
import { getUnitAt } from './pathfinding.js';
import { isTileLit } from './light-field.js';

export function attachInputControls({ canvas, app, renderer, audio, startEncounter, goToScreen }) {
  function canvasPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * renderer.WIDTH,
      y: ((ev.clientY - rect.top) / rect.height) * renderer.HEIGHT,
    };
  }

  function hitTestButtons(px, py) {
    for (let i = renderer.hitZones.length - 1; i >= 0; i--) {
      const z = renderer.hitZones[i];
      if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) {
        return z;
      }
    }
    return null;
  }

  function handleUiAction(zone) {
    if (!zone) return false;
    audio.playSelect();

    if (zone.action === 'start_campaign') {
      const nextIdx = Math.min(ENCOUNTERS.length, app.progress.unlockedEncounterIndex || 1);
      startEncounter(ENCOUNTERS[nextIdx - 1].id);
      return true;
    }
    if (zone.action === 'goto_maps') {
      goToScreen('maps');
      return true;
    }
    if (zone.action === 'goto_roster') {
      goToScreen('roster');
      return true;
    }
    if (zone.action === 'goto_start') {
      goToScreen('start');
      return true;
    }
    if (zone.action === 'toggle_howto') {
      app.showHowToPlay = !app.showHowToPlay;
      return true;
    }
    if (zone.action === 'select_map') {
      app.selectedMapIndex = zone.index;
      const mapId = MAPS[zone.index].id;
      const encIdx = ENCOUNTERS.findIndex((e) => e.mapId === mapId);
      if (encIdx >= 0) app.selectedEncounterIndex = encIdx;
      return true;
    }
    if (zone.action === 'launch_encounter') {
      const enc = ENCOUNTERS[zone.index];
      if (enc && enc.index <= app.progress.unlockedEncounterIndex) {
        startEncounter(enc.id);
      }
      return true;
    }
    if (zone.action === 'select_roster_unit') {
      app.selectedUnitIndex = zone.index;
      return true;
    }
    if (zone.action === 'mode_attack') {
      if (app.battle) {
        app.battle.actionMode = 'move_or_attack';
        refreshSelectionOverlays(app.battle);
      }
      return true;
    }
    if (zone.action === 'mode_ability') {
      if (app.battle) {
        app.battle.actionMode = app.battle.actionMode === 'ability' ? 'move_or_attack' : 'ability';
        refreshSelectionOverlays(app.battle);
      }
      return true;
    }
    if (zone.action === 'confirm_forecast') {
      if (app.battle && app.battle.forecast) {
        const def = app.battle.units.find((u) => u.id === app.battle.forecast.defenderId && u.alive);
        if (def) handleTileAction(def.x, def.y);
      }
      return true;
    }
    if (zone.action === 'end_activation') {
      if (app.battle && app.battle.outcome.status === 'ongoing') {
        const active = app.battle.units.find((u) => u.id === app.battle.activeUnitId);
        if (active && active.team === 'player') {
          endCurrentActivation(app.battle);
        }
      }
      return true;
    }
    if (zone.action === 'toggle_mute') {
      audio.toggleMute();
      return true;
    }
    if (zone.action === 'retry_battle') {
      if (app.battle) startEncounter(app.battle.encounter.id);
      return true;
    }
    if (zone.action === 'next_encounter') {
      if (app.battle) {
        const curIdx = ENCOUNTERS.findIndex((e) => e.id === app.battle.encounter.id);
        const next = ENCOUNTERS[(curIdx + 1) % ENCOUNTERS.length];
        startEncounter(next.id);
      }
      return true;
    }
    return false;
  }

  function handleTileAction(tx, ty) {
    const state = app.battle;
    if (!state || state.outcome.status !== 'ongoing') return;
    const active = state.units.find((u) => u.id === state.activeUnitId && u.alive);
    if (!active || active.team !== 'player') return;

    state.cursor = { x: tx, y: ty };
    updateForecastForCursor(state);

    // Self-cast abilities execute on clicking self or any tile in ability AoE
    if (state.actionMode === 'ability' && state.abilityOverlay?.validTargets?.[0]?.kind === 'self') {
      const res = performPlayerAction(state, active.x, active.y);
      if (res.kind === 'ability') audio.playBellToll();
      return;
    }

    const res = performPlayerAction(state, tx, ty);
    if (res.kind === 'move') {
      audio.playStep(isTileLit(state.lightField, tx, ty));
      if (state.callout && state.callout.ttl > 3.0) audio.playReveal();
    } else if (res.kind === 'attack') {
      audio.playSpearHit();
    } else if (res.kind === 'barrel') {
      audio.playBarrelIgnite();
    } else if (res.kind === 'ability') {
      audio.playLanternChime();
    } else {
      // Allow inspecting any ready player unit or updating forecast
      const clicked = getUnitAt(state, tx, ty);
      if (clicked && clicked.team === 'player' && !clicked.acted) {
        state.activeUnitId = clicked.id;
        state.selectedUnitId = clicked.id;
        state.actionMode = 'move_or_attack';
        refreshSelectionOverlays(state);
        audio.playSelect();
      }
    }
  }

  canvas.addEventListener('mousemove', (ev) => {
    const pt = canvasPoint(ev);
    app.mouse = pt;
    const zone = hitTestButtons(pt.x, pt.y);
    app.hoverZone = zone ? zone.id : null;
    canvas.style.cursor = zone ? 'pointer' : 'default';

    if (app.screen === 'play' && app.battle && !zone) {
      const tile = renderer.screenToTile(pt.x, pt.y, app.battle.grid);
      if (tile) {
        if (app.battle.cursor.x !== tile.x || app.battle.cursor.y !== tile.y) {
          app.battle.cursor = tile;
          updateForecastForCursor(app.battle);
        }
        canvas.style.cursor = 'pointer';
      }
    }
  });

  canvas.addEventListener('click', (ev) => {
    const pt = canvasPoint(ev);
    const zone = hitTestButtons(pt.x, pt.y);
    if (zone && handleUiAction(zone)) return;

    if (app.screen === 'play' && app.battle) {
      const tile = renderer.screenToTile(pt.x, pt.y, app.battle.grid);
      if (tile) handleTileAction(tile.x, tile.y);
    }
  });

  window.addEventListener('keydown', (ev) => {
    const key = ev.key;

    if (key === 'm' || key === 'M') {
      audio.toggleMute();
      return;
    }

    if (app.screen === 'start') {
      if (key === 'Enter' || key === ' ') {
        ev.preventDefault();
        const nextIdx = Math.min(ENCOUNTERS.length, app.progress.unlockedEncounterIndex || 1);
        startEncounter(ENCOUNTERS[nextIdx - 1].id);
      } else if (key === 'Escape' && app.showHowToPlay) {
        app.showHowToPlay = false;
      }
      return;
    }

    if (app.screen === 'maps' || app.screen === 'roster') {
      if (key === 'Escape') {
        goToScreen('start');
      } else if (app.screen === 'maps' && key === 'Enter') {
        const enc = ENCOUNTERS[app.selectedEncounterIndex || 0];
        if (enc && enc.index <= app.progress.unlockedEncounterIndex) startEncounter(enc.id);
      }
      return;
    }

    if (app.screen === 'play' && app.battle) {
      const state = app.battle;
      if (state.outcome.status !== 'ongoing') {
        if (key === 'Enter') {
          if (state.outcome.status === 'victory') {
            const curIdx = ENCOUNTERS.findIndex((e) => e.id === state.encounter.id);
            startEncounter(ENCOUNTERS[(curIdx + 1) % ENCOUNTERS.length].id);
          } else {
            startEncounter(state.encounter.id);
          }
        } else if (key === 'Escape') {
          goToScreen('maps');
        }
        return;
      }

      if (key === 'ArrowUp' || key === 'w' || key === 'W') {
        ev.preventDefault();
        state.cursor.y = Math.max(0, state.cursor.y - 1);
        updateForecastForCursor(state);
      } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
        ev.preventDefault();
        state.cursor.y = Math.min(state.grid.height - 1, state.cursor.y + 1);
        updateForecastForCursor(state);
      } else if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        ev.preventDefault();
        state.cursor.x = Math.max(0, state.cursor.x - 1);
        updateForecastForCursor(state);
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        ev.preventDefault();
        state.cursor.x = Math.min(state.grid.width - 1, state.cursor.x + 1);
        updateForecastForCursor(state);
      } else if (key === 'Enter') {
        ev.preventDefault();
        handleTileAction(state.cursor.x, state.cursor.y);
      } else if (key === 'Tab') {
        ev.preventDefault();
        const ready = state.units.filter((u) => u.alive && u.team === 'player' && !u.acted);
        if (ready.length > 0) {
          const curIdx = ready.findIndex((u) => u.id === state.selectedUnitId);
          const next = ready[(curIdx + 1) % ready.length];
          state.activeUnitId = next.id;
          state.selectedUnitId = next.id;
          state.cursor = { x: next.x, y: next.y };
          state.actionMode = 'move_or_attack';
          refreshSelectionOverlays(state);
          audio.playSelect();
        }
      } else if (key === '1') {
        state.actionMode = 'move_or_attack';
        refreshSelectionOverlays(state);
      } else if (key === '2') {
        state.actionMode = state.actionMode === 'ability' ? 'move_or_attack' : 'ability';
        refreshSelectionOverlays(state);
      } else if (key === ' ') {
        ev.preventDefault();
        const active = state.units.find((u) => u.id === state.activeUnitId);
        if (active && active.team === 'player') {
          endCurrentActivation(state);
          audio.playSelect();
        }
      } else if (key === 'Escape') {
        if (state.actionMode === 'ability') {
          state.actionMode = 'move_or_attack';
          refreshSelectionOverlays(state);
        } else {
          goToScreen('maps');
        }
      }
    }
  });
}
