// Draws a Game with Three.js (loaded as a global in index.html). Reads the game, never changes it.
import { dot, cross, unit, checker } from './planet.js';
import { SUB } from './game.js';
const T = window.THREE;
const V = a => new T.Vector3(a[0], a[1], a[2]);
const UP = new T.Vector3(0, 1, 0);
// Where the cursor sits on screen: tilted towards the top so hills are seen from the side.
const AIM = new T.Vector3(0, 0.42, 0.907).normalize();
const COLORS = { 0: '#ff9a3c', 1: '#8a4fd8', 2: '#1fb59a', peak: '#5a5f86', hole: '#120a26' };
const rnd = n => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };

export class View {
  constructor(canvas, sky) {
    this.gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.canvas = canvas; this.retro = true; this.zoom = null;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(36, 1, 0.01, 50);
    this.scene.add(new T.HemisphereLight(0xdfe6ff, 0x8a6fc0, 0.85));
    const sun = new T.DirectionalLight(0xfff0d8, 0.95); sun.position.set(-3.5, 4, 3); this.scene.add(sun);
    this.look = new T.Quaternion(); this.shakeTime = 0;
    this.parts = Array.from({ length: 140 }, () => {
      const m = new T.Mesh(new T.SphereGeometry(1, 6, 5), new T.MeshBasicMaterial({ transparent: true }));
      m.visible = false; m.life = 0; m.vel = new T.Vector3(); return m;
    });
    paintSky(sky);
  }

  load(game) {
    if (this.root) { this.scene.remove(this.root); this.root.traverse(o => { if (!this.parts.includes(o)) o.geometry?.dispose(); }); }
    const p = game.planet, N = p.N;
    this.game = game; this.look.identity(); this.zoom = null; this.version = -1;
    this.tiles = N / SUB; this.step = Math.min(0.12, 0.85 / this.tiles); this.size = Math.PI / 2 / this.tiles;
    this.root = new T.Group(); this.scene.add(this.root); this.parts.forEach(m => { m.visible = false; this.root.add(m); });
    this.shown = Float32Array.from(game.h, (h, c) => game.peak[c] ? 2.6 : h);
    this.wasWet = new Uint8Array(p.count).fill(1); this.buildMesh(p); this.paint(true); this.shape();

    this.ghost = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide }));
    this.ghost.renderOrder = 2; this.ghost.frustumCulled = false; this.root.add(this.ghost);
    this.swarm = new T.Group(); this.root.add(this.swarm);
    this.bow = new T.Group(); this.root.add(this.bow);
    ['#ff4f8b', '#ff9a3c', '#ffe14d', '#4dea9a', '#3fb8ff', '#9a6bff'].forEach((color, i) => {
      const g = new T.TorusGeometry(1.5 - i * 0.034, 0.018, 6, 70, 2); g.rotateZ(Math.PI / 2 - 1);
      this.bow.add(new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false })));
    });
    this.turn = this.wanted(); this.resize();
  }

  // Each cell owns a small patch of points. Every point blends the heights of the 9 cells around it,
  // which gives rounded hills that join up across face edges.
  buildMesh(p) {
    const N = p.N, S = this.S = N <= 12 ? 6 : N <= 24 ? 4 : N <= 50 ? 2 : 1, R = this.R = (S + 1) ** 2, n = p.count * R;
    const dirs = this.dirs = new Float32Array(n * 3), idx = this.idx = new Uint32Array(n * 9), wt = this.wt = new Float32Array(n * 9), gr = this.gr = new Float32Array(n * 27);
    const mid = Array.from({ length: p.count }, (_, c) => p.dir(c)), gap = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    // Cells are smaller near the corners, so each one blends over its own size.
    const sharp = mid.map((m, c) => 1 / (2 * 0.34 ** 2 * (gap(m, mid[p.near[c * 4]]) + gap(m, mid[p.near[c * 4 + 1]]) + gap(m, mid[p.near[c * 4 + 2]]) + gap(m, mid[p.near[c * 4 + 3]])) / 4));
    const tri = new Uint32Array(p.count * S * S * 6);
    let o = 0, t = 0;
    for (let c = 0; c < p.count; c++) {
      const f = Math.floor(c / (N * N)), [i, j] = p.ij(c), set = new Set([c]);
      for (let k = 0; k < 4; k++) { const d = p.near[c * 4 + k]; set.add(d); }
      const { u, v } = p.face(c);
      for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) set.add(p.walk({ c, a: u, b: v }, x, y).c);
      const around = [...set], base = o;
      for (let x = 0; x <= S; x++) for (let y = 0; y <= S; y++, o++) {
        const d = p.gridDir(f, i + x / S, j + y / S); dirs.set(d, o * 3);
        const w = around.map(q => Math.exp(-sharp[q] * gap(d, mid[q])));
        const sum = w.reduce((a, b) => a + b, 0), mean = [0, 0, 0];
        w.forEach((e, q) => { w[q] = e / sum; for (let a = 0; a < 3; a++) mean[a] += w[q] * sharp[around[q]] * (mid[around[q]][a] - d[a]); });
        for (let q = 0; q < 9; q++) {
          idx[o * 9 + q] = around[q] ?? c; if (q >= around.length) continue;
          wt[o * 9 + q] = w[q];
          for (let a = 0; a < 3; a++) gr[(o * 9 + q) * 3 + a] = w[q] * 2 * (sharp[around[q]] * (mid[around[q]][a] - d[a]) - mean[a]);
        }
      }
      for (let x = 0; x < S; x++) for (let y = 0; y < S; y++) {
        const a = base + x * (S + 1) + y, b = a + S + 1;
        tri.set([a, b, b + 1, a, b + 1, a + 1], t); t += 6;
      }
    }
    this.squares = checker(p, SUB);
    const mesh = (colors, material) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('normal', new T.BufferAttribute(new Float32Array(dirs), 3));
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * colors), colors));
      g.setIndex(new T.BufferAttribute(tri, 1));
      const m = new T.Mesh(g, material); m.frustumCulled = false; this.root.add(m); return m;
    };
    this.ground = mesh(3, new T.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0x1c1626 }));
    this.water = mesh(4, new T.MeshPhongMaterial({ vertexColors: true, transparent: true, shininess: 160, specular: 0x6f8fb0, depthWrite: false }));
    this.water.renderOrder = 1;
  }
  paint(all) {
    const { planet: p, peak, hole, holeVersion } = this.game; if (!all && holeVersion === this.holes) return; this.holes = holeVersion;
    if (all) this.tint = new Float32Array(p.count * 3);
    const C = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, new T.Color(v)]));
    for (let c = 0; c < p.count; c++) {
      const q = hole[c] ? C.hole : peak[c] ? C.peak : C[this.squares[c]];
      this.tint.set([q.r, q.g, q.b], c * 3);
    }
  }
  shape() {
    const { dirs, idx, wt, gr, shown, step, tint, R, game: { peak, hole } } = this, g = this.ground.geometry, P = g.attributes.position.array, M = g.attributes.normal.array, C = g.attributes.color.array;
    for (let o = 0, n = P.length / 3; o < n; o++) {
      let h = 0, x = 0, y = 0, z = 0;
      for (let q = o * 9; q < o * 9 + 9; q++) { const e = shown[idx[q]]; if (e) { h += wt[q] * e; x += gr[q * 3] * e; y += gr[q * 3 + 1] * e; z += gr[q * 3 + 2] * e; } }
      const a = dirs[o * 3], b = dirs[o * 3 + 1], c = dirs[o * 3 + 2], r = 1 + h * step, k = step / r, t = 1 + (x * a + y * b + z * c) * k;
      P[o * 3] = a * r; P[o * 3 + 1] = b * r; P[o * 3 + 2] = c * r;
      const nx = a * t - x * k, ny = b * t - y * k, nz = c * t - z * k, m = Math.hypot(nx, ny, nz);
      // Light slopes as if they were gentler. With the true normal, a slope facing away from the sun
      // turns almost black and reads as a pit; the even dark edge below marks slopes instead.
      const sx = nx / m + a * 0.9, sy = ny / m + b * 0.9, sz = nz / m + c * 0.9, sm = Math.hypot(sx, sy, sz);
      M[o * 3] = sx / sm; M[o * 3 + 1] = sy / sm; M[o * 3 + 2] = sz / sm;
      // Flat ground is muted, higher land is brighter and paler, and slopes get a dark edge.
      const cell = Math.floor(o / R), plain = peak[cell] || hole[cell], up = Math.max(0, h);
      const pale = plain ? 0 : Math.min(0.6, up * 0.17), slope = Math.sqrt(Math.max(0, 1 - ((nx * a + ny * b + nz * c) / m) ** 2));
      const lit = (plain ? 1 : 0.62 + 0.38 * Math.min(1, up)) * (1 - 0.38 * slope);
      C[o * 3] = (tint[cell * 3] * (1 - pale) + pale) * lit; C[o * 3 + 1] = (tint[cell * 3 + 1] * (1 - pale) + 0.95 * pale) * lit; C[o * 3 + 2] = (tint[cell * 3 + 2] * (1 - pale) + 0.75 * pale) * lit;
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = true;
  }
  pool(time) {
    const { dirs, idx, wt, step, game: { h, w } } = this, g = this.water.geometry, P = g.attributes.position.array, C = g.attributes.color.array;
    const R = this.R; let changed = false;
    for (let cell = 0; cell < w.length; cell++) {
      // Only patches with water in or beside them need work, plus one last pass when they dry out.
      let wet = 0; for (let q = cell * R * 9, e = q + 9; q < e; q++) if (w[idx[q]] > 0.015) { wet = 1; break; }
      if (!wet && !this.wasWet[cell]) continue;
      this.wasWet[cell] = wet; changed = true;
      for (let o = cell * R, end = o + R; o < end; o++) {
      let share = 0, level = 0, deep = 0;
      for (let q = o * 9; q < o * 9 + 9; q++) { const c = idx[q], e = w[c]; if (e > 0.015) { share += wt[q]; level += wt[q] * (h[c] + e); deep += wt[q] * e; } }
      const a = dirs[o * 3], b = dirs[o * 3 + 1], c = dirs[o * 3 + 2];
      let r = 0.93, d = 0;
      // Past the middle of a wall the wet share is tiny: tuck the sheet under the ground there.
      if (share > 0.004) { d = deep / share; r = 1 + (level / share + 0.03 + Math.sin(time * 2.4 + a * 19 + b * 23 + c * 17) * 0.03 * Math.min(1, d)) * step; }
      P[o * 3] = a * r; P[o * 3 + 1] = b * r; P[o * 3 + 2] = c * r;
      const k = Math.min(1, d / 2.5);
      C[o * 4] = 0.3 - 0.24 * k; C[o * 4 + 1] = 0.8 - 0.42 * k; C[o * 4 + 2] = 1; C[o * 4 + 3] = Math.min(0.85, 0.35 + d * 0.5);
      }
    }
    if (changed) g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
  }

  // Planet rotation that puts the cursor at AIM with its "up" heading pointing away from the viewer.
  wanted() {
    const { cursor, planet } = this.game, d = planet.dir(cursor.c);
    const east = planet.dir(planet.step(cursor, 0).c), west = planet.dir(planet.step(cursor, 2).c), along = east.map((x, i) => x - west[i]), k = dot(along, d);
    const a = unit(along.map((x, i) => x - k * d[i])), b = cross(d, a);
    const from = new T.Matrix4().makeBasis(V(a), V(b), V(d)).transpose();
    const right = new T.Vector3(1, 0, 0), to = new T.Matrix4().makeBasis(right, AIM.clone().cross(right), AIM);
    return new T.Quaternion().setFromRotationMatrix(to.multiply(from));
  }
  // Rebuilds the hovering piece and its landing mark.
  piece() {
    const { game, S, R, ground } = this, cells = game.covered(), kind = game.piece.kind, P = ground.geometry.attributes.position.array, out = [];
    for (const c of cells) for (let x = 0; x < S; x++) for (let y = 0; y < S; y++) {
      const a = c * R + x * (S + 1) + y, b = a + S + 1;
      for (const v of [a, b, b + 1, a, b + 1, a + 1]) out.push(P[v * 3] * 1.006, P[v * 3 + 1] * 1.006, P[v * 3 + 2] * 1.006);
    }
    this.ghost.geometry.setAttribute('position', new T.Float32BufferAttribute(out, 3));

    const s = this.size, single = kind === 'bomb' || kind === 'fireball', per = 2, look = LOOKS[kind], old = this.swarm.children, fresh = this.pieceShown !== game.piece.kind + game.pieces;
    this.pieceShown = game.piece.kind + game.pieces; this.ghost.material.color.set(MARK[kind]);
    if (fresh) { this.swarm.clear(); }
    const top = 1 + Math.max(0, ...cells.map(c => game.h[c] + game.w[c])) * this.step; this.base = top;
    const spots = [];
    if (single && cells.length) spots.push(cells.reduce((t, c) => t.add(V(game.planet.dir(c))), new T.Vector3()).normalize());
    else for (const c of cells) {
      const f = Math.floor(c / game.planet.N ** 2), [i, j] = game.planet.ij(c);
      for (let x = 0; x < per; x++) for (let y = 0; y < per; y++) spots.push(V(game.planet.gridDir(f, i + (x + 0.5) / per, j + (y + 0.5) / per)));
    }
    let k = 0;
    for (const d of spots) {
      let m = old[k++];
      if (!m) { m = new T.Mesh(look.geo, look.mat); m.scale.setScalar(s * (single ? 1.1 : 0.25)); m.dir = d.clone(); this.swarm.add(m); }
      m.want = d; m.visible = true;
    }
    for (; k < old.length; k++) old[k].visible = false;
  }

  burst(cells, color, n, up = 1) {
    for (let i = 0; i < n; i++) {
      const m = this.parts.find(q => q.life <= 0); if (!m || !cells.length) return;
      const c = cells[i % cells.length], d = V(this.game.planet.dir(c)), s = this.size;
      m.position.copy(d).multiplyScalar(1 + (this.game.h[c] + this.game.w[c]) * this.step);
      m.vel.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(s * 4).addScaledVector(d, s * (3 + Math.random() * 5) * up);
      m.scale.setScalar(s * (0.06 + Math.random() * 0.1)); m.material.color.set(color); m.life = m.full = 0.5 + Math.random() * 0.5; m.visible = true;
    }
  }
  event(e) {
    if (e.type === 'land') { const [color, n] = { upper: ['#ffcf8a', 14], downer: ['#c79bff', 14], water: ['#8fe2ff', 34], bomb: ['#ff7a2e', 40], fireball: ['#fff0c0', 50] }[e.kind]; this.burst(e.cells, color, n); }
    if (e.type === 'quake') { this.shakeTime = 0.9; const g = this.game, c = []; for (let i = 0; i < 60; i++) c.push(Math.floor(Math.random() * g.h.length)); this.burst(c, '#d8b08a', 60); }
  }
  // Screen angle towards the worst leak when it is out of sight, otherwise null.
  leakArrow() {
    const g = this.game; if (g.leakRate < 0.15 || g.leakCell < 0) return null;
    const d = V(g.planet.dir(g.leakCell)).applyQuaternion(this.root.quaternion);
    return d.z > 0.3 ? null : Math.atan2(d.x, d.y);
  }
  drag(dx, dy) { this.look.premultiply(new T.Quaternion().setFromEuler(new T.Euler(dy * 0.006, dx * 0.006, 0))); }
  recentre() { this.look.identity(); }
  // Direction on the planet under a screen point, or null.
  pick(x, y) {
    const b = this.canvas.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera({ x: (x - b.left) / b.width * 2 - 1, y: 1 - (y - b.top) / b.height * 2 }, this.cam);
    const hit = ray.ray.intersectSphere(new T.Sphere(new T.Vector3(), 1 + this.step), new T.Vector3());
    return hit && hit.applyQuaternion(this.root.quaternion.clone().invert()).normalize().toArray();
  }
  get up() { const { cursor, planet } = this.game, q = this.root.quaternion.clone().invert(); return AIM.clone().cross(new T.Vector3(1, 0, 0)).applyQuaternion(q).toArray(); }
  resize() {
    const w = innerWidth, h = innerHeight, k = this.retro ? Math.min(1, 400 / h) : Math.min(devicePixelRatio, 2);
    this.gl.setPixelRatio(1); this.gl.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  frame(dt, time) {
    const { game } = this; if (!game) return;
    const ease = k => 1 - Math.exp(-k * dt);
    let moving = false;
    for (let c = 0; c < this.shown.length; c++) {
      const want = game.hole[c] ? -1.5 : game.peak[c] ? 2.6 : game.h[c], gap = want - this.shown[c];
      if (gap) { moving = true; this.shown[c] = Math.abs(gap) < 0.01 ? want : this.shown[c] + gap * ease(12); }
    }
    if (moving) this.shape();
    if (moving || this.version !== game.version) { this.paint(false); this.piece(); this.version = game.version; }
    this.pool(time);

    this.turn.slerp(this.wanted(), ease(11));
    this.root.quaternion.copy(this.look).multiply(this.turn);
    this.shakeTime = Math.max(0, this.shakeTime - dt);
    const j = this.shakeTime * 0.05; this.root.position.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, 0);

    const alt = game.fall >= 0 ? (1 - game.fall ** 2) : 1, height = this.size * (1.9 * alt + 0.15) + Math.sin(time * 3) * this.size * 0.07 * alt;
    this.high = (this.high ?? this.base) + (this.base - (this.high ?? this.base)) * ease(12);
    for (const m of this.swarm.children) if (m.want) { m.dir.lerp(m.want, ease(16)).normalize(); m.position.copy(m.dir).multiplyScalar(this.high + height); m.quaternion.setFromUnitVectors(UP, m.dir); }

    const glow = game.rainbow ? 0.65 : 0;
    if (game.rainbow) this.bow.quaternion.slerp(new T.Quaternion().setFromUnitVectors(UP, V(game.planet.dir(game.rainbow.cells[game.rainbow.cells.length >> 1]))), ease(3));
    for (const m of this.bow.children) { m.material.opacity += (glow - m.material.opacity) * ease(2); m.visible = m.material.opacity > 0.01; }
    if (game.leakRate > 0.3 && Math.random() < 0.4) this.burst([game.leakCell], '#8fe2ff', 1, 0.6);
    for (const m of this.parts) if (m.life > 0) {
      m.life -= dt; m.visible = m.life > 0; m.vel.addScaledVector(m.position.clone().normalize(), -this.size * 16 * dt); m.position.addScaledVector(m.vel, dt); m.material.opacity = Math.max(0, m.life / m.full);
    }

    const auto = this.tiles <= 14 ? 5 : 1.4 + 50 / this.tiles, dist = Math.max(0.35, this.zoom ?? auto);
    const near = Math.min(1, Math.max(0, (5 - dist) / 3)), at = AIM.clone().multiplyScalar(near).add(new T.Vector3(0, 0.12 * (1 - near), 0));
    this.cam.position.copy(at).add(new T.Vector3(0, 0.03, 1).multiplyScalar(this.cam.aspect < 1 ? dist / this.cam.aspect : dist));
    this.cam.lookAt(at); this.dist = dist;
    this.gl.render(this.scene, this.cam);
  }
}

const phong = (color, emissive) => new T.MeshPhongMaterial({ color, emissive, shininess: 80, specular: 0xffffff });
const flipped = g => { g.rotateX(Math.PI); return g; };
const LOOKS = {
  upper: { geo: new T.ConeGeometry(0.42, 1.5, 6), mat: phong(0xf4ffe0, 0x1f9a3a) },
  downer: { geo: flipped(new T.ConeGeometry(0.42, 1.5, 6)), mat: phong(0xffd0e4, 0xc01858) },
  water: { geo: new T.SphereGeometry(0.46, 10, 8), mat: phong(0x9fe4ff, 0x0f5fd0) },
  bomb: { geo: new T.IcosahedronGeometry(0.42, 1), mat: phong(0x454060, 0x140a20) },
  fireball: { geo: new T.IcosahedronGeometry(0.44, 1), mat: phong(0xffe27a, 0xff4a10) },
};

const MARK = { upper: '#7dffa8', downer: '#ff7db4', water: '#6fd0ff', bomb: '#ffffff', fireball: '#ffd23c' };

function paintSky(cv) {
  const c = cv.getContext('2d'); cv.width = 240; cv.height = 150; const im = c.createImageData(240, 150);
  const at = (a, b) => rnd(a * 7.3 + b * 31.7 + 5), s = t => t * t * (3 - 2 * t);
  const ns = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  const mix = (p, q, k) => p.map((e, i) => e + (q[i] - e) * k);
  for (let y = 0; y < 150; y++) for (let x = 0; x < 240; x++) {
    let n = 0, a = 0.5; const q = ns(x / 40, y / 30) * 2;
    for (let o = 0; o < 5; o++) { n += a * Math.abs(ns(x / 42 * 2 ** o + q, y / 30 * 2 ** o + q) * 2 - 1); a *= 0.5; }
    const t = y / 150, k = mix(mix([32, 20, 82], [20, 92, 130], t), mix([214, 104, 178], [126, 214, 222], t), 1 - Math.min(1, n * 1.7));
    im.data.set([k[0], k[1], k[2], 255], (y * 240 + x) * 4);
  }
  c.putImageData(im, 0, 0);
}
