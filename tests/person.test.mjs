import test from 'node:test';
import assert from 'node:assert/strict';
import { tiles, choosePath, choosePaths, stillObjects, reassign, Follower, dedupe, bodyScore } from '../js/person.js';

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

const crowd = (n) => Array.from({ length: 9 }, (_, i) => ({ t: i * 5, found: [
  ...Array.from({ length: n }, (_, k) => ({ box: box(250 + k * 260 + 20 * (i % 3), 450), score: 0.7 - k * 0.05, motion: 0.1 })),
  { box: box(1190, 200, 120), score: 0.7, motion: 0.004 },
] }));

test('encuentra a todas las personas, de izquierda a derecha, y no a los objetos', () => {
  for (const n of [1, 2, 3, 4]) {
    const paths = choosePaths(crowd(n));
    assert.equal(paths.length, n);
    paths.forEach((p, k) => assert.ok(p.every((q) => Math.abs(q.box.cx - 250 - k * 260) < 50)));
  }
});

test('quien solo pasa por delante no cuenta como participante', () => {
  const s = crowd(2);
  s[3].found.push({ box: box(1000, 450), score: 0.9, motion: 0.2 });
  assert.equal(choosePaths(s).length, 2);
});

test('dos personas que se acercan no acaban siendo la misma', () => {
  let a = box(400, 450), b = box(800, 450);
  // El seguimiento, traicionero: siempre devuelve a la primera.
  const make = () => new Follower(() => [body(a), body(b)], W, H, { track: () => [body(a)], reset() {} });
  const fa = make(), fb = make();
  fa.start(a); fb.start(b);
  for (let i = 0; i < 80; i++) {
    const near = Math.sin((i / 80) * Math.PI) * 130;
    a = box(400 + near, 450); b = box(800 - near, 450);
    const pa = fa.step({}, [{ box: fb.box, seen: false }]);
    const pb = fb.step({}, [{ box: fa.box, seen: true }]);
    assert.ok(Math.abs(pa.raw[0].x * W - a.cx) < 60 && Math.abs(pb.raw[0].x * W - b.cx) < 60, `fotograma ${i}`);
  }
});

test('separa a las personas aunque en algunas muestras no se las vea', () => {
  // Detecciones reales de un vídeo de prueba con tres figuras: [x, puntuación, movimiento].
  const seen = [
    [[533, 0.51, 0.124], [193, 0.39, 0.107], [873, 0.34, 0.106]], [[567, 0.27, 0.062]], [[165, 0.37, 0.054], [843, 0.2, 0.046]],
    [[184, 0.82, 0.08], [876, 0.77, 0.13], [537, 0.65, 0.128]], [[849, 0.38, 0.061], [503, 0.26, 0.045]], [[198, 0.67, 0.107], [889, 0.6, 0.059]],
    [[537, 0.65, 0.134]], [[195, 0.63, 0.085], [879, 0.36, 0.063]], [[189, 0.59, 0.087], [505, 0.57, 0.067]],
  ];
  const samples = seen.map((list, i) => ({ t: 0.4 + 1.8 * i, found: [
    { box: box(1185, 345, 295), score: 0.67, motion: 0 },
    ...list.map(([x, score, motion]) => ({ box: box(x, 465, 310), score, motion })),
  ] }));
  const paths = choosePaths(samples);
  assert.equal(paths.length, 3);
  [180, 530, 870].forEach((x, k) => assert.ok(paths[k].every((q) => Math.abs(q.box.cx - x) < 60)));
});

test('los objetos quietos se identifican para no seguirlos nunca', () => {
  const samples = crowd(3);
  const objects = stillObjects(samples, choosePaths(samples));
  assert.equal(objects.length, 1);
  assert.equal(objects[0].cx, 1190);
  const wall = body(objects[0]), f = new Follower(() => [wall], W, H, { track: () => [wall], reset() {} });
  f.start(box(1130, 260, 150));
  for (let i = 0; i < 20; i++) assert.equal(f.step({}, objects.map((b) => ({ box: b, seen: true }))), null);
});

test('el público del fondo no cuenta como participante', () => {
  const samples = crowd(2);
  for (const s of samples) for (const x of [900, 1000, 1080]) s.found.push({ box: box(x, 300, 140), score: 0.8, motion: 0.12 });
  const paths = choosePaths(samples);
  assert.equal(paths.length, 2);
  assert.ok(paths.every((p) => p.every((q) => q.box.h > 200)));
});

test('un seguimiento que ha caído en el público vuelve a quien hace el poomsae', () => {
  // Cajas reales de un vídeo de parejas: dos competidores en primer plano y público detrás.
  const boy = { cx: 267, cy: 497, w: 194, h: 624 }, girl = { cx: 881, cy: 542, w: 169, h: 621 }, crowdBox = { cx: 1240, cy: 550, w: 70, h: 340 };
  const found = [{ box: boy, score: 0.28 }, { box: girl, score: 0.23 }, { box: crowdBox, score: 0.7 }];
  const [a, b] = reassign([{ box: boy, ok: true }, { box: crowdBox, ok: true }], found);
  assert.equal(a.state, 'ok');
  assert.equal(b.state, 'wrong');
  assert.equal(b.box, girl);
  // Tras un cambio de plano, cada uno al más cercano.
  const moved = reassign([{ box: { ...boy, cx: 420 }, ok: false }, { box: { ...girl, cx: 1000 }, ok: false }], found);
  assert.deepEqual(moved.map((m) => m.box), [boy, girl]);
  // Si no se ve a la segunda, no se le asigna alguien del público.
  assert.equal(reassign([{ box: boy, ok: true }, { box: girl, ok: false }], [found[0], { box: { ...boy, cx: 900 }, score: 0.05 }, found[2]])[1].box?.h ?? 0, 0);
});
