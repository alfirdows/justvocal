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
      ev: `Allah tells us not even to come near zina (${q('17/32', 'Quran 17:32')}). He praises the servants of the Most Merciful for taking no part in falsehood, and for walking past empty talk with dignity (${q('25/72', 'Quran 25:72')}).`,
    },
    'female-singing': {
      title: 'A gentle reminder before you listen',
      body: 'This song is most likely sung by a woman.',
      ev: `Allah honours women and protects their dignity. He told the noble women not to soften their speech, so that no one with a disease in his heart is tempted (${q('33/32', 'Quran 33:32')}). The Prophet ${PBUH} taught that whoever keeps away from doubtful matters protects his religion and his honour, and that the heart is what makes the whole person sound (${h('bukhari:52', 'Sahih al-Bukhari 52')}). For this reason many scholars advise men not to listen to a woman's singing.`,
      close: 'Leaving something for the sake of Allah is a beautiful choice for your heart. The choice is yours.',
      note: 'Voice detection is a careful guess. Children and high male voices can be mistaken.',
    },
    swear: { ev: `The Prophet ${PBUH} taught that a believer does not insult, curse, or speak in a crude or shameful way (${h('tirmidhi:1977', "Jami' at-Tirmidhi 1977")}, graded hasan).` },
    daf: {
      title: 'Daf version (optional)',
      body: 'This adds a plain daf on the song\u2019s own beat: one daf hit for each beat of the original, nothing more. No melody and no other instrument.',
      ev: `Two girls played the daf in the Prophet\u2019s ${PBUH} house on the days of Eid, and he said to leave them (${h('bukhari:987', 'Sahih al-Bukhari 987')}). Girls played the daf at a wedding he attended (${h('bukhari:5147', 'Sahih al-Bukhari 5147')}). He said that the daf and announcing it are what separate a lawful marriage from an unlawful one (${h('nasai:3369', "Sunan an-Nasa'i 3369")}, ${h('ibnmajah:1896', 'Sunan Ibn Majah 1896')}, hasan).`,
      close: 'In these narrations, the daf was played by women and girls, on Eid and at weddings. Scholars differ on using it beyond that, so choose what your heart is at ease with before Allah. The voice alone stays the default.',
      none: 'No beat was found in the original, so there is nothing for the daf to follow.',
    },
    decode: { title: 'This file could not be opened', body: 'Your browser could not read this file. It may be damaged, protected, or an older file type. Saving it as MP3 or MP4 usually helps.' },
    about: [
      'Everything happens on your own phone or computer. Your files are never uploaded. The AI tools download once, then work offline. There are no limits on how often you use it, or on file size or length.',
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
      ev: `ضربت جاريتان بالدف في بيت النبي ${PBUH} في أيام العيد فقال: «دعهما» (${h('bukhari:987', 'صحيح البخاري ٩٨٧')}). وضربت الجواري بالدف في عرس حضره (${h('bukhari:5147', 'صحيح البخاري ٥١٤٧')}). وقال: «فَصْلُ مَا بَيْنَ الْحَلاَلِ وَالْحَرَامِ الدُّفُّ وَالصَّوْتُ فِي النِّكَاحِ» (${h('nasai:3369', 'سنن النسائي ٣٣٦٩')}، ${h('ibnmajah:1896', 'سنن ابن ماجه ١٨٩٦')}، حسن).`,
      close: 'في هذه الروايات كان الدف للنساء والجواري في العيد والعرس. واختلف العلماء فيما سوى ذلك، فاختر ما يطمئن إليه قلبك أمام الله. ويبقى الصوت وحده هو الأصل.',
      none: 'لم يُعثر على إيقاع في الأصل، فلا شيء يتبعه الدف.',
    },
    decode: { title: 'تعذّر فتح هذا الملف', body: 'لم يستطع المتصفح قراءة هذا الملف. قد يكون تالفًا أو محميًا.' },
    about: [
      'كل شيء يحدث على هاتفك أو حاسوبك. لا تُرفع ملفاتك أبدًا. تُنزَّل أدوات الذكاء الاصطناعي مرة واحدة ثم تعمل بلا إنترنت. لا حدود لعدد مرات الاستخدام ولا لحجم الملف أو طوله.',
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
    daf: {
      title: 'دف والا ورژن (اختیاری)',
      body: 'یہ گانے کی اپنی تال پر ایک سادہ دف شامل کرتا ہے: اصل کی ہر ضرب کی جگہ دف کی ایک ضرب، اس سے زیادہ کچھ نہیں۔ نہ کوئی دھن، نہ کوئی اور ساز۔',
      ev: `عید کے دنوں میں نبی ${PBUH} کے گھر میں دو لڑکیوں نے دف بجایا تو آپ نے فرمایا کہ انہیں رہنے دو (${h('bukhari:987', 'صحیح بخاری 987')})۔ ایک شادی میں جہاں آپ تشریف لائے، لڑکیوں نے دف بجایا (${h('bukhari:5147', 'صحیح بخاری 5147')})۔ آپ نے بتایا کہ دف اور اعلان ہی حلال نکاح کو حرام سے الگ کرتے ہیں (${h('nasai:3369', 'سنن نسائی 3369')}، ${h('ibnmajah:1896', 'سنن ابن ماجہ 1896')}، حسن)۔`,
      close: 'ان روایات میں دف عورتوں اور لڑکیوں نے عید اور شادی میں بجایا۔ اس سے آگے اس کے استعمال میں علماء کا اختلاف ہے، اس لیے وہی چنیں جس پر اللہ کے سامنے آپ کا دل مطمئن ہو۔ صرف آواز ہی اصل انتخاب رہتی ہے۔',
      none: 'اصل میں کوئی تال نہیں ملی، اس لیے دف کے لیے کچھ نہیں۔',
    },
    decode: { title: 'یہ فائل نہیں کھل سکی', body: 'براؤزر اس فائل کو نہیں پڑھ سکا۔ ہو سکتا ہے یہ خراب یا محفوظ شدہ ہو۔' },
    about: [
      'سب کچھ آپ کے اپنے فون یا کمپیوٹر پر ہوتا ہے۔ آپ کی فائلیں کبھی اپ لوڈ نہیں ہوتیں۔ AI ٹولز ایک بار ڈاؤن لوڈ ہوتے ہیں، پھر انٹرنیٹ کے بغیر چلتے ہیں۔ استعمال، فائل کے سائز یا لمبائی کی کوئی حد نہیں۔',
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
      ev: `Allah nous demande de ne même pas approcher la fornication (${q('17/32', 'Coran 17:32')}). Il loue Ses serviteurs qui ne prennent aucune part au mensonge et qui passent dignement leur chemin devant les paroles vaines (${q('25/72', 'Coran 25:72')}).`,
    },
    'female-singing': {
      title: 'Un doux rappel avant d’écouter',
      body: 'Ce chant est très probablement interprété par une femme.',
      ev: `Allah honore la femme et protège sa dignité. Il a dit aux nobles femmes de ne pas adoucir leur parole, afin que celui qui a une maladie au cœur ne les convoite pas (${q('33/32', 'Coran 33:32')}). Le Prophète ${PBUH} a enseigné que celui qui se garde des choses douteuses préserve sa religion et son honneur, et que c’est le cœur qui rend tout l’être sain (${h('bukhari:52', 'Sahih al-Bukhari 52')}). C’est pourquoi beaucoup de savants conseillent aux hommes de ne pas écouter le chant d’une femme.`,
      close: 'Laisser une chose pour Allah est un beau choix pour votre cœur. Le choix vous appartient.',
      note: 'La détection de la voix est une estimation prudente. Les enfants et les voix d’hommes aiguës peuvent être confondus.',
    },
    swear: { ev: `Le Prophète ${PBUH} a enseigné que le croyant n’insulte pas, ne maudit pas et ne parle pas de façon vulgaire ou indécente (${h('tirmidhi:1977', "Jami' at-Tirmidhi 1977")}, hasan).` },
    daf: {
      title: 'Version daf (facultative)',
      body: 'Ajoute un simple daf sur le rythme même du chant : un coup de daf pour chaque frappe de l’original, rien de plus. Ni mélodie, ni autre instrument.',
      ev: `Deux jeunes filles jouaient du daf dans la maison du Prophète ${PBUH} les jours de l’Aïd, et il a dit de les laisser (${h('bukhari:987', 'Sahih al-Bukhari 987')}). Des jeunes filles ont joué du daf à un mariage auquel il assistait (${h('bukhari:5147', 'Sahih al-Bukhari 5147')}). Il a dit que le daf et l’annonce distinguent le mariage licite de l’illicite (${h('nasai:3369', "Sunan an-Nasa'i 3369")}, ${h('ibnmajah:1896', 'Sunan Ibn Majah 1896')}, hasan).`,
      close: 'Dans ces récits, le daf était joué par des femmes et des jeunes filles, à l’Aïd et aux mariages. Les savants divergent sur son usage au-delà : choisissez donc ce qui met votre cœur en paix devant Allah. La voix seule reste le choix par défaut.',
      none: 'Aucun rythme trouvé dans l’original : le daf n’a rien à suivre.',
    },
    decode: { title: 'Ce fichier n’a pas pu être ouvert', body: 'Votre navigateur n’a pas pu lire ce fichier. Il est peut-être endommagé ou protégé.' },
    about: [
      'Tout se passe sur votre propre téléphone ou ordinateur. Vos fichiers ne sont jamais envoyés. Les outils d’IA se téléchargent une fois puis fonctionnent hors ligne. Aucune limite d’utilisation, de taille ou de durée.',
      '<b>1. Verrou musique.</b> Un détecteur de sons repère les instruments. Les fichiers avec musique restent verrouillés jusqu’au nettoyage.',
      '<b>2. Voix seule.</b> Le séparateur garde la voix et retire le reste. Les nasheeds sans instruments sont permis si leurs paroles sont saines.',
      '<b>3. Mots.</b> Les gros mots reçoivent un bip doux. Dans les chants, les mots contraires à l’islam (shirk, occultisme, fornication, intoxicants, violence) sont aussi masqués, et les chants qui en parlent clairement sont bloqués. La langue est détectée automatiquement.',
      '<b>4. Voix de femmes.</b> Avant un chant probablement interprété par une femme, un doux rappel s’affiche, puis vous choisissez. Les conférences de femmes sont lues avec une note discrète.',
      'Limites honnêtes : la détection est une estimation prudente et peut se tromper.',
    ],
  },
};

export function notices() { const p = getPack(); return N[getLang()] || (p && p.n) || N.en; }
// One notice, falling back to English when a language does not have it yet.
export function notice(key) { return notices()[key] || N.en[key]; }
