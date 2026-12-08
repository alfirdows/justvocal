// JustVocal — notices with their evidence. Qur'an links go to Quran.com,
// hadith links to sunnah.com (only sahih or hasan narrations, checked on the site).

const q = (ref, label) => `<a href="https://quran.com/${ref}" target="_blank" rel="noopener">${label}</a>`;
const h = (ref, label) => `<a href="https://sunnah.com/${ref}" target="_blank" rel="noopener">${label}</a>`;

export const NOTICES = {
  music: {
    title: 'This file has music',
    body: 'It is locked until the music is removed. Tap <b>Clean</b> and JustVocal keeps only the voice.',
    ev: `The Prophet ﷺ warned of people who would make zina, silk, alcohol and musical instruments lawful (${h('bukhari:5590', 'Sahih al-Bukhari 5590')}). Allah mentions the one who buys “the amusement of speech” to mislead from His way (${q('31/6', 'Quran 31:6')}), which Ibn Mas'ud explained as singing (${q('31:6/tafsirs/en-tafisr-ibn-kathir', 'Tafsir Ibn Kathir')}).`,
  },
  lyrics: {
    title: 'Blocked: the words are not suitable',
    body: 'The lyrics are clearly about things Allah forbade (such as zina, violence, intoxicants or mocking religion), so this file cannot be played or saved here.',
    ev: `“And do not approach zina” (${q('17/32', 'Quran 17:32')}). The servants of the Most Merciful “do not witness falsehood, and when they pass by ill speech, they pass by with dignity” (${q('25/72', 'Quran 25:72')}).`,
  },
  'female-singing': {
    title: 'A gentle reminder before you listen',
    body: 'This song is most likely sung by a woman.',
    ev: `Allah honours women and protects their dignity. He told the noble women not to soften their speech, so that no one with a disease in his heart is tempted (${q('33/32', 'Quran 33:32')}). The Prophet ﷺ taught that whoever keeps away from doubtful matters protects his religion and his honour, and that the heart is what makes the whole person sound (${h('bukhari:52', 'Sahih al-Bukhari 52')}). For this reason many scholars advise men not to listen to a woman's singing.`,
    close: 'Leaving something for the sake of Allah is a beautiful choice for your heart. The choice is yours.',
    note: 'Voice detection is a careful guess. Children and high male voices can be mistaken.',
  },
  swear: {
    ev: `“The believer is not one who reviles, curses, or is obscene or foul” (${h('tirmidhi:1977', "Jami' at-Tirmidhi 1977")}, graded hasan).`,
  },
  femaleSpeech: 'A gentle reminder: this recording has a woman’s voice. Listen with a clean heart and for benefit.',
  decode: {
    title: 'This file could not be opened',
    body: 'Your browser could not read this file. Try saving it as MP3, M4A or MP4 and add it again.',
  },
};

export const LINK_GUIDES = {
  youtube: {
    name: 'YouTube',
    steps: ['Open the video in the YouTube app and tap <b>Download</b> (where YouTube allows it), or use a copy you own.', 'Save or share the file to this device.', 'Come back here and tap <b>Add audio or video</b>.'],
    why: 'Taking videos straight from YouTube breaks its terms and needs a paid server, so JustVocal works with files you already have.',
  },
  spotify: {
    name: 'Spotify / Apple Music',
    steps: ['These songs are copy-protected, so no website can open them legally.', 'If you own the song as a normal file (MP3, M4A), add that file instead.'],
    why: 'Removing copy protection is illegal in most countries.',
  },
  soundcloud: {
    name: 'SoundCloud',
    steps: ['Open the track on soundcloud.com. If the artist allows it, use the <b>Download file</b> option under the track (in the “More” menu).', 'Come back here and tap <b>Add audio or video</b>.'],
    why: 'Only tracks the artist has marked for download can be saved.',
  },
  tiktok: {
    name: 'TikTok',
    steps: ['In the TikTok app, tap <b>Share</b> on the video, then <b>Save video</b> (shown when the creator allows saving).', 'Come back here and tap <b>Add audio or video</b>, then choose the saved video.'],
    why: 'TikTok does not let other websites take its videos, so JustVocal works with the saved file.',
  },
  instagram: {
    name: 'Instagram / Facebook',
    steps: ['On the reel or video, tap <b>Share</b> or the <b>…</b> menu, then <b>Download</b> or <b>Save to device</b> where the app offers it. Your own posts can always be saved from your profile.', 'Come back here and tap <b>Add audio or video</b>, then choose the saved video.'],
    why: 'Instagram and Facebook do not let other websites take their videos, so JustVocal works with the saved file.',
  },
  x: {
    name: 'X / Snapchat',
    steps: ['Save the video with the app\u2019s own <b>Download</b> or <b>Save</b> option where it is offered.', 'Come back here and tap <b>Add audio or video</b>.'],
    why: 'These apps do not let other websites take their videos.',
  },
  messaging: {
    name: 'WhatsApp / Telegram',
    steps: ['On Android: long-press the voice note or video, tap <b>Share</b>, then choose <b>JustVocal</b> (after installing it from the menu).', 'On iPhone: tap Share, then <b>Save to Files</b>. Then tap <b>Add audio or video</b> here.'],
    why: 'The files are already on your phone, so sharing is instant.',
  },
};
