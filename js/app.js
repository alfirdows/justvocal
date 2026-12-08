// JustVocal — the page: add files, library, player, settings.
import { icon } from './icons.js';
import * as store from './store.js';
import * as pipe from './pipeline.js';
import { NOTICES, LINK_GUIDES } from './notices.js';
import { studioChain } from './audio.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
};
const fmtSize = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');
const fmtEta = (s) => (s == null ? '' : s < 60 ? 'less than a minute left' : `about ${Math.round(s / 60)} min left`);

const state = { items: [], q: '', jobs: new Map(), playing: null, settings: {} };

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
  if (job) return `<span class="badge b-checking">${esc(job.short || 'Working')}</span>`;
  switch (it.status) {
    case 'clean': return `<span class="badge b-clean">${icon('check')}Clean</span>`;
    case 'needs': return `<span class="badge b-needs">${icon('lock')}Needs cleaning</span>`;
    case 'blocked': return `<span class="badge b-blocked">${icon('ban')}Blocked</span>`;
    case 'error': return `<span class="badge b-blocked">${icon('circle-alert')}Can't open</span>`;
    case 'cleaning': return `<span class="badge b-needs">${icon('lock')}Needs cleaning</span>`;
    default: return '<span class="badge b-checking">Checking</span>';
  }
};

function rowHtml(it) {
  const playable = it.status === 'clean' && !state.jobs.has(it.id);
  const isPlaying = state.playing && state.playing.id === it.id;
  const thumbIc = playable ? (isPlaying && !audioEl().paused ? 'pause' : 'play') : it.status === 'blocked' ? 'ban' : it.status === 'clean' ? 'audio-waveform' : 'lock';
  const sub = [badge(it)];
  if (it.duration) sub.push(`<span>${fmtTime(it.duration)}</span>`);
  if (it.kind === 'video') sub.push(`<span>Video</span>`);
  if (it.flags && it.flags.femaleSinging && it.status === 'clean') sub.push(`<span class="badge b-flag">${icon('info')}Woman singing</span>`);
  if (it.words && it.words.beeped) sub.push(`<span>${it.words.beeped} word${it.words.beeped > 1 ? 's' : ''} beeped</span>`);
  let act = '';
  if (it.status === 'needs' && !state.jobs.has(it.id)) act = `<button class="btn sm" data-act="clean">${icon('sparkles')}Clean</button>`;
  if (it.status === 'blocked' || it.status === 'error') act = `<button class="btn quiet sm" data-act="why">Why?</button>`;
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
  if (state.items.length && !items.length) $('#list').innerHTML = `<li class="empty">No files match “${esc(state.q)}”.</li>`;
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
      <div class="meta"><div class="job-title">${esc(it ? it.name : 'File')}</div><div class="job-stage">${esc(j.stage || 'Starting')}</div><div class="job-eta">${esc(j.eta != null ? fmtEta(j.eta) : j.hint || '')}</div></div>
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
  try { await t(); } catch (e) { console.error(e); toast(e.message || 'Something went wrong.'); }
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
    if (it && it.status === 'needs' && state.settings.autoClean) enqueue(cleanTask(id));
  };
}
function wordsTask(id) {
  return async () => {
    jobUpdate(id, { visible: false, short: 'Checking words' });
    renderList();
    try {
      const it = await pipe.checkWords(id, (m) => jobUpdate(id, { stage: m.stage, p: m.p }));
      if (it && it.words && it.words.beeped) toast(`${it.words.beeped} bad word${it.words.beeped > 1 ? 's' : ''} softly beeped in “${it.name}”.`);
      if (it && it.status === 'blocked') toast(`“${it.name}” was blocked. Tap Why? to see the reason.`);
    } finally { jobEnd(id); }
  };
}
function cleanTask(id, opts = {}) {
  return async () => {
    jobUpdate(id, { visible: true, stage: 'Starting', short: 'Cleaning', p: 0, hint: 'You can use other apps. Keep this tab open.' });
    renderList();
    try {
      const r = await pipe.clean(id, (m) => jobUpdate(id, { stage: m.stage, p: m.p, eta: m.eta ?? null }), opts);
      jobEnd(id);
      await refresh();
      if (r.blocked) {
        const it = state.items.find((x) => x.id === id);
        showWhy(it);
      } else {
        celebrate(r.residual ? 'A little music may remain. Try “Extra clean” from the menu.' : 'Only the voice is left.');
      }
    } catch (e) {
      jobEnd(id);
      throw e;
    }
  };
}

async function addFiles(files) {
  const list = [...files].filter((f) => /^(audio|video)\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|opus|flac|mp4|mov|webm|mkv|m4v)$/i.test(f.name));
  if (!list.length) { toast('Please choose an audio or video file.'); return; }
  store.askPersist();
  for (const f of list) {
    const it = await pipe.addFile(f);
    state.items.unshift(it);
    enqueue(checkTask(it.id));
  }
  renderList();
  toast(list.length > 1 ? `Added ${list.length} files. Checking them now.` : 'Added. Checking it now.');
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
  const key = it.clean || it.orig;
  const blob = await store.loadBlob(key, it.clean ? it.cleanType : it.type);
  curUrl = URL.createObjectURL(blob);
  state.playing = it;
  trim = null;
  studioOn = it.cleaned ? state.settings.studio : false;
  const showVideo = it.kind === 'video' && !it.clean;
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
  const now = Date.now();
  if (now - posSaveT > 5000) { posSaveT = now; savePos(m.currentTime); }
}

function renderPlayer(showVideo) {
  const it = state.playing;
  const p = $('#player');
  if (!it) { p.hidden = true; p.innerHTML = ''; return; }
  const notices = [];
  if (it.notice && it.notice.femaleSpeech && !state.settings.hideFemaleNote) {
    notices.push(`<div class="notice" id="fsNote">${icon('info')}<span>${esc(NOTICES.femaleSpeech)}</span><button class="btn quiet sm" data-pl="hideNote">OK</button></div>`);
  }
  if (it.words && it.words.beeped) {
    notices.push(`<div class="notice teal">${icon('shield-check')}<span>${it.words.beeped} bad word${it.words.beeped > 1 ? 's were' : ' was'} softly ${state.settings.beepMode === 'silence' ? 'muted' : 'beeped'}. ${NOTICES.swear.ev}</span></div>`);
  }
  const speed = state.settings.speed || 1;
  p.innerHTML = `<div class="pl">
    <div class="pl-top"><span class="pl-title">${esc(it.name)}</span><span class="pl-time" id="plTime">0:00 / ${fmtTime(it.duration)}</span>
      <button class="icon-btn" data-pl="close" aria-label="Close player">${icon('x')}</button></div>
    ${showVideo ? '<video class="pl-video" id="plVideo" playsinline controls></video>' : `<div class="wave" id="plWave"><canvas id="plCanvas"></canvas></div>`}
    <div class="pl-ctrl">
      <div class="pl-main">
        <button class="icon-btn" data-pl="back" aria-label="Back 10 seconds">${icon('rotate-ccw')}</button>
        <button class="playbtn" id="plPlay" data-pl="toggle" aria-label="Play or pause">${icon('pause')}</button>
        <button class="icon-btn" data-pl="fwd" aria-label="Forward 10 seconds">${icon('rotate-cw')}</button>
      </div>
      <div class="pl-side">
        <button class="chip" data-pl="speed" aria-label="Playback speed">${speed}×</button>
        ${showVideo ? '' : `<button class="chip ${studioOn ? 'on' : ''}" data-pl="studio" aria-pressed="${studioOn}">${icon('mic')}Studio Voice</button>
        <button class="chip" data-pl="trim">${icon('scissors')}Trim</button>`}
        <button class="chip" data-pl="download">${icon('download')}Save</button>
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
    <button class="btn ghost sm" data-pl="trimPlay">${icon('play')}Preview</button>
    <button class="btn quiet sm" data-pl="trimCancel">Cancel</button>
    <button class="btn sm" data-pl="trimSave">Save as new file</button></div>`;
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
      toast(studioOn ? 'Studio Voice on: fuller, polished voice.' : 'Studio Voice off: the plain voice.');
      break;
    case 'download': saveMenu(it); break;
    case 'trim': if (!trim) startTrim(); break;
    case 'trimCancel': endTrim(); break;
    case 'trimPlay': a.currentTime = trim.a; a.play(); break;
    case 'trimSave': {
      const { a: s0, b: s1 } = trim;
      endTrim();
      const id = it.id;
      jobUpdate(id, { visible: true, stage: 'Saving the trimmed part', p: 0, short: 'Trimming' });
      try {
        await pipe.trim(id, s0, s1, (m) => jobUpdate(id, { p: m.p }));
        toast('Saved as a new file in your library.');
      } finally { jobEnd(id); await refresh(); }
      break;
    }
    case 'hideNote': $('#fsNote').remove(); break;
  }
});

function downloadBlob(blob, name) {
  const u = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: u, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30000);
}
const safeName = (s) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'JustVocal';

function saveMenu(it) {
  openModal(`<h3>Save to your device</h3><p>${esc(it.name)}</p>
    <div class="menu">
      <button class="btn ghost" data-dl="mp3">${icon('download')}Download as MP3</button>
      ${it.kind === 'video' && !it.clean ? `<button class="btn ghost" data-dl="orig">${icon('file-video')}Download the video</button>` : ''}
      ${it.kind === 'video' && it.clean ? `<p style="font-size:14px">Saving the cleaned voice back into the video is coming next. For now you get the clean audio as MP3.</p>` : ''}
    </div>`, (s) => s.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-dl]');
    if (!b) return;
    if (b.dataset.dl === 'orig') downloadBlob(await store.loadBlob(it.orig, it.type), it.fileName);
    else {
      let blob = it.clean ? await store.loadBlob(it.clean, 'audio/mpeg') : null;
      if (!blob) {
        if (/mpeg|mp3/.test(it.type)) blob = await store.loadBlob(it.orig, it.type);
        else {
          closeModal();
          toast('Converting to MP3…');
          const { decodeFile, encodeMp3 } = await import('./audio.js');
          const a = await decodeFile(await store.loadBlob(it.orig));
          blob = await encodeMp3(a.left, a.right, a.sampleRate, state.settings.mp3kbps);
        }
      }
      downloadBlob(blob, safeName(it.name) + '.mp3');
    }
    closeModal();
  }));
}

// Shown once before a song that is likely sung by a woman. Kind, with evidence; the listener chooses.
function femaleSingingPrompt(it) {
  const n = NOTICES['female-singing'];
  openModal(`<h3>${n.title}</h3><p>${n.body}</p><div class="ev">${n.ev}</div>
    <p style="color:var(--ink)">${n.close}</p>
    <div class="row-btns"><button class="btn quiet" data-f="play">I understand, play</button><button class="btn" data-f="leave" autofocus>Leave it for Allah</button></div>
    <p style="font-size:13.5px">${n.note} <button class="linkish" data-f="male">It's a man or a child</button></p>`, (s) => {
    s.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-f]');
      if (!b) return;
      const f = b.dataset.f;
      if (f === 'leave') { closeModal(); toast('May Allah reward you for it.'); return; }
      if (f === 'play') await store.patchItem(it.id, { flagAck: true });
      if (f === 'male') await store.patchItem(it.id, { flags: { femaleSinging: false }, voiceOverride: 'not-female' });
      closeModal(); await refresh(); play(it.id);
    });
  });
}

// ---------------- item menus ----------------
function showWhy(it) {
  if (!it) return;
  if (it.status === 'needs' || it.status === 'cleaning') {
    const n = NOTICES.music;
    openModal(`<h3>${n.title}</h3><p>${n.body}</p><div class="ev">${n.ev}</div>
      <div class="row-btns"><button class="btn" data-go="clean">${icon('sparkles')}Clean now</button></div>`, (s) => {
      s.querySelector('[data-go]').onclick = () => { closeModal(); enqueue(cleanTask(it.id)); };
    });
    return;
  }
  const n = NOTICES[it.reason] || NOTICES.decode;
  let extra = '';
  if (it.reason === 'female-singing') extra = `<p style="font-size:14px">${n.note}</p><div class="row-btns"><button class="btn ghost" data-go="male">It's a man or a child</button></div>`;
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
      toast('Thank you. Unlocked.');
    };
  });
}

function moreMenu(it) {
  const canExtra = it.cleaned && !state.jobs.has(it.id);
  openModal(`<h3 style="padding-right:40px">${esc(it.name)}</h3>
    <p>${[it.duration ? fmtTime(it.duration) : '', fmtSize(it.size || 0), new Date(it.added).toLocaleDateString()].filter(Boolean).join(' · ')}${it.speed ? ` · cleaned at ${it.speed}× real time` : ''}</p>
    <div class="menu">
      ${it.status === 'clean' ? `<button class="btn ghost" data-m="save">${icon('download')}Save to device</button>` : ''}
      ${canExtra ? `<button class="btn ghost" data-m="extra">${icon('sparkles')}Extra clean (slower, removes faint music)</button>` : ''}
      ${it.status === 'clean' && !(it.words && it.words.checked) && !state.jobs.has(it.id) ? `<button class="btn ghost" data-m="words">${icon('shield-check')}Check for bad words</button>` : ''}
      <button class="btn ghost" data-m="rename">${icon('pencil')}Rename</button>
      <button class="btn danger" data-m="delete">${icon('trash-2')}Delete</button>
    </div>`, (s) => s.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const m = b.dataset.m;
    if (m === 'save') { closeModal(); saveMenu(it); }
    if (m === 'extra') { closeModal(); enqueue(cleanTask(it.id, { extra: true })); }
    if (m === 'words') { closeModal(); enqueue(wordsTask(it.id)); toast('Checking words in the background.'); }
    if (m === 'rename') {
      s.innerHTML = `<h3>Rename</h3><form id="rn"><input class="field" id="rnIn" value="${esc(it.name)}" autofocus maxlength="120"><div class="row-btns"><button type="button" class="btn quiet" data-close>Cancel</button><button class="btn">Save</button></div></form>`;
      const f = $('#rn', s), inp = $('#rnIn', s);
      inp.focus(); inp.select();
      f.onsubmit = async (ev) => { ev.preventDefault(); const v = inp.value.trim(); if (v) { await store.patchItem(it.id, { name: v }); await refresh(); } closeModal(); };
    }
    if (m === 'delete') {
      s.innerHTML = `<h3>Delete this file?</h3><p>“${esc(it.name)}” will be removed from this device. This cannot be undone.</p><div class="row-btns"><button class="btn quiet" data-close>Keep it</button><button class="btn danger" id="delYes">${icon('trash-2')}Delete</button></div>`;
      $('#delYes', s).onclick = async () => {
        if (state.playing && state.playing.id === it.id) { media().pause(); state.playing = null; renderPlayer(); }
        await store.deleteItem(it.id); closeModal(); await refresh(); toast('Deleted.');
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
  else if (act === 'why') { if (it.status === 'checking' || state.jobs.has(id)) toast('Still working on this file…'); else showWhy(it); }
  else if (act === 'more') moreMenu(it);
});

// ---------------- celebration ----------------
function celebrate(sub) {
  const el = $('#celebrate');
  $('#celSub').textContent = sub;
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
  s.hideFemaleNote = false;
}
const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(state.settings[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const sw = (key) => `<button class="switch ${state.settings[key] ? 'on' : ''}" data-sw="${key}" role="switch" aria-checked="${!!state.settings[key]}"></button>`;

async function openSettings() {
  const info = await store.storageInfo();
  const pct = info.quota ? Math.min(100, (info.used / info.quota) * 100) : 0;
  openModal(`<h3>Settings</h3>
    <div class="set">
      <div class="set-row"><div><b>Bad words</b><small>A soft, quiet beep, or silence.</small></div>${seg('beepMode', [['beep', 'Soft beep'], ['silence', 'Silence']])}</div>
      <div class="set-row"><div><b>Main language</b><small>The language most of your files are in, for the word check.</small></div>
        <select class="field" id="langSel" style="width:auto;margin:0">${pipe.LANGS.map(([c, n]) => `<option value="${c}" ${state.settings.lang === c ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="set-row"><div><b>Studio Voice</b><small>Fuller, polished voice after cleaning. No instruments.</small></div>${sw('studio')}</div>
      <div class="set-row"><div><b>Check words automatically</b><small>For files under 20 minutes.</small></div>${sw('autoWords')}</div>
      <div class="set-row"><div><b>Clean automatically</b><small>Start cleaning as soon as music is found.</small></div>${sw('autoClean')}</div>
      <div class="set-row"><div><b>MP3 quality</b><small>Higher is clearer, lower is smaller.</small></div>${seg('mp3kbps', [[128, '128'], [192, '192']])}</div>
      <div class="set-row" style="display:block"><b>Storage on this device</b><small style="display:block">${fmtSize(info.used)} used${info.quota ? ` of about ${fmtSize(info.quota)} available` : ''}${info.persisted ? ' · protected from auto-delete' : ''}</small><div class="meter"><i style="width:${pct.toFixed(1)}%"></i></div></div>
      <div class="set-row"><div><b>Backup</b><small>One file with your whole library, to move it to a new phone.</small></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="btn ghost sm" data-b="export">${icon('archive')}Save backup</button><button class="btn ghost sm" data-b="import">${icon('folder-open')}Restore</button></div></div>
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
        toast('Preparing your backup…');
        const blob = await store.exportBackup();
        downloadBlob(blob, `JustVocal backup ${new Date().toISOString().slice(0, 10)}.justvocal`);
      }
      if (b && b.dataset.b === 'import') $('#restoreIn', s).click();
    });
    $('#langSel', s).onchange = async (e) => { state.settings.lang = e.target.value; await store.setSetting('lang', e.target.value); };
    $('#restoreIn', s).onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { const n = await store.importBackup(f); await refresh(); toast(`Restored ${n} file${n === 1 ? '' : 's'}.`); closeModal(); } catch (err) { toast(err.message); }
    };
  });
}

function openAbout() {
  openModal(`<h3>How JustVocal works</h3>
    <p>Everything happens on your own phone or computer. Your files are never uploaded. The AI tools download once, then work offline.</p>
    <div class="ev"><b>1. Music lock.</b> A sound detector listens for instruments. Files with music are locked until cleaned. ${NOTICES.music.ev}</div>
    <div class="ev"><b>2. Voice only.</b> The music remover keeps the voice and removes everything else. Voice-only nasheeds are allowed when their words are clean.</div>
    <div class="ev"><b>3. Words.</b> Bad words get a soft beep. Songs about zina, violence, intoxicants or mocking religion are blocked. ${NOTICES.swear.ev} ${NOTICES.lyrics.ev}</div>
    <div class="ev"><b>4. Women's voices.</b> Songs that are likely sung by a woman show a kind reminder first, and you choose. Talks and lessons by women play with a gentle note. ${NOTICES['female-singing'].ev}</div>
    <p style="font-size:14px">Honest limits: detection is a careful guess and can miss things. Built with free, open tools: ONNX Runtime (MIT), the CED sound model (Apache-2.0), an MDX-Net voice model, Whisper (MIT) through Transformers.js (Apache-2.0), lamejs (LGPL), Inter (OFL), Lucide (ISC).</p>`);
}

// ---------------- link helper ----------------
function linkGuide(url) {
  const box = $('#linkHelp');
  let key = null;
  if (/youtu\.?be/i.test(url)) key = 'youtube';
  else if (/spotify|music\.apple|deezer|tidal|anghami/i.test(url)) key = 'spotify';
  else if (/soundcloud/i.test(url)) key = 'soundcloud';
  else if (/tiktok/i.test(url)) key = 'tiktok';
  else if (/instagram|instagr\.am|facebook|fb\.watch|fb\.com/i.test(url)) key = 'instagram';
  else if (/twitter|x\.com|snapchat/i.test(url)) key = 'x';
  else if (/whatsapp|t\.me|telegram/i.test(url)) key = 'messaging';
  if (key) {
    const g = LINK_GUIDES[key];
    box.innerHTML = `<b>${g.name} in 2 steps</b><ol>${g.steps.map((s) => `<li>${s}</li>`).join('')}</ol><div class="why">${g.why}</div>`;
    box.hidden = false;
    return;
  }
  // A direct file link: try to fetch it (works only if that site allows it).
  box.innerHTML = 'Trying to open the link…'; box.hidden = false;
  fetch(url).then(async (r) => {
    if (!r.ok) throw new Error();
    const type = r.headers.get('content-type') || '';
    if (!/audio|video|octet/.test(type)) throw new Error();
    const blob = await r.blob();
    const name = decodeURIComponent(url.split('/').pop().split('?')[0]) || 'Link';
    box.hidden = true; $('#linkInput').value = '';
    await addFiles([new File([blob], name, { type: blob.type || type })]);
  }).catch(() => {
    box.innerHTML = `<b>That site does not allow opening its files here.</b><ol><li>Download the file to your device.</li><li>Tap <b>Add audio or video</b> and choose it.</li></ol>`;
  });
}
$('#linkForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#linkInput').value.trim(); if (v) linkGuide(v); });

// ---------------- wiring ----------------
$('#openSettings').innerHTML = icon('settings');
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
  await loadSettings();
  await refresh();
  // Resume anything left unfinished (for example the tab was closed mid-check).
  for (const it of state.items) {
    if (it.status === 'checking') enqueue(checkTask(it.id));
    if (it.status === 'cleaning') await store.patchItem(it.id, { status: 'needs' });
  }
  await refresh();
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
