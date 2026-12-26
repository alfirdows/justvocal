// JustVocal — turns the sound detector's scores into simple decisions.
// Class numbers are from the AudioSet list (527 classes) used by the CED model.

const C = {
  speech: 0, maleSpeech: 1, femaleSpeech: 2, childSpeech: 3,
  singing: 27, choir: 28, chant: 30, rapping: 36, humming: 37,
  maleSinging: 32, femaleSinging: 33, childSinging: 34, synthSinging: 35,
  music: 137, vocalMusic: 254, acapella: 255, beatbox: 218,
};
const NC = 527;
// Musical instruments (138..215) plus music styles that always contain instruments.
const INSTRUMENTS = [];
for (let i = 138; i <= 215; i++) INSTRUMENTS.push(i);
const GENRES = [];
for (let i = 216; i <= 282; i++) if (i !== C.vocalMusic && i !== C.acapella) GENRES.push(i);

const maxOf = (row, list) => { let m = 0; for (const i of list) if (row[i] > m) m = row[i]; return m; };

// probs: Float32Array (windows x 527). Returns a summary used by the app.
export function summarize({ probs, windows, hop, win, times }) {
  const tAt = (i) => (times ? times[i] : i * hop);
  const rows = [];
  for (let w = 0; w < windows; w++) rows.push(probs.subarray(w * NC, (w + 1) * NC));
  const musicWin = [], singWin = [], speechWin = [];
  let fSing = 0, mSing = 0, cSing = 0, fSpeech = 0, mSpeech = 0, singN = 0, speechN = 0;
  for (const r of rows) {
    const inst = Math.max(maxOf(r, INSTRUMENTS), r[C.beatbox]);
    const genre = maxOf(r, GENRES);
    const vocalOnly = Math.max(r[C.acapella], r[C.vocalMusic] * 0.8);
    // A window counts as music when an instrument (or beatbox) is heard,
    // or the "Music" score is high and it does not look like voice-only singing.
    const isMusic = inst >= 0.2 || (r[C.music] >= 0.5 && vocalOnly < 0.3) || (genre >= 0.35 && vocalOnly < 0.3);
    const sing = Math.max(r[C.singing], r[C.choir], r[C.chant], r[C.rapping], r[C.maleSinging], r[C.femaleSinging], r[C.childSinging], r[C.acapella]);
    const isSing = sing >= 0.25;
    const isSpeech = !isSing && r[C.speech] >= 0.3;
    musicWin.push(isMusic ? Math.max(inst, r[C.music]) : 0);
    singWin.push(isSing ? 1 : 0);
    speechWin.push(isSpeech ? 1 : 0);
    if (isSing) { singN++; fSing += r[C.femaleSinging]; mSing += r[C.maleSinging]; cSing += r[C.childSinging]; }
    if (isSpeech) { speechN++; fSpeech += r[C.femaleSpeech]; mSpeech += r[C.maleSpeech]; }
  }
  const nMusic = musicWin.filter((v) => v > 0).length;
  // Time ranges (seconds) that contain music, with 2 s margins, merged.
  const ranges = [];
  musicWin.forEach((v, i) => {
    if (!v) return;
    const a = Math.max(0, tAt(i) - 2), b = tAt(i) + win + 2;
    const last = ranges[ranges.length - 1];
    if (last && a <= last[1] + 4) last[1] = Math.max(last[1], b);
    else ranges.push([a, b]);
  });
  const singFrac = singN / windows;
  const speechFrac = speechN / windows;
  const femaleSinging = singN >= 2 && fSing / singN >= 0.2 && fSing > mSing * 1.25 && fSing > cSing;
  const femaleSpeech = speechN >= 2 && fSpeech / speechN >= 0.2 && fSpeech > mSpeech * 1.25;
  return {
    hasMusic: nMusic >= 1,
    musicFrac: nMusic / windows,
    musicRanges: ranges,
    singFrac, speechFrac,
    isSong: singFrac >= 0.3,
    femaleSinging, femaleSpeech,
    scores: {
      femaleSinging: singN ? fSing / singN : 0, maleSinging: singN ? mSing / singN : 0,
      femaleSpeech: speechN ? fSpeech / speechN : 0, maleSpeech: speechN ? mSpeech / speechN : 0,
    },
  };
}

// Per-window levels used by the voice gate: how much voice, instrument and "music" each window has.
const VOICE = [0, 1, 2, 3, 4, 5, C.singing, C.choir, C.chant, C.rapping, C.humming, C.maleSinging, C.femaleSinging, C.childSinging, C.acapella];
export function windowLevels(probs, windows) {
  const out = [];
  for (let w = 0; w < windows; w++) {
    const r = probs.subarray(w * NC, (w + 1) * NC);
    out.push({ voice: maxOf(r, VOICE), inst: Math.max(maxOf(r, INSTRUMENTS), r[C.beatbox]), music: Math.max(r[C.music], maxOf(r, GENRES)) });
  }
  return out;
}
