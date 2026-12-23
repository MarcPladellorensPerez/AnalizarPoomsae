// Genera una ejecución sintética en 3D a partir de la secuencia de un poomsae.
const L = (x, y, z) => ({ x, y, z });
// Tobillo y rodilla de cada pierna [delantera, trasera] mirando a la cámara (z negativa = delante).
// Cadera en y=0, tronco 0.5, piernas de 0.42 + 0.42.
function leg(hip, foot) {
  const d = [foot.x - hip.x, foot.y - hip.y, foot.z - hip.z];
  const len = Math.hypot(...d), seg = 0.42;
  const h = Math.sqrt(Math.max(0, seg ** 2 - (len / 2) ** 2)); // rodilla hacia delante
  const f = [0, -d[2] / len, d[1] / len].map((v) => -v); // perpendicular a la pierna, hacia delante
  const k = f[2] > 0 ? -1 : 1;
  return L(hip.x + d[0] / 2 + f[0] * h * k, hip.y + d[1] / 2 + f[1] * h * k, hip.z + d[2] / 2 + f[2] * h * k);
}
const FEET = {
  ap: [[0.1, 0.8, -0.17], [-0.1, 0.8, 0.17]],
  kubi: [[0.12, 0.7, -0.33], [-0.12, 0.7, 0.45]],
  dwit: [[0.05, 0.72, -0.34], [-0.05, 0.7, 0.1]],
  beom: [[0.05, 0.72, -0.18], [-0.05, 0.7, 0.05]],
  juchum: [[0.36, 0.68, 0], [-0.36, 0.68, 0]],
  junto: [[0.07, 0.83, 0], [-0.07, 0.83, 0]],
  hak: [[0.1, 0.4, -0.12], [-0.1, 0.83, 0]],
  kkoa: [[0.05, 0.7, -0.05], [-0.05, 0.7, 0.08]],
};
const HAND = { B: 0.05, M: -0.4, A: -0.7, '-': -0.45 };

export function buildPose({ stance = 'junto', arms = 'B', dir = 0, kick = false, side = 1 } = {}) {
  const lm = Array.from({ length: 33 }, () => L(0, -0.6, 0));
  lm[11] = L(0.18, -0.5, 0); lm[12] = L(-0.18, -0.5, 0);
  lm[23] = L(0.1, 0, 0); lm[24] = L(-0.1, 0, 0);
  let [a, b] = FEET[stance === '-' ? 'ap' : stance].map((p) => L(...p));
  if (kick) { a = L(0.1, -0.3, -0.7); b = L(-0.1, 0.83, 0); }
  if (side < 0) [a, b] = [L(-b.x, b.y, b.z), L(-a.x, a.y, a.z)]; // pierna derecha delante
  lm[27] = a; lm[28] = b;
  lm[25] = leg(lm[23], a); lm[26] = leg(lm[24], b);
  const front = L(0.05 * side, HAND[arms], -0.4), back = L(-0.2 * side, 0, 0.02);
  [lm[15], lm[16]] = side > 0 ? [front, back] : [back, front];
  for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]]) lm[e] = L((lm[s].x + lm[w].x) / 2, (lm[s].y + lm[w].y) / 2 + 0.05, (lm[s].z + lm[w].z) / 2);
  const r = ((dir ?? 0) * Math.PI) / 180;
  return lm.map((p) => ({ x: p.x * Math.cos(r) - p.z * Math.sin(r), y: p.y, z: p.x * Math.sin(r) + p.z * Math.cos(r), v: 1 }));
}

const mix = (a, b, q) => a.map((p, i) => ({ x: p.x + (b[i].x - p.x) * q, y: p.y + (b[i].y - p.y) * q, z: p.z + (b[i].z - p.z) * q, v: 1 }));

/** opts.noise: metros; opts.edit(move, i) puede devolver otro movimiento o null para omitirlo. */
export function perform(moves, { fps = 15, noise = 0, edit = (m) => m, hold = 0.5, seed = 7 } = {}) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
  const keys = [[buildPose(), 1]];
  let side = 1;
  moves.forEach((m, i) => {
    const e = edit({ ...m }, i);
    side = -side;
    if (!e) return;
    if (e.kick) keys.push([buildPose({ ...e, side, kick: true }), 0.1]);
    keys.push([buildPose({ ...e, kick: false, side }), hold]);
  });
  const frames = [];
  const push = (lm) => frames.push({ t: frames.length / fps, lm: lm.map((p) => ({ x: p.x + rnd(), y: p.y + rnd(), z: p.z + rnd(), v: p.v })) });
  keys.forEach(([pose, secs], i) => {
    if (i) for (let k = 1; k < 0.4 * fps; k++) push(mix(keys[i - 1][0], pose, k / (0.4 * fps)));
    for (let k = 0; k < secs * fps; k++) push(pose);
  });
  return frames;
}
