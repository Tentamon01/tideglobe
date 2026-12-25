// Game rules. Runs without a screen, so it can be tested in Node.
import { Planet, FACES } from './planet.js';

// A checkerboard square is SUB x SUB cells, so moving one cell shifts a piece by half a square.
export const SUB = 2;
const AREA = SUB * SUB;

// Every rule is a setting. Values marked "per cell" scale with the planet's surface.
export const DEFAULTS = {
  size: 10,             // checkerboard squares along each face edge
  peaks: true,
  hazards: true,        // bombs
  quakes: true,
  dropTime: 12,         // seconds, 0 = no timer
  dropTimeMin: 2.5,
  speedUp: 0.92,        // timer multiplier per level
  piecesPerLevel: 12,
  openingUppers: 6,
  maxHeight: 6,
  waterPerCell: 1,      // depth
  flow: 0.2,            // 0..0.25
  film: 0.15,           // water thinner than this is not held by walls and is lost to the bar
  drainRate: 0.08,      // units per second per cell
  bar: 0.15,            // lost water that fills the water bar, per cell
  quakeLimit: 0.45,     // land that sets off a quake, per cell
  rainbow: 0.04,        // lake volume that makes a rainbow, per cell
  fireball: 14,         // water evaporated, in squares of depth 1
  fireballRelief: 0.6,  // share of that taken off the water bar
  fallTime: 0.35,
  weights: { upper: 45, downer: 10, water: 28, bomb: 6, fireball: 11 },
  seed: 0,              // 0 = random
};
const SHAPES = {
  upper: {
    line: [[-1, 0], [0, 0], [1, 0], [2, 0]],
    L: [[-1, 0], [0, 0], [1, 0], [1, 1]],
    T: [[-1, 0], [0, 0], [1, 0], [0, 1]],
    corner: [[0, 0], [1, 0], [0, 1]],
    bigCorner: [[-1, -1], [0, -1], [1, -1], [-1, 0], [-1, 1]],
    zigzag: [[-1, 0], [0, 0], [0, 1], [1, 1]],
    ring: [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]],
  },
  downer: { square: [[0, 0], [1, 0], [0, 1], [1, 1]], line: [[-1, 0], [0, 0], [1, 0]] },
  water: {
    plus: [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]],
    pool: [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]],
  },
  bomb: { dot: [[0, 0]] },
  fireball: { dot: [[0, 0]] },
};
const PEAK_HEIGHT = 7, STEP = 1 / 120;

export class Game {
  constructor(settings = {}) {
    this.s = { ...DEFAULTS, ...settings, weights: { ...DEFAULTS.weights, ...settings.weights } };
    const p = this.planet = new Planet(this.s.size * SUB), n = p.count;
    let seed = this.s.seed || Math.floor(Math.random() * 2 ** 31);
    this.rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
    this.h = new Float64Array(n);
    this.w = new Float64Array(n);
    this.delta = new Float64Array(n);
    this.hole = new Uint8Array(n);
    this.peak = new Uint8Array(n);
    if (this.s.peaks) for (let c = 0; c < n; c++) if (p.isCorner(c, SUB)) { this.peak[c] = 1; this.h[c] = PEAK_HEIGHT; }
    // Water ledger: added = on the surface + lost + evaporated.
    this.added = this.lost = this.evaporated = this.relief = 0;
    this.lakes = []; this.leakCell = -1; this.leakRate = 0;
    this.score = this.pieces = 0; this.level = 1;
    this.over = false; this.rainbow = null; this.events = [];
    this.clock = this.lakeClock = 0; this.fall = -1; this.version = this.holeVersion = 0;
    const m = Math.floor(p.N / 2);
    this.cursor = { c: m * p.N + m, a: FACES[0].u, b: FACES[0].v };
    this.next = this.pick();
    this.spawn();
  }
  get dropTime() { return this.s.dropTime && Math.max(Math.min(this.s.dropTime, this.s.dropTimeMin), this.s.dropTime * this.s.speedUp ** (this.level - 1)); }
  get bar() { return (this.lost - this.relief) / (this.s.bar * this.planet.count); }
  get land() { let t = 0; for (let c = 0; c < this.h.length; c++) if (!this.peak[c]) t += this.h[c]; return t; }
  get quake() { return this.land / (this.s.quakeLimit * this.planet.count); }
  get surface() { let t = 0; for (const x of this.w) t += x; return t; }

  pick() {
    let kind = 'upper';
    if (this.pieces + (this.piece ? 1 : 0) >= this.s.openingUppers) {
      const W = Object.entries(this.s.weights).filter(([k]) => this.s.hazards || k !== 'bomb');
      let r = this.rnd() * W.reduce((t, [, w]) => t + w, 0);
      kind = W.find(([, w]) => (r -= w) < 0)?.[0] ?? 'upper';
    }
    const all = Object.values(SHAPES[kind]);
    return { kind, cells: all[Math.floor(this.rnd() * all.length)] };
  }
  get ready() { return !this.over && this.fall < 0; }
  spawn() { this.piece = this.next; this.next = this.pick(); this.timer = this.dropTime; this.fall = -1; this.version++; }
  move(k) { if (this.ready) { this.cursor = this.planet.step(this.cursor, k); this.version++; } }
  jump(c, up) { if (this.ready) { this.cursor = this.planet.frameAt(c, up); this.version++; } }
  rotate(d) { if (this.ready) { this.piece = { ...this.piece, cells: this.piece.cells.map(([x, y]) => d > 0 ? [y, -x] : [-y, x]) }; this.version++; } }
  drop() { if (this.ready) this.fall = 0; }
  // Cells under the piece. Near a corner two squares can fold onto the same cell, so duplicates are dropped.
  covered() {
    const out = new Set();
    for (const [x, y] of this.piece.cells) for (let i = 0; i < SUB; i++) for (let j = 0; j < SUB; j++) out.add(this.planet.walk(this.cursor, x * SUB + i, y * SUB + j).c);
    return [...out].filter(c => !this.peak[c]);
  }

  settle() {
    const { h, w, hole, planet, s } = this, cells = this.covered(), kind = this.piece.kind;
    if (kind === 'upper') for (const c of cells) { if (hole[c]) hole[c] = 0; else h[c] = Math.min(s.maxHeight, h[c] + 1); }
    if (kind === 'downer') for (const c of cells) h[c] = Math.max(0, h[c] - 1);
    if (kind === 'water') for (const c of cells) { w[c] += s.waterPerCell; this.added += s.waterPerCell; }
    if (kind === 'bomb') {
      const rim = new Set();
      for (const c of cells) { hole[c] = 1; h[c] = 0; for (let k = 0; k < 4; k++) rim.add(planet.near[c * 4 + k]); }
      for (const d of rim) if (!this.peak[d]) h[d] = Math.max(0, h[d] - 1);
    }
    if (kind === 'fireball') this.burn(cells);
    this.holeVersion++;
    this.pieces++;
    this.findLakes();
    const held = this.lakes.reduce((t, l) => t + l.volume, 0) / AREA, gain = Math.round(held * this.lakes.length * (this.rainbow ? 2 : 1));
    this.score += gain;
    this.events.push({ type: 'land', kind, cells, gain });
    if (this.pieces % s.piecesPerLevel === 0) { this.level++; this.events.push({ type: 'level' }); }
    if (s.quakes && this.quake >= 1) this.shake();
    this.spawn();
  }
  burn(cells) {
    const list = cells.filter(c => this.w[c] >= 0.05), seen = new Set(list);
    if (!list.length) { for (const c of cells) this.h[c] = Math.max(0, this.h[c] - 1); return; }
    for (const x of list) for (let k = 0; k < 4; k++) { const d = this.planet.near[x * 4 + k]; if (!seen.has(d) && this.w[d] >= 0.05) { seen.add(d); list.push(d); } }
    const volume = list.reduce((t, x) => t + this.w[x], 0), gone = Math.min(volume, this.s.fireball * AREA);
    for (const x of list) this.w[x] *= 1 - gone / volume;
    this.evaporated += gone;
    this.relief = Math.min(this.lost, this.relief + gone * this.s.fireballRelief);
  }
  shake() {
    for (let c = 0; c < this.h.length; c++) if (!this.peak[c] && this.h[c] > 0 && this.rnd() < 0.45) this.h[c] = Math.max(0, this.h[c] - 1 - Math.floor(this.rnd() * 2));
    this.events.push({ type: 'quake' });
  }

  // Water moves to lower neighbours; each cell gives away at most what it holds.
  flow(dt) {
    const { h, w, delta, hole, planet: { near }, s } = this, n = w.length;
    delta.fill(0);
    for (let c = 0; c < n; c++) {
      if (w[c] <= 0) continue;
      const level = h[c] + w[c];
      for (let k = 0; k < 4; k++) {
        const d = near[c * 4 + k], drop = level - (hole[d] ? -1 : h[d] + w[d]);
        if (drop > 0) { const q = Math.min(w[c] / 4, drop * s.flow); delta[c] -= q; delta[d] += q; }
      }
    }
    let sum = 0, most = 0, where = -1;
    for (let c = 0; c < n; c++) {
      w[c] = Math.max(0, w[c] + delta[c]);
      const q = hole[c] ? w[c] : w[c] < s.film ? Math.min(w[c], s.drainRate * dt) : 0;
      if (q > 0) { w[c] -= q; sum += q; if (q > most) { most = q; where = c; } }
    }
    this.lost += sum;
    if (where >= 0) this.leakCell = where;
    this.leakRate += (sum / dt / AREA - this.leakRate) * 0.025;
  }
  // A lake is a connected body of water that no neighbour lies below.
  findLakes() {
    const { h, w, hole, planet: { near, count }, s } = this, deep = s.film * 1.3, seen = new Uint8Array(count);
    this.lakes = [];
    for (let c0 = 0; c0 < count; c0++) {
      if (seen[c0] || w[c0] < deep) continue;
      seen[c0] = 1; const list = [c0]; let closed = true, volume = 0;
      for (const c of list) {
        volume += w[c]; if (hole[c]) closed = false;
        for (let k = 0; k < 4; k++) {
          const d = near[c * 4 + k];
          if (w[d] >= deep) { if (!seen[d]) { seen[d] = 1; list.push(d); } }
          else if (hole[d] || h[d] + w[d] < h[c] + w[c] - 0.08) closed = false;
        }
      }
      if (closed && volume >= AREA) this.lakes.push({ volume, cells: list });
    }
    const big = this.lakes.reduce((a, b) => b.volume > (a?.volume ?? 0) ? b : a, null), was = this.rainbow;
    this.rainbow = big && big.volume >= s.rainbow * count ? big : null;
    if (this.rainbow && !was) this.events.push({ type: 'rainbow' });
  }
  tick(dt) {
    if (this.over) return;
    if (this.fall >= 0) { this.fall += dt / this.s.fallTime; if (this.fall >= 1) this.settle(); }
    else if (this.s.dropTime) { this.timer -= dt; if (this.timer <= 0) this.drop(); }
    this.clock += dt;
    while (this.clock >= STEP) { this.clock -= STEP; this.flow(STEP); }
    this.lakeClock += dt;
    if (this.lakeClock > 0.25) { this.lakeClock = 0; this.findLakes(); }
    if (this.bar >= 1) { this.over = true; this.events.push({ type: 'over' }); }
  }
}
