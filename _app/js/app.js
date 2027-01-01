// JustVocal — the page: add files, library, player, settings.
import { icon } from './icons.js';
import * as store from './store.js';
import * as pipe from './pipeline.js';
import { notices, notice } from './notices.js';
import { t, setLang, getLang, guessLang, applyStatic, UI_LANGS } from './i18n.js';
import * as cap from './captions.js';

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

const state = { items: [], q: '', jobs: new Map(), playing: null, settings: {} };

// ---------------- toast ----------------
let toastT;
function toast(msg, ms = 3200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), ms);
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
  if (it.status === 'clean' && it.words && !it.words.checked) sub.push(`<span>${t('Words not checked')}</span>`);
  let act = '';
  if (it.status === 'needs' && !state.jobs.has(it.id)) act = `<button class="btn sm" data-act="clean">${icon('sparkles')}${t('Clean now')}</button>`;
  if (playable) act = `<button class="icon-btn" data-act="save" aria-label="${esc(t('Save to device'))}">${icon('download')}</button>`;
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
    // Always by themselves: music is removed and words are checked without waiting for a tap.
    if (it && it.status === 'clean' && !it.words) enqueue(wordsTask(id));
    if (it && it.status === 'needs') enqueue(cleanTask(id));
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
    jobUpdate(id, { visible: true, stage: 'Starting', short: 'Cleaning', p: 0, hint: isIOS ? 'keepOnScreen' : 'keepOpen' });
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

async function addFiles(files) {
  // No limit on type, size or number: anything the device can open works.
  const list = [...files].filter((f) => f.size > 0);
  if (!list.length) { toast(t('That file is empty.')); return; }
  store.askPersist();
  for (const f of list) {
    const it = await pipe.addFile(f);
    state.items.unshift(it);
    enqueue(checkTask(it.id));
  }
  renderList();
  // Bring the progress into view: on a phone it would otherwise be below the steps.
  $('#fromApp').open = false;
  $('#drop').scrollIntoView({ behavior: 'smooth', block: 'start' });
  toast(list.length > 1 ? t('addedN', { n: list.length }) : t('added1'));
}

// ---------------- player ----------------
let audio = null;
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
// Plays even when the iPhone's silent switch is on, like any music or video app.
function loudWhenSilent() { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phones */ } }
// The clean picture and sound together, or the sound alone. The voice is played exactly as it was cleaned.
const isVideo = (it) => it.kind === 'video' && (!!it.cleanVideo || (!it.clean && !it.conv));
const dafKey = (it) => (isVideo(it) ? it.dafVideo : it.daf);
function loadPlayable(it) {
  if (state.dafOn && dafKey(it)) return store.loadBlob(dafKey(it), it.dafVideo ? it.cleanVideoType : 'audio/mpeg');
  if (it.cleanVideo) return store.loadBlob(it.cleanVideo, it.cleanVideoType);
  if (it.clean) return store.loadBlob(it.clean, it.cleanType);
  return it.conv ? store.loadBlob(it.conv, it.convType) : store.loadBlob(it.orig, it.type);
}

let curUrl = null, posSaveT = 0, trim = null, videoEl = null;
async function play(id) {
  const it = state.items.find((x) => x.id === id);
  if (!it || it.status !== 'clean') return;
  if (state.playing && state.playing.id === id) { togglePlay(); return; }
  if (it.flags && it.flags.femaleSinging && !it.flagAck) { femaleSingingPrompt(it); return; }
  const a = audioEl();
  a.pause();
  const showVideo = isVideo(it);
  loudWhenSilent();
  if (curUrl) URL.revokeObjectURL(curUrl);
  const blob = await loadPlayable(it);
  curUrl = URL.createObjectURL(blob);
  state.playing = it;
  trim = null;
  const startAt = it.position && it.position < (it.duration || 0) - 2 ? it.position : 0;
  renderPlayer(showVideo);
  if (showVideo) {
    videoEl = $('#plVideo');
    videoEl.src = curUrl;
    videoEl.currentTime = startAt;
    videoEl.playbackRate = state.settings.speed || 1;
    videoEl.play().catch(() => {});
    renderList();
    return;
  }
  videoEl = null;
  a.src = curUrl;
  a.playbackRate = state.settings.speed || 1;
  a.currentTime = startAt;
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
  if (m.paused) { loudWhenSilent(); m.play(); } else m.pause();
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
  const notes = [];
  if (it.notice && it.notice.femaleSpeech && !state.settings.hideFemaleNote) {
    notes.push(`<div class="notice" id="fsNote">${icon('info')}<span>${esc(t('Woman’s voice note'))}</span><button class="btn quiet sm" data-pl="hideNote">${t('OK')}</button></div>`);
  }
  if (it.words && it.words.beeped) {
    notes.push(`<div class="notice teal">${icon('shield-check')}<span>${t('beepedNote', { n: it.words.beeped })} ${notices().swear.ev}</span></div>`);
  }
  const speed = state.settings.speed || 1;
  p.innerHTML = `<div class="pl">
    <div class="pl-top"><span class="pl-title">${esc(it.name)}</span><span class="pl-time" id="plTime">0:00 / ${fmtTime(it.duration)}</span>
      <button class="icon-btn" data-pl="close" aria-label="Close player">${icon('x')}</button></div>
    ${showVideo ? '<div class="pl-vwrap"><video class="pl-video" id="plVideo" playsinline controls></video><div class="cap-box over" id="plCap"></div></div><div class="wave" id="plWave" hidden><canvas id="plCanvas"></canvas></div>' : `<div class="wave" id="plWave"><canvas id="plCanvas"></canvas></div><div class="cap-box" id="plCap"></div>`}
    <div class="pl-ctrl">
      <div class="pl-main">
        <button class="icon-btn" data-pl="back" aria-label="Back 10 seconds">${icon('rotate-ccw')}</button>
        <button class="playbtn" id="plPlay" data-pl="toggle" aria-label="Play or pause">${icon('pause')}</button>
        <button class="icon-btn" data-pl="fwd" aria-label="Forward 10 seconds">${icon('rotate-cw')}</button>
      </div>
      <div class="pl-side">
        <button class="chip" data-pl="speed" aria-label="Playback speed">${speed}×</button>
        <button class="chip" data-pl="trim">${icon('scissors')}${t('Trim')}</button>
        ${it.captions && it.captions.length ? `<button class="chip ${state.settings.capOn ? 'on' : ''}" data-pl="cap">${icon('captions')}${t('Captions')}</button>` : ''}
        ${dafKey(it) ? `<button class="chip ${state.dafOn ? 'on' : ''}" data-pl="daf" aria-pressed="${!!state.dafOn}">${icon('drum')}${t('Daf')}</button>` : ''}
        <button class="chip" data-pl="download">${icon('download')}${t('Save')}</button>
      </div>
    </div>
    <div id="trimBar"></div>
    ${notes.join('')}
  </div>`;
  p.hidden = false;
  if (!showVideo) {
    const w = $('#plWave');
    new ResizeObserver(drawWave).observe(w);
    const seek = (e) => {
      if (trim) return;
      const r = w.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      audioEl().currentTime = x * (audioEl().duration || it.duration);
      drawWave();
    };
    w.addEventListener('pointerdown', seek);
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
  const a = media();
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
  const a = media();
  const dur = a.duration || it.duration;
  trim = { a: 0, b: dur };
  const w = $('#plWave');
  w.hidden = false;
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
        if (k === 0) trim.a = Math.max(0, Math.min(t, trim.b - 1)); else trim.b = Math.min(dur, Math.max(t, trim.a + 1));
        if (videoEl) videoEl.currentTime = k === 0 ? trim.a : Math.max(trim.a, trim.b - 0.1); // show the picture at the cut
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
  if (videoEl) $('#plWave').hidden = true;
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
    case 'download': saveMenu(it); break;
    case 'cap': captionsMenu(it); break;
    case 'daf': {
      state.dafOn = !state.dafOn;
      const pos = a.currentTime, was = !a.paused;
      const blob = await loadPlayable(it);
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
const isIOS = pipe.isIOS;
async function downloadBlob(blob, name) {
  // iPhone/iPad: the Share sheet has "Save Video" (Photos) and "Save to Files". It needs the real file type.
  const shared = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (isIOS && navigator.canShare && navigator.canShare({ files: [shared] })) {
    try { await navigator.share({ files: [shared] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const u = URL.createObjectURL(new File([blob], name, { type: 'application/octet-stream' }));
  const a = Object.assign(document.createElement('a'), { href: u, download: name, rel: 'noopener' });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  toast(isIOS ? t('downloadedIOS') : t('downloaded'));
}
const safeName = (s) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'JustVocal';

function saveMenu(it) {
  // Files are read now, because iPhone only opens the Share sheet right after a tap.
  const get = (key, type) => { const p = store.loadBlob(key, type); p.catch(() => {}); return p; };
  const ready = {
    orig: it.kind === 'video' && !it.clean && get(it.orig, it.type),
    daf: it.daf && get(it.daf, 'audio/mpeg'),
    dv: it.dafVideo && get(it.dafVideo, it.cleanVideoType),
    cv: it.cleanVideo && get(it.cleanVideo, it.cleanVideoType),
    mp3: (it.clean || /mpeg|mp3/.test(it.type)) && get(it.clean || it.orig, 'audio/mpeg'),
  };
  openModal(`<h3>${t('Save to device')}</h3><p>${esc(it.name)}</p>
    <div class="menu">
      <button class="btn ghost" data-dl="mp3">${icon('download')}${t('Download as MP3')}</button>
      ${it.kind === 'video' && !it.clean ? `<button class="btn ghost" data-dl="orig">${icon('file-video')}${t('Download the video')}</button>` : ''}
      ${it.daf ? `<button class="btn ghost" data-dl="daf">${icon('drum')}${t('Download the daf version (MP3)')}</button>` : ''}
      ${it.dafVideo ? `<button class="btn ghost" data-dl="dv">${icon('file-video')}${t('Download the daf video')}</button>` : ''}
      ${it.kind === 'video' && it.cleanVideo ? `<button class="btn ghost" data-dl="cv">${icon('file-video')}${t('Download the clean video')}</button>` : ''}
    </div>`, (s) => s.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-dl]');
    if (!b) return;
    if (b.dataset.dl === 'orig') await downloadBlob(await ready.orig, safeName(it.name) + (/\.[a-z0-9]+$/i.exec(it.fileName) || ['.mp4'])[0]);
    else if (b.dataset.dl === 'dv') await downloadBlob(await ready.dv, safeName(it.name) + ' (daf).' + (it.cleanVideoExt || 'mp4'));
    else if (b.dataset.dl === 'daf') await downloadBlob(await ready.daf, safeName(it.name) + ' (daf).mp3');
    else if (b.dataset.dl === 'cv') await downloadBlob(await ready.cv, safeName(it.name) + '.' + (it.cleanVideoExt || 'mp4'));
    else {
      const name = safeName(it.name) + '.mp3';
      if (ready.mp3) {
        await downloadBlob(await ready.mp3, name);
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
      await refresh();
      if (state.playing && state.playing.id === id) {
        // Already open: carry on from the same moment, now with the daf.
        savePos(media().currentTime); media().pause();
        state.playing = null; state.dafOn = true; await play(id);
      }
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
  if (it.reason === 'lyrics' && getLang() === 'en' && it.words && it.words.topics) {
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
      ${it.status === 'clean' && !(it.words && (it.words.checked || it.words.error === 'language')) && !state.jobs.has(it.id) ? `<button class="btn ghost" data-m="words">${icon('shield-check')}${t('Check for bad words')}</button>` : ''}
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
  else if (act === 'save') saveMenu(it);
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
  s.speed = await store.getSetting('speed', 1);
  s.lang = await store.getSetting('lang', pipe.defaultLang());
  s.capOn = await store.getSetting('capOn', true);
  s.capStyle = await store.getSetting('capStyle', null);
  s.hideFemaleNote = false;
}
const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(state.settings[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const sw = (key) => `<button class="switch ${state.settings[key] ? 'on' : ''}" data-sw="${key}" role="switch" aria-checked="${!!state.settings[key]}"></button>`;

async function changeLang(l) {
  await store.setSetting('uiLang', l);
  await setLang(l); applyStatic(); showLang(); renderList(); renderJobs();
  // Redraw the player's words without stopping what is playing.
  if (state.playing && !videoEl) { endTrim(); renderPlayer(false); onTime(); }
}
// The language button at the top: every language by its own name, one tap away.
function showLang() {
  const n = UI_LANGS.find(([c]) => c === getLang())[1];
  $('#openLang').innerHTML = `${icon('globe')}<span>${esc(n)}</span>`;
  $('#openLang').setAttribute('aria-label', `${t('App language')}: ${n}`);
}
function openLang() {
  openModal(`<h3>${t('App language')}</h3><div class="langs">${UI_LANGS.map(([c, n]) => `<button data-l="${c}" lang="${c}" class="${getLang() === c ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>`, (s) => {
    s.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-l]');
      if (b) { await changeLang(b.dataset.l); closeModal(); }
    });
  });
}

async function openSettings() {
  const info = await store.storageInfo();
  const pct = info.quota ? Math.min(100, (info.used / info.quota) * 100) : 0;
  openModal(`<h3>${t('Settings')}</h3>
    <div class="set">
      <div class="set-row"><div><b>${t('App language')}</b></div>
        <select class="field" id="uiSel" style="width:auto;margin:0">${UI_LANGS.map(([c, n]) => `<option value="${c}" ${getLang() === c ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="set-row"><div><b>${t('Main language')}</b><small id="langNote">${t(state.settings.lang === 'om' ? 'noWordsLang' : 'langSub')}</small></div>
        <select class="field" id="langSel" style="width:auto;margin:0">${pipe.LANGS.map(([c, n]) => `<option value="${c}" ${state.settings.lang === c ? 'selected' : ''}>${c === 'auto' ? t('Automatic') : n}</option>`).join('')}</select></div>
      <div class="set-row"><div><b>${t('Bad words')}</b><small>${t('beepSub')}</small></div>${seg('beepMode', [['beep', t('Soft beep')], ['silence', t('Silence')]])}</div>
      <div class="set-row" style="display:block"><b>${t('Storage on this device')}</b><small style="display:block">${info.quota ? t('usedOf', { used: fmtSize(info.used), quota: fmtSize(info.quota) }) : fmtSize(info.used)}${info.persisted ? ' · ' + t('protected') : ''}</small><div class="meter"><i style="width:${pct.toFixed(1)}%"></i></div></div>
      <div class="set-row"><div><b>${t('Backup')}</b><small>${t('backupSub')}</small></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="btn ghost sm" data-b="export">${icon('archive')}${t('Save backup')}</button><button class="btn ghost sm" data-b="import">${icon('folder-open')}${t('Restore')}</button></div></div>
    </div>
    <input type="file" id="restoreIn" accept=".justvocal,application/octet-stream" hidden>`, (s) => {
    s.addEventListener('click', async (e) => {
      const sg = e.target.closest('.seg button');
      if (sg) {
        const key = sg.parentElement.dataset.key;
        const v = sg.dataset.v;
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
    $('#langSel', s).onchange = async (e) => { state.settings.lang = e.target.value; await store.setSetting('lang', e.target.value); $('#langNote', s).textContent = t(pipe.NO_WORDS.includes(e.target.value) ? 'noWordsLang' : 'langSub'); };
    $('#uiSel', s).onchange = async (e) => {
      await changeLang(e.target.value);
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
    <p style="font-size:13px" dir="ltr">Built with free, open-source parts. <a href="NOTICE.md" target="_blank" rel="noopener" style="color:var(--accent);font-weight:600">Credits and licences</a></p>`);
}

// ---------------- link helper ----------------
function openLink(url) {
  const box = $('#linkHelp');
  url = /^https?:\/\//i.test(url) ? url : 'https://' + url;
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
  openLink(v);
});

// ---------------- wiring ----------------
$('#openSettings').innerHTML = icon('settings');
$('#openLang').addEventListener('click', openLang);
document.querySelectorAll('[data-ic]').forEach((el) => { el.innerHTML = icon(el.dataset.ic); });
$('#dropIcon').innerHTML = icon('upload');
$('#linkIc').innerHTML = icon('link');
$('#searchIc').innerHTML = icon('search');
$('#pick').addEventListener('click', () => $('#fileInput').click());
$('#fileInput').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
$('#openSettings').addEventListener('click', openSettings);
$('#openAbout').addEventListener('click', openAbout);
$('#search').addEventListener('input', (e) => { state.q = e.target.value; renderList(); });
const drop = $('#drop');
['dragenter', 'dragover'].forEach((t) => addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || !e.relatedTarget) drop.classList.remove('over'); }));
addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
addEventListener('scroll', () => $('.top').classList.toggle('scrolled', scrollY > 4), { passive: true });
addEventListener('pagehide', () => { if (state.playing) savePos(media().currentTime); });

// Notes whether the page is on screen. If it was on screen last time and never said goodbye,
// the phone closed it (not enough memory), so the work continues with a lighter setting.
const mark = (v) => { try { localStorage.setItem('jv-open', v); } catch { /* private mode */ } };
let crashed = false;
try { crashed = localStorage.getItem('jv-open') === '1'; } catch { /* private mode */ }
mark(document.hidden ? '0' : '1');
document.addEventListener('visibilitychange', () => mark(document.hidden ? '0' : '1'));
addEventListener('pagehide', () => mark('0'));
addEventListener('pageshow', () => mark(document.hidden ? '0' : '1'));

// Continues work that was cut off when the page closed. Never loops: after three closings it stops and says so.
async function resumeWork() {
  for (const it of state.items) {
    if (it.status === 'checking') {
      const crashes = (it.crashes || 0) + (crashed ? 1 : 0);
      await store.patchItem(it.id, crashes > 1 ? { status: 'error', reason: 'decode', crashes: 0 } : { crashes });
      if (crashes <= 1) enqueue(checkTask(it.id));
    }
    if (it.status === 'cleaning') {
      // A closing counts against the file only when no new part was finished since the last one.
      const parts = await store.countParts(it.id);
      const moved = parts > (it.seen || 0);
      const crashes = !crashed ? it.crashes || 0 : moved ? Math.max(1, Math.min(2, it.crashes || 0)) : (it.crashes || 0) + 1;
      if (crashes > 2) {
        await store.patchItem(it.id, { status: 'needs', crashes: 2, seen: null, half: null, error: 'memory' });
        await store.clearParts(it.id);
        toast(t('tooHeavy'), 9000);
      } else {
        await store.patchItem(it.id, { crashes, seen: parts });
        if (crashed) toast(t('continuing'), 7000);
        enqueue(cleanTask(it.id, { extra: !!it.runExtra, resume: true }));
      }
    }
    // Files left waiting by an earlier version, or by a word check that could not download its model.
    if (it.status === 'needs' && !it.error && !it.crashes) enqueue(cleanTask(it.id));
    if (it.status === 'clean' && (!it.words || (!it.words.checked && navigator.onLine && !['memory', 'language'].includes(it.words.error)))) enqueue(wordsTask(it.id));
  }
}

async function takeShared() {
  // Files shared from other apps arrive through the service worker.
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

// The page always scrolls clear of the open player, so nothing stays hidden behind it.
new ResizeObserver(([e]) => { $('#main').style.marginBottom = e.target.hidden ? '' : `${e.target.offsetHeight}px`; }).observe($('#player'));

(async function init() {
  await setLang(await store.getSetting('uiLang', guessLang()));
  applyStatic();
  showLang();
  await loadSettings();
  await refresh();
  // Resume anything left unfinished (for example the tab was closed mid-check).
  await resumeWork();
  await refresh();
  // First visit: show the steps without a tap.
  $('#fromApp').open = !state.items.length;
  $('#iosTip').hidden = !isIOS;
  takeShared();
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
window.__jv = { store, pipe, state, refresh, enqueue, cleanTask, checkTask, addFiles };
