// Deterministic seeded PRNG (Mulberry32) for reproducible battles, AI, and shot presets.

export function createRng(seed = 7) {
  let state = (Number(seed) >>> 0) || 1;
  return {
    seed: state,
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    chance(percent) {
      return this.next() * 100 < percent;
    },
    pick(list) {
      if (!list || list.length === 0) return null;
      return list[Math.floor(this.next() * list.length)];
    },
    getState() {
      return state;
    },
  };
}
