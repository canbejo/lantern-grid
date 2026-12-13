// Tactical AI for Shadow Force (and optional autonomous Lantern Guard in headless simulation).
// Shadow AI seeks darkness, hunts Lantern Keepers & Oil Runners, uses abilities, and avoids
// suiciding into lit tiles unless the tactical payoff (kill or high-value strike) justifies it.

import { isTileLit } from './light-field.js';
import { computeAbilityTargets, computeAttackOverlay, computeMoveRange, getUnitAt } from './pathfinding.js';
import { buildCombatForecast } from './combat.js';

function countHostilesThreateningTile(state, unit, tx, ty) {
  let threats = 0;
  for (const other of state.units) {
    if (!other.alive || other.team === unit.team) continue;
    const dist = Math.abs(other.x - tx) + Math.abs(other.y - ty);
    if (dist <= other.maxRange + 2) threats += 1;
  }
  return threats;
}

function targetPriority(unit, target) {
  if (unit.team === 'enemy') {
    if (target.typeId === 'keeper') return 14;
    if (target.typeId === 'runner') return 11;
    if (target.typeId === 'monk') return 9;
    return 6;
  }
  if (target.typeId === 'keeper') return 11;
  if (target.typeId === 'monk') return 9;
  return 7;
}

export function chooseTacticalAction(state, unit) {
  const moveInfo = computeMoveRange(state, unit);
  const candidatePositions = [{ x: unit.x, y: unit.y, cost: 0 }];
  for (const cell of moveInfo.reachable.values()) {
    candidatePositions.push(cell);
  }

  const foes = state.units.filter((u) => u.alive && u.team !== unit.team);
  if (foes.length === 0) {
    return { moveTo: { x: unit.x, y: unit.y }, action: { kind: 'wait' } };
  }

  let best = null;

  for (const pos of candidatePositions) {
    const lit = isTileLit(state.lightField, pos.x, pos.y);
    const tile = state.grid.tiles[pos.y][pos.x];
    const threats = countHostilesThreateningTile(state, unit, pos.x, pos.y);

    // Base positional value
    let posScore = 0;
    if (unit.team === 'enemy') {
      // Shadow AI prefers darkness and avoids exposing itself to multiple lit foes
      posScore += lit ? -11 - threats * 5 : 9;
      if (tile.terrain === 'high') posScore += 4;
    } else {
      // Player AI (used in headless sim) values light, shrines, and high ground
      posScore += lit ? 8 : -5;
      if (tile.terrain === 'high') posScore += 5;
      if (tile.terrain === 'shrine' && lit) posScore += 9;
    }

    // Proximity to nearest high-priority foe
    let minDist = Infinity;
    for (const f of foes) {
      const d = Math.abs(f.x - pos.x) + Math.abs(f.y - pos.y);
      if (d < minDist) minDist = d;
    }
    const idealDist = unit.maxRange >= 3 ? 3 : 1;
    posScore -= Math.abs(minDist - idealDist) * 2.2;

    // Option A: Wait at this position
    const waitScore = posScore - 4 + (state.rng.next() * 0.5);
    if (!best || waitScore > best.score) {
      best = { score: waitScore, moveTo: { x: pos.x, y: pos.y }, action: { kind: 'wait' } };
    }

    // Option B: Standard attacks from this position
    const attackOverlay = computeAttackOverlay(state, unit, pos.x, pos.y);
    for (const target of attackOverlay.targets) {
      const fc = buildCombatForecast(state, unit, target, { mode: 'attack', fromX: pos.x, fromY: pos.y });
      let score = posScore;
      score += (fc.damage * fc.hit) / 38;
      score += targetPriority(unit, target);
      if (fc.lethal) score += 26;
      if (fc.canCounter) score -= (fc.counterDamage * fc.counterHit) / 55;
      if (unit.team === 'enemy' && lit && !fc.lethal && target.typeId !== 'keeper') {
        // No suicide into light without strong payoff
        score -= 14 + threats * 4;
      }
      score += state.rng.next() * 0.6;
      if (!best || score > best.score) {
        best = { score, moveTo: { x: pos.x, y: pos.y }, action: { kind: 'attack', targetId: target.id } };
      }
    }

    // Option B2: Ignite oil barrel (player AI only if enemies near barrel)
    if (unit.team === 'player') {
      for (const b of attackOverlay.barrels) {
        const foesNear = foes.filter((f) => Math.abs(f.x - b.x) <= 1 && Math.abs(f.y - b.y) <= 1).length;
        if (foesNear > 0) {
          const score = posScore + 18 * foesNear + 8;
          if (!best || score > best.score) {
            best = { score, moveTo: { x: pos.x, y: pos.y }, action: { kind: 'barrel', x: b.x, y: b.y } };
          }
        }
      }
    }

    // Option C: Ability usage from this position
    if (unit.cooldown === 0) {
      const abInfo = computeAbilityTargets(state, unit, pos.x, pos.y);
      if (abInfo.validTargets.length > 0) {
        const ab = abInfo.ability;
        if (ab.kind === 'self_aoe') {
          const nearFoes = foes.filter((f) => Math.abs(f.x - pos.x) + Math.abs(f.y - pos.y) <= (unit.team === 'player' ? 3 : 2));
          if (nearFoes.length > 0) {
            const score = posScore + nearFoes.length * 14 + 6;
            if (!best || score > best.score) {
              best = { score, moveTo: { x: pos.x, y: pos.y }, action: { kind: 'ability', targetInfo: { x: pos.x, y: pos.y } } };
            }
          }
        } else if (ab.kind === 'heal_stun_ring') {
          const hurtAllies = state.units.filter(
            (a) => a.alive && a.team === unit.team && a.hp < a.maxHp - 2 && Math.abs(a.x - pos.x) + Math.abs(a.y - pos.y) <= 2,
          );
          const nearFoes = foes.filter((f) => Math.abs(f.x - pos.x) + Math.abs(f.y - pos.y) <= 2);
          if (hurtAllies.length > 0 || nearFoes.length > 0) {
            const score = posScore + hurtAllies.length * 12 + nearFoes.length * 13;
            if (!best || score > best.score) {
              best = { score, moveTo: { x: pos.x, y: pos.y }, action: { kind: 'ability', targetInfo: { x: pos.x, y: pos.y } } };
            }
          }
        } else if (ab.kind === 'line2' || ab.kind === 'mirror_beam') {
          const seenDirs = new Set();
          for (const vt of abInfo.validTargets) {
            const dk = `${vt.dir[0]},${vt.dir[1]}`;
            if (seenDirs.has(dk)) continue;
            seenDirs.add(dk);
            const hitFoes = vt.ray
              .map((c) => getUnitAt(state, c.x, c.y))
              .filter((u) => u && u.team !== unit.team);
            if (hitFoes.length > 0) {
              const score = posScore + hitFoes.length * 16 + (hitFoes.length >= 2 ? 12 : 4);
              if (!best || score > best.score) {
                best = { score, moveTo: { x: pos.x, y: pos.y }, action: { kind: 'ability', targetInfo: vt } };
              }
            }
          }
        } else if (ab.kind === 'support_or_oil') {
          for (const vt of abInfo.validTargets) {
            if (vt.ally && vt.ally.maxFuel > 0 && vt.ally.fuel <= 3) {
              const score = posScore + 24;
              if (!best || score > best.score) {
                best = { score, moveTo: { x: pos.x, y: pos.y }, action: { kind: 'ability', targetInfo: vt } };
              }
            } else if (vt.enemy) {
              const score = posScore + 15 + targetPriority(unit, vt.enemy);
              if (!best || score > best.score) {
                best = { score, moveTo: { x: pos.x, y: pos.y }, action: { kind: 'ability', targetInfo: vt } };
              }
            }
          }
        } else if (ab.kind === 'ranged_reveal') {
          for (const vt of abInfo.validTargets) {
            if (vt.unit) {
              const score = posScore + 17 + targetPriority(unit, vt.unit);
              if (!best || score > best.score) {
                best = { score, moveTo: { x: pos.x, y: pos.y }, action: { kind: 'ability', targetInfo: vt } };
              }
            }
          }
        }
      }
    }
  }

  return best || { moveTo: { x: unit.x, y: unit.y }, action: { kind: 'wait' } };
}
