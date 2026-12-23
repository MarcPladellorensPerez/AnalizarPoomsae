// Envoltorio de MediaPipe Pose Landmarker (se carga desde CDN, se ejecuta en el navegador).
import { toWorld } from './analysis.js';
import { tiles, dedupe, choosePath, choosePaths, stillObjects, reassign, sizeOf, SMALL, boxAt, gap, Follower, boxOf, bodyScore, motionIn, smooth } from './person.js';

const VERSION = '0.10.14';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
const TIMEOUT = 15000;

let landmarkerPromise = null;

export function getLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { PoseLandmarker, FilesetResolver } = await import(`${CDN}/vision_bundle.mjs`);
      const vision = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
      const make = async (options) => {
        const opts = (delegate) => ({ baseOptions: { modelAssetPath: MODEL, delegate }, ...options });
        try {
          return await PoseLandmarker.createFromOptions(vision, opts('GPU'));
        } catch {
          return await PoseLandmarker.createFromOptions(vision, opts('CPU'));
        }
      };
      // Uno busca cuerpos en una imagen suelta; el otro sigue a la persona ya localizada.
      // Solo con el segundo, MediaPipe se queda enganchado a lo primero que ve, sea o no una persona.
      const finder = await make({ runningMode: 'IMAGE', numPoses: 3, minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4 });
      // Cada persona necesita su propio seguimiento; los de más se crean solo si hacen falta.
      const trackers = [];
      const tracker = (k) => (trackers[k] ??= make({ runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 }));
      await tracker(0);
      return { finder, tracker };
    })().catch((e) => {
      console.error(e);
      landmarkerPromise = null;
      throw new Error('No se pudo cargar el detector de postura. Comprueba tu conexión a internet y vuelve a intentarlo.');
    });
  }
  return landmarkerPromise;
}

let work = null;
let clock = 0; // MediaPipe exige marcas de tiempo estrictamente crecientes

/** Herramientas de detección para un vídeo de W×H. Las zonas van en píxeles; raw, en 0..1 de la imagen entera. */
function detector({ finder }, W, H, stepMs = 100) {
  work ??= document.createElement('canvas');
  const ctx = work.getContext('2d');
  const crop = (source, zone) => {
    const k = 512 / Math.max(zone.w, zone.h);
    work.width = Math.round(zone.w * k);
    work.height = Math.round(zone.h * k);
    ctx.fillStyle = '#808080'; // lo que quede fuera de la imagen
    ctx.fillRect(0, 0, work.width, work.height);
    if (source) ctx.drawImage(source, -zone.x * k, -zone.y * k, W * k, H * k);
    return work;
  };
  const read = (res, zone) => res.landmarks.map((l, i) => ({
    raw: l.map((p) => ({ x: (zone.x + p.x * zone.w) / W, y: (zone.y + p.y * zone.h) / H, z: (p.z * zone.w) / W, visibility: p.visibility })),
    lm: toWorld(res.worldLandmarks[i]),
  }));
  const next = () => (clock = Math.max(clock + 1, Math.round(clock + stepMs)));
  return {
    detectIn: (source, zone) => read(finder.detect(crop(source, zone)), zone),
    trackWith: (tracker) => ({
      track: (source, zone) => read(tracker.detectForVideo(crop(source, zone), next()), zone),
      // Una imagen vacía hace que olvide lo que seguía.
      reset: () => tracker.detectForVideo(crop(null, { x: 0, y: 0, w: 1, h: 1 }), next()),
    }),
  };
}

const findAll = (detectIn, source, W, H) => dedupe(tiles(W, H).flatMap((zone) => detectIn(source, zone))
  .map((p) => ({ box: boxOf(p.raw, W, H), score: bodyScore(p.raw) })));

/** Seguimiento en directo: busca a la persona y, mientras no la pierda, la sigue. */
export async function liveTracker() {
  const lmk = await getLandmarker();
  const tracker = await lmk.tracker(0);
  let follower = null;
  return (source) => {
    const W = source.videoWidth, H = source.videoHeight;
    if (!follower || follower.W !== W || follower.H !== H) {
      const d = detector(lmk, W, H, 40);
      follower = new Follower(d.detectIn, W, H, d.trackWith(tracker));
    }
    if (!follower.box || follower.lost > 8) {
      const best = findAll(follower.detectIn, source, W, H).filter((c) => c.score > 0.2)
        .sort((a, b) => b.score * b.box.h - a.score * a.box.h)[0];
      if (!best) return null;
      follower.start(best.box);
    }
    return follower.step(source);
  };
}

const GW = 160, GH = 90, SAMPLES = 9;

/** Encuentra a cada persona en varios instantes repartidos por el vídeo: { paths: [[{ t, box }]], objects: [box] }. */
async function locate(video, { from, to }, detectIn, { hint, everyone, signal, onProgress }) {
  const W = video.videoWidth, H = video.videoHeight;
  const small = Object.assign(document.createElement('canvas'), { width: GW, height: GH });
  const ctx = small.getContext('2d', { willReadFrequently: true });
  const dur = to - from;
  const count = everyone ? Math.min(24, Math.max(12, Math.ceil(dur / 4))) : SAMPLES;
  const times = Array.from({ length: count }, (_, i) => from + (dur * (i + 0.25)) / count);
  const pointed = hint && Math.min(Math.max(hint.t, from), from + dur * 0.999);
  if (hint) times.push(pointed);
  times.sort((a, b) => a - b);
  const samples = [];
  for (const [i, t] of times.entries()) {
    await seek(video, t, signal);
    ctx.drawImage(video, 0, 0, GW, GH);
    const { data } = ctx.getImageData(0, 0, GW, GH);
    const gray = Float32Array.from({ length: GW * GH }, (_, k) => (data[k * 4] + data[k * 4 + 1] + data[k * 4 + 2]) / 3);
    samples.push({ t, gray, found: findAll(detectIn, video, W, H) });
    onProgress((i + 1) / times.length);
    await new Promise((r) => setTimeout(r)); // deja respirar a la página
  }
  // Fondo: la mediana de cada píxel. Lo que no cambia no puede ser quien hace el poomsae.
  const background = Float32Array.from({ length: GW * GH }, (_, k) => {
    const v = samples.map((s) => s.gray[k]).sort((a, b) => a - b);
    return v[v.length >> 1];
  });
  for (const s of samples) for (const c of s.found) c.motion = motionIn(s.gray, background, GW, GH, c.box, W, H);
  const result = (paths) => ({ paths, objects: stillObjects(samples, paths) });
  if (everyone) return result(choosePaths(samples));
  const path = choosePath(samples, hint && { t: pointed, x: hint.x * W, y: hint.y * H });
  return result(path.length ? [path] : []);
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
 * `hint` = { t, x, y } (0..1) señala a la persona si la búsqueda automática se equivoca.
 * Con `everyone` sigue a todas las personas. Devuelve { people: [frames], frames (los de la
 * primera), width, height }, con frames = [{ t, raw, lm }].
 */
export async function extractFromVideo(url, { fps = 10, onProgress, signal, hint = null, everyone = false, from = 0, to = Infinity } = {}) {
  const lmk = await getLandmarker();
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    await waitFor(video, 'loadeddata', signal, () => { video.src = url; video.load(); });
    // Algunos vídeos grabados en el navegador no declaran su duración hasta ir al final.
    if (!Number.isFinite(video.duration)) await seek(video, 1e7, signal);
    const whole = Number.isFinite(video.duration) ? video.duration : video.currentTime;
    if (!(whole > 0) || !video.videoWidth) throw new Error('El archivo no contiene vídeo.');
    // Solo se analiza el tramo pedido; los tiempos siguen siendo los del vídeo.
    from = Math.min(Math.max(0, from), whole);
    const dur = Math.min(to, whole) - from;
    if (!(dur > 0)) throw new Error('El tramo elegido está vacío.');
    const step = 1 / fps;

    const W = video.videoWidth, H = video.videoHeight;
    const { detectIn, trackWith } = detector(lmk, W, H, step * 1000);
    const { paths, objects } = await locate(video, { from, to: from + dur }, detectIn, { hint, everyone, signal, onProgress: (p) => onProgress?.(p * 0.2) });
    if (!paths.length) return { frames: [], people: [], width: W, height: H };

    const people = [];
    for (const [k, path] of paths.entries()) {
      const follower = new Follower(detectIn, W, H, trackWith(await lmk.tracker(k)));
      follower.start(path[0].box);
      people.push({ path, follower, found: [], next: 0, sure: false, checked: -1, size: 0, small: 0 });
    }
    // Con varias personas se repasa a menudo quién es quién: en una retransmisión la cámara
    // se mueve o cambia de plano, y un seguimiento podría acabar sobre el público.
    let review = from;
    const check = (t) => {
      const visible = findAll(detectIn, video, W, H).filter((c) => !objects.some((o) => gap(o, c.box) < 0.2));
      const result = reassign(people.map((p) => ({ box: p.follower.box, ok: p.sure && !p.follower.lost })), visible);
      result.forEach(({ state, box }, k) => {
        const p = people[k];
        // Lo seguido desde el último repaso era de otra persona.
        const now = box ?? (state === 'ok' ? p.follower.box : null);
        // Si de golpe es mucho más pequeña, o se ha alejado la cámara o es alguien del fondo: se espera.
        const shrunk = now && sizeOf(now) < p.size * SMALL && p.small++ < 3;
        if (state === 'wrong' || shrunk) { p.found = p.found.filter((f) => f.t <= p.checked); p.sure = false; }
        if (!now || shrunk) return;
        if (box) { p.follower.start(box); p.sure = true; }
        Object.assign(p, { checked: t, size: sizeOf(now), small: 0 });
      });
      review = t + (people.every((p) => p.sure && !p.follower.lost) ? 1 : 0.4);
    };
    const total = Math.ceil(dur * fps - 1e-6);
    for (let i = 0; i < total; i++) {
      const t = from + i * step;
      // Las muestras ya localizadas corrigen el rumbo si se la ha perdido.
      for (const p of people) {
        while (p.next < p.path.length && p.path[p.next].t <= t + step / 2) {
          const { box } = p.path[p.next];
          const taken = people.some((o) => o !== p && o.sure && !o.follower.lost && gap(o.follower.box, box) < 0.35);
          if (!taken && (!p.sure || p.follower.lost > 2 || gap(p.follower.box, box) > 0.8)) { p.follower.start(box); p.sure = true; }
          p.next++;
        }
        // Entre muestras muy separadas la cámara puede haberse movido: ahí no se supone nada.
        if (dur / p.path.length < 5) p.follower.expect(boxAt(p.path, t));
        p.seen = false;
      }
      await seek(video, t, signal);
      const lost = people.some((p) => !p.sure || p.follower.lost > 1);
      if (people.length < 2) people[0].sure = true;
      else if (t >= review || (lost && t >= review - 0.6)) check(t);
      for (const p of people) {
        if (!p.sure) continue; // mejor nada que otra persona
        const others = people.filter((o) => o !== p && o.sure).map((o) => ({ box: o.follower.box, seen: o.seen }))
          .concat(objects.map((box) => ({ box, seen: true })));
        const pose = p.follower.step(video, others);
        p.seen = !!pose;
        if (pose) p.found.push({ t, ...pose });
      }
      onProgress?.(0.2 + (0.8 * (i + 1)) / total);
    }
    signal?.throwIfAborted();
    const list = people.filter((p) => p.found.length > 2).map((p) => smooth(p.found, step));
    // De izquierda a derecha según dónde han estado todo el tiempo, no solo en las muestras.
    const x = (frames) => frames.reduce((s, f) => s + f.raw[23].x + f.raw[24].x, 0) / frames.length;
    list.sort((a, b) => x(a) - x(b));
    return { frames: list[0] ?? [], people: list, width: video.videoWidth, height: video.videoHeight };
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
