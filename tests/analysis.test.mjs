import test from 'node:test';
import assert from 'node:assert/strict';
import { angle, frameFeatures, classifyStance, dtw, compare, summarize, scoreFromDiff, resample, LM } from '../js/analysis.js';

// Construye una pose 2D sencilla (y hacia abajo) a partir de posiciones clave.
function pose({ lKnee = [0.45, 0.75], rKnee = [0.55, 0.75], lAnkle = [0.45, 0.95], rAnkle = [0.55, 0.95], lWrist, rWrist } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, v: 1 }));
  const set = (i, [x, y]) => (lm[i] = { x, y, z: 0, v: 1 });
  set(LM.NOSE, [0.5, 0.1]);
  set(LM.L_SHOULDER, [0.44, 0.25]); set(LM.R_SHOULDER, [0.56, 0.25]);
  set(LM.L_ELBOW, [0.42, 0.38]); set(LM.R_ELBOW, [0.58, 0.38]);
  set(LM.L_WRIST, lWrist || [0.42, 0.5]); set(LM.R_WRIST, rWrist || [0.58, 0.5]);
  set(LM.L_HIP, [0.46, 0.55]); set(LM.R_HIP, [0.54, 0.55]);
  set(LM.L_KNEE, lKnee); set(LM.R_KNEE, rKnee);
  set(LM.L_ANKLE, lAnkle); set(LM.R_ANKLE, rAnkle);
  return lm;
}

test('angle mide ángulos rectos y llanos', () => {
  assert.equal(Math.round(angle({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })), 90);
  assert.equal(Math.round(angle({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })), 180);
});

test('piernas rectas y pies juntos: moa/naranhi seogi', () => {
  const f = frameFeatures(pose());
  assert.ok(f.rodillaIzq > 170 && f.rodillaDer > 170);
  assert.match(classifyStance(f), /Moa|Naranhi/);
});

test('rodillas flexionadas y abiertas: juchum seogi', () => {
  const f = frameFeatures(pose({ lKnee: [0.3, 0.72], rKnee: [0.7, 0.72], lAnkle: [0.3, 0.95], rAnkle: [0.7, 0.95] }));
  assert.equal(classifyStance(f), 'Juchum seogi (jinete)');
});

test('una rodilla flexionada y la otra estirada, larga: ap kubi', () => {
  const f = frameFeatures(pose({ lKnee: [0.28, 0.72], lAnkle: [0.28, 0.95], rKnee: [0.65, 0.75], rAnkle: [0.76, 0.95] }));
  assert.equal(classifyStance(f), 'Ap kubi (larga adelantada)');
});

test('pie por encima de la cadera: patada', () => {
  const f = frameFeatures(pose({ rKnee: [0.65, 0.5], rAnkle: [0.8, 0.4] }));
  assert.equal(classifyStance(f), 'Patada / apoyo a una pierna');
});

test('dtw alinea una secuencia con su versión ralentizada', () => {
  const a = [[0], [10], [20], [30]];
  const b = [[0], [0], [10], [10], [20], [20], [30], [30]];
  const { path, cost } = dtw(a, b, (x, y) => Math.abs(x[0] - y[0]));
  assert.equal(cost, 0);
  assert.deepEqual(path[0], [0, 0]);
  assert.deepEqual(path.at(-1), [3, 7]);
});

test('scoreFromDiff va de 100 a 0', () => {
  assert.equal(scoreFromDiff(0), 100);
  assert.equal(scoreFromDiff(45), 0);
  assert.equal(scoreFromDiff(90), 0);
});

function sequence(kneeBendFn, n = 40, fps = 10) {
  return Array.from({ length: n }, (_, i) => {
    const b = kneeBendFn(i / n);
    return { t: i / fps, lm: pose({ lKnee: [0.46 - b, 0.75], rKnee: [0.54 + b, 0.75], lAnkle: [0.46, 0.95], rAnkle: [0.54, 0.95] }) };
  });
}

test('compare: misma ejecución = puntuación perfecta', () => {
  const ref = sequence((p) => 0.1 * Math.sin(p * Math.PI));
  const r = compare(ref, ref);
  assert.equal(r.score, 100);
  assert.equal(r.moments.length, 0);
  assert.equal(r.ritmo, 1);
});

test('compare: ejecución más lenta pero igual sigue puntuando alto', () => {
  const ref = sequence((p) => 0.1 * Math.sin(p * Math.PI), 40);
  const slow = sequence((p) => 0.1 * Math.sin(p * Math.PI), 80);
  const r = compare(ref, slow);
  assert.ok(r.score >= 95, `score ${r.score}`);
  assert.ok(r.ritmo > 1.9);
});

test('compare: rodillas sin flexionar detecta el error', () => {
  const ref = sequence((p) => 0.12 * Math.sin(p * Math.PI));
  const stiff = sequence(() => 0);
  const r = compare(ref, stiff);
  assert.ok(r.score < 80, `score ${r.score}`);
  assert.ok(r.moments.length > 0);
  assert.match(r.moments[0].joint, /rodilla/);
  const knee = r.joints.find((j) => j.key === 'rodillaIzq');
  const elbow = r.joints.find((j) => j.key === 'codoIzq');
  assert.ok(knee.score < elbow.score);
});

test('summarize cuenta patadas y da consejos', () => {
  const frames = [];
  for (let i = 0; i < 30; i++) {
    const kick = (i >= 5 && i < 8) || (i >= 18 && i < 21);
    frames.push({ t: i / 10, lm: kick ? pose({ rKnee: [0.65, 0.5], rAnkle: [0.8, 0.3] }) : pose() });
  }
  const s = summarize(frames);
  assert.equal(s.stats.patadas, 2);
  assert.ok(s.tips.length > 0);
  assert.ok(s.stancePct['Patada / apoyo a una pierna'] > 0);
});

test('summarize no cuenta dos veces una patada que oscila en el umbral', () => {
  const heights = [0.95, 0.95, 0.78, 0.72, 0.6, 0.66, 0.55, 0.62, 0.95, 0.95];
  const frames = heights.map((y, i) => ({ t: i / 10, lm: pose({ rKnee: [0.66, (0.55 + y) / 2], rAnkle: [0.78, y] }) }));
  assert.equal(summarize(frames).stats.patadas, 1);
});

test('isPlausible descarta piernas plegadas imposibles', async () => {
  const { isPlausible } = await import('../js/analysis.js');
  assert.ok(isPlausible(pose()));
  // Tobillo pegado a la cadera: rodilla a ~5°.
  assert.ok(!isPlausible(pose({ lKnee: [0.46, 0.75], lAnkle: [0.465, 0.52] })));
});

test('compare redacta el error con el género correcto', () => {
  const ref = sequence((p) => 0.12 * Math.sin(p * Math.PI));
  const r = compare(ref, sequence(() => 0));
  assert.match(r.moments[0].text, /^Rodilla (izquierda|derecha) demasiado extendida/);
});

// --- Regresiones de la puntuación ---
const LEFT_RIGHT = [[11, 12], [13, 14], [15, 16], [23, 24], [25, 26], [27, 28]];
const apKubi = () => pose({ lKnee: [0.28, 0.72], lAnkle: [0.28, 0.95], rKnee: [0.65, 0.75], rAnkle: [0.76, 0.95] });
const kick = () => pose({ rKnee: [0.7, 0.5], rAnkle: [0.85, 0.35] });
const punch = () => pose({ lWrist: [0.44, 0.27], rWrist: [0.7, 0.3] });
const mix = (a, b, q) => a.map((p, i) => ({ x: p.x + (b[i].x - p.x) * q, y: p.y + (b[i].y - p.y) * q, z: p.z + (b[i].z - p.z) * q, v: 1 }));
function routine(keys = [pose(), apKubi(), apKubi(), punch(), kick(), pose()], per = 10) {
  const out = [];
  for (let k = 0; k + 1 < keys.length; k++) for (let i = 0; i < per; i++) out.push(mix(keys[k], keys[k + 1], i / per));
  return out.map((lm, i) => ({ t: i / 10, lm }));
}
const retime = (frames) => frames.map((f, i) => ({ t: i / 10, lm: f.lm }));
const rotate = (lm, deg) => {
  const a = (deg * Math.PI) / 180;
  return lm.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * Math.cos(a) - p.z * Math.sin(a), z: (p.x - 0.5) * Math.sin(a) + p.z * Math.cos(a) }));
};

test('quedarse quieto puntúa 0', () => {
  const ref = routine();
  assert.ok(compare(ref, ref.map((f) => ({ t: f.t, lm: ref[0].lm }))).score <= 5);
});

test('hacer solo una parte baja la nota y avisa de lo que falta', () => {
  const ref = routine();
  const half = compare(ref, ref.slice(0, 25));
  assert.ok(half.score < 70, `mitad ${half.score}`);
  assert.ok(half.missing.length > 0);
  assert.ok(compare(ref, ref.slice(0, 5)).score < 25);
  assert.equal(compare(ref, ref).missing.length, 0);
});

test('hacerlo al revés, con los lados cambiados o con movimientos de más baja la nota', () => {
  const ref = routine();
  const reversed = compare(ref, retime([...ref].reverse())).score;
  const mirrored = compare(ref, ref.map((f) => {
    const lm = f.lm.map((p) => ({ ...p, x: 1 - p.x }));
    for (const [a, b] of LEFT_RIGHT) [lm[a], lm[b]] = [lm[b], lm[a]];
    return { t: f.t, lm };
  })).score;
  const extra = compare(routine([pose(), apKubi(), pose()]), routine([pose(), apKubi(), kick(), kick(), punch(), pose()])).score;
  for (const [n, v] of Object.entries({ reversed, mirrored, extra })) assert.ok(v < 75, `${n} ${v}`);
});

test('girar hacia el lado contrario se detecta', () => {
  const keys = (deg) => [pose(), rotate(pose(), deg / 2), rotate(apKubi(), deg), rotate(apKubi(), deg), rotate(punch(), deg)];
  const r = compare(routine(keys(90)), routine(keys(-90)));
  assert.ok(r.score < 80, `score ${r.score}`);
  assert.ok(r.moments.some((m) => m.joint === 'orientación'));
});

test('los ángulos no dependen de hacia dónde mire la persona', () => {
  const a = frameFeatures(apKubi()), b = frameFeatures(rotate(apKubi(), 80));
  assert.ok(Math.abs(a.rodillaIzq - b.rodillaIzq) < 0.01);
  assert.equal(classifyStance(a), classifyStance(b));
});

test('una patada hacia la cámara cuenta', () => {
  const k = rotate(kick(), 90);
  assert.equal(summarize([pose(), pose(), k, k, k, pose(), pose()].map((lm, i) => ({ t: i / 10, lm }))).stats.patadas, 1);
});

test('sin piernas visibles no inventa posiciones, patadas ni felicitaciones', () => {
  const lm = pose();
  for (const i of [25, 26, 27, 28]) lm[i].v = 0;
  const frames = Array.from({ length: 10 }, (_, i) => ({ t: i / 10, lm }));
  const s = summarize(frames);
  assert.deepEqual(s.stancePct, { Desconocida: 100 });
  assert.equal(s.stats.patadas, 0);
  assert.ok(!s.tips.join().includes('Buen trabajo'));
  assert.ok(!summarize([]).tips.join().includes('Buen trabajo'));
  assert.throws(() => compare(routine(), frames), /del alumno/);
});

test('grabar a 60 fps da lo mismo que a 10', () => {
  const ref = routine();
  const fast = routine(undefined, 60).map((f, i) => ({ t: i / 60, lm: f.lm }));
  assert.ok(Math.abs(resample(fast).length - ref.length) <= 1);
  assert.ok(compare(ref, fast).score >= 97);
});

test('un error claro en una sola articulación aparece en los momentos', () => {
  const stiff = pose({ lKnee: [0.34, 0.76], lAnkle: [0.28, 0.95], rKnee: [0.65, 0.75], rAnkle: [0.76, 0.95] });
  const r = compare(routine(), routine([pose(), stiff, stiff, punch(), kick(), pose()]));
  assert.ok(r.moments.some((m) => m.joint === 'rodilla izquierda' && m.text.includes('extendida')));
});
