// JustVocal — what happens to each file: check, clean, check words, save.
// Everything streams in parts of about 29 seconds, so there is no limit on length or size
// other than the free space on the device.
import * as store from './store.js';
import * as engine from './engine.js';
import { Mp3Stream, spliceRanges, gateWindows, quietGate } from './audio.js';
import { openMedia, to16k, MP3_DELAY } from './media.js';
import { replaceAudio, cutStart } from './remux.js';
import { findHits, mixHits } from './daf.js';
import { buildLines } from './captions.js';
import { summarize, windowLevels } from './analyze.js';
import { findSwears, lyricsCheck, applyBeeps } from './filters.js';

const params = new URLSearchParams(location.search);
// Word reader model. The "_timestamped" build gives each word's exact time.
export const ASR_MODEL = params.get('asr') || 'onnx-community/whisper-base_timestamped';
const ASR_LOCAL = params.has('asr');
const PART = 29; // seconds per part (Whisper reads up to 30 s at a time)
const SR = 44100;

// Phones close the whole page when it uses too much memory, so there the smaller engine settings
// are used and one AI model is loaded at a time. ?lite=1 forces it (for testing).
export const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const LITE = params.has('lite') ? Math.min(2, +params.get('lite') || 0) : isIOS || (navigator.deviceMemory || 8) <= 4 ? 1 : 0;

export const LANGS = [['auto', 'Automatic'], ['en', 'English'], ['ar', 'العربية'], ['ur', 'اردو'], ['fr', 'Français'], ['tr', 'Türkçe'], ['ms', 'Melayu'],
  ['id', 'Indonesia'], ['bn', 'বাংলা'], ['so', 'Soomaali'], ['fa', 'فارسی'], ['hi', 'हिन्दी'], ['es', 'Español'], ['de', 'Deutsch'], ['pt', 'Português'], ['ru', 'Русский'], ['sw', 'Kiswahili'], ['ha', 'Hausa'], ['om', 'Afaan Oromoo']];
// The word reader does not understand these yet: words in such files are never guessed at.
export const NO_WORDS = ['om'];
export const defaultLang = () => 'auto';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const PEAKS = 600;

export async function addFile(file) {
  const id = uid();
  const kind = (file.type || '').startsWith('video') || /\.(mp4|mov|webm|mkv|m4v|avi|flv|3gp|wmv|mpg|mpeg|ts)$/i.test(file.name) ? 'video' : 'audio';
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

// Opens the item's file. Items added by earlier versions may have a converted copy (conv): use it.
async function open(item) {
  return openMedia(await store.loadBlob(item.conv || item.orig));
}

function peakAdd(pk, duration, start, L, R) {
  const per = Math.max(1, (duration * SR) / PEAKS);
  for (let i = 0; i < L.length; i += 4) {
    const b = Math.min(PEAKS - 1, Math.floor((start * SR + i) / per));
    const v = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    if (v > pk[b]) pk[b] = v;
  }
}
const normPeaks = (pk) => { let m = 0; for (const v of pk) if (v > m) m = v; m = m || 1; return Array.from(pk, (v) => Math.round((v / m) * 1000) / 1000); };

// Collects detector results from all parts.
class TagAcc {
  constructor() { this.rows = []; this.times = []; this.hop = 2; this.win = 4; }
  add(t, offset) {
    for (let w = 0; w < t.windows; w++) { this.rows.push(t.probs.slice(w * 527, (w + 1) * 527)); this.times.push(offset + w * t.hop); }
  }
  summary() {
    const probs = new Float32Array(Math.max(1, this.rows.length) * 527);
    this.rows.forEach((r, i) => probs.set(r, i * 527));
    return summarize({ probs, windows: Math.max(1, this.rows.length), hop: this.hop, win: this.win, times: this.times });
  }
}

const dl = (on) => (m) => { if (m.type === 'download') on(m.p >= 1 ? { stage: 'Starting', p: 0 } : { stage: `Getting ready (${m.what}, first time only)`, p: m.p }); };

// Step 1: look and listen. Fast: no music removal here.
export async function check(id, on = () => {}) {
  const item = await store.getItem(id);
  on({ stage: 'Opening file', p: 0 });
  let media;
  try { media = await open(item); } catch {
    return store.patchItem(id, { status: 'error', reason: 'decode' });
  }
  const dur = media.duration;
  const pk = new Float32Array(PEAKS);
  const acc = new TagAcc();
  for await (const c of media.chunks(PART)) {
    peakAdd(pk, dur, c.start, c.left, c.right);
    const mono = await to16k(c.left, c.right);
    const t = await engine.run('tag', { audio: mono }, dl(on), [mono.buffer]);
    acc.add(t, c.start);
    on({ stage: 'Listening for music', p: Math.min(1, (c.start + c.left.length / SR) / dur) });
  }
  const sum = acc.summary();
  return store.patchItem(id, {
    duration: dur, peaks: normPeaks(pk), analysis: sum,
    status: sum.hasMusic ? 'needs' : 'clean', reason: sum.hasMusic ? 'music' : null,
    notice: { femaleSpeech: sum.femaleSpeech && !sum.isSong },
    flags: { femaleSinging: !!(sum.isSong && sum.femaleSinging) },
  });
}

async function wordsFor(mono, offset, lang, on) {
  try {
    return await engine.run('transcribe', { audio: mono, model: ASR_MODEL, local: ASR_LOCAL, lang, offset, lite: LITE }, (m) => {
      if (m.type === 'download') on(m.p >= 1 ? { stage: 'Starting the word checker', p: 0 } : { stage: 'Getting ready (Word checker, first time only)', p: m.p });
    }, [mono.buffer]);
  } catch (e) { return { error: String(e.message || e) }; }
}

// The shared streaming pass. sep: remove music where it was heard. words: read and beep.
// Each finished part is saved, so a pass that was cut off (page closed, phone locked) continues
// from the part it had reached.
async function pass(id, on, { sep = false, extra = false, words = true, lite = LITE, song = false, from = null } = {}) {
  const item = await store.getItem(id);
  // A word check on a file that is already clean reads the clean sound, never the original.
  const media = from ? await openMedia(await store.loadBlob(from, 'audio/mpeg'), { skip: MP3_DELAY }) : !sep && item.clean ? await openMedia(await store.loadBlob(item.clean, item.cleanType), { skip: MP3_DELAY }) : await open(item);
  const dur = media.duration;
  let ranges = (item.analysis && item.analysis.musicRanges) || [[0, dur]];
  const covered = ranges.reduce((s, [x, y]) => s + (Math.min(y, dur) - x), 0);
  // No instrument may remain anywhere: once music is found, the whole file goes through the remover.
  if (sep) ranges = [[0, dur + 1]];
  const beepMode = await store.getSetting('beepMode', 'beep');
  const extraWords = await store.getSetting('extraWords', []);
  const lang = await store.getSetting('lang', 'auto');
  if (NO_WORDS.includes(lang)) words = false;
  const isSongBefore = song || !!(item.analysis && item.analysis.isSong);
  const wordsAsked = words;
  // Parts saved earlier count only when they were made with the same choices.
  const job = sep ? 'k' : 'w';
  const sig = JSON.stringify([sep, extra, words, beepMode, lang, extraWords, isSongBefore, Math.round(dur * 100), from]);
  let saved = await store.loadParts(id, job).catch(() => []);
  if (saved.some((p) => p.sig !== sig)) { saved = []; await store.clearParts(id, job); }
  const last = saved[saved.length - 1];
  let keep = true;
  const mp3 = new Mp3Stream(SR, last ? { ...last.enc, pieces: saved.map((p) => p.mp3) } : null);
  const pk = last ? last.pk : new Float32Array(PEAKS);
  const acc = new TagAcc();
  let { text, beeped, wordErr, wordLevel, langs } = last ? last.w : { text: '', beeped: 0, wordErr: null, wordLevel: true, langs: {} };
  if (wordErr) words = false;
  const t0 = performance.now();
  let sepSec = 0, second = last ? last.second : 0, gated = last ? last.gated : 0;
  const beats = saved.flatMap((p) => p.beats), capWords = saved.flatMap((p) => p.cap);
  for (const p of saved) if (p.tag) acc.add(p.tag, p.start);
  const doneBefore = last ? last.end : 0;
  const CTX = Math.round(1.0 * SR);

  // Look one part ahead so the music remover always has real sound on both sides.
  const it = media.chunks(PART)[Symbol.asyncIterator]();
  const tailOf = (c) => [c.left.slice(Math.max(0, c.left.length - CTX)), c.right.slice(Math.max(0, c.right.length - CTX))];
  let cur = (await it.next()).value, prevTail = null, n0 = 0;
  try {
    for (; n0 < saved.length && cur; n0++) { prevTail = tailOf(cur); cur = (await it.next()).value; }
    while (cur) {
      const beats0 = beats.length, cap0 = capWords.length;
      let tagged = null;
      const nx = await it.next();
      const next = nx.done ? null : nx.value;
      let L = cur.left, R = cur.right;
      const a = cur.start, b = cur.start + L.length / SR;
      const hit = sep ? ranges.filter(([x, y]) => y > a && x < b) : [];
      if (hit.length) {
        const pre = prevTail ? prevTail[0].length : 0;
        const post = next ? Math.min(CTX, next.left.length) : 0;
        const n = pre + L.length + post;
        const segL = new Float32Array(n), segR = new Float32Array(n);
        if (pre) { segL.set(prevTail[0]); segR.set(prevTail[1]); }
        segL.set(L, pre); segR.set(R, pre);
        if (post) { segL.set(next.left.subarray(0, post), pre + L.length); segR.set(next.right.subarray(0, post), pre + L.length); }
        const r = await engine.run('separate', { left: segL, right: segR, extra, lite }, (m) => {
          dl(on)(m);
          if (m.type === 'progress') {
            const done = Math.min(1, (a + (b - a) * m.p) / dur);
            const el = (performance.now() - t0) / 1000;
            const now = done - doneBefore / dur; // only what was done since this start says how fast it goes
            on({ stage: 'Removing music', p: done, eta: now > 0.02 || (now > 0 && el > 30) ? (el / now) * (1 - done) : null });
          }
        }, [segL.buffer, segR.buffer]);
        const vL = r.left.subarray(pre, pre + L.length), vR = r.right.subarray(pre, pre + L.length);
        // The backing track (original minus voice) is listened to only to note where its beats fall,
        // for the optional daf version. It is never kept or played.
        {
          const bL = new Float32Array(L.length), bR = new Float32Array(L.length);
          for (let i = 0; i < L.length; i++) { bL[i] = L[i] - vL[i]; bR[i] = R[i] - vR[i]; }
          for (const h of findHits(bL, bR, a)) beats.push(h);
        }
        const local = hit.map(([x, y]) => [Math.max(0, x - a), Math.min(b - a, y - a)]);
        if (local.length === 1 && local[0][0] <= 0 && local[0][1] >= b - a) { L = new Float32Array(vL); R = new Float32Array(vR); }
        else { L = spliceRanges(L, vL, local, SR); R = spliceRanges(R, vR, local, SR); }
        sepSec += b - a;
      }
      prevTail = tailOf(cur);

      // Detector on the result (gender, music left over), and the words.
      let mono = await to16k(L, R);
      if (sep) {
        let t = await engine.run('tag', { audio: new Float32Array(mono) }, dl(on), []);
        let lv = windowLevels(t.probs, t.windows);
        // Instrument still heard under the voice: run the remover a second time on this part.
        if (lv.some((l) => l.inst >= 0.15 && l.voice >= 0.12)) {
          const r2 = await engine.run('separate', { left: new Float32Array(L), right: new Float32Array(R), extra: true, lite }, dl(on), []);
          L = r2.left; R = r2.right; second += b - a;
          mono = await to16k(L, R);
          t = await engine.run('tag', { audio: new Float32Array(mono) }, dl(on), []);
          lv = windowLevels(t.probs, t.windows);
        }
        // Mute stretches with no voice (intros, breaks, fade-out tails), then fade very quiet bleed between words.
        gated += gateWindows([L, R], SR, lv, { win: t.win, hop: t.hop });
        quietGate([L, R], SR);
        mono = await to16k(L, R);
        tagged = await engine.run('tag', { audio: new Float32Array(mono) }, dl(on), []);
        acc.add(tagged, a);
      }
      const monoW = words ? new Float32Array(mono) : null;
      if (words) {
        on({ stage: 'Checking words', p: Math.min(1, b / dur) });
        const w = await wordsFor(monoW, a, lang, on);
        if (w.error) { wordErr = w.error; words = false; }
        else {
          text += (text ? ' ' : '') + w.text;
          if (!w.wordLevel) wordLevel = false;
          if (w.lang) langs[w.lang] = (langs[w.lang] || 0) + 1;
          const abs = findSwears(w.chunks, extraWords, { song: isSongBefore });
          // Words for captions; beeped words are shown as dots.
          for (const c of w.chunks) {
            const masked = abs.some((h) => c.start < h.end - 0.01 && c.end > h.start + 0.01);
            capWords.push({ s: c.start, e: c.end, text: masked ? '•••' : c.text });
          }
          const hits = abs.map((h) => ({ start: h.start - a, end: h.end - a, text: h.text }));
          if (hits.length) { applyBeeps([L, R], SR, hits, beepMode); beeped += hits.length; }
        }
      }
      peakAdd(pk, dur, a, L, R);
      const piece = await mp3.push(L, R);
      if (keep) {
        try {
          await store.savePart(id, job, n0, {
            sig, start: a, end: b, mp3: piece, enc: mp3.state(), pk, second, gated, tag: tagged,
            beats: beats.slice(beats0), cap: capWords.slice(cap0), w: { text, beeped, wordErr, wordLevel, langs },
          });
        } catch { keep = false; /* no room for the safety copy: go on without it */ }
      }
      n0++;
      on({ stage: sep ? 'Removing music' : 'Checking words', p: Math.min(1, b / dur) });
      cur = next;
    }
    on({ stage: 'Saving', p: 1 });
    const blob = await mp3.end();
    const sum = sep ? acc.summary() : null;
    const isSong = isSongBefore || !!(sum && sum.isSong);
    const lc = text ? lyricsCheck(text, isSong) : { blocked: false, topics: {}, score: 0 };
    const wordsInfo = wordErr
      ? { checked: false, error: wordErr }
      : NO_WORDS.includes(lang) ? { checked: false, error: 'language' }
      : wordsAsked || text ? { checked: true, wordLevel, beeped, topics: lc.topics, score: lc.score, langs, text: text.slice(0, 4000) } : item.words || null;
    return { blob, sum, lc, wordsInfo, isSong, second, gated, beats: packBeats(beats), captions: capWords.length ? buildLines(capWords) : null, speed: sepSec ? sepSec / ((performance.now() - t0) / 1000) : null, duration: dur, peaks: normPeaks(pk) };
  } catch (e) {
    mp3.abort();
    throw e;
  }
}

// Step 2: remove music (only where music was heard), then check the voice and words.
// resume: the page was closed in the middle; keep the finished voice if there is one.
export async function clean(id, on = () => {}, { extra = false, resume = false } = {}) {
  const item = await store.getItem(id);
  const crashes = item.crashes || 0;
  const lite = Math.min(2, LITE + crashes);
  const half = resume ? item.half : null;
  if (!resume) await store.clearParts(id);
  await store.patchItem(id, { status: 'cleaning', runExtra: extra, half: half || null });
  try {
    const r = lite ? await cleanInSteps(id, on, { extra, lite, half }) : await pass(id, on, { sep: true, extra });
    if (r.lc.blocked) {
      await store.patchItem(id, { status: 'blocked', reason: 'lyrics', words: r.wordsInfo, half: null, crashes: 0 });
      await forget(id);
      return { blocked: true };
    }
    // A woman singing is not blocked: the listener sees a gentle reminder and chooses.
    const femaleSinging = !!(r.isSong && r.sum && r.sum.femaleSinging && item.voiceOverride !== 'not-female');
    const key = 'c-' + id;
    await store.saveBlob(key, r.blob);
    const residual = !!(r.sum && r.sum.musicFrac > 0.05);
    if (lite) await engine.release();
    // Videos: the picture is copied untouched and only the sound is replaced.
    let cv = {};
    if (item.kind === 'video') {
      try {
        on({ stage: 'Putting the clean sound into the video', p: 0 });
        const src = await store.loadBlob(item.orig, item.type);
        const v = await replaceAudio(src, r.blob, (p) => on({ stage: 'Putting the clean sound into the video', p }));
        await store.saveBlob('cv-' + id, v.blob);
        cv = { cleanVideo: 'cv-' + id, cleanVideoType: v.type, cleanVideoExt: v.ext, cleanVideoErr: null };
      } catch (e) { cv = { cleanVideo: null, cleanVideoErr: String(e.message || e) }; }
    }
    const it = await store.patchItem(id, {
      status: 'clean', reason: null, clean: key, cleanType: 'audio/mpeg', cleaned: true,
      peaks: r.peaks, analysisAfter: r.sum, residual, extra, words: r.wordsInfo, secondPass: r.second, gatedSec: r.gated, beats: r.beats, daf: null, dafVideo: null, captions: r.captions, ...cv,
      speed: r.speed ? Math.round(r.speed * 100) / 100 : null,
      notice: { femaleSpeech: !!(r.sum && r.sum.femaleSpeech && !r.isSong) },
      flags: { femaleSinging }, flagAck: false, error: null, half: null, crashes: 0,
    });
    await forget(id);
    return { item: it, residual };
  } catch (e) {
    await store.patchItem(id, { status: 'needs', error: String(e.message || e), half: null });
    await forget(id);
    throw e;
  }
}
// Removes the safety copies once a file is finished.
async function forget(id) { await store.clearParts(id); await store.deleteBlob('h-' + id); }

// Phones: first the music, then the words, never both models in memory together.
// The clean voice is saved in between, so nothing is lost if the page is closed during the word check.
async function cleanInSteps(id, on, { extra, lite, half }) {
  const key = 'h-' + id;
  let r;
  if (half) r = { ...half, blob: await store.loadBlob(key, 'audio/mpeg') };
  else {
    r = await pass(id, on, { sep: true, extra, words: false, lite });
    await store.saveBlob(key, r.blob);
    const { blob, ...rest } = r;
    await store.patchItem(id, { half: rest, crashes: 0, seen: null });
    await store.clearParts(id, 'k');
  }
  // Closed twice in the word check without getting any further: too much for this phone, finish without it.
  const skip = half && ((await store.getItem(id)).crashes || 0) > 1;
  if (skip) r.wordsInfo = { checked: false, error: 'memory' };
  else {
    await engine.release();
    const w = await pass(id, on, { words: true, song: r.isSong, from: key });
    r = { ...r, lc: w.lc, wordsInfo: w.wordsInfo, captions: w.captions, ...(w.wordsInfo && w.wordsInfo.beeped ? { blob: w.blob, peaks: w.peaks } : {}) };
  }
  return r;
}

// Word check for files that had no music (lectures, nasheeds). Runs in the background.
export async function checkWords(id, on = () => {}) {
  if (LITE) await engine.release();
  const item = await store.getItem(id);
  // If the phone keeps closing the page here without getting further, stop trying by itself.
  const n = await store.countParts(id), tries = item.wordTries && item.wordTries.n === n ? item.wordTries.t + 1 : 1;
  if (tries > 2) {
    await forget(id);
    return store.patchItem(id, { wordTries: null, words: { checked: false, error: 'memory' } });
  }
  await store.patchItem(id, { wordTries: { n, t: tries } });
  try { return await readWords(item, on); } finally { await store.patchItem(id, { wordTries: null }); await forget(id); }
}
async function readWords(item, on) {
  const id = item.id;
  const r = await pass(id, on, { sep: false, words: true });
  if (r.lc.blocked) return store.patchItem(id, { status: 'blocked', reason: 'lyrics', words: r.wordsInfo });
  if (!r.wordsInfo || !r.wordsInfo.beeped) return store.patchItem(id, { words: r.wordsInfo, captions: r.captions || item.captions || null });
  const key = 'c-' + id;
  await store.saveBlob(key, r.blob);
  let cv = {};
  if (item.kind === 'video') {
    try {
      const v = await replaceAudio(await store.loadBlob(item.orig, item.type), r.blob, (p) => on({ stage: 'Putting the clean sound into the video', p }));
      await store.saveBlob('cv-' + id, v.blob);
      cv = { cleanVideo: 'cv-' + id, cleanVideoType: v.type, cleanVideoExt: v.ext, cleanVideoErr: null };
    } catch (e) { cv = { cleanVideoErr: String(e.message || e) }; }
  }
  return store.patchItem(id, { clean: key, cleanType: 'audio/mpeg', words: r.wordsInfo, captions: r.captions, peaks: r.peaks || item.peaks, ...cv });
}

// MP3 of any item (streaming), for "Download as MP3".
export async function toMp3(id, on = () => {}) {
  const item = await store.getItem(id);
  if (item.clean) return store.loadBlob(item.clean, 'audio/mpeg');
  const media = await open(item);
  const mp3 = new Mp3Stream(SR);
  for await (const c of media.chunks(PART)) { await mp3.push(c.left, c.right); on({ stage: 'Converting to MP3', p: (c.start + c.left.length / SR) / media.duration }); }
  return mp3.end();
}

// Trim: saves the chosen part as a new library item. Videos stay videos, and their picture is copied untouched.
export async function trim(id, startSec, endSec, on = () => {}) {
  const item = await store.getItem(id);
  const video = item.kind === 'video' && (item.cleanVideo || !item.clean) ? await store.loadBlob(item.cleanVideo || item.orig, item.cleanVideo ? item.cleanVideoType : item.type) : null;
  if (video) startSec = await cutStart(video, startSec);
  const blob = await store.loadBlob(item.clean || item.conv || item.orig);
  const media = await openMedia(blob, { skip: item.clean ? MP3_DELAY : 0 });
  const mp3 = new Mp3Stream(SR);
  const fade = Math.round(0.01 * SR);
  const total = Math.round((endSec - startSec) * SR);
  const pk = new Float32Array(PEAKS);
  let written = 0;
  for await (const c of media.chunks(PART)) {
    const a = c.start, b = a + c.left.length / SR;
    if (b <= startSec) continue;
    if (a >= endSec) break;
    const s0 = Math.max(0, Math.round((startSec - a) * SR)), s1 = Math.min(c.left.length, Math.round((endSec - a) * SR));
    const L = c.left.slice(s0, s1), R = c.right.slice(s0, s1);
    for (let i = 0; i < L.length; i++) {
      const g = written + i, k = Math.min(1, g / fade, (total - 1 - g) / fade);
      if (k < 1) { L[i] *= Math.max(0, k); R[i] *= Math.max(0, k); }
    }
    peakAdd(pk, endSec - startSec, written / SR, L, R);
    written += L.length;
    await mp3.push(L, R);
    on({ stage: 'Saving', p: written / total });
  }
  const out = await mp3.end();
  const nid = uid();
  const v = video && await replaceAudio(video, out, (p) => on({ stage: 'Saving', p }), { start: startSec, end: endSec });
  await store.saveBlob('o-' + nid, v ? v.blob : out);
  // Captions of the chosen part, moved to its new start.
  const at = (x) => Math.round((x - startSec) * 100) / 100;
  const captions = (item.captions || []).filter((l) => l.e > startSec && l.s < endSec)
    .map((l) => ({ s: Math.max(0, at(l.s)), e: at(Math.min(l.e, endSec)), w: l.w.filter(([s, e]) => e > startSec && s < endSec).map(([s, e, x]) => [Math.max(0, at(s)), at(Math.min(e, endSec)), x]) }))
    .filter((l) => l.w.length);
  const copy = {
    id: nid, name: item.name + ' (trimmed)', fileName: item.name + (v ? '.' + v.ext : '.mp3'), type: v ? v.type : 'audio/mpeg', kind: v ? 'video' : 'audio',
    size: v ? v.blob.size : out.size, added: Date.now(), status: 'clean', orig: 'o-' + nid, clean: null, position: 0,
    duration: written / SR, peaks: normPeaks(pk), captions: captions.length ? captions : null, analysis: item.analysis, words: item.words,
    cleaned: item.cleaned, notice: item.notice, flags: item.flags, flagAck: item.flagAck, from: id,
  };
  await store.putItem(copy);
  return copy;
}

// Beats are stored compactly: times, kind (0 dum, 1 tak) and strength.
function packBeats(b) {
  const t = new Float32Array(b.length), k = new Uint8Array(b.length), v = new Uint8Array(b.length);
  b.forEach((h, i) => { t[i] = h.t; k[i] = h.k === 'tak' ? 1 : 0; v[i] = Math.round(h.v * 100); });
  return { t: Array.from(t, (x) => Math.round(x * 1000) / 1000), k: Array.from(k), v: Array.from(v), n: b.length };
}
function unpackBeats(p) {
  const out = [];
  for (let i = 0; i < (p ? p.n : 0); i++) out.push({ t: p.t[i], k: p.k[i] ? 'tak' : 'dum', v: p.v[i] / 100 });
  return out;
}

// Optional daf version: the clean voice plus a plain daf on the song's own beats.
export async function makeDaf(id, on = () => {}) {
  const item = await store.getItem(id);
  const hits = unpackBeats(item.beats);
  if (!hits.length) return { none: true };
  const media = await openMedia(await store.loadBlob(item.clean, item.cleanType), { skip: MP3_DELAY });
  const mp3 = new Mp3Stream(SR);
  try {
    for await (const c of media.chunks(PART)) {
      mixHits(c.left, c.right, c.start, hits, 0.32);
      await mp3.push(c.left, c.right);
      on({ stage: 'Adding the daf', p: Math.min(1, (c.start + c.left.length / SR) / media.duration) });
    }
    const blob = await mp3.end();
    await store.saveBlob('d-' + id, blob);
    let dafVideo = null;
    if (item.cleanVideo) {
      const v = await replaceAudio(await store.loadBlob(item.cleanVideo, item.cleanVideoType), blob, (p) => on({ stage: 'Adding the daf', p }));
      dafVideo = 'dv-' + id;
      await store.saveBlob(dafVideo, v.blob);
    }
    return { item: await store.patchItem(id, { daf: 'd-' + id, dafVideo }) };
  } catch (e) { mp3.abort(); throw e; }
}
