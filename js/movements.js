// Evaluación movimiento a movimiento: busca en el vídeo las paradas (final de cada
// técnica), las empareja en orden con la secuencia del poomsae y revisa cada una.
import { LM, frameFeatures, isPlausible, facing, resample, wrap, clamp } from './analysis.js';
import { POOMSAE } from './poomsae.js';

const FPS = 15;
const MOVING = [LM.L_WRIST, LM.R_WRIST, LM.L_ELBOW, LM.R_ELBOW, LM.L_KNEE, LM.R_KNEE, LM.L_ANKLE, LM.R_ANKLE];
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const circularMean = (deg) => {
  const r = deg.map((d) => (d * Math.PI) / 180);
  return (Math.atan2(mean(r.map(Math.sin)), mean(r.map(Math.cos))) * 180) / Math.PI;
};

// Rangos admisibles: w = separación de pies (en troncos), b y s = rodilla más y menos
// flexionada (grados). MediaPipe suele dar unos 155-165° para una pierna estirada.
const STANCES = {
  ap: { w: [0.35, 1.0], b: [145, 180], s: [148, 180] },
  kubi: { w: [0.95, 9], b: [80, 146], s: [148, 180] },
  dwit: { w: [0.55, 1.3], b: [80, 142], s: [115, 172] },
  beom: { w: [0.2, 0.8], b: [80, 148], s: [100, 165] },
  juchum: { w: [1.0, 9], b: [80, 150], s: [80, 156] },
  junto: { w: [0, 0.6], b: [148, 180], s: [148, 180] },
  kkoa: { w: [0, 0.6], b: [80, 150], s: [80, 165] },
};
// Altura de la muñeca más alta sobre la cadera, en troncos (1 = hombros).
const ARMS = { B: [-9, 0.45], M: [0.45, 1.15], A: [1.0, 9] };
// En estas posiciones el cuerpo va perfilado: se tolera más diferencia de orientación.
const SIDEWAYS = { dwit: 45, beom: 20, juchum: 60, junto: 60, kkoa: 20, hak: 60, '-': 60 };

const outside = (v, [lo, hi]) => (v < lo ? v - lo : v > hi ? v - hi : 0);

/** Paradas del vídeo: [{ t, f, yaw, arm }] y patadas [{ t, h }]. */
export function findEvents(frames) {
  const fr = resample(frames.filter((f) => isPlausible(f.lm)), FPS);
  const feats = fr.map((f) => ({ ...frameFeatures(f.lm), t: f.t }));
  if (fr.length < 10) return { holds: [], kicks: [] };

  // Velocidad media de brazos y piernas (troncos por segundo), suavizada.
  const raw = fr.map((f, i) => {
    if (!i) return 0;
    const p = fr[i - 1], dt = f.t - p.t;
    return mean(MOVING.map((k) => Math.hypot(f.lm[k].x - p.lm[k].x, f.lm[k].y - p.lm[k].y, f.lm[k].z - p.lm[k].z))) / dt / feats[i].torso;
  });
  raw[0] = raw[1];
  const speed = raw.map((_, i) => mean(raw.slice(Math.max(0, i - 1), i + 2)));
  const sorted = [...speed].sort((a, b) => a - b);
  const fast = sorted[Math.floor(sorted.length * 0.9)];

  // Patadas, con histéresis para no contar dos veces la misma.
  const kicks = [];
  let kick = null;
  const kicking = feats.map((f) => {
    const on = f.alturaPatada > (kick ? -0.6 : -0.3);
    if (on && !kick) kicks.push((kick = { t: f.t, h: -Infinity }));
    if (on) kick.h = Math.max(kick.h, f.alturaPatada);
    else kick = null;
    return on;
  });

  // Mínimos de velocidad separados por un movimiento apreciable.
  const rise = Math.max(0.15, fast * 0.2);
  const minima = [];
  let low = 0, peak = Infinity;
  for (let i = 0; i < speed.length; i++) {
    if (peak !== null) { // bajando desde un pico
      if (speed[i] > peak) peak = speed[i];
      if (peak - speed[i] > rise || i === 0) { peak = null; low = i; }
    } else {
      if (speed[i] < speed[low]) low = i;
      if (speed[i] - speed[low] > rise) { minima.push(low); peak = speed[i]; }
    }
  }
  if (peak === null) minima.push(low);

  const start = fr.filter((f) => f.t - fr[0].t <= 0.5).map((f) => facing(f.lm));
  const yaw0 = circularMean(start);
  const measure = (i) => {
    // La postura se mide en toda la parada, no en un solo fotograma: menos ruido.
    let a = i, b = i;
    const still = speed[i] + rise / 2;
    while (a > 0 && i - a < 4 && speed[a - 1] < still && !kicking[a - 1]) a--;
    while (b < fr.length - 1 && b - i < 4 && speed[b + 1] < still && !kicking[b + 1]) b++;
    const win = feats.slice(a, b + 1);
    const avg = (fn) => { const v = win.map(fn).filter(Number.isFinite); return v.length ? mean(v) : NaN; };
    const arm = fr.slice(a, b + 1).map(({ lm }, k) => {
      const hands = [LM.L_WRIST, LM.R_WRIST].filter((h) => lm[h].v >= 0.3);
      if (hands.length < 2) return NaN;
      const hip = (lm[LM.L_HIP].y + lm[LM.R_HIP].y) / 2;
      return Math.max(...hands.map((h) => hip - lm[h].y)) / win[k].torso;
    }).filter(Number.isFinite);
    return {
      t: fr[i].t,
      w: avg((f) => f.anchura),
      b: avg((f) => Math.min(f.rodillaIzq, f.rodillaDer)),
      s: avg((f) => Math.max(f.rodillaIzq, f.rodillaDer)),
      lean: avg((f) => f.inclinacion),
      arm: arm.length ? mean(arm) : NaN,
      yaw: wrap(circularMean(fr.slice(a, b + 1).map((f) => facing(f.lm))) - yaw0),
    };
  };
  const holds = minima.filter((i) => !kicking[i] && speed[i] < fast * 0.6).map(measure);
  // Frenazos leves: técnicas encadenadas sin llegar a parar. Solo se usan para los
  // movimientos que falten entre dos ya reconocidos.
  const weak = [];
  for (let i = 2; i < speed.length - 2; i++) {
    const dip = speed[i] <= speed[i - 1] && speed[i] <= speed[i + 1] && speed[i] < fast * 0.85;
    const around = (from, to) => Math.max(...speed.slice(Math.max(0, from), to));
    if (!dip || around(i - 6, i) - speed[i] < 0.15 || around(i + 1, i + 7) - speed[i] < 0.15) continue;
    for (let j = Math.max(0, i - 4); j <= Math.min(fr.length - 1, i + 6); j++) if (!kicking[j]) weak.push(measure(j));
  }
  // Antes de empezar hay saludo y junbi seogi: paradas de pie y de frente que no son
  // movimientos. La última marca hacia dónde mira la persona al empezar.
  let ready = 0, lead = [];
  while (ready < holds.length - 1 && holds[ready].w < 0.75 && !(holds[ready].b < 140) && Math.abs(holds[ready].yaw) < 35 && !(holds[ready].arm > 0.75)) ready++;
  if (ready) {
    const front = holds[ready - 1].yaw;
    lead = holds.splice(0, ready);
    for (const h of [...lead, ...holds, ...weak]) h.yaw = wrap(h.yaw - front);
  }
  return { holds, kicks, lead, weak };
}

/** Algunos poomsae empiezan de pie y de frente: en ellos esas paradas sí son movimientos. */
function withLead(events, moves) {
  const n = moves.findIndex((m) => !(m.stance === 'junto' && m.dir === 0));
  return n > 0 && events.lead ? { ...events, holds: [...events.lead.slice(-n - 1), ...events.holds] } : events;
}

/** Penalizaciones (0 = bien, 1 = mal) de una parada para un movimiento esperado. */
function mismatch(move, hold, kick, sign) {
  const p = { stance: 0, dir: 0, arms: 0, kick: 0 };
  const range = STANCES[move.stance];
  if (range) {
    const d = [Math.abs(outside(hold.w, range.w)) / 0.4, Math.abs(outside(hold.b, range.b)) / 30, Math.abs(outside(hold.s, range.s)) / 30];
    p.stance = d.some(Number.isNaN) ? 0.5 : clamp(d[0] + d[1] + d[2], 0, 1);
  }
  const off = Math.abs(wrap(hold.yaw * sign - move.dir)) - 40 - (SIDEWAYS[move.stance] || 0);
  p.dir = move.dir === null ? 0 : clamp(off / 60, 0, 1);
  if (ARMS[move.arms] && Number.isFinite(hold.arm)) p.arms = clamp(Math.abs(outside(hold.arm, ARMS[move.arms])) / 0.4, 0, 1);
  if (move.kick !== !!kick) p.kick = 1;
  return p;
}
const cost = (p) => 0.35 * p.stance + 0.35 * p.dir + 0.25 * p.arms + 0.35 * p.kick;

const SKIP_MOVE = 0.4; // movimiento que no aparece
const SKIP_HOLD = 0.12; // parada de más (dobles técnicas, pausas)

/** Empareja en orden movimientos y paradas. Devuelve { total, match: índice de parada o -1 }. */
function align(moves, { holds, kicks }, sign) {
  const M = moves.length, H = holds.length;
  const kickBetween = (from, to) => {
    let best = null;
    for (const k of kicks) if (k.t > from && k.t <= to && (!best || k.h > best.h)) best = k;
    return best;
  };
  // Mejor patada entre cada par de paradas (la fila 0 es el inicio del vídeo).
  const between = Array.from({ length: H + 1 }, (_, a) => holds.map((h, b) => (b >= a ? kickBetween(a ? holds[a - 1].t : -Infinity, h.t) : null)));
  // best[m][h]: coste mínimo con el movimiento m en la parada h.
  const best = [], from = [];
  for (let m = 0; m < M; m++) {
    best.push(new Float64Array(H).fill(Infinity));
    from.push(new Array(H).fill(null));
    for (let h = 0; h < H; h++) {
      const cWith = cost(mismatch(moves[m], holds[h], true, sign));
      const cWithout = cost(mismatch(moves[m], holds[h], null, sign));
      const consider = (pm, ph, base) => {
        const c = base + (m - pm - 1) * SKIP_MOVE + (h - ph - 1) * SKIP_HOLD + (between[ph + 1][h] ? cWith : cWithout);
        if (c < best[m][h]) { best[m][h] = c; from[m][h] = [pm, ph]; }
      };
      consider(-1, -1, 0);
      for (let pm = Math.max(0, m - 5); pm < m; pm++) for (let ph = 0; ph < h; ph++) consider(pm, ph, best[pm][ph]);
    }
  }
  let end = null, total = M * SKIP_MOVE + H * SKIP_HOLD;
  for (let m = 0; m < M; m++) for (let h = 0; h < H; h++) {
    const c = best[m][h] + (M - 1 - m) * SKIP_MOVE + (H - 1 - h) * SKIP_HOLD;
    if (c < total) { total = c; end = [m, h]; }
  }
  const match = new Array(M).fill(null);
  while (end && end[0] >= 0) {
    const prev = from[end[0]][end[1]];
    match[end[0]] = { hold: holds[end[1]], kick: between[prev[1] + 1][end[1]] };
    end = prev;
  }
  return { total: total / M, match };
}

/**
 * Empareja sin fiarse de hacia dónde miraba la persona al empezar (puede estar saludando o
 * colocándose): prueba varios frentes y se queda con el que mejor encaja con toda la secuencia.
 * Devuelve { total, match, front }, con las paradas ya giradas a ese frente.
 */
function alignFront(moves, events, sign) {
  const turned = (front) => ({ ...events, holds: events.holds.map((h) => ({ ...h, yaw: wrap(h.yaw - front) })) });
  const attempt = (front) => ({ ...align(moves, turned(front), sign), front });
  let best = attempt(0);
  for (const front of [90, -90, 180]) {
    const r = attempt(front);
    if (r.total < best.total - 0.02) best = r;
  }
  // Ajuste fino: el error de orientación que comparten todos los movimientos es del frente, no de la persona.
  for (let k = 0; k < 3; k++) {
    const off = best.match.map((m, i) => (m && moves[i].dir !== null && moves[i].stance !== '-' ? sign * wrap(m.hold.yaw * sign - moves[i].dir) : null)).filter((v) => v !== null);
    if (off.length < 4) break;
    const shift = circularMean(off);
    if (Math.abs(shift) < 5) break;
    const r = attempt(wrap(best.front + shift));
    if (r.total > best.total) break;
    best = r;
  }
  return best;
}

const deg = (v) => `${Math.round(v)}°`;

// Mirando a la cámara o de espaldas, la zancada va en profundidad, que es lo que peor
// se estima con una sola cámara: lo que se mida de piernas y tronco no es seguro.
const inDepth = (move) => (move.dir === null || Math.abs(Math.cos((move.dir * Math.PI) / 180)) > 0.5) && move.stance !== 'juchum' && move.stance !== 'junto';

/** Devuelve { posture: fallos de piernas y tronco, other: el resto }. */
function issues(move, hold, kick, p) {
  const posture = [], other = [];
  let out = posture;
  const r = STANCES[move.stance];
  if (r && p.stance > 0.15) {
    const w = outside(hold.w, r.w), b = outside(hold.b, r.b), s = outside(hold.s, r.s);
    if (Number.isNaN(w + b + s)) out.push('No se ven bien las piernas.');
    if (w < -0.05) out.push('Posición corta: separa más los pies.');
    if (w > 0.05) out.push(move.stance === 'junto' ? 'Pies demasiado separados.' : 'Posición demasiado larga.');
    if (b > 4) out.push(move.stance === 'juchum' ? `Baja más: flexiona las rodillas (${deg(hold.b)}).` : `Flexiona más la rodilla (${deg(hold.b)}).`);
    if (b < -4) out.push(`Piernas demasiado flexionadas (${deg(hold.b)}).`);
    if (s > 4) out.push(`La otra pierna está demasiado estirada (${deg(hold.s)}).`);
    if (s < -4 && !(b < -4)) out.push(move.stance === 'kubi' ? `Estira más la pierna de atrás (${deg(hold.s)}).` : `La otra pierna está demasiado flexionada (${deg(hold.s)}).`);
  }
  if (hold.lean > 18) out.push(`Tronco inclinado (${deg(hold.lean)}).`);
  out = other;
  if (p.dir > 0.25) out.push('La orientación no es la esperada.');
  if (p.arms > 0.35) out.push(outside(hold.arm, ARMS[move.arms]) > 0 ? 'Los brazos terminan demasiado altos.' : 'Los brazos terminan demasiado bajos.');
  if (move.kick && !kick) out.push('No se ve la patada.');
  if (!move.kick && kick) out.push('Aparece una patada que no toca aquí.');
  if (move.kick && kick && kick.h < 0.2 && !/Mureup chigi/.test(move.tech)) (inDepth(move) ? posture : out).push('Patada baja: súbela al menos por encima de la cintura.');
  return { posture, other };
}

/**
 * Evalúa un vídeo contra una secuencia. Devuelve:
 *   moves: [{ ...movimiento, t, score, issues, status }], con status:
 *     'bien', 'mejorable', 'revisar' (posible fallo, medido con poca precisión) o 'no' (no encontrado)
 *   score, found, mirrored (los giros van al lado contrario) y
 *   reliable (false si se reconocen muy pocos movimientos).
 */
export function evaluatePoomsae(frames, moves) {
  const events = withLead(findEvents(frames), moves);
  const normal = alignFront(moves, events, 1), flipped = alignFront(moves, events, -1);
  const mirrored = flipped.total < normal.total * 0.75;
  const { match, total } = mirrored ? flipped : normal;
  const sign = mirrored ? -1 : 1;
  const { front } = mirrored ? flipped : normal;
  moves.forEach((move, i) => {
    if (match[i] || !match[i - 1] || !match[i + 1]) return;
    const from = match[i - 1].hold.t, to = match[i + 1].hold.t;
    const kick = events.kicks.find((k) => k.t > from && k.t < to) ?? null;
    const best = events.weak.filter((h) => h.t > from + 0.4 && h.t < to - 0.4)
      .map((h) => ({ ...h, yaw: wrap(h.yaw - front) }))
      .map((hold) => ({ hold, kick, c: cost(mismatch(move, hold, kick, sign)) }))
      .sort((a, b) => a.c - b.c)[0];
    if (best && best.c < 0.12) match[i] = { ...best, linked: true };
  });

  const result = moves.map((move, i) => {
    if (!match[i]) return { ...move, t: null, score: 0, status: 'no', issues: ['No lo he encontrado: quizá va muy seguido o no se ve bien. Compruébalo en el vídeo.'] };
    const { hold, kick, linked } = match[i];
    const p = mismatch(move, hold, kick, sign);
    const { posture, other } = issues(move, hold, kick, p);
    if (linked) other.push('Lo encadenas sin parar: marca el final de la técnica.');
    const doubtful = inDepth(move) && posture.length > 0;
    const trust = doubtful ? 0.5 : 1;
    const list = [...other, ...posture];
    const lowKick = move.kick && kick && kick.h < 0.2 && !/Mureup chigi/.test(move.tech) ? 0.15 : 0;
    const lean = clamp((hold.lean - 18) / 60, 0, 0.2) || 0;
    const score = Math.round(100 * clamp(1 - (0.45 * p.stance * trust + 0.25 * p.dir + 0.25 * p.arms + 0.35 * p.kick + lowKick * trust + (linked ? 0.1 : 0) + lean * trust), 0, 1));
    return { ...move, t: hold.t, score, issues: list, doubtful, status: !list.length ? 'bien' : doubtful && !other.length ? 'revisar' : 'mejorable' };
  });
  const found = result.filter((r) => r.t !== null).length;
  return {
    moves: result,
    score: Math.round(mean(result.map((r) => r.score))),
    found,
    mirrored,
    fit: total,
    reliable: found >= moves.length * 0.5 && total < 0.3,
  };
}

/** Poomsae que mejor encaja con el vídeo: { name, fit } (fit más bajo = mejor). */
export function guessPoomsae(frames) {
  const events = findEvents(frames);
  return Object.entries(POOMSAE)
    .map(([name, moves]) => {
      const own = withLead(events, moves);
      return { name, fit: Math.min(alignFront(moves, own, 1).total, alignFront(moves, own, -1).total) };
    })
    .sort((a, b) => a.fit - b.fit)[0];
}
