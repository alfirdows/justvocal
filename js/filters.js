// JustVocal — word filters (all on the device).
// 1) Swear words get a soft beep (or silence).
// 2) Songs whose lyrics are clearly about zina, violence, drugs/alcohol or mocking
//    religion are blocked. This check runs only on songs, never on lectures,
//    because a lecture may name a sin in order to warn against it.

// Stems: a word matches if it starts with the stem (marked *) or equals it.
const SWEAR = [
  // English
  'fuck*', 'motherfuck*', 'shit', 'shits', 'shitty', 'bullshit', 'bitch*', 'bastard*', 'asshole*', 'arsehole*',
  'dick', 'dicks', 'dickhead*', 'cunt*', 'pussy', 'pussies', 'cock', 'cocks', 'cocksuck*', 'whore*', 'slut*',
  'damn', 'damned', 'goddamn*', 'wanker*', 'twat*', 'prick', 'pricks', 'bollocks', 'jackass', 'dumbass',
  'nigga*', 'nigger*', 'faggot*', 'fag', 'retard', 'retarded', 'hoe', 'hoes', 'piss', 'pissed',
  // French
  'putain', 'merde', 'connard*', 'connasse', 'salope*', 'enculé*', 'encule*', 'pute', 'putes', 'nique', 'niquer',
  // Urdu / Hindi (romanised)
  'chutiya*', 'madarchod*', 'behenchod*', 'bhenchod*', 'bhosdi*', 'gandu', 'harami', 'kutta', 'kutti', 'randi',
  // Arabic (script and romanised)
  'كس', 'كسمك', 'شرموط*', 'منيوك*', 'قحب*', 'زب', 'خول', 'عرص*', 'متناك*', 'sharmouta', 'sharmoota', 'kuss', 'manyak', 'ayre', 'ayri',
];

const TOPICS = {
  zina: ['sex', 'sexy', 'naked', 'nude', 'strip', 'stripper', 'brothel*', 'orgasm*', 'horny', 'seduc*', 'lust*', 'booty',
    'fornicat*', 'adulter*', 'one night stand', 'take it off', 'in my bed', 'make love', 'making love', 'body on me',
    'زنا', 'سكس', 'عاهر*'],
  violence: ['kill*', 'murder*', 'shoot*', 'gun', 'guns', 'glock*', 'stab*', 'blood', 'bloody', 'bullet*', 'slaughter*', 'pull the trigger'],
  drugs: ['weed', 'cocaine', 'coke', 'heroin', 'molly', 'ecstasy', 'xanax', 'lean', 'high', 'stoned', 'blunt', 'joint',
    'drunk', 'liquor', 'whiskey', 'vodka', 'tequila', 'champagne', 'wine', 'beer', 'shots', 'خمر', 'سكران', 'مخدر*'],
  mocking: ['god is dead', 'hell yeah', 'devil', 'satan', 'lucifer', 'blasphem*'],
};

// Arabic: remove tashkeel and unify alef/ya/ta marbuta forms.
function norm(s) {
  return s.toLowerCase()
    .normalize('NFKC')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/'/g, '')
    .trim();
}

function matcher(list) {
  const single = [], phrases = [];
  for (const w of list) {
    const n = norm(w.replace('*', ''));
    const item = { n, prefix: w.endsWith('*') };
    (n.includes(' ') ? phrases : single).push(item);
  }
  return {
    word: (tok) => single.some((m) => (m.prefix ? tok.startsWith(m.n) : tok === m.n)),
    phrases: (text) => phrases.reduce((c, m) => c + (text.split(m.n).length - 1), 0),
  };
}

const swearM = matcher(SWEAR);
const topicM = Object.fromEntries(Object.entries(TOPICS).map(([k, v]) => [k, matcher(v)]));

// chunks: [{text, start, end}] from the word reader.
export function findSwears(chunks, extra = []) {
  const extraSet = new Set(extra.map(norm));
  const hits = [];
  for (const c of chunks) {
    const toks = norm(c.text).split(/\s+/).filter(Boolean);
    if (toks.some((t) => swearM.word(t) || extraSet.has(t))) hits.push({ start: c.start, end: c.end, text: c.text.trim() });
  }
  return hits;
}

// Returns { blocked, score, topics: {zina: n, ...}, examples }.
export function lyricsCheck(text, isSong) {
  const t = ' ' + norm(text) + ' ';
  const toks = t.split(/\s+/).filter(Boolean);
  const topics = {};
  let score = 0;
  for (const [k, m] of Object.entries(topicM)) {
    let n = m.phrases(t);
    for (const tok of toks) if (m.word(tok)) n++;
    topics[k] = n;
    score += k === 'zina' ? n * 1.5 : n;
  }
  const swears = toks.filter((x) => swearM.word(x)).length;
  score += swears * 0.5;
  // Scale with length: a long song needs more hits than a short one.
  const limit = Math.max(3, toks.length / 60);
  return { blocked: !!isSong && score >= limit, score, limit, topics, swears };
}

// Writes a soft beep (1 kHz, about -24 dB, 15 ms fades) or silence over each range.
export function applyBeeps(channels, sampleRate, ranges, mode = 'beep') {
  const amp = 10 ** (-24 / 20);
  const fade = Math.round(0.015 * sampleRate);
  for (const r of ranges) {
    const a = Math.max(0, Math.floor((r.start - 0.04) * sampleRate));
    const b = Math.min(channels[0].length, Math.ceil((r.end + 0.04) * sampleRate));
    const len = b - a;
    if (len <= 0) continue;
    for (const ch of channels) {
      for (let i = 0; i < len; i++) {
        const env = Math.min(1, i / fade, (len - 1 - i) / fade);
        // Duck the voice under the beep, smoothly at both edges.
        const keep = 1 - env;
        const tone = mode === 'beep' ? amp * env * Math.sin((2 * Math.PI * 1000 * i) / sampleRate) : 0;
        ch[a + i] = ch[a + i] * keep + tone;
      }
    }
  }
}
