export type SyllabusDecoderGroupId = 'pcm' | 'biology' | 'ict' | 'english' | 'bangla';

export interface SyllabusDecoderSerial {
  code: string; // stable ID: C1..C14, Z15..Z24, I25..I28, E29..E38, B39..B50
  groupId: SyllabusDecoderGroupId;
  order: number;
  items: string[];
  numbered: boolean;
}

export interface SyllabusDecoderGroup {
  id: SyllabusDecoderGroupId;
  order: number;
  title: string;
  rangeLabel: string;
  serials: SyllabusDecoderSerial[];
}

export const SYLLABUS_DECODER_GROUPS: SyllabusDecoderGroup[] = [
  {
    id: 'pcm',
    order: 1,
    title: 'PCM Line',
    rangeLabel: 'C1–C14',
    serials: [
      {
        code: 'C1',
        groupId: 'pcm',
        order: 1,
        numbered: true,
        items: ['গণিত ১ম, অধ্যায় ১: ম্যাট্রিক্স ও নির্ণায়ক'],
      },
      {
        code: 'C2',
        groupId: 'pcm',
        order: 2,
        numbered: true,
        items: [
          'গণিত ১ম, অধ্যায় ৬: ত্রিকোণমিতিক অনুপাত',
          'গণিত ১ম, অধ্যায় ৭: সংযুক্ত ও যৌগিক কোণ',
          'গণিত ১ম, অধ্যায় ৮: ফাংশন ও লেখচিত্র',
          'গণিত ১ম, অধ্যায় ৯: অন্তরীকরণ',
          'গণিত ১ম, অধ্যায় ১০: যোগজীকরণ',
          'গণিত ২য়, অধ্যায় ৭: বিপরীত ত্রিকোণমিতিক ফাংশন ও সমীকরণ',
        ],
      },
      {
        code: 'C3',
        groupId: 'pcm',
        order: 3,
        numbered: true,
        items: [
          'পদার্থ ১ম, অধ্যায় ২: ভেক্টর',
          'গণিত ১ম, অধ্যায় ২: ভেক্টর',
          'পদার্থ ১ম, অধ্যায় ৩: গতিবিদ্যা',
          'পদার্থ ১ম, অধ্যায় ৪: নিউটনীয়ান বলবিদ্যা',
          'পদার্থ ১ম, অধ্যায় ৫: কাজ, শক্তি ও ক্ষমতা',
          'গণিত ২য়, অধ্যায় ৮: স্থিতিবিদ্যা',
          'গণিত ২য়, অধ্যায় ৯: সমতলে বস্তুকণার গতি',
        ],
      },
      {
        code: 'C4',
        groupId: 'pcm',
        order: 4,
        numbered: true,
        items: [
          'গণিত ১ম, অধ্যায় ৩: সরলরেখা',
          'গণিত ১ম, অধ্যায় ৪: বৃত্ত',
          'গণিত ২য়, অধ্যায় ৬: কণিক',
        ],
      },
      {
        code: 'C5',
        groupId: 'pcm',
        order: 5,
        numbered: true,
        items: [
          'পদার্থ ১ম, অধ্যায় ৭: পদার্থের গাঠনিক ধর্ম',
          'পদার্থ ১ম, অধ্যায় ৮: পর্যাবৃত্ত গতি',
          'পদার্থ ১ম, অধ্যায় ৯: তরঙ্গ',
          'পদার্থ ২য়, অধ্যায় ৬: জ্যামিতিক আলোকবিজ্ঞান',
          'পদার্থ ২য়, অধ্যায় ৭: ভৌত আলোকবিজ্ঞান',
        ],
      },
      {
        code: 'C6',
        groupId: 'pcm',
        order: 6,
        numbered: true,
        items: [
          'পদার্থ ১ম, অধ্যায় ৬: মহাকর্ষ ও অভিকর্ষ',
          'পদার্থ ২য়, অধ্যায় ২: স্থির তড়িৎ',
          'পদার্থ ২য়, অধ্যায় ৩: চল তড়িৎ',
          'পদার্থ ২য়, অধ্যায় ৪: তড়িৎ প্রবাহের চৌম্বক ক্রিয়া',
          'পদার্থ ২য়, অধ্যায় ৫: তাড়িতচৌম্বক আবেশ',
          'পদার্থ ২য়, অধ্যায় ১০: সেমিকন্ডাক্টর ও ইলেকট্রনিক্স',
        ],
      },
      {
        code: 'C7',
        groupId: 'pcm',
        order: 7,
        numbered: true,
        items: [
          'রসায়ন ১ম, অধ্যায় ২: গুণগত রসায়ন',
          'পদার্থ ২য়, অধ্যায় ৮: আধুনিক পদার্থবিজ্ঞানের সূচনা',
          'পদার্থ ২য়, অধ্যায় ৯: পরমাণুর মডেল ও নিউক্লিয়ার পদার্থবিজ্ঞান',
        ],
      },
      {
        code: 'C8',
        groupId: 'pcm',
        order: 8,
        numbered: true,
        items: [
          'পদার্থ ১ম, অধ্যায় ১০: আদর্শ গ্যাস ও গতিতত্ত্ব',
          'পদার্থ ২য়, অধ্যায় ১: তাপগতিবিদ্যা',
          'রসায়ন ২য়, অধ্যায় ১: পরিবেশ রসায়ন',
        ],
      },
      {
        code: 'C9',
        groupId: 'pcm',
        order: 9,
        numbered: true,
        items: ['রসায়ন ১ম, অধ্যায় ৩: মৌলের পর্যাবৃত্ত ধর্ম ও রাসায়নিক বন্ধন'],
      },
      {
        code: 'C10',
        groupId: 'pcm',
        order: 10,
        numbered: true,
        items: [
          'রসায়ন ১ম, অধ্যায় ৪: রাসায়নিক পরিবর্তন',
          'রসায়ন ২য়, অধ্যায় ৩: পরিমাণগত রসায়ন',
          'রসায়ন ২য়, অধ্যায় ৪: তড়িৎ রসায়ন',
        ],
      },
      {
        code: 'C11',
        groupId: 'pcm',
        order: 11,
        numbered: true,
        items: [
          'রসায়ন ১ম, অধ্যায় ৫: কর্মমুখী রসায়ন',
          'রসায়ন ২য়, অধ্যায় ২: জৈব রসায়ন',
        ],
      },
      {
        code: 'C12',
        groupId: 'pcm',
        order: 12,
        numbered: true,
        items: [
          'গণিত ২য়, অধ্যায় ১: বাস্তব সংখ্যা ও অসমতা',
          'গণিত ২য়, অধ্যায় ৩: জটিল সংখ্যা',
          'গণিত ২য়, অধ্যায় ৪: বহুপদী ও বহুপদী সমীকরণ',
        ],
      },
      {
        code: 'C13',
        groupId: 'pcm',
        order: 13,
        numbered: true,
        items: [
          'গণিত ১ম, অধ্যায় ৫: বিন্যাস ও সমাবেশ',
          'গণিত ২য়, অধ্যায় ২: যোগাশ্রয়ী প্রোগ্রামিং',
          'গণিত ২য়, অধ্যায় ৫: দ্বিপদী বিস্তৃতি',
          'গণিত ২য়, অধ্যায় ১০: বিস্তার পরিমাপ ও সম্ভাবনা',
        ],
      },
      {
        code: 'C14',
        groupId: 'pcm',
        order: 14,
        numbered: true,
        items: [
          'পদার্থ ১ম, অধ্যায় ১: ভৌত জগৎ ও পরিমাপ',
          'রসায়ন ১ম, অধ্যায় ১: ল্যাবরেটরির নিরাপদ ব্যবহার',
          'রসায়ন ২য়, অধ্যায় ৫: অর্থনৈতিক রসায়ন',
          'পদার্থ ২য়, অধ্যায় ১১: জ্যোতির্বিজ্ঞান',
        ],
      },
    ],
  },
  {
    id: 'biology',
    order: 2,
    title: 'Biology Line',
    rangeLabel: 'Z15–Z24',
    serials: [
      {
        code: 'Z15',
        groupId: 'biology',
        order: 15,
        numbered: true,
        items: [
          'জীব ১ম, অধ্যায় ১: কোষ ও এর গঠন',
          'জীব ১ম, অধ্যায় ২: কোষ বিভাজন',
          'জীব ১ম, অধ্যায় ৩: কোষ রসায়ন',
        ],
      },
      {
        code: 'Z16',
        groupId: 'biology',
        order: 16,
        numbered: true,
        items: [
          'জীব ২য়, অধ্যায় ১: প্রাণীর বিভিন্নতা ও শ্রেণিবিন্যাস',
          'জীব ১ম, অধ্যায় ৪: অণুজীব',
          'জীব ১ম, অধ্যায় ৫: শৈবাল ও ছত্রাক',
        ],
      },
      {
        code: 'Z17',
        groupId: 'biology',
        order: 17,
        numbered: true,
        items: [
          'জীব ১ম, অধ্যায় ৬: ব্রায়োফাইটা ও টেরিডোফাইটা',
          'জীব ১ম, অধ্যায় ৭: নগ্নবীজী ও আবৃতবীজী উদ্ভিদ',
        ],
      },
      {
        code: 'Z18',
        groupId: 'biology',
        order: 18,
        numbered: true,
        items: [
          'জীব ১ম, অধ্যায় ৮: টিস্যু ও টিস্যুতন্ত্র',
          'জীব ২য়, অধ্যায় ২: প্রাণীর পরিচিতি',
        ],
      },
      {
        code: 'Z19',
        groupId: 'biology',
        order: 19,
        numbered: true,
        items: [
          'জীব ১ম, অধ্যায় ৯: উদ্ভিদ শারীরতত্ত্ব',
          'জীব ২য়, অধ্যায় ৩: পরিপাক ও শোষণ',
          'জীব ২য়, অধ্যায় ৫: শ্বসন ও শ্বাসক্রিয়া',
        ],
      },
      {
        code: 'Z20',
        groupId: 'biology',
        order: 20,
        numbered: true,
        items: [
          'জীব ২য়, অধ্যায় ৪: রক্ত ও সংবহন',
          'জীব ২য়, অধ্যায় ১০: মানবদেহের প্রতিরক্ষা',
        ],
      },
      {
        code: 'Z21',
        groupId: 'biology',
        order: 21,
        numbered: true,
        items: [
          'জীব ২য়, অধ্যায় ৬: বর্জ্য ও নিষ্কাশন',
          'জীব ২য়, অধ্যায় ৭: চলন ও অঙ্গচালনা',
        ],
      },
      {
        code: 'Z22',
        groupId: 'biology',
        order: 22,
        numbered: true,
        items: [
          'জীব ২য়, অধ্যায় ৮: সমন্বয় ও নিয়ন্ত্রণ',
          'জীব ২য়, অধ্যায় ১২: প্রাণীর আচরণ',
        ],
      },
      {
        code: 'Z23',
        groupId: 'biology',
        order: 23,
        numbered: true,
        items: [
          'জীব ১ম, অধ্যায় ১০: উদ্ভিদ প্রজনন',
          'জীব ২য়, অধ্যায় ৯: প্রাণীর প্রজনন',
        ],
      },
      {
        code: 'Z24',
        groupId: 'biology',
        order: 24,
        numbered: true,
        items: [
          'জীব ২য়, অধ্যায় ১১: জিনতত্ত্ব ও বিবর্তন',
          'জীব ১ম, অধ্যায় ১১: জীবপ্রযুক্তি',
          'জীব ১ম, অধ্যায় ১২: জীবের পরিবেশ ও সংরক্ষণ',
        ],
      },
    ],
  },
  {
    id: 'ict',
    order: 3,
    title: 'ICT Line',
    rangeLabel: 'I25–I28',
    serials: [
      {
        code: 'I25',
        groupId: 'ict',
        order: 25,
        numbered: true,
        items: [
          'ICT, অধ্যায় ১: বিশ্ব ও বাংলাদেশ প্রেক্ষিত',
          'ICT, অধ্যায় ২: কমিউনিকেশন সিস্টেমস ও নেটওয়ার্কিং',
        ],
      },
      {
        code: 'I26',
        groupId: 'ict',
        order: 26,
        numbered: true,
        items: ['ICT, অধ্যায় ৩: সংখ্যা পদ্ধতি ও ডিজিটাল ডিভাইস'],
      },
      {
        code: 'I27',
        groupId: 'ict',
        order: 27,
        numbered: true,
        items: ['ICT, অধ্যায় ৫: প্রোগ্রামিং ভাষা (C)'],
      },
      {
        code: 'I28',
        groupId: 'ict',
        order: 28,
        numbered: true,
        items: [
          'ICT, অধ্যায় ৪: ওয়েব ডিজাইন ও HTML',
          'ICT, অধ্যায় ৬: ডেটাবেজ ম্যানেজমেন্ট সিস্টেম',
        ],
      },
    ],
  },
  {
    id: 'english',
    order: 4,
    title: 'English Line',
    rangeLabel: 'E29–E38',
    serials: [
      {
        code: 'E29',
        groupId: 'english',
        order: 29,
        numbered: false,
        items: [
          '1st Paper: Cloze Test with Clues',
          '2nd Paper: Articles, Prepositions',
          'Writing: Paragraph Writing',
        ],
      },
      {
        code: 'E30',
        groupId: 'english',
        order: 30,
        numbered: false,
        items: [
          '1st Paper: Cloze Test without Clues',
          '2nd Paper: Special Uses of Phrases, Synonym & Antonym',
          'Writing: Informal & Formal Letter',
        ],
      },
      {
        code: 'E31',
        groupId: 'english',
        order: 31,
        numbered: false,
        items: [
          '1st Paper: MCQ & Open-ended Questions',
          '2nd Paper: Right Form of Verbs',
          'Writing: Email & Application',
        ],
      },
      {
        code: 'E32',
        groupId: 'english',
        order: 32,
        numbered: false,
        items: [
          '1st Paper: Flowchart & Info Transfer',
          '2nd Paper: Completing Sentences',
          'Writing: Completing a Story',
        ],
      },
      {
        code: 'E33',
        groupId: 'english',
        order: 33,
        numbered: false,
        items: [
          '1st Paper: Summary Writing',
          '2nd Paper: Transformation (Simple-Complex-Compound)',
          'Writing: Graphs & Charts',
        ],
      },
      {
        code: 'E34',
        groupId: 'english',
        order: 34,
        numbered: false,
        items: [
          '1st Paper: Unseen Passages',
          '2nd Paper: Transformation (Voice, Degree, Affirmative/Negative)',
          'Writing: Cause & Effect / Contrast Paragraph',
        ],
      },
      {
        code: 'E35',
        groupId: 'english',
        order: 35,
        numbered: false,
        items: [
          '1st Paper: Rearranging Sentences',
          '2nd Paper: Modifiers, Pronoun Reference',
          'Writing: Report Writing',
        ],
      },
      {
        code: 'E36',
        groupId: 'english',
        order: 36,
        numbered: false,
        items: [
          '1st Paper: Cultural/Historical Passage',
          '2nd Paper: Connectors, Punctuation',
          'Writing: CV with Cover Letter, Notice/Complaint Letter',
        ],
      },
      {
        code: 'E37',
        groupId: 'english',
        order: 37,
        numbered: false,
        items: [
          '1st Paper: Advanced Unseen Passages',
          '2nd Paper: Narration',
          'Writing: Essay (Part 1: Outline)',
        ],
      },
      {
        code: 'E38',
        groupId: 'english',
        order: 38,
        numbered: false,
        items: [
          '1st Paper: Textbook Poems',
          'Writing: Theme Writing, Essay (Part 2)',
        ],
      },
    ],
  },
  {
    id: 'bangla',
    order: 5,
    title: 'বাংলা Line',
    rangeLabel: 'B39–B50',
    serials: [
      {
        code: 'B39',
        groupId: 'bangla',
        order: 39,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য (রিডিং ও শব্দার্থ)',
          'ব্যাকরণ: বাংলা উচ্চারণের নিয়ম',
          'নির্মিতি: পারিভাষিক শব্দ ও অনুবাদ',
        ],
      },
      {
        code: 'B40',
        groupId: 'bangla',
        order: 40,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য (অনুধাবন)',
          'ব্যাকরণ: বাংলা বানানের নিয়ম',
          'নির্মিতি: দিনলিপি ও অভিজ্ঞতা বর্ণনা',
        ],
      },
      {
        code: 'B41',
        groupId: 'bangla',
        order: 41,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য (সৃজনশীল গ-ঘ)',
          'ব্যাকরণ: ব্যাকরণিক শব্দশ্রেণি',
          'নির্মিতি: প্রতিবেদন রচনা',
        ],
      },
      {
        code: 'B42',
        groupId: 'bangla',
        order: 42,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য (মূলভাব)',
          'ব্যাকরণ: উপসর্গ',
          'নির্মিতি: ইমেইল ও আবেদনপত্র',
        ],
      },
      {
        code: 'B43',
        groupId: 'bangla',
        order: 43,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য (MCQ)',
          'ব্যাকরণ: বাক্যতত্ত্ব',
          'নির্মিতি: সারাংশ ও সারমর্ম',
        ],
      },
      {
        code: 'B44',
        groupId: 'bangla',
        order: 44,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য (লেখক পরিচিতি)',
          'ব্যাকরণ: সমাস',
          'নির্মিতি: প্রবন্ধ রচনা (পর্ব ১)',
        ],
      },
      {
        code: 'B45',
        groupId: 'bangla',
        order: 45,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য (অন্তর্নিহিত অর্থ)',
          'ব্যাকরণ: অপপ্রয়োগ ও শুদ্ধপ্রয়োগ',
          'নির্মিতি: ভাব-সম্প্রসারণ',
        ],
      },
      {
        code: 'B46',
        groupId: 'bangla',
        order: 46,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য',
          'সহপাঠ: নাটক: সিরাজউদ্দৌলা (পর্ব ১)',
          'নির্মিতি: সংলাপ রচনা',
        ],
      },
      {
        code: 'B47',
        groupId: 'bangla',
        order: 47,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য',
          'সহপাঠ: নাটক: সিরাজউদ্দৌলা (পর্ব ২)',
          'নির্মিতি: খুদে গল্প রচনা',
        ],
      },
      {
        code: 'B48',
        groupId: 'bangla',
        order: 48,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য',
          'সহপাঠ: উপন্যাস: লালসালু (পর্ব ১)',
          'নির্মিতি: প্রবন্ধ রচনা (পর্ব ২)',
        ],
      },
      {
        code: 'B49',
        groupId: 'bangla',
        order: 49,
        numbered: false,
        items: [
          '১ম পত্র: ১টি গদ্য + ১টি পদ্য',
          'সহপাঠ: উপন্যাস: লালসালু (পর্ব ২)',
          'নির্মিতি: সৃজনশীল \'ঘ\' লেখার কৌশল',
        ],
      },
      {
        code: 'B50',
        groupId: 'bangla',
        order: 50,
        numbered: false,
        items: [
          '১ম পত্র: শেষ ১টি গদ্য + ১টি পদ্য',
          'ব্যাকরণ: মিক্সড প্র্যাকটিস',
          'নির্মিতি: প্রবন্ধ রচনা (পর্ব ৩)',
        ],
      },
    ],
  },
];

export const SYLLABUS_DECODER_ALL_SERIALS: SyllabusDecoderSerial[] =
  SYLLABUS_DECODER_GROUPS.flatMap((g) => g.serials);

export const SYLLABUS_DECODER_TOTAL_SERIALS = SYLLABUS_DECODER_ALL_SERIALS.length; // 50
