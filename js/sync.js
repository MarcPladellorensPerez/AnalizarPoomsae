// Vista sincronizada de maestro y alumno: manda el tiempo del alumno y el maestro
// se acelera, frena o salta para estar siempre en el mismo movimiento.
import { CONNECTIONS, LM, facing, clamp } from './analysis.js';

const WINDOW = 0.3; // segundos de suavizado a cada lado
const LOOP = 1; // segundos a cada lado al repetir

/** Función t (alumno) -> t (referencia), creciente y suavizada, a partir de compare().curve. */
export function buildTimeMap(curve) {
  const pts = curve.map((c) => {
    const win = curve.filter((x) => Math.abs(x.t - c.t) <= WINDOW);
    return { t: c.t, r: win.reduce((s, x) => s + x.refT, 0) / win.length };
  });
  for (let i = 1; i < pts.length; i++) pts[i].r = Math.max(pts[i].r, pts[i - 1].r);
  return (t) => {
    const [i, q] = locate(pts, t);
    return pts[i].r + (pts[Math.min(i + 1, pts.length - 1)].r - pts[i].r) * q;
  };
}

/** Posición de t en una lista ordenada por .t: [índice anterior, fracción hasta el siguiente]. */
function locate(list, t) {
  let lo = 0, hi = list.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (list[m].t <= t) lo = m; else hi = m - 1;
  }
  const next = list[lo + 1];
  return [lo, next ? clamp((t - list[lo].t) / (next.t - list[lo].t), 0, 1) : 0];
}

/** Postura 3D en el instante t, interpolada entre fotogramas. */
export function poseAt(frames, t) {
  const [i, q] = locate(frames, t);
  const a = frames[i].lm, b = (frames[i + 1] || frames[i]).lm;
  return a.map((p, k) => ({
    x: p.x + (b[k].x - p.x) * q, y: p.y + (b[k].y - p.y) * q, z: p.z + (b[k].z - p.z) * q, v: Math.min(p.v, b[k].v),
  }));
}

const middle = (lm, a, b) => ['x', 'y', 'z'].map((k) => (lm[a][k] + lm[b][k]) / 2);

/** Tamaño del tronco (mediana) y orientación al empezar, para igualar a dos personas. */
export function bodyFrame(frames) {
  const torsos = frames.map(({ lm }) => Math.hypot(...middle(lm, LM.L_SHOULDER, LM.R_SHOULDER)
    .map((v, i) => v - middle(lm, LM.L_HIP, LM.R_HIP)[i]))).sort((a, b) => a - b);
  return { torso: torsos[torsos.length >> 1], yaw: facing(frames[0].lm) };
}

/** Proyecta la postura en 2D: cadera en el origen, en troncos, vista desde `view` grados. */
export function project(lm, { torso, yaw }, view = 0) {
  const [hx, hy, hz] = middle(lm, LM.L_HIP, LM.R_HIP);
  const a = ((view - yaw) * Math.PI) / 180;
  return lm.map((p) => ({
    x: ((p.x - hx) * Math.cos(a) - (p.z - hz) * Math.sin(a)) / torso, y: (p.y - hy) / torso, v: p.v,
  }));
}

function drawSkeleton(ctx, pts, color, width, bad = new Set()) {
  const { width: w, height: h } = ctx.canvas;
  const s = h / 4.8, X = (p) => w / 2 + p.x * s, Y = (p) => h * 0.46 + p.y * s;
  ctx.lineCap = 'round';
  ctx.lineWidth = width;
  for (const [i, j] of CONNECTIONS) {
    if (pts[i].v < 0.3 || pts[j].v < 0.3) continue;
    ctx.strokeStyle = bad.has(i) && bad.has(j) ? '#ff4d6d' : color;
    ctx.beginPath();
    ctx.moveTo(X(pts[i]), Y(pts[i]));
    ctx.lineTo(X(pts[j]), Y(pts[j]));
    ctx.stroke();
  }
  const n = pts[LM.NOSE];
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(X(n), Y(n), s * 0.22, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * Reproductor sincronizado. `ref` y `stu` son { frames, video } (video puede ser null
 * si solo hay postura guardada). onTick(t, playing) avisa de cada cambio.
 */
export class SyncPlayer {
  constructor({ ref, stu, curve, canvas, getBad, onTick }) {
    Object.assign(this, { ref, stu, canvas, getBad, onTick });
    this.map = buildTimeMap(curve);
    this.start = curve[0].t;
    this.end = curve[curve.length - 1].t;
    this.refBody = bodyFrame(ref.frames);
    this.stuBody = bodyFrame(stu.frames);
    this.t = this.start;
    this.speed = 1;
    this.view = 0;
    this.loop = null;
    this.playing = false;
    this.seek(this.start);
  }

  /** Va al instante t del alumno. refT fuerza el del maestro (p. ej. un tramo que falta). */
  seek(t, refT = this.map(t)) {
    this.t = clamp(t, this.start, this.end);
    this.refT = refT;
    if (this.loop) this.setLoop(true);
    if (this.stu.video) this.stu.video.currentTime = this.t;
    if (this.ref.video) this.ref.video.currentTime = refT;
    this.draw();
  }

  setLoop(on) {
    this.loop = on ? [Math.max(this.start, this.t - LOOP), Math.min(this.end, this.t + LOOP)] : null;
  }

  setSpeed(speed) {
    this.speed = speed;
    if (this.stu.video) this.stu.video.playbackRate = speed;
  }

  setView(view) {
    this.view = view;
    this.draw();
  }

  async play() {
    if (this.playing) return;
    if (this.t >= this.end - 0.05) this.seek(this.start);
    this.playing = true;
    this.last = performance.now();
    if (this.stu.video) {
      this.stu.video.playbackRate = this.speed;
      try { await this.stu.video.play(); } catch { this.pause(); return; }
    }
    if (this.playing) this.raf = requestAnimationFrame(() => this.tick());
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.stu.video?.pause();
    this.ref.video?.pause();
    this.draw();
  }

  tick() {
    if (!this.playing) return;
    const now = performance.now();
    const video = this.stu.video;
    if (!video) this.t += ((now - this.last) / 1000) * this.speed;
    else if (!video.seeking) this.t = video.currentTime;
    this.last = now;
    if (this.loop && this.t >= this.loop[1]) {
      const loop = this.loop;
      this.loop = null;
      this.seek(loop[0]);
      this.loop = loop;
      if (video?.paused) video.play().catch(() => {});
    } else if (this.t >= this.end || video?.ended) {
      this.t = this.end;
      this.pause();
      return;
    }
    this.refT = this.map(this.t);
    this.follow();
    this.draw();
    this.raf = requestAnimationFrame(() => this.tick());
  }

  /** Lleva el vídeo del maestro a su sitio: ajusta la velocidad y solo salta si se aleja. */
  follow() {
    const v = this.ref.video;
    if (!v || v.seeking) return;
    const drift = this.refT - v.currentTime;
    if (Math.abs(drift) > 0.4) { v.currentTime = this.refT; return; }
    const slope = (this.map(this.t + 0.2) - this.map(this.t)) / 0.2;
    const rate = slope * this.speed + drift * 2;
    if (rate < 0.07) { if (!v.paused) v.pause(); return; }
    v.playbackRate = clamp(rate, 0.07, 4);
    if (v.paused && !v.ended) v.play().catch(() => {});
  }

  draw() {
    const c = this.canvas, dpr = window.devicePixelRatio || 1;
    const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    drawSkeleton(ctx, project(poseAt(this.ref.frames, this.refT), this.refBody, this.view), 'rgba(78,168,255,.75)', 7 * dpr);
    drawSkeleton(ctx, project(poseAt(this.stu.frames, this.t), this.stuBody, this.view), '#38e8a1', 3 * dpr, this.getBad(this.t));
    this.onTick(this.t, this.playing);
  }
}
