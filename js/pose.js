// Envoltorio de MediaPipe Pose Landmarker (se carga desde CDN, se ejecuta en el navegador).
import { toWorld } from './analysis.js';

const VERSION = '0.10.14';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
const TIMEOUT = 15000;

let landmarkerPromise = null;
let clock = 0; // MediaPipe exige marcas de tiempo estrictamente crecientes

export function getLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { PoseLandmarker, FilesetResolver } = await import(`${CDN}/vision_bundle.mjs`);
      const vision = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      try {
        return await PoseLandmarker.createFromOptions(vision, opts('GPU'));
      } catch {
        return await PoseLandmarker.createFromOptions(vision, opts('CPU'));
      }
    })().catch((e) => {
      console.error(e);
      landmarkerPromise = null;
      throw new Error('No se pudo cargar el detector de postura. Comprueba tu conexión a internet y vuelve a intentarlo.');
    });
  }
  return landmarkerPromise;
}

/**
 * Detecta la pose en el fotograma actual. `stepMs` es el tiempo transcurrido desde el
 * anterior: MediaPipe lo usa para suavizar. Devuelve { raw, lm } o null, con raw en
 * coordenadas de imagen (para dibujar) y lm en 3D (para analizar).
 */
export async function detect(source, stepMs = 33) {
  const lmk = await getLandmarker();
  clock += Math.max(1, Math.round(stepMs));
  const res = lmk.detectForVideo(source, clock);
  const raw = res.landmarks?.[0], world = res.worldLandmarks?.[0];
  return raw && world ? { raw, lm: toWorld(world) } : null;
}

/** Espera un evento del vídeo; falla si el vídeo da error, se cancela o no responde. */
function waitFor(video, event, signal, action) {
  return new Promise((resolve, reject) => {
    const end = (fn, arg) => {
      clearTimeout(timer);
      video.removeEventListener(event, ok);
      video.removeEventListener('error', bad);
      signal?.removeEventListener('abort', cancel);
      fn(arg);
    };
    const ok = () => end(resolve);
    const bad = () => end(reject, new Error('El navegador no puede leer este vídeo. Prueba a convertirlo a MP4 (H.264).'));
    const cancel = () => end(reject, new DOMException('Cancelado', 'AbortError'));
    const timer = setTimeout(() => end(reject, new Error('El vídeo no responde. Prueba con otro archivo.')), TIMEOUT);
    if (signal?.aborted) return cancel();
    video.addEventListener(event, ok);
    video.addEventListener('error', bad);
    signal?.addEventListener('abort', cancel);
    action();
  });
}

const seek = (video, t, signal) => waitFor(video, 'seeked', signal, () => { video.currentTime = t; });

/**
 * Recorre un vídeo (URL) a `fps` y extrae la pose. Usa un <video> propio para que
 * reproducir el que se ve en pantalla no estropee el análisis.
 * Devuelve { frames: [{ t, raw, lm }], width, height }.
 */
export async function extractFromVideo(url, { fps = 10, onProgress, signal } = {}) {
  await getLandmarker();
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    await waitFor(video, 'loadeddata', signal, () => { video.src = url; video.load(); });
    // Algunos vídeos grabados en el navegador no declaran su duración hasta ir al final.
    if (!Number.isFinite(video.duration)) await seek(video, 1e7, signal);
    const dur = Number.isFinite(video.duration) ? video.duration : video.currentTime;
    if (!(dur > 0) || !video.videoWidth) throw new Error('El archivo no contiene vídeo.');
    const step = 1 / fps;

    // Pasada previa por el primer segundo: el seguimiento arranca mal y, si no,
    // los primeros fotogramas saldrían con el esqueleto colapsado.
    for (let t = 0; t < Math.min(1, dur); t += 0.1) {
      await seek(video, t, signal);
      await detect(video, 100);
    }

    const frames = [];
    const total = Math.ceil(dur * fps - 1e-6);
    for (let i = 0; i < total; i++) {
      const t = i * step;
      await seek(video, t, signal);
      const pose = await detect(video, step * 1000);
      if (pose) frames.push({ t, ...pose });
      onProgress?.((i + 1) / total);
    }
    signal?.throwIfAborted();
    return { frames, width: video.videoWidth, height: video.videoHeight };
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

/** Guarda lo necesario para reutilizar una referencia. */
export function serializeFrames(frames, meta = {}) {
  const r = (v) => Math.round(v * 10000) / 10000;
  return {
    app: 'AnalizarPoomsae',
    version: 2,
    ...meta,
    frames: frames.map((f) => ({ t: r(f.t), lm: f.lm.map((p) => [r(p.x), r(p.y), r(p.z), r(p.v)]) })),
  };
}

export function deserializeFrames(json) {
  if (json?.app !== 'AnalizarPoomsae' || !Array.isArray(json.frames)) throw new Error('no es un archivo de referencia de AnalizarPoomsae.');
  if (json.version !== 2) throw new Error('es de una versión anterior. Vuelve a analizar el vídeo y guárdalo de nuevo.');
  let last = -Infinity;
  const frames = json.frames.map((f) => {
    const ok = Number.isFinite(f?.t) && f.t > last && Array.isArray(f.lm) && f.lm.length === 33
      && f.lm.every((p) => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite));
    if (!ok) throw new Error('el archivo está dañado.');
    last = f.t;
    return { t: f.t, lm: f.lm.map(([x, y, z, v]) => ({ x, y, z, v })) };
  });
  if (!frames.length) throw new Error('el archivo está vacío.');
  return frames;
}
