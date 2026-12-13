// Initiative turn-order queue, per-activation status ticks, round transitions,
// fuel drain, shrine healing, and map victory/defeat evaluation.

import { isTileLit, refreshLightAndReveals } from './light-field.js';

export function compareInitiative(a, b) {
  if (b.speed !== a.speed) return b.speed - a.speed;
  if (a.team !== b.team) return a.team === 'player' ? -1 : 1;
  return a.id.localeCompare(b.id);
}

export function getTurnOrderQueue(state, count = 8) {
  const alive = state.units.filter((u) => u.alive);
  if (alive.length === 0) return [];
  const pendingCurrent = alive.filter((u) => !u.acted).sort(compareInitiative);
  const fullNext = [...alive].sort(compareInitiative);
  const queue = [];

  for (const u of pendingCurrent) {
    queue.push({ unit: u, roundOffset: 0 });
    if (queue.length >= count) return queue;
  }
  let offset = 1;
  while (queue.length < count) {
    for (const u of fullNext) {
      queue.push({ unit: u, roundOffset: offset });
      if (queue.length >= count) return queue;
    }
    offset += 1;
  }
  return queue;
}

export function getActiveUnit(state) {
  const alive = state.units.filter((u) => u.alive && !u.acted).sort(compareInitiative);
  return alive[0] || null;
}

export function startUnitActivation(state, unit) {
  if (!unit || !unit.alive) return { skipped: true };

  // Burning tick at activation start
  if (unit.statuses.burning > 0) {
    const burnDmg = 2 + (unit.statuses.oiled > 0 ? 1 : 0);
    unit.hp = Math.max(0, unit.hp - burnDmg);
    unit.statuses.burning = Math.max(0, unit.statuses.burning - 1);
    state.fx.push({ kind: 'hit', x: unit.x, y: unit.y, text: `-${burnDmg} BURN`, color: '#ff9642', ttl: 0.8, maxTtl: 0.8 });
    state.log.unshift(`${unit.name} suffered ${burnDmg} burn damage.`);
    if (unit.hp <= 0) {
      unit.alive = false;
      if (unit.team === 'enemy') state.stats.enemiesDefeated += 1;
      else state.stats.alliesLost += 1;
      return { skipped: true, diedToBurn: true };
    }
  }

  // Stunned skips activation
  if (unit.statuses.stunned > 0) {
    unit.statuses.stunned = Math.max(0, unit.statuses.stunned - 1);
    unit.acted = true;
    unit.moved = true;
    state.log.unshift(`${unit.name} is stunned and loses its activation.`);
    return { skipped: true, stunned: true };
  }

  return { skipped: false };
}

export function finishUnitActivation(state, unit) {
  if (!unit) return;
  unit.acted = true;
  unit.moved = true;

  // Shrine heals +3 HP if ending activation on a lit shrine
  const tile = state.grid.tiles[unit.y]?.[unit.x];
  if (unit.alive && tile?.terrain === 'shrine' && isTileLit(state.lightField, unit.x, unit.y)) {
    const heal = Math.min(3, unit.maxHp - unit.hp);
    if (heal > 0) {
      unit.hp += heal;
      state.fx.push({ kind: 'heal', x: unit.x, y: unit.y, text: `+${heal} SHRINE`, color: '#7ce2a7', ttl: 0.85, maxTtl: 0.85 });
      state.log.unshift(`${unit.name} restored +${heal} HP at the lit shrine.`);
    }
  }
}

export function advanceRoundIfNeeded(state) {
  const remaining = state.units.some((u) => u.alive && !u.acted);
  if (remaining) return false;

  state.round += 1;

  // Tick ignited barrels
  for (const row of state.grid.tiles) {
    for (const tile of row) {
      if (tile.ignitedRounds > 0) {
        tile.ignitedRounds = Math.max(0, tile.ignitedRounds - 1);
      }
    }
  }

  // Reset activation flags, drain lantern fuel, tick timed buffs/statuses
  for (const u of state.units) {
    if (!u.alive) continue;
    u.acted = false;
    u.moved = false;
    if (u.cooldown > 0) u.cooldown -= 1;
    if (u.flareRounds > 0) u.flareRounds -= 1;
    if (u.mirrorRayRounds > 0) {
      u.mirrorRayRounds -= 1;
      if (u.mirrorRayRounds === 0) u.mirrorRayDir = null;
    }
    if (u.statuses.revealed > 0) u.statuses.revealed -= 1;
    if (u.statuses.oiled > 0) u.statuses.oiled -= 1;
    if (u.team === 'player' && u.maxFuel > 0 && u.fuel > 0) {
      u.fuel = Math.max(0, u.fuel - 1);
    }
  }

  refreshLightAndReveals(state, false);
  state.log.unshift(`--- Round ${state.round} begins ---`);
  return true;
}

export function evaluateBattleOutcome(state) {
  const playersAlive = state.units.filter((u) => u.alive && u.team === 'player');
  const enemiesAlive = state.units.filter((u) => u.alive && u.team === 'enemy');
  const enc = state.encounter;

  if (playersAlive.length === 0) {
    return { status: 'defeat', reason: 'All Lantern Guard units fell.' };
  }

  if (enc.objectiveType === 'protect_keeper') {
    const keeperAlive = playersAlive.some((u) => u.typeId === 'keeper');
    if (!keeperAlive) {
      return { status: 'defeat', reason: 'The Lantern Keeper was lost.' };
    }
  }

  if (enemiesAlive.length === 0) {
    return { status: 'victory', reason: 'Shadow force banished from the grid!' };
  }

  if (enc.objectiveType === 'reach_shrine') {
    const onLitShrine = playersAlive.some((u) => {
      const tile = state.grid.tiles[u.y]?.[u.x];
      return tile?.terrain === 'shrine' && isTileLit(state.lightField, u.x, u.y);
    });
    if (onLitShrine && state.round >= 2) {
      return { status: 'victory', reason: 'Shrine rekindled in lantern light!' };
    }
  }

  if (enc.objectiveType === 'survive_rounds') {
    const target = enc.targetRounds || 6;
    if (state.round > target) {
      return { status: 'victory', reason: `Survived ${target} rounds against the dark!` };
    }
  }

  if (state.round > (enc.roundLimit || 16)) {
    return { status: 'defeat', reason: 'Lantern oil exhausted before objective was met.' };
  }

  return { status: 'ongoing', reason: '' };
}

export function computeBattleScore(state, outcome) {
  const survived = state.units.filter((u) => u.alive && u.team === 'player').length;
  const speedBonus = Math.max(0, (12 - state.round) * 45);
  const victoryBase = outcome === 'victory' ? 500 : 100;
  return victoryBase + survived * 120 + state.stats.enemiesDefeated * 65 + speedBonus - state.stats.alliesLost * 80;
}
