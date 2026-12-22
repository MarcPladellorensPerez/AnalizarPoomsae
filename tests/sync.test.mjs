import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeMap, poseAt, bodyFrame, project } from '../js/sync.js';
import { compare, angleVector, angleDistance, LM } from '../js/analysis.js';
import { POOMSAE } from '../js/poomsae.js';
import { perform, buildPose } from './fake-poomsae.mjs';

const T1 = POOMSAE['Taegeuk 1 (Il Jang)'];

test('el maestro sigue al alumno aunque vaya a la mitad de velocidad', () => {
  const ref = perform(T1, { fps: 10 });
  const slow = perform(T1, { fps: 20 }).map((f, i) => ({ t: i / 10, lm: f.lm }));
  // Lo que cuenta es que ambos estén en la misma postura en cada instante.
  const map = buildTimeMap(compare(ref, slow).curve);
  const errors = [];
  let prev = -1;
  for (let t = 0; t < slow.at(-1).t; t += 0.1) {
    assert.ok(map(t) >= prev, 'nunca retrocede');
    errors.push(angleDistance(angleVector(poseAt(ref, map(t))), angleVector(poseAt(slow, t))));
    prev = map(t);
  }
  const avg = errors.reduce((a, b) => a + b, 0) / errors.length;
  assert.ok(avg < 3 && Math.max(...errors) < 20, `error medio ${avg.toFixed(1)}°, máximo ${Math.max(...errors).toFixed(1)}°`);
  assert.ok(Number.isFinite(map(-5)) && Number.isFinite(map(999)));
});

test('poseAt interpola y no se sale de los extremos', () => {
  const a = buildPose(), b = a.map((p) => ({ ...p, x: p.x + 1 }));
  const frames = [{ t: 0, lm: a }, { t: 1, lm: b }];
  assert.ok(Math.abs(poseAt(frames, 0.25)[LM.NOSE].x - a[LM.NOSE].x - 0.25) < 1e-9);
  assert.equal(poseAt(frames, -1)[LM.NOSE].x, a[LM.NOSE].x);
  assert.equal(poseAt(frames, 9)[LM.NOSE].x, b[LM.NOSE].x);
});

test('al superponer, no influyen la altura ni el ángulo de la cámara', () => {
  const small = [{ t: 0, lm: buildPose({ stance: 'kubi' }) }];
  const big = [{ t: 0, lm: buildPose({ stance: 'kubi', dir: 40 }).map((p) => ({ ...p, x: p.x * 1.3, y: p.y * 1.3, z: p.z * 1.3 })) }];
  const a = project(small[0].lm, bodyFrame(small), 30), b = project(big[0].lm, bodyFrame(big), 30);
  a.forEach((p, i) => assert.ok(Math.hypot(p.x - b[i].x, p.y - b[i].y) < 1e-6));
});
