import { summarize, compare, frameFeatures, classifyStance, formatTime, kickLevel, JOINTS } from './analysis.js';
import { POOMSAE, STANCE_NAMES, DIRECTION_NAMES, isBlackBelt } from './poomsae.js';
import { evaluatePoomsae, guessPoomsae } from './movements.js';
import { getLandmarker, liveTracker, extractFromVideo, serializeFrames, deserializeFrames } from './pose.js';
import { SyncPlayer } from './sync.js';
import { attachOverlay, drawPose, drawCurve, badLandmarks, nearestIndex } from './draw.js';

const $ = (id) => document.getElementById(id);
const state = {
  analyze: null, // { name, url, frames, width, height }
  ref: null,     // { name, url?, frames? }: url si hay vídeo, frames si ya está analizado
  stu: null,
  result: null,
  cameraFrames: null,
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
  if (name !== 'comparar') sync?.pause();
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

/** Muestra (o quita, con url nula) un vídeo en su reproductor. */
function setPlayer(video, player, url) {
  video.pause();
  if (url) video.src = url;
  else { video.removeAttribute('src'); video.load(); }
  player.hidden = !url;
}

/** Devuelve el archivo elegido y vacía el campo, para poder volver a elegir el mismo. */
function takeFile(input) {
  const file = input.files[0];
  input.value = '';
  return file;
}

function kpi(value, label) {
  return `<div class="kpi"><b>${value}</b><span>${label}</span></div>`;
}

function setScore(el, score) {
  const ok = Number.isFinite(score);
  el.textContent = ok ? score : '–';
  el.style.borderColor = !ok ? 'var(--line)' : score >= 75 ? 'var(--accent)' : score >= 50 ? 'var(--yellow)' : 'var(--red)';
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

function errorText(e) {
  if (e.name === 'NotAllowedError') return 'No hay permiso para usar la cámara. Actívalo en los ajustes del navegador.';
  if (e.name === 'NotFoundError') return 'No se ha encontrado ninguna cámara.';
  if (e.name === 'NotReadableError') return 'Otra aplicación está usando la cámara.';
  return e.message || String(e);
}

function showError(e) {
  console.error(e);
  status(`Error: ${errorText(e)}`, 'error');
}

// Solo hay un análisis en marcha a la vez: comparten el detector.
let job = null;
const cancelJob = () => job?.abort();

async function runJob(prefix, fn) {
  if (job) return;
  stopCamera();
  const mine = (job = new AbortController());
  const prog = $(`${prefix}-progress`), cancel = $(`${prefix}-cancel`);
  $('a-run').disabled = $('c-run').disabled = $('l-start').disabled = true;
  prog.value = 0;
  prog.hidden = cancel.hidden = false;
  try {
    status('Cargando el modelo de detección de postura…');
    await getLandmarker();
    await fn(mine.signal, (p) => (prog.value = p));
  } catch (e) {
    if (e.name === 'AbortError') status('Análisis cancelado.');
    else showError(e);
  } finally {
    job = null;
    prog.hidden = cancel.hidden = true;
    $('l-start').disabled = false;
    updateButtons();
  }
}

function updateButtons() {
  $('a-run').disabled = !!job || !state.analyze;
  $('c-run').disabled = !!job || !(state.ref && state.stu);
}
$('a-cancel').addEventListener('click', cancelJob);
$('c-cancel').addEventListener('click', cancelJob);

function renderSummary(sum, prefix) {
  const s = sum.stats;
  $(`${prefix}-kpis`).innerHTML = [
    kpi(formatTime(s.duracion), 'Duración'),
    kpi(s.patadas, 'Patadas'),
    kpi(kickLevel(s.alturaPatadaMedia), 'Altura media de patada'),
    kpi(Number.isFinite(s.inclinacionMedia) ? `${Math.round(s.inclinacionMedia)}°` : '–', 'Inclinación del tronco'),
    kpi(s.rodillaApKubi ? `${Math.round(s.rodillaApKubi)}°` : '–', 'Rodilla en ap kubi'),
    kpi(s.rodillaJuchum ? `${Math.round(s.rodillaJuchum)}°` : '–', 'Rodillas en juchum'),
  ].join('');
  $(`${prefix}-tips`).innerHTML = sum.tips.map((t) => `<li>${t}</li>`).join('');
}

// ---------- ANALIZAR ----------
const aVideo = $('a-video');
const renderA = attachOverlay(aVideo, $('a-canvas'), () => state.analyze?.frames, undefined, () => {
  const { people = [], person } = state.analyze ?? {};
  if (people.length < 2) return null;
  return { label: String(people[person].n), list: people.filter((_, k) => k !== person).map((p) => ({ frames: p.frames, label: String(p.n) })) };
});

$('a-file').addEventListener('change', (e) => {
  const file = takeFile(e.target);
  if (!file) return;
  cancelJob();
  // La referencia puede estar usando el vídeo anterior.
  if (state.analyze && state.analyze.url !== state.ref?.url) URL.revokeObjectURL(state.analyze.url);
  state.analyze = { name: file.name, url: URL.createObjectURL(file) };
  setPlayer(aVideo, $('a-player'), state.analyze.url);
  $('a-results').hidden = $('a-moves').hidden = $('a-people').hidden = true;
  setPicking(false);
  resetRange();
  $('a-range').hidden = $('a-pick').hidden = false;
  status('');
  updateButtons();
});

// Evaluación por movimientos: al cambiar de poomsae no hace falta volver a analizar el vídeo.
for (const [label, black] of [['Taegeuk', false], ['Cinturón negro', true]]) {
  const group = Object.assign(document.createElement('optgroup'), { label });
  group.append(...Object.keys(POOMSAE).filter((name) => isBlackBelt(name) === black).map((name) => new Option(name)));
  $('a-poomsae').append(group);
}
$('a-poomsae').addEventListener('change', () => {
  const moves = POOMSAE[$('a-poomsae').value];
  $('a-sequence').hidden = !moves;
  if (moves) {
    $('a-sequence').querySelector('ol').innerHTML = moves.map((m) => `<li>${m.tech} · ${moveDetail(m)}</li>`).join('');
  }
  renderMoves();
});

const moveDetail = (m) => [STANCE_NAMES[m.stance], DIRECTION_NAMES[m.dir]].filter(Boolean).join(', ');

function renderMoves() {
  const name = $('a-poomsae').value, frames = state.analyze?.frames;
  renderPeople();
  $('a-moves').hidden = !(name && frames);
  if (!name || !frames) return;
  const r = evaluatePoomsae(frames, POOMSAE[name]);
  const guess = guessPoomsae(frames);
  const warnings = [];
  if (guess.name !== name && guess.fit < 0.3 && guess.fit < r.fit * 0.7) warnings.push(`Este vídeo se parece más a ${guess.name}. ¿Has elegido el poomsae correcto?`);
  else if (!r.reliable) warnings.push('Reconozco muy pocos movimientos, así que no doy nota. Comprueba que has elegido el poomsae correcto, que empiezas mirando a la cámara y que se te ve entero.');
  if (isBlackBelt(name)) warnings.push('Secuencia de cinturón negro sin contrastar con el manual del Kukkiwon: si algo no coincide con lo que te enseñan, fíate de tu maestro.');
  if (r.mirrored) warnings.push('Los giros van hacia el lado contrario: el vídeo está en espejo o has empezado por el otro lado. Lo he tenido en cuenta al evaluar.');
  $('m-warning').hidden = !warnings.length;
  $('m-warning').textContent = warnings.join(' ');
  const who = state.analyze.people?.length > 1 ? `Persona ${state.analyze.people[state.analyze.person].n} · ` : '';
  $('m-title').textContent = who + name;
  setScore($('m-score'), r.reliable ? r.score : NaN);
  const count = (s) => r.moves.filter((m) => m.status === s).length;
  $('m-summary').textContent = `${count('bien')} bien · ${count('mejorable')} por mejorar · ${count('revisar')} por revisar · ${count('no')} sin encontrar. Se revisan la posición, la dirección, la altura de los brazos y las patadas.`;
  $('m-list').innerHTML = r.moves.map((m) => `<li><button class="${m.status}" ${m.t === null ? 'disabled' : `data-t="${m.t}"`}>
    <span class="n">${m.n}</span><span>${m.tech}</span><span>${m.t === null ? '–' : `${formatTime(m.t)} · ${m.score}`}</span>
    <small>${moveDetail(m)}</small>${m.issues.map((x) => `<small class="issue">${x}</small>`).join('')}${m.doubtful ? '<small>Medida poco precisa: la pierna apunta hacia la cámara o en sentido contrario. Compruébalo en el vídeo.</small>' : ''}</button></li>`).join('');
}

$('m-list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-t]');
  if (!b) return;
  $('m-list').querySelector('[aria-current]')?.removeAttribute('aria-current');
  b.setAttribute('aria-current', 'true');
  aVideo.pause();
  aVideo.currentTime = Number(b.dataset.t);
  $('a-player').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

$('a-run').addEventListener('click', () => analyze());

function analyze() {
  const src = state.analyze;
  // Las paradas entre técnicas son breves: por debajo de 10 fotogramas/s se pierden.
  const fps = Math.max(Number($('a-fps').value), $('a-poomsae').value ? 10 : 0);
  return runJob('a', async (signal, onProgress) => {
    const everyone = $('a-who').value === 'todas';
    status(everyone ? 'Buscando a las personas y analizando el vídeo…' : 'Buscando a la persona y analizando el vídeo…');
    const { people, width, height } = await extractFromVideo(src.url, { fps, onProgress, signal, hint: src.hint, everyone, from: range.from, to: range.to ?? Infinity });
    const list = people.map((frames, k) => ({ frames, n: k + 1 }));
    if (!list.length) throw new Error('No se ha detectado a ninguna persona. Prueba con un vídeo donde se vea todo el cuerpo.');
    // Objeto nuevo: si «Comparar» usa el análisis anterior, no se modifica.
    state.analyze = { ...src, people: list, width, height };
    showPerson(0);
    $('a-pick').hidden = everyone;
    status(list.length > 1 ? `Listo: ${list.length} personas. Elige una para ver su evaluación.`
      : `Listo: ${list[0].frames.length} fotogramas con postura detectada.${everyone ? ' Solo he encontrado a una persona.' : ''}`);
  });
}

/** Muestra los resultados de una de las personas analizadas. */
function showPerson(k) {
  const { people } = state.analyze;
  const { frames } = people[k];
  state.analyze = { ...state.analyze, frames, person: k };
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
  renderMoves();
  renderA();
}

function renderPeople() {
  const { people = [], person } = state.analyze ?? {};
  const box = $('a-people'), moves = POOMSAE[$('a-poomsae').value];
  box.hidden = people.length < 2;
  if (box.hidden) return;
  $('a-people-list').innerHTML = people.map((p, k) => {
    const r = moves && evaluatePoomsae(p.frames, moves);
    return `<button data-k="${k}" aria-pressed="${k === person}">Persona ${p.n}${r ? ` · <b>${r.reliable ? r.score : '–'}</b>` : ''}</button>`;
  }).join('');
}
$('a-people-list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-k]');
  if (b && !job) showPerson(Number(b.dataset.k));
});
$('a-people-remove').addEventListener('click', () => {
  if (job) return;
  const { people, person } = state.analyze;
  state.analyze = { ...state.analyze, people: people.filter((_, k) => k !== person) };
  showPerson(Math.min(person, people.length - 2));
});

// Tramo del vídeo que se analiza: un vídeo puede traer varias actuaciones.
const range = { from: 0, to: null };
function renderRange() {
  const whole = !range.from && range.to === null;
  $('a-range-text').textContent = whole ? 'Todo el vídeo' : `De ${formatTime(range.from)} a ${range.to === null ? 'el final' : formatTime(range.to)}`;
  $('a-range-reset').hidden = whole;
}
$('a-range-from').addEventListener('click', () => {
  range.from = aVideo.currentTime;
  if (range.to !== null && range.to <= range.from + 1) range.to = null;
  renderRange();
});
$('a-range-to').addEventListener('click', () => {
  range.to = aVideo.currentTime;
  if (range.to <= range.from + 1) range.from = 0;
  if (range.to <= 1) range.to = null;
  renderRange();
});
const resetRange = () => { range.from = 0; range.to = null; renderRange(); };
$('a-range-reset').addEventListener('click', resetRange);

// Si se ha seguido a quien no era, se puede señalar a la persona sobre el vídeo.
let picking = false;
function setPicking(on) {
  picking = on;
  $('a-player').classList.toggle('picking', on);
  aVideo.controls = !on;
  $('a-pick').textContent = on ? 'Cancelar selección' : '¿No sigue a la persona correcta? Señálala';
  if (on) {
    aVideo.pause();
    status('Pulsa sobre la persona en el vídeo.');
    $('a-player').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}
$('a-pick').addEventListener('click', () => { setPicking(!picking); if (!picking) status(''); });
$('a-player').addEventListener('click', (e) => {
  if (!picking || job) return;
  e.preventDefault();
  // El vídeo puede tener franjas negras a los lados: hay que descontarlas.
  const r = aVideo.getBoundingClientRect(), k = Math.min(r.width / aVideo.videoWidth, r.height / aVideo.videoHeight);
  const x = (e.clientX - r.left - r.width / 2) / (aVideo.videoWidth * k) + 0.5;
  const y = (e.clientY - r.top - r.height / 2) / (aVideo.videoHeight * k) + 0.5;
  if (x < 0 || x > 1 || y < 0 || y > 1) return;
  setPicking(false);
  state.analyze = { ...state.analyze, frames: null, people: null, hint: { t: aVideo.currentTime, x, y } };
  analyze();
});

$('a-timeline').addEventListener('click', (e) => {
  const t = e.target.dataset.t;
  if (t !== undefined) aVideo.currentTime = Number(t);
});

$('a-save-ref').addEventListener('click', () => {
  const a = state.analyze;
  if (!a?.frames) return;
  download(`${a.name.replace(/\.[^.]+$/, '')}${a.people?.length > 1 ? `.persona${a.people[a.person].n}` : ''}.referencia.json`, serializeFrames(a.frames, { nombre: a.name }));
});

$('a-use-ref').addEventListener('click', () => {
  const a = state.analyze;
  if (!a?.frames) return;
  setSource('ref', { name: a.name, url: a.url, frames: a.frames }, `Desde «Analizar»: ${a.name} · ${a.frames.length} fotogramas`);
  showTab('comparar');
});

// ---------- COMPARAR ----------
const refVideo = $('c-ref-video');
const stuVideo = $('c-stu-video');
const renderRef = attachOverlay(refVideo, $('c-ref-canvas'), () => state.ref?.frames);
const badAt = (t) => {
  const curve = state.result?.curve;
  const i = curve ? nearestIndex(curve, t) : -1;
  return i >= 0 ? badLandmarks(curve[i].diffs) : new Set();
};
const renderStu = attachOverlay(stuVideo, $('c-stu-canvas'), () => state.stu?.frames, badAt);

// Vista sincronizada: existe solo mientras hay un resultado. Los vídeos pierden sus
// controles propios para que no se desajusten uno del otro.
let sync = null;

function openSync(result) {
  closeSync();
  $('c-sync').hidden = false;
  $('c-players').classList.add('synced');
  refVideo.controls = stuVideo.controls = false;
  let lastCurve = 0;
  sync = new SyncPlayer({
    ref: { frames: state.ref.frames, video: state.ref.url ? refVideo : null },
    stu: { frames: state.stu.frames, video: state.stu.url ? stuVideo : null },
    curve: result.curve,
    canvas: $('s-canvas'),
    getBad: badAt,
    onTick: (t, playing) => {
      $('s-seek').value = t;
      $('s-time').textContent = `${t.toFixed(1)} s`;
      $('s-play').textContent = playing ? '⏸ Pausa' : '▶ Reproducir';
      if (playing && performance.now() - lastCurve < 100) return;
      lastCurve = performance.now();
      redrawCurve(t);
    },
  });
  $('s-seek').min = sync.start;
  $('s-seek').max = sync.end;
  $('s-seek').value = sync.t;
  $('s-loop').checked = false;
  sync.setSpeed(Number($('s-speed').value));
  sync.setView(Number($('s-view').value));
}

function closeSync() {
  sync?.pause();
  sync = null;
  $('c-sync').hidden = true;
  $('c-players').classList.remove('synced');
  for (const v of [refVideo, stuVideo]) { v.controls = true; v.playbackRate = 1; }
}

$('s-play').addEventListener('click', () => (sync.playing ? sync.pause() : sync.play()));
for (const [id, d] of [['s-back', -0.1], ['s-next', 0.1]]) {
  $(id).addEventListener('click', () => { sync.pause(); sync.seek(sync.t + d); });
}
$('s-seek').addEventListener('input', (e) => { sync.pause(); sync.seek(Number(e.target.value)); });
$('s-speed').addEventListener('change', (e) => sync.setSpeed(Number(e.target.value)));
$('s-loop').addEventListener('change', (e) => sync.setLoop(e.target.checked));
$('s-view').addEventListener('input', (e) => {
  $('s-angle').textContent = `${e.target.value}°`;
  sync.setView(Number(e.target.value));
});

/** Cambia la referencia ('ref') o el alumno ('stu') y descarta los resultados anteriores. */
function setSource(which, source, info) {
  cancelJob();
  const old = state[which];
  if (old?.url && old.url !== source.url && old.url !== state.analyze?.url) URL.revokeObjectURL(old.url);
  closeSync();
  state[which] = source;
  state.result = null;
  $('c-results').hidden = true;
  $(`c-${which}-info`).textContent = info;
  setPlayer(which === 'ref' ? refVideo : stuVideo, $(`c-${which}-player`), source.url);
  status('');
  updateButtons();
}

for (const which of ['ref', 'stu']) {
  $(`c-${which}-file`).addEventListener('change', (e) => {
    const f = takeFile(e.target);
    if (f) setSource(which, { name: f.name, url: URL.createObjectURL(f) }, f.name);
  });
}

$('c-ref-json').addEventListener('change', async (e) => {
  const f = takeFile(e.target);
  if (!f) return;
  try {
    let json;
    try { json = JSON.parse(await f.text()); } catch { throw new Error('no es un archivo JSON válido.'); }
    const frames = deserializeFrames(json);
    setSource('ref', { name: f.name, frames }, `Archivo ${f.name} · ${frames.length} fotogramas`);
  } catch (err) {
    status(`No se pudo leer la referencia: ${err.message}`, 'error');
  }
});

$('c-run').addEventListener('click', () => {
  const { ref, stu } = state;
  return runJob('c', async (signal, onProgress) => {
    const pending = [[ref, 'la referencia'], [stu, 'al alumno']].filter(([s]) => !s.frames);
    for (const [i, [source, who]] of pending.entries()) {
      status(`Analizando ${who}…`);
      const { frames } = await extractFromVideo(source.url, { signal, onProgress: (p) => onProgress((i + p) / pending.length) });
      if (!frames.length) throw new Error(`No se ha detectado a ninguna persona al analizar ${who}.`);
      source.frames = frames;
    }
    status('Comparando los movimientos…');
    await new Promise((r) => setTimeout(r, 20));
    if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
    state.result = compare(ref.frames, stu.frames);
    renderComparison(state.result);
    openSync(state.result);
    if (ref.url) renderRef();
    if (stu.url) renderStu();
    status('');
  });
});

function renderComparison(r) {
  setScore($('c-score'), r.score);
  const pct = Math.round((r.ritmo - 1) * 100);
  const ritmo = Math.abs(pct) < 8 ? 'Ritmo muy parecido al de la referencia.'
    : pct > 0 ? `Vas un ${pct}% más lento que la referencia.` : `Vas un ${-pct}% más rápido que la referencia.`;
  $('c-summary').textContent = `${ritmo} Referencia ${r.refDur.toFixed(1)} s · Alumno ${r.stuDur.toFixed(1)} s.`;
  $('c-joints').innerHTML = r.joints
    .filter((j) => j.score !== null)
    .map((j) => bar(j.name, j.score, '', true))
    .join('');
  const missing = r.missing.map((m) =>
    `<li class="warn" data-t="${m.t}" data-reft="${m.from}"><time>${formatTime(m.t)}</time>Falta un tramo: lo que hace la referencia de ${formatTime(m.from)} a ${formatTime(m.to)}.</li>`).join('');
  $('c-moments').innerHTML = missing + (r.moments.length
    ? r.moments.map((m) => `<li data-t="${m.t}" data-reft="${m.refT}"><time>${formatTime(m.t)}</time>${m.text}</li>`).join('')
    : missing ? '' : '<li>No hay errores importantes. ¡Muy bien!</li>');
  $('c-results').hidden = false;
  redrawCurve();
}

let curveMap = null;
function redrawCurve(cursor = null) {
  if (!state.result) return;
  curveMap = drawCurve($('c-curve'), state.result.curve, { cursor });
}

function seekBoth(t, refT) {
  sync?.pause();
  sync?.seek(t, refT);
  $('c-players').scrollIntoView({ behavior: 'smooth', block: 'start' });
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

window.addEventListener('resize', () => sync?.draw());

// ---------- CÁMARA ----------
const lVideo = $('l-video');
const lCanvas = $('l-canvas');
const lCtx = lCanvas.getContext('2d');
const MAX_RECORDING = 300; // segundos
let stream = null, recording = false, recFrames = [], recStart = 0;
// Cada encendido tiene su número: al apagar cambia, y lo que siga pendiente del anterior se descarta.
let session = 0;

async function startCamera() {
  if (job) return;
  const mine = ++session;
  $('l-start').disabled = true;
  $('l-stop').disabled = false;
  try {
    status('Cargando el modelo de detección de postura…');
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('La cámara solo funciona en https:// o en localhost.');
    await getLandmarker();
    if (mine !== session) return;
    const s = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
    if (mine !== session) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    lVideo.srcObject = s;
    await lVideo.play();
    if (mine !== session) return;
    $('l-rec').disabled = false;
    status('');
    await liveLoop(mine);
  } catch (e) {
    if (mine !== session) return;
    stopCamera();
    showError(e);
  }
}

function stopCamera() {
  session++;
  if (recording) toggleRecording();
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  lVideo.srcObject = null;
  lCtx.clearRect(0, 0, lCanvas.width, lCanvas.height);
  $('l-stance').textContent = '—';
  $('l-start').disabled = !!job;
  $('l-rec').disabled = true;
  $('l-stop').disabled = true;
}

async function liveLoop(mine) {
  const track = await liveTracker();
  while (mine === session) {
    if (lVideo.readyState >= 2 && lVideo.videoWidth) {
      // El tamaño cambia al girar el móvil.
      if (lCanvas.width !== lVideo.videoWidth || lCanvas.height !== lVideo.videoHeight) {
        lCanvas.width = lVideo.videoWidth;
        lCanvas.height = lVideo.videoHeight;
      }
      const now = performance.now();
      const pose = track(lVideo);
      if (mine !== session) return;
      drawPose(lCtx, pose?.raw);
      const f = pose && frameFeatures(pose.lm);
      $('l-stance').textContent = f ? classifyStance(f) : 'No te veo';
      if (f) {
        $('l-angles').innerHTML = JOINTS.map((j) =>
          `<div><span>${j.name}</span><b>${Number.isFinite(f[j.key]) ? Math.round(f[j.key]) + '°' : '–'}</b></div>`).join('');
      }
      if (recording) {
        const t = (now - recStart) / 1000;
        if (pose && t >= 0) recFrames.push({ t, ...pose });
        if (t > MAX_RECORDING) toggleRecording();
      }
    }
    await new Promise(requestAnimationFrame);
  }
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
  } else {
    status('La grabación no contiene ninguna postura. Colócate dentro del encuadre y repite.', 'error');
  }
}

$('l-start').addEventListener('click', startCamera);
$('l-stop').addEventListener('click', stopCamera);
$('l-rec').addEventListener('click', toggleRecording);
for (const [button, which] of [['l-to-ref', 'ref'], ['l-to-stu', 'stu']]) {
  $(button).addEventListener('click', () => {
    if (!state.cameraFrames) return;
    setSource(which, { name: 'Cámara', frames: state.cameraFrames }, `Grabación de cámara · ${state.cameraFrames.length} fotogramas`);
    showTab('comparar');
  });
}
