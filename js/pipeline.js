// JustVocal — what happens to each file: check, clean, check words, save.
import * as store from './store.js';
import * as engine from './engine.js';
import { decodeFile, to16kMono, peaks, encodeMp3, spliceRanges } from './audio.js';
import { summarize } from './analyze.js';
import { findSwears, lyricsCheck, applyBeeps } from './filters.js';

const params = new URLSearchParams(location.search);
// Word reader model. The "_timestamped" build gives each word's exact time.
export const ASR_MODEL = params.get('asr') || 'onnx-community/whisper-base_timestamped';
const ASR_LOCAL = params.has('asr');
export const AUTO_WORDS_MAX_SEC = 20 * 60;

export const LANGS = [['en', 'English'], ['ar', 'العربية'], ['ur', 'اردو'], ['fr', 'Français'], ['tr', 'Türkçe'], ['ms', 'Melayu'],
  ['id', 'Indonesia'], ['bn', 'বাংলা'], ['so', 'Soomaali'], ['fa', 'فارسی'], ['hi', 'हिन्दी'], ['es', 'Español'], ['de', 'Deutsch']];
export function defaultLang() {
  const l = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return LANGS.some(([c]) => c === l) ? l : 'en';
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function addFile(file) {
  const id = uid();
  const kind = (file.type || '').startsWith('video') || /\.(mp4|mov|webm|mkv|m4v)$/i.test(file.name) ? 'video' : 'audio';
  const key = 'o-' + id;
  await store.saveBlob(key, file);
  const item = {
    id, name: file.name.replace(/\.[a-z0-9]+$/i, '') || 'Untitled', fileName: file.name,
    type: file.type || (kind === 'video' ? 'video/mp4' : 'audio/mpeg'), kind, size: file.size,
    added: Date.now(), status: 'checking', orig: key, clean: null, position: 0,
  };
  await store.putItem(item);
  return item;
}

function decisionFor(sum) {
  if (sum.hasMusic) return { status: 'needs', reason: 'music' };
  return { status: 'clean', reason: null };
}

// Step 1: look and listen. Fast: no music removal here.
export async function check(id, on = () => {}) {
  const item = await store.getItem(id);
  on({ stage: 'Opening file', p: 0 });
  const blob = await store.loadBlob(item.orig);
  let a;
  try { a = await decodeFile(blob); } catch {
    return store.patchItem(id, { status: 'error', reason: 'decode' });
  }
  const mono = await to16kMono(a.left, a.right, a.sampleRate);
  on({ stage: 'Listening for music', p: 0.1 });
  const t = await engine.run('tag', { audio: mono }, (m) => {
    if (m.type === 'progress') on({ stage: 'Listening for music', p: 0.1 + 0.9 * m.p });
    if (m.type === 'download') on({ stage: `Getting ready (${m.what}, first time only)`, p: m.p, download: true });
  }, [mono.buffer]);
  const sum = summarize(t);
  const d = decisionFor(sum);
  return store.patchItem(id, {
    duration: a.duration, peaks: peaks(a.left, a.right), analysis: sum,
    status: d.status, reason: d.reason,
    notice: { femaleSpeech: sum.femaleSpeech && !sum.isSong },
    flags: { femaleSinging: !!(sum.isSong && sum.femaleSinging) },
  });
}

// Step 2: remove music (only where music was heard), then check the voice.
export async function clean(id, on = () => {}, { extra = false } = {}) {
  let item = await store.getItem(id);
  await store.patchItem(id, { status: 'cleaning' });
  try {
    on({ stage: 'Opening file', p: 0 });
    const a = await decodeFile(await store.loadBlob(item.orig));
    const sr = a.sampleRate, n = a.left.length;
    let ranges = (item.analysis && item.analysis.musicRanges) || [[0, a.duration]];
    const covered = ranges.reduce((s, [x, y]) => s + (Math.min(y, a.duration) - x), 0);
    if (covered > a.duration * 0.6 || extra) ranges = [[0, a.duration]];
    let L = a.left, R = a.right;
    const totalSec = ranges.reduce((s, [x, y]) => s + (Math.min(y, a.duration) - x), 0);
    let doneSec = 0;
    const t0 = performance.now();
    for (const [x, y] of ranges) {
      const s0 = Math.floor(x * sr), s1 = Math.min(n, Math.ceil(y * sr));
      const segL = a.left.slice(s0, s1), segR = a.right.slice(s0, s1);
      const segSec = (s1 - s0) / sr;
      const r = await engine.run('separate', { left: segL, right: segR, extra }, (m) => {
        if (m.type === 'download') on({ stage: m.p >= 1 ? 'Starting the music remover' : `Getting ready (${m.what}, first time only)`, p: m.p, download: true });
        if (m.type === 'progress') {
          const done = (doneSec + segSec * m.p) / totalSec;
          const el = (performance.now() - t0) / 1000;
          on({ stage: 'Removing music', p: done, eta: done > 0.02 ? (el / done) * (1 - done) : null, ep: m.ep });
        }
      }, [segL.buffer, segR.buffer]);
      if (ranges.length === 1 && s0 === 0 && s1 === n) { L = r.left; R = r.right; }
      else {
        L = spliceRanges(L, r.left, [[s0 / sr, s1 / sr]], sr);
        R = spliceRanges(R, r.right, [[s0 / sr, s1 / sr]], sr);
      }
      doneSec += segSec;
    }
    const speed = totalSec / ((performance.now() - t0) / 1000);

    // Re-check the result: any music left? Is the singer likely a woman?
    on({ stage: 'Checking the voice', p: 0 });
    const mono = await to16kMono(L, R, sr);
    const monoCopy = new Float32Array(mono);
    const t = await engine.run('tag', { audio: mono }, (m) => m.type === 'progress' && on({ stage: 'Checking the voice', p: m.p }), [mono.buffer]);
    const sum = summarize(t);
    const residual = sum.musicFrac > 0.15;
    // A woman singing is not blocked: the listener sees a gentle reminder and chooses.
    const femaleSinging = !!((sum.isSong || (item.analysis && item.analysis.isSong)) && sum.femaleSinging && item.voiceOverride !== 'not-female');

    // Words: lyrics topic check (songs) and swear-word beeps.
    const words = await wordsPass(id, monoCopy, (item.analysis && item.analysis.isSong) || sum.isSong, on);
    if (words.blocked) {
      await store.patchItem(id, { status: 'blocked', reason: 'lyrics', words: words.info });
      return { blocked: true };
    }
    const mode = await store.getSetting('beepMode', 'beep');
    if (words.hits.length) applyBeeps([L, R], sr, words.hits, mode);

    on({ stage: 'Saving', p: 0 });
    const kbps = await store.getSetting('mp3kbps', 192);
    const mp3 = await encodeMp3(L, R, sr, kbps, (p) => on({ stage: 'Saving', p }));
    const key = 'c-' + id;
    await store.saveBlob(key, mp3);
    item = await store.patchItem(id, {
      status: 'clean', reason: null, clean: key, cleanType: 'audio/mpeg', cleaned: true,
      peaks: peaks(L, R), analysisAfter: sum, residual, extra, words: words.info,
      speed: Math.round(speed * 100) / 100,
      notice: { femaleSpeech: sum.femaleSpeech && !sum.isSong },
      flags: { femaleSinging }, flagAck: false,
    });
    return { item, residual };
  } catch (e) {
    await store.patchItem(id, { status: 'needs', error: String(e.message || e) });
    throw e;
  }
}

async function wordsPass(id, mono16k, isSong, on) {
  const extra = await store.getSetting('extraWords', []);
  const lang = await store.getSetting('lang', defaultLang());
  let res;
  try {
    res = await engine.run('transcribe', { audio: mono16k, model: ASR_MODEL, local: ASR_LOCAL, lang }, (m) => {
      if (m.type === 'download') on({ stage: 'Getting ready (Word checker, first time only)', p: m.p, download: true });
      if (m.type === 'progress') on({ stage: 'Checking words', p: m.p });
    }, [mono16k.buffer]);
  } catch (e) {
    // Never lose the cleaned audio because the word checker could not load (e.g. offline first time).
    return { blocked: false, hits: [], info: { checked: false, error: String(e.message || e) } };
  }
  const hits = findSwears(res.chunks, extra, { song: !!isSong });
  const lc = lyricsCheck(res.text, isSong);
  return {
    blocked: lc.blocked, hits,
    info: { checked: true, wordLevel: res.wordLevel, beeped: hits.length, topics: lc.topics, score: lc.score, text: res.text.slice(0, 4000) },
  };
}

// Word check for files that had no music (lectures, nasheeds). Runs in the background.
export async function checkWords(id, on = () => {}) {
  const item = await store.getItem(id);
  const a = await decodeFile(await store.loadBlob(item.orig));
  const mono = await to16kMono(a.left, a.right, a.sampleRate);
  const isSong = item.analysis && item.analysis.isSong;
  const w = await wordsPass(id, mono, isSong, on);
  if (w.blocked) return store.patchItem(id, { status: 'blocked', reason: 'lyrics', words: w.info });
  if (!w.hits.length) return store.patchItem(id, { words: w.info });
  const mode = await store.getSetting('beepMode', 'beep');
  applyBeeps([a.left, a.right], a.sampleRate, w.hits, mode);
  on({ stage: 'Saving', p: 0 });
  const kbps = await store.getSetting('mp3kbps', 192);
  const mp3 = await encodeMp3(a.left, a.right, a.sampleRate, kbps, (p) => on({ stage: 'Saving', p }));
  const key = 'c-' + id;
  await store.saveBlob(key, mp3);
  return store.patchItem(id, { clean: key, cleanType: 'audio/mpeg', words: w.info });
}

// Trim: saves the chosen part as a new library item (MP3).
export async function trim(id, startSec, endSec, on = () => {}) {
  const item = await store.getItem(id);
  const blob = await store.loadBlob(item.clean || item.orig);
  const a = await decodeFile(blob);
  const s0 = Math.floor(startSec * a.sampleRate), s1 = Math.min(a.left.length, Math.ceil(endSec * a.sampleRate));
  const L = a.left.slice(s0, s1), R = a.right.slice(s0, s1);
  const fade = Math.min(Math.round(0.01 * a.sampleRate), L.length >> 1);
  for (let i = 0; i < fade; i++) { const k = i / fade; L[i] *= k; R[i] *= k; L[L.length - 1 - i] *= k; R[R.length - 1 - i] *= k; }
  const pk = peaks(L, R);
  const kbps = await store.getSetting('mp3kbps', 192);
  const mp3 = await encodeMp3(L, R, a.sampleRate, kbps, (p) => on({ stage: 'Saving', p }));
  const nid = uid();
  await store.saveBlob('o-' + nid, mp3);
  const copy = {
    id: nid, name: item.name + ' (trimmed)', fileName: item.name + '.mp3', type: 'audio/mpeg', kind: 'audio',
    size: mp3.size, added: Date.now(), status: 'clean', orig: 'o-' + nid, clean: null, position: 0,
    duration: (s1 - s0) / a.sampleRate, peaks: pk, analysis: item.analysis, words: item.words,
    cleaned: item.cleaned, notice: item.notice, flags: item.flags, flagAck: item.flagAck, from: id,
  };
  await store.putItem(copy);
  return copy;
}
