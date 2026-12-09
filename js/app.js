// JustVocal — the page: add files, library, player, settings.
import { icon } from './icons.js';
import * as store from './store.js';
import * as pipe from './pipeline.js';
import { notices, notice, guide } from './notices.js';
import { t, setLang, getLang, guessLang, applyStatic, UI_LANGS } from './i18n.js';
import { studioChain } from './audio.js';
import * as cap from './captions.js';
import * as owner from './owner.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
};
const fmtSize = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');
const fmtEta = (s) => (s == null ? '' : s < 60 ? t('lessMin') : t('aboutMin', { n: Math.round(s / 60) }));
// Stage names come from the pipeline in English; show them in the app language.
const tStage = (s) => { const m = /^Getting ready \((.*), first time only\)$/.exec(s || ''); return m ? t('gettingReady', { what: t(m[1]) }) : t(s || 'Starting'); };

const state = { items: [], q: '', jobs: new Map(), playing: null, settings: {}, forceClean: new Set() };

// ---------------- toast ----------------
let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 3200);
}

// ---------------- modal ----------------
function openModal(html, onMount) {
  const m = $('#modal'), s = $('#sheet');
  s.innerHTML = `<button class="icon-btn x" data-close aria-label="Close">${icon('x')}</button>` + html;
  m.hidden = false;
  document.body.style.overflow = 'hidden';
  onMount && onMount(s);
  setTimeout(() => (s.querySelector('[autofocus]') || s.querySelector('button')).focus(), 30);
}
function closeModal() {
  $('#modal').hidden = true;
  $('#sheet').innerHTML = '';
  document.body.style.overflow = '';
}
$('#modal').addEventListener('click', (e) => {
  if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

// ---------------- library ----------------
const badge = (it) => {
  const job = state.jobs.get(it.id);
  if (job) return `<span class="badge b-checking">${esc(t(job.short || 'Working'))}</span>`;
  switch (it.status) {
    case 'clean': return `<span class="badge b-clean">${icon('check')}${t('Clean')}</span>`;
    case 'needs': return `<span class="badge b-needs">${icon('lock')}${t('Needs cleaning')}</span>`;
    case 'blocked': return `<span class="badge b-blocked">${icon('ban')}${t('Blocked')}</span>`;
    case 'error': return `<span class="badge b-blocked">${icon('circle-alert')}${t("Can't open")}</span>`;
    case 'cleaning': return `<span class="badge b-needs">${icon('lock')}${t('Needs cleaning')}</span>`;
    default: return `<span class="badge b-checking">${t('Checking')}</span>`;
  }
};

function rowHtml(it) {
  const playable = it.status === 'clean' && !state.jobs.has(it.id);
  const isPlaying = state.playing && state.playing.id === it.id;
  const thumbIc = playable ? (isPlaying && !audioEl().paused ? 'pause' : 'play') : it.status === 'blocked' ? 'ban' : it.status === 'clean' ? 'audio-waveform' : 'lock';
  const sub = [badge(it)];
  if (it.duration) sub.push(`<span>${fmtTime(it.duration)}</span>`);
  if (it.kind === 'video') sub.push(`<span>${t('Video')}</span>`);
  if (it.flags && it.flags.femaleSinging && it.status === 'clean') sub.push(`<span class="badge b-flag">${icon('info')}${t('Woman singing')}</span>`);
  if (it.words && it.words.beeped) sub.push(`<span>${t('wordsBeeped', { n: it.words.beeped })}</span>`);
  let act = '';
  if (it.status === 'needs' && !state.jobs.has(it.id)) act = `<button class="btn sm" data-act="clean">${icon('sparkles')}${t('Clean now')}</button>`;
  if (it.status === 'blocked' || it.status === 'error') act = `<button class="btn quiet sm" data-act="why">${t('Why?')}</button>`;
  return `<li class="row ${isPlaying ? 'playing' : ''}" data-id="${esc(it.id)}">
    <button class="thumb ${playable ? 'play' : it.status === 'clean' ? '' : 'locked'}" data-act="${playable ? 'play' : 'why'}" aria-label="${playable ? 'Play' : 'Why is this locked?'} ${esc(it.name)}">${icon(thumbIc)}</button>
    <div class="meta"><button class="name" data-act="${playable ? 'play' : 'why'}">${esc(it.name)}</button><div class="sub">${sub.join('')}</div></div>
    <div class="actions">${act}<button class="icon-btn" data-act="more" aria-label="More options for ${esc(it.name)}">${icon('ellipsis')}</button></div>
  </li>`;
}

function renderList() {
  const q = state.q.trim().toLowerCase();
  const items = q ? state.items.filter((i) => i.name.toLowerCase().includes(q)) : state.items;
  $('#list').innerHTML = items.map(rowHtml).join('');
  $('#count').textContent = state.items.length ? state.items.length : '';
  $('#empty').hidden = state.items.length > 0;
  if (state.items.length && !items.length) $('#list').innerHTML = `<li class="empty">${esc(t('noMatch', { q: state.q }))}</li>`;
}
async function refresh() {
  state.items = await store.listItems();
  renderList();
}

// ---------------- jobs (progress cards) ----------------
function renderJobs() {
  const html = [...state.jobs.entries()].filter(([, j]) => j.visible).map(([id, j]) => {
    const it = state.items.find((x) => x.id === id);
    const pct = Math.round((j.p || 0) * 100);
    const C = 2 * Math.PI * 24;
    return `<div class="job" data-id="${esc(id)}">
      <div class="ring"><svg viewBox="0 0 56 56"><circle class="bg" cx="28" cy="28" r="24"/><circle class="fg" cx="28" cy="28" r="24" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (j.p || 0))}"/></svg><span>${pct}%</span></div>
      <div class="meta"><div class="job-title">${esc(it ? it.name : 'File')}</div><div class="job-stage">${esc(tStage(j.stage))}</div><div class="job-eta">${esc(j.eta != null ? fmtEta(j.eta) : j.hint ? t(j.hint) : '')}</div></div>
      <div></div>
    </div>`;
  }).join('');
  $('#jobs').innerHTML = html;
}
let jobRaf = 0;
function jobUpdate(id, patch) {
  const j = state.jobs.get(id) || {};
  state.jobs.set(id, Object.assign(j, patch));
  if (!jobRaf) jobRaf = requestAnimationFrame(() => { jobRaf = 0; renderJobs(); });
}
function jobEnd(id) { state.jobs.delete(id); renderJobs(); }

// ---------------- processing queue ----------------
const queue = [];
let busy = false;
function enqueue(task) { queue.push(task); pump(); }
async function pump() {
  if (busy) return;
  const t = queue.shift();
  if (!t) return;
  busy = true;
  let wake = null;
  try { wake = navigator.wakeLock ? await navigator.wakeLock.request('screen') : null; } catch { /* not allowed */ }
  try { await t(); } catch (e) { console.error(e); toast(e.message || t('Something went wrong.')); }
  try { wake && wake.release(); } catch { /* ignore */ }
  busy = false;
  await refresh();
  pump();
}

function checkTask(id) {
  return async () => {
    jobUpdate(id, { visible: true, stage: 'Checking', short: 'Checking', p: 0 });
    renderList();
    const it = await pipe.check(id, (m) => jobUpdate(id, { stage: m.stage, p: m.p, eta: null }));
    jobEnd(id);
    await refresh();
    if (it && it.status === 'clean' && state.settings.autoWords && it.duration <= pipe.AUTO_WORDS_MAX_SEC && !it.words) enqueue(wordsTask(id));
    if (it && it.status === 'needs' && (state.settings.autoClean || state.forceClean.has(id))) { state.forceClean.delete(id); enqueue(cleanTask(id)); }
  };
}
function wordsTask(id) {
  return async () => {
    jobUpdate(id, { visible: false, short: 'Checking words' });
    renderList();
    try {
      const it = await pipe.checkWords(id, (m) => jobUpdate(id, { stage: m.stage, p: m.p }));
      if (it && it.words && it.words.beeped) toast(t('beepedIn', { n: it.words.beeped, name: it.name }));
      if (it && it.status === 'blocked') toast(t('blockedToast', { name: it.name }));
    } finally { jobEnd(id); }
  };
}
function cleanTask(id, opts = {}) {
  return async () => {
    jobUpdate(id, { visible: true, stage: 'Starting', short: 'Cleaning', p: 0, hint: 'keepOpen' });
    renderList();
    try {
      const r = await pipe.clean(id, (m) => jobUpdate(id, { stage: m.stage, p: m.p, eta: m.eta ?? null }), opts);
      jobEnd(id);
      await refresh();
      if (r.blocked) {
        const it = state.items.find((x) => x.id === id);
        showWhy(it);
      } else {
        celebrate(r.residual ? t('residual') : t('Only the voice is left.'));
      }
    } catch (e) {
      jobEnd(id);
      throw e;
    }
  };
}

async function addFiles(files, opts = {}) {
  // No limit on type, size or number: anything the device can open (or FFmpeg can convert) works.
  const list = [...files].filter((f) => f.size > 0);
  if (!list.length) { toast(t('That file is empty.')); return; }
  store.askPersist();
  for (const f of list) {
    const it = await pipe.addFile(f);
    state.items.unshift(it);
    if (opts.clean) state.forceClean.add(it.id);
    enqueue(checkTask(it.id));
  }
  renderList();
  toast(list.length > 1 ? t('addedN', { n: list.length }) : t('added1'));
}

// ---------------- player ----------------
let audio = null, actx = null, srcNode = null, chain = null, studioOn = true;
function audioEl() {
  if (!audio) {
    audio = new Audio();
    audio.preload = 'metadata';
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('play', syncPlayBtn);
    audio.addEventListener('pause', syncPlayBtn);
    audio.addEventListener('ended', () => { savePos(0); syncPlayBtn(); });
  }
  return audio;
}
function setupGraph() {
  if (actx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  actx = new AC();
  srcNode = actx.createMediaElementSource(audioEl());
  chain = studioChain(actx);
  chain.output.connect(actx.destination);
  routeStudio();
}
function routeStudio() {
  if (!actx) return;
  try { srcNode.disconnect(); } catch { /* first time */ }
  if (studioOn) srcNode.connect(chain.input); else srcNode.connect(actx.destination);
}

let curUrl = null, posSaveT = 0, trim = null, videoEl = null;
async function play(id) {
  const it = state.items.find((x) => x.id === id);
  if (!it || it.status !== 'clean') return;
  if (state.playing && state.playing.id === id) { togglePlay(); return; }
  if (it.flags && it.flags.femaleSinging && !it.flagAck) { femaleSingingPrompt(it); return; }
  const a = audioEl();
  a.pause();
  if (curUrl) URL.revokeObjectURL(curUrl);
  const key = (state.dafOn && it.daf && !it.cleanVideo) ? it.daf : it.cleanVideo || it.clean || it.conv || it.orig;
  const blob = await store.loadBlob(key, it.cleanVideo ? it.cleanVideoType : it.clean ? it.cleanType : it.conv ? it.convType : it.type);
  curUrl = URL.createObjectURL(blob);
  state.playing = it;
  trim = null;
  studioOn = it.cleaned ? state.settings.studio : false;
  const showVideo = it.kind === 'video' && (!!it.cleanVideo || (!it.clean && !it.conv));
  renderPlayer(showVideo);
  if (showVideo) {
    videoEl = $('#plVideo');
    videoEl.src = curUrl;
    videoEl.currentTime = it.position || 0;
    videoEl.playbackRate = state.settings.speed || 1;
    videoEl.play().catch(() => {});
    renderList();
    return;
  }
  videoEl = null;
  a.src = curUrl;
  a.playbackRate = state.settings.speed || 1;
  a.currentTime = it.position && it.position < (it.duration || 0) - 2 ? it.position : 0;
  setupGraph();
  routeStudio();
  if (actx.state === 'suspended') actx.resume();
  try { await a.play(); } catch { /* user can tap play */ }
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: it.name, artist: 'JustVocal' });
    navigator.mediaSession.setActionHandler('play', () => a.play());
    navigator.mediaSession.setActionHandler('pause', () => a.pause());
    navigator.mediaSession.setActionHandler('seekbackward', () => { a.currentTime -= 10; });
    navigator.mediaSession.setActionHandler('seekforward', () => { a.currentTime += 10; });
  }
  renderList();
}
const media = () => videoEl || audioEl();
function togglePlay() {
  const m = media();
  if (m.paused) { if (actx && actx.state === 'suspended') actx.resume(); m.play(); } else m.pause();
}
function syncPlayBtn() {
  const b = $('#plPlay');
  if (b) b.innerHTML = icon(media().paused ? 'play' : 'pause');
  const row = state.playing && document.querySelector(`.row[data-id="${CSS.escape(state.playing.id)}"] .thumb`);
  if (row) row.innerHTML = icon(media().paused ? 'play' : 'pause');
}
function savePos(t) {
  if (!state.playing) return;
  state.playing.position = t;
  store.patchItem(state.playing.id, { position: t });
}
function onTime() {
  const m = media();
  const tEl = $('#plTime');
  if (tEl) tEl.textContent = `${fmtTime(m.currentTime)} / ${fmtTime(m.duration || state.playing.duration)}`;
  if (trim && m.currentTime >= trim.b) { m.pause(); m.currentTime = trim.a; }
  drawWave();
  drawCap(m.currentTime);
  const now = Date.now();
  if (now - posSaveT > 5000) { posSaveT = now; savePos(m.currentTime); }
}

function renderPlayer(showVideo) {
  const it = state.playing;
  const p = $('#player');
  if (!it) { p.hidden = true; p.innerHTML = ''; return; }
  const notices = [];
  if (it.notice && it.notice.femaleSpeech && !state.settings.hideFemaleNote) {
    notices.push(`<div class="notice" id="fsNote">${icon('info')}<span>${esc(t('Woman’s voice note'))}</span><button class="btn quiet sm" data-pl="hideNote">${t('OK')}</button></div>`);
  }
  if (it.words && it.words.beeped) {
    notices.push(`<div class="notice teal">${icon('shield-check')}<span>${t('beepedNote', { n: it.words.beeped })} ${notices().swear.ev}</span></div>`);
  }
  const speed = state.settings.speed || 1;
  p.innerHTML = `<div class="pl">
    <div class="pl-top"><span class="pl-title">${esc(it.name)}</span><span class="pl-time" id="plTime">0:00 / ${fmtTime(it.duration)}</span>
      <button class="icon-btn" data-pl="close" aria-label="Close player">${icon('x')}</button></div>
    ${showVideo ? '<div class="pl-vwrap"><video class="pl-video" id="plVideo" playsinline controls></video><div class="cap-box over" id="plCap"></div></div>' : `<div class="wave" id="plWave"><canvas id="plCanvas"></canvas></div><div class="cap-box" id="plCap"></div>`}
    <div class="pl-ctrl">
      <div class="pl-main">
        <button class="icon-btn" data-pl="back" aria-label="Back 10 seconds">${icon('rotate-ccw')}</button>
        <button class="playbtn" id="plPlay" data-pl="toggle" aria-label="Play or pause">${icon('pause')}</button>
        <button class="icon-btn" data-pl="fwd" aria-label="Forward 10 seconds">${icon('rotate-cw')}</button>
      </div>
      <div class="pl-side">
        <button class="chip" data-pl="speed" aria-label="Playback speed">${speed}×</button>
        ${showVideo ? '' : `<button class="chip ${studioOn ? 'on' : ''}" data-pl="studio" aria-pressed="${studioOn}">${icon('mic')}${t('Studio Voice')}</button>
        <button class="chip" data-pl="trim">${icon('scissors')}${t('Trim')}</button>`}
        ${it.captions && it.captions.length ? `<button class="chip ${state.settings.capOn ? 'on' : ''}" data-pl="cap">${icon('captions')}${t('Captions')}</button>` : ''}
        ${it.daf && !showVideo ? `<button class="chip ${state.dafOn ? 'on' : ''}" data-pl="daf" aria-pressed="${!!state.dafOn}">${icon('drum')}${t('Daf')}</button>` : ''}
        <button class="chip" data-pl="download">${icon('download')}${t('Save')}</button>
      </div>
    </div>
    <div id="trimBar"></div>
    ${notices.join('')}
  </div>`;
  p.hidden = false;
  if (!showVideo) {
    const w = $('#plWave');
    const seek = (e) => {
      if (trim) return;
      const r = w.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      audioEl().currentTime = x * (audioEl().duration || it.duration);
      drawWave();
    };
    w.addEventListener('pointerdown', seek);
    new ResizeObserver(drawWave).observe(w);
  } else {
    const v = $('#plVideo');
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('play', syncPlayBtn);
    v.addEventListener('pause', syncPlayBtn);
  }
  syncPlayBtn();
}

let capLast = null;
function capStyle() { return Object.assign({}, cap.DEFAULT_STYLE, state.settings.capStyle || {}); }
function drawCap(time) {
  const box = $('#plCap'), it = state.playing;
  if (!box) return;
  if (!it || !it.captions || !state.settings.capOn) { if (capLast !== '') { box.innerHTML = ''; capLast = ''; } box.hidden = true; return; }
  box.hidden = false;
  const html = cap.lineHtml(cap.lineAt(it.captions, time), time, capStyle(), esc);
  if (html !== capLast) { box.innerHTML = html; capLast = html; }
}

function drawWave() {
  const c = $('#plCanvas');
  if (!c || !state.playing) return;
  const it = state.playing;
  const dpr = devicePixelRatio || 1;
  const W = c.clientWidth, H = c.clientHeight;
  if (!W) return;
  if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const pk = it.peaks || [];
  const bars = Math.max(20, Math.floor(W / 4));
  const a = audioEl();
  const dur = a.duration || it.duration || 1;
  const prog = a.currentTime / dur;
  const css = getComputedStyle(document.documentElement);
  const acc = css.getPropertyValue('--accent').trim(), dim = css.getPropertyValue('--line-strong').trim();
  for (let i = 0; i < bars; i++) {
    const v = pk.length ? pk[Math.floor((i / bars) * pk.length)] : 0.3;
    const h = Math.max(3, v * (H - 6));
    const x = i * (W / bars);
    const t = i / bars;
    let col = t <= prog ? acc : dim;
    if (trim && (t < trim.a / dur || t > trim.b / dur)) col = '#eceef1';
    g.fillStyle = col;
    const bw = Math.max(2, W / bars - 2);
    g.beginPath();
    if (g.roundRect) g.roundRect(x, (H - h) / 2, bw, h, bw / 2); else g.rect(x, (H - h) / 2, bw, h);
    g.fill();
  }
}

function startTrim() {
  const it = state.playing;
  const a = audioEl();
  const dur = a.duration || it.duration;
  trim = { a: 0, b: dur };
  const w = $('#plWave');
  w.insertAdjacentHTML('beforeend', '<div class="trim-h" id="th0" aria-label="Trim start"></div><div class="trim-h" id="th1" aria-label="Trim end"></div>');
  const place = () => {
    $('#th0').style.left = (trim.a / dur) * 100 + '%';
    $('#th1').style.left = (trim.b / dur) * 100 + '%';
    $('#trimLen').textContent = `${fmtTime(trim.a)} – ${fmtTime(trim.b)} (${fmtTime(trim.b - trim.a)})`;
    drawWave();
  };
  $('#trimBar').innerHTML = `<div class="trimbar"><span id="trimLen"></span><span class="sp"></span>
    <button class="btn ghost sm" data-pl="trimPlay">${icon('play')}${t('Preview')}</button>
    <button class="btn quiet sm" data-pl="trimCancel">${t('Cancel')}</button>
    <button class="btn sm" data-pl="trimSave">${t('Save as new file')}</button></div>`;
  for (const k of [0, 1]) {
    const h = $('#th' + k);
    h.addEventListener('pointerdown', (e) => {
      h.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const r = w.getBoundingClientRect();
        const t = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * dur;
        if (k === 0) trim.a = Math.min(t, trim.b - 1); else trim.b = Math.max(t, trim.a + 1);
        place();
      };
      const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); };
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', up);
    });
  }
  place();
}
function endTrim() {
  trim = null;
  $('#trimBar').innerHTML = '';
  document.querySelectorAll('.trim-h').forEach((x) => x.remove());
  drawWave();
}

$('#player').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pl]');
  if (!b) return;
  const a = media();
  const it = state.playing;
  switch (b.dataset.pl) {
    case 'toggle': togglePlay(); break;
    case 'back': a.currentTime = Math.max(0, a.currentTime - 10); break;
    case 'fwd': a.currentTime = Math.min(a.duration || 1e9, a.currentTime + 10); break;
    case 'close': savePos(a.currentTime); a.pause(); state.playing = null; renderPlayer(); renderList(); break;
    case 'speed': {
      const speeds = [0.75, 1, 1.25, 1.5, 1.75, 2];
      const s = speeds[(speeds.indexOf(state.settings.speed || 1) + 1) % speeds.length];
      state.settings.speed = s; store.setSetting('speed', s);
      a.playbackRate = s; b.textContent = s + '×';
      break;
    }
    case 'studio':
      studioOn = !studioOn; setupGraph(); routeStudio();
      b.classList.toggle('on', studioOn); b.setAttribute('aria-pressed', studioOn);
      toast(studioOn ? t('Studio Voice on: fuller, polished voice.') : t('Studio Voice off: the plain voice.'));
      break;
    case 'download': saveMenu(it); break;
    case 'cap': captionsMenu(it); break;
    case 'daf': {
      state.dafOn = !state.dafOn;
      const pos = a.currentTime, was = !a.paused;
      const blob = await store.loadBlob(state.dafOn ? it.daf : it.clean, 'audio/mpeg');
      if (curUrl) URL.revokeObjectURL(curUrl);
      curUrl = URL.createObjectURL(blob);
      a.src = curUrl; a.currentTime = pos; if (was) a.play();
      b.classList.toggle('on', state.dafOn); b.setAttribute('aria-pressed', state.dafOn);
      break;
    }
    case 'trim': if (!trim) startTrim(); break;
    case 'trimCancel': endTrim(); break;
    case 'trimPlay': a.currentTime = trim.a; a.play(); break;
    case 'trimSave': {
      const { a: s0, b: s1 } = trim;
      endTrim();
      const id = it.id;
      jobUpdate(id, { visible: true, stage: 'Saving', p: 0, short: 'Trim' });
      try {
        await pipe.trim(id, s0, s1, (m) => jobUpdate(id, { p: m.p }));
        toast(t('Saved as a new file in your library.'));
      } finally { jobEnd(id); await refresh(); }
      break;
    }
    case 'hideNote': $('#fsNote').remove(); break;
  }
});

// A real download to the device (Files / Downloads), never just opening the audio in a tab.
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function downloadBlob(blob, name) {
  const file = new File([blob], name, { type: 'application/octet-stream' });
  // iPhone/iPad (especially the installed app): the Share sheet has "Save to Files".
  if (isIOS && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const u = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: u, download: name, rel: 'noopener' });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  toast(isIOS ? t('downloadedIOS') : t('downloaded'));
}
const safeName = (s) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'JustVocal';

function saveMenu(it) {
  openModal(`<h3>${t('Save to device')}</h3><p>${esc(it.name)}</p>
    <div class="menu">
      <button class="btn ghost" data-dl="mp3">${icon('download')}${t('Download as MP3')}</button>
      ${it.kind === 'video' && !it.clean ? `<button class="btn ghost" data-dl="orig">${icon('file-video')}${t('Download the video')}</button>` : ''}
      ${it.daf ? `<button class="btn ghost" data-dl="daf">${icon('drum')}${t('Download the daf version (MP3)')}</button>` : ''}
      ${it.kind === 'video' && it.cleanVideo ? `<button class="btn ghost" data-dl="cv">${icon('file-video')}${t('Download the clean video')}</button>` : ''}
    </div>`, (s) => s.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-dl]');
    if (!b) return;
    if (b.dataset.dl === 'orig') downloadBlob(await store.loadBlob(it.orig, it.type), it.fileName);
    else if (b.dataset.dl === 'daf') downloadBlob(await store.loadBlob(it.daf, 'audio/mpeg'), safeName(it.name) + ' (daf).mp3');
    else if (b.dataset.dl === 'cv') downloadBlob(await store.loadBlob(it.cleanVideo, it.cleanVideoType), safeName(it.name) + '.' + (it.cleanVideoExt || 'mp4'));
    else {
      const name = safeName(it.name) + '.mp3';
      if (it.clean || /mpeg|mp3/.test(it.type)) {
        await downloadBlob(await store.loadBlob(it.clean || it.orig), name);
      } else {
        closeModal();
        jobUpdate(it.id, { visible: true, stage: 'Converting to MP3', p: 0, short: 'Converting' });
        let blob;
        try { blob = await pipe.toMp3(it.id, (m) => jobUpdate(it.id, { stage: m.stage, p: m.p })); } finally { jobEnd(it.id); }
        // A fresh tap is needed for the save to be allowed after a long conversion.
        openModal(`<h3>${t('Your MP3 is ready')}</h3><p>${esc(it.name)}</p><div class="row-btns"><button class="btn" id="saveNow" autofocus>${icon('download')}${t('Save to device')}</button></div>`,
          (m) => { $('#saveNow', m).onclick = async () => { await downloadBlob(blob, name); closeModal(); }; });
        return;
      }
    }
    closeModal();
  }));
}

// Shown once before a song that is likely sung by a woman. Kind, with evidence; the listener chooses.
function femaleSingingPrompt(it) {
  const n = notices()['female-singing'];
  openModal(`<h3>${n.title}</h3><p>${n.body}</p><div class="ev">${n.ev}</div>
    <p style="color:var(--ink)">${n.close}</p>
    <div class="row-btns"><button class="btn quiet" data-f="play">${t('I understand, play')}</button><button class="btn" data-f="leave" autofocus>${t('Leave it for Allah')}</button></div>
    <p style="font-size:13.5px">${n.note} <button class="linkish" data-f="male">${t("It's a man or a child")}</button></p>`, (s) => {
    s.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-f]');
      if (!b) return;
      const f = b.dataset.f;
      if (f === 'leave') { closeModal(); toast(t('May Allah reward you for it.')); return; }
      if (f === 'play') await store.patchItem(it.id, { flagAck: true });
      if (f === 'male') await store.patchItem(it.id, { flags: { femaleSinging: false }, voiceOverride: 'not-female' });
      closeModal(); await refresh(); play(it.id);
    });
  });
}

// Captions: on/off, style with a live preview, .srt file, and a video copy with the captions drawn on.
function captionsMenu(it) {
  const st = capStyle();
  const sample = it.captions.find((l) => l.w.length >= 4) || it.captions[0];
  const opt = (key, list, cur) => `<div class="seg wrap" data-cs="${key}">${list.map(([v, l]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}" ${key === 'font' ? `style="font-family:${cap.fontStack(v)}"` : ''}>${key === 'color' ? `<i class="sw" style="background:${v}"></i>` : ''}${esc(t(l))}</button>`).join('')}</div>`;
  const render = () => {
    const s2 = capStyle();
    $('#capPrev').innerHTML = cap.lineHtml(sample, sample.w[Math.floor(sample.w.length / 2)][0], s2, esc);
  };
  openModal(`<h3>${t('Captions')}</h3>
    <div class="set">
      <div class="set-row"><div><b>${t('Show captions')}</b><small>${t('capSub')}</small></div>${sw('capOn')}</div>
    </div>
    <div class="cap-prev"><div class="cap-box" id="capPrev"></div></div>
    <div class="cap-opts">
      <b>${t('Font')}</b>${opt('font', cap.FONTS.map((f) => [f[0], f[1]]), st.font)}
      <b>${t('Look')}</b>${opt('look', cap.LOOKS, st.look)}
      <b>${t('Colour')}</b>${opt('color', cap.COLORS, st.color)}
      <b>${t('Size')}</b>${opt('size', cap.SIZES, st.size)}
    </div>
    <div class="menu">
      <button class="btn ghost" data-c="srt">${icon('download')}${t('Download captions (.srt)')}</button>
      ${it.kind === 'video' ? `<button class="btn ghost" data-c="burn">${icon('file-video')}${t('Video with captions on it')}</button><p style="font-size:13.5px">${t('burnNote')}</p>` : ''}
    </div>`, (s) => {
    render();
    s.addEventListener('click', async (e) => {
      const tg = e.target.closest('[data-sw]');
      if (tg) {
        const v = !state.settings.capOn; state.settings.capOn = v; await store.setSetting('capOn', v);
        tg.classList.toggle('on', v); tg.setAttribute('aria-checked', v);
        const chip = document.querySelector('[data-pl="cap"]'); if (chip) chip.classList.toggle('on', v);
        capLast = null; drawCap(media().currentTime);
      }
      const b = e.target.closest('.seg[data-cs] button');
      if (b) {
        const key = b.parentElement.dataset.cs; let v = b.dataset.v; if (key === 'size') v = +v;
        state.settings.capStyle = Object.assign(capStyle(), { [key]: v }); await store.setSetting('capStyle', state.settings.capStyle);
        b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        render(); capLast = null; drawCap(media().currentTime);
      }
      const c = e.target.closest('[data-c]');
      if (c && c.dataset.c === 'srt') downloadBlob(new Blob([cap.toSrt(it.captions)], { type: 'text/plain' }), safeName(it.name) + '.srt');
      if (c && c.dataset.c === 'burn') { closeModal(); enqueue(burnTask(it.id)); }
    });
  });
}
function burnTask(id) {
  return async () => {
    const it = await store.getItem(id);
    jobUpdate(id, { visible: true, stage: 'Drawing captions on the video', short: 'Captions', p: 0 });
    renderList();
    let blob;
    try {
      const src = await store.loadBlob(it.cleanVideo || it.orig, it.cleanVideo ? it.cleanVideoType : it.type);
      blob = await cap.burnIn(src, it.captions, capStyle(), (p) => jobUpdate(id, { p }));
    } finally { jobEnd(id); }
    openModal(`<h3>${t('Your video is ready')}</h3><p>${esc(it.name)}</p><div class="row-btns"><button class="btn" id="saveNow" autofocus>${icon('download')}${t('Save to device')}</button></div>`,
      (m) => { $('#saveNow', m).onclick = async () => { await downloadBlob(blob, safeName(it.name) + ' (captions).mp4'); closeModal(); }; });
  };
}

// Optional daf version: a reminder with its evidence first, then the listener chooses.
function dafPrompt(it) {
  const n = notice('daf');
  openModal(`<h3>${n.title}</h3><p>${n.body}</p><div class="ev">${n.ev}</div><p style="color:var(--ink)">${n.close}</p>
    <div class="row-btns"><button class="btn quiet" data-close>${t('Keep the voice only')}</button><button class="btn" id="dafGo">${icon('drum')}${t('Make the daf version')}</button></div>`, (s) => {
    $('#dafGo', s).onclick = () => { closeModal(); enqueue(dafTask(it.id)); };
  });
}
function dafTask(id) {
  return async () => {
    jobUpdate(id, { visible: true, stage: 'Adding the daf', short: 'Daf', p: 0 });
    renderList();
    try {
      const r = await pipe.makeDaf(id, (m) => jobUpdate(id, { stage: m.stage, p: m.p }));
      if (r.none) { openModal(`<h3>${notice('daf').title}</h3><p>${notice('daf').none}</p>`); return; }
      toast(t('Daf version ready. Switch it on in the player.'));
    } finally { jobEnd(id); await refresh(); }
  };
}

// ---------------- item menus ----------------
function showWhy(it) {
  if (!it) return;
  if (it.status === 'needs' || it.status === 'cleaning') {
    const n = notices().music;
    openModal(`<h3>${n.title}</h3><p>${n.body}</p><div class="ev">${n.ev}</div>
      <div class="row-btns"><button class="btn" data-go="clean">${icon('sparkles')}${t('Clean now')}</button></div>`, (s) => {
      s.querySelector('[data-go]').onclick = () => { closeModal(); enqueue(cleanTask(it.id)); };
    });
    return;
  }
  const N = notices(); const n = N[it.reason] || N.decode;
  let extra = '';
  if (it.reason === 'female-singing') extra = `<p style="font-size:14px">${n.note}</p><div class="row-btns"><button class="btn ghost" data-go="male">${t("It's a man or a child")}</button></div>`;
  if (it.reason === 'lyrics' && it.words && it.words.topics) {
    const t = Object.entries(it.words.topics).filter(([, v]) => v).map(([k, v]) => `${{ zina: 'zina', violence: 'violence', drugs: 'intoxicants', mocking: 'mocking religion' }[k]} (${v})`).join(', ');
    if (t) extra = `<p style="font-size:14px">Found: ${esc(t)}.</p>`;
  }
  openModal(`<h3>${n.title}</h3><p>${n.body}</p>${n.ev ? `<div class="ev">${n.ev}</div>` : ''}${extra}`, (s) => {
    const m = s.querySelector('[data-go="male"]');
    if (m) m.onclick = async () => {
      // The listener corrects the guess: unlock and clean normally.
      const cleaned = !!it.clean;
      await store.patchItem(it.id, { status: cleaned ? 'clean' : (it.analysis && it.analysis.hasMusic ? 'needs' : 'clean'), reason: null, voiceOverride: 'not-female' });
      closeModal(); await refresh();
      const fresh = state.items.find((x) => x.id === it.id);
      if (fresh.status === 'needs') enqueue(cleanTask(it.id));
      toast(t('Thank you. Unlocked.'));
    };
  });
}

function moreMenu(it) {
  const canExtra = it.cleaned && !state.jobs.has(it.id);
  openModal(`<h3 style="padding-right:40px">${esc(it.name)}</h3>
    <p>${[it.duration ? fmtTime(it.duration) : '', fmtSize(it.size || 0), new Date(it.added).toLocaleDateString()].filter(Boolean).join(' · ')}${it.speed ? ` · ${t('cleanedAt', { x: it.speed })}` : ''}</p>
    <div class="menu">
      ${it.status === 'clean' ? `<button class="btn ghost" data-m="save">${icon('download')}${t('Save to device')}</button>` : ''}
      ${canExtra ? `<button class="btn ghost" data-m="extra">${icon('sparkles')}${t('Extra clean (slower, removes faint music)')}</button>` : ''}
      ${it.status === 'clean' && !(it.words && it.words.checked) && !state.jobs.has(it.id) ? `<button class="btn ghost" data-m="words">${icon('shield-check')}${t('Check for bad words')}</button>` : ''}
      ${it.status === 'clean' && it.cleaned && !state.jobs.has(it.id) ? `<button class="btn ghost" data-m="daf">${icon('drum')}${it.daf ? t('Make the daf version again') : t('Daf version (optional)')}</button>` : ''}
      <button class="btn ghost" data-m="rename">${icon('pencil')}${t('Rename')}</button>
      <button class="btn danger" data-m="delete">${icon('trash-2')}${t('Delete')}</button>
    </div>`, (s) => s.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const m = b.dataset.m;
    if (m === 'save') { closeModal(); saveMenu(it); }
    if (m === 'extra') { closeModal(); enqueue(cleanTask(it.id, { extra: true })); }
    if (m === 'words') { closeModal(); enqueue(wordsTask(it.id)); toast(t('Checking words in the background.')); }
    if (m === 'daf') dafPrompt(it);
    if (m === 'rename') {
      s.innerHTML = `<h3>${t('Rename')}</h3><form id="rn"><input class="field" id="rnIn" value="${esc(it.name)}" autofocus maxlength="120"><div class="row-btns"><button type="button" class="btn quiet" data-close>${t('Cancel')}</button><button class="btn">${t('Save')}</button></div></form>`;
      const f = $('#rn', s), inp = $('#rnIn', s);
      inp.focus(); inp.select();
      f.onsubmit = async (ev) => { ev.preventDefault(); const v = inp.value.trim(); if (v) { await store.patchItem(it.id, { name: v }); await refresh(); } closeModal(); };
    }
    if (m === 'delete') {
      s.innerHTML = `<h3>${t('Delete this file?')}</h3><p>${esc(t('deleteSub', { name: it.name }))}</p><div class="row-btns"><button class="btn quiet" data-close>${t('Keep it')}</button><button class="btn danger" id="delYes">${icon('trash-2')}${t('Delete')}</button></div>`;
      $('#delYes', s).onclick = async () => {
        if (state.playing && state.playing.id === it.id) { media().pause(); state.playing = null; renderPlayer(); }
        await store.deleteItem(it.id); closeModal(); await refresh(); toast(t('Deleted.'));
      };
    }
  }));
}

$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const id = b.closest('.row').dataset.id;
  const it = state.items.find((x) => x.id === id);
  const act = b.dataset.act;
  if (act === 'play') play(id);
  else if (act === 'clean') enqueue(cleanTask(id));
  else if (act === 'why') { if (it.status === 'checking' || state.jobs.has(id)) toast(t('Still working on this file…')); else showWhy(it); }
  else if (act === 'more') moreMenu(it);
});

// ---------------- celebration ----------------
function celebrate(sub) {
  const el = $('#celebrate');
  $('#celSub').textContent = sub;
  $('.cel-title').textContent = t('Clean');
  const n = 15;
  $('#celWave').innerHTML = Array.from({ length: n }, (_, i) => {
    const mid = 1 - Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
    const busy = 8 + Math.round(Math.random() * 30);
    const calm = Math.round(6 + mid * mid * 26);
    return `<i style="--h0:${busy}px;--h1:${Math.round(busy * 0.6 + calm * 0.4)}px;--h2:${calm}px;animation-delay:${i * 30}ms"></i>`;
  }).join('');
  el.hidden = false;
  const close = () => { el.hidden = true; el.onclick = null; };
  el.onclick = close;
  setTimeout(close, 2600);
}

// ---------------- settings & about ----------------
async function loadSettings() {
  const s = state.settings;
  s.beepMode = await store.getSetting('beepMode', 'beep');
  s.studio = await store.getSetting('studio', true);
  s.autoWords = await store.getSetting('autoWords', true);
  s.autoClean = await store.getSetting('autoClean', false);
  s.mp3kbps = await store.getSetting('mp3kbps', 192);
  s.speed = await store.getSetting('speed', 1);
  s.lang = await store.getSetting('lang', pipe.defaultLang());
  s.capOn = await store.getSetting('capOn', true);
  s.capStyle = await store.getSetting('capStyle', null);
  s.hideFemaleNote = false;
}
const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(state.settings[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const sw = (key) => `<button class="switch ${state.settings[key] ? 'on' : ''}" data-sw="${key}" role="switch" aria-checked="${!!state.settings[key]}"></button>`;

async function openSettings() {
  const info = await store.storageInfo();
  const pct = info.quota ? Math.min(100, (info.used / info.quota) * 100) : 0;
  openModal(`<h3>${t('Settings')}</h3>
    <div class="set">
      <div class="set-row"><div><b>${t('App language')}</b></div>
        <select class="field" id="uiSel" style="width:auto;margin:0">${UI_LANGS.map(([c, n]) => `<option value="${c}" ${getLang() === c ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="set-row"><div><b>${t('Main language')}</b><small>${t('langSub')}</small></div>
        <select class="field" id="langSel" style="width:auto;margin:0">${pipe.LANGS.map(([c, n]) => `<option value="${c}" ${state.settings.lang === c ? 'selected' : ''}>${c === 'auto' ? t('Automatic') : n}</option>`).join('')}</select></div>
      <div class="set-row"><div><b>${t('Bad words')}</b><small>${t('beepSub')}</small></div>${seg('beepMode', [['beep', t('Soft beep')], ['silence', t('Silence')]])}</div>
      <div class="set-row"><div><b>${t('Studio Voice')}</b><small>${t('studioSub')}</small></div>${sw('studio')}</div>
      <div class="set-row"><div><b>${t('Check words automatically')}</b><small>${t('autoWordsSub')}</small></div>${sw('autoWords')}</div>
      <div class="set-row"><div><b>${t('Clean automatically')}</b><small>${t('autoCleanSub')}</small></div>${sw('autoClean')}</div>
      <div class="set-row"><div><b>${t('MP3 quality')}</b><small>${t('mp3Sub')}</small></div>${seg('mp3kbps', [[128, '128'], [192, '192']])}</div>
      <div class="set-row" style="display:block"><b>${t('Storage on this device')}</b><small style="display:block">${info.quota ? t('usedOf', { used: fmtSize(info.used), quota: fmtSize(info.quota) }) : fmtSize(info.used)}${info.persisted ? ' · ' + t('protected') : ''}</small><div class="meter"><i style="width:${pct.toFixed(1)}%"></i></div></div>
      <div class="set-row"><div><b>${t('Backup')}</b><small>${t('backupSub')}</small></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="btn ghost sm" data-b="export">${icon('archive')}${t('Save backup')}</button><button class="btn ghost sm" data-b="import">${icon('folder-open')}${t('Restore')}</button></div></div>
    </div>
    <input type="file" id="restoreIn" accept=".justvocal,application/octet-stream" hidden>`, (s) => {
    s.addEventListener('click', async (e) => {
      const sg = e.target.closest('.seg button');
      if (sg) {
        const key = sg.parentElement.dataset.key;
        let v = sg.dataset.v; if (key === 'mp3kbps') v = +v;
        state.settings[key] = v; await store.setSetting(key, v);
        sg.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === sg));
      }
      const t = e.target.closest('[data-sw]');
      if (t) {
        const key = t.dataset.sw; const v = !state.settings[key];
        state.settings[key] = v; await store.setSetting(key, v);
        t.classList.toggle('on', v); t.setAttribute('aria-checked', v);
      }
      const b = e.target.closest('[data-b]');
      if (b && b.dataset.b === 'export') {
        toast(t('Preparing your backup…'));
        const blob = await store.exportBackup();
        downloadBlob(blob, `JustVocal backup ${new Date().toISOString().slice(0, 10)}.justvocal`);
      }
      if (b && b.dataset.b === 'import') $('#restoreIn', s).click();
    });
    $('#langSel', s).onchange = async (e) => { state.settings.lang = e.target.value; await store.setSetting('lang', e.target.value); };
    $('#uiSel', s).onchange = async (e) => {
      await store.setSetting('uiLang', e.target.value);
      await setLang(e.target.value); applyStatic(); renderList(); renderJobs();
      if (state.playing) renderPlayer(state.playing.kind === 'video' && (!!state.playing.cleanVideo || (!state.playing.clean && !state.playing.conv)));
      openSettings();
    };
    $('#restoreIn', s).onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { const n = await store.importBackup(f); await refresh(); toast(t('restoredN', { n })); closeModal(); } catch (err) { toast(err.message); }
    };
  });
}

function openAbout() {
  const N = notices(), A = N.about;
  const ev = [N.music.ev, '', `${N.swear.ev} ${N.lyrics.ev}`, N['female-singing'].ev];
  openModal(`<h3>${t('How JustVocal works')}</h3>
    <p>${A[0]}</p>
    ${A.slice(1, 5).map((x, i) => `<div class="ev">${x} ${ev[i]}</div>`).join('')}
    <p style="font-size:14px">${A[5]}</p>
    <p style="font-size:13px" dir="ltr">ONNX Runtime (MIT) · CED (Apache-2.0) · MDX-Net · Whisper (MIT) · Transformers.js (Apache-2.0) · Mediabunny (MPL-2.0) · FFmpeg.wasm (GPL) · lamejs (LGPL) · Inter, IBM Plex Sans Arabic (OFL) · Lucide (ISC)</p>`);
}

// ---------------- link helper ----------------
function linkGuide(url) {
  const box = $('#linkHelp');
  url = /^https?:\/\//i.test(url) ? url : 'https://' + url;
  let key = null;
  if (/youtu\.?be/i.test(url)) key = 'youtube';
  else if (/spotify|music\.apple|deezer|tidal|anghami/i.test(url)) key = 'spotify';
  else if (/soundcloud/i.test(url)) key = 'soundcloud';
  else if (/tiktok/i.test(url)) key = 'tiktok';
  else if (/instagram|instagr\.am|facebook|fb\.watch|fb\.com/i.test(url)) key = 'instagram';
  else if (/twitter|x\.com|snapchat/i.test(url)) key = 'x';
  else if (/whatsapp|t\.me|telegram/i.test(url)) key = 'messaging';
  if (key) {
    const g = guide(key);
    box.innerHTML = `<b>${esc(t('inTwoSteps', { name: g.name }))}</b><ol>${g.steps.map((s) => `<li>${s}</li>`).join('')}</ol><div class="why">${g.why}</div>`;
    box.hidden = false;
    return;
  }
  // A direct file link: try to fetch it (works only if that site allows it).
  box.textContent = t('Trying to open the link…'); box.hidden = false;
  fetch(url).then(async (r) => {
    if (!r.ok) throw new Error();
    const type = r.headers.get('content-type') || '';
    if (!/audio|video|octet/.test(type)) throw new Error();
    const blob = await r.blob();
    const name = decodeURIComponent(url.split('/').pop().split('?')[0]) || 'Link';
    box.hidden = true; $('#linkInput').value = '';
    await addFiles([new File([blob], name, { type: blob.type || type })]);
  }).catch(() => {
    box.innerHTML = `<b>${t('linkBlocked')}</b><ol>${t('linkBlockedSteps')}</ol>`;
  });
}
$('#linkForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#linkInput').value.trim(); if (!v) return;
  if (owner.isOwner()) ownerFetch(v, (e.submitter && e.submitter.dataset.om) || 'clean');
  else linkGuide(v);
});

// ---------------- owner (private; only reachable with the owner code) ----------------
const OLIST = 'jv.o.list';
const oList = () => { try { return JSON.parse(localStorage.getItem(OLIST)) || []; } catch { return []; } };
const oSave = (l) => localStorage.setItem(OLIST, JSON.stringify(l));
const oRuns = new Map();
const O_ERR = {
  private: 'This one is private or needs a sign-in, so it can’t be opened. Save it on your phone, then add the file.',
  unsupported: 'This site isn’t supported yet. Save the video on your phone, then add the file.',
  key: 'Your owner code has changed. Unlock again with the new code.',
  wait: 'Too many tries. Please wait 10 minutes.',
  offline: 'Your home computer isn’t answering. Make sure it’s switched on and awake.',
  failed: 'Couldn’t get this link. Check the link and try again.',
};
const O_STAGE = { queued: 'Starting', fetching: 'Fetching', joining: 'Joining picture and sound', receiving: 'Saving to this device' };

function ownerMode() {
  const on = owner.isOwner();
  document.body.classList.toggle('is-owner', on);
  const inp = $('#linkInput'), form = $('#linkForm');
  form.querySelectorAll('[data-om]').forEach((b) => b.remove());
  form.querySelector('button[type=submit]:not([data-om])').hidden = on;
  if (on) {
    inp.placeholder = 'Paste any link: YouTube, Shorts, TikTok, Reels, Facebook, X…';
    form.insertAdjacentHTML('beforeend', `<button class="btn sm" type="submit" data-om="clean">Clean voice</button><button class="btn ghost sm" type="submit" data-om="save">Download</button>`);
  } else applyStatic(form);
  renderOwner();
}

function renderOwner() {
  let box = $('#ojobs');
  if (!owner.isOwner()) { if (box) box.remove(); return; }
  if (!box) { $('#linkHelp').insertAdjacentHTML('afterend', '<div class="ojobs" id="ojobs"></div>'); box = $('#ojobs'); }
  const runs = [...oRuns.values()], saved = oList();
  box.innerHTML = runs.map((r) => `<div class="orow ${r.err ? 'err' : ''}" data-run="${r.id}">
      <div class="otxt"><b>${esc(r.name || r.url)}</b><small>${r.err ? esc(O_ERR[r.err] || O_ERR.failed) : `${r.mode === 'save' ? 'Download' : 'Clean voice'} · ${O_STAGE[r.stage] || 'Fetching'}${r.p ? ' · ' + Math.round(r.p * 100) + '%' : ''}`}</small>
      ${r.err ? '' : `<div class="meter"><i style="width:${((r.p || 0) * 100).toFixed(1)}%"></i></div>`}</div>
      <button class="btn ghost sm" data-orun="${r.id}">${r.err ? 'Close' : 'Stop'}</button></div>`).join('') +
    (saved.length ? `<div class="ohead">Your downloads</div>` + saved.map((d) => `<div class="orow" data-dl="${d.key}">
      <div class="otxt"><b>${esc(d.name)}</b><small>${[fmtSize(d.size || 0), new Date(d.added).toLocaleDateString()].join(' · ')}</small></div>
      <button class="btn sm" data-osave="${d.key}">Save</button><button class="btn ghost sm" data-oclean="${d.key}">Clean voice</button>
      <button class="icon-btn" data-odel="${d.key}" aria-label="Delete">${icon('x')}</button></div>`).join('') : '');
  box.hidden = !runs.length && !saved.length;
}

// iPhone only (no home computer): the free a-Shell app fetches the link on the phone itself.
let pickClean = false;
async function phoneFetch(url, mode) {
  const cmd = owner.phoneCommand(url);
  let copied = true;
  try { await navigator.clipboard.writeText(cmd); } catch { copied = false; }
  $('#linkInput').value = '';
  const box = $('#linkHelp');
  box.innerHTML = `<b>${copied ? 'Copied. Now:' : 'Copy this, then:'}</b>
    ${copied ? '' : `<textarea class="field" readonly dir="ltr" rows="3" style="font-size:12px;margin-top:8px">${esc(cmd)}</textarea>`}
    <ol><li>Open <b>a-Shell</b>, paste and press return.</li><li>Keep a-Shell open until it says <b>Done</b>.</li>
    ${mode === 'save' ? '<li>That’s it: the video is saved in Files › On My iPhone › a-Shell › JustVocal.</li>' : '<li>Come back here and tap <b>Add the video</b>, then choose it from a-Shell › JustVocal.</li>'}</ol>
    <div class="row-btns" style="margin-top:10px">${mode === 'save' ? '' : '<button class="btn sm" data-ophone="add">Add the video</button>'}<button class="btn ghost sm" data-ophone="copy">Copy again</button></div>`;
  box.hidden = false;
  box.querySelectorAll('[data-ophone]').forEach((b) => b.onclick = async () => {
    if (b.dataset.ophone === 'copy') { try { await navigator.clipboard.writeText(cmd); toast('Copied'); } catch {} return; }
    pickClean = true; $('#fileInput').click(); box.hidden = true;
  });
}

async function ownerFetch(url, mode) {
  url = /^https?:\/\//i.test(url) ? url : 'https://' + url;
  if (!owner.hasHelper()) return phoneFetch(url, mode);
  $('#linkInput').value = ''; $('#linkHelp').hidden = true;
  const id = Math.random().toString(36).slice(2, 10), key = 'od-' + id;
  const run = { id, url, mode, stage: 'queued', p: 0, ctl: new AbortController() };
  oRuns.set(id, run); renderOwner(); store.askPersist();
  let raf = 0;
  const upd = (m) => { run.stage = m.stage; run.p = m.p; if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderOwner(); }); };
  try {
    if (!(await owner.ping())) throw new Error('offline');
    const file = await owner.fetchLink(url, 'video', key, upd, run.ctl.signal);
    oRuns.delete(id);
    if (mode === 'save') {
      oSave([{ key, name: file.name, size: file.size, type: file.type, added: Date.now(), url }, ...oList()]);
      renderOwner();
      toast('Downloaded. Tap Save to keep it in your files.');
    } else {
      await addFiles([file], { clean: true });
      store.deleteBlob(key);
      renderOwner();
    }
  } catch (e) {
    store.deleteBlob(key);
    if (run.ctl.signal.aborted) { oRuns.delete(id); renderOwner(); return; }
    run.err = /^(private|unsupported|key|wait|offline)$/.test(e.message) ? e.message : (e.message === 'locked' ? 'key' : (e instanceof TypeError ? 'offline' : 'failed'));
    renderOwner();
  }
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-orun],[data-osave],[data-oclean],[data-odel]'); if (!b) return;
  if (b.dataset.orun) { const r = oRuns.get(b.dataset.orun); if (r) { r.ctl.abort(); oRuns.delete(r.id); renderOwner(); } return; }
  const k = b.dataset.osave || b.dataset.oclean || b.dataset.odel, d = oList().find((x) => x.key === k); if (!d) return;
  if (b.dataset.odel) { await store.deleteBlob(k); oSave(oList().filter((x) => x.key !== k)); renderOwner(); return; }
  const blob = await store.loadBlob(k);
  if (!blob) { oSave(oList().filter((x) => x.key !== k)); renderOwner(); toast('That file is no longer on this device.'); return; }
  if (b.dataset.osave) downloadBlob(blob, safeName(d.name));
  else addFiles([new File([blob], d.name, { type: d.type })], { clean: true });
});

function openOwner() {
  if (owner.isOwner()) {
    const phone = !owner.hasHelper();
    openModal(`<h3>Owner</h3><p id="oStat">${phone ? 'Links are fetched on this phone by the free a-Shell app.' : 'Checking your home computer…'}</p>
      ${phone ? `<p style="font-size:14px">First time only: install <a href="https://apps.apple.com/app/a-shell/id1473805438" target="_blank" rel="noopener" style="color:var(--accent);font-weight:600">a-Shell</a>, open it, paste this and press return:</p>
      <div class="copybox" dir="ltr"><code>${esc(owner.PHONE_SETUP)}</code><button class="btn ghost sm" id="oCopySetup">Copy</button></div>` : ''}
      <p style="font-size:14px;color:var(--muted)">Only this device, unlocked with your code, can see this.</p>
      <div class="row-btns"><button class="btn ghost" id="oLock">Lock this device</button><button class="btn" data-close>Close</button></div>`, (s) => {
      if (phone) $('#oCopySetup', s).onclick = async () => { try { await navigator.clipboard.writeText(owner.PHONE_SETUP); toast('Copied'); } catch {} };
      else owner.ping().then((ok) => { const p = $('#oStat', s); if (p) p.textContent = ok ? 'Your home computer is ready.' : O_ERR.offline; });
      $('#oLock', s).onclick = () => { owner.lock(); closeModal(); ownerMode(); };
    });
    return;
  }
  openModal(`<h3>Code</h3>
    <form id="oForm" autocomplete="off">
      <input class="field" id="oCode" type="password" autocomplete="current-password" autofocus aria-label="Code">
      <details style="margin-top:8px"><summary style="font-size:14px;color:var(--muted)">Setup line</summary><input class="field" id="oSealed" dir="ltr" placeholder="jv1.…" aria-label="Setup line"></details>
      <p id="oMsg" style="font-size:14px;color:var(--muted);min-height:1.4em"></p>
      <div class="row-btns"><button class="btn" type="submit">Unlock</button></div>
    </form>`, (s) => {
    $('#oForm', s).onsubmit = async (e) => {
      e.preventDefault();
      const code = $('#oCode', s).value, sealed = $('#oSealed', s).value.trim(), msg = $('#oMsg', s);
      if (sealed && !owner.looksSealed(sealed)) { msg.textContent = 'That setup line looks incomplete.'; return; }
      msg.textContent = '…';
      const r = await owner.unlock(code, sealed || null);
      if (r.ok) { closeModal(); ownerMode(); toast('Owner tools are on for this device.'); }
      else msg.textContent = r.found ? 'Not recognised.' : 'Not set up yet.';
    };
  });
}
// Hidden way in: press and hold the big headline for 2 seconds.
(() => {
  const h = $('.hero h1'); let tm = 0;
  const stop = () => clearTimeout(tm);
  h.addEventListener('pointerdown', () => { stop(); tm = setTimeout(() => { getSelection && getSelection().removeAllRanges(); openOwner(); }, 2000); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => h.addEventListener(ev, stop));
  h.addEventListener('contextmenu', (e) => e.preventDefault());
})();


// ---------------- wiring ----------------
$('#openSettings').innerHTML = icon('settings');
$('#dropIcon').innerHTML = icon('upload');
$('#linkIc').innerHTML = icon('link');
$('#searchIc').innerHTML = icon('search');
$('#pick').addEventListener('click', () => { pickClean = false; $('#fileInput').click(); });
$('#fileInput').addEventListener('change', (e) => { addFiles(e.target.files, { clean: pickClean }); pickClean = false; e.target.value = ''; });
$('#openSettings').addEventListener('click', openSettings);
$('#openAbout').addEventListener('click', openAbout);
$('#search').addEventListener('input', (e) => { state.q = e.target.value; renderList(); });
const drop = $('#drop');
['dragenter', 'dragover'].forEach((t) => addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || !e.relatedTarget) drop.classList.remove('over'); }));
addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
addEventListener('scroll', () => $('.top').classList.toggle('scrolled', scrollY > 4), { passive: true });
addEventListener('pagehide', () => { if (state.playing) savePos(media().currentTime); });

async function takeShared() {
  // Files shared from other apps (Android "Share to JustVocal") arrive through the service worker.
  if (!location.search.includes('shared=1') || !('caches' in window)) return;
  try {
    const c = await caches.open('jv-share');
    const keys = await c.keys();
    const files = [];
    for (const k of keys) {
      const r = await c.match(k);
      const b = await r.blob();
      files.push(new File([b], decodeURIComponent(r.headers.get('x-name') || 'Shared file'), { type: b.type }));
      await c.delete(k);
    }
    history.replaceState(null, '', location.pathname);
    if (files.length) addFiles(files);
  } catch { /* nothing shared */ }
}

(async function init() {
  await setLang(await store.getSetting('uiLang', guessLang()));
  applyStatic();
  await loadSettings();
  await refresh();
  // Resume anything left unfinished (for example the tab was closed mid-check).
  for (const it of state.items) {
    if (it.status === 'checking') enqueue(checkTask(it.id));
    if (it.status === 'cleaning') await store.patchItem(it.id, { status: 'needs' });
  }
  await refresh();
  takeShared();
  ownerMode();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.ready.then(() => {
      // Reload once so the page runs with the headers the AI engine needs for full speed.
      if (!self.crossOriginIsolated && !sessionStorage.getItem('jv-coi')) {
        sessionStorage.setItem('jv-coi', '1');
        if (!busy) location.reload();
      }
    });
  }
})();

// For automatic tests.
window.__jv = { store, pipe, state, refresh, enqueue, cleanTask, checkTask, addFiles, owner, ownerMode, openOwner };
