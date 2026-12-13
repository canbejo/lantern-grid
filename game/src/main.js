// Application entry point: wires canvas, DPR scaling, deterministic ?shot= presets,
// enemy AI turn pacing, audio synthesis, campaign persistence, and input controls.

import { createAudioSynth } from './audio-synth.js';
import { createBattleState, loadCampaignProgress, recordCampaignOutcome, stepAIActivation } from './game-state.js';
import { attachInputControls } from './input-controls.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH, createRenderer } from './renderer.js';
import { buildShotPreset } from './shot-presets.js';

const canvas = document.getElementById('stage');
const dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = CANVAS_WIDTH * dpr;
canvas.height = CANVAS_HEIGHT * dpr;
const ctx = canvas.getContext('2d');
ctx.scale(dpr, dpr);

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const seedParam = Number(params.get('seed')) || 7;

const audio = createAudioSynth();
const renderer = createRenderer(canvas);

const preset = shotParam ? buildShotPreset(shotParam, seedParam) : null;

const app = {
  screen: preset ? preset.screen : 'start',
  progress: preset ? preset.progress : loadCampaignProgress(),
  battle: preset ? preset.battle : createBattleState('e01', seedParam),
  selectedMapIndex: preset?.selectedMapIndex ?? 0,
  selectedEncounterIndex: preset?.selectedEncounterIndex ?? 0,
  selectedUnitIndex: preset?.selectedUnitIndex ?? 0,
  showHowToPlay: preset?.showHowToPlay ?? false,
  isDeterministicShot: Boolean(preset),
  audio,
  mouse: { x: 0, y: 0 },
  hoverZone: null,
  aiCooldown: 0,
  outcomeRecorded: false,
};

function startEncounter(encounterId) {
  app.isDeterministicShot = false;
  app.battle = createBattleState(encounterId, seedParam);
  app.screen = 'play';
  app.aiCooldown = 0.35;
  app.outcomeRecorded = false;
  audio.playLanternChime();
}

function goToScreen(name) {
  app.screen = name;
  app.showHowToPlay = false;
}

attachInputControls({ canvas, app, renderer, audio, startEncounter, goToScreen });

let lastTs = performance.now();

function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  if (app.screen === 'play' && app.battle && !app.isDeterministicShot) {
    const state = app.battle;

    // Tick visual FX & callouts
    for (let i = state.fx.length - 1; i >= 0; i--) {
      state.fx[i].ttl -= dt;
      if (state.fx[i].ttl <= 0) state.fx.splice(i, 1);
    }
    if (state.callout && state.callout.ttl > 0 && state.callout.ttl < 50) {
      state.callout.ttl -= dt;
      if (state.callout.ttl <= 0) state.callout = null;
    }

    // Record campaign victory/defeat once
    if (state.outcome.status !== 'ongoing' && !app.outcomeRecorded) {
      app.outcomeRecorded = true;
      if (state.outcome.status === 'victory') {
        recordCampaignOutcome(app.progress, state);
        audio.playVictory();
      } else {
        audio.playDefeat();
      }
    }

    // Step enemy AI smoothly when an enemy unit is active
    if (state.outcome.status === 'ongoing') {
      const active = state.units.find((u) => u.id === state.activeUnitId && u.alive);
      if (active && active.team === 'enemy') {
        app.aiCooldown -= dt;
        if (app.aiCooldown <= 0) {
          const res = stepAIActivation(state);
          if (res?.decision?.action?.kind === 'attack') audio.playSpearHit();
          else if (res?.decision?.action?.kind === 'ability') audio.playBellToll();
          else audio.playStep(false);
          app.aiCooldown = 0.48;
        }
      } else {
        app.aiCooldown = 0.42;
      }
    }
  }

  renderer.render(app, app.isDeterministicShot ? 0 : ts / 1000);
  requestAnimationFrame(frame);
}

// Render immediately once for crisp first paint (especially in headless Chromium shots)
renderer.render(app, 0);
window.__LANTERN_GRID_READY__ = true;
requestAnimationFrame(frame);
