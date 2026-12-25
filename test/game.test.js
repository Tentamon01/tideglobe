import test from 'node:test';
import assert from 'node:assert/strict';
import { Planet, dot, cross, unit, checker } from '../src/planet.js';
import { Game, SUB } from '../src/game.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} should be about ${b}`);
const run = (g, seconds) => { for (let i = 0; i < seconds * 60; i++) g.tick(1 / 60); };
const calm = { dropTime: 0, seed: 7 };
const plain = v => v.map(x => x + 0);
// Builds a walled square basin around the cursor.
function basin(g, radius, height) {
  for (let x = -radius; x <= radius; x++) for (let y = -radius; y <= radius; y++)
    if (Math.max(Math.abs(x), Math.abs(y)) === radius) g.h[g.planet.walk(g.cursor, x, y).c] = height;
}
function pour(g, units) { g.w[g.cursor.c] += units; g.added += units; }
function place(g, kind) { g.piece = { kind, cells: [[0, 0]] }; g.drop(); run(g, 0.5); }

for (const N of [3, 5, 10, 17]) test(`planet of size ${N}: edges join up`, () => {
  const p = new Planet(N);
  for (let c = 0; c < p.count; c++) {
    const { u, v } = p.face(c);
    assert.equal(p.cellFromDir(p.dir(c)), c);
    for (let k = 0; k < 4; k++) {
      // Compare through the headings: stepping forward then turning back returns to the start.
      const f = p.step({ c, a: u, b: v }, k), back = p.step(f, (k + 2) % 4);
      assert.deepEqual([back.c, plain(back.a), plain(back.b)], [c, plain(u), plain(v)]);
      near(dot(cross(f.a, f.b), p.face(f.c).n), 1);
      assert.ok([0, 1, 2, 3].some(q => p.near[f.c * 4 + q] === c));
    }
  }
  for (let k = 0; k < 4; k++) {
    let f = { c: 1, a: p.face(1).u, b: p.face(1).v };
    for (let i = 0; i < 4 * N; i++) f = p.step(f, k);
    assert.equal(f.c, 1, 'walking straight circles the planet');
  }
});

test('grid lines cross face edges without a sharp bend', () => {
  const p = new Planet(20), tangent = (v, e) => { const k = dot(v, e); return unit(v.map((x, i) => x - k * e[i])); };
  for (let y = 0; y <= 20; y++) {
    const e = p.gridDir(0, 20, y), a = p.gridDir(0, 19.5, y), b = p.gridDir(1, 0.5, y);
    p.gridDir(1, 0, y).forEach((x, i) => near(x, e[i]));
    if (y < 2 || y > 18) continue; // under the corner peaks
    const turn = Math.acos(Math.min(1, -dot(tangent(a, e), tangent(b, e)))) * 180 / Math.PI;
    assert.ok(turn < 6, `${turn} degrees at ${y}`);
  }
});

test('no two touching squares share a colour, at any size', () => {
  for (let size = 3; size <= 24; size++) {
    const p = new Planet(size * SUB), color = checker(p, SUB);
    const square = c => { const [i, j] = p.ij(c); return [Math.floor(c / p.N ** 2), i >> 1, j >> 1].join(); };
    for (let c = 0; c < p.count; c++) for (let k = 0; k < 4; k++) { const d = p.near[c * 4 + k]; if (square(c) !== square(d)) assert.notEqual(color[c], color[d], `size ${size}`); }
  }
});

test('no water appears or vanishes over a random game', () => {
  for (const size of [5, 10]) {
    const g = new Game({ size, seed: 3, dropTime: 0, bar: 1e9 });
    for (let i = 0; i < 150; i++) {
      for (let m = 0; m < 5; m++) g.move(Math.floor(g.rnd() * 4));
      g.rotate(1); g.drop(); run(g, 1);
    }
    assert.ok(g.added > 50);
    near(g.surface + g.lost + g.evaporated, g.added);
    assert.ok(g.w.every(x => x >= 0));
  }
});

test('a walled lake holds its water, levels out and scores', () => {
  const g = new Game(calm); basin(g, 2, 3); pour(g, 9); run(g, 20);
  near(g.lost, 0); assert.equal(g.lakes.length, 1); near(g.lakes[0].volume, 9);
  for (const c of g.lakes[0].cells) near(g.w[c], 1, 0.01);
  g.drop(); run(g, 0.5); assert.ok(g.score > 0);
});

test('water with no walls goes to the water bar', () => {
  const g = new Game(calm); pour(g, 9); run(g, 40);
  near(g.lost, 9, 0.01); assert.equal(g.lakes.length, 0); assert.ok(g.bar > 0);
});

test('a gap in the wall drains the lake', () => {
  const g = new Game(calm); basin(g, 2, 3); g.h[g.planet.walk(g.cursor, 2, 0).c] = 0; pour(g, 9); run(g, 40);
  assert.ok(g.lost > 7);
});

test('a bomb hole drains a lake and an upper patches it', () => {
  const g = new Game(calm); basin(g, 2, 3); pour(g, 9); run(g, 5);
  place(g, 'bomb'); assert.equal(g.hole[g.cursor.c], 1); run(g, 20);
  assert.ok(g.lost > 8);
  place(g, 'upper'); assert.equal(g.hole[g.cursor.c], 0);
});

test('a fireball empties a lake and lowers the water bar', () => {
  const g = new Game(calm); pour(g, 20); run(g, 60); basin(g, 2, 3); pour(g, 9); run(g, 2);
  const before = g.bar; place(g, 'fireball');
  near(g.evaporated, 9, 0.01); assert.ok(g.bar < before);
});

test('one move shifts a piece by half a square', () => {
  const g = new Game(calm); place(g, 'upper'); g.move(0); place(g, 'upper');
  const row = [0, 1, 2, 3].map(x => g.h[g.planet.walk(g.cursor, x - 1, 0).c]);
  assert.equal(SUB, 2); assert.deepEqual(row, [1, 2, 1, 0]);
});

test('too much land sets off an earthquake', () => {
  const g = new Game({ ...calm, quakeLimit: 0.02 });
  for (let i = 0; i < 6; i++) { g.drop(); run(g, 0.5); }
  assert.ok(g.events.some(e => e.type === 'quake'));
});

test('a full water bar ends the game', () => {
  const g = new Game(calm);
  for (let i = 0; i < 12 && !g.over; i++) { pour(g, 36); run(g, 25); }
  assert.ok(g.over);
});

test('the timer drops pieces by itself and speeds up', () => {
  const g = new Game({ dropTime: 1, dropTimeMin: 0.2, seed: 1, bar: 1e9 }); run(g, 30);
  assert.ok(g.pieces > 20); assert.ok(g.dropTime < 1);
});
