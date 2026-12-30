/**
 * Grow Talk sample content, in the exact shape the server sends (`parseTalkCatalog` reads it like real content).
 * The ten categories are the same for every plant; each plant group (microgreens, leafy greens, herbs, fruiting
 * plants) has its own wording of the ten questions, with the plant's name filled in. Admin can change any of this
 * on the server; the app needs no update. Tamil and Kannada are drafts until a native speaker reviews them.
 * Experts here are sample people with generic roles, not real institutes.
 */
import { PLANTS, type PlantId } from '../../domain/plants.ts';

type T3 = { en: string; ta: string; kn: string };
const t3 = (en: string, ta: string, kn: string): T3 => ({ en, ta, kn });

export const TALK_CATEGORIES: Array<{ key: string; order: number; icon: string; title: T3 }> = [
  { key: 'seeds', order: 1, icon: 'seedling-outline', title: t3('Seeds and soaking', 'விதையும் ஊறவைத்தலும்', 'ಬೀಜ ಮತ್ತು ನೆನೆಸುವಿಕೆ') },
  { key: 'medium', order: 2, icon: 'pot-outline', title: t3('Tray, soil and cocopeat', 'தட்டு, மண், தேங்காய் நார்க்கழிவு', 'ಟ್ರೇ, ಮಣ್ಣು ಮತ್ತು ಕೊಕೊಪೀಟ್') },
  { key: 'water', order: 3, icon: 'water-outline', title: t3('Watering', 'நீர்ப்பாசனம்', 'ನೀರುಣಿಸುವಿಕೆ') },
  { key: 'light', order: 4, icon: 'sunny-outline', title: t3('Light and place', 'வெளிச்சமும் இடமும்', 'ಬೆಳಕು ಮತ್ತು ಜಾಗ') },
  { key: 'normal', order: 5, icon: 'help-outline', title: t3('What is normal, day by day', 'நாளுக்கு நாள் எது இயல்பு', 'ದಿನದಿಂದ ದಿನಕ್ಕೆ ಯಾವುದು ಸಹಜ') },
  { key: 'mould', order: 6, icon: 'alert-circle-outline', title: t3('Mould and rot', 'பூஞ்சையும் அழுகலும்', 'ಬೂಷ್ಟು ಮತ್ತು ಕೊಳೆತ') },
  { key: 'pests', order: 7, icon: 'bug-outline', title: t3('Pests and visitors', 'பூச்சிகளும் விருந்தாளிகளும்', 'ಕೀಟಗಳು ಮತ್ತು ಅತಿಥಿಗಳು') },
  { key: 'season', order: 8, icon: 'partly-sunny-outline', title: t3('Weather and season', 'வானிலையும் பருவமும்', 'ಹವಾಮಾನ ಮತ್ತು ಋತು') },
  { key: 'harvest', order: 9, icon: 'scissors-outline', title: t3('Harvest and storage', 'அறுவடையும் சேமிப்பும்', 'ಕೊಯ್ಲು ಮತ್ತು ಸಂಗ್ರಹ') },
  { key: 'recipes', order: 10, icon: 'restaurant-outline', title: t3('Eating and recipes', 'சாப்பிடுவதும் சமையலும்', 'ತಿನ್ನುವುದು ಮತ್ತು ಅಡುಗೆ') },
];

type Group = 'micro' | 'leafy' | 'herb' | 'fruit';
const GROUP: Record<PlantId, Group> = {
  mustard: 'micro', sunflower: 'micro', methi: 'micro', radish: 'micro', moong: 'micro', onion: 'micro', wheatgrass: 'micro',
  coriander: 'leafy', palak: 'leafy', keerai: 'leafy', pudina: 'leafy',
  tulsi: 'herb', curry: 'herb', lemongrass: 'herb',
  chilli: 'fruit', ctomato: 'fruit', okra: 'fruit', brinjal: 'fruit',
};

/** The ten questions per group, `{plant}` filled with the plant's name in that language. */
const QUESTIONS: Record<Group, Record<string, T3>> = {
  micro: {
    seeds: t3('How long should I soak {plant} seeds?', '{plant} விதைகளை எவ்வளவு நேரம் ஊறவைக்க வேண்டும்?', '{plant} ಬೀಜಗಳನ್ನು ಎಷ್ಟು ಹೊತ್ತು ನೆನೆಸಬೇಕು?'),
    medium: t3('Cocopeat, soil or tissue: what works best?', 'தேங்காய் நார்க்கழிவு, மண் அல்லது திசுத்தாள்: எது சிறந்தது?', 'ಕೊಕೊಪೀಟ್, ಮಣ್ಣು ಅಥವಾ ಟಿಶ್ಯೂ: ಯಾವುದು ಉತ್ತಮ?'),
    water: t3('How do I water without making it soggy?', 'சொதசொதப்பாகாமல் எப்படி நீர் ஊற்றுவது?', 'ಕೆಸರಾಗದಂತೆ ಹೇಗೆ ನೀರು ಹಾಕುವುದು?'),
    light: t3('Is my balcony light enough?', 'என் பால்கனி வெளிச்சம் போதுமா?', 'ನನ್ನ ಬಾಲ್ಕನಿಯ ಬೆಳಕು ಸಾಕೇ?'),
    normal: t3('Day 3: is this white fuzz on the roots OK?', '3ஆம் நாள்: வேர்களில் உள்ள இந்த வெள்ளை இழை சரியா?', '3ನೇ ದಿನ: ಬೇರುಗಳ ಮೇಲಿನ ಈ ಬಿಳಿ ನಾರು ಸರಿಯೇ?'),
    mould: t3('Mould or root hairs, and how do I save the tray?', 'பூஞ்சையா வேர் முடியா, தட்டை எப்படிக் காப்பது?', 'ಬೂಷ್ಟೋ ಬೇರಿನ ಕೂದಲೋ, ಟ್ರೇಯನ್ನು ಹೇಗೆ ಉಳಿಸುವುದು?'),
    pests: t3('Ants and tiny flies: what is safe indoors?', 'எறும்புகளும் சிறு ஈக்களும்: வீட்டுக்குள் எது பாதுகாப்பானது?', 'ಇರುವೆಗಳು ಮತ್ತು ಸಣ್ಣ ನೊಣಗಳು: ಮನೆಯೊಳಗೆ ಯಾವುದು ಸುರಕ್ಷಿತ?'),
    season: t3('Summer heat or the monsoon: what changes?', 'கோடை வெப்பமா மழைக்காலமா: என்ன மாறும்?', 'ಬೇಸಿಗೆಯ ಬಿಸಿಲೋ ಮಳೆಗಾಲವೋ: ಏನು ಬದಲಾಗುತ್ತದೆ?'),
    harvest: t3('When do I cut it, and how long does it keep?', 'எப்போது அறுக்க வேண்டும், எவ்வளவு நாள் வைத்திருக்கலாம்?', 'ಯಾವಾಗ ಕತ್ತರಿಸಬೇಕು, ಎಷ್ಟು ದಿನ ಇಡಬಹುದು?'),
    recipes: t3('How do you eat {plant}?', '{plant} எப்படிச் சாப்பிடுகிறீர்கள்?', '{plant} ಹೇಗೆ ತಿನ್ನುತ್ತೀರಿ?'),
  },
  leafy: {
    seeds: t3('Seeds or cuttings: how do I start {plant}?', 'விதையா தண்டா: {plant} எப்படித் தொடங்குவது?', 'ಬೀಜವೋ ಕಡ್ಡಿಯೋ: {plant} ಹೇಗೆ ಆರಂಭಿಸುವುದು?'),
    medium: t3('What potting mix and pot depth does it need?', 'எந்த மண் கலவையும் எவ்வளவு ஆழமான தொட்டியும் தேவை?', 'ಯಾವ ಮಣ್ಣಿನ ಮಿಶ್ರಣ ಮತ್ತು ಎಷ್ಟು ಆಳದ ಕುಂಡ ಬೇಕು?'),
    water: t3('How often should I water it?', 'எத்தனை முறை நீர் ஊற்ற வேண்டும்?', 'ಎಷ್ಟು ಬಾರಿ ನೀರು ಹಾಕಬೇಕು?'),
    light: t3('How many hours of sun does it need?', 'எத்தனை மணி நேரம் வெயில் தேவை?', 'ಎಷ್ಟು ಗಂಟೆ ಬಿಸಿಲು ಬೇಕು?'),
    normal: t3('Pale or leggy leaves: is that normal?', 'வெளிர் அல்லது நீண்ட இலைகள்: இது இயல்பா?', 'ಬಿಳಿಚಿದ ಅಥವಾ ಉದ್ದ ಎಲೆಗಳು: ಇದು ಸಹಜವೇ?'),
    mould: t3('Yellow leaves or rot at the base: what do I do?', 'மஞ்சள் இலைகள் அல்லது அடியில் அழுகல்: என்ன செய்வது?', 'ಹಳದಿ ಎಲೆಗಳು ಅಥವಾ ಬುಡದಲ್ಲಿ ಕೊಳೆತ: ಏನು ಮಾಡುವುದು?'),
    pests: t3('Holes in the leaves: who is eating them?', 'இலைகளில் துளைகள்: யார் சாப்பிடுகிறார்கள்?', 'ಎಲೆಗಳಲ್ಲಿ ರಂಧ್ರಗಳು: ಯಾರು ತಿನ್ನುತ್ತಿದ್ದಾರೆ?'),
    season: t3('It flowers in the heat: how do I keep it going?', 'வெப்பத்தில் பூத்துவிடுகிறது: தொடர்ந்து வளர என்ன செய்வது?', 'ಬಿಸಿಲಿಗೆ ಹೂ ಬಿಡುತ್ತದೆ: ಮುಂದುವರಿಸಲು ಏನು ಮಾಡುವುದು?'),
    harvest: t3('How do I harvest so it grows back?', 'மீண்டும் வளரும்படி எப்படி அறுவடை செய்வது?', 'ಮತ್ತೆ ಬೆಳೆಯುವಂತೆ ಹೇಗೆ ಕೊಯ್ಲು ಮಾಡುವುದು?'),
    recipes: t3('Your favourite {plant} dish?', 'உங்களுக்குப் பிடித்த {plant} உணவு எது?', 'ನಿಮ್ಮ ಮೆಚ್ಚಿನ {plant} ಖಾದ್ಯ ಯಾವುದು?'),
  },
  herb: {
    seeds: t3('Seed, cutting or sapling: which is easiest?', 'விதை, தண்டு அல்லது நாற்று: எது எளிது?', 'ಬೀಜ, ಕಡ್ಡಿ ಅಥವಾ ಸಸಿ: ಯಾವುದು ಸುಲಭ?'),
    medium: t3('Which pot size and soil suit it?', 'எந்தத் தொட்டி அளவும் மண்ணும் பொருந்தும்?', 'ಯಾವ ಕುಂಡದ ಗಾತ್ರ ಮತ್ತು ಮಣ್ಣು ಸೂಕ್ತ?'),
    water: t3('How much water, and how do I know it is thirsty?', 'எவ்வளவு நீர், தாகமாக இருப்பதை எப்படி அறிவது?', 'ಎಷ್ಟು ನೀರು, ಬಾಯಾರಿದೆ ಎಂದು ಹೇಗೆ ತಿಳಿಯುವುದು?'),
    light: t3('Full sun or half shade on a balcony?', 'பால்கனியில் முழு வெயிலா அரை நிழலா?', 'ಬಾಲ್ಕನಿಯಲ್ಲಿ ಪೂರ್ಣ ಬಿಸಿಲೋ ಅರೆ ನೆರಳೋ?'),
    normal: t3('Slow growth in the first month: is that normal?', 'முதல் மாதத்தில் மெதுவான வளர்ச்சி: இது இயல்பா?', 'ಮೊದಲ ತಿಂಗಳಲ್ಲಿ ನಿಧಾನ ಬೆಳವಣಿಗೆ: ಇದು ಸಹಜವೇ?'),
    mould: t3('Black spots or drooping: what is wrong?', 'கருப்புப் புள்ளிகள் அல்லது வாடல்: என்ன பிரச்சனை?', 'ಕಪ್ಪು ಚುಕ್ಕೆಗಳು ಅಥವಾ ಬಾಡುವಿಕೆ: ಏನು ತೊಂದರೆ?'),
    pests: t3('Mealybugs and aphids: what really works?', 'மாவுப்பூச்சியும் அசுவினியும்: உண்மையில் எது பலன் தரும்?', 'ಹಿಟ್ಟು ತಿಗಣೆ ಮತ್ತು ಗಿಡಹೇನು: ನಿಜವಾಗಿ ಯಾವುದು ಕೆಲಸ ಮಾಡುತ್ತದೆ?'),
    season: t3('Caring for it in the monsoon and the cool season', 'மழைக்காலத்திலும் குளிர்காலத்திலும் பராமரிப்பு', 'ಮಳೆಗಾಲ ಮತ್ತು ಚಳಿಗಾಲದಲ್ಲಿ ಆರೈಕೆ'),
    harvest: t3('How do I pinch or pick so it gets bushier?', 'அடர்த்தியாக வளர எப்படிக் கிள்ளுவது அல்லது பறிப்பது?', 'ದಟ್ಟವಾಗಿ ಬೆಳೆಯಲು ಹೇಗೆ ಚಿವುಟುವುದು ಅಥವಾ ಕೀಳುವುದು?'),
    recipes: t3('How do you use {plant} at home?', 'வீட்டில் {plant} எப்படிப் பயன்படுத்துகிறீர்கள்?', 'ಮನೆಯಲ್ಲಿ {plant} ಹೇಗೆ ಬಳಸುತ್ತೀರಿ?'),
  },
  fruit: {
    seeds: t3('How do I start {plant} seeds in a tray?', '{plant} விதைகளைத் தட்டில் எப்படி முளைக்க வைப்பது?', '{plant} ಬೀಜಗಳನ್ನು ಟ್ರೇಯಲ್ಲಿ ಹೇಗೆ ಮೊಳಕೆಯೊಡೆಸುವುದು?'),
    medium: t3('Grow bag or pot, and what mix?', 'வளர்ப்புப் பையா தொட்டியா, எந்தக் கலவை?', 'ಗ್ರೋ ಬ್ಯಾಗೋ ಕುಂಡವೋ, ಯಾವ ಮಿಶ್ರಣ?'),
    water: t3('Watering once it starts flowering', 'பூக்கத் தொடங்கியதும் நீர்ப்பாசனம்', 'ಹೂ ಬಿಡಲು ಆರಂಭಿಸಿದ ಮೇಲೆ ನೀರು'),
    light: t3('Is six hours of balcony sun enough?', 'பால்கனியில் ஆறு மணி நேர வெயில் போதுமா?', 'ಬಾಲ್ಕನಿಯಲ್ಲಿ ಆರು ಗಂಟೆ ಬಿಸಿಲು ಸಾಕೇ?'),
    normal: t3('Flowers drop before fruit: is that normal?', 'காய்க்கும் முன் பூக்கள் உதிர்கின்றன: இது இயல்பா?', 'ಕಾಯಿ ಬರುವ ಮೊದಲು ಹೂಗಳು ಉದುರುತ್ತವೆ: ಇದು ಸಹಜವೇ?'),
    mould: t3('Leaf curl or wilting: what is the cause?', 'இலைச் சுருள் அல்லது வாடல்: காரணம் என்ன?', 'ಎಲೆ ಮುದುಡುವಿಕೆ ಅಥವಾ ಬಾಡುವಿಕೆ: ಕಾರಣ ಏನು?'),
    pests: t3('Whiteflies, mites and fruit borers: what is safe?', 'வெள்ளை ஈ, சிலந்திப்பேன், காய்த்துளைப்பான்: எது பாதுகாப்பானது?', 'ಬಿಳಿ ನೊಣ, ನುಸಿ, ಕಾಯಿ ಕೊರಕ: ಯಾವುದು ಸುರಕ್ಷಿತ?'),
    season: t3('Which month should I sow in my city?', 'என் நகரில் எந்த மாதம் விதைக்க வேண்டும்?', 'ನನ್ನ ನಗರದಲ್ಲಿ ಯಾವ ತಿಂಗಳು ಬಿತ್ತಬೇಕು?'),
    harvest: t3('When is it ripe, and how do I pick it?', 'எப்போது பழுக்கும், எப்படிப் பறிப்பது?', 'ಯಾವಾಗ ಹಣ್ಣಾಗುತ್ತದೆ, ಹೇಗೆ ಕೀಳುವುದು?'),
    recipes: t3('Your best home-grown {plant} recipe?', 'வீட்டில் வளர்த்த {plant} கொண்டு உங்கள் சிறந்த சமையல்?', 'ಮನೆಯಲ್ಲಿ ಬೆಳೆದ {plant} ನಿಂದ ನಿಮ್ಮ ಅತ್ಯುತ್ತಮ ಅಡುಗೆ?'),
  },
};

/** One reference picture per category: what normal looks like next to the problem. */
const PICTURES: Record<string, { normal: T3; problem: T3 }> = {
  seeds: { normal: t3('Plump, soaked seeds', 'ஊறிய, பருத்த விதைகள்', 'ನೆನೆದು ಉಬ್ಬಿದ ಬೀಜಗಳು'), problem: t3('Sour or dry seeds', 'புளித்த அல்லது உலர்ந்த விதைகள்', 'ಹುಳಿ ಅಥವಾ ಒಣ ಬೀಜಗಳು') },
  medium: { normal: t3('Damp and crumbly', 'ஈரமாக, உதிரியாக', 'ತೇವ ಮತ್ತು ಉದುರು'), problem: t3('Wet and packed', 'நனைந்து இறுகி', 'ಒದ್ದೆ ಮತ್ತು ಗಟ್ಟಿ') },
  water: { normal: t3('Moist, not shiny', 'ஈரம், பளபளப்பு இல்லை', 'ತೇವ, ಹೊಳಪಿಲ್ಲ'), problem: t3('Standing water', 'தேங்கிய நீர்', 'ನಿಂತ ನೀರು') },
  light: { normal: t3('Short, sturdy stems', 'குட்டையான, உறுதியான தண்டுகள்', 'ಗಿಡ್ಡ, ಗಟ್ಟಿ ಕಾಂಡಗಳು'), problem: t3('Tall, leaning stems', 'நீண்டு சாயும் தண்டுகள்', 'ಉದ್ದ, ವಾಲುವ ಕಾಂಡಗಳು') },
  normal: { normal: t3('Fine white root hairs', 'மெல்லிய வெள்ளை வேர் முடி', 'ತೆಳು ಬಿಳಿ ಬೇರಿನ ಕೂದಲು'), problem: t3('Grey, cottony fuzz', 'சாம்பல் நிற பஞ்சு இழை', 'ಬೂದು, ಹತ್ತಿಯಂಥ ನಾರು') },
  mould: { normal: t3('Clean stems', 'சுத்தமான தண்டுகள்', 'ಸ್ವಚ್ಛ ಕಾಂಡಗಳು'), problem: t3('Mould spreading', 'பரவும் பூஞ்சை', 'ಹರಡುತ್ತಿರುವ ಬೂಷ್ಟು') },
  pests: { normal: t3('Clean leaves', 'சுத்தமான இலைகள்', 'ಸ್ವಚ್ಛ ಎಲೆಗಳು'), problem: t3('Holes and sticky spots', 'துளைகளும் ஒட்டும் புள்ளிகளும்', 'ರಂಧ್ರಗಳು ಮತ್ತು ಅಂಟು ಚುಕ್ಕೆಗಳು') },
  season: { normal: t3('Shaded at noon', 'மதியம் நிழலில்', 'ಮಧ್ಯಾಹ್ನ ನೆರಳಿನಲ್ಲಿ'), problem: t3('Scorched edges', 'கருகிய ஓரங்கள்', 'ಸುಟ್ಟ ಅಂಚುಗಳು') },
  harvest: { normal: t3('Ready: first true leaves', 'தயார்: முதல் உண்மை இலைகள்', 'ಸಿದ್ಧ: ಮೊದಲ ನಿಜ ಎಲೆಗಳು'), problem: t3('Too late: tough, bitter', 'தாமதம்: கடினம், கசப்பு', 'ತಡ: ಗಟ್ಟಿ, ಕಹಿ') },
  recipes: { normal: t3('Fresh, bright greens', 'பசுமையான புதிய கீரை', 'ತಾಜಾ, ಹಸಿರು ಸೊಪ್ಪು'), problem: t3('Limp, yellowing greens', 'வாடி மஞ்சளாகும் கீரை', 'ಬಾಡಿ ಹಳದಿಯಾದ ಸೊಪ್ಪು') },
};

/** Symptom chips: a text-only forum still lets a question say exactly what the tray looks like. */
const SYM: Record<string, T3> = {
  white_fuzz: t3('White fuzz', 'வெள்ளை இழை', 'ಬಿಳಿ ನಾರು'),
  grey_fuzz: t3('Grey fuzz', 'சாம்பல் இழை', 'ಬೂದು ನಾರು'),
  near_roots: t3('Near the roots', 'வேர் அருகே', 'ಬೇರಿನ ಬಳಿ'),
  on_stems: t3('On the stems', 'தண்டுகளில்', 'ಕಾಂಡಗಳ ಮೇಲೆ'),
  spreading: t3('Spreading', 'பரவுகிறது', 'ಹರಡುತ್ತಿದೆ'),
  musty: t3('Musty smell', 'மக்கிய வாசனை', 'ಮುಗ್ಗಲು ವಾಸನೆ'),
  no_smell: t3('No smell', 'வாசனை இல்லை', 'ವಾಸನೆ ಇಲ್ಲ'),
  yellow: t3('Yellow leaves', 'மஞ்சள் இலைகள்', 'ಹಳದಿ ಎಲೆಗಳು'),
  holes: t3('Holes', 'துளைகள்', 'ರಂಧ್ರಗಳು'),
  sticky: t3('Sticky leaves', 'ஒட்டும் இலைகள்', 'ಅಂಟು ಎಲೆಗಳು'),
  tiny_flies: t3('Tiny flies', 'சிறு ஈக்கள்', 'ಸಣ್ಣ ನೊಣಗಳು'),
  wilting: t3('Wilting', 'வாடுகிறது', 'ಬಾಡುತ್ತಿದೆ'),
};
const SYMPTOMS_FOR: Record<string, string[]> = {
  normal: ['white_fuzz', 'grey_fuzz', 'near_roots', 'on_stems', 'no_smell', 'musty'],
  mould: ['grey_fuzz', 'white_fuzz', 'spreading', 'musty', 'on_stems', 'yellow', 'wilting'],
  pests: ['holes', 'sticky', 'tiny_flies', 'yellow', 'wilting'],
};

const KAVITHA = { by: 'Dr. Kavitha Rao', org: 'Horticulturist, Bengaluru' };
const MURUGAN = { by: 'Murugan K.', org: 'Farmer, Coimbatore' };

/** "What growers agree on" for the microgreen rooms; the other groups wait for an expert (the room says so). */
const SUMMARIES: Record<string, { text: T3; who: { by: string; org: string } }> = {
  seeds: { who: KAVITHA, text: t3(
    'Most seeds want a 4 to 8 hour soak; tiny ones like mustard need none. Rinse, drain and sow the same day.',
    'பெரும்பாலான விதைகளுக்கு 4 முதல் 8 மணி நேரம் ஊறல் போதும்; கடுகு போன்ற சிறு விதைகளுக்குத் தேவையில்லை. அலசி, வடித்து, அன்றே விதையுங்கள்.',
    'ಹೆಚ್ಚಿನ ಬೀಜಗಳಿಗೆ 4 ರಿಂದ 8 ಗಂಟೆ ನೆನೆಸಿದರೆ ಸಾಕು; ಸಾಸಿವೆಯಂಥ ಸಣ್ಣ ಬೀಜಗಳಿಗೆ ಬೇಡ. ತೊಳೆದು, ಬಸಿದು, ಅದೇ ದಿನ ಬಿತ್ತಿ.') },
  medium: { who: KAVITHA, text: t3(
    'Cocopeat or fine soil about 2 cm deep, damp like a squeezed sponge. Tissue works but dries fast.',
    'சுமார் 2 செ.மீ தேங்காய் நார்க்கழிவு அல்லது மென்மண், பிழிந்த பஞ்சு போல ஈரமாக. திசுத்தாளும் பயன்படும், ஆனால் விரைவில் உலரும்.',
    'ಸುಮಾರು 2 ಸೆಂ.ಮೀ ಕೊಕೊಪೀಟ್ ಅಥವಾ ನಯವಾದ ಮಣ್ಣು, ಹಿಂಡಿದ ಸ್ಪಾಂಜಿನಷ್ಟು ತೇವ. ಟಿಶ್ಯೂ ಕೂಡ ಆಗುತ್ತದೆ, ಆದರೆ ಬೇಗ ಒಣಗುತ್ತದೆ.') },
  water: { who: MURUGAN, text: t3(
    'Mist twice a day until Day 3, then water from below for 10 minutes and tip the rest out.',
    '3ஆம் நாள் வரை தினமும் இருமுறை தெளியுங்கள்; பிறகு 10 நிமிடம் அடியிலிருந்து நீர் கொடுத்து மீதியைக் கொட்டுங்கள்.',
    '3ನೇ ದಿನದವರೆಗೆ ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ ಸಿಂಪಡಿಸಿ; ನಂತರ 10 ನಿಮಿಷ ಕೆಳಗಿನಿಂದ ನೀರು ಕೊಟ್ಟು ಉಳಿದದ್ದು ಚೆಲ್ಲಿ.') },
  light: { who: KAVITHA, text: t3(
    'Bright shade is enough. From Day 3, three to four hours of soft light keeps stems short.',
    'பிரகாசமான நிழல் போதும். 3ஆம் நாள் முதல் மூன்று நான்கு மணி நேர மென்வெளிச்சம் தண்டுகளைக் குட்டையாக வைக்கும்.',
    'ಬೆಳಕಿನ ನೆರಳು ಸಾಕು. 3ನೇ ದಿನದಿಂದ ಮೂರು ನಾಲ್ಕು ಗಂಟೆ ಮೃದು ಬೆಳಕು ಕಾಂಡಗಳನ್ನು ಗಿಡ್ಡವಾಗಿಡುತ್ತದೆ.') },
  normal: { who: KAVITHA, text: t3(
    'Fine white fuzz only on the roots, which fades when you mist, is root hairs. It is normal.',
    'வேர்களில் மட்டும் உள்ள, தெளித்தால் மறையும் மெல்லிய வெள்ளை இழை வேர் முடி. இது இயல்பு.',
    'ಬೇರುಗಳ ಮೇಲೆ ಮಾತ್ರ ಇರುವ, ಸಿಂಪಡಿಸಿದಾಗ ಮಾಯವಾಗುವ ತೆಳು ಬಿಳಿ ನಾರು ಬೇರಿನ ಕೂದಲು. ಇದು ಸಹಜ.') },
  mould: { who: KAVITHA, text: t3(
    'Grey, spreading, musty fuzz is mould. Lift that patch out, give more air and water less from the top.',
    'சாம்பல் நிறமாக, பரவி, மக்கிய வாசனையுடன் இருப்பது பூஞ்சை. அந்தப் பகுதியை எடுத்து, காற்றோட்டம் கொடுத்து, மேலிருந்து குறைவாக நீர் ஊற்றுங்கள்.',
    'ಬೂದು ಬಣ್ಣದ, ಹರಡುವ, ಮುಗ್ಗಲು ವಾಸನೆಯ ನಾರು ಬೂಷ್ಟು. ಆ ಭಾಗ ತೆಗೆದು, ಹೆಚ್ಚು ಗಾಳಿ ಕೊಟ್ಟು, ಮೇಲಿನಿಂದ ಕಡಿಮೆ ನೀರು ಹಾಕಿ.') },
  pests: { who: MURUGAN, text: t3(
    'Tiny flies mean the mix stays too wet. Let the top dry; a yellow sticky card catches the rest.',
    'சிறு ஈக்கள் என்றால் கலவை மிக ஈரமாக உள்ளது. மேற்பரப்பை உலரவிடுங்கள்; மஞ்சள் ஒட்டு அட்டை மீதியைப் பிடிக்கும்.',
    'ಸಣ್ಣ ನೊಣಗಳು ಎಂದರೆ ಮಿಶ್ರಣ ತುಂಬಾ ಒದ್ದೆಯಾಗಿದೆ. ಮೇಲ್ಭಾಗ ಒಣಗಲಿ; ಹಳದಿ ಅಂಟು ಕಾರ್ಡ್ ಉಳಿದವನ್ನು ಹಿಡಿಯುತ್ತದೆ.') },
  season: { who: MURUGAN, text: t3(
    'Summer: move out of noon sun and mist more. Monsoon: water less and keep the air moving.',
    'கோடை: மதிய வெயிலிலிருந்து நகர்த்தி அதிகம் தெளியுங்கள். மழைக்காலம்: குறைவாக நீர், காற்றோட்டம் வேண்டும்.',
    'ಬೇಸಿಗೆ: ಮಧ್ಯಾಹ್ನದ ಬಿಸಿಲಿನಿಂದ ಸರಿಸಿ ಹೆಚ್ಚು ಸಿಂಪಡಿಸಿ. ಮಳೆಗಾಲ: ಕಡಿಮೆ ನೀರು, ಗಾಳಿ ಓಡಾಡಲಿ.') },
  harvest: { who: KAVITHA, text: t3(
    'Cut at the first true leaves, 1 cm above the mix, in the morning. Dry, it keeps 4 to 5 days in the fridge.',
    'முதல் உண்மை இலைகள் வந்ததும், காலையில், கலவைக்கு 1 செ.மீ மேலே அறுங்கள். உலர்வாக குளிர்சாதனப் பெட்டியில் 4 முதல் 5 நாள் இருக்கும்.',
    'ಮೊದಲ ನಿಜ ಎಲೆಗಳು ಬಂದಾಗ, ಬೆಳಿಗ್ಗೆ, ಮಿಶ್ರಣದಿಂದ 1 ಸೆಂ.ಮೀ ಮೇಲೆ ಕತ್ತರಿಸಿ. ಒಣವಾಗಿ ಫ್ರಿಜ್‌ನಲ್ಲಿ 4 ರಿಂದ 5 ದಿನ ಇರುತ್ತದೆ.') },
  recipes: { who: MURUGAN, text: t3(
    'Add it raw at the end: on dosa, in chutney, poriyal or raita. Long cooking dulls the taste.',
    'கடைசியில் பச்சையாகச் சேருங்கள்: தோசை மேல், சட்னி, பொரியல், ரைத்தாவில். நீண்ட நேரம் சமைத்தால் சுவை குறையும்.',
    'ಕೊನೆಯಲ್ಲಿ ಹಸಿಯಾಗಿ ಸೇರಿಸಿ: ದೋಸೆ ಮೇಲೆ, ಚಟ್ನಿ, ಪಲ್ಯ ಅಥವಾ ರಾಯತದಲ್ಲಿ. ಹೆಚ್ಚು ಬೇಯಿಸಿದರೆ ರುಚಿ ಕಡಿಮೆ.') },
};

const lowerFirst = (s: string) => (s ? s[0]!.toLowerCase() + s.slice(1) : s);

/** The whole catalog as the server would send it. */
export function sampleTalkCatalog(): unknown {
  const rooms = PLANTS.flatMap((p) => {
    const g = GROUP[p.id];
    return TALK_CATEGORIES.map((c) => {
      const q = QUESTIONS[g][c.key]!;
      const fill = (s: string, name: string) => s.replace('{plant}', name);
      const sum = g === 'micro' ? SUMMARIES[c.key] : undefined;
      return {
        id: `${p.id}_${c.key}`, plantId: p.id, category: c.key, order: c.order,
        question: { en: fill(q.en, lowerFirst(p.name.en)), ta: fill(q.ta, p.name.ta), kn: fill(q.kn, p.name.kn) },
        picture: { ...PICTURES[c.key]!, ref: `${g}_${c.key}` },
        symptoms: (SYMPTOMS_FOR[c.key] ?? []).map((k) => ({ key: k, label: SYM[k]! })),
        summary: sum ? { text: sum.text, by: sum.who.by, org: sum.who.org, checkedOn: '2026-12-28' } : null,
      };
    });
  });
  return { version: 1, limits: {}, categories: TALK_CATEGORIES, rooms, myths: TALK_MYTHS };
}

const MICRO = PLANTS.filter((p) => GROUP[p.id] === 'micro').map((p) => p.id);

/** "Paati says": old home wisdom, checked by an expert. */
export const TALK_MYTHS = [
  { id: 'rice_water', category: 'seeds', plantIds: MICRO, verdict: 'myth', ...KAVITHA, checkedOn: '2026-12-28',
    claim: t3('Soaking seeds in rice water makes them sprout faster.', 'அரிசி கழுவிய நீரில் ஊறவைத்தால் விதைகள் வேகமாக முளைக்கும்.', 'ಅಕ್ಕಿ ತೊಳೆದ ನೀರಿನಲ್ಲಿ ನೆನೆಸಿದರೆ ಬೀಜಗಳು ಬೇಗ ಮೊಳಕೆಯೊಡೆಯುತ್ತವೆ.'),
    note: t3('Plain clean water works the same. Old rice water turns sour and brings mould.', 'சுத்தமான நீரும் அதே பலன் தரும். பழைய அரிசி நீர் புளித்து பூஞ்சையைக் கொண்டுவரும்.', 'ಸ್ವಚ್ಛ ನೀರೂ ಅದೇ ಫಲ ಕೊಡುತ್ತದೆ. ಹಳೆಯ ಅಕ್ಕಿ ನೀರು ಹುಳಿಯಾಗಿ ಬೂಷ್ಟು ತರುತ್ತದೆ.') },
  { id: 'sugar_water', category: 'seeds', plantIds: MICRO, verdict: 'myth', ...KAVITHA, checkedOn: '2026-12-28',
    claim: t3('A little sugar in the water feeds the sprouts.', 'நீரில் சிறிது சர்க்கரை முளைகளுக்கு உணவு.', 'ನೀರಿನಲ್ಲಿ ಸ್ವಲ್ಪ ಸಕ್ಕರೆ ಮೊಳಕೆಗಳಿಗೆ ಆಹಾರ.'),
    note: t3('Seeds carry their own food. Sugar feeds mould and ants instead.', 'விதைகளுக்குள்ளேயே உணவு உண்டு. சர்க்கரை பூஞ்சைக்கும் எறும்புக்கும்தான் உணவாகும்.', 'ಬೀಜಗಳಲ್ಲೇ ಆಹಾರ ಇರುತ್ತದೆ. ಸಕ್ಕರೆ ಬೂಷ್ಟು ಮತ್ತು ಇರುವೆಗಳಿಗೆ ಆಹಾರವಾಗುತ್ತದೆ.') },
  { id: 'more_water', category: 'water', plantIds: MICRO, verdict: 'myth', ...MURUGAN, checkedOn: '2026-12-28',
    claim: t3('More water makes microgreens grow faster.', 'அதிக நீர் ஊற்றினால் முளைக்கீரை வேகமாக வளரும்.', 'ಹೆಚ್ಚು ನೀರು ಹಾಕಿದರೆ ಮೊಳಕೆ ಸೊಪ್ಪು ಬೇಗ ಬೆಳೆಯುತ್ತದೆ.'),
    note: t3('Extra water rots roots and invites mould. Damp, not wet, is fastest.', 'அதிக நீர் வேரை அழுகச் செய்து பூஞ்சையை வரவழைக்கும். நனைந்ததல்ல, ஈரமே வேகம்.', 'ಹೆಚ್ಚು ನೀರು ಬೇರು ಕೊಳೆಸಿ ಬೂಷ್ಟು ತರುತ್ತದೆ. ಒದ್ದೆಯಲ್ಲ, ತೇವವೇ ವೇಗ.') },
  { id: 'buttermilk', category: 'mould', plantIds: [], verdict: 'partly', ...KAVITHA, checkedOn: '2026-12-28',
    claim: t3('A diluted buttermilk spray keeps fungus away.', 'நீர்த்த மோர் தெளிப்பு பூஞ்சையைத் தடுக்கும்.', 'ತೆಳು ಮಜ್ಜಿಗೆ ಸಿಂಪಡಣೆ ಶಿಲೀಂಧ್ರವನ್ನು ದೂರವಿಡುತ್ತದೆ.'),
    note: t3('It can slow mild leaf fungus on herbs. On microgreens, air and less water matter more.', 'மூலிகைகளில் லேசான இலைப் பூஞ்சையை மெதுவாக்கும். முளைக்கீரைக்குக் காற்றும் குறைந்த நீருமே முக்கியம்.', 'ಮೂಲಿಕೆಗಳಲ್ಲಿ ಸಣ್ಣ ಎಲೆ ಶಿಲೀಂಧ್ರವನ್ನು ನಿಧಾನಿಸುತ್ತದೆ. ಮೊಳಕೆ ಸೊಪ್ಪಿಗೆ ಗಾಳಿ ಮತ್ತು ಕಡಿಮೆ ನೀರೇ ಮುಖ್ಯ.') },
  { id: 'neem', category: 'pests', plantIds: [], verdict: 'works', ...MURUGAN, checkedOn: '2026-12-28',
    claim: t3('A weak neem oil spray controls aphids and mealybugs.', 'லேசான வேப்பெண்ணெய் தெளிப்பு அசுவினியையும் மாவுப்பூச்சியையும் கட்டுப்படுத்தும்.', 'ತೆಳು ಬೇವಿನ ಎಣ್ಣೆ ಸಿಂಪಡಣೆ ಗಿಡಹೇನು ಮತ್ತು ಹಿಟ್ಟು ತಿಗಣೆಯನ್ನು ನಿಯಂತ್ರಿಸುತ್ತದೆ.'),
    note: t3('Yes, in the evening, on herbs and vegetables. Not on microgreens you will eat in days.', 'ஆம், மாலையில், மூலிகைகளிலும் காய்கறிகளிலும். சில நாளில் சாப்பிடும் முளைக்கீரையில் வேண்டாம்.', 'ಹೌದು, ಸಂಜೆ, ಮೂಲಿಕೆ ಮತ್ತು ತರಕಾರಿಗಳ ಮೇಲೆ. ಕೆಲವೇ ದಿನದಲ್ಲಿ ತಿನ್ನುವ ಮೊಳಕೆ ಸೊಪ್ಪಿನ ಮೇಲೆ ಬೇಡ.') },
  { id: 'ash', category: 'pests', plantIds: [], verdict: 'partly', ...MURUGAN, checkedOn: '2026-12-28',
    claim: t3('Wood ash on the soil stops ants.', 'மண்ணில் சாம்பல் தூவினால் எறும்பு வராது.', 'ಮಣ್ಣಿನ ಮೇಲೆ ಬೂದಿ ಹಾಕಿದರೆ ಇರುವೆ ಬರುವುದಿಲ್ಲ.'),
    note: t3('It moves ants away for a while, but too much makes soil alkaline. A pinch, not a layer.', 'சிறிது காலம் எறும்பை விலக்கும், அதிகமானால் மண் காரமாகும். ஒரு சிட்டிகை, அடுக்கு அல்ல.', 'ಸ್ವಲ್ಪ ಕಾಲ ಇರುವೆ ದೂರವಿಡುತ್ತದೆ, ಹೆಚ್ಚಾದರೆ ಮಣ್ಣು ಕ್ಷಾರವಾಗುತ್ತದೆ. ಒಂದು ಚಿಟಿಕೆ, ಪದರವಲ್ಲ.') },
  { id: 'onion_peel', category: 'medium', plantIds: [], verdict: 'partly', ...KAVITHA, checkedOn: '2026-12-28',
    claim: t3('Water soaked with onion peels feeds plants.', 'வெங்காயத் தோல் ஊறிய நீர் செடிகளுக்கு உணவு.', 'ಈರುಳ್ಳಿ ಸಿಪ್ಪೆ ನೆನೆಸಿದ ನೀರು ಗಿಡಗಳಿಗೆ ಆಹಾರ.'),
    note: t3('It adds a little potassium. A mild extra, not a replacement for compost.', 'சிறிது பொட்டாசியம் சேர்க்கும். கூடுதல் உதவி மட்டும், உரத்துக்கு மாற்று அல்ல.', 'ಸ್ವಲ್ಪ ಪೊಟ್ಯಾಸಿಯಂ ಸೇರಿಸುತ್ತದೆ. ಹೆಚ್ಚುವರಿ ಸಹಾಯ ಮಾತ್ರ, ಗೊಬ್ಬರಕ್ಕೆ ಬದಲಿ ಅಲ್ಲ.') },
  { id: 'tea_leaves', category: 'medium', plantIds: [], verdict: 'works', ...KAVITHA, checkedOn: '2026-12-28',
    claim: t3('Used tea leaves are good for pots.', 'பயன்படுத்திய தேயிலைத் தூள் தொட்டிக்கு நல்லது.', 'ಬಳಸಿದ ಚಹಾ ಪುಡಿ ಕುಂಡಕ್ಕೆ ಒಳ್ಳೆಯದು.'),
    note: t3('Yes, dried and mixed into compost. Fresh wet leaves on top can grow mould.', 'ஆம், உலர்த்தி உரத்தில் கலந்தால். ஈரமான தூளை மேலே போட்டால் பூஞ்சை வரலாம்.', 'ಹೌದು, ಒಣಗಿಸಿ ಗೊಬ್ಬರದಲ್ಲಿ ಬೆರೆಸಿದರೆ. ಒದ್ದೆ ಪುಡಿ ಮೇಲೆ ಹಾಕಿದರೆ ಬೂಷ್ಟು ಬರಬಹುದು.') },
];

/** Sample posts: some rooms busy, the rest quiet so their empty state shows. Posts are written by people, in their own language. */
export interface SamplePost {
  id: string; room: string; parent?: string; kind: 'worked' | 'try' | 'avoid' | 'question' | 'paati';
  who: { id: string; nickname: string; badge: 'expert' | 'mentor' | 'grower' | 'new'; org?: string; city: string | null };
  text: string; helped: number; hoursAgo: number; solved?: boolean; symptoms?: string[];
  note?: { verdict: 'works' | 'partly' | 'myth' | null; text: string; by: string; org: string; checkedOn: string };
}
const MEENA = { id: 'u_meena', nickname: 'Meena', badge: 'grower', city: 'Chennai' } as const;
const ARJUN = { id: 'u_arjun', nickname: 'Arjun', badge: 'mentor', city: 'Bengaluru' } as const;
const DIVYA = { id: 'u_divya', nickname: 'Divya', badge: 'mentor', city: 'Coimbatore' } as const;
const RAVI = { id: 'u_ravi', nickname: 'Ravi', badge: 'new', city: 'Bengaluru' } as const;
const LAKSHMI = { id: 'u_lakshmi', nickname: 'Lakshmi', badge: 'grower', city: 'Madurai' } as const;
const EXPERT = { id: 'e_kavitha', nickname: 'Dr. Kavitha Rao', badge: 'expert', org: 'Horticulturist, Bengaluru', city: 'Bengaluru' } as const;

export const SAMPLE_TALK_POSTS: SamplePost[] = [
  { id: 'tp1', room: 'mustard_normal', kind: 'question', who: RAVI, text: 'Day 3 and there is white fuzz all over the bottom. Should I throw the tray?', helped: 6, hoursAgo: 20, symptoms: ['white_fuzz', 'near_roots', 'no_smell'] },
  { id: 'tp1a', room: 'mustard_normal', parent: 'tp1', kind: 'worked', who: MEENA, text: 'Mist it from the side. If the fuzz vanishes it is root hairs, mine did the same on Day 3.', helped: 42, hoursAgo: 18, solved: true },
  { id: 'tp1b', room: 'mustard_normal', parent: 'tp1', kind: 'try', who: EXPERT, text: 'No smell and only on the roots means root hairs. Keep going.', helped: 30, hoursAgo: 16 },
  { id: 'tp2', room: 'mustard_normal', kind: 'worked', who: ARJUN, text: 'Check in the morning before misting. Root hairs show best when the tray is a little dry.', helped: 88, hoursAgo: 72 },
  { id: 'tp3', room: 'mustard_normal', kind: 'paati', who: LAKSHMI, text: 'My grandmother sprinkled turmeric water to stop any fuzz from starting.', helped: 12, hoursAgo: 40,
    note: { verdict: 'partly', text: 'Turmeric has a mild antifungal effect, but it will not stop mould in a wet tray. Air and less water do more.', by: 'Dr. Kavitha Rao', org: 'Horticulturist, Bengaluru', checkedOn: '2026-12-29' } },
  { id: 'tp4', room: 'mustard_normal', kind: 'avoid', who: DIVYA, text: 'தட்டை மூடி வைக்காதீர்கள். காற்று இல்லாமல் தான் பூஞ்சை வந்தது.', helped: 19, hoursAgo: 100 },
  { id: 'tp5', room: 'mustard_mould', kind: 'question', who: MEENA, text: 'Grey fuzz on one corner and it smells. Can I save the rest?', helped: 9, hoursAgo: 30, symptoms: ['grey_fuzz', 'spreading', 'musty'] },
  { id: 'tp5a', room: 'mustard_mould', parent: 'tp5', kind: 'worked', who: ARJUN, text: 'Scoop that corner out with a spoon, wider than the fuzz. Fan for an hour a day. Saved mine.', helped: 51, hoursAgo: 28, solved: true },
  { id: 'tp6', room: 'mustard_mould', kind: 'paati', who: LAKSHMI, text: 'ಮಜ್ಜಿಗೆ ನೀರು ಸಿಂಪಡಿಸಿದರೆ ಬೂಷ್ಟು ಬರುವುದಿಲ್ಲ ಎಂದು ಅಜ್ಜಿ ಹೇಳುತ್ತಿದ್ದರು.', helped: 15, hoursAgo: 60,
    note: { verdict: 'partly', text: 'Buttermilk can slow mild fungus on herb leaves. On microgreens, airflow and less water matter more.', by: 'Dr. Kavitha Rao', org: 'Horticulturist, Bengaluru', checkedOn: '2026-12-29' } },
  { id: 'tp7', room: 'mustard_water', kind: 'worked', who: DIVYA, text: 'Bottom-water 10 minutes, then tip it out. Never leave it sitting.', helped: 64, hoursAgo: 50 },
  { id: 'tp8', room: 'mustard_recipes', kind: 'worked', who: MEENA, text: 'A handful on top of hot dosa with gunpowder. Gone in a minute.', helped: 27, hoursAgo: 12 },
  { id: 'tp9', room: 'methi_harvest', kind: 'try', who: ARJUN, text: 'Cut when it is about 8 cm, in the morning. It gets bitter if you wait.', helped: 33, hoursAgo: 90 },
];
