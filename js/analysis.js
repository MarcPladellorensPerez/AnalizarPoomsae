// Lógica pura de análisis de poomsae (sin dependencias del navegador).
// Los landmarks siguen el modelo de 33 puntos de MediaPipe Pose.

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
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Ángulo en grados en el vértice b formado por a-b-c (0..180). */
export function angle(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const n1 = Math.hypot(v1x, v1y), n2 = Math.hypot(v2x, v2y);
  if (n1 === 0 || n2 === 0) return NaN;
  const cos = clamp((v1x * v2x + v1y * v2y) / (n1 * n2), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Convierte landmarks normalizados de MediaPipe ({x,y,z,visibility} en 0..1)
 * a coordenadas con el eje x corregido por la relación de aspecto,
 * para que los ángulos sean reales.
 */
export function toAspect(landmarks, width, height) {
  const k = width / height;
  return landmarks.map((p) => ({ x: p.x * k, y: p.y, z: p.z ?? 0, v: p.visibility ?? 1 }));
}

const visible = (lm, ...idx) => idx.every((i) => lm[i] && lm[i].v >= MIN_VISIBILITY);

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
  f.inclinacion = (Math.atan2(Math.abs(sh.x - hip.x), Math.abs(hip.y - sh.y)) * 180) / Math.PI;
  // Altura del pie más alto sobre la cadera (positivo = por encima), en troncos.
  const highestAnkleY = Math.min(lm[LM.L_ANKLE].y, lm[LM.R_ANKLE].y);
  f.alturaPatada = (hip.y - highestAnkleY) / torso;
  // Diferencia de altura entre tobillos: un pie levantado.
  f.pieLevantado = Math.abs(lm[LM.L_ANKLE].y - lm[LM.R_ANKLE].y) / torso;
  // Centro aproximado (cadera) respecto a los pies: equilibrio.
  const feetMid = mid(lm[LM.L_ANKLE], lm[LM.R_ANKLE]);
  f.desequilibrio = Math.abs(hip.x - feetMid.x) / torso;
  return f;
}

/**
 * Clasificación aproximada de la posición (seogi) a partir de rasgos 2D.
 * Es heurística: funciona mejor con la cámara de frente o de lado y todo el cuerpo visible.
 */
export function classifyStance(f) {
  const { rodillaIzq: kl, rodillaDer: kr, anchura: w } = f;
  if (f.pieLevantado > 0.6 || f.alturaPatada > -0.3) return 'Patada / apoyo a una pierna';
  if (Number.isNaN(kl) || Number.isNaN(kr)) return 'Desconocida';
  const bent = Math.min(kl, kr), straight = Math.max(kl, kr);
  if (kl < 155 && kr < 155 && Math.abs(kl - kr) < 20 && w > 1.1) return 'Juchum seogi (jinete)';
  if (bent < 150 && straight > 160 && w > 0.9) return 'Ap kubi (larga adelantada)';
  if (bent < 145 && straight >= 145 && w > 0.5 && w <= 1.2) return 'Dwit kubi (atrasada)';
  if (bent > 160 && w > 0.35 && w <= 0.9) return 'Ap seogi (caminando)';
  if (bent > 160 && w <= 0.35) return 'Moa / Naranhi seogi (pies juntos)';
  return 'Transición';
}

/**
 * Descarta poses imposibles (p. ej. los primeros fotogramas, antes de que el
 * seguimiento de MediaPipe converja): piernas plegadas sobre sí mismas o
 * segmentos con longitudes absurdas respecto al tronco.
 */
export function isPlausible(lm) {
  const sh = mid(lm[LM.L_SHOULDER], lm[LM.R_SHOULDER]);
  const hip = mid(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torso = dist(sh, hip);
  if (!(torso > 0)) return false;
  for (const [h, k, a] of [[LM.L_HIP, LM.L_KNEE, LM.L_ANKLE], [LM.R_HIP, LM.R_KNEE, LM.R_ANKLE]]) {
    if (!visible(lm, h, k, a)) continue;
    const thigh = dist(lm[h], lm[k]) / torso, shin = dist(lm[k], lm[a]) / torso;
    if (thigh < 0.3 || thigh > 2.5 || shin < 0.3 || shin > 2.5) return false;
    if (angle(lm[h], lm[k], lm[a]) < 25) return false;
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
  frames = frames.filter((fr) => isPlausible(fr.lm));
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
    patadas: kicks,
    alturaPatadaMedia: kickHeights.length ? mean(kickHeights) : null,
    inclinacionMedia: mean(leans),
    inclinacionVariacion: std(leans),
    desequilibrioMedio: mean(balance),
    rodillaApKubi: apKubiFront.length ? mean(apKubiFront) : null,
    rodillaJuchum: juchum.length ? mean(juchum) : null,
  };

  const tips = [];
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
  const f = frameFeatures(lm);
  return JOINTS.map((j) => f[j.key]);
}

/** Diferencia media absoluta entre dos vectores de ángulos, ignorando NaN. */
export function angleDistance(a, b) {
  let s = 0, n = 0;
  for (let i = 0; i < a.length; i++) {
    if (Number.isFinite(a[i]) && Number.isFinite(b[i])) { s += Math.abs(a[i] - b[i]); n++; }
  }
  return n ? s / n : 90;
}

/**
 * Dynamic Time Warping entre dos secuencias. Devuelve el camino de alineación
 * [[i, j], ...] y el coste medio por paso.
 */
export function dtw(A, B, distFn = angleDistance) {
  const n = A.length, m = B.length;
  if (!n || !m) return { path: [], cost: Infinity };
  const W = m + 1;
  const D = new Float64Array((n + 1) * W).fill(Infinity);
  D[0] = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const c = distFn(A[i - 1], B[j - 1]);
      D[i * W + j] = c + Math.min(D[(i - 1) * W + j], D[i * W + j - 1], D[(i - 1) * W + j - 1]);
    }
  }
  const path = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    path.push([i - 1, j - 1]);
    const diag = D[(i - 1) * W + j - 1], up = D[(i - 1) * W + j], left = D[i * W + j - 1];
    if (diag <= up && diag <= left) { i--; j--; }
    else if (up < left) i--;
    else j--;
  }
  path.reverse();
  return { path, cost: D[n * W + m] / path.length };
}

/** Puntuación 0-100 a partir de una diferencia media de ángulos (0° = 100, 45°+ = 0). */
export const scoreFromDiff = (deg) => clamp(100 - (deg * 100) / 45, 0, 100);

/**
 * Compara la ejecución del alumno con una referencia.
 * ref, student: [{ t, lm }]. Devuelve puntuación global, por articulación,
 * curva de similitud en el tiempo del alumno y momentos a corregir.
 */
export function compare(ref, student, { maxMoments = 5, minGap = 1.5 } = {}) {
  ref = ref.filter((f) => isPlausible(f.lm));
  student = student.filter((f) => isPlausible(f.lm));
  if (!ref.length || !student.length) throw new Error('No hay fotogramas con pose para comparar.');
  const A = ref.map((f) => angleVector(f.lm));
  const B = student.map((f) => angleVector(f.lm));
  const { path } = dtw(A, B);
  if (!path.length) throw new Error('No hay fotogramas con pose para comparar.');

  // Para cada fotograma del alumno, diferencias por articulación (media de sus emparejamientos).
  const perStudent = B.map(() => ({ sum: JOINTS.map(() => 0), signed: JOINTS.map(() => 0), cnt: JOINTS.map(() => 0), refIdx: -1 }));
  const jointSum = JOINTS.map(() => 0), jointCnt = JOINTS.map(() => 0);
  for (const [i, j] of path) {
    if (perStudent[j].refIdx < 0) perStudent[j].refIdx = i;
    for (let k = 0; k < JOINTS.length; k++) {
      const a = A[i][k], b = B[j][k];
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      const d = b - a;
      perStudent[j].sum[k] += Math.abs(d);
      perStudent[j].signed[k] += d;
      perStudent[j].cnt[k]++;
      jointSum[k] += Math.abs(d);
      jointCnt[k]++;
    }
  }

  const curve = student.map((fr, j) => {
    const p = perStudent[j];
    const diffs = p.sum.map((s, k) => (p.cnt[k] ? s / p.cnt[k] : NaN));
    const valid = diffs.filter(Number.isFinite);
    const diff = valid.length ? mean(valid) : NaN;
    return { t: fr.t, refT: ref[Math.max(0, p.refIdx)].t, diff, score: Number.isFinite(diff) ? scoreFromDiff(diff) : NaN, diffs, signed: p.signed.map((s, k) => (p.cnt[k] ? s / p.cnt[k] : NaN)) };
  });

  const joints = JOINTS.map((j, k) => {
    const d = jointCnt[k] ? jointSum[k] / jointCnt[k] : NaN;
    return { key: j.key, name: j.name, diff: d, score: Number.isFinite(d) ? Math.round(scoreFromDiff(d)) : null };
  });

  const validScores = curve.map((c) => c.score).filter(Number.isFinite);
  const score = Math.round(mean(validScores));

  // Momentos con más error, suavizados y separados en el tiempo.
  const smooth = curve.map((c, idx) => {
    const win = curve.slice(Math.max(0, idx - 2), idx + 3).map((x) => x.diff).filter(Number.isFinite);
    return { idx, val: win.length ? mean(win) : -1 };
  });
  smooth.sort((a, b) => b.val - a.val);
  const moments = [];
  for (const s of smooth) {
    if (moments.length >= maxMoments || s.val < 12) break;
    const c = curve[s.idx];
    if (moments.some((m) => Math.abs(m.t - c.t) < minGap)) continue;
    let worst = -1, worstVal = -1;
    c.diffs.forEach((d, k) => { if (Number.isFinite(d) && d > worstVal) { worstVal = d; worst = k; } });
    if (worst < 0) continue;
    const j = JOINTS[worst];
    const o = j.g === 'f' ? 'a' : 'o';
    const dir = c.signed[worst] > 0 ? `demasiado extendid${o}` : `demasiado flexionad${o}`;
    moments.push({
      t: c.t,
      refT: c.refT,
      score: Math.round(scoreFromDiff(s.val)),
      joint: j.name,
      diff: Math.round(worstVal),
      text: `${capitalize(j.name)} ${dir} (${Math.round(worstVal)}° de diferencia con la referencia).`,
    });
  }
  moments.sort((a, b) => a.t - b.t);

  const refDur = ref[ref.length - 1].t - ref[0].t;
  const stuDur = student[student.length - 1].t - student[0].t;
  const ritmo = refDur > 0 ? stuDur / refDur : 1;

  return { score, joints, curve, moments, ritmo, refDur, stuDur };
}

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
