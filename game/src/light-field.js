// Dynamic light field computation: lantern fuel radii, oil barrel burning pools,
// mirror light rays, wall shadow occlusion, and shadow-unit reveal transitions.

export function getEffectiveLightRadius(unit) {
  if (!unit || !unit.alive || unit.team !== 'player') return 0;
  let base = unit.lightRadius || 0;
  if (unit.maxFuel > 0) {
    if (unit.fuel <= 0) {
      base = 1; // Empty lantern shrinks light radius sharply
    } else if (unit.fuel <= 2) {
      base = Math.max(1, base - 1);
    }
  }
  if (unit.statuses.oiled > 0 && base > 0) base += 1;
  if (unit.flareRounds > 0) base += 2;
  return base;
}

export function hasLineOfSight(grid, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  let sx = x0 < x1 ? 1 : -1;
  let sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let cx = x0;
  let cy = y0;
  while (cx !== x1 || cy !== y1) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
    if (cx === x1 && cy === y1) return true;
    const tile = grid.tiles[cy]?.[cx];
    if (!tile || tile.terrain === 'wall') return false;
  }
  return true;
}

export function computeLightField(state) {
  const { grid, units } = state;
  const { width, height } = grid;
  const intensity = Array.from({ length: height }, () => Array(width).fill(0));
  const sources = [];

  // 1. Player units carrying lanterns or minor light
  for (const unit of units) {
    if (!unit.alive || unit.team !== 'player') continue;
    const radius = getEffectiveLightRadius(unit);
    if (radius <= 0) continue;
    sources.push({
      kind: unit.maxFuel > 0 ? 'lantern' : 'torch',
      x: unit.x,
      y: unit.y,
      radius,
      unitId: unit.id,
      fuel: unit.fuel,
      maxFuel: unit.maxFuel,
    });
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dist = Math.hypot(x - unit.x, y - unit.y);
        if (dist <= radius + 0.35 && hasLineOfSight(grid, unit.x, unit.y, x, y)) {
          const val = Math.max(0.28, 1 - dist / (radius + 1.1));
          if (val > intensity[y][x]) intensity[y][x] = val;
        }
      }
    }
  }

  // 2. Ignited oil barrels: 3x3 burning light pool (Chebyshev radius 1) for 2 rounds
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = grid.tiles[y][x];
      if (tile.ignitedRounds > 0) {
        sources.push({ kind: 'fire', x, y, radius: 1.6, rounds: tile.ignitedRounds });
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            if (grid.tiles[ny][nx].terrain === 'wall') continue;
            const val = dx === 0 && dy === 0 ? 1.0 : 0.72;
            if (val > intensity[ny][nx]) intensity[ny][nx] = val;
          }
        }
      }
    }
  }

  // 3. Active Mirror Scout reflected light rays (4-tile cardinal beam)
  for (const unit of units) {
    if (!unit.alive || unit.team !== 'player') continue;
    if (unit.mirrorRayRounds > 0 && unit.mirrorRayDir) {
      const [dx, dy] = unit.mirrorRayDir;
      sources.push({ kind: 'beam', x: unit.x, y: unit.y, dir: unit.mirrorRayDir, length: 4 });
      for (let step = 1; step <= 4; step++) {
        const nx = unit.x + dx * step;
        const ny = unit.y + dy * step;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) break;
        if (grid.tiles[ny][nx].terrain === 'wall') break;
        intensity[ny][nx] = Math.max(intensity[ny][nx], 0.88 - step * 0.1);
      }
    }
  }

  const lit = intensity.map((row) => row.map((v) => v >= 0.25));
  return { intensity, lit, sources };
}

export function isTileLit(lightField, x, y) {
  return Boolean(lightField?.lit?.[y]?.[x]);
}

export function isUnitHidden(state, unit) {
  if (!unit || !unit.alive || unit.team === 'player') return false;
  if (unit.statuses.revealed > 0 || unit.statuses.burning > 0) return false;
  if (isTileLit(state.lightField, unit.x, unit.y)) return false;
  // Adjacent player unit spots a shadow unit even in the dark
  for (const other of state.units) {
    if (other.alive && other.team === 'player') {
      const dist = Math.abs(other.x - unit.x) + Math.abs(other.y - unit.y);
      if (dist <= 1) return false;
    }
  }
  return true;
}

export function refreshLightAndReveals(state, triggerCallout = true) {
  state.lightField = computeLightField(state);
  const newlyRevealed = [];

  for (const unit of state.units) {
    if (!unit.alive || unit.team !== 'enemy') continue;
    const litNow = isTileLit(state.lightField, unit.x, unit.y);
    if (litNow && unit.wasHidden) {
      unit.wasHidden = false;
      unit.statuses.revealed = Math.max(unit.statuses.revealed, 1);
      newlyRevealed.push(unit);
    } else if (!litNow && unit.statuses.revealed === 0) {
      const adjPlayer = state.units.some(
        (p) => p.alive && p.team === 'player' && Math.abs(p.x - unit.x) + Math.abs(p.y - unit.y) <= 1,
      );
      unit.wasHidden = !adjPlayer;
    }
  }

  if (triggerCallout && newlyRevealed.length > 0) {
    const first = newlyRevealed[0];
    state.callout = {
      text: 'REVEALED IN LANTERN LIGHT +2 DAMAGE',
      subtext: `${first.name} exposed from the dark`,
      x: first.x,
      y: first.y,
      ttl: 3.2,
    };
  }
  return newlyRevealed;
}
