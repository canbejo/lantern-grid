// Dijkstra movement flood-fill (lit=1 move, dark=2 move, water=+1) and attack/ability range queries.

import { getUnitDef } from './unit-catalog.js';
import { hasLineOfSight, isTileLit, isUnitHidden } from './light-field.js';

const CARDINAL_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function keyOf(x, y) {
  return `${x},${y}`;
}

export function getUnitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function getTileMoveCost(state, unit, x, y) {
  const tile = state.grid.tiles[y]?.[x];
  if (!tile || tile.terrain === 'wall') return Infinity;
  // Causal mechanic: Lit tiles cost 1 move; dark tiles cost 2 move.
  const lit = isTileLit(state.lightField, x, y);
  let cost = lit ? 1 : 2;
  if (tile.terrain === 'water') cost += 1;
  return cost;
}

export function computeMoveRange(state, unit) {
  const { width, height } = state.grid;
  const dist = new Map();
  const prev = new Map();
  const startKey = keyOf(unit.x, unit.y);
  dist.set(startKey, 0);

  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  const reachable = new Map();

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const curKey = keyOf(cur.x, cur.y);
    if (cur.cost > (dist.get(curKey) ?? Infinity)) continue;

    for (const [dx, dy] of CARDINAL_DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const tile = state.grid.tiles[ny][nx];
      if (tile.terrain === 'wall') continue;

      const occupant = getUnitAt(state, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;

      const stepCost = getTileMoveCost(state, unit, nx, ny);
      const nextCost = cur.cost + stepCost;
      if (nextCost > unit.move) continue;

      const nKey = keyOf(nx, ny);
      if (nextCost < (dist.get(nKey) ?? Infinity)) {
        dist.set(nKey, nextCost);
        prev.set(nKey, { x: cur.x, y: cur.y });
        queue.push({ x: nx, y: ny, cost: nextCost });
        if (!occupant) {
          reachable.set(nKey, { x: nx, y: ny, cost: nextCost });
        }
      }
    }
  }

  function getPath(tx, ty) {
    const path = [{ x: tx, y: ty }];
    let curKey = keyOf(tx, ty);
    while (prev.has(curKey)) {
      const p = prev.get(curKey);
      path.unshift(p);
      curKey = keyOf(p.x, p.y);
    }
    return path;
  }

  return { reachable, dist, getPath };
}

export function getUnitAttackBounds(state, unit, fromX = unit.x, fromY = unit.y) {
  const tile = state.grid.tiles[fromY]?.[fromX];
  const highBonus = tile?.terrain === 'high' ? 1 : 0;
  return {
    minRange: unit.minRange,
    maxRange: unit.maxRange + highBonus,
  };
}

export function computeAttackOverlay(state, unit, fromX = unit.x, fromY = unit.y) {
  const { width, height } = state.grid;
  const { minRange, maxRange } = getUnitAttackBounds(state, unit, fromX, fromY);
  const tiles = [];
  const targets = [];
  const barrels = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dist = Math.abs(x - fromX) + Math.abs(y - fromY);
      if (dist < minRange || dist > maxRange) continue;
      // Spear Warden attacks along cardinal lines when at range 2
      if (unit.typeId === 'warden' && dist === 2 && x !== fromX && y !== fromY) continue;
      const tile = state.grid.tiles[y][x];
      if (tile.terrain === 'wall') continue;
      if (dist > 1 && !hasLineOfSight(state.grid, fromX, fromY, x, y)) continue;

      tiles.push({ x, y });
      const occupant = getUnitAt(state, x, y);
      if (occupant && occupant.team !== unit.team) {
        if (unit.team === 'player' && isUnitHidden(state, occupant)) continue;
        targets.push(occupant);
      } else if (tile.terrain === 'barrel' && tile.barrelIntact && tile.ignitedRounds === 0) {
        barrels.push({ x, y });
      }
    }
  }

  return { tiles, targets, barrels };
}

export function computeAbilityTargets(state, unit, fromX = unit.x, fromY = unit.y) {
  const def = getUnitDef(unit.typeId);
  const ab = def.ability;
  if (unit.cooldown > 0) return { tiles: [], validTargets: [], ability: ab };
  const { width, height } = state.grid;
  const tiles = [];
  const validTargets = [];

  if (ab.kind === 'self_aoe' || ab.kind === 'heal_stun_ring') {
    const radius = ab.radius || 2;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (Math.abs(x - fromX) + Math.abs(y - fromY) <= radius && state.grid.tiles[y][x].terrain !== 'wall') {
          tiles.push({ x, y });
        }
      }
    }
    validTargets.push({ x: fromX, y: fromY, kind: 'self' });
    return { tiles, validTargets, ability: ab };
  }

  if (ab.kind === 'line2' || ab.kind === 'mirror_beam') {
    const maxLen = ab.kind === 'line2' ? 2 : 4;
    if (ab.kind === 'mirror_beam' && unit.team === 'player' && !isTileLit(state.lightField, fromX, fromY)) {
      return { tiles: [], validTargets: [], ability: ab, blockedReason: 'Stand in light to reflect beam' };
    }
    for (const [dx, dy] of CARDINAL_DIRS) {
      const ray = [];
      for (let step = 1; step <= maxLen; step++) {
        const nx = fromX + dx * step;
        const ny = fromY + dy * step;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) break;
        if (state.grid.tiles[ny][nx].terrain === 'wall') break;
        ray.push({ x: nx, y: ny });
        tiles.push({ x: nx, y: ny });
      }
      if (ray.length > 0) {
        for (const cell of ray) {
          validTargets.push({ x: cell.x, y: cell.y, dir: [dx, dy], ray });
        }
      }
    }
    return { tiles, validTargets, ability: ab };
  }

  if (ab.kind === 'ranged_reveal') {
    const tileHigh = state.grid.tiles[fromY]?.[fromX]?.terrain === 'high' ? 1 : 0;
    const maxR = 4 + tileHigh;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dist = Math.abs(x - fromX) + Math.abs(y - fromY);
        if (dist < 2 || dist > maxR) continue;
        const tile = state.grid.tiles[y][x];
        if (tile.terrain === 'wall') continue;
        if (!hasLineOfSight(state.grid, fromX, fromY, x, y)) continue;
        tiles.push({ x, y });
        const occ = getUnitAt(state, x, y);
        if (occ && occ.team !== unit.team) validTargets.push({ x, y, unit: occ });
        else if (tile.terrain === 'barrel' && tile.barrelIntact) validTargets.push({ x, y, barrel: true });
      }
    }
    return { tiles, validTargets, ability: ab };
  }

  if (ab.kind === 'support_or_oil') {
    for (const [dx, dy] of CARDINAL_DIRS) {
      const nx = fromX + dx;
      const ny = fromY + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const tile = state.grid.tiles[ny][nx];
      if (tile.terrain === 'wall') continue;
      tiles.push({ x: nx, y: ny });
      const occ = getUnitAt(state, nx, ny);
      if (occ && occ.team === unit.team && unit.team === 'player') {
        validTargets.push({ x: nx, y: ny, ally: occ });
      } else if (occ && occ.team !== unit.team) {
        validTargets.push({ x: nx, y: ny, enemy: occ });
      } else if (tile.terrain === 'barrel' && tile.barrelIntact) {
        validTargets.push({ x: nx, y: ny, barrel: true });
      }
    }
    return { tiles, validTargets, ability: ab };
  }

  return { tiles, validTargets, ability: ab };
}
