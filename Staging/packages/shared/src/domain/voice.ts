/**
 * The plant's daily voice (PRD 6.8): short captions from a rule-based template library, keyed by stage and day.
 * No AI cost, no health or medical claims. Part 20 grows this to 8 variants a stage and adds weather and streak;
 * the admin can edit the library later. Tamil and Kannada are drafts until native speakers review them.
 */
import type { Locale } from '../theme/tokens.ts';
import type { Stage } from '../services/types.ts';

const LIB: Record<Locale, Record<Stage, readonly string[]>> = {
  en: {
    sown: ['Tucked in and dreaming green.', 'Something is stirring under here.', 'Resting today. Big plans tomorrow.'],
    sprouted: ['Hello, world! I just popped up.', 'I am stretching toward the light!', 'Tiny, but trying my best.'],
    first_leaves: ['Leaves open, sun please.', 'Getting taller every hour.', 'Look at my first true leaves.'],
    ready: ['Almost ready for your plate.', 'Fully grown and feeling proud.', 'Snip me when you are ready.'],
  },
  ta: {
    sown: ['மண்ணுக்குள் பச்சைக் கனவு காண்கிறேன்.', 'இங்கே கீழே ஏதோ அசைகிறது.', 'இன்று ஓய்வு. நாளை பெரிய திட்டம்.'],
    sprouted: ['வணக்கம் உலகமே! இப்போதுதான் முளைத்தேன்.', 'வெளிச்சத்தை நோக்கி நீள்கிறேன்!', 'சின்னவன்தான், ஆனால் முயல்கிறேன்.'],
    first_leaves: ['இலைகள் திறந்தன, வெயில் வேண்டும்.', 'ஒவ்வொரு மணி நேரமும் உயர்கிறேன்.', 'என் முதல் உண்மை இலைகளைப் பாருங்கள்.'],
    ready: ['உங்கள் தட்டுக்குக் கிட்டத்தட்ட தயார்.', 'முழுதாக வளர்ந்தேன், பெருமையாக இருக்கிறது.', 'தயாரானதும் என்னை நறுக்குங்கள்.'],
  },
  kn: {
    sown: ['ಮಣ್ಣಿನೊಳಗೆ ಹಸಿರು ಕನಸು ಕಾಣುತ್ತಿದ್ದೇನೆ.', 'ಇಲ್ಲಿ ಕೆಳಗೆ ಏನೋ ಚಲಿಸುತ್ತಿದೆ.', 'ಇಂದು ವಿಶ್ರಾಂತಿ. ನಾಳೆ ದೊಡ್ಡ ಯೋಜನೆ.'],
    sprouted: ['ನಮಸ್ಕಾರ ಜಗತ್ತೇ! ಈಗಷ್ಟೇ ಮೊಳಕೆಯೊಡೆದೆ.', 'ಬೆಳಕಿನ ಕಡೆಗೆ ಚಾಚುತ್ತಿದ್ದೇನೆ!', 'ಚಿಕ್ಕವನು, ಆದರೂ ಪ್ರಯತ್ನಿಸುತ್ತಿದ್ದೇನೆ.'],
    first_leaves: ['ಎಲೆಗಳು ತೆರೆದಿವೆ, ಬಿಸಿಲು ಬೇಕು.', 'ಪ್ರತಿ ಗಂಟೆಗೂ ಎತ್ತರವಾಗುತ್ತಿದ್ದೇನೆ.', 'ನನ್ನ ಮೊದಲ ನಿಜವಾದ ಎಲೆಗಳನ್ನು ನೋಡಿ.'],
    ready: ['ನಿಮ್ಮ ತಟ್ಟೆಗೆ ಬಹುತೇಕ ಸಿದ್ಧ.', 'ಪೂರ್ತಿ ಬೆಳೆದಿದ್ದೇನೆ, ಹೆಮ್ಮೆಯಾಗಿದೆ.', 'ಸಿದ್ಧವಾದಾಗ ನನ್ನನ್ನು ಕತ್ತರಿಸಿ.'],
  },
};

/** Same plant, same day, same caption; the next day moves to the next variant so it never repeats two days running. */
export function dailyVoice(locale: Locale, stage: Stage, day: number, seed = ''): string {
  const list = LIB[locale][stage];
  let h = 7;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 1_000_003;
  return list[(h + Math.max(0, day)) % list.length] ?? list[0] ?? '';
}

/** Every caption, for the consistency test (same count per stage in every language). */
export const VOICE_LIBRARY = LIB;
