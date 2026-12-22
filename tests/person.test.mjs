import test from 'node:test';
import assert from 'node:assert/strict';
import { tiles, choosePath, Follower, dedupe, bodyScore } from '../js/person.js';

const W = 1280, H = 720;
const box = (cx, cy, h = 260) => ({ cx, cy, w: h * 0.35, h });
/** Esqueleto mínimo que ocupa la caja dada. */
const body = (b, vis = 0.9) => ({
  lm: [],
  raw: Array.from({ length: 33 }, (_, i) => ({ x: (b.cx + (i % 2 ? 0.5 : -0.5) * b.w) / W, y: (b.cy - b.h / 2 + (b.h * i) / 28) / H, z: 0, visibility: vis }))
    .map((p, i) => (i > 28 ? { ...p, y: (b.cy + b.h / 2) / H } : p)),
});

test('los trozos cubren toda la imagen', () => {
  for (const [w, h] of [[1280, 720], [720, 1280], [640, 640]]) {
    const list = tiles(w, h).slice(1);
    for (let x = 1; x < w; x += 40) for (let y = 1; y < h; y += 40) {
      assert.ok(list.some((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h));
    }
  }
});

test('un objeto quieto no gana a la persona aunque se detecte mejor', () => {
  // Manoplas en la pared: siempre en el mismo sitio y con buena puntuación.
  const samples = Array.from({ length: 9 }, (_, i) => ({ t: i * 5, found: [
    { box: box(1190, 410), score: 0.8, motion: 0.005 },
    { box: box(450 + 40 * (i % 3), 450), score: 0.55, motion: 0.12 },
  ] }));
  assert.ok(choosePath(samples).every((p) => p.box.cx < 700));
});

test('si el usuario señala a alguien, se sigue a esa persona', () => {
  const samples = [0, 5, 10].map((t) => ({ t, found: [
    { box: box(300, 450), score: 0.9, motion: 0.12 },
    { box: box(900, 450), score: 0.5, motion: 0.1 },
  ] }));
  assert.ok(choosePath(samples).every((p) => p.box.cx === 300));
  assert.ok(choosePath(samples, { t: 5, x: 910, y: 430 }).every((p) => p.box.cx === 900));
});

test('sin nadie en el vídeo no hay camino', () => {
  assert.deepEqual(choosePath([{ t: 0, found: [] }]), []);
});

test('un cuerpo sin piernas visibles puntúa menos', () => {
  const whole = body(box(400, 400)).raw;
  const half = whole.map((p, i) => (i >= 23 ? { ...p, visibility: 0.1 } : p));
  assert.ok(bodyScore(half) < bodyScore(whole) / 2);
});

test('el mismo cuerpo visto en dos trozos cuenta una vez', () => {
  assert.equal(dedupe([{ box: box(400, 400), score: 0.5 }, { box: box(410, 405), score: 0.7 }, { box: box(900, 400), score: 0.4 }]).length, 2);
});

test('el seguimiento no salta a un objeto y recupera a la persona', () => {
  const wall = body(box(1190, 410));
  let me = box(400, 450), visible = true;
  const f = new Follower(() => (visible ? [wall, body(me)] : [wall]), W, H, { track: () => [wall], reset() {} });
  f.start(me);
  for (let i = 0; i < 60; i++) {
    visible = i < 20 || i > 25;
    me = box(400 + i * 4, 450);
    const p = f.step({});
    if (!visible) assert.equal(p, null);
    else assert.ok(Math.abs(p.raw[0].x * W - me.cx) < 80);
  }
});
