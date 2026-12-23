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
export const sizeOf = (b) => Math.max(b.w, b.h);
/** Distancia entre dos cajas, en alturas de persona. */
export const gap = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy) / Math.max(sizeOf(a), sizeOf(b), 1);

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
export function choosePath(samples, hint = null, travel = 0.25) {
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
    return Math.min(d, 3) * travel + Math.max(0, speed - 0.5) * 0.8 + scale * 0.3;
  };
  // Mejor camino que acaba en cada detección. Se pueden saltar muestras: en alguna no se la ve.
  const nodes = [];
  let end = null;
  for (const s of samples) {
    const earlier = nodes.length;
    for (const c of s.found) {
      const node = { t: s.t, box: c.box, total: 0, prev: null };
      for (let k = 0; k < earlier; k++) {
        const v = nodes[k].total - jump(nodes[k].box, c.box, s.t - nodes[k].t);
        if (v > node.total) { node.total = v; node.prev = nodes[k]; }
      }
      node.total += value(s, c);
      nodes.push(node);
      if (!end || node.total > end.total) end = node;
    }
  }
  const path = [];
  for (let n = end; n; n = n.prev) path.push({ t: n.t, box: n.box });
  return path.reverse();
}

/** Posición estimada en el instante t a partir de un camino [{ t, box }]. */
export function boxAt(path, t) {
  const i = path.findIndex((p) => p.t >= t);
  if (i <= 0) return path[i === 0 ? 0 : path.length - 1].box;
  const a = path[i - 1], b = path[i], q = (t - a.t) / (b.t - a.t);
  return Object.fromEntries(['cx', 'cy', 'w', 'h'].map((k) => [k, a.box[k] + (b.box[k] - a.box[k]) * q]));
}

/** Por debajo de esta proporción respecto a los cuerpos principales, es gente del fondo. */
export const SMALL = 0.58;

/**
 * Comprueba si cada seguimiento está sobre alguien que hace el poomsae y no sobre el público.
 * people: [{ box, ok }], ok = la está viendo; found: [{ box, score }], todos los cuerpos del fotograma.
 * Devuelve, para cada persona, { state: 'ok' | 'move' | 'wrong' | 'unknown', box }.
 */
export function reassign(people, found) {
  const bodies = dedupe(found.filter((c) => c.score >= 0.12));
  const sizes = bodies.map((c) => sizeOf(c.box)).sort((a, b) => b - a);
  const followed = bodies.filter((c) => people.some((p) => p.ok && gap(p.box, c.box) < 0.35)).map((c) => sizeOf(c.box));
  // Se mira el segundo más grande, o el mayor de los ya seguidos: alguien que cruza muy cerca
  // de la cámara no cambia la referencia.
  const main = followed.length ? Math.max(sizes[1] ?? 0, ...followed) : sizes[0];
  if (!main) return people.map(() => ({ state: 'unknown' }));
  const right = (b) => sizeOf(b) >= main * SMALL && sizeOf(b) <= main * 1.8;
  const free = new Set(bodies.filter((c) => right(c.box)));
  const out = people.map((p) => {
    if (!p.ok) return { state: 'unknown' };
    const here = bodies.filter((c) => gap(c.box, p.box) < 0.35).sort((a, b) => gap(a.box, p.box) - gap(b.box, p.box))[0];
    if (!right((here ?? p).box)) return { state: 'wrong' };
    if (here && !free.delete(here)) return { state: 'wrong' }; // ya la sigue otro
    return { state: 'ok' };
  });
  // A quien le falta sitio, el cuerpo libre más cercano.
  const pairs = people.flatMap((p, k) => (out[k].state === 'ok' ? [] : [...free].map((c) => ({ k, c, d: gap(p.box, c.box) }))));
  for (const { k, c } of pairs.sort((a, b) => a.d - b.d)) {
    if (out[k].box || !free.delete(c)) continue;
    out[k] = { state: out[k].state === 'wrong' ? 'wrong' : 'move', box: c.box };
  }
  return out;
}

/** Cosas que parecen un cuerpo pero no se mueven en todo el vídeo: nunca se deben seguir. */
export function stillObjects(samples, paths) {
  const still = samples.flatMap((s) => s.found.filter((c) => c.motion < 0.015).map((c) => c.box));
  const out = [];
  for (const b of still) {
    if (out.some((o) => gap(o, b) < 0.25)) continue;
    const times = still.filter((o) => gap(o, b) < 0.25).length;
    const someone = paths.some((path) => path.some((p) => gap(p.box, b) < 0.25));
    if (times >= samples.length * 0.4 && !someone) out.push(b);
  }
  return out;
}

/**
 * Caminos de todas las personas que hacen el poomsae, de izquierda a derecha.
 * Se busca la que mejor se ve, se retiran sus detecciones y se repite.
 */
export function choosePaths(samples, max = 6) {
  // El público del fondo se ve bastante más pequeño que quienes hacen el poomsae.
  let rest = samples.map((s) => {
    const largest = Math.max(0, ...s.found.filter((c) => c.motion >= 0.015 && c.score >= 0.12).map((c) => sizeOf(c.box)));
    return { ...s, found: s.found.filter((c) => sizeOf(c.box) >= largest * SMALL) };
  });
  const people = [];
  let reference = 0;
  while (people.length < max) {
    const path = choosePath(rest, null, 0.6); // más caro moverse: que no salte de una persona a otra
    if (!path.length) break;
    const size = path.map((p) => sizeOf(p.box)).sort((a, b) => a - b)[path.length >> 1];
    let quality = 0;
    const kept = path.filter((p) => {
      const c = rest.find((s) => s.t === p.t).found.find((f) => f.box === p.box);
      const ok = sizeOf(p.box) / size < 1.8 && size / sizeOf(p.box) < 1.8;
      if (ok) quality += c.score * clamp(c.motion / 0.06, 0, 1);
      return ok;
    });
    quality /= samples.length;
    reference ||= quality;
    // Público, objetos y reflejos parciales: se ven peor, se mueven menos o salen a ratos.
    if (quality < reference * 0.35 || quality < 0.08 || kept.length < samples.length * 0.4) break;
    people.push(kept);
    rest = rest.map((s) => {
      const mine = path.find((p) => p.t === s.t);
      return mine ? { ...s, found: s.found.filter((c) => gap(c.box, mine.box) >= 0.35) } : s;
    });
  }
  const x = (path) => path.reduce((s, p) => s + p.box.cx, 0) / path.length;
  return people.sort((a, b) => x(a) - x(b));
}

const ZOOMS = [[2.4, 1.35], [2, 3], [1.5, 2.7], [1.2, 2.2]];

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

  /** Mientras no se la vea, dónde debería estar. */
  expect(box) {
    if (this.lost) this.box = { ...this.box, cx: box.cx, cy: box.cy };
  }

  around(k) {
    const side = Math.max(sizeOf(this.box), this.H * 0.08) * k;
    return { x: this.box.cx - side / 2, y: this.box.cy - side / 2, w: side, h: side };
  }

  /** De los cuerpos encontrados, el que encaja con la persona que se seguía. */
  pick(poses, others = []) {
    return poses
      .map((p) => ({ ...p, box: boxOf(p.raw, this.W, this.H) }))
      .map((p) => ({ ...p, d: gap(p.box, this.box), ratio: sizeOf(p.box) / sizeOf(this.box) }))
      .filter((p) => p.d < 0.5 + 0.2 * this.lost && p.ratio > 0.45 && p.ratio < 2.2)
      // Con varias personas: ni la que ya sigue otro, ni la que encaja mejor con otro.
      .filter((p) => !others.some((o) => (o.seen ? gap(p.box, o.box) < 0.2 : gap(p.box, o.box) < p.d * 0.7)))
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

  /**
   * Analiza un fotograma. Devuelve { raw, lm } en coordenadas del vídeo, o null.
   * others: [{ box, seen }], dónde están las demás personas (seen = ya localizada en este fotograma).
   */
  step(source, others = []) {
    if (!this.box) return null;
    this.moveZone();
    const tracked = this.tracker && this.pick(this.tracker.track(source, this.zone), others);
    let near = tracked;
    // Recién empezado, el seguimiento aún no es fiable: se prefiere una detección nueva.
    if (!tracked || this.fresh < 3) near = this.pick(this.detectIn(source, this.around(1.7)), others) ?? tracked;
    // Si no se la ve, se prueba con otros tamaños de recorte: el detector es sensible al encuadre.
    for (const k of ZOOMS[this.lost % ZOOMS.length]) near ??= this.pick(this.detectIn(source, this.around(k)), others);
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
