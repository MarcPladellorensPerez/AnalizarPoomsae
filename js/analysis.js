// Lógica pura de análisis de poomsae (sin dependencias del navegador).
// Los landmarks siguen el modelo de 33 puntos de MediaPipe Pose.
// Cada fotograma es { t, lm }, con lm en coordenadas 3D del mundo (metros,
// y hacia abajo): así los ángulos no dependen de hacia dónde mire la persona.

export const LM = {
  NOSE: 0,
  L_SHOULDER: 11, R_SHOULDER: 12,
  L_ELBOW: 13, R_ELBOW: 14,
  L_WRIST: 15, R_WRIST: 16,
  L_HIP: 23, R_HIP: 24,
  L_KNEE: 25, R_KNEE: 26,
  L_ANKLE: 27, R_ANKLE: 28,
};

// Conexiones para dibujar el esqueleto.
export const CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
  [27, 31], [28, 32], [27, 29], [28, 30],
];

// Ángulos articulares usados para comparar dos ejecuciones.
export const JOINTS = [
  { key: 'rodillaIzq', g: 'f', name: 'rodilla izquierda', pts: [LM.L_HIP, LM.L_KNEE, LM.L_ANKLE] },
  { key: 'rodillaDer', g: 'f', name: 'rodilla derecha', pts: [LM.R_HIP, LM.R_KNEE, LM.R_ANKLE] },
  { key: 'caderaIzq', g: 'f', name: 'cadera izquierda', pts: [LM.L_SHOULDER, LM.L_HIP, LM.L_KNEE] },
  { key: 'caderaDer', g: 'f', name: 'cadera derecha', pts: [LM.R_SHOULDER, LM.R_HIP, LM.R_KNEE] },
  { key: 'codoIzq', g: 'm', name: 'codo izquierdo', pts: [LM.L_SHOULDER, LM.L_ELBOW, LM.L_WRIST] },
  { key: 'codoDer', g: 'm', name: 'codo derecho', pts: [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST] },
  { key: 'hombroIzq', g: 'm', name: 'hombro izquierdo', pts: [LM.L_HIP, LM.L_SHOULDER, LM.L_ELBOW] },
  { key: 'hombroDer', g: 'm', name: 'hombro derecho', pts: [LM.R_HIP, LM.R_SHOULDER, LM.R_ELBOW] },
];

const MIN_VISIBILITY = 0.3;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const Z = (p) => p.z ?? 0;
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (Z(a) + Z(b)) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, Z(a) - Z(b));

/** Ángulo en grados en el vértice b formado por a-b-c (0..180). */
export function angle(a, b, c) {
  const v1 = [a.x - b.x, a.y - b.y, Z(a) - Z(b)];
  const v2 = [c.x - b.x, c.y - b.y, Z(c) - Z(b)];
  const n1 = Math.hypot(...v1), n2 = Math.hypot(...v2);
  if (n1 === 0 || n2 === 0) return NaN;
  const cos = clamp((v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / (n1 * n2), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Convierte los landmarks 3D de MediaPipe al formato interno { x, y, z, v }. */
export function toWorld(landmarks) {
  return landmarks.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0, v: p.visibility ?? 1 }));
}

const LEGS = [LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE, LM.L_ANKLE, LM.R_ANKLE];
const visible = (lm, ...idx) => idx.every((i) => lm[i] && lm[i].v >= MIN_VISIBILITY);

const legsVisible = (lm) => visible(lm, ...LEGS);

/** Rasgos de un fotograma: ángulos, anchura de la posición, inclinación, patadas. */
export function frameFeatures(lm) {
  const f = {};
  for (const j of JOINTS) {
    f[j.key] = visible(lm, ...j.pts) ? angle(lm[j.pts[0]], lm[j.pts[1]], lm[j.pts[2]]) : NaN;
  }
  const sh = mid(lm[LM.L_SHOULDER], lm[LM.R_SHOULDER]);
  const hip = mid(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torso = dist(sh, hip) || 1e-6;
  f.torso = torso;
  // Distancia entre tobillos relativa a la longitud del tronco.
  f.anchura = dist(lm[LM.L_ANKLE], lm[LM.R_ANKLE]) / torso;
  // Inclinación del tronco respecto a la vertical (grados).
  f.inclinacion = (Math.atan2(Math.hypot(sh.x - hip.x, sh.z - hip.z), Math.abs(hip.y - sh.y)) * 180) / Math.PI;
  // Altura del pie más alto sobre la cadera (positivo = por encima), en troncos.
  const highestAnkleY = Math.min(lm[LM.L_ANKLE].y, lm[LM.R_ANKLE].y);
  f.alturaPatada = (hip.y - highestAnkleY) / torso;
  // Diferencia de altura entre tobillos: un pie levantado.
  f.pieLevantado = Math.abs(lm[LM.L_ANKLE].y - lm[LM.R_ANKLE].y) / torso;
  // Centro aproximado (cadera) respecto a los pies: equilibrio.
  const feetMid = mid(lm[LM.L_ANKLE], lm[LM.R_ANKLE]);
  f.desequilibrio = Math.hypot(hip.x - feetMid.x, hip.z - feetMid.z) / torso;
  // Sin piernas visibles no se puede hablar de posiciones ni de patadas.
  f.piernasVisibles = legsVisible(lm);
  if (!f.piernasVisibles) f.anchura = f.alturaPatada = f.pieLevantado = f.desequilibrio = NaN;
  return f;
}

/**
 * Clasificación aproximada de la posición (seogi) a partir de los rasgos.
 * Es heurística. MediaPipe suele dar unos 155-165° en 3D para una pierna estirada.
 */
export function classifyStance(f) {
  const { rodillaIzq: kl, rodillaDer: kr, anchura: w } = f;
  if (!f.piernasVisibles) return 'Desconocida';
  if (f.pieLevantado > 0.6 || f.alturaPatada > -0.3) return 'Patada / apoyo a una pierna';
  if (Number.isNaN(kl) || Number.isNaN(kr)) return 'Desconocida';
  const bent = Math.min(kl, kr), straight = Math.max(kl, kr);
  if (kl < 155 && kr < 155 && Math.abs(kl - kr) < 20 && w > 1.1) return 'Juchum seogi (jinete)';
  if (bent < 148 && straight > 153 && w > 0.9) return 'Ap kubi (larga adelantada)';
  if (bent < 145 && straight >= 145 && w > 0.5 && w <= 1.2) return 'Dwit kubi (atrasada)';
  if (bent > 150 && w > 0.35 && w <= 0.9) return 'Ap seogi (caminando)';
  if (bent > 150 && w <= 0.35) return 'Moa / Naranhi seogi (pies juntos)';
  return 'Transición';
}

/**
 * Descarta poses imposibles (esqueleto colapsado). Las longitudes se miden en 3D,
 * así que una pierna que apunta a la cámara no se confunde con una pierna corta.
 */
export function isPlausible(lm) {
  const torso = dist(mid(lm[LM.L_SHOULDER], lm[LM.R_SHOULDER]), mid(lm[LM.L_HIP], lm[LM.R_HIP]));
  if (!(torso > 0)) return false;
  for (const [h, k, a] of [[LM.L_HIP, LM.L_KNEE, LM.L_ANKLE], [LM.R_HIP, LM.R_KNEE, LM.R_ANKLE]]) {
    if (!visible(lm, h, k, a)) continue;
    const thigh = dist(lm[h], lm[k]) / torso, shin = dist(lm[k], lm[a]) / torso;
    if (thigh < 0.2 || thigh > 3 || shin < 0.2 || shin > 3) return false;
    if (angle(lm[h], lm[k], lm[a]) < 12) return false;
  }
  return true;
}

const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
const std = (a) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
};

/**
 * Resumen de una ejecución: posiciones, patadas, estabilidad y consejos.
 * frames: [{ t, lm }] con lm en coordenadas de toAspect().
 */
export function summarize(frames) {
  const total0 = frames.length;
  frames = frames.filter((fr) => isPlausible(fr.lm));
  // Proporción de fotogramas en los que se ve bien el cuerpo entero.
  const calidad = total0 ? frames.filter((fr) => legsVisible(fr.lm)).length / total0 : 0;
  const feats = frames.map((fr) => ({ t: fr.t, f: frameFeatures(fr.lm) }));
  const stances = {};
  const timeline = [];
  let kicks = 0, inKick = false;
  const kickHeights = [];
  let currentKickMax = -Infinity;

  for (const { t, f } of feats) {
    const s = classifyStance(f);
    stances[s] = (stances[s] || 0) + 1;
    const last = timeline[timeline.length - 1];
    if (!last || last.stance !== s) timeline.push({ stance: s, start: t, end: t });
    else last.end = t;

    // Histéresis: entra en patada por encima de -0.3 troncos y sale por debajo de -0.6,
    // para no contar dos veces una patada que oscila cerca del umbral.
    const kicking = inKick ? f.alturaPatada > -0.6 : f.alturaPatada > -0.3;
    if (kicking) currentKickMax = Math.max(currentKickMax, f.alturaPatada);
    if (kicking && !inKick) kicks++;
    if (!kicking && inKick) { kickHeights.push(currentKickMax); currentKickMax = -Infinity; }
    inKick = kicking;
  }
  if (inKick) kickHeights.push(currentKickMax);

  const total = feats.length || 1;
  const stancePct = Object.fromEntries(
    Object.entries(stances).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round((v / total) * 100)])
  );

  const leans = feats.map((x) => x.f.inclinacion).filter(Number.isFinite);
  const balance = feats.map((x) => x.f.desequilibrio).filter(Number.isFinite);
  const apKubiFront = feats
    .filter((x) => classifyStance(x.f) === 'Ap kubi (larga adelantada)')
    .map((x) => Math.min(x.f.rodillaIzq, x.f.rodillaDer));
  const juchum = feats
    .filter((x) => classifyStance(x.f) === 'Juchum seogi (jinete)')
    .map((x) => (x.f.rodillaIzq + x.f.rodillaDer) / 2);

  const stats = {
    duracion: feats.length ? feats[feats.length - 1].t - feats[0].t : 0,
    fotogramas: feats.length,
    calidad,
    patadas: kicks,
    alturaPatadaMedia: kickHeights.length ? mean(kickHeights) : null,
    inclinacionMedia: mean(leans),
    inclinacionVariacion: std(leans),
    desequilibrioMedio: mean(balance),
    rodillaApKubi: apKubiFront.length ? mean(apKubiFront) : null,
    rodillaJuchum: juchum.length ? mean(juchum) : null,
  };

  const tips = [];
  if (calidad < 0.8)
    tips.push(`Solo se ve bien el cuerpo entero en el ${Math.round(calidad * 100)}% del vídeo. Los resultados son poco fiables: graba con las piernas y los pies siempre en el encuadre.`);
  if (stats.rodillaApKubi !== null && stats.rodillaApKubi > 140)
    tips.push(`En ap kubi la rodilla delantera está poco flexionada (${Math.round(stats.rodillaApKubi)}°). Bájate más, la rodilla debe quedar sobre los dedos del pie.`);
  if (stats.rodillaJuchum !== null && stats.rodillaJuchum > 145)
    tips.push(`En juchum seogi estás alto (${Math.round(stats.rodillaJuchum)}° de rodilla). Flexiona más ambas rodillas y empújalas hacia fuera.`);
  if (stats.inclinacionMedia > 12)
    tips.push(`El tronco va inclinado (${Math.round(stats.inclinacionMedia)}° de media). Mantén la espalda recta en las posiciones.`);
  if (stats.inclinacionVariacion > 8)
    tips.push('El tronco oscila mucho entre movimientos. Trabaja la estabilidad del centro (core).');
  if (stats.alturaPatadaMedia !== null && stats.alturaPatadaMedia < 0.3)
    tips.push('Las patadas quedan bajas. Sube la rodilla (chamber) antes de extender la pierna.');
  if (stats.desequilibrioMedio > 0.35)
    tips.push('El peso se va fuera de la base de apoyo con frecuencia. Controla el equilibrio al terminar cada técnica.');
  if (!tips.length) tips.push('¡Buen trabajo! No se detectan errores claros en las métricas generales.');

  return { stats, stancePct, timeline, tips };
}

/** Vector de ángulos articulares de un fotograma (con NaN si no es visible). */
export function angleVector(lm) {
  return JOINTS.map((j) => (visible(lm, ...j.pts) ? angle(...j.pts.map((i) => lm[i])) : NaN));
}

/** Diferencia media absoluta entre los ángulos de dos vectores, ignorando NaN. */
export function angleDistance(a, b) {
  let s = 0, n = 0;
  for (let i = 0; i < JOINTS.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (d === d) { s += d; n++; }
  }
  return n ? s / n : 90;
}

/** Orientación del cuerpo en el plano del suelo (grados), con hombros y caderas. */
export function facing(lm) {
  const dx = lm[11].x - lm[12].x + lm[23].x - lm[24].x;
  const dz = Z(lm[11]) - Z(lm[12]) + Z(lm[23]) - Z(lm[24]);
  return (Math.atan2(dz, dx) * 180) / Math.PI;
}

export const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

// La orientación estimada es ruidosa: se toleran 30° y el resto pesa poco.
const YAW_TOLERANCE = 30, YAW_WEIGHT = 0.15;
const yawPenalty = (d) => Math.max(0, Math.abs(wrap(d)) - YAW_TOLERANCE) * YAW_WEIGHT;

const YAW = JOINTS.length; // posición de la orientación dentro del vector
const poseDistance = (a, b) => angleDistance(a, b) + yawPenalty(a[YAW] - b[YAW]);

/** Reduce la secuencia a `fps` como máximo (las grabaciones de cámara van a 30-60). */
export function resample(frames, fps = 10) {
  const out = [];
  let slot = -1;
  for (const f of frames) {
    const k = Math.floor((f.t - frames[0].t) * fps + 1e-6);
    if (k > slot) { out.push(f); slot = k; }
  }
  return out;
}

/** Vectores de ángulos + orientación relativa a la del comienzo, suavizada. */
function poseVectors(frames) {
  const yaws = frames.map((f) => facing(f.lm));
  const y0 = yaws[0];
  const rel = yaws.map((y) => wrap(y - y0));
  return frames.map((f, i) => {
    const win = rel.slice(Math.max(0, i - 2), i + 3).map((y) => wrap(y - rel[i]));
    return [...angleVector(f.lm), wrap(rel[i] + median(win))];
  });
}

/**
 * Dynamic Time Warping entre dos secuencias. Devuelve el camino de alineación
 * [[i, j], ...] y el coste medio por paso.
 */
export function dtw(A, B, distFn = angleDistance) {
  const n = A.length, m = B.length;
  if (!n || !m) return { path: [], cost: Infinity };
  const W = m + 1;
  // Basta con la fila anterior y una tabla de direcciones (0 diagonal, 1 arriba, 2 izquierda).
  let prev = new Float64Array(W).fill(Infinity), cur = new Float64Array(W);
  const dir = new Uint8Array((n + 1) * W);
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    cur[0] = Infinity;
    for (let j = 1; j <= m; j++) {
      const diag = prev[j - 1], up = prev[j], left = cur[j - 1];
      let best = diag, d = 0;
      if (up < best) { best = up; d = 1; }
      if (left < best) { best = left; d = 2; }
      cur[j] = distFn(A[i - 1], B[j - 1]) + best;
      dir[i * W + j] = d;
    }
    [prev, cur] = [cur, prev];
  }
  const path = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    path.push([i - 1, j - 1]);
    const d = dir[i * W + j];
    if (d !== 2) i--;
    if (d !== 1) j--;
  }
  path.reverse();
  return { path, cost: prev[m] / path.length };
}

const TOLERANCE = 4; // grados de error atribuibles a la propia detección

/**
 * Puntuación 0-100 a partir de un error en grados. `zero` es el error que vale 0:
 * al comparar se usa el que tendría alguien que se quedara quieto.
 */
export const scoreFromDiff = (deg, zero = 45) =>
  clamp(100 * (1 - Math.max(0, deg - TOLERANCE) / Math.max(1, zero - TOLERANCE)), 0, 100);

const weightedMean = (vals, w) => {
  let s = 0, n = 0;
  vals.forEach((v, i) => { if (Number.isFinite(v)) { s += v * w[i]; n += w[i]; } });
  return n ? s / n : NaN;
};

/**
 * Compara la ejecución del alumno con una referencia.
 * ref, student: [{ t, lm }]. Devuelve puntuación global, por articulación,
 * curva de similitud en el tiempo del alumno, tramos que faltan y momentos a corregir.
 */
export function compare(ref, student, { maxMoments = 5, minGap = 1.5 } = {}) {
  const usable = (frames, quien) => {
    const ok = frames.filter((f) => isPlausible(f.lm) && legsVisible(f.lm));
    if (ok.length < 5 || ok.length < frames.length * 0.4)
      throw new Error(`No se ve bien el cuerpo entero en el vídeo ${quien}. Graba con las piernas y los pies siempre en el encuadre.`);
    return resample(ok);
  };
  ref = usable(ref, 'de referencia');
  student = usable(student, 'del alumno');

  const A = poseVectors(ref), B = poseVectors(student);
  const { path } = dtw(A, B, poseDistance);

  // Cuánto se aparta cada fotograma de la postura inicial de la referencia. Quien no
  // se mueve comete justo ese error, y los momentos con técnica pesan más que las esperas.
  const devA = A.map((v) => poseDistance(v, A[0]));
  const weight = (d) => clamp(d / 20, 0.1, 1);
  const wA = devA.map(weight);
  const wB = B.map((v) => weight(poseDistance(v, A[0])));
  const zero = clamp(weightedMean(devA, wA), 12, 45);
  if (Math.max(...devA) < 12) throw new Error('La referencia apenas tiene movimiento: no sirve para comparar.');

  // Error de cada fotograma, visto desde la referencia y desde el alumno.
  const empty = () => ({ err: 0, n: 0, sum: JOINTS.map(() => 0), signed: JOINTS.map(() => 0), cnt: JOINTS.map(() => 0), yaw: 0, first: -1 });
  const byRef = A.map(empty), byStu = B.map(empty);
  for (const [i, j] of path) {
    const e = poseDistance(A[i], B[j]);
    const yaw = Math.abs(wrap(B[j][YAW] - A[i][YAW]));
    for (const [acc, other] of [[byRef[i], j], [byStu[j], i]]) {
      if (acc.first < 0) acc.first = other;
      acc.err += e; acc.n++; acc.yaw += yaw;
      for (let k = 0; k < JOINTS.length; k++) {
        const d = B[j][k] - A[i][k];
        if (!Number.isFinite(d)) continue;
        acc.sum[k] += Math.abs(d); acc.signed[k] += d; acc.cnt[k]++;
      }
    }
  }
  const refErr = byRef.map((x) => x.err / x.n);
  const stuErr = byStu.map((x) => x.err / x.n);

  // Desde la referencia se nota lo que falta; desde el alumno, lo que sobra.
  const score = Math.round(Math.min(
    scoreFromDiff(weightedMean(refErr, wA), zero),
    scoreFromDiff(weightedMean(stuErr, wB), zero),
  ));

  const curve = byStu.map((p, j) => ({
    t: student[j].t,
    refT: ref[p.first].t,
    diff: stuErr[j],
    score: scoreFromDiff(stuErr[j], zero),
    yaw: p.yaw / p.n,
    diffs: p.sum.map((s, k) => (p.cnt[k] ? s / p.cnt[k] : NaN)),
    signed: p.signed.map((s, k) => (p.cnt[k] ? s / p.cnt[k] : NaN)),
  }));

  const joints = JOINTS.map((j, k) => {
    const d = weightedMean(byRef.map((x) => (x.cnt[k] ? x.sum[k] / x.cnt[k] : NaN)), wA);
    return { key: j.key, name: j.name, diff: d, score: Number.isFinite(d) ? Math.round(scoreFromDiff(d)) : null };
  });

  // Tramos de la referencia que el alumno no hace: más de 0,8 s seguidos emparejados
  // con un mismo instante del alumno, en los que la referencia sí se mueve.
  const missing = [];
  for (let i = 0; i < path.length;) {
    let k = i;
    while (k + 1 < path.length && path[k + 1][1] === path[i][1]) k++;
    const from = path[i][0], to = path[k][0];
    const moved = Math.max(...A.slice(from, to + 1).map((v) => poseDistance(v, A[from])));
    if (ref[to].t - ref[from].t > 0.8 && moved > 12 && Math.max(...refErr.slice(from, to + 1)) > 12)
      missing.push({ from: ref[from].t, to: ref[to].t, t: student[path[i][1]].t });
    i = k + 1;
  }

  // Momentos con más error, suavizados y separados en el tiempo.
  // Cuenta tanto el error medio como el de una sola articulación (a mitad de peso).
  const smooth = curve.map((c, idx) => {
    const win = curve.slice(Math.max(0, idx - 2), idx + 3);
    // Mediana: un pico de un solo fotograma (típico al girar) no es un error.
    const perJoint = JOINTS.map((_, k) => median(win.map((x) => x.diffs[k]).filter(Number.isFinite)));
    const diff = median(win.map((x) => x.diff));
    return { idx, diff, val: Math.max(diff, Math.max(...perJoint.filter(Number.isFinite), 0) / 2) };
  });
  smooth.sort((a, b) => b.val - a.val);
  const moments = [];
  for (const s of smooth) {
    if (moments.length >= maxMoments || s.val < 10) break;
    // El fotograma más representativo de la ventana: el de más error.
    const c = curve.slice(Math.max(0, s.idx - 2), s.idx + 3).reduce((a, b) => (b.diff > a.diff ? b : a));
    if (moments.some((m) => Math.abs(m.t - c.t) < minGap)) continue;
    let worst = -1, worstVal = -1;
    c.diffs.forEach((d, k) => { if (Number.isFinite(d) && d > worstVal) { worstVal = d; worst = k; } });
    if (worst < 0) continue;
    const base = { t: c.t, refT: c.refT, score: Math.round(scoreFromDiff(s.diff, zero)) };
    if (yawPenalty(c.yaw) > angleDistance(c.diffs, JOINTS.map(() => 0))) {
      moments.push({ ...base, joint: 'orientación', diff: Math.round(c.yaw),
        text: `Orientación distinta a la de la referencia (unos ${Math.round(c.yaw)}°). Revisa el giro.` });
      continue;
    }
    const j = JOINTS[worst];
    const o = j.g === 'f' ? 'a' : 'o';
    const dir = c.signed[worst] > 0 ? `demasiado extendid${o}` : `demasiado flexionad${o}`;
    moments.push({ ...base, joint: j.name, diff: Math.round(worstVal),
      text: `${capitalize(j.name)} ${dir} (${Math.round(worstVal)}° de diferencia con la referencia).` });
  }
  moments.sort((a, b) => a.t - b.t);

  const refDur = ref[ref.length - 1].t - ref[0].t;
  const stuDur = student[student.length - 1].t - student[0].t;
  return { score, joints, curve, moments, missing, ritmo: refDur > 0 ? stuDur / refDur : 1, refDur, stuDur };
}

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Nivel de una patada a partir de su altura sobre la cadera (en troncos). */
export function kickLevel(h) {
  if (h === null) return '–';
  return h >= 1 ? 'Cabeza' : h >= 0.2 ? 'Tronco' : 'Baja';
}

export function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
