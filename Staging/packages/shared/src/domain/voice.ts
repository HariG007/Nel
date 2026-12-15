/**
 * The plant's daily voice (PRD 6.8): short captions from a rule-based template library keyed by plant, day,
 * stage, weather, vitality and streak. No AI cost. No health or medical claims: the plant talks about itself,
 * never about what eating it does. Growers can edit today's line or turn the voice off; the admin can review the
 * library. Tamil and Kannada are drafts until native speakers review them.
 */
import type { Locale } from '../theme/tokens.ts';
import type { Stage } from '../services/types.ts';

/** At least 8 lines a stage (PRD 6.8), the same count in every language. */
const LIB: Record<Locale, Record<Stage, readonly string[]>> = {
  en: {
    sown: [
      'Tucked in and dreaming green.', 'Something is stirring under here.', 'Resting today. Big plans tomorrow.', 'Cosy and dark. Waking up slowly.',
      'Seeds are patient. So am I.', 'Busy underground, I promise.', 'Soaking it all in down here.', 'Not much to see yet. Wait for it.',
    ],
    sprouted: [
      'Hello, world! I just popped up.', 'I am stretching toward the light!', 'Tiny, but trying my best.', 'My first peek at the sky.',
      'Hulls off, head up.', 'A little taller than yesterday.', 'Reaching, reaching, reaching.', 'Green is my new favourite colour.',
    ],
    first_leaves: [
      'Leaves open, sun please.', 'Getting taller every hour.', 'Look at my first true leaves.', 'Standing up straight today.',
      'More leaves than yesterday. Count them!', 'Soaking up the morning light.', 'Filling out nicely, if I say so myself.', 'Growing a little greener every day.',
    ],
    ready: [
      'Almost ready for your plate.', 'Fully grown and feeling proud.', 'Snip me when you are ready.', 'Harvest day is close. I can feel it.',
      'Tall, green and ready for my close-up.', 'Ready when you are.', 'All grown up.', 'This is my best look yet.',
    ],
  },
  ta: {
    sown: [
      'மண்ணுக்குள் பச்சைக் கனவு காண்கிறேன்.', 'இங்கே கீழே ஏதோ அசைகிறது.', 'இன்று ஓய்வு. நாளை பெரிய திட்டம்.', 'இதமான இருட்டு. மெதுவாக விழிக்கிறேன்.',
      'விதைகள் பொறுமையானவை. நானும் அப்படித்தான்.', 'மண்ணுக்கடியில் பிஸியாக இருக்கிறேன்.', 'இங்கே கீழே எல்லாவற்றையும் உறிஞ்சுகிறேன்.', 'இன்னும் பார்க்க ஒன்றுமில்லை. காத்திருங்கள்.',
    ],
    sprouted: [
      'வணக்கம் உலகமே! இப்போதுதான் முளைத்தேன்.', 'வெளிச்சத்தை நோக்கி நீள்கிறேன்!', 'சின்னவன்தான், ஆனால் முயல்கிறேன்.', 'வானத்தை முதல் முறை எட்டிப் பார்க்கிறேன்.',
      'தோல் போனது, தலை நிமிர்ந்தது.', 'நேற்றைவிட கொஞ்சம் உயரம்.', 'நீள்கிறேன், நீள்கிறேன், நீள்கிறேன்.', 'பச்சைதான் என் புதிய பிடித்த நிறம்.',
    ],
    first_leaves: [
      'இலைகள் திறந்தன, வெயில் வேண்டும்.', 'ஒவ்வொரு மணி நேரமும் உயர்கிறேன்.', 'என் முதல் உண்மை இலைகளைப் பாருங்கள்.', 'இன்று நேராக நிற்கிறேன்.',
      'நேற்றைவிட அதிக இலைகள். எண்ணிப் பாருங்கள்!', 'காலை வெளிச்சத்தை உறிஞ்சுகிறேன்.', 'நன்றாக நிறைந்து வருகிறேன்.', 'ஒவ்வொரு நாளும் இன்னும் பச்சையாகிறேன்.',
    ],
    ready: [
      'உங்கள் தட்டுக்குக் கிட்டத்தட்ட தயார்.', 'முழுதாக வளர்ந்தேன், பெருமையாக இருக்கிறது.', 'தயாரானதும் என்னை நறுக்குங்கள்.', 'அறுவடை நாள் நெருங்குகிறது.',
      'உயரமாக, பச்சையாக, படத்துக்குத் தயார்.', 'நீங்கள் தயாரானால் நானும் தயார்.', 'முழுதாக வளர்ந்துவிட்டேன்.', 'இதுதான் என் சிறந்த தோற்றம்.',
    ],
  },
  kn: {
    sown: [
      'ಮಣ್ಣಿನೊಳಗೆ ಹಸಿರು ಕನಸು ಕಾಣುತ್ತಿದ್ದೇನೆ.', 'ಇಲ್ಲಿ ಕೆಳಗೆ ಏನೋ ಚಲಿಸುತ್ತಿದೆ.', 'ಇಂದು ವಿಶ್ರಾಂತಿ. ನಾಳೆ ದೊಡ್ಡ ಯೋಜನೆ.', 'ಬೆಚ್ಚಗಿನ ಕತ್ತಲು. ನಿಧಾನವಾಗಿ ಎಚ್ಚರಗೊಳ್ಳುತ್ತಿದ್ದೇನೆ.',
      'ಬೀಜಗಳು ತಾಳ್ಮೆಯವು. ನಾನೂ ಹಾಗೆಯೇ.', 'ಮಣ್ಣಿನಡಿ ಕೆಲಸದಲ್ಲಿದ್ದೇನೆ, ನಂಬಿ.', 'ಇಲ್ಲಿ ಕೆಳಗೆ ಎಲ್ಲವನ್ನೂ ಹೀರುತ್ತಿದ್ದೇನೆ.', 'ಇನ್ನೂ ನೋಡಲು ಏನೂ ಇಲ್ಲ. ಕಾಯಿರಿ.',
    ],
    sprouted: [
      'ನಮಸ್ಕಾರ ಜಗತ್ತೇ! ಈಗಷ್ಟೇ ಮೊಳಕೆಯೊಡೆದೆ.', 'ಬೆಳಕಿನ ಕಡೆಗೆ ಚಾಚುತ್ತಿದ್ದೇನೆ!', 'ಚಿಕ್ಕವನು, ಆದರೂ ಪ್ರಯತ್ನಿಸುತ್ತಿದ್ದೇನೆ.', 'ಆಕಾಶವನ್ನು ಮೊದಲ ಬಾರಿ ಇಣುಕಿ ನೋಡುತ್ತಿದ್ದೇನೆ.',
      'ಸಿಪ್ಪೆ ಬಿಟ್ಟೆ, ತಲೆ ಎತ್ತಿದೆ.', 'ನಿನ್ನೆಗಿಂತ ಸ್ವಲ್ಪ ಎತ್ತರ.', 'ಚಾಚುತ್ತಿದ್ದೇನೆ, ಚಾಚುತ್ತಿದ್ದೇನೆ.', 'ಹಸಿರು ನನ್ನ ಹೊಸ ಇಷ್ಟದ ಬಣ್ಣ.',
    ],
    first_leaves: [
      'ಎಲೆಗಳು ತೆರೆದಿವೆ, ಬಿಸಿಲು ಬೇಕು.', 'ಪ್ರತಿ ಗಂಟೆಗೂ ಎತ್ತರವಾಗುತ್ತಿದ್ದೇನೆ.', 'ನನ್ನ ಮೊದಲ ನಿಜವಾದ ಎಲೆಗಳನ್ನು ನೋಡಿ.', 'ಇಂದು ನೇರವಾಗಿ ನಿಂತಿದ್ದೇನೆ.',
      'ನಿನ್ನೆಗಿಂತ ಹೆಚ್ಚು ಎಲೆಗಳು. ಎಣಿಸಿ ನೋಡಿ!', 'ಬೆಳಗಿನ ಬೆಳಕನ್ನು ಹೀರುತ್ತಿದ್ದೇನೆ.', 'ಚೆನ್ನಾಗಿ ತುಂಬಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ.', 'ಪ್ರತಿದಿನ ಇನ್ನಷ್ಟು ಹಸಿರಾಗುತ್ತಿದ್ದೇನೆ.',
    ],
    ready: [
      'ನಿಮ್ಮ ತಟ್ಟೆಗೆ ಬಹುತೇಕ ಸಿದ್ಧ.', 'ಪೂರ್ತಿ ಬೆಳೆದಿದ್ದೇನೆ, ಹೆಮ್ಮೆಯಾಗಿದೆ.', 'ಸಿದ್ಧವಾದಾಗ ನನ್ನನ್ನು ಕತ್ತರಿಸಿ.', 'ಕೊಯ್ಲಿನ ದಿನ ಹತ್ತಿರವಾಗಿದೆ.',
      'ಎತ್ತರ, ಹಸಿರು, ಫೋಟೋಗೆ ಸಿದ್ಧ.', 'ನೀವು ಸಿದ್ಧವಾದಾಗ ನಾನೂ ಸಿದ್ಧ.', 'ಪೂರ್ತಿ ಬೆಳೆದುಬಿಟ್ಟೆ.', 'ಇದು ನನ್ನ ಅತ್ಯುತ್ತಮ ರೂಪ.',
    ],
  },
};

export type VoiceWeather = 'hot' | 'humid' | 'cold';

/** Lines for special days. `{n}` is replaced with the streak. Two variants each so they do not repeat. */
const SPECIAL: Record<Locale, { day1: readonly string[]; streak: readonly string[]; quiet: readonly string[] } & Record<VoiceWeather, readonly string[]>> = {
  en: {
    day1: ["Day 1. Let's grow together!", 'Day 1. Thanks for planting me.'],
    streak: ['{n} days of check-ins together. Thank you!', '{n} days in a row. We make a good team.'],
    quiet: ['A slow day for me. A little more light would be lovely.', 'Taking it easy today. I like a bright window.'],
    hot: ['Hot one today. A little shade, please.', 'Warm day! Damp soil, not soggy, please.'],
    humid: ['Sticky air today. A little breeze helps me.', 'Humid day. I like my leaves dry by evening.'],
    cold: ["Cool morning. I'm growing slowly and steadily.", "Chilly today, so I'm taking my time."],
  },
  ta: {
    day1: ['நாள் 1. சேர்ந்து வளர்வோம்!', 'நாள் 1. என்னை விதைத்ததற்கு நன்றி.'],
    streak: ['{n} நாட்கள் தொடர்ந்து சேர்ந்து பதிவு செய்தோம். நன்றி!', 'தொடர்ந்து {n} நாட்கள். நாம் நல்ல அணி.'],
    quiet: ['இன்று எனக்கு மெதுவான நாள். கொஞ்சம் அதிக வெளிச்சம் இருந்தால் நன்றாக இருக்கும்.', 'இன்று நிதானமாக இருக்கிறேன். வெளிச்சமான ஜன்னல் எனக்குப் பிடிக்கும்.'],
    hot: ['இன்று வெப்பமான நாள். கொஞ்சம் நிழல் வேண்டும்.', 'சூடான நாள்! மண் ஈரமாக இருக்கட்டும், சொதசொதப்பாக அல்ல.'],
    humid: ['இன்று காற்றில் ஈரம். சிறிய காற்றோட்டம் எனக்கு உதவும்.', 'ஈரப்பதமான நாள். மாலைக்குள் என் இலைகள் உலர்ந்தால் பிடிக்கும்.'],
    cold: ['குளிர்ந்த காலை. மெதுவாக, சீராக வளர்கிறேன்.', 'இன்று குளிர், அதனால் நிதானமாக வளர்கிறேன்.'],
  },
  kn: {
    day1: ['ದಿನ 1. ಒಟ್ಟಿಗೆ ಬೆಳೆಯೋಣ!', 'ದಿನ 1. ನನ್ನನ್ನು ಬಿತ್ತಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ.'],
    streak: ['{n} ದಿನ ಒಟ್ಟಿಗೆ ಚೆಕ್-ಇನ್. ಧನ್ಯವಾದ!', 'ಸತತ {n} ದಿನ. ನಾವು ಒಳ್ಳೆಯ ತಂಡ.'],
    quiet: ['ಇಂದು ನನಗೆ ನಿಧಾನದ ದಿನ. ಸ್ವಲ್ಪ ಹೆಚ್ಚು ಬೆಳಕು ಸಿಕ್ಕರೆ ಚೆನ್ನಾಗಿರುತ್ತದೆ.', 'ಇಂದು ನಿಧಾನವಾಗಿದ್ದೇನೆ. ಬೆಳಕಿರುವ ಕಿಟಕಿ ನನಗಿಷ್ಟ.'],
    hot: ['ಇಂದು ಬಿಸಿಲು ಜೋರು. ಸ್ವಲ್ಪ ನೆರಳು ಬೇಕು.', 'ಬೆಚ್ಚಗಿನ ದಿನ! ಮಣ್ಣು ತೇವವಾಗಿರಲಿ, ಒದ್ದೆಯಾಗಿ ಅಲ್ಲ.'],
    humid: ['ಇಂದು ಗಾಳಿಯಲ್ಲಿ ತೇವ. ಸ್ವಲ್ಪ ಗಾಳಿ ಆಡಿದರೆ ಸಹಾಯ.', 'ತೇವದ ದಿನ. ಸಂಜೆಯೊಳಗೆ ಎಲೆಗಳು ಒಣಗಿದರೆ ನನಗಿಷ್ಟ.'],
    cold: ['ತಂಪಾದ ಬೆಳಿಗ್ಗೆ. ನಿಧಾನವಾಗಿ, ಸ್ಥಿರವಾಗಿ ಬೆಳೆಯುತ್ತಿದ್ದೇನೆ.', 'ಇಂದು ಚಳಿ, ಹಾಗಾಗಿ ನಿಧಾನವಾಗಿ ಬೆಳೆಯುತ್ತಿದ್ದೇನೆ.'],
  },
};

function hash(seed: string): number {
  let h = 7;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 1_000_003;
  return h;
}

/** Same plant, same day, same caption; the next day moves to the next variant so it never repeats two days running. */
export function dailyVoice(locale: Locale, stage: Stage, day: number, seed = ''): string {
  const list = LIB[locale][stage];
  return list[(hash(seed) + Math.max(0, day)) % list.length] ?? list[0] ?? '';
}

/** A vitality under this reads as a quiet day; the plant asks for light, never claims illness. */
export const QUIET_VITALITY = 50;

/**
 * The full voice: Day 1 says hello; a whole week of check-ins (7, 14, 21…) says thanks; weather speaks up on
 * alternate days so it is not every day; a low vitality makes it a quiet day; otherwise the stage line.
 */
export function plantVoice(o: {
  locale: Locale; stage: Stage; day: number; seed: string; weather?: VoiceWeather | null; vitality?: number | null; streak?: number;
}): string {
  const s = SPECIAL[o.locale];
  const h = hash(o.seed) + Math.max(0, o.day);
  const pick = (list: readonly string[]) => list[h % list.length] ?? list[0] ?? '';
  if (o.day === 1) return pick(s.day1);
  if (o.streak && o.streak > 0 && o.streak % 7 === 0) return pick(s.streak).replace('{n}', String(o.streak));
  if (o.weather && h % 2 === 0) return pick(s[o.weather]);
  if (o.vitality !== null && o.vitality !== undefined && o.vitality < QUIET_VITALITY) return pick(s.quiet);
  return dailyVoice(o.locale, o.stage, o.day, o.seed);
}

/** What a grower types instead of today's line: short, and no contact details (PRD 6.8, 16.1). */
export const VOICE_MAX = 80;
export function checkVoiceEdit(text: string): { ok: true; text: string } | { ok: false; reason: 'empty' | 'too_long' | 'contact' } {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return { ok: false, reason: 'empty' };
  if (t.length > VOICE_MAX) return { ok: false, reason: 'too_long' };
  if (/(\+?\d[\d\s-]{7,}\d)|(https?:\/\/|www\.)|(@[a-z0-9_.]{2,})/i.test(t)) return { ok: false, reason: 'contact' };
  return { ok: true, text: t };
}

/** Every caption, for the consistency test (same count per stage in every language). */
export const VOICE_LIBRARY = LIB;
export const VOICE_SPECIAL = SPECIAL;
