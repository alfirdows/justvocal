// JustVocal — notices with their evidence, in each interface language.
// Qur'an links go to Quran.com, hadith links to sunnah.com (sahih or hasan only, checked on the site).
import { getLang, getPack } from './i18n.js';

import { q, h, PBUH } from './evidence.js';

const N = {
  en: {
    music: {
      title: 'This file has music',
      body: 'It is locked until the music is removed. Tap <b>Clean</b> and JustVocal keeps only the voice.',
      ev: `The Prophet ${PBUH} warned of people who would make zina, silk, alcohol and musical instruments lawful (${h('bukhari:5590', 'Sahih al-Bukhari 5590')}). Allah mentions the one who buys “the amusement of speech” to mislead from His way (${q('31/6', 'Quran 31:6')}), which Ibn Mas'ud explained as singing (${q('31:6/tafsirs/en-tafisr-ibn-kathir', 'Tafsir Ibn Kathir')}).`,
    },
    lyrics: {
      title: 'Blocked: the words are not suitable',
      body: 'The lyrics are clearly about things Allah forbade (such as zina, violence, intoxicants or mocking religion), so this file cannot be played or saved here.',
      ev: `“And do not approach zina” (${q('17/32', 'Quran 17:32')}). The servants of the Most Merciful “do not witness falsehood, and when they pass by ill speech, they pass by with dignity” (${q('25/72', 'Quran 25:72')}).`,
    },
    'female-singing': {
      title: 'A gentle reminder before you listen',
      body: 'This song is most likely sung by a woman.',
      ev: `Allah honours women and protects their dignity. He told the noble women not to soften their speech, so that no one with a disease in his heart is tempted (${q('33/32', 'Quran 33:32')}). The Prophet ${PBUH} taught that whoever keeps away from doubtful matters protects his religion and his honour, and that the heart is what makes the whole person sound (${h('bukhari:52', 'Sahih al-Bukhari 52')}). For this reason many scholars advise men not to listen to a woman's singing.`,
      close: 'Leaving something for the sake of Allah is a beautiful choice for your heart. The choice is yours.',
      note: 'Voice detection is a careful guess. Children and high male voices can be mistaken.',
    },
    swear: { ev: `“The believer is not one who reviles, curses, or is obscene or foul” (${h('tirmidhi:1977', "Jami' at-Tirmidhi 1977")}, graded hasan).` },
    daf: {
      title: 'Daf version (optional)',
      body: 'This adds a plain daf on the song\u2019s own beat: one daf hit for each drum hit of the original, nothing more. No melody and no other instrument.',
      ev: `The narrations about the daf are about girls and women at Eid and at weddings. Two girls played the daf in the Prophet\u2019s ${PBUH} house on the days of Eid, and he said to leave them (${h('bukhari:987', 'Sahih al-Bukhari 987')}). Girls played the daf at a wedding he attended (${h('bukhari:5147', 'Sahih al-Bukhari 5147')}). He said that the daf and announcing it are what separate a lawful marriage from an unlawful one (${h('nasai:3369', "Sunan an-Nasa'i 3369")}, ${h('ibnmajah:1896', 'Sunan Ibn Majah 1896')}, hasan).`,
      close: 'So, as a gentle reminder: if you are a woman, you may use the daf version. Many scholars advise men to keep to the voice only. The clean voice stays the default.',
      none: 'No beat was found in the original, so there is nothing for the daf to follow.',
    },
    decode: { title: 'This file could not be opened', body: 'Neither your browser nor the built-in converter could read this file. It may be damaged or copy-protected.' },
    about: [
      'Everything happens on your own phone or computer. Your files are never uploaded. The AI tools download once, then work offline. There are no limits on how often you use it, or on file size, length or type.',
      '<b>1. Music lock.</b> A sound detector listens for instruments. Files with music are locked until cleaned.',
      '<b>2. Voice only.</b> The music remover keeps the voice and removes everything else. Voice-only nasheeds are allowed when their words are clean.',
      '<b>3. Words.</b> Bad words get a soft beep. In songs, un-Islamic words (shirk, the occult, zina, intoxicants, violence) are beeped too, and songs clearly about them are blocked. The language is found automatically.',
      '<b>4. Women’s voices.</b> Songs likely sung by a woman show a kind reminder first, and you choose. Talks by women play with a gentle note.',
      'Honest limits: detection is a careful guess and can miss things.',
    ],
  },
  ar: {
    music: {
      title: 'في هذا الملف موسيقى',
      body: 'هو مقفل حتى تُزال الموسيقى. اضغط <b>نظّف</b> ليبقى الصوت وحده.',
      ev: `قال النبي ${PBUH}: «لَيَكُونَنَّ مِنْ أُمَّتِي أَقْوَامٌ يَسْتَحِلُّونَ الْحِرَ وَالْحَرِيرَ وَالْخَمْرَ وَالْمَعَازِفَ» (${h('bukhari:5590', 'صحيح البخاري ٥٥٩٠')}). وقال تعالى: ﴿وَمِنَ النَّاسِ مَن يَشْتَرِي لَهْوَ الْحَدِيثِ لِيُضِلَّ عَن سَبِيلِ اللَّهِ﴾ (${q('31/6', 'لقمان ٦')})، وفسّره ابن مسعود بالغناء (${q('31:6/tafsirs/ar-tafsir-ibn-kathir', 'تفسير ابن كثير')}).`,
    },
    lyrics: {
      title: 'محجوب: الكلمات غير مناسبة',
      body: 'كلمات هذه الأغنية تدور بوضوح حول ما حرّم الله (كالزنا والعنف والمسكرات والاستهزاء بالدين)، فلا يمكن تشغيلها أو حفظها هنا.',
      ev: `﴿وَلَا تَقْرَبُوا الزِّنَىٰ﴾ (${q('17/32', 'الإسراء ٣٢')}). ﴿وَالَّذِينَ لَا يَشْهَدُونَ الزُّورَ وَإِذَا مَرُّوا بِاللَّغْوِ مَرُّوا كِرَامًا﴾ (${q('25/72', 'الفرقان ٧٢')}).`,
    },
    'female-singing': {
      title: 'تذكير لطيف قبل الاستماع',
      body: 'الأرجح أن هذه الأغنية بصوت امرأة.',
      ev: `أكرم الله المرأة وصان كرامتها، وقال لنساء النبي الكريمات: ﴿فَلَا تَخْضَعْنَ بِالْقَوْلِ فَيَطْمَعَ الَّذِي فِي قَلْبِهِ مَرَضٌ﴾ (${q('33/32', 'الأحزاب ٣٢')}). وعلّم النبي ${PBUH} أن من اتقى الشبهات فقد استبرأ لدينه وعرضه، وأن صلاح الجسد كله بصلاح القلب (${h('bukhari:52', 'صحيح البخاري ٥٢')}). ولهذا ينصح كثير من العلماء الرجال بألا يستمعوا إلى غناء المرأة.`,
      close: 'ترك الشيء لله اختيار جميل لقلبك. والقرار لك.',
      note: 'تمييز الصوت تقدير حذر، وقد يُخطئ في أصوات الأطفال والرجال ذوي الأصوات الحادة.',
    },
    swear: { ev: `قال النبي ${PBUH}: «لَيْسَ الْمُؤْمِنُ بِالطَّعَّانِ وَلَا اللَّعَّانِ وَلَا الْفَاحِشِ وَلَا الْبَذِيءِ» (${h('tirmidhi:1977', 'جامع الترمذي ١٩٧٧')}، حسن).` },
    daf: {
      title: 'نسخة الدف (اختيارية)',
      body: 'تضيف دفًّا بسيطًا على إيقاع الأغنية نفسه: ضربة دف مكان كل ضربة طبل في الأصل، لا أكثر. بلا لحن ولا آلة أخرى.',
      ev: `الروايات في الدف جاءت في الجواري والنساء في العيد والعرس. ضربت جاريتان بالدف في بيت النبي ${PBUH} في أيام العيد فقال: «دعهما» (${h('bukhari:987', 'صحيح البخاري ٩٨٧')}). وضربت الجواري بالدف في عرس حضره (${h('bukhari:5147', 'صحيح البخاري ٥١٤٧')}). وقال: «فَصْلُ مَا بَيْنَ الْحَلاَلِ وَالْحَرَامِ الدُّفُّ وَالصَّوْتُ فِي النِّكَاحِ» (${h('nasai:3369', 'سنن النسائي ٣٣٦٩')}، ${h('ibnmajah:1896', 'سنن ابن ماجه ١٨٩٦')}، حسن).`,
      close: 'فتذكير لطيف: إن كنتِ امرأة فلكِ استعمال نسخة الدف. وينصح كثير من العلماء الرجال بالاكتفاء بالصوت. ويبقى الصوت النظيف هو الأصل.',
      none: 'لم يُعثر على إيقاع في الأصل، فلا شيء يتبعه الدف.',
    },
    decode: { title: 'تعذّر فتح هذا الملف', body: 'لم يستطع المتصفح ولا المحوّل المدمج قراءة هذا الملف. قد يكون تالفًا أو محميًا.' },
    about: [
      'كل شيء يحدث على هاتفك أو حاسوبك. لا تُرفع ملفاتك أبدًا. تُنزَّل أدوات الذكاء الاصطناعي مرة واحدة ثم تعمل بلا إنترنت. لا حدود لعدد مرات الاستخدام ولا لحجم الملف أو طوله أو نوعه.',
      '<b>١. قفل الموسيقى.</b> كاشف أصوات يبحث عن الآلات. الملفات التي فيها موسيقى تبقى مقفلة حتى تُنظَّف.',
      '<b>٢. الصوت فقط.</b> مزيل الموسيقى يُبقي الصوت ويحذف ما سواه. الأناشيد بلا آلات مسموحة إذا كانت كلماتها سليمة.',
      '<b>٣. الكلمات.</b> تُخفى الكلمات السيئة بصفير لطيف. وفي الأغاني تُخفى أيضًا الكلمات المخالفة للإسلام (الشرك والسحر والزنا والمسكرات والعنف)، وتُحجب الأغاني التي تدور حولها. تُكتشف اللغة تلقائيًا.',
      '<b>٤. أصوات النساء.</b> قبل أغنية يُرجَّح أنها بصوت امرأة يظهر تذكير لطيف ثم تختار. محاضرات النساء تعمل مع ملاحظة لطيفة.',
      'حدود صادقة: الكشف تقدير حذر وقد يفوته شيء.',
    ],
  },
  ur: {
    music: {
      title: 'اس فائل میں موسیقی ہے',
      body: 'موسیقی ہٹنے تک یہ بند ہے۔ <b>صاف کریں</b> پر ٹیپ کریں، صرف آواز باقی رہے گی۔',
      ev: `نبی ${PBUH} نے خبردار کیا کہ میری امت میں ایسے لوگ ہوں گے جو زنا، ریشم، شراب اور آلاتِ موسیقی کو حلال کر لیں گے (${h('bukhari:5590', 'صحیح بخاری ۵۵۹۰')})۔ اللہ تعالیٰ نے اس شخص کا ذکر کیا جو «لہو الحدیث» خریدتا ہے تاکہ اللہ کی راہ سے گمراہ کرے (${q('31/6', 'سورۃ لقمان ۶')})، اور ابن مسعود نے اس کی تفسیر گانے سے کی (${q('31:6/tafsirs/en-tafisr-ibn-kathir', 'تفسیر ابن کثیر')})۔`,
    },
    lyrics: {
      title: 'بند: الفاظ مناسب نہیں',
      body: 'اس گانے کے بول واضح طور پر ان چیزوں کے بارے میں ہیں جنہیں اللہ نے حرام کیا (جیسے زنا، تشدد، نشہ یا دین کا مذاق)، اس لیے یہ یہاں نہ چل سکتا ہے نہ محفوظ ہو سکتا ہے۔',
      ev: `«اور زنا کے قریب بھی نہ جاؤ» (${q('17/32', 'سورۃ الاسراء ۳۲')})۔ رحمٰن کے بندے «جھوٹ میں شامل نہیں ہوتے اور جب لغو چیز کے پاس سے گزرتے ہیں تو وقار سے گزر جاتے ہیں» (${q('25/72', 'سورۃ الفرقان ۷۲')})۔`,
    },
    'female-singing': {
      title: 'سننے سے پہلے ایک نرم یاد دہانی',
      body: 'غالب امکان ہے کہ یہ گانا کسی عورت کی آواز میں ہے۔',
      ev: `اللہ نے عورت کو عزت دی اور اس کے وقار کی حفاظت کی۔ اس نے معزز خواتین سے فرمایا کہ بات میں نرمی نہ کریں تاکہ جس کے دل میں بیماری ہو وہ لالچ نہ کرے (${q('33/32', 'سورۃ الاحزاب ۳۲')})۔ نبی ${PBUH} نے سکھایا کہ جو شبہات سے بچا اس نے اپنے دین اور عزت کو بچا لیا، اور یہ کہ دل کی درستی سے پورا جسم درست ہوتا ہے (${h('bukhari:52', 'صحیح بخاری ۵۲')})۔ اسی لیے بہت سے علماء مردوں کو عورت کا گانا نہ سننے کا مشورہ دیتے ہیں۔`,
      close: 'اللہ کی خاطر کچھ چھوڑ دینا دل کے لیے خوبصورت انتخاب ہے۔ فیصلہ آپ کا ہے۔',
      note: 'آواز کی پہچان ایک محتاط اندازہ ہے۔ بچوں اور بلند آواز مردوں میں غلطی ہو سکتی ہے۔',
    },
    swear: { ev: `«مومن طعنہ دینے والا، لعنت کرنے والا، فحش گو اور بدزبان نہیں ہوتا» (${h('tirmidhi:1977', 'جامع ترمذی ۱۹۷۷')}، حسن)۔` },
    decode: { title: 'یہ فائل نہیں کھل سکی', body: 'نہ براؤزر اور نہ اندرونی کنورٹر اس فائل کو پڑھ سکا۔ ہو سکتا ہے یہ خراب یا محفوظ شدہ ہو۔' },
    about: [
      'سب کچھ آپ کے اپنے فون یا کمپیوٹر پر ہوتا ہے۔ آپ کی فائلیں کبھی اپ لوڈ نہیں ہوتیں۔ AI ٹولز ایک بار ڈاؤن لوڈ ہوتے ہیں، پھر انٹرنیٹ کے بغیر چلتے ہیں۔ استعمال، فائل کے سائز، لمبائی یا قسم کی کوئی حد نہیں۔',
      '<b>۱۔ موسیقی کا تالا۔</b> ایک آواز شناس ساز تلاش کرتا ہے۔ موسیقی والی فائلیں صفائی تک بند رہتی ہیں۔',
      '<b>۲۔ صرف آواز۔</b> موسیقی ہٹانے والا آواز رکھتا ہے اور باقی سب ہٹا دیتا ہے۔ بغیر ساز کی نشیدیں صاف الفاظ کے ساتھ جائز ہیں۔',
      '<b>۳۔ الفاظ۔</b> برے الفاظ پر نرم بیپ۔ گانوں میں غیر اسلامی الفاظ (شرک، جادو، زنا، نشہ، تشدد) بھی چھپائے جاتے ہیں اور ان پر مبنی گانے بند ہوتے ہیں۔ زبان خود بخود پہچانی جاتی ہے۔',
      '<b>۴۔ خواتین کی آوازیں۔</b> عورت کے گائے ہوئے گانے سے پہلے نرم یاد دہانی آتی ہے، پھر آپ انتخاب کرتے ہیں۔ خواتین کے بیانات ایک نرم نوٹ کے ساتھ چلتے ہیں۔',
      'دیانت دار حدود: پہچان ایک محتاط اندازہ ہے اور کچھ چھوٹ سکتا ہے۔',
    ],
  },
  fr: {
    music: {
      title: 'Ce fichier contient de la musique',
      body: 'Il reste verrouillé jusqu’au retrait de la musique. Touchez <b>Nettoyer</b> et JustVocal ne garde que la voix.',
      ev: `Le Prophète ${PBUH} a averti que des gens de sa communauté rendraient licites la fornication, la soie, l’alcool et les instruments de musique (${h('bukhari:5590', 'Sahih al-Bukhari 5590')}). Allah mentionne celui qui achète « le divertissement de la parole » pour égarer de Son chemin (${q('31/6', 'Coran 31:6')}), ce qu’Ibn Mas‘ud a expliqué comme étant le chant (${q('31:6/tafsirs/en-tafisr-ibn-kathir', 'Tafsir Ibn Kathir')}).`,
    },
    lyrics: {
      title: 'Bloqué : les paroles ne conviennent pas',
      body: 'Les paroles parlent clairement de ce qu’Allah a interdit (fornication, violence, intoxicants, moquerie de la religion) ; ce fichier ne peut donc pas être lu ni enregistré ici.',
      ev: `« N’approchez point la fornication » (${q('17/32', 'Coran 17:32')}). Les serviteurs du Tout Miséricordieux « ne donnent pas de faux témoignages, et quand ils passent près d’une frivolité, ils passent noblement » (${q('25/72', 'Coran 25:72')}).`,
    },
    'female-singing': {
      title: 'Un doux rappel avant d’écouter',
      body: 'Ce chant est très probablement interprété par une femme.',
      ev: `Allah honore la femme et protège sa dignité. Il a dit aux nobles femmes de ne pas adoucir leur parole, afin que celui qui a une maladie au cœur ne les convoite pas (${q('33/32', 'Coran 33:32')}). Le Prophète ${PBUH} a enseigné que celui qui se garde des choses douteuses préserve sa religion et son honneur, et que c’est le cœur qui rend tout l’être sain (${h('bukhari:52', 'Sahih al-Bukhari 52')}). C’est pourquoi beaucoup de savants conseillent aux hommes de ne pas écouter le chant d’une femme.`,
      close: 'Laisser une chose pour Allah est un beau choix pour votre cœur. Le choix vous appartient.',
      note: 'La détection de la voix est une estimation prudente. Les enfants et les voix d’hommes aiguës peuvent être confondus.',
    },
    swear: { ev: `« Le croyant n’est ni diffamateur, ni maudisseur, ni obscène, ni grossier » (${h('tirmidhi:1977', "Jami' at-Tirmidhi 1977")}, hasan).` },
    decode: { title: 'Ce fichier n’a pas pu être ouvert', body: 'Ni votre navigateur ni le convertisseur intégré n’ont pu lire ce fichier. Il est peut-être endommagé ou protégé.' },
    about: [
      'Tout se passe sur votre propre téléphone ou ordinateur. Vos fichiers ne sont jamais envoyés. Les outils d’IA se téléchargent une fois puis fonctionnent hors ligne. Aucune limite d’utilisation, de taille, de durée ou de type de fichier.',
      '<b>1. Verrou musique.</b> Un détecteur de sons repère les instruments. Les fichiers avec musique restent verrouillés jusqu’au nettoyage.',
      '<b>2. Voix seule.</b> Le séparateur garde la voix et retire le reste. Les nasheeds sans instruments sont permis si leurs paroles sont saines.',
      '<b>3. Mots.</b> Les gros mots reçoivent un bip doux. Dans les chants, les mots contraires à l’islam (shirk, occultisme, fornication, intoxicants, violence) sont aussi masqués, et les chants qui en parlent clairement sont bloqués. La langue est détectée automatiquement.',
      '<b>4. Voix de femmes.</b> Avant un chant probablement interprété par une femme, un doux rappel s’affiche, puis vous choisissez. Les conférences de femmes sont lues avec une note discrète.',
      'Limites honnêtes : la détection est une estimation prudente et peut se tromper.',
    ],
  },
};

const G = {
  en: {
    youtube: ['YouTube', ['Open the video in the YouTube app and tap <b>Download</b> (where YouTube allows it), or use a copy you own.', 'Save or share the file to this device, then tap <b>Add audio or video</b> here.'], 'Taking videos straight from YouTube breaks its terms and needs a paid server, so JustVocal works with files you already have.'],
    spotify: ['Spotify / Apple Music', ['These songs are copy-protected, so no website can open them legally.', 'If you own the song as a normal file (MP3, M4A), add that file instead.'], 'Removing copy protection is illegal in most countries.'],
    soundcloud: ['SoundCloud', ['On soundcloud.com, use <b>Download file</b> under the track (in the “More” menu) if the artist allows it.', 'Then tap <b>Add audio or video</b> here.'], 'Only tracks the artist has marked for download can be saved.'],
    tiktok: ['TikTok', ['In the TikTok app, tap <b>Share</b>, then <b>Save video</b> (shown when the creator allows saving).', 'Then tap <b>Add audio or video</b> here and choose the saved video.'], 'TikTok does not let other websites take its videos, so JustVocal works with the saved file.'],
    instagram: ['Instagram / Facebook', ['Tap <b>Share</b> or <b>…</b>, then <b>Download</b> or <b>Save</b> where the app offers it. Your own posts can always be saved.', 'Then tap <b>Add audio or video</b> here and choose the saved video.'], 'Instagram and Facebook do not let other websites take their videos.'],
    x: ['X / Snapchat', ['Save the video with the app’s own <b>Download</b> or <b>Save</b> option where it is offered.', 'Then tap <b>Add audio or video</b> here.'], 'These apps do not let other websites take their videos.'],
    messaging: ['WhatsApp / Telegram', ['Android: long-press the file, tap <b>Share</b>, choose <b>JustVocal</b> (after installing it).', 'iPhone: tap Share, then <b>Save to Files</b>, then <b>Add audio or video</b> here.'], 'The files are already on your phone, so sharing is instant.'],
  },
  ar: {
    youtube: ['يوتيوب', ['افتح الفيديو في تطبيق يوتيوب واضغط <b>تنزيل</b> (حيث يسمح يوتيوب)، أو استخدم نسخة تملكها.', 'احفظ الملف على جهازك ثم اضغط <b>أضف صوتًا أو فيديو</b> هنا.'], 'أخذ الفيديو مباشرة من يوتيوب يخالف شروطه ويحتاج خادمًا مدفوعًا، لذا يعمل JustVocal مع الملفات الموجودة لديك.'],
    spotify: ['سبوتيفاي / آبل ميوزك', ['هذه الأغاني محمية، فلا يستطيع أي موقع فتحها قانونيًا.', 'إن كنت تملك الملف (MP3 أو M4A) فأضفه بدلًا من ذلك.'], 'كسر الحماية غير قانوني في أكثر الدول.'],
    soundcloud: ['ساوند كلاود', ['في soundcloud.com استخدم <b>Download file</b> تحت المقطع إن سمح الفنان.', 'ثم اضغط <b>أضف صوتًا أو فيديو</b> هنا.'], 'لا يمكن حفظ إلا ما سمح صاحبه بتنزيله.'],
    tiktok: ['تيك توك', ['في تطبيق تيك توك اضغط <b>مشاركة</b> ثم <b>حفظ الفيديو</b> (يظهر إذا سمح صاحب المقطع).', 'ثم اضغط <b>أضف صوتًا أو فيديو</b> هنا واختر الفيديو.'], 'تيك توك لا يسمح للمواقع الأخرى بأخذ مقاطعه، لذا نعمل مع الملف المحفوظ.'],
    instagram: ['إنستغرام / فيسبوك', ['اضغط <b>مشاركة</b> أو <b>…</b> ثم <b>تنزيل</b> أو <b>حفظ</b> حيث يتيحه التطبيق. منشوراتك يمكنك حفظها دائمًا.', 'ثم اضغط <b>أضف صوتًا أو فيديو</b> هنا.'], 'إنستغرام وفيسبوك لا يسمحان للمواقع الأخرى بأخذ مقاطعهما.'],
    x: ['إكس / سناب شات', ['احفظ الفيديو بخيار <b>تنزيل</b> أو <b>حفظ</b> في التطبيق حيث يتوفر.', 'ثم اضغط <b>أضف صوتًا أو فيديو</b> هنا.'], 'هذه التطبيقات لا تسمح للمواقع الأخرى بأخذ مقاطعها.'],
    messaging: ['واتساب / تيليغرام', ['أندرويد: اضغط مطولًا على الملف ثم <b>مشاركة</b> واختر <b>JustVocal</b> (بعد تثبيته).', 'آيفون: اضغط مشاركة ثم <b>حفظ في الملفات</b>، ثم <b>أضف صوتًا أو فيديو</b> هنا.'], 'الملفات موجودة على هاتفك، فالمشاركة فورية.'],
  },
  ur: {
    youtube: ['یوٹیوب', ['ویڈیو یوٹیوب ایپ میں کھولیں اور <b>ڈاؤن لوڈ</b> دبائیں (جہاں یوٹیوب اجازت دے)، یا اپنی ملکیت والی کاپی استعمال کریں۔', 'فائل اپنے آلے پر محفوظ کریں، پھر یہاں <b>آڈیو یا ویڈیو شامل کریں</b> دبائیں۔'], 'یوٹیوب سے سیدھا ویڈیو لینا اس کی شرائط کے خلاف ہے اور مہنگے سرور کی ضرورت ہوتی ہے، اس لیے JustVocal آپ کی موجودہ فائلوں کے ساتھ کام کرتا ہے۔'],
    spotify: ['اسپاٹیفائی / ایپل میوزک', ['یہ گانے محفوظ (کاپی پروٹیکٹڈ) ہیں، کوئی ویب سائٹ انہیں قانونی طور پر نہیں کھول سکتی۔', 'اگر آپ کے پاس عام فائل (MP3، M4A) ہے تو وہ شامل کریں۔'], 'حفاظت توڑنا اکثر ملکوں میں غیر قانونی ہے۔'],
    soundcloud: ['ساؤنڈ کلاؤڈ', ['soundcloud.com پر ٹریک کے نیچے <b>Download file</b> استعمال کریں اگر فنکار اجازت دے۔', 'پھر یہاں <b>آڈیو یا ویڈیو شامل کریں</b> دبائیں۔'], 'صرف وہی ٹریک محفوظ ہو سکتے ہیں جن کی ڈاؤن لوڈ کی اجازت ہو۔'],
    tiktok: ['ٹک ٹاک', ['ٹک ٹاک ایپ میں <b>شیئر</b> پھر <b>ویڈیو محفوظ کریں</b> دبائیں (اگر بنانے والے نے اجازت دی ہو)۔', 'پھر یہاں <b>آڈیو یا ویڈیو شامل کریں</b> دبا کر محفوظ ویڈیو چنیں۔'], 'ٹک ٹاک دوسری ویب سائٹس کو اپنی ویڈیوز لینے نہیں دیتا، اس لیے JustVocal محفوظ فائل کے ساتھ کام کرتا ہے۔'],
    instagram: ['انسٹاگرام / فیس بک', ['<b>شیئر</b> یا <b>…</b> دبائیں، پھر <b>ڈاؤن لوڈ</b> یا <b>محفوظ کریں</b> جہاں ایپ دے۔ اپنی پوسٹس ہمیشہ محفوظ ہو سکتی ہیں۔', 'پھر یہاں <b>آڈیو یا ویڈیو شامل کریں</b> دبائیں۔'], 'انسٹاگرام اور فیس بک دوسری ویب سائٹس کو اپنی ویڈیوز لینے نہیں دیتے۔'],
    x: ['ایکس / اسنیپ چیٹ', ['ایپ کے اپنے <b>ڈاؤن لوڈ</b> یا <b>محفوظ کریں</b> سے ویڈیو محفوظ کریں جہاں دستیاب ہو۔', 'پھر یہاں <b>آڈیو یا ویڈیو شامل کریں</b> دبائیں۔'], 'یہ ایپس دوسری ویب سائٹس کو اپنی ویڈیوز لینے نہیں دیتیں۔'],
    messaging: ['واٹس ایپ / ٹیلیگرام', ['اینڈرائیڈ: فائل پر دیر تک دبائیں، <b>شیئر</b> دبائیں اور <b>JustVocal</b> چنیں (انسٹال کرنے کے بعد)۔', 'آئی فون: شیئر پھر <b>Save to Files</b>، پھر یہاں <b>آڈیو یا ویڈیو شامل کریں</b>۔'], 'فائلیں پہلے سے آپ کے فون پر ہیں، اس لیے شیئر فوراً ہوتا ہے۔'],
  },
  fr: {
    youtube: ['YouTube', ['Ouvrez la vidéo dans l’application YouTube et touchez <b>Télécharger</b> (quand YouTube le permet), ou utilisez une copie qui vous appartient.', 'Enregistrez le fichier sur votre appareil, puis touchez <b>Ajouter un audio ou une vidéo</b> ici.'], 'Prendre une vidéo directement sur YouTube enfreint ses conditions et demande un serveur payant ; JustVocal travaille donc avec vos propres fichiers.'],
    spotify: ['Spotify / Apple Music', ['Ces titres sont protégés : aucun site ne peut les ouvrir légalement.', 'Si vous avez le titre en fichier normal (MP3, M4A), ajoutez ce fichier.'], 'Retirer une protection est illégal dans la plupart des pays.'],
    soundcloud: ['SoundCloud', ['Sur soundcloud.com, utilisez <b>Download file</b> sous le titre si l’artiste l’autorise.', 'Puis touchez <b>Ajouter un audio ou une vidéo</b> ici.'], 'Seuls les titres autorisés au téléchargement peuvent être enregistrés.'],
    tiktok: ['TikTok', ['Dans l’application TikTok, touchez <b>Partager</b> puis <b>Enregistrer la vidéo</b> (si le créateur l’autorise).', 'Puis touchez <b>Ajouter un audio ou une vidéo</b> ici et choisissez la vidéo.'], 'TikTok ne laisse pas les autres sites prendre ses vidéos ; JustVocal utilise donc le fichier enregistré.'],
    instagram: ['Instagram / Facebook', ['Touchez <b>Partager</b> ou <b>…</b>, puis <b>Télécharger</b> ou <b>Enregistrer</b> quand l’application le propose. Vos propres publications peuvent toujours être enregistrées.', 'Puis touchez <b>Ajouter un audio ou une vidéo</b> ici.'], 'Instagram et Facebook ne laissent pas les autres sites prendre leurs vidéos.'],
    x: ['X / Snapchat', ['Enregistrez la vidéo avec l’option <b>Télécharger</b> ou <b>Enregistrer</b> de l’application, si elle existe.', 'Puis touchez <b>Ajouter un audio ou une vidéo</b> ici.'], 'Ces applications ne laissent pas les autres sites prendre leurs vidéos.'],
    messaging: ['WhatsApp / Telegram', ['Android : appui long sur le fichier, <b>Partager</b>, puis <b>JustVocal</b> (après l’installation).', 'iPhone : Partager, puis <b>Enregistrer dans Fichiers</b>, puis <b>Ajouter un audio ou une vidéo</b> ici.'], 'Les fichiers sont déjà sur votre téléphone : le partage est instantané.'],
  },
};

export function notices() { const p = getPack(); return N[getLang()] || (p && p.n) || N.en; }
// One notice, falling back to English when a language does not have it yet.
export function notice(key) { return notices()[key] || N.en[key]; }
export function guide(key) {
  const p = getPack();
  const g = ((G[getLang()] || (p && p.g) || G.en)[key]) || G.en[key];
  return { name: g[0], steps: g[1], why: g[2] };
}
