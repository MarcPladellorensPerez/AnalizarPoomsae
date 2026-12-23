// Dibujo del esqueleto sobre un canvas superpuesto al vídeo.
import { CONNECTIONS, JOINTS } from './analysis.js';

const OK = '#38e8a1';
const BAD = '#ff4d6d';
const POINT = '#ffffff';

/** Dibuja landmarks normalizados (raw) sobre el canvas. `bad` = Set de índices a resaltar. */
export function drawPose(ctx, raw, { bad = new Set(), mirror = false, over = false, label = '', dim = false } = {}) {
  const { width: w, height: h } = ctx.canvas;
  if (!over) ctx.clearRect(0, 0, w, h);
  if (!raw) return;
  ctx.globalAlpha = dim ? 0.4 : 1;
  const X = (p) => (mirror ? 1 - p.x : p.x) * w;
  const lw = Math.max(2, w / 220);
  ctx.lineCap = 'round';
  for (const [a, b] of CONNECTIONS) {
    const pa = raw[a], pb = raw[b];
    if (!pa || !pb || (pa.visibility ?? 1) < 0.3 || (pb.visibility ?? 1) < 0.3) continue;
    ctx.strokeStyle = bad.has(a) && bad.has(b) ? BAD : OK;
    ctx.lineWidth = lw * 1.6;
    ctx.beginPath();
    ctx.moveTo(X(pa), pa.y * h);
    ctx.lineTo(X(pb), pb.y * h);
    ctx.stroke();
  }
  for (let i = 11; i < raw.length; i++) {
    const p = raw[i];
    if ((p.visibility ?? 1) < 0.3) continue;
    ctx.fillStyle = bad.has(i) ? BAD : POINT;
    ctx.beginPath();
    ctx.arc(X(p), p.y * h, lw * (bad.has(i) ? 2.4 : 1.4), 0, Math.PI * 2);
    ctx.fill();
  }
  if (label) {
    const r = lw * 4.5, x = X(raw[0]), y = Math.max(r, Math.min(...raw.slice(0, 13).map((p) => p.y)) * h - r * 2);
    ctx.fillStyle = dim ? '#8b93a7' : OK;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#062317';
    ctx.font = `700 ${r * 1.3}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y);
  }
  ctx.globalAlpha = 1;
}

/** Índices de landmarks de las articulaciones con más de `threshold` grados de error. */
export function badLandmarks(diffs, threshold = 20) {
  const s = new Set();
  if (!diffs) return s;
  diffs.forEach((d, k) => {
    if (Number.isFinite(d) && d > threshold) JOINTS[k].pts.forEach((i) => s.add(i));
  });
  return s;
}

export function nearestIndex(frames, t) {
  let lo = 0, hi = frames.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (frames[m].t < t) lo = m + 1; else hi = m;
  }
  if (lo > 0 && Math.abs(frames[lo - 1].t - t) < Math.abs(frames[lo].t - t)) lo--;
  return Math.abs(frames[lo].t - t) < 0.5 ? lo : -1;
}

/**
 * Mantiene el esqueleto sincronizado con la reproducción del vídeo.
 * getOthers() devuelve { label, list: [{ frames, label }] } si hay más personas.
 * getFrames() devuelve los fotogramas analizados; getBad(t) los puntos a resaltar en ese instante.
 */
export function attachOverlay(video, canvas, getFrames, getBad = () => new Set(), getOthers = () => null) {
  const ctx = canvas.getContext('2d');
  const render = () => {
    const frames = getFrames();
    if (!frames || !frames.length) { ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) { canvas.width = video.videoWidth; canvas.height = video.videoHeight; }
    const i = nearestIndex(frames, video.currentTime);
    // Con varias personas: las demás, atenuadas; la elegida, encima.
    const others = getOthers();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const o of others?.list ?? []) {
      const k = nearestIndex(o.frames, video.currentTime);
      if (k >= 0) drawPose(ctx, o.frames[k].raw, { over: true, dim: true, label: o.label });
    }
    drawPose(ctx, i >= 0 ? frames[i].raw : null, { bad: i >= 0 ? getBad(frames[i].t) : new Set(), over: true, label: others?.label });
  };
  let raf = 0;
  const loop = () => { render(); if (!video.paused && !video.ended) raf = requestAnimationFrame(loop); };
  // Un solo bucle, aunque el vídeo se pare y arranque muchas veces seguidas.
  video.addEventListener('play', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); });
  video.addEventListener('seeked', render);
  video.addEventListener('loadeddata', render);
  return render;
}

/** Gráfica de puntuación en el tiempo. Devuelve una función t -> x para gestionar clics. */
export function drawCurve(canvas, curve, { cursor = null } = {}) {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth, cssH = canvas.clientHeight;
  canvas.width = cssW * dpr; canvas.height = cssH * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);
  const pad = { l: 34, r: 8, t: 8, b: 20 };
  const W = cssW - pad.l - pad.r, H = cssH - pad.t - pad.b;
  const pts = curve.filter((c) => Number.isFinite(c.score));
  if (!pts.length) return;
  const t0 = curve[0].t, t1 = curve[curve.length - 1].t || 1;
  const x = (t) => pad.l + ((t - t0) / (t1 - t0 || 1)) * W;
  const y = (s) => pad.t + (1 - s / 100) * H;

  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = '#8b93a7';
  ctx.strokeStyle = '#2a3142';
  ctx.lineWidth = 1;
  for (const s of [0, 50, 100]) {
    ctx.beginPath(); ctx.moveTo(pad.l, y(s)); ctx.lineTo(pad.l + W, y(s)); ctx.stroke();
    ctx.fillText(String(s), 6, y(s) + 4);
  }
  const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + H);
  grad.addColorStop(0, 'rgba(56,232,161,0.35)');
  grad.addColorStop(1, 'rgba(56,232,161,0)');
  ctx.beginPath();
  ctx.moveTo(x(pts[0].t), y(0));
  pts.forEach((p) => ctx.lineTo(x(p.t), y(p.score)));
  ctx.lineTo(x(pts[pts.length - 1].t), y(0));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(x(p.t), y(p.score)) : ctx.moveTo(x(p.t), y(p.score))));
  ctx.strokeStyle = OK;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (cursor !== null) {
    ctx.strokeStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(x(cursor), pad.t); ctx.lineTo(x(cursor), pad.t + H); ctx.stroke();
  }
  return { tFromX: (px) => t0 + ((px - pad.l) / W) * (t1 - t0) };
}
