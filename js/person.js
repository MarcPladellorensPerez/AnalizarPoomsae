// Localiza a la persona que hace el poomsae y la sigue fotograma a fotograma.
//
// MediaPipe reduce la imagen entera a un cuadrado pequeño: si la persona ocupa poco,
// no la ve, y puede tomar por cuerpo cualquier objeto. Por eso se busca por trozos
// cuadrados, se descarta lo que no se mueve y se analiza un recorte alrededor de ella.
import { clamp } from './analysis.js';

const BODY = [0, ...Array.from({ length: 18 }, (_, i) => i + 11)];
const LEGS = [23, 24, 25, 26, 27, 28];

/** Caja de un esqueleto en píxeles del vídeo: { cx, cy, w, h }. */
export function boxOf(raw, W, H) {
  const xs = BODY.map((i) => raw[i].x * W), ys = BODY.map((i) => raw[i].y * H);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
const sizeOf = (b) => Math.max(b.w, b.h);
const gap = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy) / Math.max(sizeOf(a), sizeOf(b), 1);

/** Trozos en los que buscar: la imagen entera, cuadrados grandes y otros más pequeños. */
export function tiles(W, H) {
  const out = [{ x: 0, y: 0, w: W, h: H }];
  const short = Math.min(W, H);
  for (const s of [short, short * 0.65]) {
    const nx = Math.ceil((W - s) / (s * 0.6)) + 1, ny = Math.ceil((H - s) / (s * 0.6)) + 1;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      out.push({ x: nx > 1 ? ((W - s) * i) / (nx - 1) : 0, y: ny > 1 ? ((H - s) * j) / (ny - 1) : 0, w: s, h: s });
    }
  }
  return out;
}

/** Cómo de bien se ve un cuerpo entero (0..1). Un objeto confundido suele fallar en las piernas. */
export function bodyScore(raw) {
  const seen = BODY.reduce((s, i) => s + (raw[i].visibility ?? 1), 0) / BODY.length;
  const legs = Math.min(...LEGS.map((i) => raw[i].visibility ?? 1));
  return seen * (0.25 + 0.75 * legs);
}

/** Quita duplicados (el mismo cuerpo visto en varios trozos), quedándose con el mejor. */
export function dedupe(found) {
  const out = [];
  for (const c of [...found].sort((a, b) => b.score - a.score)) if (!out.some((o) => gap(o.box, c.box) < 0.35)) out.push(c);
  return out;
}

/**
 * Elige a la persona a lo largo de varias muestras. samples: [{ t, found: [{ box, score, motion }] }].
 * hint: { t, x, y } en píxeles, si el usuario ha señalado a alguien.
 * Devuelve [{ t, box }] (camino de menor coste), o [] si no hay nadie.
 */
export function choosePath(samples, hint = null) {
  const used = samples.filter((s) => s.found.length);
  if (!used.length) return [];
  const value = (s, c) => {
    // Sin movimiento casi seguro que es un objeto de la pared.
    let v = c.score * (0.15 + 0.85 * clamp(c.motion / 0.06, 0, 1));
    if (hint && Math.abs(s.t - hint.t) < 0.05) {
      const d = Math.hypot(c.box.cx - hint.x, c.box.cy - hint.y) / sizeOf(c.box);
      v += d < 0.8 ? 100 * (1 - d) : 0;
    }
    return v;
  };
  // Entre muestras puede desplazarse, pero no cambiar de tamaño ni cruzar la sala de golpe.
  const jump = (a, b, dt) => {
    const d = gap(a, b), speed = d / Math.max(dt, 0.5);
    const scale = Math.abs(Math.log(sizeOf(a) / sizeOf(b)));
    return Math.min(d, 3) * 0.25 + Math.max(0, speed - 0.5) * 0.8 + scale * 0.3;
  };
  let best = used[0].found.map((c) => value(used[0], c));
  const back = [];
  for (let i = 1; i < used.length; i++) {
    const from = [];
    const next = used[i].found.map((c, k) => {
      let top = -Infinity;
      used[i - 1].found.forEach((p, j) => {
        const v = best[j] - jump(p.box, c.box, used[i].t - used[i - 1].t);
        if (v > top) { top = v; from[k] = j; }
      });
      return top + value(used[i], c);
    });
    back.push(from);
    best = next;
  }
  let k = best.indexOf(Math.max(...best));
  const path = [];
  for (let i = used.length - 1; i >= 0; i--) {
    path.push({ t: used[i].t, box: used[i].found[k].box });
    if (i) k = back[i - 1][k];
  }
  return path.reverse();
}

/**
 * Sigue a una persona a partir del último sitio en que se la vio.
 * detectIn(source, zona) busca cuerpos desde cero; tracker (opcional) = { track(source, zona), reset() }
 * aprovecha el fotograma anterior y aguanta mejor las posturas difíciles.
 */
export class Follower {
  constructor(detectIn, W, H, tracker = null) {
    Object.assign(this, { detectIn, W, H, tracker, box: null, zone: null, lost: 0, fresh: 0 });
  }

  start(box) {
    this.box = box;
    this.zone = null;
    this.lost = 0;
  }

  around(k) {
    const side = Math.max(sizeOf(this.box), this.H * 0.08) * k;
    return { x: this.box.cx - side / 2, y: this.box.cy - side / 2, w: side, h: side };
  }

  /** De los cuerpos encontrados, el que encaja con la persona que se seguía. */
  pick(poses) {
    return poses
      .map((p) => ({ ...p, box: boxOf(p.raw, this.W, this.H) }))
      .map((p) => ({ ...p, d: gap(p.box, this.box), ratio: sizeOf(p.box) / sizeOf(this.box) }))
      .filter((p) => p.d < 0.5 + 0.2 * this.lost && p.ratio > 0.45 && p.ratio < 2.2)
      .sort((a, b) => a.d - b.d)[0];
  }

  /** El recorte solo se mueve cuando hace falta: si cambiase siempre, el seguimiento se perdería. */
  moveZone() {
    const z = this.zone, b = this.box, m = sizeOf(b) * 0.65;
    const inside = z && b.cx - m > z.x && b.cx + m < z.x + z.w && b.cy - m > z.y && b.cy + m < z.y + z.h;
    if (inside && z.w < sizeOf(b) * 3.2) return;
    this.zone = this.around(2);
    this.tracker?.reset();
    this.fresh = 0;
  }

  /** Analiza un fotograma. Devuelve { raw, lm } en coordenadas del vídeo, o null. */
  step(source) {
    if (!this.box) return null;
    this.moveZone();
    const tracked = this.tracker && this.pick(this.tracker.track(source, this.zone));
    let near = tracked;
    // Recién empezado, el seguimiento aún no es fiable: se prefiere una detección nueva.
    if (!tracked || this.fresh < 3) near = this.pick(this.detectIn(source, this.around(1.7))) ?? tracked;
    // Si se la pierde, la zona crece hasta volver a encontrarla.
    near ??= this.pick(this.detectIn(source, this.around(Math.min(2.4 * 1.2 ** this.lost, 4.5))));
    if (tracked) this.fresh++;
    else { this.tracker?.reset(); this.fresh = 0; }
    if (!near) { this.lost++; return null; }
    this.lost = 0;
    // El tamaño cambia despacio: al agacharse o patear no debe variar el recorte de golpe.
    const mix = (a, b) => a * 0.7 + b * 0.3;
    this.box = { cx: near.box.cx, cy: near.box.cy, w: mix(this.box.w, near.box.w), h: mix(this.box.h, near.box.h) };
    return { raw: near.raw, lm: near.lm };
  }
}

/** Movimiento de cada zona: diferencia con la imagen media del vídeo (0..1). */
export function motionIn(gray, background, gw, gh, box, W, H) {
  const x0 = clamp(Math.floor(((box.cx - box.w / 2) / W) * gw), 0, gw - 1), x1 = clamp(Math.ceil(((box.cx + box.w / 2) / W) * gw), x0 + 1, gw);
  const y0 = clamp(Math.floor(((box.cy - box.h / 2) / H) * gh), 0, gh - 1), y1 = clamp(Math.ceil(((box.cy + box.h / 2) / H) * gh), y0 + 1, gh);
  let s = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += Math.abs(gray[y * gw + x] - background[y * gw + x]);
  return s / ((x1 - x0) * (y1 - y0)) / 255;
}

/** Corrige saltos de un solo fotograma y suaviza un poco el temblor de la detección. */
export function smooth(frames, step) {
  const pass = (key, limit) => frames.map((f, i) => {
    const a = frames[i - 1], b = frames[i + 1];
    if (!a || !b || b.t - a.t > step * 2.5) return f[key];
    return f[key].map((p, k) => {
      const q = a[key][k], r = b[key][k];
      const m = { x: (q.x + r.x) / 2, y: (q.y + r.y) / 2, z: (q.z + r.z) / 2 };
      const far = Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z), wide = Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z);
      const w = far > limit && wide < limit / 2 ? 0 : 0.6;
      return { ...p, x: p.x * w + m.x * (1 - w), y: p.y * w + m.y * (1 - w), z: p.z * w + m.z * (1 - w) };
    });
  });
  const lm = pass('lm', 0.35), raw = pass('raw', 0.1);
  return frames.map((f, i) => ({ ...f, lm: lm[i], raw: raw[i] }));
}
