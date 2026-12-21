import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeFrames, deserializeFrames } from '../js/pose.js';

const frame = (t) => ({ t, raw: [], lm: Array.from({ length: 33 }, (_, i) => ({ x: i / 33, y: 0, z: -0.5, v: 1 })) });
const saved = () => JSON.parse(JSON.stringify(serializeFrames([frame(0), frame(0.1)])));

test('una referencia guardada se recupera igual', () => {
  const back = deserializeFrames(saved());
  assert.equal(back.length, 2);
  assert.equal(back[1].t, 0.1);
  assert.equal(back[0].lm[5].z, -0.5);
});

test('rechaza referencias ajenas, antiguas o dañadas', () => {
  assert.throws(() => deserializeFrames({}), /no es un archivo/);
  assert.throws(() => deserializeFrames({ ...saved(), version: 1 }), /versión anterior/);
  const bad = saved(); bad.frames[1].lm.pop();
  assert.throws(() => deserializeFrames(bad), /dañado/);
  assert.throws(() => deserializeFrames({ ...saved(), frames: [] }), /vacío/);
});
