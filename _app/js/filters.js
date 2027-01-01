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
  // Spanish / Portuguese
  'puta', 'putas', 'puto', 'putos', 'mierda', 'joder', 'coño', 'cabrón*', 'pendej*', 'gilipollas', 'chinga*', 'carajo', 'hijo de puta',
  'caralho', 'porra', 'merda', 'foder', 'fodase', 'foda-se', 'filho da puta', 'buceta', 'cacete', 'arrombad*',
  // German
  'scheiße', 'scheisse', 'scheiß*', 'ficken', 'fick*', 'arschloch*', 'hurensohn*', 'fotze', 'wichser', 'schlampe', 'hure',
  // Russian
  'блять', 'бля', 'блядь', 'сука', 'суки', 'хуй*', 'пизд*', 'ебать', 'ебал*', 'еба*', 'мудак*', 'нахуй', 'пиздец', 'гандон',
  // Turkish
  'siktir*', 'sikerim', 'amk', 'amına', 'orospu*', 'piç', 'yarrak', 'göt', 'pezevenk*', 'kahpe',
  // Indonesian / Malay
  'bangsat', 'kontol', 'memek', 'ngentot', 'bajingan', 'pukimak', 'puki', 
  // Persian
  'کیر', 'کس کش', 'جنده*', 'کونی', 'حرومزاده', 'گاییدم',
  // Hindi / Bengali (script)
  'चूतिया*', 'मादरचोद*', 'बहनचोद*', 'भेनचोद*', 'भोसड़ी*', 'गांडू', 'हरामी', 'रंडी', 'साला',
  'চুদ*', 'মাগী', 'খানকি*', 'শালা', 'হারামি', 'বাল', 'কুত্তা',
  // Swahili / Somali / Hausa
  'msenge', 'mkundu', 'shoga', 'wasmo', 'dhilo', 'naaya', 'gaangaan', 'ɗan iska', 'dan iska', 'karuwa', 'shege',
  // Arabic (script and romanised)
  'كس', 'كسمك', 'شرموط*', 'شرموت*', 'شراميط', 'منيوك*', 'قحب*', 'زب', 'خول', 'عرص', 'عرصات', 'معرص*', 'متناك*', 'sharmouta', 'sharmoota', 'kuss', 'manyak', 'ayre', 'ayri',
];

// Extra words beeped in SONGS only (lectures often name these things to warn against them,
// so lectures only get the swear list). Single words and short phrases.
const SONG_BEEP = [
  // shirk, blasphemy, the occult
  'illuminati', 'baphomet', 'lucifer*', 'hail satan', '666', 'devil worship*',
  'sold my soul', 'sell my soul', 'my soul to the devil', 'god is dead', 'i am god', "i'm god", 'im god', 'i am a god',
  'goddess', 'idol', 'idols', 'witch*', 'witchcraft', 'spell', 'spells',
  'voodoo', 'hex', 'tarot', 'horoscope', 'zodiac', 'astrology', 'karma', 'reincarnat*', 'jesus christ', 'holy shit', 'god damn',
  'son of god', 'trinity', 'heaven is a place', 'third eye', 'all seeing eye', 'pentagram',
  // zina and indecency
  'sex', 'sexy', 'naked', 'nude', 'stripper*', 'brothel*', 'orgasm*', 'horny', 'seduc*', 'lust*', 'booty', 'twerk*',
  'make love', 'making love', 'in my bed', 'take it off', 'one night stand', 'kiss me', 'kissing', 'girlfriend', 'boyfriend', 'side chick', 'thot*',
  // intoxicants and gambling
  'weed', 'cocaine', 'heroin', 'molly', 'ecstasy', 'xanax', 'percocet*', 'lsd', 'stoned', 'blunt*', 'drunk', 'tipsy', 'hangover',
  'liquor', 'whiskey', 'vodka', 'tequila', 'champagne', 'wine', 'beer', 'rum', 'henny', 'hennessy', 'casino', 'gamble', 'gambling', 'lottery',
  // violence
  'kill*', 'murder*', 'glock*', 'shoot him', 'shoot them', 'pull the trigger', 'slaughter*',
  // Other languages: intoxicants, zina, occult (songs only)
  'alcohol', 'borracho', 'borracha', 'cerveza', 'droga*', 'sexo', 'brujería',
  'cerveja', 'bêbado', 'bêbada', 'vinho', 'feitiço',
  'bier', 'betrunken', 'wodka', 'drogen',
  'водка', 'пиво', 'пьяный', 'пьяная', 'наркотик*', 'секс',
  'içki', 'rakı', 'sarhoş', 'şarap', 'bira', 'uyuşturucu', 'büyü',
  'mabuk', 'arak', 'narkoba', 'ganja', 'seks', 'sihir', 'judi',
  'مست', 'مستی', 'ودکا', 'سکس', 'جادو',
  'शराब', 'नशा', 'दारू', 'जादू', 'জাদু', 'মদ', 'নেশা',
  'pombe', 'bangi', 'ngono', 'uchawi', 'khamri', 'barasada', 'qamaar', 'sixir', 'giya', 'barasa', 'sihiri',
  // Arabic
  'زنا', 'سكس', 'عاهر*', 'خمر', 'خمره', 'نبيذ', 'ويسكي', 'سكران', 'سكرانه', 'مخدر*', 'حشيش', 'بوسني', 'بوسه', 'عشيقتي', 'عشيقي',
  'ماسوني*', 'الماسونيه', 'قمار', 'كازينو', 'برجك',
];

// Songs only, and only while the song does not speak of Allah. "I worship you" to a person is shirk, but in a
// nasheed it is said to Allah; a nasheed may also name Shaytan to warn against him.
const SONG_CONTEXT = [
  'you are my god', 'my religion', 'worship you', 'i worship', 'pray to you', 'oh my god', 'omg',
  'satan*', 'antichrist', 'devil', 'diablo', 'diabo', 'teufel', 'дьявол', 'şeytan', 'setan', 'syaitan', 'شیطان', 'शैतान', 'শয়তান', 'shetani', 'shaiɗan',
  'معبودي', 'اعبدك', 'ساحر*', 'شيطان*', 'ابليس', 'ابراج', 'شراب',
];
const ALLAH = ['allah', 'allahu', 'allahumma', 'allahım', 'alá', 'аллах*', 'rabb', 'rabbi', 'rabbana', 'rabbim', 'rahman', 'ar rahman', 'mola', 'mungu', 'waaqa', 'ubangiji', 'eebbe', 'ilaahay', 'ya rab',
  'my lord', 'our lord', 'bismillah', 'subhanallah', 'alhamdulillah', 'الله', 'لله', 'بالله', 'اللهم', 'رب', 'ربي', 'ربنا', 'ربك', 'ربه', 'رباه', 'الرحمن', 'رحمن', 'مولاي', 'خالقي', 'الاهي', 'الهي', 'الہی', 'خدا', 'خدایا', 'رسول', 'अल्लाह*', 'रब', 'मौला', 'আল্লাহ*', 'রব'];

const TOPICS = {
  zina: ['sex', 'sexy', 'naked', 'nude', 'stripper*', 'brothel*', 'orgasm*', 'horny', 'seduc*', 'lust*', 'booty',
    'fornicat*', 'adulter*', 'one night stand', 'take it off', 'in my bed', 'make love', 'making love', 'body on me',
    'زنا', 'سكس', 'عاهر*'],
  violence: ['kill*', 'murder*', 'shoot him', 'shoot them', 'gun', 'guns', 'glock*', 'stab*', 'bullet*', 'slaughter*', 'pull the trigger'],
  drugs: ['weed', 'cocaine', 'heroin', 'molly', 'ecstasy', 'xanax', 'stoned', 'blunt',
    'drunk', 'liquor', 'whiskey', 'vodka', 'tequila', 'champagne', 'wine', 'beer', 'خمر', 'سكران', 'مخدر*'],
  mocking: ['god is dead', 'hail satan', 'lucifer', 'blasphem*'],
};

// Arabic: remove tashkeel and unify alef/ya/ta marbuta forms.
function norm(s) {
  return s.toLowerCase()
    .normalize('NFKC')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ی/g, 'ي') // Persian/Urdu kaf stays apart: Urdu کس ("who") is not the Arabic swear word
    .replace(/[^\p{L}\p{M}\p{N}' ]+/gu, ' ')
    .replace(/'/g, '')
    .trim();
}

const sameKaf = (s) => s.replace(/ک/g, 'ك');

// Arabic words often carry joined prefixes (ال، و، ب، ف، ل): also test without them.
const NOT_JOINED = new Set(['وزنا']); // "weight", not "and" + zina
const AR_PREFIX = /^(وال|فال|بال|كال|لل|ال|و|ف|ب|ل)(?=[\u0621-\u064A]{2,})/;
function variants(t) {
  const out = [t];
  if (NOT_JOINED.has(t)) return out;
  let x = t;
  for (let i = 0; i < 2 && AR_PREFIX.test(x); i++) { x = x.replace(AR_PREFIX, ''); out.push(x); }
  return out;
}

function matcher(list) {
  const single = [], phrases = [];
  for (const w of list) {
    const n = norm(w.replace('*', ''));
    const item = { n, prefix: w.endsWith('*') };
    (n.includes(' ') ? phrases : single).push(item);
  }
  return {
    phraseList: phrases.map((m) => m.n),
    word: (tok) => variants(tok).some((t) => single.some((m) => (m.prefix ? t.startsWith(m.n) : t === m.n))),
    phrases: (text) => phrases.reduce((c, m) => c + (` ${text} `.split(` ${m.n} `).length - 1), 0),
  };
}

const swearM = matcher(SWEAR);
const songM = matcher(SONG_BEEP);
const contextM = matcher(SONG_CONTEXT);
const allahM = matcher(ALLAH);
const topicM = Object.fromEntries(Object.entries(TOPICS).map(([k, v]) => [k, matcher(v)]));

// chunks: [{text, start, end}] from the word reader (one word each when word timing works).
// song = true also beeps un-Islamic words (shirk, occult, zina, intoxicants, violence).
export function findSwears(chunks, extra = [], { song = false } = {}) {
  const extraSet = new Set(extra.map((w) => sameKaf(norm(w))));
  const toks = chunks.map((c) => norm(c.text));
  const hit = new Array(chunks.length).fill(false);
  const lists = [swearM];
  if (song) {
    lists.push(songM);
    const all = toks.join(' ').split(/\s+/).filter(Boolean);
    const aboutAllah = all.some((w) => allahM.word(w)) || allahM.phrases(' ' + all.join(' ') + ' ') > 0;
    if (!aboutAllah) lists.push(contextM);
  }
  toks.forEach((t, i) => {
    const words = t.split(/\s+/).filter(Boolean);
    if (words.some((w) => extraSet.has(sameKaf(w)) || lists.some((m) => m.word(w)))) hit[i] = true;
  });
  // Phrases that span several word chunks (for example "sold my soul").
  for (const m of lists) {
    for (const ph of m.phraseList) {
      const n = ph.split(' ').length;
      for (let i = 0; i + n <= toks.length; i++) {
        if (toks.slice(i, i + n).join(' ') === ph) for (let k = i; k < i + n; k++) hit[k] = true;
      }
    }
  }
  const hits = [];
  hit.forEach((h, i) => {
    if (!h) return;
    const c = chunks[i], last = hits[hits.length - 1];
    if (last && c.start - last.end < 0.15) { last.end = c.end; last.text += ' ' + c.text.trim(); }
    else hits.push({ start: c.start, end: c.end, text: c.text.trim() });
  });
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
