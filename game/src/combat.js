// Combat forecast calculations, light/dark modifiers, counterattacks, abilities, and barrel ignitions.

import { getUnitDef } from './unit-catalog.js';
import { isTileLit, refreshLightAndReveals } from './light-field.js';
import { getUnitAt, getUnitAttackBounds } from './pathfinding.js';

export function buildCombatForecast(state, attacker, defender, { mode = 'attack', fromX = attacker.x, fromY = attacker.y } = {}) {
  const attackerLit = isTileLit(state.lightField, fromX, fromY);
  const defenderLit = isTileLit(state.lightField, defender.x, defender.y);
  const attackerTile = state.grid.tiles[fromY][fromX];
  const defenderTile = state.grid.tiles[defender.y][defender.x];

  let damage = attacker.atk;
  let hit = 86;
  const modifiers = [];
  let lightDelta = 0;
  let revealedDelta = 0;
  let terrainDelta = 0;
  let abilityDelta = 0;

  if (mode === 'ability') {
    const ab = getUnitDef(attacker.typeId).ability;
    if (ab.id === 'skewer') {
      damage += 2;
      abilityDelta += 2;
      modifiers.push({ label: 'SKEWER LINE', delta: '+2 DMG', tone: 'gold' });
    } else if (ab.id === 'guiding_shot') {
      hit += 12;
      modifiers.push({ label: 'GUIDING SHOT', delta: '+12% HIT', tone: 'gold' });
    } else if (ab.id === 'reflect_beam') {
      damage += 1;
      abilityDelta += 1;
      hit = 96;
      modifiers.push({ label: 'LIGHT BEAM', delta: '+1 DMG', tone: 'gold' });
    }
  }

  // Causal chain step 3: Attacks from light hit harder; shadow units strike from dark!
  if (attacker.team === 'player') {
    if (attackerLit) {
      damage += 2;
      lightDelta += 2;
      hit += 6;
      modifiers.push({ label: 'LANTERN LIGHT', delta: '+2 DMG', tone: 'amber' });
    } else {
      hit -= 8;
      modifiers.push({ label: 'IN DARKNESS', delta: '-8% HIT', tone: 'teal' });
    }
    if (defender.statuses.revealed > 0) {
      damage += 2;
      revealedDelta += 2;
      modifiers.push({ label: 'REVEALED', delta: '+2 DMG', tone: 'amber' });
    }
    if (attacker.needsLight && !defenderLit && mode === 'attack') {
      const before = damage;
      damage = Math.max(1, damage - 2);
      lightDelta += damage - before;
      hit -= 18;
      modifiers.push({ label: 'UNLIT TARGET', delta: '-2 DMG', tone: 'coral' });
    }
  } else {
    if (!attackerLit) {
      damage += 2;
      lightDelta += 2;
      hit += 10;
      modifiers.push({ label: 'SHADOW AMBUSH', delta: '+2 DMG', tone: 'coral' });
    } else {
      const before = damage;
      damage = Math.max(1, damage - 1);
      lightDelta += damage - before;
      hit -= 8;
      modifiers.push({ label: 'BLINDED IN LIGHT', delta: '-1 DMG', tone: 'amber' });
    }
    if (attacker.typeId === 'runner') {
      modifiers.push({ label: 'WICK SIPHON', delta: '-2 FUEL', tone: 'coral' });
    }
  }

  if (defender.statuses.oiled > 0 && attacker.team === 'player') {
    damage += 1;
    terrainDelta += 1;
    modifiers.push({ label: 'OILED', delta: '+1 DMG', tone: 'amber' });
  }

  if (attackerTile.terrain === 'high' && defenderTile.terrain !== 'high') {
    damage += 1;
    terrainDelta += 1;
    hit += 8;
    modifiers.push({ label: 'HIGH GROUND', delta: '+1 DMG', tone: 'gold' });
  }

  if (defender.team === 'enemy' && !defenderLit && defender.statuses.revealed === 0) {
    hit -= 12;
    modifiers.push({ label: 'DARK SHROUD', delta: '-12% HIT', tone: 'teal' });
  }

  hit = Math.max(45, Math.min(98, hit));
  const clampedDamage = Math.max(1, damage);
  const clampAdj = clampedDamage - damage;
  damage = clampedDamage;

  const terrainLabel = attackerTile.terrain === 'high' && defenderTile.terrain !== 'high'
    ? 'Terrain (High Ground)'
    : defender.statuses.oiled > 0 && attacker.team === 'player'
      ? 'Terrain / Oiled'
      : abilityDelta !== 0
        ? 'Ability / Terrain'
        : 'Terrain (Level)';

  const breakdown = [
    { label: 'Base ATK', value: attacker.atk, isBase: true, tone: 'neutral' },
    {
      label: attacker.team === 'player' ? 'Light Bonus' : 'Dark Ambush',
      value: lightDelta,
      tone: lightDelta > 0 ? 'amber' : lightDelta < 0 ? 'coral' : 'neutral',
    },
    {
      label: 'Revealed Bonus',
      value: revealedDelta,
      tone: revealedDelta > 0 ? 'amber' : 'neutral',
    },
    {
      label: terrainLabel,
      value: terrainDelta + abilityDelta + clampAdj,
      tone: (terrainDelta + abilityDelta) > 0 ? 'gold' : 'neutral',
    },
  ];

  // Counterattack check
  const dist = Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY);
  const defBounds = getUnitAttackBounds(state, defender);
  const canCounter =
    defender.hp - damage > 0 &&
    defender.statuses.stunned === 0 &&
    dist >= defBounds.minRange &&
    dist <= defBounds.maxRange &&
    mode !== 'ability';

  let counterDamage = 0;
  let counterHit = 0;
  if (canCounter) {
    counterDamage = Math.max(1, Math.round(defender.atk * 0.7));
    if (defender.team === 'enemy' && !defenderLit) counterDamage += 1;
    if (defender.team === 'player' && defenderLit) counterDamage += 1;
    counterHit = Math.max(45, Math.min(90, 74 + (defenderTile.terrain === 'high' ? 8 : 0)));
  }

  return {
    attackerId: attacker.id,
    defenderId: defender.id,
    attackerName: attacker.name,
    defenderName: defender.name,
    attackerLit,
    defenderLit,
    damage,
    hit,
    expectedDefenderHp: Math.max(0, defender.hp - damage),
    lethal: defender.hp - damage <= 0,
    canCounter,
    counterDamage,
    counterHit,
    expectedAttackerHp: canCounter ? Math.max(0, attacker.hp - counterDamage) : attacker.hp,
    modifiers,
    breakdown,
    mode,
  };
}

export function igniteOilBarrel(state, bx, by, sourceName = 'Lantern') {
  const tile = state.grid.tiles[by]?.[bx];
  if (!tile || tile.terrain !== 'barrel' || !tile.barrelIntact) return null;
  tile.barrelIntact = false;
  tile.ignitedRounds = 2;

  const splashHits = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = bx + dx;
      const ny = by + dy;
      const unit = getUnitAt(state, nx, ny);
      if (unit) {
        const dmg = 3 + (unit.statuses.oiled > 0 ? 2 : 0);
        unit.hp = Math.max(0, unit.hp - dmg);
        unit.statuses.burning = Math.max(unit.statuses.burning, 2);
        if (unit.team === 'enemy') {
          unit.statuses.revealed = Math.max(unit.statuses.revealed, 2);
          unit.wasHidden = false;
        }
        if (unit.hp <= 0) unit.alive = false;
        splashHits.push({ unitId: unit.id, name: unit.name, damage: dmg, killed: !unit.alive });
      }
    }
  }

  refreshLightAndReveals(state, true);
  state.fx.push({ kind: 'barrel', x: bx, y: by, ttl: 0.9, maxTtl: 0.9 });
  state.log.unshift(`${sourceName} ignited oil barrel (${bx},${by}) — 3x3 light pool!`);
  state.stats.barrelsIgnited += 1;
  return { x: bx, y: by, splashHits };
}

export function resolveAttack(state, attacker, defender, { mode = 'attack' } = {}) {
  const forecast = buildCombatForecast(state, attacker, defender, { mode });
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  defender.facing = attacker.x >= defender.x ? 1 : -1;

  // Record telemetry for verification
  if (forecast.attackerLit) state.stats.lightAttacks += 1;
  else state.stats.darkAttacks += 1;

  const hitRoll = state.rng.chance(forecast.hit);
  let dealt = 0;
  let counterDealt = 0;

  if (hitRoll) {
    dealt = forecast.damage;
    defender.hp = Math.max(0, defender.hp - dealt);
    if (attacker.team === 'enemy' && attacker.typeId === 'runner' && defender.maxFuel > 0) {
      defender.fuel = Math.max(0, defender.fuel - 2);
    }
    if (defender.hp <= 0) {
      defender.alive = false;
      if (defender.team === 'enemy') state.stats.enemiesDefeated += 1;
      else state.stats.alliesLost += 1;
    }
    state.fx.push({
      kind: 'hit',
      fromX: attacker.x,
      fromY: attacker.y,
      x: defender.x,
      y: defender.y,
      text: `-${dealt}`,
      color: attacker.team === 'player' ? '#ffcf6e' : '#ff7b6b',
      ttl: 0.85,
      maxTtl: 0.85,
    });
    state.log.unshift(`${attacker.name} struck ${defender.name} for ${dealt} DMG${!defender.alive ? ' (KO)' : ''}.`);
  } else {
    state.fx.push({
      kind: 'miss',
      fromX: attacker.x,
      fromY: attacker.y,
      x: defender.x,
      y: defender.y,
      text: 'MISS',
      color: '#cfe3e8',
      ttl: 0.75,
      maxTtl: 0.75,
    });
    state.log.unshift(`${attacker.name} missed ${defender.name}.`);
  }

  // Counterattack
  if (defender.alive && forecast.canCounter) {
    const counterRoll = state.rng.chance(forecast.counterHit);
    if (counterRoll) {
      counterDealt = forecast.counterDamage;
      attacker.hp = Math.max(0, attacker.hp - counterDealt);
      if (attacker.hp <= 0) {
        attacker.alive = false;
        if (attacker.team === 'enemy') state.stats.enemiesDefeated += 1;
        else state.stats.alliesLost += 1;
      }
      state.fx.push({
        kind: 'hit',
        fromX: defender.x,
        fromY: defender.y,
        x: attacker.x,
        y: attacker.y,
        text: `-${counterDealt}`,
        color: '#f29a5e',
        ttl: 0.85,
        maxTtl: 0.85,
      });
      state.log.unshift(`${defender.name} countered for ${counterDealt} DMG.`);
    }
  }

  refreshLightAndReveals(state, false);
  return { forecast, hit: hitRoll, dealt, counterDealt };
}

export function resolveAbility(state, unit, targetInfo) {
  const def = getUnitDef(unit.typeId);
  const ab = def.ability;
  unit.cooldown = ab.cooldown;
  const unitLit = isTileLit(state.lightField, unit.x, unit.y);
  if (unitLit) state.stats.lightAttacks += 1;
  else state.stats.darkAttacks += 1;

  const affected = [];

  if (ab.id === 'flare') {
    if (unit.team === 'player') {
      unit.flareRounds = 2;
      refreshLightAndReveals(state, true);
      for (const foe of state.units) {
        if (!foe.alive || foe.team === unit.team) continue;
        if (Math.abs(foe.x - unit.x) + Math.abs(foe.y - unit.y) <= ab.radius) {
          const dmg = 3;
          foe.hp = Math.max(0, foe.hp - dmg);
          foe.statuses.burning = Math.max(foe.statuses.burning, 2);
          foe.statuses.revealed = Math.max(foe.statuses.revealed, 2);
          foe.wasHidden = false;
          if (foe.hp <= 0) {
            foe.alive = false;
            state.stats.enemiesDefeated += 1;
          }
          affected.push({ unitId: foe.id, dmg });
        }
      }
      state.fx.push({ kind: 'flare', x: unit.x, y: unit.y, ttl: 0.9, maxTtl: 0.9 });
      state.log.unshift(`${unit.name} triggered Solar Flare! Light radius expanded +2.`);
    } else {
      for (const foe of state.units) {
        if (!foe.alive || foe.team === unit.team) continue;
        if (Math.abs(foe.x - unit.x) + Math.abs(foe.y - unit.y) <= 2) {
          const dmg = 4;
          foe.hp = Math.max(0, foe.hp - dmg);
          if (foe.maxFuel > 0) foe.fuel = Math.max(0, foe.fuel - 2);
          if (foe.hp <= 0) {
            foe.alive = false;
            state.stats.alliesLost += 1;
          }
          affected.push({ unitId: foe.id, dmg });
        }
      }
      state.fx.push({ kind: 'flare', x: unit.x, y: unit.y, dark: true, ttl: 0.85, maxTtl: 0.85 });
      state.log.unshift(`${unit.name} unleashed Eclipse Pulse!`);
    }
    refreshLightAndReveals(state, false);
    return { ability: ab.id, affected };
  }

  if (ab.id === 'skewer') {
    const dir = targetInfo.dir || [Math.sign(targetInfo.x - unit.x), Math.sign(targetInfo.y - unit.y)];
    for (let step = 1; step <= 2; step++) {
      const nx = unit.x + dir[0] * step;
      const ny = unit.y + dir[1] * step;
      const tile = state.grid.tiles[ny]?.[nx];
      if (!tile || tile.terrain === 'wall') break;
      if (tile.terrain === 'barrel' && tile.barrelIntact) {
        igniteOilBarrel(state, nx, ny, unit.name);
        continue;
      }
      const foe = getUnitAt(state, nx, ny);
      if (foe && foe.team !== unit.team) {
        const res = resolveAttack(state, unit, foe, { mode: 'ability' });
        affected.push({ unitId: foe.id, dmg: res.dealt });
      }
    }
    return { ability: ab.id, affected };
  }

  if (ab.id === 'guiding_shot') {
    const tile = state.grid.tiles[targetInfo.y]?.[targetInfo.x];
    if (tile?.terrain === 'barrel' && tile.barrelIntact) {
      igniteOilBarrel(state, targetInfo.x, targetInfo.y, unit.name);
      return { ability: ab.id, affected: [{ barrel: true }] };
    }
    const foe = getUnitAt(state, targetInfo.x, targetInfo.y);
    if (foe && foe.team !== unit.team) {
      if (unit.team === 'player') {
        foe.statuses.revealed = Math.max(foe.statuses.revealed, 2);
        foe.statuses.burning = Math.max(foe.statuses.burning, 1);
        foe.wasHidden = false;
      }
      const res = resolveAttack(state, unit, foe, { mode: 'ability' });
      affected.push({ unitId: foe.id, dmg: res.dealt });
    }
    return { ability: ab.id, affected };
  }

  if (ab.id === 'refill') {
    const tile = state.grid.tiles[targetInfo.y]?.[targetInfo.x];
    if (tile?.terrain === 'barrel' && tile.barrelIntact) {
      igniteOilBarrel(state, targetInfo.x, targetInfo.y, unit.name);
      return { ability: ab.id, affected: [{ barrel: true }] };
    }
    const target = getUnitAt(state, targetInfo.x, targetInfo.y);
    if (target && target.team === unit.team && unit.team === 'player') {
      if (target.maxFuel > 0) target.fuel = target.maxFuel;
      target.statuses.oiled = 2;
      refreshLightAndReveals(state, true);
      state.fx.push({ kind: 'heal', x: target.x, y: target.y, text: 'FUEL 6/6', color: '#ffcf6e', ttl: 0.9, maxTtl: 0.9 });
      state.log.unshift(`${unit.name} refilled ${target.name}'s lantern (6/6 + Oiled)!`);
      affected.push({ unitId: target.id, refill: true });
    } else if (target && target.team !== unit.team) {
      target.statuses.oiled = 2;
      const res = resolveAttack(state, unit, target, { mode: 'ability' });
      affected.push({ unitId: target.id, dmg: res.dealt });
    }
    return { ability: ab.id, affected };
  }

  if (ab.id === 'toll') {
    for (const other of state.units) {
      if (!other.alive) continue;
      const dist = Math.abs(other.x - unit.x) + Math.abs(other.y - unit.y);
      if (dist > ab.radius) continue;
      if (other.team === unit.team) {
        const heal = unit.team === 'player' ? 4 : 3;
        const gained = Math.min(other.maxHp - other.hp, heal);
        other.hp += gained;
        if (gained > 0) {
          state.fx.push({ kind: 'heal', x: other.x, y: other.y, text: `+${gained}`, color: '#7ce2a7', ttl: 0.85, maxTtl: 0.85 });
        }
        affected.push({ unitId: other.id, heal: gained });
      } else {
        const canStun = unit.team === 'enemy' || isTileLit(state.lightField, other.x, other.y);
        if (canStun) {
          other.statuses.stunned = 1;
          const dmg = 2;
          other.hp = Math.max(0, other.hp - dmg);
          if (other.hp <= 0) {
            other.alive = false;
            if (other.team === 'enemy') state.stats.enemiesDefeated += 1;
            else state.stats.alliesLost += 1;
          }
          state.fx.push({ kind: 'hit', x: other.x, y: other.y, text: 'STUN', color: '#f5cf6e', ttl: 0.9, maxTtl: 0.9 });
          affected.push({ unitId: other.id, stunned: true, dmg });
        }
      }
    }
    state.fx.push({ kind: 'bell', x: unit.x, y: unit.y, ttl: 0.9, maxTtl: 0.9 });
    state.log.unshift(`${unit.name} sounded ${unit.team === 'player' ? ab.name : ab.shadowName}!`);
    return { ability: ab.id, affected };
  }

  if (ab.id === 'reflect_beam') {
    const dir = targetInfo.dir || [Math.sign(targetInfo.x - unit.x), Math.sign(targetInfo.y - unit.y)];
    if (unit.team === 'player') {
      unit.mirrorRayDir = dir;
      unit.mirrorRayRounds = 2;
      refreshLightAndReveals(state, true);
    }
    const maxLen = unit.team === 'player' ? 4 : 3;
    const beamCells = [];
    for (let step = 1; step <= maxLen; step++) {
      const nx = unit.x + dir[0] * step;
      const ny = unit.y + dir[1] * step;
      const tile = state.grid.tiles[ny]?.[nx];
      if (!tile || tile.terrain === 'wall') break;
      beamCells.push({ x: nx, y: ny });
      if (tile.terrain === 'barrel' && tile.barrelIntact) {
        igniteOilBarrel(state, nx, ny, unit.name);
      }
      const foe = getUnitAt(state, nx, ny);
      if (foe && foe.team !== unit.team) {
        if (unit.team === 'player') {
          foe.statuses.revealed = Math.max(foe.statuses.revealed, 2);
          foe.wasHidden = false;
        }
        const res = resolveAttack(state, unit, foe, { mode: 'ability' });
        affected.push({ unitId: foe.id, dmg: res.dealt });
      }
    }
    state.fx.push({ kind: 'beam', fromX: unit.x, fromY: unit.y, cells: beamCells, dark: unit.team === 'enemy', ttl: 0.9, maxTtl: 0.9 });
    state.log.unshift(`${unit.name} projected ${unit.team === 'player' ? 'Reflected Beam' : 'Refracted Shade'}!`);
    return { ability: ab.id, affected };
  }

  return { ability: ab.id, affected };
}
