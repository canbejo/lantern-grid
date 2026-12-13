// Bespoke 1280x800 Canvas renderer for LANTERN GRID.
// Palette: deep teal night board, warm amber lantern pools, cream paper HUD, coral shadow accents.
// Zero emoji icons: every terrain symbol, objective emblem, and unit figure is drawn procedurally.

import { UNIT_TYPES, getUnitDef } from './unit-catalog.js';
import { ENCOUNTERS, MAPS, OBJECTIVE_TYPES, parseMapGrid } from './map-catalog.js';
import { getEffectiveLightRadius, isTileLit, isUnitHidden } from './light-field.js';
import { getTurnOrderQueue } from './turn-order.js';
import { getObjectiveProgressText } from './game-state.js';
import { keyOf } from './pathfinding.js';

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 800;

const PALETTE = {
  nightBg: '#071820',
  nightMid: '#0d2631',
  darkTileTop: '#14323f',
  darkTileLeft: '#0d222c',
  darkTileRight: '#091921',
  darkStroke: '#224a59',
  litTileTop: '#e3b25a',
  litTileWarm: '#f6cb6e',
  litTileLeft: '#9a6e2d',
  litTileRight: '#78521e',
  litStroke: '#ffe29c',
  creamBg: '#f4ebd9',
  creamDark: '#e6d8be',
  creamBorder: '#3c2e20',
  ink: '#1e1914',
  inkSoft: '#594a39',
  amber: '#f5b43c',
  amberBright: '#ffd778',
  tealAccent: '#256c7d',
  tealBright: '#4fb0c6',
  coral: '#df5547',
  coralBright: '#ff7d6e',
  moveBlue: '#0edcf7',
  attackRed: '#eb3b2e',
  abilityGold: '#f2b830',
  healGreen: '#3b9b6a',
};

function roundRect(ctx, x, y, w, h, r = 8) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCreamPanel(ctx, x, y, w, h, { radius = 10, fill = PALETTE.creamBg, border = PALETTE.creamBorder, shadow = true } = {}) {
  ctx.save();
  if (shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
  }
  roundRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = border;
  ctx.stroke();
  // Subtle inner parchment frame
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(2, radius - 2));
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(130, 102, 68, 0.25)';
  ctx.stroke();
  ctx.restore();
}

function drawNightBackdrop(ctx, time = 0) {
  const grad = ctx.createRadialGradient(640, 380, 60, 640, 400, 760);
  grad.addColorStop(0, '#123442');
  grad.addColorStop(0.58, '#091f29');
  grad.addColorStop(1, '#041016');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle decorative night grid lines & drifting lantern motes
  ctx.save();
  ctx.strokeStyle = 'rgba(79, 176, 198, 0.05)';
  ctx.lineWidth = 1;
  for (let i = -10; i < 24; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 70, 0);
    ctx.lineTo(i * 70 + 360, CANVAS_HEIGHT);
    ctx.stroke();
  }
  for (let i = 0; i < 28; i++) {
    const px = ((i * 197 + 53) % 1240) + 20;
    const py = ((i * 113 + 71) % 740) + 30;
    const pulse = 0.22 + 0.18 * Math.sin(time * 1.4 + i);
    ctx.fillStyle = i % 3 === 0 ? `rgba(255, 212, 114, ${pulse})` : `rgba(126, 208, 224, ${pulse * 0.7})`;
    ctx.beginPath();
    ctx.arc(px, py, i % 4 === 0 ? 2.1 : 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Drawn canvas icons (zero emojis)
export function drawIcon(ctx, kind, cx, cy, size = 16, color = PALETTE.ink) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = size * 0.45;

  if (kind === 'lantern') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r);
    ctx.lineTo(r * 0.4, -r);
    ctx.moveTo(0, -r);
    ctx.lineTo(0, -r * 0.65);
    ctx.stroke();
    ctx.fillStyle = PALETTE.amberBright;
    ctx.beginPath();
    ctx.rect(-r * 0.48, -r * 0.55, r * 0.96, r * 1.15);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(-r * 0.62, r * 0.6, r * 1.24, r * 0.24);
  } else if (kind === 'sword') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, r * 0.7);
    ctx.lineTo(r * 0.75, -r * 0.75);
    ctx.moveTo(-r * 0.15, r * 0.55);
    ctx.lineTo(-r * 0.55, r * 0.15);
    ctx.stroke();
  } else if (kind === 'shrine') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.75);
    ctx.lineTo(r * 0.85, r * 0.75);
    ctx.moveTo(-r * 0.55, r * 0.75);
    ctx.lineTo(-r * 0.55, -r * 0.25);
    ctx.moveTo(r * 0.55, r * 0.75);
    ctx.lineTo(r * 0.55, -r * 0.25);
    ctx.moveTo(-r * 0.85, -r * 0.25);
    ctx.lineTo(0, -r * 0.9);
    ctx.lineTo(r * 0.85, -r * 0.25);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = PALETTE.amber;
    ctx.beginPath();
    ctx.arc(0, r * 0.18, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'hourglass') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.65, -r * 0.8);
    ctx.lineTo(r * 0.65, -r * 0.8);
    ctx.lineTo(0, 0);
    ctx.lineTo(r * 0.65, r * 0.8);
    ctx.lineTo(-r * 0.65, r * 0.8);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.stroke();
  } else if (kind === 'barrel') {
    ctx.fillStyle = '#9a5b2c';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.62, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, -r * 0.25);
    ctx.lineTo(r * 0.58, -r * 0.25);
    ctx.moveTo(-r * 0.58, r * 0.25);
    ctx.lineTo(r * 0.58, r * 0.25);
    ctx.stroke();
  } else if (kind === 'water') {
    for (const dy of [-r * 0.28, r * 0.28]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.8, dy);
      ctx.quadraticCurveTo(-r * 0.4, dy - r * 0.3, 0, dy);
      ctx.quadraticCurveTo(r * 0.4, dy + r * 0.3, r * 0.8, dy);
      ctx.stroke();
    }
  } else if (kind === 'high') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.65);
    ctx.lineTo(-r * 0.15, -r * 0.65);
    ctx.lineTo(r * 0.85, r * 0.65);
    ctx.closePath();
    ctx.stroke();
  } else if (kind === 'lock') {
    ctx.beginPath();
    ctx.arc(0, -r * 0.25, r * 0.42, Math.PI, 0);
    ctx.stroke();
    ctx.fillRect(-r * 0.55, -r * 0.2, r * 1.1, r * 0.95);
  } else if (kind === 'check') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, 0);
    ctx.lineTo(-r * 0.15, r * 0.55);
    ctx.lineTo(r * 0.75, -r * 0.55);
    ctx.stroke();
  } else if (kind === 'sound_on' || kind === 'sound_off') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.3);
    ctx.lineTo(-r * 0.25, -r * 0.3);
    ctx.lineTo(r * 0.25, -r * 0.75);
    ctx.lineTo(r * 0.25, r * 0.75);
    ctx.lineTo(-r * 0.25, r * 0.3);
    ctx.lineTo(-r * 0.7, r * 0.3);
    ctx.closePath();
    ctx.fill();
    if (kind === 'sound_on') {
      ctx.beginPath();
      ctx.arc(r * 0.35, 0, r * 0.35, -0.8, 0.8);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(r * 0.45, -r * 0.4);
      ctx.lineTo(r * 0.9, r * 0.4);
      ctx.moveTo(r * 0.9, -r * 0.4);
      ctx.lineTo(r * 0.45, r * 0.4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Original procedural unit figure renderer (lantern, spear, bow, oil, bell, mirror)
// Draws distinct silhouettes for both Lantern Guard and Shadow Force variants.
export function drawUnitFigure(ctx, { figure, team, cx, cy, scale = 1, facing = 1, hidden = false, selected = false, acted = false, lightGlow = false }) {
  ctx.save();
  ctx.translate(cx, cy);
  if (hidden) ctx.globalAlpha = 0.52;
  else if (acted) ctx.globalAlpha = 0.76;

  const isPlayer = team === 'player';
  const cloakFill = isPlayer ? '#1f5e6e' : '#2a1822';
  const cloakTrim = isPlayer ? '#f2be4c' : '#e65c4f';
  const accent = isPlayer ? '#ffdf8b' : '#ff7a6b';
  const ringColor = selected ? '#ffe07d' : isPlayer ? '#4fc3dc' : '#eb5a4d';

  // Ground shadow + team color ring
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 3 * scale, 18 * scale, 9 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ringColor;
  ctx.lineWidth = (selected ? 3.2 : 2.1) * scale;
  ctx.beginPath();
  ctx.ellipse(0, 2 * scale, 17 * scale, 8.5 * scale, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Facing pointer tick on ring
  ctx.fillStyle = ringColor;
  ctx.beginPath();
  ctx.moveTo(facing * 20 * scale, 2 * scale);
  ctx.lineTo(facing * 14 * scale, -1 * scale);
  ctx.lineTo(facing * 14 * scale, 5 * scale);
  ctx.closePath();
  ctx.fill();

  // Soft lantern halo if carrying active light
  if (lightGlow) {
    const g = ctx.createRadialGradient(facing * 11 * scale, -23 * scale, 2 * scale, facing * 11 * scale, -23 * scale, 26 * scale);
    g.addColorStop(0, 'rgba(255, 224, 125, 0.85)');
    g.addColorStop(0.5, 'rgba(245, 175, 55, 0.28)');
    g.addColorStop(1, 'rgba(245, 175, 55, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(facing * 11 * scale, -23 * scale, 26 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.scale(facing * scale, scale);

  // Cloak / body silhouette
  ctx.fillStyle = cloakFill;
  ctx.strokeStyle = '#111013';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-10, 1);
  ctx.lineTo(-7, -21);
  ctx.quadraticCurveTo(0, -28, 7, -21);
  ctx.lineTo(10, 1);
  if (!isPlayer) {
    // Jagged shadow hem
    ctx.lineTo(5, -2);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, -2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cloak trim sash
  ctx.strokeStyle = cloakTrim;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-6, -16);
  ctx.lineTo(7, -6);
  ctx.stroke();

  // Head / hood
  ctx.fillStyle = isPlayer ? '#2b7485' : '#3d1c26';
  ctx.strokeStyle = '#111013';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, -27, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes / visor glint
  ctx.fillStyle = accent;
  ctx.fillRect(1, -28.5, 4.2, 2.2);

  // Class-specific equipment
  if (figure === 'lantern') {
    // Tall brass lantern pole + glowing amber lantern
    ctx.strokeStyle = '#c9a056';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(8, 1);
    ctx.lineTo(10, -34);
    ctx.lineTo(15, -34);
    ctx.stroke();
    ctx.fillStyle = isPlayer ? '#ffda72' : '#e65548';
    ctx.strokeStyle = '#2a1d10';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.rect(11.5, -31, 7, 10);
    ctx.fill();
    ctx.stroke();
  } else if (figure === 'spear') {
    // Crested helm + long spear + kite shield
    ctx.fillStyle = cloakTrim;
    ctx.beginPath();
    ctx.moveTo(-2, -34);
    ctx.lineTo(4, -39);
    ctx.lineTo(5, -32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d7c39c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.lineTo(17, -34);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(19, -37);
    ctx.lineTo(12, -33);
    ctx.lineTo(16, -29);
    ctx.closePath();
    ctx.fill();
    // Shield
    ctx.fillStyle = cloakTrim;
    ctx.beginPath();
    ctx.moveTo(-12, -19);
    ctx.lineTo(-4, -19);
    ctx.lineTo(-5, -6);
    ctx.lineTo(-10, -3);
    ctx.lineTo(-13, -8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (figure === 'bow') {
    // Curved longbow + nocked arrow
    ctx.strokeStyle = '#d6a45b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(7, -18, 13, -1.1, 1.1);
    ctx.stroke();
    ctx.strokeStyle = '#f3ebd8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(12, -30);
    ctx.lineTo(5, -18);
    ctx.lineTo(12, -6);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(5, -18);
    ctx.lineTo(22, -18);
    ctx.stroke();
  } else if (figure === 'oil') {
    // Flowing runner scarf + twin brass oil flasks
    ctx.strokeStyle = cloakTrim;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-4, -22);
    ctx.quadraticCurveTo(-15, -24, -19, -15);
    ctx.stroke();
    ctx.fillStyle = isPlayer ? '#f0a830' : '#d64545';
    ctx.strokeStyle = '#1b140d';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(9, -14, 5, 6.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff0b3';
    ctx.fillRect(7.5, -22, 3, 3);
  } else if (figure === 'bell') {
    // Wide monastic collar + bronze hand bell
    ctx.fillStyle = cloakTrim;
    ctx.beginPath();
    ctx.ellipse(0, -21, 9, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isPlayer ? '#e8b84b' : '#b84b5a';
    ctx.strokeStyle = '#1c150e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(9, -22);
    ctx.lineTo(15, -22);
    ctx.lineTo(18, -12);
    ctx.lineTo(6, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(12, -16, 8.5, -0.5, 0.5);
    ctx.stroke();
  } else if (figure === 'mirror') {
    // Crescent reflective mirror shield
    ctx.fillStyle = isPlayer ? '#d8f4fb' : '#ff9f94';
    ctx.strokeStyle = cloakTrim;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(11, -18, 6.5, 11.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(8, -24);
    ctx.lineTo(14, -14);
    ctx.stroke();
  }

  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const hitZones = [];

  // Isometric board geometry enlarged (~18% wider, +35% taller) to fill center arena cleanly
  const ISO = {
    tileW: 80,
    tileH: 46,
    originX: 588,
    originY: 266,
  };

  function tileToScreen(gx, gy) {
    return {
      x: ISO.originX + (gx - gy) * (ISO.tileW / 2),
      y: ISO.originY + (gx + gy) * (ISO.tileH / 2),
    };
  }

  function screenToTile(px, py, grid) {
    const dx = px - ISO.originX;
    const dy = py - ISO.originY;
    const halfW = ISO.tileW / 2;
    const halfH = ISO.tileH / 2;
    const gx = Math.floor((dx / halfW + dy / halfH) / 2 + 0.5);
    const gy = Math.floor((dy / halfH - dx / halfW) / 2 + 0.5);
    if (gx < 0 || gy < 0 || gx >= grid.width || gy >= grid.height) return null;
    return { x: gx, y: gy };
  }

  function registerButton(id, x, y, w, h, action, extra = {}) {
    hitZones.push({ id, x, y, w, h, action, ...extra });
  }

  function drawButton(ctx2, { id, x, y, w, h, label, action, active = false, primary = false, disabled = false, hover = false, icon = null, extra = {} }) {
    if (!disabled) registerButton(id, x, y, w, h, action, extra);
    ctx2.save();
    roundRect(ctx2, x, y, w, h, 8);
    if (disabled) {
      ctx2.fillStyle = '#c7bda8';
      ctx2.strokeStyle = '#7a6f5e';
    } else if (primary) {
      ctx2.fillStyle = hover ? '#ffc954' : '#f2b134';
      ctx2.strokeStyle = '#3b2407';
    } else if (active) {
      ctx2.fillStyle = '#215f70';
      ctx2.strokeStyle = '#ffd778';
    } else {
      ctx2.fillStyle = hover ? '#fff7e6' : '#efe3cb';
      ctx2.strokeStyle = '#473725';
    }
    ctx2.fill();
    ctx2.lineWidth = active || primary ? 2.2 : 1.6;
    ctx2.stroke();

    const textColor = disabled ? '#6d6456' : active ? '#fff8e8' : PALETTE.ink;
    ctx2.fillStyle = textColor;
    ctx2.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx2.textAlign = 'center';
    ctx2.textBaseline = 'middle';
    const textX = icon ? x + w / 2 + 9 : x + w / 2;
    if (icon) drawIcon(ctx2, icon, x + 18, y + h / 2, 15, textColor);
    ctx2.fillText(label, textX, y + h / 2 + 0.5);
    ctx2.restore();
  }

  function drawIsoTile(ctx2, x, y, tile, lightIntensity, { elevated = 0, overlay = null, isCursor = false, time = 0 }) {
    const hw = ISO.tileW / 2;
    const hh = ISO.tileH / 2;
    const depth = tile.terrain === 'wall' ? 28 : tile.terrain === 'high' ? 18 : 10;
    const topY = y - elevated - (tile.terrain === 'wall' ? 18 : tile.terrain === 'high' ? 8 : 0);
    const lit = lightIntensity >= 0.25;

    let topFill = lit ? PALETTE.litTileTop : PALETTE.darkTileTop;
    let leftFill = lit ? PALETTE.litTileLeft : PALETTE.darkTileLeft;
    let rightFill = lit ? PALETTE.litTileRight : PALETTE.darkTileRight;

    if (tile.terrain === 'water') {
      topFill = lit ? '#468c94' : '#0e3e4d';
      leftFill = '#0a2b36';
      rightFill = '#072029';
    } else if (tile.terrain === 'wall') {
      topFill = lit ? '#8e7f68' : '#2a3d47';
      leftFill = lit ? '#615442' : '#1b2b33';
      rightFill = lit ? '#463b2d' : '#121f26';
    } else if (tile.terrain === 'high') {
      topFill = lit ? '#f2c872' : '#214858';
      leftFill = lit ? '#a67a34' : '#15323f';
      rightFill = lit ? '#805b22' : '#0e242e';
    } else if (tile.terrain === 'shrine') {
      topFill = lit ? '#ffdf88' : '#1f4956';
    } else if (lit && lightIntensity > 0.65) {
      topFill = PALETTE.litTileWarm;
    }

    // Left bevel
    ctx2.beginPath();
    ctx2.moveTo(x - hw, topY);
    ctx2.lineTo(x, topY + hh);
    ctx2.lineTo(x, topY + hh + depth);
    ctx2.lineTo(x - hw, topY + depth);
    ctx2.closePath();
    ctx2.fillStyle = leftFill;
    ctx2.fill();

    // Right bevel
    ctx2.beginPath();
    ctx2.moveTo(x + hw, topY);
    ctx2.lineTo(x, topY + hh);
    ctx2.lineTo(x, topY + hh + depth);
    ctx2.lineTo(x + hw, topY + depth);
    ctx2.closePath();
    ctx2.fillStyle = rightFill;
    ctx2.fill();

    // Top diamond
    ctx2.beginPath();
    ctx2.moveTo(x, topY - hh);
    ctx2.lineTo(x + hw, topY);
    ctx2.lineTo(x, topY + hh);
    ctx2.lineTo(x - hw, topY);
    ctx2.closePath();
    ctx2.fillStyle = topFill;
    ctx2.fill();
    ctx2.lineWidth = lit ? 1.3 : 1;
    ctx2.strokeStyle = lit ? 'rgba(255, 232, 166, 0.72)' : PALETTE.darkStroke;
    ctx2.stroke();

    // Terrain details
    if (tile.terrain === 'water') {
      ctx2.strokeStyle = lit ? 'rgba(235, 252, 255, 0.5)' : 'rgba(92, 188, 212, 0.34)';
      ctx2.lineWidth = 1.4;
      const shift = Math.sin(time * 2 + tile.x + tile.y) * 2;
      ctx2.beginPath();
      ctx2.moveTo(x - 12 + shift, topY - 2);
      ctx2.quadraticCurveTo(x - 4 + shift, topY - 6, x + 4 + shift, topY - 2);
      ctx2.moveTo(x - 5 - shift, topY + 5);
      ctx2.quadraticCurveTo(x + 3 - shift, topY + 1, x + 11 - shift, topY + 5);
      ctx2.stroke();
    } else if (tile.terrain === 'high') {
      ctx2.strokeStyle = lit ? 'rgba(110, 74, 18, 0.45)' : 'rgba(126, 204, 224, 0.25)';
      ctx2.lineWidth = 1;
      ctx2.beginPath();
      ctx2.moveTo(x, topY - hh + 5);
      ctx2.lineTo(x + hw - 10, topY);
      ctx2.lineTo(x, topY + hh - 5);
      ctx2.lineTo(x - hw + 10, topY);
      ctx2.closePath();
      ctx2.stroke();
    } else if (tile.terrain === 'wall') {
      // Masonry cap lines
      ctx2.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx2.lineWidth = 1.2;
      ctx2.beginPath();
      ctx2.moveTo(x - hw * 0.5, topY - hh * 0.5);
      ctx2.lineTo(x + hw * 0.5, topY + hh * 0.5);
      ctx2.moveTo(x + hw * 0.5, topY - hh * 0.5);
      ctx2.lineTo(x - hw * 0.5, topY + hh * 0.5);
      ctx2.stroke();
    } else if (tile.terrain === 'shrine') {
      // Carved sanctuary altar
      ctx2.fillStyle = lit ? '#fff5cf' : '#4a7b8c';
      ctx2.strokeStyle = '#2d2419';
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.ellipse(x, topY - 1, 14, 7, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = lit ? '#ffae2b' : '#2e5d6b';
      ctx2.beginPath();
      ctx2.moveTo(x, topY - 18);
      ctx2.lineTo(x + 7, topY - 4);
      ctx2.lineTo(x - 7, topY - 4);
      ctx2.closePath();
      ctx2.fill();
      ctx2.stroke();
    } else if (tile.terrain === 'barrel' && tile.barrelIntact) {
      // Wooden oil barrel with iron hoops
      ctx2.fillStyle = '#99582a';
      ctx2.strokeStyle = '#261408';
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.ellipse(x, topY - 8, 9.5, 11, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.strokeStyle = '#332924';
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.moveTo(x - 9, topY - 11);
      ctx2.lineTo(x + 9, topY - 11);
      ctx2.moveTo(x - 9, topY - 5);
      ctx2.lineTo(x + 9, topY - 5);
      ctx2.stroke();
      // Amber oil drop dot
      ctx2.fillStyle = '#ffcb52';
      ctx2.beginPath();
      ctx2.arc(x, topY - 15, 2.8, 0, Math.PI * 2);
      ctx2.fill();
    }

    // Ignited burning pool flame
    if (tile.ignitedRounds > 0) {
      const glow = ctx2.createRadialGradient(x, topY - 8, 2, x, topY - 8, 26);
      glow.addColorStop(0, 'rgba(255, 240, 150, 0.95)');
      glow.addColorStop(0.5, 'rgba(245, 134, 42, 0.55)');
      glow.addColorStop(1, 'rgba(245, 134, 42, 0)');
      ctx2.fillStyle = glow;
      ctx2.beginPath();
      ctx2.arc(x, topY - 8, 26, 0, Math.PI * 2);
      ctx2.fill();

      ctx2.fillStyle = '#ff9d2e';
      ctx2.beginPath();
      ctx2.moveTo(x, topY - 24);
      ctx2.quadraticCurveTo(x + 10, topY - 10, x, topY - 2);
      ctx2.quadraticCurveTo(x - 10, topY - 10, x, topY - 24);
      ctx2.fill();
      ctx2.fillStyle = '#fff0a6';
      ctx2.beginPath();
      ctx2.moveTo(x, topY - 17);
      ctx2.quadraticCurveTo(x + 5, topY - 9, x, topY - 4);
      ctx2.quadraticCurveTo(x - 5, topY - 9, x, topY - 17);
      ctx2.fill();
    }

    // Tactical range overlays (electric cyan move, vivid crimson attack, bright gold ability)
    if (overlay) {
      const padX = 4;
      const padY = 2.5;
      ctx2.save();
      ctx2.beginPath();
      ctx2.moveTo(x, topY - hh + padY);
      ctx2.lineTo(x + hw - padX, topY);
      ctx2.lineTo(x, topY + hh - padY);
      ctx2.lineTo(x - hw + padX, topY);
      ctx2.closePath();

      if (overlay === 'move') {
        // Translucent cyan wash preserves the warm amber lit-zone vs teal dark read underneath,
        // while crisp dark-halo + electric-cyan border + inner chevron keep move range unmistakable.
        ctx2.fillStyle = lit ? 'rgba(0, 210, 245, 0.20)' : 'rgba(14, 224, 255, 0.24)';
        ctx2.fill();
        ctx2.lineWidth = 3.8;
        ctx2.strokeStyle = 'rgba(4, 34, 48, 0.78)';
        ctx2.stroke();
        ctx2.lineWidth = 2.6;
        ctx2.strokeStyle = '#38f2ff';
        ctx2.stroke();
        // Crisp inner chevron diamond
        ctx2.beginPath();
        ctx2.moveTo(x, topY - hh * 0.44);
        ctx2.lineTo(x + hw * 0.44, topY);
        ctx2.lineTo(x, topY + hh * 0.44);
        ctx2.lineTo(x - hw * 0.44, topY);
        ctx2.closePath();
        ctx2.lineWidth = 1.8;
        ctx2.strokeStyle = lit ? 'rgba(8, 72, 92, 0.55)' : 'rgba(186, 252, 255, 0.72)';
        ctx2.stroke();
        ctx2.lineWidth = 1.1;
        ctx2.strokeStyle = '#c8fcff';
        ctx2.stroke();
      } else if (overlay === 'attack') {
        ctx2.fillStyle = lit ? 'rgba(232, 46, 38, 0.52)' : 'rgba(238, 56, 48, 0.54)';
        ctx2.fill();
        ctx2.lineWidth = 4;
        ctx2.strokeStyle = 'rgba(68, 10, 8, 0.85)';
        ctx2.stroke();
        ctx2.lineWidth = 2.5;
        ctx2.strokeStyle = '#ffc4bc';
        ctx2.stroke();
        // Corner target ticks
        ctx2.beginPath();
        ctx2.moveTo(x - 10, topY);
        ctx2.lineTo(x + 10, topY);
        ctx2.moveTo(x, topY - 6);
        ctx2.lineTo(x, topY + 6);
        ctx2.lineWidth = 2;
        ctx2.strokeStyle = '#fff0ec';
        ctx2.stroke();
      } else if (overlay === 'ability') {
        ctx2.fillStyle = 'rgba(246, 188, 42, 0.68)';
        ctx2.fill();
        ctx2.lineWidth = 3;
        ctx2.strokeStyle = '#fff0a8';
        ctx2.stroke();
      }
      ctx2.restore();
    }

    // Subtle dark fog mist on unlit tiles
    if (!lit && tile.terrain !== 'wall') {
      ctx2.fillStyle = 'rgba(4, 18, 26, 0.24)';
      ctx2.beginPath();
      ctx2.ellipse(x, topY + 1, hw * 0.52, hh * 0.44, 0, 0, Math.PI * 2);
      ctx2.fill();
    }

    // Active tile cursor outline
    if (isCursor) {
      ctx2.beginPath();
      ctx2.moveTo(x, topY - hh);
      ctx2.lineTo(x + hw, topY);
      ctx2.lineTo(x, topY + hh);
      ctx2.lineTo(x - hw, topY);
      ctx2.closePath();
      ctx2.lineWidth = 3;
      ctx2.strokeStyle = '#fff5cc';
      ctx2.stroke();
    }

    return topY;
  }

  function renderPlayScreen(app, time) {
    const state = app.battle;
    drawNightBackdrop(ctx, time);

    // 1. TOP INITIATIVE BAR (y=12..76)
    drawCreamPanel(ctx, 16, 12, 1248, 64, { radius: 10 });
    // Left round & activation rule badge
    roundRect(ctx, 26, 20, 174, 48, 8);
    ctx.fillStyle = '#153947';
    ctx.fill();
    ctx.fillStyle = PALETTE.amberBright;
    ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`ROUND ${state.round}`, 38, 36);
    ctx.fillStyle = '#cfe8ef';
    ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('RULE: MOVE -> ACT', 38, 55);

    // Next 8 activations queue
    const queue = getTurnOrderQueue(state, 8);
    const slotStartX = 212;
    const slotW = 98;
    const slotGap = 6;
    queue.forEach((entry, idx) => {
      const sx = slotStartX + idx * (slotW + slotGap);
      const sy = 19;
      const u = entry.unit;
      const isCurrent = idx === 0;
      roundRect(ctx, sx, sy, slotW, 50, 7);
      ctx.fillStyle = isCurrent ? '#fff7e0' : '#eadcc2';
      ctx.fill();
      ctx.lineWidth = isCurrent ? 2.5 : 1.3;
      ctx.strokeStyle = isCurrent ? PALETTE.amber : u.team === 'player' ? '#2c768a' : '#b84239';
      ctx.stroke();

      // Team stripe at top
      ctx.fillStyle = u.team === 'player' ? '#256c7d' : '#d64c40';
      ctx.fillRect(sx + 2, sy + 2, slotW - 4, 5);

      // Mini drawn portrait
      drawUnitFigure(ctx, {
        figure: u.figure,
        team: u.team,
        cx: sx + 22,
        cy: sy + 42,
        scale: 0.62,
        facing: 1,
      });

      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'left';
      const shortName = u.name.split(' ')[1] || u.name;
      ctx.fillText(shortName.slice(0, 8), sx + 41, sy + 23);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(`HP ${u.hp}/${u.maxHp}`, sx + 41, sy + 39);
      if (isCurrent) {
        ctx.fillStyle = '#b56c09';
        ctx.font = 'bold 9px "Trebuchet MS", Verdana, sans-serif';
        ctx.fillText('NOW', sx + 74, sy + 14);
      }
    });

    // Right nav buttons
    drawButton(ctx, { id: 'nav_maps', x: 1054, y: 24, w: 66, h: 40, label: 'MAPS', action: 'goto_maps', hover: app.hoverZone === 'nav_maps' });
    drawButton(ctx, { id: 'nav_roster', x: 1126, y: 24, w: 74, h: 40, label: 'ROSTER', action: 'goto_roster', hover: app.hoverZone === 'nav_roster' });
    drawButton(ctx, {
      id: 'nav_mute',
      x: 1206,
      y: 24,
      w: 48,
      h: 40,
      label: '',
      icon: app.audio.isMuted() ? 'sound_off' : 'sound_on',
      action: 'toggle_mute',
      hover: app.hoverZone === 'nav_mute',
    });

    // 2. CAUSAL CHAIN ANNOTATION STRIP (y=84..122)
    drawCreamPanel(ctx, 16, 84, 1248, 38, { radius: 8, fill: '#f7efde', shadow: false });
    const steps = [
      { num: '1', text: 'LANTERN UNITS EXPAND THE LIT ZONE', x: 24, w: 368, fill: '#fae5b4', badge: '#c27a12' },
      { num: '2', text: 'LIT TILES: 1 MOVE  |  DARK: 2 MOVE + HIDDEN', x: 422, w: 414, fill: '#d8edf2', badge: '#1f6475' },
      { num: '3', text: 'LIGHT STRIKES HIT HARDER  |  SHADOWS FROM DARK', x: 866, w: 390, fill: '#f7ddd8', badge: '#c44237' },
    ];
    steps.forEach((st, i) => {
      roundRect(ctx, st.x, 90, st.w, 26, 6);
      ctx.fillStyle = st.fill;
      ctx.fill();
      ctx.strokeStyle = 'rgba(60, 46, 32, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = st.badge;
      ctx.beginPath();
      ctx.arc(st.x + 15, 103, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.num, st.x + 15, 103.5);

      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(st.text, st.x + 31, 103.5);

      if (i < 2) {
        const ax = st.x + st.w + 7;
        ctx.fillStyle = '#5c462e';
        ctx.beginPath();
        ctx.moveTo(ax, 98);
        ctx.lineTo(ax + 12, 103);
        ctx.lineTo(ax, 108);
        ctx.closePath();
        ctx.fill();
      }
    });

    // 3. CENTER ISOMETRIC BATTLEFIELD
    // Soft ambient amber pools behind the lit sources
    ctx.save();
    for (const src of state.lightField.sources) {
      const pt = tileToScreen(src.x, src.y);
      const rx = (src.radius + 0.6) * ISO.tileW * 0.62;
      const ry = (src.radius + 0.6) * ISO.tileH * 0.66;
      const rad = Math.max(rx, ry);
      const glow = ctx.createRadialGradient(pt.x, pt.y, 12, pt.x, pt.y, rad);
      glow.addColorStop(0, src.kind === 'fire' ? 'rgba(255, 175, 62, 0.34)' : 'rgba(255, 206, 98, 0.32)');
      glow.addColorStop(0.65, 'rgba(245, 168, 52, 0.12)');
      glow.addColorStop(1, 'rgba(245, 168, 52, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rx * 1.15, ry * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Build quick overlay sets:
    // Reachable empty tiles display as unmistakable electric cyan move tiles;
    // Attackable enemies/barrels (and weapon-range tiles outside move reach) display as vivid crimson.
    const moveSet = new Set();
    if (state.moveRange && state.actionMode === 'move_or_attack') {
      for (const k of state.moveRange.reachable.keys()) moveSet.add(k);
    }
    const attackTargetSet = new Set();
    const attackRangeSet = new Set();
    if (state.attackOverlay && state.actionMode === 'move_or_attack') {
      for (const t of state.attackOverlay.tiles) attackRangeSet.add(keyOf(t.x, t.y));
      for (const t of state.attackOverlay.targets) attackTargetSet.add(keyOf(t.x, t.y));
      for (const b of state.attackOverlay.barrels) attackTargetSet.add(keyOf(b.x, b.y));
    }
    const abilitySet = new Set();
    if (state.abilityOverlay && state.actionMode === 'ability') {
      for (const t of state.abilityOverlay.tiles) abilitySet.add(keyOf(t.x, t.y));
    }

    // Render isometric tiles back-to-front (gx + gy ascending)
    const tileTopMap = new Map();
    for (let sum = 0; sum <= state.grid.width + state.grid.height - 2; sum++) {
      for (let gx = 0; gx < state.grid.width; gx++) {
        const gy = sum - gx;
        if (gy < 0 || gy >= state.grid.height) continue;
        const tile = state.grid.tiles[gy][gx];
        const pt = tileToScreen(gx, gy);
        const k = keyOf(gx, gy);
        let overlay = null;
        if (abilitySet.has(k)) overlay = 'ability';
        else if (attackTargetSet.has(k)) overlay = 'attack';
        else if (moveSet.has(k)) overlay = 'move';
        else if (attackRangeSet.has(k)) overlay = 'attack';
        const isCursor = state.cursor.x === gx && state.cursor.y === gy;
        const topY = drawIsoTile(ctx, pt.x, pt.y, tile, state.lightField.intensity[gy][gx], { overlay, isCursor, time });
        tileTopMap.set(k, { x: pt.x, y: topY });
      }
    }

    // Dashed amber radius rings around active Lantern Keepers
    ctx.save();
    for (const src of state.lightField.sources) {
      if (src.kind !== 'lantern') continue;
      const pt = tileToScreen(src.x, src.y);
      ctx.strokeStyle = 'rgba(255, 220, 122, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, src.radius * ISO.tileW * 0.56, src.radius * ISO.tileH * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Draw attack target line if forecast active
    if (state.forecast) {
      const att = state.units.find((u) => u.id === state.forecast.attackerId);
      const def = state.units.find((u) => u.id === state.forecast.defenderId);
      if (att && def) {
        const aPt = tileTopMap.get(keyOf(att.x, att.y));
        const dPt = tileTopMap.get(keyOf(def.x, def.y));
        if (aPt && dPt) {
          ctx.save();
          ctx.strokeStyle = '#ffda78';
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(aPt.x, aPt.y - 18);
          ctx.quadraticCurveTo((aPt.x + dPt.x) / 2, Math.min(aPt.y, dPt.y) - 52, dPt.x, dPt.y - 18);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Render units back-to-front by isometric depth
    const sortedUnits = state.units.filter((u) => u.alive).sort((a, b) => (a.x + a.y) - (b.x + b.y));
    for (const u of sortedUnits) {
      const pos = tileTopMap.get(keyOf(u.x, u.y));
      if (!pos) continue;
      const hidden = isUnitHidden(state, u);
      const selected = u.id === state.selectedUnitId;
      const lightGlow = u.team === 'player' && getEffectiveLightRadius(u) >= 2;

      // Pulsing amber selection ring beneath the active selected unit
      if (selected) {
        const pulse = 1 + 0.08 * Math.sin(time * 4.2);
        ctx.save();
        const selGlow = ctx.createRadialGradient(pos.x, pos.y + 3, 4, pos.x, pos.y + 3, 38 * pulse);
        selGlow.addColorStop(0, 'rgba(255, 234, 140, 0.55)');
        selGlow.addColorStop(0.6, 'rgba(255, 192, 56, 0.25)');
        selGlow.addColorStop(1, 'rgba(255, 192, 56, 0)');
        ctx.fillStyle = selGlow;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 3, 38 * pulse, 21 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();

        // Outer pulsing bright gold ring with dark contrast edge
        ctx.strokeStyle = 'rgba(42, 24, 4, 0.85)';
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 3, 30 * pulse, 16.5 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffe378';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 3, 30 * pulse, 16.5 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#fff9df';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 3, 35 * pulse, 19.5 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      drawUnitFigure(ctx, {
        figure: u.figure,
        team: u.team,
        cx: pos.x,
        cy: pos.y + 3,
        scale: selected ? 1.34 : 1.28,
        facing: u.facing,
        hidden,
        selected,
        acted: u.acted,
        lightGlow,
      });

      // HP pips bar under unit
      const barW = 42;
      const bx = pos.x - barW / 2;
      const by = pos.y + 11;
      ctx.fillStyle = 'rgba(10, 16, 20, 0.9)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, 7);
      const hpRatio = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = u.team === 'player' ? '#62e09f' : '#f56456';
      ctx.fillRect(bx, by, barW * hpRatio, 5);

      // Fuel micro-bar for Lantern Keeper
      if (u.maxFuel > 0) {
        const fy = by + 7;
        ctx.fillStyle = 'rgba(10, 16, 20, 0.9)';
        ctx.fillRect(bx - 1, fy - 1, barW + 2, 6);
        ctx.fillStyle = u.fuel <= 1 ? '#e85042' : '#ffcf54';
        ctx.fillRect(bx, fy, barW * (u.fuel / u.maxFuel), 4);
      }

      // Active unit selection banner tag above head OR status pill
      if (selected) {
        ctx.save();
        const shortName = (u.name.split(' ')[1] || u.name).toUpperCase();
        const tag = `SELECTED · ${shortName}`;
        ctx.font = 'bold 10.5px "Trebuchet MS", Verdana, sans-serif';
        const tw = ctx.measureText(tag).width + 16;
        const ty = pos.y - 74;
        roundRect(ctx, pos.x - tw / 2, ty, tw, 19, 5);
        ctx.fillStyle = '#261705';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffdf73';
        ctx.stroke();
        // Downward pointer caret
        ctx.fillStyle = '#ffdf73';
        ctx.beginPath();
        ctx.moveTo(pos.x - 5, ty + 19);
        ctx.lineTo(pos.x + 5, ty + 19);
        ctx.lineTo(pos.x, ty + 25);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe999';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, pos.x, ty + 9.5);
        ctx.restore();
      } else {
        const badgeText = u.statuses.stunned > 0 ? 'STUN' : u.statuses.revealed > 0 ? 'REVEALED' : u.statuses.burning > 0 ? 'BURN' : hidden ? 'HIDDEN' : null;
        if (badgeText) {
          ctx.save();
          ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
          const tw = ctx.measureText(badgeText).width + 12;
          roundRect(ctx, pos.x - tw / 2, pos.y - 62, tw, 15, 4);
          ctx.fillStyle = badgeText === 'REVEALED' ? '#f5b43c' : badgeText === 'HIDDEN' ? '#1a4254' : '#d64c40';
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = badgeText === 'REVEALED' ? '#3d2506' : 'rgba(255,255,255,0.4)';
          ctx.stroke();
          ctx.fillStyle = badgeText === 'REVEALED' ? '#1c150c' : '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeText, pos.x, pos.y - 54);
          ctx.restore();
        }
      }
    }

    // Active FX (floating numbers, flare rings, beams)
    for (const fx of state.fx) {
      const pos = tileTopMap.get(keyOf(fx.x, fx.y));
      if (!pos) continue;
      const alpha = Math.max(0, Math.min(1, fx.ttl / (fx.maxTtl || 1)));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (fx.text) {
        ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#120d08';
        ctx.lineWidth = 4;
        const floatY = pos.y - 44 - (1 - alpha) * 26;
        ctx.strokeText(fx.text, pos.x, floatY);
        ctx.fillStyle = fx.color || '#ffe17d';
        ctx.fillText(fx.text, pos.x, floatY);
      } else if (fx.kind === 'flare' || fx.kind === 'bell' || fx.kind === 'barrel') {
        const radius = (1 - alpha) * 76 + 18;
        ctx.strokeStyle = fx.dark ? '#e85d50' : '#ffda72';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y, radius, radius * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Callout Banner centered cleanly above the board (y=134..184)
    if (state.callout && state.callout.ttl > 0) {
      const cw = 540;
      const cx = 628 - cw / 2;
      ctx.save();
      roundRect(ctx, cx, 134, cw, 50, 10);
      ctx.fillStyle = '#291c0d';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = PALETTE.amberBright;
      ctx.stroke();

      drawIcon(ctx, 'lantern', cx + 28, 159, 22, PALETTE.amberBright);
      ctx.fillStyle = PALETTE.amberBright;
      ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.callout.text, 628 + 10, 152);
      ctx.fillStyle = '#f2e5cb';
      ctx.font = '12px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(state.callout.subtext || '', 628 + 10, 171);
      ctx.restore();
    }

    // 4. LEFT COLUMN: SELECTED UNIT INSPECTOR + TERRAIN LEGEND + LOG (x=16..258, w=242)
    const sel = state.units.find((u) => u.id === state.selectedUnitId && u.alive) || state.units.find((u) => u.alive && u.team === 'player');
    drawCreamPanel(ctx, 16, 134, 242, 288, { radius: 10 });
    if (sel) {
      const def = getUnitDef(sel.typeId);
      const unitLit = isTileLit(state.lightField, sel.x, sel.y);

      // Header band
      roundRect(ctx, 24, 142, 226, 44, 7);
      ctx.fillStyle = sel.team === 'player' ? '#174857' : '#572024';
      ctx.fill();
      drawUnitFigure(ctx, { figure: sel.figure, team: sel.team, cx: 47, cy: 179, scale: 0.78, facing: 1 });
      ctx.fillStyle = '#fff8e8';
      ctx.font = 'bold 14.5px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(sel.name, 72, 159);
      ctx.fillStyle = '#ffda85';
      ctx.font = 'bold 10.5px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(`${sel.role} · ${unitLit ? 'IN LIGHT' : 'IN DARK'}`, 72, 176);

      // HP Bar
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(`HP ${sel.hp} / ${sel.maxHp}`, 26, 204);
      roundRect(ctx, 102, 196, 146, 12, 4);
      ctx.fillStyle = '#cbbca1';
      ctx.fill();
      roundRect(ctx, 102, 196, Math.max(4, 146 * (sel.hp / sel.maxHp)), 12, 4);
      ctx.fillStyle = PALETTE.healGreen;
      ctx.fill();

      // Lantern Fuel Gauge (always prominently shown for keeper, or light radius for others)
      const effRad = getEffectiveLightRadius(sel);
      if (sel.maxFuel > 0) {
        ctx.fillStyle = PALETTE.ink;
        ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
        ctx.fillText(`FUEL ${sel.fuel}/${sel.maxFuel}`, 26, 226);
        for (let i = 0; i < sel.maxFuel; i++) {
          const fx = 102 + i * 24;
          roundRect(ctx, fx, 217, 20, 12, 3);
          ctx.fillStyle = i < sel.fuel ? (sel.fuel <= 2 ? '#e06736' : '#f2ae30') : '#cbbca1';
          ctx.fill();
          ctx.strokeStyle = '#4a351c';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.font = 'bold 10.5px "Trebuchet MS", Verdana, sans-serif';
        ctx.fillText(`Light Radius: ${effRad} tiles (-1 fuel/round)`, 26, 245);
      } else {
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.font = 'bold 11.5px "Trebuchet MS", Verdana, sans-serif';
        ctx.fillText(`Light Aura: ${effRad > 0 ? `${effRad} tile` : 'None (rely on Keeper)'}`, 26, 228);
      }

      // Stats pills
      const statItems = [
        ['MOV', sel.move],
        ['RNG', `${sel.minRange}-${sel.maxRange}`],
        ['ATK', sel.atk],
        ['SPD', sel.speed],
      ];
      statItems.forEach(([k, v], idx) => {
        const sx = 25 + idx * 57;
        roundRect(ctx, sx, 258, 52, 40, 6);
        ctx.fillStyle = PALETTE.creamDark;
        ctx.fill();
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(k, sx + 26, 270);
        ctx.fillStyle = PALETTE.ink;
        ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
        ctx.fillText(String(v), sx + 26, 287);
      });

      // Action buttons
      const abName = sel.team === 'player' ? def.ability.name : def.ability.shadowName;
      drawButton(ctx, {
        id: 'act_attack',
        x: 25,
        y: 308,
        w: 108,
        h: 34,
        label: '[1] ATTACK',
        action: 'mode_attack',
        active: state.actionMode === 'move_or_attack',
        hover: app.hoverZone === 'act_attack',
      });
      drawButton(ctx, {
        id: 'act_ability',
        x: 139,
        y: 308,
        w: 109,
        h: 34,
        label: sel.cooldown > 0 ? `CD ${sel.cooldown}R` : '[2] ABILITY',
        action: 'mode_ability',
        active: state.actionMode === 'ability',
        disabled: sel.cooldown > 0,
        hover: app.hoverZone === 'act_ability',
      });

      // Concise single-line ability summary
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${abName}:`, 26, 356);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.font = '10.5px "Trebuchet MS", Verdana, sans-serif';
      const shortMap = {
        flare: '+2 light radius (1R), burn & reveal (R3).',
        skewer: 'Pierce 2 tiles in a line (+2 DMG each).',
        guiding_shot: 'Range 2-4 reveal & burn (or oil barrel).',
        refill: 'Refill ally fuel 6/6 (+Oiled) or oil foe.',
        toll: 'Heal allies +4 HP & stun lit foes (R2).',
        reflect_beam: 'From light, cast 4-tile reveal/burn ray.',
      };
      ctx.fillText(shortMap[def.ability.id] || def.ability.summary.slice(0, 38), 26, 371);

      drawButton(ctx, {
        id: 'act_wait',
        x: 25,
        y: 382,
        w: 223,
        h: 30,
        label: '[SPACE] END ACTIVATION',
        action: 'end_activation',
        hover: app.hoverZone === 'act_wait',
      });
    }

    // Terrain & Range Legend Card (y=432..590)
    drawCreamPanel(ctx, 16, 432, 242, 158, { radius: 10 });
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TERRAIN & OVERLAYS', 26, 452);

    const legend = [
      { kind: 'high', label: 'High Ground (+1 Rng, +1 Dmg)', color: '#7a5219' },
      { kind: 'water', label: 'Water (+1 Move Cost)', color: '#1b6d82' },
      { kind: 'shrine', label: 'Shrine (+3 HP if Lit)', color: '#9c6a12' },
      { kind: 'barrel', label: 'Oil Barrel (3x3 Fire, 2R)', color: '#8f471c' },
    ];
    legend.forEach((item, idx) => {
      const ly = 474 + idx * 23;
      drawIcon(ctx, item.kind, 36, ly, 15, item.color);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '11.5px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(item.label, 52, ly + 4);
    });
    // Color swatches for Move / Attack
    ctx.fillStyle = PALETTE.moveBlue;
    ctx.fillRect(26, 565, 15, 12);
    ctx.strokeStyle = '#063245';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(26, 565, 15, 12);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('Move Range', 46, 575);
    ctx.fillStyle = PALETTE.attackRed;
    ctx.fillRect(132, 565, 15, 12);
    ctx.strokeStyle = '#4f0d0a';
    ctx.strokeRect(132, 565, 15, 12);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText('Attack Range', 152, 575);

    // Compact Battle Log (y=600..732)
    drawCreamPanel(ctx, 16, 600, 242, 132, { radius: 10 });
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('TACTICAL LOG', 26, 620);
    ctx.font = '11px "Trebuchet MS", Verdana, sans-serif';
    state.log.slice(0, 4).forEach((line, idx) => {
      ctx.fillStyle = idx === 0 ? PALETTE.ink : PALETTE.inkSoft;
      wrapText(ctx, `> ${line}`, 26, 638 + idx * 22, 220, 12, 1);
    });

    // 5. RIGHT COLUMN: COMBAT FORECAST + BATTLEFIELD TELEMETRY (x=998..1264, w=266)
    drawCreamPanel(ctx, 998, 134, 266, 382, { radius: 10 });
    roundRect(ctx, 1006, 142, 250, 34, 7);
    ctx.fillStyle = state.forecast ? '#8f2c24' : '#264957';
    ctx.fill();
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COMBAT FORECAST', 1131, 163);

    if (state.forecast) {
      const fc = state.forecast;
      const att = state.units.find((u) => u.id === fc.attackerId);
      const def = state.units.find((u) => u.id === fc.defenderId);

      // Attacker vs Defender portraits
      roundRect(ctx, 1008, 184, 112, 86, 8);
      ctx.fillStyle = '#e3eef0';
      ctx.fill();
      roundRect(ctx, 1142, 184, 112, 86, 8);
      ctx.fillStyle = '#f5e1dc';
      ctx.fill();

      if (att) drawUnitFigure(ctx, { figure: att.figure, team: att.team, cx: 1064, cy: 234, scale: 0.9, facing: 1 });
      if (def) drawUnitFigure(ctx, { figure: def.figure, team: def.team, cx: 1198, cy: 234, scale: 0.9, facing: -1 });

      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fc.attackerName, 1064, 254);
      ctx.fillText(fc.defenderName, 1198, 254);

      ctx.fillStyle = fc.attackerLit ? '#b56e0c' : '#245869';
      ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(fc.attackerLit ? 'IN LIGHT' : 'IN DARK', 1064, 266);
      ctx.fillStyle = def?.statuses?.revealed > 0 ? '#b56e0c' : '#9c3228';
      ctx.fillText(def?.statuses?.revealed > 0 ? 'REVEALED' : fc.defenderLit ? 'LIT' : 'SHROUDED', 1198, 266);

      ctx.fillStyle = PALETTE.inkSoft;
      ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText('VS', 1131, 228);

      // Big DMG & HIT readout
      roundRect(ctx, 1008, 278, 246, 56, 8);
      ctx.fillStyle = '#241c15';
      ctx.fill();
      ctx.fillStyle = PALETTE.amberBright;
      ctx.font = 'bold 23px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${fc.damage} DMG`, 1020, 308);
      ctx.fillStyle = '#8ef0b8';
      ctx.textAlign = 'right';
      ctx.fillText(`${fc.hit}% HIT`, 1242, 308);
      ctx.fillStyle = '#e5d6b8';
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Target HP: ${def ? def.hp : 0} -> ${fc.expectedDefenderHp}${fc.lethal ? ' (LETHAL!)' : ''}`, 1131, 326);

      // Compact Damage Breakdown Card (fills y=340..434 cleanly; rows sum to fc.damage)
      roundRect(ctx, 1008, 340, 246, 94, 6);
      ctx.fillStyle = '#efe3cb';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60, 46, 32, 0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#6e4a18';
      ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('DAMAGE BREAKDOWN', 1016, 353);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.ink;
      ctx.fillText(`TOTAL = ${fc.damage} DMG`, 1246, 353);

      const rows = fc.breakdown || [];
      rows.slice(0, 4).forEach((row, idx) => {
        const ry = 360 + idx * 18;
        roundRect(ctx, 1012, ry, 238, 16, 4);
        ctx.fillStyle =
          row.tone === 'amber' ? '#fae2a6' :
          row.tone === 'gold' ? '#f6e7b8' :
          row.tone === 'coral' ? '#f5cfc9' :
          idx % 2 === 0 ? '#e7d9bd' : '#f4ebd9';
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = PALETTE.ink;
        ctx.font = 'bold 10.5px "Trebuchet MS", Verdana, sans-serif';
        ctx.fillText(row.label, 1019, ry + 11.5);
        ctx.textAlign = 'right';
        const valText = row.isBase ? String(row.value) : (row.value >= 0 ? `+${row.value}` : String(row.value));
        ctx.fillStyle = row.isBase ? PALETTE.ink : row.value > 0 ? '#1b6b3e' : row.value < 0 ? '#a82c22' : PALETTE.inkSoft;
        ctx.fillText(valText, 1244, ry + 11.5);
      });

      // Counterattack box
      roundRect(ctx, 1008, 440, 246, 28, 6);
      ctx.fillStyle = fc.canCounter ? '#f5ded8' : '#e3ece4';
      ctx.fill();
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        fc.canCounter ? `COUNTER: ${fc.counterDamage} DMG @ ${fc.counterHit}%` : 'NO COUNTERATTACK',
        1131,
        458,
      );

      drawButton(ctx, {
        id: 'confirm_forecast',
        x: 1008,
        y: 474,
        w: 246,
        h: 34,
        label: '[ENTER] CONFIRM STRIKE',
        action: 'confirm_forecast',
        primary: true,
        hover: app.hoverZone === 'confirm_forecast',
      });
    } else {
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.font = '13px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Hover or move cursor onto', 1131, 250);
      ctx.fillText('an enemy in red range to', 1131, 270);
      ctx.fillText('preview damage & light bonus.', 1131, 290);
      drawIcon(ctx, 'lantern', 1131, 350, 44, PALETTE.amber);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText('Lit attacks gain +2 DMG.', 1131, 405);
      ctx.fillText('Revealed foes take +2 DMG.', 1131, 425);
    }

    // Light vs Dark Telemetry Card (y=526..732)
    drawCreamPanel(ctx, 998, 526, 266, 206, { radius: 10 });
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LIGHT FIELD STATUS', 1010, 548);

    let litCount = 0;
    let totalWalkable = 0;
    for (let y = 0; y < state.grid.height; y++) {
      for (let x = 0; x < state.grid.width; x++) {
        if (state.grid.tiles[y][x].terrain === 'wall') continue;
        totalWalkable += 1;
        if (isTileLit(state.lightField, x, y)) litCount += 1;
      }
    }
    const litPct = Math.round((litCount / Math.max(1, totalWalkable)) * 100);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`Lit Tiles: ${litCount}/${totalWalkable} (${litPct}%)`, 1010, 572);

    // Split amber vs teal bar
    roundRect(ctx, 1010, 582, 242, 16, 5);
    ctx.fillStyle = '#183f4f';
    ctx.fill();
    roundRect(ctx, 1010, 582, Math.max(8, (242 * litPct) / 100), 16, 5);
    ctx.fillStyle = PALETTE.amber;
    ctx.fill();

    const alivePlayers = state.units.filter((u) => u.alive && u.team === 'player');
    const aliveEnemies = state.units.filter((u) => u.alive && u.team === 'enemy');
    const revealedEnemies = aliveEnemies.filter((u) => !isUnitHidden(state, u)).length;
    const keeper = alivePlayers.find((u) => u.typeId === 'keeper');

    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`Revealed Shadows: ${revealedEnemies} / ${aliveEnemies.length}`, 1010, 622);
    ctx.fillText(`Keeper Fuel: ${keeper ? `${keeper.fuel}/${keeper.maxFuel}` : 'None'}`, 1010, 644);
    ctx.fillText(`Ignited Barrels: ${state.stats.barrelsIgnited}`, 1010, 666);

    roundRect(ctx, 1008, 680, 246, 42, 7);
    ctx.fillStyle = '#e7dac0';
    ctx.fill();
    ctx.fillStyle = '#7a4b0b';
    ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`MAP: ${state.mapDef.name.toUpperCase()}`, 1018, 697);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(getObjectiveProgressText(state), 1018, 714);

    // 6. FOOTER OBJECTIVE & COUNTS BAR (y=742..788)
    drawCreamPanel(ctx, 16, 742, 1248, 46, { radius: 9 });
    // Objective badge
    roundRect(ctx, 24, 749, 344, 32, 6);
    ctx.fillStyle = '#174352';
    ctx.fill();
    drawIcon(ctx, OBJECTIVE_TYPES[state.encounter.objectiveType]?.icon || 'sword', 42, 765, 16, PALETTE.amberBright);
    ctx.fillStyle = '#fff7e6';
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(getObjectiveProgressText(state), 58, 769);

    // Force count badge
    roundRect(ctx, 378, 749, 250, 32, 6);
    ctx.fillStyle = '#e6d7ba';
    ctx.fill();
    ctx.fillStyle = '#195a6b';
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`${alivePlayers.length} GUARD`, 394, 769);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText('vs', 474, 769);
    ctx.fillStyle = '#bf3d32';
    ctx.fillText(`${aliveEnemies.length} SHADOW`, 498, 769);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`R${state.round}`, 596, 769);

    // Controls legend
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('[Click/WASD] Aim  [Enter] Act  [1/2] Mode  [Tab] Next Unit  [Space] Wait  [Esc] Maps  [M] Mute', 1248, 769);

    // 7. VICTORY / DEFEAT OVERLAY
    if (state.outcome.status !== 'ongoing') {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 16, 22, 0.78)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      drawCreamPanel(ctx, 360, 200, 560, 380, { radius: 14 });
      const win = state.outcome.status === 'victory';
      roundRect(ctx, 380, 220, 520, 62, 10);
      ctx.fillStyle = win ? '#185463' : '#6e2321';
      ctx.fill();
      ctx.fillStyle = win ? PALETTE.amberBright : '#ffb1a8';
      ctx.font = 'bold 30px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(win ? 'VICTORY — LIGHT PREVAILS' : 'DEFEAT — THE DARK CLOSES', 640, 260);

      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(state.outcome.reason, 640, 315);

      const summaryRows = [
        ['Encounter', state.encounter.title],
        ['Rounds Used', String(state.round)],
        ['Units Lost', String(state.stats.alliesLost)],
        ['Shadows Banished', `${state.stats.enemiesDefeated} / ${state.totalEnemiesInitial}`],
        ['Tactical Score', `${state.score} pts`],
      ];
      summaryRows.forEach(([k, v], i) => {
        const ry = 354 + i * 28;
        ctx.textAlign = 'left';
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
        ctx.fillText(k, 430, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = PALETTE.ink;
        ctx.fillText(v, 850, ry);
      });

      drawButton(ctx, {
        id: 'end_retry',
        x: 410,
        y: 504,
        w: 140,
        h: 46,
        label: 'RETRY MAP',
        action: 'retry_battle',
        hover: app.hoverZone === 'end_retry',
      });
      drawButton(ctx, {
        id: 'end_next',
        x: 568,
        y: 504,
        w: 164,
        h: 46,
        label: 'NEXT MAP',
        action: 'next_encounter',
        primary: true,
        hover: app.hoverZone === 'end_next',
      });
      drawButton(ctx, {
        id: 'end_maps',
        x: 750,
        y: 504,
        w: 120,
        h: 46,
        label: 'ATLAS',
        action: 'goto_maps',
        hover: app.hoverZone === 'end_maps',
      });
      ctx.restore();
    }
  }

  function renderMapsScreen(app, time) {
    drawNightBackdrop(ctx, time);

    // Header
    drawCreamPanel(ctx, 24, 18, 1232, 68, { radius: 12 });
    drawIcon(ctx, 'lantern', 56, 52, 26, '#c27a12');
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 26px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('CAMPAIGN ATLAS — 8 MAPS · 12 ENCOUNTERS', 84, 54);

    const clearedCount = Object.keys(app.progress.clearedEncounters || {}).length;
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`Cleared Encounters: ${clearedCount}/12  ·  Unlocked up to #${app.progress.unlockedEncounterIndex}`, 84, 74);

    drawButton(ctx, { id: 'maps_roster', x: 970, y: 31, w: 126, h: 42, label: 'UNIT ROSTER', action: 'goto_roster', hover: app.hoverZone === 'maps_roster' });
    drawButton(ctx, { id: 'maps_start', x: 1108, y: 31, w: 128, h: 42, label: 'TITLE MENU', action: 'goto_start', hover: app.hoverZone === 'maps_start' });

    // 4x2 Grid of 8 Named Maps (y=102..560)
    const cardW = 294;
    const cardH = 216;
    const gapX = 18;
    const gapY = 18;

    MAPS.forEach((mapDef, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const x = 24 + col * (cardW + gapX);
      const y = 102 + row * (cardH + gapY);
      const mapEncounters = ENCOUNTERS.filter((e) => e.mapId === mapDef.id);
      const primaryEnc = mapEncounters[0];
      const unlocked = primaryEnc.index <= app.progress.unlockedEncounterIndex;
      const bestScore = app.progress.clearedMaps?.[mapDef.id] || 0;
      const cleared = bestScore > 0;
      const isSelected = app.selectedMapIndex === idx;

      registerButton(`map_card_${idx}`, x, y, cardW, cardH, 'select_map', { index: idx });
      drawCreamPanel(ctx, x, y, cardW, cardH, {
        radius: 11,
        fill: unlocked ? (isSelected ? '#fff9ea' : PALETTE.creamBg) : '#cfc4b0',
        border: isSelected ? PALETTE.amber : cleared ? '#246b4b' : PALETTE.creamBorder,
      });

      // Top title strip
      roundRect(ctx, x + 8, y + 8, cardW - 16, 36, 7);
      ctx.fillStyle = unlocked ? '#143c4a' : '#4a4a4a';
      ctx.fill();

      ctx.fillStyle = '#fff8e8';
      ctx.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${idx + 1}. ${mapDef.name}`, x + 18, y + 31);

      // Status icon badge (cleared / unlocked / locked)
      if (cleared) {
        drawIcon(ctx, 'check', x + cardW - 26, y + 26, 16, '#84f0b0');
      } else if (!unlocked) {
        drawIcon(ctx, 'lock', x + cardW - 26, y + 26, 15, '#d6cfc2');
      } else {
        drawIcon(ctx, 'lantern', x + cardW - 26, y + 26, 16, PALETTE.amberBright);
      }

      // Mini tactical map grid preview
      const parsed = parseMapGrid(mapDef);
      const cell = 11;
      const gx0 = x + 14;
      const gy0 = y + 54;
      roundRect(ctx, gx0 - 4, gy0 - 4, parsed.width * cell + 8, parsed.height * cell + 8, 6);
      ctx.fillStyle = '#091f29';
      ctx.fill();
      for (let ty = 0; ty < parsed.height; ty++) {
        for (let tx = 0; tx < parsed.width; tx++) {
          const t = parsed.tiles[ty][tx].terrain;
          ctx.fillStyle =
            t === 'wall' ? '#586970' :
            t === 'water' ? '#1c6d85' :
            t === 'high' ? '#3d7485' :
            t === 'shrine' ? '#ffd972' :
            t === 'barrel' ? '#d97834' :
            tx <= 3 ? '#c99c4a' : '#153845';
          ctx.fillRect(gx0 + tx * cell, gy0 + ty * cell, cell - 1, cell - 1);
        }
      }

      // Right-hand info beside mini-map
      const ix = gx0 + parsed.width * cell + 14;
      const objMeta = OBJECTIVE_TYPES[primaryEnc.objectiveType];
      drawIcon(ctx, objMeta.icon, ix + 10, gy0 + 12, 16, '#9c5c0e');
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(objMeta.label, ix + 24, gy0 + 16);

      ctx.fillStyle = PALETTE.inkSoft;
      ctx.font = '11px "Trebuchet MS", Verdana, sans-serif';
      wrapText(ctx, mapDef.subtitle, ix, gy0 + 38, cardW - (ix - x) - 10, 14, 2);

      ctx.fillStyle = cleared ? '#1e6e42' : unlocked ? '#8f590e' : '#635c51';
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(
        cleared ? `CLEARED · ${bestScore} PTS` : unlocked ? 'UNLOCKED · READY' : 'LOCKED',
        ix,
        gy0 + 82,
      );

      // Encounter pill footer inside card
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(`${mapEncounters.length} Encounter${mapEncounters.length > 1 ? 's' : ''}`, x + 14, y + 178);

      drawButton(ctx, {
        id: `launch_map_${idx}`,
        x: x + cardW - 108,
        y: y + 168,
        w: 94,
        h: 34,
        label: unlocked ? 'DEPLOY' : 'LOCKED',
        action: 'launch_encounter',
        primary: unlocked && !cleared,
        disabled: !unlocked,
        hover: app.hoverZone === `launch_map_${idx}`,
        extra: { index: primaryEnc.index - 1 },
      });
    });

    // Bottom Strip: All 12 Encounters Selector Bar (y=564..780)
    drawCreamPanel(ctx, 24, 564, 1232, 214, { radius: 12 });
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('ALL 12 CAMPAIGN ENCOUNTERS (MAP + OBJECTIVE COMBOS)', 42, 592);

    ENCOUNTERS.forEach((enc, idx) => {
      const col = idx % 6;
      const row = Math.floor(idx / 6);
      const ex = 40 + col * 200;
      const ey = 608 + row * 78;
      const unlocked = enc.index <= app.progress.unlockedEncounterIndex;
      const score = app.progress.clearedEncounters?.[enc.id] || 0;
      const obj = OBJECTIVE_TYPES[enc.objectiveType];

      if (unlocked) registerButton(`enc_${idx}`, ex, ey, 190, 66, 'launch_encounter', { index: idx });
      roundRect(ctx, ex, ey, 190, 66, 8);
      ctx.fillStyle = score > 0 ? '#e3f0e5' : unlocked ? '#fff7e3' : '#d6ccb9';
      ctx.fill();
      ctx.lineWidth = app.hoverZone === `enc_${idx}` ? 2.4 : 1.4;
      ctx.strokeStyle = score > 0 ? '#2b7d53' : unlocked ? '#b57b1b' : '#8a7f6d';
      ctx.stroke();

      drawIcon(ctx, obj.icon, ex + 18, ey + 20, 14, unlocked ? '#9c5c0e' : '#6e6559');
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(`#${enc.index} ${enc.title.slice(0, 18)}`, ex + 30, ey + 23);

      ctx.fillStyle = PALETTE.inkSoft;
      ctx.font = '10px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(obj.label, ex + 12, ey + 42);
      ctx.fillStyle = score > 0 ? '#1e6e42' : unlocked ? '#9e5d0c' : '#6e6559';
      ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(score > 0 ? `CLEARED (${score})` : unlocked ? 'CLICK TO PLAY' : 'LOCKED', ex + 12, ey + 57);
    });
  }

  function renderRosterScreen(app, time) {
    drawNightBackdrop(ctx, time);

    // Header
    drawCreamPanel(ctx, 24, 18, 1232, 68, { radius: 12 });
    drawIcon(ctx, 'lantern', 56, 52, 26, '#c27a12');
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 26px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('LANTERN GUARD & SHADOW FORCE — 6 UNIT TYPES', 84, 54);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('Every class has a distinct move, weapon range, light role, unique ability, and Shadow variant.', 84, 74);

    drawButton(ctx, { id: 'roster_maps', x: 964, y: 31, w: 132, h: 42, label: 'MAP ATLAS', action: 'goto_maps', primary: true, hover: app.hoverZone === 'roster_maps' });
    drawButton(ctx, { id: 'roster_start', x: 1108, y: 31, w: 128, h: 42, label: 'TITLE MENU', action: 'goto_start', hover: app.hoverZone === 'roster_start' });

    // 3x2 Gallery of 6 Unit Type Cards (y=104..776)
    const cardW = 398;
    const cardH = 326;
    const gapX = 19;
    const gapY = 20;

    UNIT_TYPES.forEach((u, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = 24 + col * (cardW + gapX);
      const y = 104 + row * (cardH + gapY);

      drawCreamPanel(ctx, x, y, cardW, cardH, { radius: 12 });

      // Dark night showcase stage inside top of card (lit left for Guard, dark right for Shadow)
      roundRect(ctx, x + 12, y + 12, cardW - 24, 118, 9);
      const stageGrad = ctx.createLinearGradient(x + 12, y + 12, x + cardW - 12, y + 12);
      stageGrad.addColorStop(0, '#5e451e');
      stageGrad.addColorStop(0.48, '#283c3c');
      stageGrad.addColorStop(1, '#0c2029');
      ctx.fillStyle = stageGrad;
      ctx.fill();
      ctx.strokeStyle = '#382c1f';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Lit Guard figure on left, Shadow counterpart on right
      drawUnitFigure(ctx, {
        figure: u.figure,
        team: 'player',
        cx: x + 98,
        cy: y + 102,
        scale: 1.55,
        facing: 1,
        lightGlow: u.lightRadius >= 2,
      });
      drawUnitFigure(ctx, {
        figure: u.figure,
        team: 'enemy',
        cx: x + cardW - 96,
        cy: y + 102,
        scale: 1.45,
        facing: -1,
      });

      ctx.fillStyle = PALETTE.amberBright;
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LANTERN GUARD', x + 98, y + 29);
      ctx.fillStyle = PALETTE.coralBright;
      ctx.fillText('SHADOW VARIANT', x + cardW - 96, y + 29);

      // Names & Roles
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 18px Georgia, serif';
      ctx.fillText(u.name, x + 16, y + 154);
      ctx.fillStyle = '#9e3930';
      ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`vs ${u.shadowName}`, x + cardW - 16, y + 154);

      // Stat Pills
      const stats = [
        ['HP', u.hp],
        ['ATK', u.atk],
        ['MOVE', u.move],
        ['RANGE', `${u.minRange}-${u.maxRange}`],
        ['SPD', u.speed],
        ['LIGHT', u.lightRadius > 0 ? `R${u.lightRadius}` : '0'],
      ];
      stats.forEach(([k, v], sIdx) => {
        const sx = x + 14 + sIdx * 62;
        roundRect(ctx, sx, y + 166, 57, 44, 6);
        ctx.fillStyle = PALETTE.creamDark;
        ctx.fill();
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(k, sx + 28.5, y + 179);
        ctx.fillStyle = PALETTE.ink;
        ctx.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
        ctx.fillText(String(v), sx + 28.5, y + 198);
      });

      // Ability Box
      roundRect(ctx, x + 14, y + 219, cardW - 28, 52, 7);
      ctx.fillStyle = '#faf0d7';
      ctx.fill();
      ctx.strokeStyle = 'rgba(181, 122, 18, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#8c5308';
      ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(`ABILITY: ${u.ability.name.toUpperCase()} (CD ${u.ability.cooldown}R)`, x + 24, y + 236);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '11.5px "Trebuchet MS", Verdana, sans-serif';
      wrapText(ctx, u.ability.summary, x + 24, y + 252, cardW - 48, 14, 2);

      // Shadow Bonus Note
      roundRect(ctx, x + 14, y + 278, cardW - 28, 36, 7);
      ctx.fillStyle = '#f2dcd7';
      ctx.fill();
      ctx.fillStyle = '#8c2820';
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(`SHADOW BONUS (${u.shadowName}):`, x + 24, y + 292);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '11px "Trebuchet MS", Verdana, sans-serif';
      wrapText(ctx, u.shadowBonus, x + 24, y + 306, cardW - 48, 13, 1);
    });
  }

  function renderStartScreen(app, time) {
    drawNightBackdrop(ctx, time);

    // Atmospheric isometric lantern-grid diorama on the right half
    ctx.save();
    const dioramaOriginX = 910;
    const dioramaOriginY = 230;
    const tw = 74;
    const th = 37;
    const glow = ctx.createRadialGradient(910, 390, 20, 910, 390, 290);
    glow.addColorStop(0, 'rgba(255, 205, 92, 0.45)');
    glow.addColorStop(0.55, 'rgba(240, 158, 42, 0.14)');
    glow.addColorStop(1, 'rgba(10, 32, 42, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(910, 390, 290, 0, Math.PI * 2);
    ctx.fill();

    const dioramaTiles = [
      ['.', '.', '^', '.', '.', '.'],
      ['.', 'B', '.', '.', '#', '.'],
      ['.', '.', '.', 'S', '.', '.'],
      ['~', '.', '.', '.', 'B', '.'],
      ['~', '~', '.', '^', '.', '.'],
      ['.', '~', '.', '.', '.', '.'],
    ];

    for (let s = 0; s <= 10; s++) {
      for (let gx = 0; gx < 6; gx++) {
        const gy = s - gx;
        if (gy < 0 || gy >= 6) continue;
        const ch = dioramaTiles[gy][gx];
        const terrain = ch === '^' ? 'high' : ch === '#' ? 'wall' : ch === 'S' ? 'shrine' : ch === '~' ? 'water' : ch === 'B' ? 'barrel' : 'floor';
        const sx = dioramaOriginX + (gx - gy) * (tw / 2);
        const sy = dioramaOriginY + (gx + gy) * (th / 2);
        const dist = Math.hypot(gx - 2.3, gy - 2.2);
        const intensity = Math.max(0, 1 - dist / 2.9);
        const oldW = ISO.tileW;
        const oldH = ISO.tileH;
        ISO.tileW = tw;
        ISO.tileH = th;
        drawIsoTile(
          ctx,
          sx,
          sy,
          { x: gx, y: gy, terrain, ignitedRounds: gx === 1 && gy === 1 ? 2 : 0, barrelIntact: gx === 4 && gy === 3 },
          intensity,
          { time },
        );
        ISO.tileW = oldW;
        ISO.tileH = oldH;
      }
    }

    // Heroic diorama standoff figures
    const dPos = (gx, gy) => ({
      x: dioramaOriginX + (gx - gy) * (tw / 2),
      y: dioramaOriginY + (gx + gy) * (th / 2),
    });
    const kPt = dPos(2, 2);
    const wPt = dPos(2, 3);
    const sPt = dPos(4, 2);
    const mPt = dPos(5, 3);

    // Dashed amber radius ring on diorama
    ctx.strokeStyle = 'rgba(255, 222, 128, 0.8)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.ellipse(kPt.x, kPt.y, 138, 72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    drawUnitFigure(ctx, { figure: 'lantern', team: 'player', cx: kPt.x, cy: kPt.y, scale: 1.35, facing: 1, lightGlow: true, selected: true });
    drawUnitFigure(ctx, { figure: 'spear', team: 'player', cx: wPt.x, cy: wPt.y, scale: 1.25, facing: 1 });
    drawUnitFigure(ctx, { figure: 'spear', team: 'enemy', cx: sPt.x, cy: sPt.y, scale: 1.25, facing: -1 });
    drawUnitFigure(ctx, { figure: 'mirror', team: 'enemy', cx: mPt.x, cy: mPt.y, scale: 1.2, facing: -1, hidden: true });
    ctx.restore();

    // Left Hero Title & Controls Panel
    drawCreamPanel(ctx, 42, 46, 560, 480, { radius: 16 });
    roundRect(ctx, 64, 68, 516, 124, 12);
    ctx.fillStyle = '#0f2f3b';
    ctx.fill();
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    drawIcon(ctx, 'lantern', 112, 130, 48, PALETTE.amberBright);
    ctx.fillStyle = PALETTE.amberBright;
    ctx.font = 'bold 46px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('LANTERN GRID', 152, 130);
    ctx.fillStyle = '#f2e6cf';
    ctx.font = 'bold 17px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('CARRY THE LIGHT, BLIND THE DARK', 154, 164);

    // Feature badges
    const tags = ['6 UNIT TYPES', '8 NIGHT MAPS', '12 ENCOUNTERS'];
    tags.forEach((t, i) => {
      const tx = 64 + i * 176;
      roundRect(ctx, tx, 208, 164, 34, 8);
      ctx.fillStyle = '#e6d8be';
      ctx.fill();
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t, tx + 82, 229);
    });

    // Intro copy
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '15px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left';
    wrapText(
      ctx,
      'Lead the Lantern Guard across eight nocturnal battlefields. Manage lantern oil, ignite oil barrels, reflect light beams, and expose lurking Shadow Force raiders before the dark swallows your squad.',
      66,
      268,
      512,
      22,
      4,
    );

    // Primary Action Buttons
    drawButton(ctx, {
      id: 'start_play',
      x: 64,
      y: 368,
      w: 250,
      h: 56,
      label: 'START CAMPAIGN',
      action: 'start_campaign',
      primary: true,
      icon: 'lantern',
      hover: app.hoverZone === 'start_play',
    });
    drawButton(ctx, {
      id: 'start_howto',
      x: 330,
      y: 368,
      w: 250,
      h: 56,
      label: app.showHowToPlay ? 'HIDE HOW TO PLAY' : 'HOW TO PLAY',
      action: 'toggle_howto',
      hover: app.hoverZone === 'start_howto',
    });
    drawButton(ctx, {
      id: 'start_maps',
      x: 64,
      y: 440,
      w: 250,
      h: 48,
      label: 'CAMPAIGN MAPS (8)',
      action: 'goto_maps',
      hover: app.hoverZone === 'start_maps',
    });
    drawButton(ctx, {
      id: 'start_roster',
      x: 330,
      y: 440,
      w: 250,
      h: 48,
      label: 'UNIT ROSTER (6)',
      action: 'goto_roster',
      hover: app.hoverZone === 'start_roster',
    });

    // Bottom Causal Chain Diagram Panel (y=554..756)
    drawCreamPanel(ctx, 42, 554, 1196, 202, { radius: 14 });
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('THE CORE TACTICAL RULE — LIGHT & SHADOW CAUSAL CHAIN', 68, 584);

    const cards = [
      {
        num: '1',
        title: 'LANTERN UNITS EXPAND THE LIT ZONE',
        body: 'Keepers project a warm amber light pool (radius 3). Fuel drains 1 per round — send Oil Runners to refill or ignite barrels for 3x3 firelight.',
        fill: '#fae7be',
        badge: '#ba7210',
        icon: 'lantern',
      },
      {
        num: '2',
        title: 'LIT TILES COST 1 MOVE · DARK COSTS 2',
        body: 'Stepping through lantern light is swift (1 move). Entering deep teal darkness costs 2 move and hides Shadow units until revealed.',
        fill: '#d9edf2',
        badge: '#1c6375',
        icon: 'water',
      },
      {
        num: '3',
        title: 'STRIKE FROM LIGHT · FEAR THE DARK',
        body: 'Lantern Guard attacks from light gain +2 DMG, and revealed shadows take +2 more. Shadow units ambush from dark tiles for +2 DMG!',
        fill: '#f7ddd8',
        badge: '#bf3e34',
        icon: 'sword',
      },
    ];
    cards.forEach((c, i) => {
      const cx = 66 + i * 392;
      roundRect(ctx, cx, 602, 364, 134, 10);
      ctx.fillStyle = c.fill;
      ctx.fill();
      ctx.strokeStyle = 'rgba(60, 46, 32, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = c.badge;
      ctx.beginPath();
      ctx.arc(cx + 24, 626, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.num, cx + 24, 631);

      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(c.title, cx + 46, 631);

      ctx.fillStyle = PALETTE.inkSoft;
      ctx.font = '12.5px "Trebuchet MS", Verdana, sans-serif';
      wrapText(ctx, c.body, cx + 18, 658, 330, 18, 4);

      if (i < 2) {
        const ax = cx + 372;
        ctx.fillStyle = '#5c462e';
        ctx.beginPath();
        ctx.moveTo(ax, 658);
        ctx.lineTo(ax + 14, 668);
        ctx.lineTo(ax, 678);
        ctx.closePath();
        ctx.fill();
      }
    });

    // Optional How-To-Play Modal
    if (app.showHowToPlay) {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 16, 22, 0.72)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      drawCreamPanel(ctx, 280, 140, 720, 490, { radius: 14 });
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 26px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('HOW TO PLAY LANTERN GRID', 640, 188);

      const bullets = [
        'Turn Order: Every unit activates once per round by Speed (shown on the top bar).',
        'Activation Rule: Move within blue tiles, then Attack (red) or use Ability (gold) — or act in place.',
        'Light & Fuel: Keepers lose 1 fuel per round. Empty lantern shrinks to radius 1; Oil Runners refill to 6/6.',
        'Terrain: High Ground grants +1 Range & +1 DMG. Water adds +1 Move cost. Lit Shrines heal +3 HP.',
        'Oil Barrels: Attack or shoot a barrel to ignite a 3x3 burning light pool for 2 rounds.',
        'Controls: Click or Arrows/WASD to aim, Enter to confirm, 1/2 to toggle Ability, Tab for next unit, Space to wait, M to mute.',
      ];
      ctx.textAlign = 'left';
      ctx.font = '14px "Trebuchet MS", Verdana, sans-serif';
      bullets.forEach((b, idx) => {
        ctx.fillStyle = '#9c5c0e';
        ctx.fillRect(316, 224 + idx * 54, 8, 8);
        ctx.fillStyle = PALETTE.ink;
        wrapText(ctx, b, 336, 233 + idx * 54, 632, 19, 2);
      });

      drawButton(ctx, {
        id: 'close_howto',
        x: 540,
        y: 562,
        w: 200,
        h: 46,
        label: 'GOT IT',
        action: 'toggle_howto',
        primary: true,
        hover: app.hoverZone === 'close_howto',
      });
      ctx.restore();
    }
  }

  function wrapText(ctx2, str, x, y, maxWidth, lineHeight, maxLines = 4) {
    const words = String(str || '').split(' ');
    let line = '';
    let lineIndex = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx2.measureText(test).width > maxWidth && line) {
        ctx2.fillText(line, x, y + lineIndex * lineHeight);
        line = words[i];
        lineIndex += 1;
        if (lineIndex >= maxLines - 1) break;
      } else {
        line = test;
      }
    }
    if (line && lineIndex < maxLines) {
      ctx2.fillText(line, x, y + lineIndex * lineHeight);
    }
  }

  function render(app, time = 0) {
    hitZones.length = 0;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    if (app.screen === 'play') renderPlayScreen(app, time);
    else if (app.screen === 'maps') renderMapsScreen(app, time);
    else if (app.screen === 'roster') renderRosterScreen(app, time);
    else renderStartScreen(app, time);
  }

  return {
    WIDTH: CANVAS_WIDTH,
    HEIGHT: CANVAS_HEIGHT,
    hitZones,
    screenToTile,
    tileToScreen,
    render,
  };
}
