// Cube-sphere topology: six N x N grids puffed into a ball. No drawing, no game rules.
export const FACES = [
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const neg = a => [-a[0], -a[1], -a[2]];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = a => { const m = Math.hypot(a[0], a[1], a[2]); return [a[0] / m, a[1] / m, a[2] / m]; };
const warp = x => Math.tan(x * Math.PI / 4);

// Shape of one face, as a K x K table of directions in the face's own axes (u, v, n). Six plain grids meet at
// sharp angles, so every point is relaxed to the average of its four neighbours, including those over the
// edge (mirror images, since all faces are alike). Grid lines then cross the edges without a bend.
const K = 64, W = K + 1;
const SHAPE = (() => {
  const g = [];
  for (let i = 0; i <= K; i++) for (let j = 0; j <= K; j++) g.push(unit([warp(2 * i / K - 1), warp(2 * j / K - 1), 1]));
  const at = (i, j) => {
    if (i < 0) { const [x, y, z] = g[W + j]; return [-z, y, -x]; }
    if (i > K) { const [x, y, z] = g[(K - 1) * W + j]; return [z, y, x]; }
    if (j < 0) { const [x, y, z] = g[i * W + 1]; return [x, -z, -y]; }
    if (j > K) { const [x, y, z] = g[i * W + K - 1]; return [x, z, y]; }
    return g[i * W + j];
  };
  for (let round = 0; round < 400; round++) for (let i = 0; i <= K; i++) for (let j = 0; j <= K; j++) {
    if (i % K === 0 && j % K === 0) continue;
    const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), me = g[i * W + j];
    const avg = unit([0, 1, 2].map(k => a[k] + b[k] + c[k] + d[k]));
    g[i * W + j] = unit(me.map((x, k) => x + 1.85 * (avg[k] - x)));
  }
  // Copy one eighth of the face to the rest, so that edges shared by two faces match exactly.
  return g.map((_, n) => {
    const i = Math.floor(n / W), j = n % W, p = Math.max(i, K - i), q = Math.max(j, K - j);
    let [x, y, z] = g[Math.max(p, q) * W + Math.min(p, q)];
    if (p === q) x = y = (x + y) / 2;
    if (Math.min(p, q) === K / 2) y = 0;
    if (Math.max(p, q) === K) { x = z = (x + z) / 2; if (p === q) y = x; }
    if (q > p) [x, y] = [y, x];
    return unit([i < K - i ? -x : x, j < K - j ? -y : y, z]);
  });
})();

export class Planet {
  constructor(N) {
    this.N = N;
    this.count = 6 * N * N;
    this.near = new Int32Array(this.count * 4);
    for (let c = 0; c < this.count; c++) {
      const { u, v } = this.face(c);
      for (let k = 0; k < 4; k++) this.near[c * 4 + k] = this.step({ c, a: u, b: v }, k).c;
    }
  }
  face(c) { return FACES[Math.floor(c / (this.N * this.N))]; }
  ij(c) { const r = c % (this.N * this.N); return [Math.floor(r / this.N), r % this.N]; }
  // True inside the k x k block at any corner of a face.
  isCorner(c, k = 1) { const end = i => i < k || i >= this.N - k; return this.ij(c).every(end); }
  // Integer position on the cube: the face normal component is N, the others are odd/even offsets.
  point(c) {
    const { n, u, v } = this.face(c), [i, j] = this.ij(c), N = this.N, s = 2 * i + 1 - N, t = 2 * j + 1 - N;
    return [0, 1, 2].map(k => n[k] * N + u[k] * s + v[k] * t);
  }
  cellAt(p) {
    const N = this.N, f = FACES.findIndex(F => dot(p, F.n) === N), F = FACES[f];
    return f * N * N + (dot(p, F.u) + N - 1) / 2 * N + (dot(p, F.v) + N - 1) / 2;
  }
  // A frame is a cell plus two headings (a = right, b = up). Stepping over a face edge folds the headings with it.
  step({ c, a, b }, k) {
    const e = [a, b, neg(a), neg(b)][k], N = this.N, p = this.point(c), n = this.face(c).n, along = dot(p, e);
    if (along + 2 <= N - 1) return { c: this.cellAt(p.map((x, i) => x + 2 * e[i])), a, b };
    const q = p.map((x, i) => x - N * n[i] - along * e[i] + (N - 1) * n[i] + N * e[i]);
    const h = k < 2 ? neg(n) : n;
    return { c: this.cellAt(q), a: k % 2 ? a : h, b: k % 2 ? h : b };
  }
  walk(frame, x, y) {
    let f = frame;
    for (let i = 0; i < Math.abs(x); i++) f = this.step(f, x > 0 ? 0 : 2);
    for (let i = 0; i < Math.abs(y); i++) f = this.step(f, y > 0 ? 1 : 3);
    return f;
  }
  dir(c) { const [i, j] = this.ij(c); return this.gridDir(Math.floor(c / (this.N * this.N)), i + 0.5, j + 0.5); }
  // Direction of a grid point (x, y in cell units, 0..N) on face f.
  gridDir(f, x, y) {
    const { n, u, v } = FACES[f], X = x / this.N * K, Y = y / this.N * K;
    const i = Math.min(K - 1, Math.floor(X)), j = Math.min(K - 1, Math.floor(Y)), s = X - i, t = Y - j;
    const A = SHAPE[i * W + j], B = SHAPE[(i + 1) * W + j], C = SHAPE[i * W + j + 1], D = SHAPE[(i + 1) * W + j + 1];
    const p = [0, 1, 2].map(k => (A[k] * (1 - s) + B[k] * s) * (1 - t) + (C[k] * (1 - s) + D[k] * s) * t);
    return unit([0, 1, 2].map(k => u[k] * p[0] + v[k] * p[1] + n[k] * p[2]));
  }
  cellFromDir(d) {
    let f = 0;
    FACES.forEach((F, k) => { if (dot(d, F.n) > dot(d, FACES[f].n)) f = k; });
    const F = FACES[f], m = dot(d, F.n), N = this.N;
    const g = w => Math.min(N - 1, Math.max(0, Math.floor((Math.atan(dot(d, w) / m) * 4 / Math.PI + 1) * N / 2)));
    // The estimate ignores the relaxed shape, so walk to the closest cell from there.
    let c = f * N * N + g(F.u) * N + g(F.v), best = dot(this.dir(c), d);
    for (let moved = true; moved;) {
      moved = false;
      for (let k = 0; k < 4; k++) { const q = this.near[c * 4 + k], e = dot(this.dir(q), d); if (e > best + 1e-12) { best = e; c = q; moved = true; break; } }
    }
    return c;
  }
  // Frame on cell c whose "up" best matches the given direction.
  frameAt(c, up) {
    const { n, u, v } = this.face(c);
    const b = [u, v, neg(u), neg(v)].reduce((p, q) => dot(q, up) > dot(p, up) ? q : p);
    return { c, a: cross(b, n), b };
  }
}

// Checkerboard colour (0, 1 or 2) of every cell, for squares of k x k cells.
// Three faces meet at each corner, so two colours always clash somewhere. With three colours, two per
// face and a different pair for each axis, a choice of phases exists where no two touching squares match.
export function checker(planet, k) {
  const { N, count, near } = planet, face = c => Math.floor(c / (N * N));
  const PAIR = [[0, 1], [1, 2], [2, 0]], AXIS = FACES.map(F => F.n.findIndex(x => x !== 0));
  const odd = c => { const [i, j] = planet.ij(c); return (Math.floor(i / k) + Math.floor(j / k)) & 1; };
  const joins = [];
  for (let c = 0; c < count; c++) for (let q = 0; q < 4; q++) { const d = near[c * 4 + q]; if (face(c) < face(d)) joins.push([face(c), odd(c), face(d), odd(d)]); }
  const color = (f, o, m) => PAIR[AXIS[f]][(o + (m >> f)) & 1];
  let best = 0, least = Infinity;
  for (let m = 0; m < 64 && least; m++) { const bad = joins.filter(([f, a, g, b]) => color(f, a, m) === color(g, b, m)).length; if (bad < least) { least = bad; best = m; } }
  return Uint8Array.from({ length: count }, (_, c) => color(face(c), odd(c), best));
}
