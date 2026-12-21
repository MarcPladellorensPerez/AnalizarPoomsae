// Envoltorio de MediaPipe Pose Landmarker (se carga desde CDN, se ejecuta en el navegador).
import { toAspect } from './analysis.js';

const VERSION = '0.10.14';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';

let landmarkerPromise = null;
let lastTs = 0;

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
    })();
    landmarkerPromise.catch(() => { landmarkerPromise = null; });
  }
  return landmarkerPromise;
}

/** Detecta la pose en el fotograma actual del vídeo/cámara. Devuelve landmarks crudos o null. */
export async function detect(source) {
  const lmk = await getLandmarker();
  // MediaPipe exige marcas de tiempo estrictamente crecientes.
  lastTs = Math.max(lastTs + 1, Math.round(performance.now()));
  const res = lmk.detectForVideo(source, lastTs);
  return res.landmarks && res.landmarks[0] ? res.landmarks[0] : null;
}

function seek(video, t) {
  return new Promise((resolve) => {
    const done = () => { video.removeEventListener('seeked', done); resolve(); };
    video.addEventListener('seeked', done);
    video.currentTime = t;
  });
}

/**
 * Recorre un vídeo fotograma a fotograma (a `fps`) y extrae la pose.
 * Devuelve [{ t, raw, lm }], donde raw son landmarks normalizados (para dibujar)
 * y lm están corregidos por la relación de aspecto (para analizar).
 */
export async function extractFromVideo(video, { fps = 10, onProgress, signal } = {}) {
  await getLandmarker();
  if (video.readyState < 1) await new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }));
  video.pause();
  const dur = video.duration;
  const frames = [];
  const w = video.videoWidth, h = video.videoHeight;
  for (let t = 0; t < dur; t += 1 / fps) {
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    await seek(video, t);
    let raw = await detect(video);
    // El seguimiento necesita unos fotogramas para converger: repetimos el primero.
    if (t === 0) for (let k = 0; k < 4; k++) raw = (await detect(video)) || raw;
    if (raw) frames.push({ t, raw, lm: toAspect(raw, w, h) });
    onProgress?.(Math.min(1, t / dur));
  }
  onProgress?.(1);
  await seek(video, 0);
  return frames;
}

/** Guarda solo lo necesario para poder reutilizar una referencia. */
export function serializeFrames(frames, meta = {}) {
  const r = (v) => Math.round(v * 10000) / 10000;
  return {
    app: 'AnalizarPoomsae',
    version: 1,
    ...meta,
    frames: frames.map((f) => ({ t: r(f.t), raw: f.raw.map((p) => [r(p.x), r(p.y), r(p.z ?? 0), r(p.visibility ?? 1)]) })),
  };
}

export function deserializeFrames(json) {
  if (!json || !Array.isArray(json.frames)) throw new Error('Archivo de referencia no válido.');
  const w = json.width || 16, h = json.height || 9;
  return json.frames.map((f) => {
    const raw = f.raw.map(([x, y, z, visibility]) => ({ x, y, z, visibility }));
    return { t: f.t, raw, lm: toAspect(raw, w, h) };
  });
}
