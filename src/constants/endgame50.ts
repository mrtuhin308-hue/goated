import { EndgameSubjectKey } from '../types/study';

export interface EndgameSubjectMeta {
  key: EndgameSubjectKey;
  label: string;
  englishLabel: string;
  dotColor: string;
}

export const ENDGAME_SUBJECTS: EndgameSubjectMeta[] = [
  { key: 'higher_math', label: 'উচ্চতর গণিত', englishLabel: 'Higher Math', dotColor: '#B4D580' },
  { key: 'biology', label: 'জীববিজ্ঞান', englishLabel: 'Biology', dotColor: '#5CA98E' },
  { key: 'bangla', label: 'বাংলা', englishLabel: 'Bangla', dotColor: '#D0E4A8' },
  { key: 'physics', label: 'পদার্থবিজ্ঞান', englishLabel: 'Physics', dotColor: '#4A8E96' },
  { key: 'english', label: 'English', englishLabel: 'English', dotColor: '#7FB29C' },
  { key: 'chemistry', label: 'রসায়ন', englishLabel: 'Chemistry', dotColor: '#3A747A' },
  { key: 'ict', label: 'ICT', englishLabel: 'ICT', dotColor: '#98BA65' },
  { key: 'revision', label: 'রিভিশন', englishLabel: 'Revision', dotColor: '#8A9C99' },
];

export const ENDGAME_SUBJECT_MAP: Record<EndgameSubjectKey, EndgameSubjectMeta> =
  ENDGAME_SUBJECTS.reduce(
    (acc, item) => {
      acc[item.key] = item;
      return acc;
    },
    {} as Record<EndgameSubjectKey, EndgameSubjectMeta>
  );

export interface EndgameTask {
  id: string;
  dayNumber: number;
  order: number;
  title: string;
  subjectKey: EndgameSubjectKey;
}

export interface EndgameDayPlan {
  dayNumber: number;
  label: string;
  summary: string;
  tasks: EndgameTask[];
}

type RawTask = [title: string, subjectKey: EndgameSubjectKey];

const RAW_ENDGAME_DAYS: Array<{ dayNumber: number; tasks: RawTask[] }> = [
  {
    dayNumber: 1,
    tasks: [
      ['ম্যাট্রিক্স ও নির্ণায়ক', 'higher_math'],
      ['কোষ ও এর গঠন', 'biology'],
      ['বাংলা গদ্য পঠন', 'bangla'],
    ],
  },
  {
    dayNumber: 2,
    tasks: [
      ['ভৌত জগৎ ও পরিমাপ', 'physics'],
      ['ভেক্টর (গণিত ও পদার্থ)', 'higher_math'],
      ['EFT Cloze Test', 'english'],
    ],
  },
  {
    dayNumber: 3,
    tasks: [
      ['সরলরেখা', 'higher_math'],
      ['প্রাণীর বিভিন্নতা ও শ্রেণিবিন্যাস', 'biology'],
      ['পারিভাষিক শব্দ', 'bangla'],
    ],
  },
  {
    dayNumber: 4,
    tasks: [
      ['ভেক্টর (পদার্থ)', 'physics'],
      ['কোষ বিভাজন', 'biology'],
      ['Articles & Paragraph Writing', 'english'],
    ],
  },
  {
    dayNumber: 5,
    tasks: [
      ['সরলরেখা', 'higher_math'],
      ['ল্যাবরেটরির নিরাপদ ব্যবহার', 'chemistry'],
      ['গদ্য (অনুধাবন)', 'bangla'],
    ],
  },
  {
    dayNumber: 6,
    tasks: [
      ['গতিবিদ্যা', 'physics'],
      ['প্রাণীর পরিচিতি (হাইড্রা)', 'biology'],
      ['EFT Cloze without Clues', 'english'],
    ],
  },
  {
    dayNumber: 7,
    tasks: [
      ['বৃত্ত', 'higher_math'],
      ['কোষ রসায়ন', 'biology'],
      ['দিনলিপি লিখন', 'bangla'],
    ],
  },
  {
    dayNumber: 8,
    tasks: [
      ['গতিবিদ্যা', 'physics'],
      ['প্রাণীর পরিচিতি (রুই মাছ)', 'biology'],
      ['Synonym-Antonym & Letters', 'english'],
    ],
  },
  {
    dayNumber: 9,
    tasks: [
      ['গুণগত রসায়ন', 'chemistry'],
      ['বিশ্ব ও বাংলাদেশ প্রেক্ষিত', 'ict'],
      ['কবিতা (CQ গ/ঘ)', 'bangla'],
    ],
  },
  {
    dayNumber: 10,
    tasks: [
      ['ত্রিকোণমিতিক অনুপাত', 'higher_math'],
      ['প্রাণীর পরিচিতি (ঘাসফড়িং)', 'biology'],
      ['EFT (MCQ)', 'english'],
    ],
  },
  {
    dayNumber: 11,
    tasks: [
      ['নিউটনীয় বলবিদ্যা', 'physics'],
      ['কোষ রসায়ন', 'biology'],
      ['প্রতিবেদন রচনা', 'bangla'],
    ],
  },
  {
    dayNumber: 12,
    tasks: [
      ['সংযুক্ত কোণের ত্রিকোণমিতি', 'higher_math'],
      ['গুণগত রসায়ন', 'chemistry'],
      ['Right Form of Verbs', 'english'],
    ],
  },
  {
    dayNumber: 13,
    tasks: [
      ['নিউটনীয় বলবিদ্যা', 'physics'],
      ['পরিপাক ও শোষণ', 'biology'],
      ['গদ্য (থিম) ও উপসর্গ', 'bangla'],
    ],
  },
  {
    dayNumber: 14,
    tasks: [
      ['সংযুক্ত কোণের ত্রিকোণমিতি', 'higher_math'],
      ['অণুজীব', 'biology'],
      ['EFT (Flowchart)', 'english'],
    ],
  },
  {
    dayNumber: 15,
    tasks: [
      ['কাজ, শক্তি ও ক্ষমতা', 'physics'],
      ['গুণগত রসায়ন', 'chemistry'],
      ['ইমেইল ও আবেদনপত্র', 'bangla'],
    ],
  },
  {
    dayNumber: 16,
    tasks: [
      ['ফাংশন ও লেখচিত্র', 'higher_math'],
      ['কমিউনিকেশন ও নেটওয়ার্কিং', 'ict'],
      ['Completing Sentences', 'english'],
    ],
  },
  {
    dayNumber: 17,
    tasks: [
      ['মহাকর্ষ ও অভিকর্ষ', 'physics'],
      ['রক্ত ও সংবহন', 'biology'],
      ['কবিতা (MCQ) ও বাক্যতত্ত্ব', 'bangla'],
    ],
  },
  {
    dayNumber: 18,
    tasks: [
      ['অন্তরীকরণ', 'higher_math'],
      ['অণুজীব', 'biology'],
      ['EFT (Summary Writing)', 'english'],
    ],
  },
  {
    dayNumber: 19,
    tasks: [
      ['পর্যায়বৃত্ত ধর্ম ও বন্ধন', 'chemistry'],
      ['নেটওয়ার্কিং', 'ict'],
      ['সারাংশ ও সারমর্ম', 'bangla'],
    ],
  },
  {
    dayNumber: 20,
    tasks: [
      ['অন্তরীকরণ', 'higher_math'],
      ['রক্ত ও সংবহন', 'biology'],
      ['Transformation & Charts', 'english'],
    ],
  },
  {
    dayNumber: 21,
    tasks: [
      ['পদার্থের গাঠনিক ধর্ম', 'physics'],
      ['শৈবাল ও ছত্রাক', 'biology'],
      ['গদ্য (লেখক পরিচিতি) ও সমাস', 'bangla'],
    ],
  },
  {
    dayNumber: 22,
    tasks: [
      ['যোগজীকরণ', 'higher_math'],
      ['পর্যায়বৃত্ত ধর্ম ও বন্ধন', 'chemistry'],
      ['Unseen Passage (Deep)', 'english'],
    ],
  },
  {
    dayNumber: 23,
    tasks: [
      ['পদার্থের গাঠনিক ধর্ম', 'physics'],
      ['শ্বসন ও শ্বাসক্রিয়া', 'biology'],
      ['প্রবন্ধ রচনা (পর্ব ১)', 'bangla'],
    ],
  },
  {
    dayNumber: 24,
    tasks: [
      ['যোগজীকরণ', 'higher_math'],
      ['ব্রায়োফাইটা ও টেরিডোফাইটা', 'biology'],
      ['Transformation (Voice/Degree)', 'english'],
    ],
  },
  {
    dayNumber: 25,
    tasks: [
      ['পর্যায়বৃত্ত গতি', 'physics'],
      ['রাসায়নিক পরিবর্তন', 'chemistry'],
      ['কবিতা (অন্তর্নিহিত অর্থ)', 'bangla'],
    ],
  },
  {
    dayNumber: 26,
    tasks: [
      ['বিন্যাস ও সমাবেশ', 'higher_math'],
      ['বর্জ্য ও নিষ্কাশন', 'biology'],
      ['EFT (Rearranging)', 'english'],
    ],
  },
  {
    dayNumber: 27,
    tasks: [
      ['তরঙ্গ', 'physics'],
      ['নগ্নবীজী ও আবৃতবীজী', 'biology'],
      ['ভাব-সম্প্রসারণ', 'bangla'],
    ],
  },
  {
    dayNumber: 28,
    tasks: [
      ['আদর্শ গ্যাস ও গতিতত্ত্ব', 'physics'],
      ['রাসায়নিক পরিবর্তন', 'chemistry'],
      ['Modifiers & Pronoun Reference', 'english'],
    ],
  },
  {
    dayNumber: 29,
    tasks: [
      ['কর্মমুখী রসায়ন', 'chemistry'],
      ['চলন ও অঙ্গচালনা', 'biology'],
      ['সিরাজউদ্দৌলা (পর্ব ১)', 'bangla'],
    ],
  },
  {
    dayNumber: 30,
    tasks: [
      ['সংখ্যা পদ্ধতি', 'ict'],
      ['টিস্যু ও টিস্যুতন্ত্র', 'biology'],
      ['EFT (Culture/History)', 'english'],
    ],
  },
  {
    dayNumber: 31,
    tasks: [
      ['বাস্তব সংখ্যা ও অসমতা', 'higher_math'],
      ['উদ্ভিদ শারীরতত্ত্ব', 'biology'],
      ['সংলাপ রচনা', 'bangla'],
    ],
  },
  {
    dayNumber: 32,
    tasks: [
      ['তাপগতিবিদ্যা', 'physics'],
      ['সমন্বয় ও নিয়ন্ত্রণ', 'biology'],
      ['Connectors, Punctuation & CV', 'english'],
    ],
  },
  {
    dayNumber: 33,
    tasks: [
      ['পরিবেশ রসায়ন', 'chemistry'],
      ['উদ্ভিদ শারীরতত্ত্ব', 'biology'],
      ['সিরাজউদ্দৌলা (পর্ব ২)', 'bangla'],
    ],
  },
  {
    dayNumber: 34,
    tasks: [
      ['জটিল সংখ্যা', 'higher_math'],
      ['সমন্বয় ও নিয়ন্ত্রণ', 'biology'],
      ['Unseen Passage (Mixed)', 'english'],
    ],
  },
  {
    dayNumber: 35,
    tasks: [
      ['স্থির তড়িৎ', 'physics'],
      ['উদ্ভিদ প্রজনন', 'biology'],
      ['খুদে গল্প রচনা', 'bangla'],
    ],
  },
  {
    dayNumber: 36,
    tasks: [
      ['বহুপদী ও সমীকরণ', 'higher_math'],
      ['প্রাণীর প্রজনন', 'biology'],
      ['Passage Narration & Essay (Part 1)', 'english'],
    ],
  },
  {
    dayNumber: 37,
    tasks: [
      ['চল তড়িৎ', 'physics'],
      ['জীবপ্রযুক্তি', 'biology'],
      ['লালসালু (পর্ব ১)', 'bangla'],
    ],
  },
  {
    dayNumber: 38,
    tasks: [
      ['জৈব রসায়ন (অ্যালিফ্যাটিক)', 'chemistry'],
      ['মানবদেহের প্রতিরক্ষা', 'biology'],
      ['Textbook Poem', 'english'],
    ],
  },
  {
    dayNumber: 39,
    tasks: [
      ['দ্বিপদী বিস্তৃতি', 'higher_math'],
      ['জীবের পরিবেশ ও সংরক্ষণ', 'biology'],
      ['প্রবন্ধ রচনা (পর্ব ২)', 'bangla'],
    ],
  },
  {
    dayNumber: 40,
    tasks: [
      ['চৌম্বক ক্রিয়া', 'physics'],
      ['জিনতত্ত্ব ও বিবর্তন', 'biology'],
      ['Theme Writing & Essay (Part 2)', 'english'],
    ],
  },
  {
    dayNumber: 41,
    tasks: [
      ['বিপরীত ত্রিকোণমিতি', 'higher_math'],
      ['জৈব রসায়ন (অ্যারোমেটিক)', 'chemistry'],
      ['প্রাণীর আচরণ', 'biology'],
    ],
  },
  {
    dayNumber: 42,
    tasks: [
      ['তাড়িতচৌম্বক আবেশ', 'physics'],
      ['ডিজিটাল ডিভাইস', 'ict'],
      ['লালসালু (পর্ব ২ - সমাপ্তি)', 'bangla'],
    ],
  },
  {
    dayNumber: 43,
    tasks: [
      ['কণিক', 'higher_math'],
      ['জৈব রসায়ন (বিক্রিয়া/কনভার্সন)', 'chemistry'],
      ['Grammar Fast Pass', 'english'],
    ],
  },
  {
    dayNumber: 44,
    tasks: [
      ['জ্যামিতিক আলোকবিজ্ঞান', 'physics'],
      ['যোগাশ্রয়ী প্রোগ্রামিং', 'higher_math'],
      ['CQ হ্যাকস ও গ্রামার', 'bangla'],
    ],
  },
  {
    dayNumber: 45,
    tasks: [
      ['স্থিতিবিদ্যা', 'higher_math'],
      ['ভৌত আলোকবিজ্ঞান', 'physics'],
      ['ওয়েব ডিজাইন ও HTML', 'ict'],
    ],
  },
  {
    dayNumber: 46,
    tasks: [
      ['পরিমাণগত রসায়ন', 'chemistry'],
      ['আধুনিক পদার্থবিজ্ঞান', 'physics'],
      ['Grammar Fast Pass', 'english'],
    ],
  },
  {
    dayNumber: 47,
    tasks: [
      ['সমতলে বস্তুকণার গতি', 'higher_math'],
      ['নিউক্লিয়ার পদার্থবিজ্ঞান', 'physics'],
      ['সি-প্রোগ্রামিং', 'ict'],
    ],
  },
  {
    dayNumber: 48,
    tasks: [
      ['তড়িৎ রসায়ন', 'chemistry'],
      ['সেমিকন্ডাক্টর ও ইলেকট্রনিক্স', 'physics'],
      ['প্রবন্ধ রচনা (পর্ব ৩)', 'bangla'],
    ],
  },
  {
    dayNumber: 49,
    tasks: [
      ['বিস্তার পরিমাপ ও সম্ভাবনা', 'higher_math'],
      ['অর্থনৈতিক রসায়ন ও জ্যোতির্বিজ্ঞান', 'chemistry'],
      ['DBMS', 'ict'],
    ],
  },
  {
    dayNumber: 50,
    tasks: [['ফাইনাল সুইপ ডে: নতুন অধ্যায় নেই, শুধু ফর্মুলা আর ভুলের খাতা', 'revision']],
  },
];

export const ENDGAME_50_DAYS: EndgameDayPlan[] = RAW_ENDGAME_DAYS.map((d) => ({
  dayNumber: d.dayNumber,
  label: `দিন ${d.dayNumber}`,
  summary: d.tasks.map(([title]) => title).join(', '),
  tasks: d.tasks.map(([title, subjectKey], idx) => ({
    id: `eg_d${d.dayNumber}_t${idx + 1}`,
    dayNumber: d.dayNumber,
    order: idx + 1,
    title,
    subjectKey,
  })),
}));

export const ENDGAME_TOTAL_TASKS = ENDGAME_50_DAYS.reduce(
  (sum, d) => sum + d.tasks.length,
  0
);

export const ENDGAME_CHECKBOX_FIELDS = [
  { key: 'mcq' as const, label: 'MCQ', shortLabel: 'MCQ' },
  { key: 'cq' as const, label: 'CQ', shortLabel: 'CQ' },
  { key: 'engineering' as const, label: 'Engineering Question Bank', shortLabel: 'Eng. QB' },
  { key: 'mainBook' as const, label: 'Main Book', shortLabel: 'Main Book' },
];

export function isEndgameTaskComplete(
  state: { mcq: boolean; cq: boolean; engineering: boolean; mainBook: boolean } | undefined
): boolean {
  if (!state) return false;
  return Boolean(state.mcq && state.cq && state.engineering && state.mainBook);
}
