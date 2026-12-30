/**
 * Ask a farmer v1 sample (30 Dec 2026). Questions and answers in English, Tamil and Kannada; the Tamil and Kannada
 * are drafts for a native speaker and the farmers are sample people, to be replaced before launch.
 */
import type { PlantId } from '../../domain/plants.ts';

type L3 = Record<'en' | 'ta' | 'kn', string>;

/** Who answers (ids from sampleExperts) and how many in all, for "Murugan, Kavitha and 4 more". */
export const ASK_FARMER_IDS = ['e_murugan', 'e_kavitha', 'e_shruthi'] as const;
export const ASK_FARMERS_TOTAL = 6;

export const SAMPLE_ASK_ANSWERED: Array<{ id: string; plantId: PlantId | null; by: (typeof ASK_FARMER_IDS)[number]; question: L3; answer: L3; meToo: number; daysAgo: number }> = [
  {
    id: 'a_moong', plantId: 'moong', by: 'e_murugan', meToo: 21, daysAgo: 3,
    question: { en: 'How do I stop my moong sprouts smelling sour?', ta: 'என் பாசிப்பயறு முளைகள் புளிப்பு வாசனை வராமல் எப்படித் தடுப்பது?', kn: 'ನನ್ನ ಹೆಸರುಕಾಳು ಮೊಳಕೆ ಹುಳಿ ವಾಸನೆ ಬರದಂತೆ ಹೇಗೆ ತಡೆಯುವುದು?' },
    answer: { en: 'Rinse twice a day and drain them fully. Sour means they sat in water.', ta: 'தினமும் இருமுறை அலசி, நீரை முழுதாக வடியுங்கள். புளிப்பு என்றால் நீரில் ஊறிக் கிடந்தன.', kn: 'ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ ತೊಳೆದು ನೀರನ್ನು ಪೂರ್ತಿ ಬಸಿಯಿರಿ. ಹುಳಿ ಎಂದರೆ ನೀರಿನಲ್ಲಿ ನಿಂತಿದ್ದವು.' },
  },
  {
    id: 'a_mustard_pale', plantId: 'mustard', by: 'e_kavitha', meToo: 9, daysAgo: 1,
    question: { en: 'Why are my mustard leaves pale and leaning?', ta: 'என் கடுகு இலைகள் ஏன் வெளிறி சாய்கின்றன?', kn: 'ನನ್ನ ಸಾಸಿವೆ ಎಲೆಗಳು ಏಕೆ ಮಸುಕಾಗಿ ಬಾಗುತ್ತಿವೆ?' },
    answer: { en: 'They want more light. Move the tray to the brightest window and turn it each day.', ta: 'அவற்றுக்கு இன்னும் வெளிச்சம் வேண்டும். தட்டை வெளிச்சமான ஜன்னலுக்கு நகர்த்தி, தினமும் திருப்புங்கள்.', kn: 'ಅವಕ್ಕೆ ಇನ್ನಷ್ಟು ಬೆಳಕು ಬೇಕು. ಟ್ರೇಯನ್ನು ಬೆಳಕಿನ ಕಿಟಕಿಗೆ ಸರಿಸಿ, ಪ್ರತಿದಿನ ತಿರುಗಿಸಿ.' },
  },
  {
    id: 'a_methi_north', plantId: 'methi', by: 'e_shruthi', meToo: 11, daysAgo: 5,
    question: { en: 'Is a north-facing balcony enough light for methi?', ta: 'வடக்கு நோக்கிய பால்கனி வெந்தயத்துக்குப் போதுமான வெளிச்சமா?', kn: 'ಉತ್ತರಕ್ಕೆ ಮುಖ ಮಾಡಿದ ಬಾಲ್ಕನಿ ಮೆಂತ್ಯಕ್ಕೆ ಸಾಕಷ್ಟು ಬೆಳಕೇ?' },
    answer: { en: 'Yes, if it gets about 4 hours of bright shade. Grow it as microgreens there, not full leaves.', ta: 'ஆம், சுமார் 4 மணி நேரம் பிரகாசமான நிழல் கிடைத்தால். அங்கே முழு இலையாக அல்ல, நுண்கீரையாக வளருங்கள்.', kn: 'ಹೌದು, ಸುಮಾರು 4 ಗಂಟೆ ಪ್ರಕಾಶಮಾನ ನೆರಳು ಸಿಕ್ಕರೆ. ಅಲ್ಲಿ ಪೂರ್ಣ ಎಲೆಯಾಗಿ ಅಲ್ಲ, ಮೈಕ್ರೋಗ್ರೀನ್ ಆಗಿ ಬೆಳೆಸಿ.' },
  },
  {
    id: 'a_palak_pot', plantId: 'palak', by: 'e_murugan', meToo: 15, daysAgo: 8,
    question: { en: 'How deep should a pot be for palak on a small balcony?', ta: 'சிறிய பால்கனியில் பாலக்கீரைக்குத் தொட்டி எவ்வளவு ஆழம் வேண்டும்?', kn: 'ಸಣ್ಣ ಬಾಲ್ಕನಿಯಲ್ಲಿ ಪಾಲಕ್‌ಗೆ ಕುಂಡ ಎಷ್ಟು ಆಳ ಇರಬೇಕು?' },
    answer: { en: 'About 15 cm is enough. Wider matters more than deeper, so pick a shallow, wide tub.', ta: 'சுமார் 15 செ.மீ. போதும். ஆழத்தை விட அகலம் முக்கியம், அதனால் அகலமான தட்டையான தொட்டி எடுங்கள்.', kn: 'ಸುಮಾರು 15 ಸೆಂ.ಮೀ. ಸಾಕು. ಆಳಕ್ಕಿಂತ ಅಗಲ ಮುಖ್ಯ, ಹಾಗಾಗಿ ಅಗಲವಾದ ತಗ್ಗಿನ ತೊಟ್ಟಿ ಆರಿಸಿ.' },
  },
  {
    id: 'a_keerai_even', plantId: 'keerai', by: 'e_kavitha', meToo: 6, daysAgo: 12,
    question: { en: 'Why do my keerai seeds sprout so unevenly?', ta: 'என் கீரை விதைகள் ஏன் சீராக முளைக்கவில்லை?', kn: 'ನನ್ನ ಕೀರೆ ಬೀಜಗಳು ಏಕೆ ಸಮವಾಗಿ ಮೊಳೆಯುತ್ತಿಲ್ಲ?' },
    answer: { en: 'The seeds are tiny, so mix them with dry sand before sowing and press them in lightly.', ta: 'விதைகள் மிகச் சிறியவை, விதைக்கும் முன் உலர்ந்த மணலுடன் கலந்து மெதுவாக அழுத்துங்கள்.', kn: 'ಬೀಜಗಳು ತುಂಬಾ ಸಣ್ಣವು, ಬಿತ್ತುವ ಮೊದಲು ಒಣ ಮರಳಿನೊಂದಿಗೆ ಬೆರೆಸಿ ಮೆಲ್ಲಗೆ ಒತ್ತಿ.' },
  },
];

/** Your own earlier question, already answered: the page opens on its answer. */
export const SAMPLE_ASK_MINE = {
  id: 'm_sour', plantId: 'mustard' as PlantId, day: 4, by: 'e_murugan' as const, daysAgo: 2,
  question: { en: 'Why does my mustard tray smell sour by day 4?', ta: 'என் கடுகு தட்டு 4-ஆம் நாளில் ஏன் புளிப்பு வாசனை அடிக்கிறது?', kn: 'ನನ್ನ ಸಾಸಿವೆ ಟ್ರೇ 4ನೇ ದಿನಕ್ಕೆ ಏಕೆ ಹುಳಿ ವಾಸನೆ ಬರುತ್ತಿದೆ?' } as L3,
  answer: { en: 'Too much water. Drain the tray fully and mist only once a day.', ta: 'நீர் அதிகம். தட்டை முழுதாக வடித்து, தினமும் ஒருமுறை மட்டும் தெளியுங்கள்.', kn: 'ನೀರು ಹೆಚ್ಚಾಗಿದೆ. ಟ್ರೇಯನ್ನು ಪೂರ್ತಿ ಬಸಿದು, ದಿನಕ್ಕೆ ಒಮ್ಮೆ ಮಾತ್ರ ಸಿಂಪಡಿಸಿ.' } as L3,
};
