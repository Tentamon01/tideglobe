// Menu, controls, HUD and sound.
import { Game, DEFAULTS, SUB } from './game.js';
import { View } from './view.js';

const $ = id => document.getElementById(id);
const view = new View($('gl'), $('bg'));
let game = null, state = 'menu', muted = false, audio = null, toastTimer = 0;

// ---------- sound ----------
function tone(from, to, time, type = 'square', gain = 0.05, delay = 0) {
  if (muted || !audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + time);
}
const SOUND = {
  upper: () => tone(150, 330, 0.16), downer: () => tone(330, 120, 0.2), water: () => [0, 0.06, 0.12].forEach((d, i) => tone(500 + i * 170, 220, 0.18, 'sine', 0.09, d)),
  bomb: () => tone(160, 28, 0.6, 'sawtooth', 0.12), fireball: () => tone(900, 70, 0.5, 'sawtooth', 0.06), quake: () => [0, 0.2, 0.4].forEach(d => tone(70, 32, 0.4, 'sawtooth', 0.14, d)),
  level: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.14, 'square', 0.05, i * 0.09)), rainbow: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.09, i * 0.07)),
  over: () => [392, 330, 262, 196].forEach((f, i) => tone(f, f, 0.3, 'square', 0.06, i * 0.22)),
};

// ---------- menu ----------
const form = $('menu'), SAVE = 'tideglobe-settings';
const read = () => ({
  size: Number(form.size.value), dropTime: Number(form.dropTime.value), waterPerCell: Number(form.water.value), bar: DEFAULTS.bar * Number(form.bar.value) / 100,
  peaks: form.peaks.checked, hazards: form.hazards.checked, quakes: form.quakes.checked,
});
const size = () => { const n = Number(form.size.value); $('cells').textContent = Number.isInteger(n) && n >= 3 ? `${(6 * n * n).toLocaleString('en-US')} squares` : ''; $('error').textContent = ''; };
function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE)); if (!s) return;
    for (const [k, v] of Object.entries(s)) if (form[k]) typeof v === 'boolean' ? form[k].checked = v : form[k].value = v;
  } catch { /* a damaged save just means default settings */ }
}
form.size.oninput = size;
document.querySelectorAll('[data-size]').forEach(b => b.onclick = () => { form.size.value = b.dataset.size; size(); });
form.onsubmit = e => {
  e.preventDefault();
  const s = read(), bad = !Number.isInteger(s.size) || s.size < 3 ? 'Planet size must be a whole number, 3 or more.'
    : !(s.dropTime >= 0) || form.dropTime.value === '' ? 'Drop timer must be 0 or more.' : !(s.waterPerCell > 0) ? 'Water per drop must be more than 0.' : !(s.bar > 0) ? 'Water bar size must be more than 0.' : '';
  if (bad) { $('error').textContent = bad; return; }
  // Saved before the session starts, so a planet too big to run does not lose the setup.
  try { localStorage.setItem(SAVE, JSON.stringify({ size: s.size, dropTime: s.dropTime, water: s.waterPerCell, bar: form.bar.value, peaks: s.peaks, hazards: s.hazards, quakes: s.quakes })); } catch { /* storage may be off */ }
  audio ??= window.AudioContext ? new AudioContext() : null;
  start(s);
};
function start(settings) { game = new Game(settings); view.load(game); window.tideglobe = { game, view }; show('play'); }
function show(next) {
  state = next;
  $('menu').hidden = next !== 'menu'; $('pause').hidden = next !== 'pause'; $('over').hidden = next !== 'over';
  $('hud').hidden = next === 'menu'; $('pads').hidden = next !== 'play';
  if (next === 'over') $('result').textContent = `Score ${game.score.toLocaleString('en-US')}, level ${game.level}, ${game.pieces} pieces`;
  document.querySelector(`#${{ menu: 'startBtn', pause: 'resume', over: 'again' }[next] ?? 'gl'}`)?.focus?.();
}
$('resume').onclick = () => show('play');
$('again').onclick = () => start(game.s);
document.querySelectorAll('.toMenu').forEach(b => b.onclick = () => show('menu'));

// ---------- controls ----------
const KEYS = { ArrowRight: 0, KeyD: 0, ArrowUp: 1, KeyW: 1, ArrowLeft: 2, KeyA: 2, ArrowDown: 3, KeyS: 3 };
addEventListener('keydown', e => {
  if (state === 'menu' || e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat && state !== 'over') { show(state === 'play' ? 'pause' : 'play'); return; }
  if (e.code === 'KeyM' && !e.repeat) { muted = !muted; toast(muted ? 'sound off' : 'sound on'); }
  if (e.code === 'KeyR' && !e.repeat) { view.retro = !view.retro; view.resize(); }
  if (state !== 'play') return;
  if (e.code in KEYS) { view.recentre(); for (let i = 0; i < (e.shiftKey ? SUB : 1); i++) game.move(KEYS[e.code]); e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'KeyE' || e.code === 'KeyX') game.rotate(1);
  if (e.code === 'KeyQ' || e.code === 'KeyZ') game.rotate(-1);
  if (e.code === 'Space') { game.drop(); e.preventDefault(); }
});
$('turn').onclick = () => { game.rotate(1); $('gl').focus(); };
$('dropBtn').onclick = () => { game.drop(); $('gl').focus(); };
let drag = null;
$('gl').onpointerdown = e => { if (state !== 'play') return; drag = { x: e.clientX, y: e.clientY, moved: 0 }; $('gl').setPointerCapture(e.pointerId); };
$('gl').onpointermove = e => {
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY; if (drag.moved > 6) view.drag(dx, dy);
};
$('gl').onpointerup = e => {
  if (drag && drag.moved <= 6 && state === 'play') { const d = view.pick(e.clientX, e.clientY); if (d) { game.jump(game.planet.cellFromDir(d), view.up); view.turn = view.root.quaternion.clone(); view.recentre(); } }
  drag = null;
};
$('gl').onpointercancel = () => drag = null;
$('gl').addEventListener('wheel', e => { if (state !== 'play') return; e.preventDefault(); view.zoom = Math.min(12, Math.max(0.35, (view.dist ?? 5) * Math.exp(e.deltaY * 0.001))); }, { passive: false });
addEventListener('resize', () => view.resize());
addEventListener('blur', () => { if (state === 'play' && game.s.dropTime) show('pause'); });

// ---------- HUD ----------
const TONE = { upper: '#5fe08a', downer: '#ff5d9a', water: '#3fb0ff', bomb: '#8a84b0', fireball: '#ff8a2e' };
const NAMES = { upper: 'raise', downer: 'lower', water: 'water', bomb: 'bomb', fireball: 'fire' };
function toast(text) { $('toast').textContent = text; $('toast').style.opacity = 1; toastTimer = 1.6; }
let nextShown = null;
function hud(dt) {
  $('score').textContent = game.score.toLocaleString('en-US'); $('level').textContent = game.level; $('lakes').textContent = 'x' + game.lakes.length;
  const bar = Math.min(1, Math.max(0, game.bar)), quake = Math.min(1, game.quake);
  $('water').setAttribute('transform', `translate(0 ${272 * (1 - bar)})`); $('bar').classList.toggle('hot', bar > 0.75);
  $('barText').textContent = Math.round(bar * 100) + '%';
  $('quake').style.transform = `scaleY(${game.s.quakes ? quake : 0})`;
  $('timer').textContent = game.s.dropTime ? Math.max(0, Math.ceil(game.timer)) : '';
  if (nextShown !== game.next) {
    nextShown = game.next; const { kind, cells } = game.next, xs = cells.map(c => c[0]), ys = cells.map(c => c[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    $('next').innerHTML = cells.map(([x, y]) => `<rect x="${60 + (x - mx) * 19 - 8.5}" y="${56 - (y - my) * 19 - 8.5}" width="17" height="17" rx="${kind === 'upper' || kind === 'downer' ? 3 : 8.5}" fill="${TONE[kind]}"/>`).join('');
    $('nextName').textContent = NAMES[kind];
  }
  const a = view.leakArrow(); $('leak').hidden = a === null; if (a !== null) $('leakArrow').style.transform = `rotate(${a}rad)`;
  if ((toastTimer -= dt) <= 0) $('toast').style.opacity = 0;
}
function events() {
  for (const e of game.events.splice(0)) {
    view.event(e); (SOUND[e.kind] ?? SOUND[e.type])?.();
    if (e.type === 'land' && e.gain) toast('+' + e.gain.toLocaleString('en-US'));
    if (e.type === 'level') toast('level ' + game.level);
    if (e.type === 'quake') toast('earthquake!');
    if (e.type === 'rainbow') toast('rainbow! score x2');
    if (e.type === 'over') show('over');
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (game && state !== 'menu') { if (state === 'play') { game.tick(dt); events(); } hud(dt); view.frame(dt, now / 1000); }
  requestAnimationFrame(loop);
}
restore(); size(); show('menu'); view.resize(); requestAnimationFrame(loop);
