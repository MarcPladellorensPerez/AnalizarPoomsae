import test from 'node:test';
import assert from 'node:assert/strict';
import { POOMSAE } from '../js/poomsae.js';
import { evaluatePoomsae, guessPoomsae } from '../js/movements.js';
import { perform, buildPose } from './fake-poomsae.mjs';

const forms = Object.entries(POOMSAE);
const T1 = forms[0][1];
const at = (i, change) => ({ edit: (m, k) => (k === i ? change && { ...m, ...change } : m) });

test('las secuencias tienen el número de movimientos esperado y datos válidos', () => {
  assert.deepEqual(forms.map(([, m]) => m.length), [18, 18, 20, 20, 20, 19, 25, 27, 30, 27, 26, 21, 28, 26, 26, 27, 21]);
  for (const [name, moves] of forms) for (const m of moves) {
    assert.ok([null, 0, 45, -45, 90, -90, 135, -135, 180].includes(m.dir), `${name} ${m.n}`);
    assert.ok(['ap', 'kubi', 'dwit', 'beom', 'juchum', 'junto', 'kkoa', 'hak', '-'].includes(m.stance), `${name} ${m.n}`);
    assert.ok(['B', 'M', 'A', '-'].includes(m.arms) && m.tech, `${name} ${m.n}`);
    assert.equal(m.kick, /chagi|Mureup chigi/.test(m.tech), `${name} ${m.n}`);
  }
});

for (const [name, moves] of forms) {
  test(`${name}: bien hecho, con ruido, se reconoce entero`, () => {
    const frames = perform(moves, { noise: 0.01 });
    const r = evaluatePoomsae(frames, moves);
    assert.equal(r.found, moves.length);
    assert.ok(r.score >= 97, `nota ${r.score}`);
    assert.ok(r.reliable && !r.mirrored);
    assert.equal(guessPoomsae(frames).name, name);
  });
}

test('señala el movimiento que falta, incluido el primero', () => {
  for (const i of [0, 4, 12, 17]) {
    const r = evaluatePoomsae(perform(T1, at(i, null)), T1);
    assert.deepEqual(r.moves.filter((m) => m.status === 'no').map((m) => m.n), [i + 1]);
  }
});

test('señala solo el movimiento mal hecho y explica por qué', () => {
  const cases = [
    [4, { stance: 'ap' }, /corta|Flexiona/],
    [0, { stance: 'kubi' }, /larga|flexionad/],
    [12, { arms: 'B' }, /bajos/],
    [13, { kick: false }, /No se ve la patada/],
    [9, { dir: 180 }, /orientación/],
  ];
  for (const [i, change, why] of cases) {
    const r = evaluatePoomsae(perform(T1, at(i, change)), T1);
    assert.deepEqual(r.moves.filter((m) => m.issues.length).map((m) => m.n), [i + 1], JSON.stringify(change));
    assert.match(r.moves[i].issues.join(' '), why);
  }
});

test('detecta que se hace en espejo', () => {
  const r = evaluatePoomsae(perform(T1, { edit: (m) => ({ ...m, dir: m.dir === 180 ? 180 : -m.dir }) }), T1);
  assert.ok(r.mirrored);
  assert.ok(r.score >= 97);
});

test('no da por bueno otro poomsae ni a alguien quieto', () => {
  const other = perform(forms[7][1]);
  assert.ok(evaluatePoomsae(other, T1).score < 70);
  assert.equal(guessPoomsae(other).name, forms[7][0]);
  const still = Array.from({ length: 200 }, (_, i) => ({ t: i / 15, lm: other[0].lm }));
  const r = evaluatePoomsae(still, T1);
  assert.equal(r.score, 0);
  assert.equal(r.reliable, false);
  assert.equal(evaluatePoomsae([], T1).found, 0);
});

test('un fallo de piernas hacia la cámara queda por revisar; de lado, por mejorar', () => {
  const front = evaluatePoomsae(perform(T1, at(4, { stance: 'ap' })), T1).moves[4];
  const side = evaluatePoomsae(perform(T1, at(0, { stance: 'kubi' })), T1).moves[0];
  assert.equal(front.status, 'revisar');
  assert.equal(side.status, 'mejorable');
  assert.ok(front.score > side.score);
});

test('el saludo inicial no se cuenta como movimientos', () => {
  const T1 = POOMSAE['Taegeuk 1 (Il Jang)'];
  const plain = perform(T1, { fps: 10 });
  // Cinco segundos de pie antes de empezar, como en un vídeo real.
  const still = Array.from({ length: 50 }, (_, i) => ({ ...plain[0], t: i / 10 }));
  const r = evaluatePoomsae([...still, ...plain.map((f) => ({ ...f, t: f.t + 5 }))], T1);
  assert.ok(r.score > 90, `nota ${r.score}`);
});

test('la orientación no depende de hacia dónde se mire al empezar', () => {
  // En un vídeo real se empieza saludando o colocándose, y ese no es el frente del poomsae.
  const T3 = POOMSAE['Taegeuk 3 (Sam Jang)'];
  const main = perform(T3, { fps: 10, noise: 0.01 }).map((f) => ({ ...f, t: f.t + 6 }));
  for (const dir of [0, 30, 60, 90, -60, 150, 180]) {
    const before = Array.from({ length: 60 }, (_, i) => ({ t: i / 10, lm: buildPose({ dir }) }));
    const r = evaluatePoomsae([...before, ...main], T3);
    assert.ok(!r.mirrored && r.score >= 97, `inicio girado ${dir}: ${r.score}`);
    assert.equal(r.moves.filter((m) => m.issues.some((x) => /orientación/.test(x))).length, 0);
  }
});
