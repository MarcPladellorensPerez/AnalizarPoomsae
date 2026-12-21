import { summarize, compare, frameFeatures, classifyStance, formatTime, toAspect, JOINTS } from './analysis.js';
import { getLandmarker, detect, extractFromVideo, serializeFrames, deserializeFrames } from './pose.js';
import { attachOverlay, drawPose, drawCurve, badLandmarks } from './draw.js';

const $ = (id) => document.getElementById(id);
const state = {
  analyzeFrames: null, analyzeMeta: null,
  refFrames: null, refMeta: null,
  stuFrames: null,
  result: null,
};

// ---------- utilidades de interfaz ----------
function status(msg, kind = '') {
  const el = $('status');
  if (!msg) { el.hidden = true; return; }
  el.hidden = false;
  el.className = `status ${kind}`;
  el.textContent = msg;
}

function showTab(name) {
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  document.querySelectorAll('.tab').forEach((s) => (s.hidden = s.id !== `tab-${name}`));
  if (name !== 'camara') stopCamera();
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

function loadVideo(input, video, player) {
  const file = input.files[0];
  if (!file) return null;
  if (video.src) URL.revokeObjectURL(video.src);
  video.src = URL.createObjectURL(file);
  player.hidden = false;
  return file;
}

function kpi(value, label) {
  return `<div class="kpi"><b>${value}</b><span>${label}</span></div>`;
}

function bar(label, pct, suffix = '%', colored = false) {
  const cls = !colored ? '' : pct >= 75 ? '' : pct >= 50 ? 'mid' : 'low';
  return `<div class="bar"><span>${label}</span><div class="track"><div class="fill ${cls}" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div><em>${pct}${suffix}</em></div>`;
}

const STANCE_COLORS = {
  'Ap kubi (larga adelantada)': '#38e8a1',
  'Dwit kubi (atrasada)': '#4ea8ff',
  'Juchum seogi (jinete)': '#c77dff',
  'Ap seogi (caminando)': '#ffd166',
  'Moa / Naranhi seogi (pies juntos)': '#f4a261',
  'Patada / apoyo a una pierna': '#ff4d6d',
  'Transición': '#3a4256',
  'Desconocida': '#20242e',
};

function download(name, data) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function withModel(fn) {
  try {
    status('Cargando el modelo de detección de postura…');
    await getLandmarker();
    status('');
    return await fn();
  } catch (e) {
    console.error(e);
    status(`Error: ${e.message || e}`, 'error');
  }
}

function renderSummary(sum, prefix) {
  const s = sum.stats;
  $(`${prefix}-kpis`).innerHTML = [
    kpi(formatTime(s.duracion), 'Duración'),
    kpi(s.patadas, 'Patadas'),
    kpi(Number.isFinite(s.inclinacionMedia) ? `${Math.round(s.inclinacionMedia)}°` : '–', 'Inclinación del tronco'),
    kpi(s.rodillaApKubi ? `${Math.round(s.rodillaApKubi)}°` : '–', 'Rodilla en ap kubi'),
    kpi(s.rodillaJuchum ? `${Math.round(s.rodillaJuchum)}°` : '–', 'Rodillas en juchum'),
  ].join('');
  $(`${prefix}-tips`).innerHTML = sum.tips.map((t) => `<li>${t}</li>`).join('');
}

// ---------- ANALIZAR ----------
const aVideo = $('a-video');
const renderA = attachOverlay(aVideo, $('a-canvas'), () => state.analyzeFrames);

$('a-file').addEventListener('change', (e) => {
  const file = loadVideo(e.target, aVideo, $('a-player'));
  if (!file) return;
  state.analyzeFrames = null;
  state.analyzeMeta = { nombre: file.name };
  $('a-results').hidden = true;
  $('a-run').disabled = false;
});

$('a-run').addEventListener('click', () => withModel(async () => {
  $('a-run').disabled = true;
  const prog = $('a-progress');
  prog.hidden = false;
  try {
    status('Analizando el vídeo fotograma a fotograma…');
    const frames = await extractFromVideo(aVideo, { fps: Number($('a-fps').value), onProgress: (p) => (prog.value = p) });
    if (frames.length < 3) throw new Error('No se ha detectado a ninguna persona. Prueba con un vídeo donde se vea todo el cuerpo.');
    state.analyzeFrames = frames;
    state.analyzeMeta = { ...state.analyzeMeta, width: aVideo.videoWidth, height: aVideo.videoHeight };
    const sum = summarize(frames);
    renderSummary(sum, 'a');
    $('a-stances').innerHTML = Object.entries(sum.stancePct).map(([k, v]) => bar(k, v)).join('');
    const total = sum.stats.duracion || 1;
    $('a-timeline').innerHTML = sum.timeline.map((seg) => {
      const w = Math.max(0.3, ((seg.end - seg.start + 0.1) / total) * 100);
      return `<div style="flex:${w};background:${STANCE_COLORS[seg.stance]}" title="${formatTime(seg.start)} · ${seg.stance}" data-t="${seg.start}"></div>`;
    }).join('');
    const used = [...new Set(sum.timeline.map((s) => s.stance))];
    const legend = document.querySelector('#a-results .legend') || Object.assign(document.createElement('div'), { className: 'legend' });
    legend.innerHTML = used.map((s) => `<span><i style="background:${STANCE_COLORS[s]}"></i>${s}</span>`).join('');
    $('a-timeline').after(legend);
    $('a-results').hidden = false;
    renderA();
    status(`Listo: ${frames.length} fotogramas con postura detectada.`);
  } finally {
    prog.hidden = true;
    $('a-run').disabled = false;
  }
}));

$('a-timeline').addEventListener('click', (e) => {
  const t = e.target.dataset.t;
  if (t !== undefined) aVideo.currentTime = Number(t);
});

$('a-save-ref').addEventListener('click', () => {
  if (!state.analyzeFrames) return;
  const base = (state.analyzeMeta.nombre || 'poomsae').replace(/\.[^.]+$/, '');
  download(`${base}.referencia.json`, serializeFrames(state.analyzeFrames, state.analyzeMeta));
});

$('a-use-ref').addEventListener('click', () => {
  if (!state.analyzeFrames) return;
  setReference(state.analyzeFrames, `Referencia desde «Analizar»: ${state.analyzeMeta.nombre}`);
  showTab('comparar');
});

// ---------- COMPARAR ----------
const refVideo = $('c-ref-video');
const stuVideo = $('c-stu-video');
const renderRef = attachOverlay(refVideo, $('c-ref-canvas'), () => state.refFrames);
const renderStu = attachOverlay(stuVideo, $('c-stu-canvas'), () => state.stuFrames, (i) => {
  const c = state.result?.curve[i];
  return c ? badLandmarks(c.diffs) : new Set();
});

function setReference(frames, info) {
  state.refFrames = frames;
  state.refSource = 'frames';
  $('c-ref-info').textContent = `${info} · ${frames.length} fotogramas`;
  updateCompareButton();
}

function updateCompareButton() {
  const hasRef = state.refFrames || refVideo.src;
  const hasStu = state.stuFrames || stuVideo.src;
  $('c-run').disabled = !(hasRef && hasStu);
}

$('c-ref-file').addEventListener('change', (e) => {
  const f = loadVideo(e.target, refVideo, $('c-ref-player'));
  if (!f) return;
  state.refFrames = null;
  state.refSource = 'video';
  $('c-ref-info').textContent = f.name;
  updateCompareButton();
});

$('c-ref-json').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const json = JSON.parse(await f.text());
    setReference(deserializeFrames(json), `Archivo ${f.name}`);
    $('c-ref-player').hidden = true;
    refVideo.removeAttribute('src');
  } catch (err) {
    status(`No se pudo leer la referencia: ${err.message}`, 'error');
  }
});

$('c-stu-file').addEventListener('change', (e) => {
  const f = loadVideo(e.target, stuVideo, $('c-stu-player'));
  if (!f) return;
  state.stuFrames = null;
  state.stuSource = 'video';
  $('c-stu-info').textContent = f.name;
  updateCompareButton();
});

$('c-run').addEventListener('click', () => withModel(async () => {
  $('c-run').disabled = true;
  const prog = $('c-progress');
  prog.hidden = false;
  try {
    if (state.refSource === 'video' && !state.refFrames) {
      status('Analizando la referencia…');
      state.refFrames = await extractFromVideo(refVideo, { onProgress: (p) => (prog.value = p / 2) });
    }
    if (state.stuSource === 'video' && !state.stuFrames) {
      status('Analizando al alumno…');
      state.stuFrames = await extractFromVideo(stuVideo, { onProgress: (p) => (prog.value = 0.5 + p / 2) });
    }
    if (!state.refFrames?.length || !state.stuFrames?.length) throw new Error('No se ha detectado la postura en alguno de los vídeos.');
    status('Alineando los movimientos (DTW)…');
    await new Promise((r) => setTimeout(r, 20));
    state.result = compare(state.refFrames, state.stuFrames);
    renderComparison(state.result);
    if (refVideo.src) renderRef();
    if (stuVideo.src) renderStu();
    status('');
  } finally {
    prog.hidden = true;
    $('c-run').disabled = false;
  }
}));

function renderComparison(r) {
  const color = r.score >= 75 ? 'var(--accent)' : r.score >= 50 ? 'var(--yellow)' : 'var(--red)';
  $('c-score').textContent = Number.isFinite(r.score) ? r.score : '–';
  $('c-score').style.borderColor = color;
  const pct = Math.round((r.ritmo - 1) * 100);
  const ritmo = Math.abs(pct) < 8 ? 'Ritmo muy parecido al de la referencia.'
    : pct > 0 ? `Vas un ${pct}% más lento que la referencia.` : `Vas un ${-pct}% más rápido que la referencia.`;
  $('c-summary').textContent = `${ritmo} Referencia ${r.refDur.toFixed(1)} s · Alumno ${r.stuDur.toFixed(1)} s.`;
  $('c-joints').innerHTML = r.joints
    .filter((j) => j.score !== null)
    .map((j) => bar(j.name, j.score, '', true))
    .join('');
  $('c-moments').innerHTML = r.moments.length
    ? r.moments.map((m) => `<li data-t="${m.t}" data-reft="${m.refT}"><time>${formatTime(m.t)}</time>${m.text}</li>`).join('')
    : '<li>No hay errores importantes. ¡Muy bien!</li>';
  $('c-results').hidden = false;
  redrawCurve();
}

let curveMap = null;
function redrawCurve(cursor = null) {
  if (!state.result) return;
  curveMap = drawCurve($('c-curve'), state.result.curve, { cursor });
}

function seekBoth(t, refT) {
  if (stuVideo.src) stuVideo.currentTime = t;
  if (refVideo.src && Number.isFinite(refT)) refVideo.currentTime = refT;
  redrawCurve(t);
}

$('c-moments').addEventListener('click', (e) => {
  const li = e.target.closest('li[data-t]');
  if (li) seekBoth(Number(li.dataset.t), Number(li.dataset.reft));
});

$('c-curve').addEventListener('click', (e) => {
  if (!curveMap || !state.result) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const t = curveMap.tFromX(e.clientX - rect.left);
  const c = state.result.curve.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  seekBoth(c.t, c.refT);
});

stuVideo.addEventListener('timeupdate', () => state.result && redrawCurve(stuVideo.currentTime));
window.addEventListener('resize', () => redrawCurve());

// ---------- CÁMARA ----------
const lVideo = $('l-video');
const lCanvas = $('l-canvas');
const lCtx = lCanvas.getContext('2d');
let stream = null, liveRunning = false, recording = false, recFrames = [], recStart = 0;

async function startCamera() {
  stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
  lVideo.srcObject = stream;
  await lVideo.play();
  lCanvas.width = lVideo.videoWidth;
  lCanvas.height = lVideo.videoHeight;
  liveRunning = true;
  $('l-start').disabled = true;
  $('l-rec').disabled = false;
  $('l-stop').disabled = false;
  liveLoop();
}

function stopCamera() {
  liveRunning = false;
  if (recording) toggleRecording();
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('l-start').disabled = false;
  $('l-rec').disabled = true;
  $('l-stop').disabled = true;
}

async function liveLoop() {
  if (!liveRunning) return;
  if (lVideo.readyState >= 2) {
    const raw = await detect(lVideo);
    drawPose(lCtx, raw);
    if (raw) {
      const lm = toAspect(raw, lVideo.videoWidth, lVideo.videoHeight);
      const f = frameFeatures(lm);
      $('l-stance').textContent = classifyStance(f);
      $('l-angles').innerHTML = JOINTS.map((j) =>
        `<div><span>${j.name}</span><b>${Number.isFinite(f[j.key]) ? Math.round(f[j.key]) + '°' : '–'}</b></div>`).join('');
      if (recording) recFrames.push({ t: (performance.now() - recStart) / 1000, raw, lm });
    }
  }
  requestAnimationFrame(liveLoop);
}

function toggleRecording() {
  recording = !recording;
  $('l-stance').classList.toggle('rec', recording);
  $('l-rec').textContent = recording ? '■ Parar' : '● Grabar';
  if (recording) {
    recFrames = [];
    recStart = performance.now();
    $('l-results').hidden = true;
  } else if (recFrames.length > 3) {
    state.cameraFrames = recFrames;
    renderSummary(summarize(recFrames), 'l');
    $('l-results').hidden = false;
  }
}

$('l-start').addEventListener('click', () => withModel(startCamera));
$('l-stop').addEventListener('click', stopCamera);
$('l-rec').addEventListener('click', toggleRecording);
$('l-to-ref').addEventListener('click', () => {
  if (!state.cameraFrames) return;
  setReference(state.cameraFrames, 'Grabación de cámara');
  $('c-ref-player').hidden = true;
  refVideo.removeAttribute('src');
  showTab('comparar');
});
$('l-to-stu').addEventListener('click', () => {
  if (!state.cameraFrames) return;
  state.stuFrames = state.cameraFrames;
  state.stuSource = 'frames';
  $('c-stu-info').textContent = `Grabación de cámara · ${state.cameraFrames.length} fotogramas`;
  $('c-stu-player').hidden = true;
  stuVideo.removeAttribute('src');
  updateCompareButton();
  showTab('comparar');
});
