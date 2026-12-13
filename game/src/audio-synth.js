// Pure WebAudio synthesizer for Lantern Grid: footsteps, lantern chimes, spear hits,
// bell resonance, barrel ignition, reveal shimmer, and victory/defeat cadences.

export function createAudioSynth() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone({ freq = 440, endFreq = null, duration = 0.14, type = 'triangle', gain = 0.12, delay = 0 }) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noiseBurst({ duration = 0.12, gain = 0.08, filterFreq = 900, delay = 0 }) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const bufferSize = Math.floor(ac.sampleRate * duration);
    const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.45));
    }
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    src.start(now);
  }

  return {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    playStep(lit = true) {
      tone({ freq: lit ? 240 : 155, endFreq: lit ? 130 : 88, duration: 0.08, type: 'triangle', gain: 0.09 });
    },
    playSelect() {
      tone({ freq: 520, endFreq: 660, duration: 0.07, type: 'sine', gain: 0.07 });
    },
    playLanternChime() {
      tone({ freq: 587.3, duration: 0.28, type: 'sine', gain: 0.1 });
      tone({ freq: 880, duration: 0.34, type: 'triangle', gain: 0.06, delay: 0.05 });
    },
    playSpearHit() {
      noiseBurst({ duration: 0.09, gain: 0.11, filterFreq: 1600 });
      tone({ freq: 210, endFreq: 68, duration: 0.14, type: 'sawtooth', gain: 0.1 });
    },
    playBellToll() {
      tone({ freq: 392, duration: 0.55, type: 'sine', gain: 0.13 });
      tone({ freq: 784, duration: 0.42, type: 'triangle', gain: 0.07 });
      tone({ freq: 1174.6, duration: 0.25, type: 'sine', gain: 0.04, delay: 0.02 });
    },
    playBarrelIgnite() {
      noiseBurst({ duration: 0.22, gain: 0.14, filterFreq: 650 });
      tone({ freq: 160, endFreq: 420, duration: 0.2, type: 'sawtooth', gain: 0.09 });
      tone({ freq: 660, duration: 0.26, type: 'sine', gain: 0.08, delay: 0.08 });
    },
    playReveal() {
      tone({ freq: 440, duration: 0.16, type: 'sine', gain: 0.08 });
      tone({ freq: 659.2, duration: 0.22, type: 'triangle', gain: 0.08, delay: 0.06 });
    },
    playVictory() {
      const notes = [392, 493.9, 587.3, 784];
      notes.forEach((f, idx) => tone({ freq: f, duration: 0.35, type: 'triangle', gain: 0.1, delay: idx * 0.1 }));
    },
    playDefeat() {
      const notes = [349.2, 311.1, 261.6, 196];
      notes.forEach((f, idx) => tone({ freq: f, duration: 0.36, type: 'sawtooth', gain: 0.08, delay: idx * 0.12 }));
    },
  };
}
