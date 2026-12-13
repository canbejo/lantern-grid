// Core game state manager: campaign progression (localStorage), battle lifecycle,
// interactive selection/forecast state, and headless AI-vs-AI simulation support.

import { createRng } from './rng.js';
import { createUnitInstance } from './unit-catalog.js';
import { ENCOUNTERS, getEncounterById, MAP_BY_ID, MAPS, parseMapGrid } from './map-catalog.js';
import { isTileLit, refreshLightAndReveals } from './light-field.js';
import { computeAbilityTargets, computeAttackOverlay, computeMoveRange, getUnitAt, keyOf } from './pathfinding.js';
import { buildCombatForecast, igniteOilBarrel, resolveAbility, resolveAttack } from './combat.js';
import { advanceRoundIfNeeded, computeBattleScore, evaluateBattleOutcome, finishUnitActivation, getActiveUnit, startUnitActivation } from './turn-order.js';
import { chooseTacticalAction } from './enemy-ai.js';

const STORAGE_KEY = 'lantern-grid-campaign-v1';

export function loadCampaignProgress() {
  const fallback = {
    unlockedEncounterIndex: 1,
    clearedEncounters: {},
    clearedMaps: {},
  };
  try {
    if (typeof globalThis.localStorage === 'undefined') return fallback;
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      unlockedEncounterIndex: Math.max(1, Number(parsed.unlockedEncounterIndex) || 1),
      clearedEncounters: parsed.clearedEncounters || {},
      clearedMaps: parsed.clearedMaps || {},
    };
  } catch {
    return fallback;
  }
}

export function saveCampaignProgress(progress) {
  try {
    if (typeof globalThis.localStorage === 'undefined') return;
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function createBattleState(encounterId = 'e01', seed = 7) {
  const encounter = getEncounterById(encounterId);
  const mapDef = MAP_BY_ID[encounter.mapId] || MAPS[0];
  const grid = parseMapGrid(mapDef);
  const rng = createRng(seed);

  const units = [];
  mapDef.playerSpawns.forEach((sp, idx) => {
    units.push(createUnitInstance({ id: `p${idx + 1}`, typeId: sp.typeId, team: 'player', x: sp.x, y: sp.y, facing: 1 }));
  });
  mapDef.enemySpawns.forEach((sp, idx) => {
    units.push(createUnitInstance({ id: `e${idx + 1}`, typeId: sp.typeId, team: 'enemy', x: sp.x, y: sp.y, facing: -1 }));
  });

  const state = {
    seed,
    rng,
    encounter,
    mapDef,
    grid,
    units,
    round: 1,
    totalEnemiesInitial: mapDef.enemySpawns.length,
    totalPlayersInitial: mapDef.playerSpawns.length,
    lightField: null,
    activeUnitId: null,
    selectedUnitId: null,
    actionMode: 'move_or_attack', // 'move_or_attack' | 'ability'
    cursor: { x: mapDef.playerSpawns[0].x, y: mapDef.playerSpawns[0].y },
    moveRange: null,
    attackOverlay: null,
    abilityOverlay: null,
    forecast: null,
    callout: null,
    fx: [],
    log: [`${encounter.title}: ${encounter.objectiveLabel}.`],
    outcome: { status: 'ongoing', reason: '' },
    score: 0,
    stats: {
      enemiesDefeated: 0,
      alliesLost: 0,
      lightAttacks: 0,
      darkAttacks: 0,
      barrelsIgnited: 0,
      activations: 0,
    },
  };

  refreshLightAndReveals(state, false);
  selectNextActiveUnit(state);
  return state;
}

export function refreshSelectionOverlays(state) {
  const unit = state.units.find((u) => u.id === state.selectedUnitId && u.alive);
  if (!unit || unit.team !== 'player' || unit.acted) {
    state.moveRange = null;
    state.attackOverlay = null;
    state.abilityOverlay = null;
    state.forecast = null;
    return;
  }
  state.moveRange = unit.moved ? { reachable: new Map(), dist: new Map(), getPath: () => [] } : computeMoveRange(state, unit);
  state.attackOverlay = computeAttackOverlay(state, unit);
  state.abilityOverlay = computeAbilityTargets(state, unit);
  updateForecastForCursor(state);
}

export function updateForecastForCursor(state) {
  const unit = state.units.find((u) => u.id === state.selectedUnitId && u.alive);
  if (!unit || unit.team !== 'player' || unit.acted) {
    state.forecast = null;
    return;
  }
  const target = getUnitAt(state, state.cursor.x, state.cursor.y);
  if (!target || target.team === unit.team) {
    state.forecast = null;
    return;
  }
  if (state.actionMode === 'ability') {
    const valid = state.abilityOverlay?.validTargets?.some((vt) => vt.x === target.x && vt.y === target.y);
    state.forecast = valid ? buildCombatForecast(state, unit, target, { mode: 'ability' }) : null;
  } else {
    const valid = state.attackOverlay?.targets?.some((t) => t.id === target.id);
    state.forecast = valid ? buildCombatForecast(state, unit, target, { mode: 'attack' }) : null;
  }
}

export function selectNextActiveUnit(state) {
  let guard = 0;
  while (guard < 40) {
    guard += 1;
    const outcome = evaluateBattleOutcome(state);
    state.outcome = outcome;
    if (outcome.status !== 'ongoing') {
      state.score = computeBattleScore(state, outcome.status);
      state.activeUnitId = null;
      state.selectedUnitId = null;
      refreshSelectionOverlays(state);
      return null;
    }

    advanceRoundIfNeeded(state);
    const outcomeAfterRound = evaluateBattleOutcome(state);
    state.outcome = outcomeAfterRound;
    if (outcomeAfterRound.status !== 'ongoing') {
      state.score = computeBattleScore(state, outcomeAfterRound.status);
      state.activeUnitId = null;
      state.selectedUnitId = null;
      refreshSelectionOverlays(state);
      return null;
    }

    const active = getActiveUnit(state);
    if (!active) return null;
    const startRes = startUnitActivation(state, active);
    if (startRes.skipped) continue;

    state.activeUnitId = active.id;
    state.selectedUnitId = active.id;
    state.actionMode = 'move_or_attack';
    state.cursor = { x: active.x, y: active.y };
    refreshSelectionOverlays(state);
    return active;
  }
  return null;
}

export function moveUnitTo(state, unit, tx, ty) {
  if (!unit || !unit.alive || unit.moved) return false;
  const moveInfo = computeMoveRange(state, unit);
  if (!moveInfo.reachable.has(keyOf(tx, ty))) return false;
  const prevLit = isTileLit(state.lightField, unit.x, unit.y);
  unit.facing = tx >= unit.x ? 1 : -1;
  unit.x = tx;
  unit.y = ty;
  unit.moved = true;

  // Check if shadow unit stepped from dark into light
  const nowLit = isTileLit(state.lightField, unit.x, unit.y);
  if (unit.team === 'enemy' && !prevLit && nowLit) {
    unit.statuses.revealed = Math.max(unit.statuses.revealed, 1);
    unit.wasHidden = false;
    state.callout = {
      text: 'REVEALED IN LANTERN LIGHT +2 DAMAGE',
      subtext: `${unit.name} stepped into the lit zone`,
      x: unit.x,
      y: unit.y,
      ttl: 3.2,
    };
  }
  refreshLightAndReveals(state, true);
  refreshSelectionOverlays(state);
  return true;
}

export function performPlayerAction(state, tx, ty) {
  const unit = state.units.find((u) => u.id === state.selectedUnitId && u.alive);
  if (!unit || unit.team !== 'player' || unit.acted) return { kind: 'none' };

  // Ability mode
  if (state.actionMode === 'ability' && state.abilityOverlay) {
    const match = state.abilityOverlay.validTargets.find((vt) => vt.x === tx && vt.y === ty);
    if (match) {
      const res = resolveAbility(state, unit, match);
      state.stats.activations += 1;
      finishUnitActivation(state, unit);
      selectNextActiveUnit(state);
      return { kind: 'ability', res };
    }
    return { kind: 'invalid' };
  }

  // Attack enemy on tile
  const target = state.attackOverlay?.targets?.find((t) => t.x === tx && t.y === ty);
  if (target) {
    const res = resolveAttack(state, unit, target, { mode: 'attack' });
    state.stats.activations += 1;
    finishUnitActivation(state, unit);
    selectNextActiveUnit(state);
    return { kind: 'attack', res };
  }

  // Ignite oil barrel on tile
  const barrel = state.attackOverlay?.barrels?.find((b) => b.x === tx && b.y === ty);
  if (barrel) {
    const res = igniteOilBarrel(state, tx, ty, unit.name);
    state.stats.activations += 1;
    finishUnitActivation(state, unit);
    selectNextActiveUnit(state);
    return { kind: 'barrel', res };
  }

  // Move to reachable tile
  if (!unit.moved && state.moveRange?.reachable?.has(keyOf(tx, ty))) {
    moveUnitTo(state, unit, tx, ty);
    return { kind: 'move' };
  }

  return { kind: 'none' };
}

export function endCurrentActivation(state) {
  const unit = state.units.find((u) => u.id === state.activeUnitId && u.alive);
  if (!unit) return false;
  state.stats.activations += 1;
  finishUnitActivation(state, unit);
  selectNextActiveUnit(state);
  return true;
}

export function stepAIActivation(state) {
  const unit = state.units.find((u) => u.id === state.activeUnitId && u.alive);
  if (!unit || state.outcome.status !== 'ongoing') return null;

  const decision = chooseTacticalAction(state, unit);
  if (decision.moveTo && (decision.moveTo.x !== unit.x || decision.moveTo.y !== unit.y)) {
    moveUnitTo(state, unit, decision.moveTo.x, decision.moveTo.y);
  }

  let actionResult = null;
  if (decision.action.kind === 'attack') {
    const target = state.units.find((u) => u.id === decision.action.targetId && u.alive);
    if (target) actionResult = resolveAttack(state, unit, target, { mode: 'attack' });
  } else if (decision.action.kind === 'barrel') {
    actionResult = igniteOilBarrel(state, decision.action.x, decision.action.y, unit.name);
  } else if (decision.action.kind === 'ability') {
    actionResult = resolveAbility(state, unit, decision.action.targetInfo);
  }

  state.stats.activations += 1;
  finishUnitActivation(state, unit);
  selectNextActiveUnit(state);
  return { unitId: unit.id, decision, actionResult };
}

export function recordCampaignOutcome(progress, state) {
  if (state.outcome.status !== 'victory') return progress;
  const enc = state.encounter;
  const prevBest = progress.clearedEncounters[enc.id] || 0;
  progress.clearedEncounters[enc.id] = Math.max(prevBest, state.score);
  progress.clearedMaps[enc.mapId] = Math.max(progress.clearedMaps[enc.mapId] || 0, state.score);
  if (enc.index >= progress.unlockedEncounterIndex) {
    progress.unlockedEncounterIndex = Math.min(ENCOUNTERS.length, enc.index + 1);
  }
  saveCampaignProgress(progress);
  return progress;
}

export function getObjectiveProgressText(state) {
  const enc = state.encounter;
  if (enc.objectiveType === 'defeat_all') {
    return `${enc.objectiveLabel} ${state.stats.enemiesDefeated}/${state.totalEnemiesInitial}`;
  }
  if (enc.objectiveType === 'survive_rounds') {
    const target = enc.targetRounds || 6;
    return `${enc.objectiveLabel} (${Math.min(state.round, target)}/${target})`;
  }
  if (enc.objectiveType === 'reach_shrine') {
    return `${enc.objectiveLabel} (R${state.round})`;
  }
  if (enc.objectiveType === 'protect_keeper') {
    return `${enc.objectiveLabel} ${state.stats.enemiesDefeated}/${state.totalEnemiesInitial}`;
  }
  return enc.objectiveLabel;
}
