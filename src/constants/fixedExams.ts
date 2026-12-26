import { FixedExamGroup } from '../types/study';

export interface FixedExamComponentDef {
  id: string;
  label: string;
  maxMarks: number;
}

export interface FixedExamVariantDef {
  id: string;
  label: string;
  shortLabel?: string;
  durationMinutes: number;
  durationDisplay: string;
  totalMaxMarks: number;
  formatLabel: string;
  components: FixedExamComponentDef[];
  note?: string;
}

export interface FixedExamDef {
  id: string;
  numberLabel?: string;
  name: string;
  banglaName: string;
  group: FixedExamGroup;
  formatSummary: string;
  durationSummary: string;
  marksSummary: string;
  questionCount?: number;
  previousYearNote?: boolean;
  footnote?: string;
  /** True when the PDF provides only partial section details (e.g., BRAC English section) */
  partialSectionOnly?: boolean;
  variants: FixedExamVariantDef[];
}

export const FIXED_EXAM_GROUPS: Array<{
  id: FixedExamGroup;
  title: string;
  banglaTitle: string;
  subtitle: string;
}> = [
  {
    id: 'medical_engineering',
    title: 'Medical & Engineering',
    banglaTitle: 'মেডিকেল ও ইঞ্জিনিয়ারিং',
    subtitle: 'Fixed admission exam patterns #1–#8 from the 2026–27 source sheet.',
  },
  {
    id: 'general_science',
    title: 'General & Science/Technology Universities',
    banglaTitle: 'সাধারণ ও বিজ্ঞান-প্রযুক্তি বিশ্ববিদ্যালয়',
    subtitle: 'Fixed admission exam patterns #9–#17 from the 2026–27 source sheet.',
  },
  {
    id: 'private_other',
    title: 'Private & Other',
    banglaTitle: 'প্রাইভেট ও অন্যান্য',
    subtitle: 'Only source-documented section details are included. Other universities are omitted.',
  },
  {
    id: 'hsc_board',
    title: 'HSC Board Examination',
    banglaTitle: 'HSC বোর্ড পরীক্ষা (MCQ ও সৃজনশীল)',
    subtitle: 'Separate locked MCQ and CQ exam sessions for General and Science/Practical subjects.',
  },
];

export const FIXED_EXAMS: FixedExamDef[] = [
  // ========================
  // A. Medical & Engineering (#1–#8)
  // ========================
  {
    id: 'medical_dental',
    numberLabel: '1',
    name: 'Medical & Dental',
    banglaName: 'মেডিকেল ও ডেন্টাল',
    group: 'medical_engineering',
    formatSummary: 'All MCQ',
    durationSummary: '75 min',
    marksSummary: '100 marks',
    footnote:
      'Table prints 60 min*, but the official footnote confirms the actual 2026–27 Medical exam was 75 minutes (10:00 AM–11:15 AM). Locked to 75 minutes.',
    variants: [
      {
        id: 'medical_dental_standard',
        label: 'Medical & Dental (2026–27)',
        durationMinutes: 75,
        durationDisplay: '75 minutes',
        totalMaxMarks: 100,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 100 }],
      },
    ],
  },
  {
    id: 'buet',
    numberLabel: '2',
    name: 'BUET',
    banglaName: 'বুয়েট',
    group: 'medical_engineering',
    formatSummary: 'All Written',
    durationSummary: '3 hours',
    marksSummary: '600 / 1000',
    footnote: 'Locked predefined formats: Standard 600 marks or Architecture-inclusive 1000 marks.',
    variants: [
      {
        id: 'buet_standard',
        label: 'Standard Engineering (600 marks)',
        shortLabel: 'Standard · 600',
        durationMinutes: 180,
        durationDisplay: '3 hours',
        totalMaxMarks: 600,
        formatLabel: 'All Written',
        components: [{ id: 'written', label: 'Written Marks', maxMarks: 600 }],
      },
      {
        id: 'buet_architecture',
        label: 'With Architecture (1000 marks)',
        shortLabel: 'With Arch. · 1000',
        durationMinutes: 180,
        durationDisplay: '3 hours',
        totalMaxMarks: 1000,
        formatLabel: 'All Written (with Architecture)',
        components: [{ id: 'written', label: 'Written Marks (incl. Architecture)', maxMarks: 1000 }],
      },
    ],
  },
  {
    id: 'kuet',
    numberLabel: '3',
    name: 'KUET',
    banglaName: 'কুয়েট',
    group: 'medical_engineering',
    formatSummary: 'All MCQ',
    durationSummary: '3 hours',
    marksSummary: '500 marks',
    variants: [
      {
        id: 'kuet_standard',
        label: 'KUET',
        durationMinutes: 180,
        durationDisplay: '3 hours',
        totalMaxMarks: 500,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 500 }],
      },
    ],
  },
  {
    id: 'cuet',
    numberLabel: '4',
    name: 'CUET',
    banglaName: 'চুয়েট',
    group: 'medical_engineering',
    formatSummary: 'All MCQ',
    durationSummary: '2h 30m',
    marksSummary: '500 marks',
    variants: [
      {
        id: 'cuet_standard',
        label: 'CUET',
        durationMinutes: 150,
        durationDisplay: '2 hours 30 minutes',
        totalMaxMarks: 500,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 500 }],
      },
    ],
  },
  {
    id: 'ruet',
    numberLabel: '5',
    name: 'RUET',
    banglaName: 'রুয়েট',
    group: 'medical_engineering',
    formatSummary: 'All MCQ',
    durationSummary: '2h 30m',
    marksSummary: '400 marks',
    variants: [
      {
        id: 'ruet_standard',
        label: 'RUET',
        durationMinutes: 150,
        durationDisplay: '2 hours 30 minutes',
        totalMaxMarks: 400,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 400 }],
      },
    ],
  },
  {
    id: 'mist',
    numberLabel: '6',
    name: 'MIST (Engineering)',
    banglaName: 'MIST (ইঞ্জিনিয়ারিং)',
    group: 'medical_engineering',
    formatSummary: 'All Written',
    durationSummary: '3 hours',
    marksSummary: '200 marks',
    variants: [
      {
        id: 'mist_standard',
        label: 'MIST (Engineering)',
        durationMinutes: 180,
        durationDisplay: '3 hours',
        totalMaxMarks: 200,
        formatLabel: 'All Written',
        components: [{ id: 'written', label: 'Written Marks', maxMarks: 200 }],
      },
    ],
  },
  {
    id: 'iut',
    numberLabel: '7',
    name: 'IUT',
    banglaName: 'IUT (গত বছরের তথ্য)',
    group: 'medical_engineering',
    formatSummary: 'All MCQ',
    durationSummary: '2 hours',
    marksSummary: '100 marks',
    previousYearNote: true,
    footnote: 'Identified as previous-year information (গত বছরের তথ্য) in the source PDF.',
    variants: [
      {
        id: 'iut_standard',
        label: 'IUT (Previous-Year Info)',
        durationMinutes: 120,
        durationDisplay: '2 hours',
        totalMaxMarks: 100,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 100 }],
      },
    ],
  },
  {
    id: 'butex',
    numberLabel: '8',
    name: 'BUTEX',
    banglaName: 'বুটেক্স (গত বছরের তথ্য)',
    group: 'medical_engineering',
    formatSummary: 'All Written',
    durationSummary: '2 hours',
    marksSummary: '200 marks',
    previousYearNote: true,
    footnote: 'Identified as previous-year information (গত বছরের তথ্য) in the source PDF.',
    variants: [
      {
        id: 'butex_standard',
        label: 'BUTEX (Previous-Year Info)',
        durationMinutes: 120,
        durationDisplay: '2 hours',
        totalMaxMarks: 200,
        formatLabel: 'All Written',
        components: [{ id: 'written', label: 'Written Marks', maxMarks: 200 }],
      },
    ],
  },

  // ========================
  // B. General & Science/Technology Universities (#9–#17)
  // ========================
  {
    id: 'du_science',
    numberLabel: '9',
    name: 'DU (Science Unit)',
    banglaName: 'ঢাবি (বিজ্ঞান ইউনিট)',
    group: 'general_science',
    formatSummary: 'MCQ 60 + Written 40',
    durationSummary: '90 min',
    marksSummary: '100 marks',
    variants: [
      {
        id: 'du_science_standard',
        label: 'DU (Science Unit)',
        durationMinutes: 90,
        durationDisplay: '90 minutes',
        totalMaxMarks: 100,
        formatLabel: 'MCQ 60 + Written 40',
        components: [
          { id: 'mcq', label: 'MCQ Marks', maxMarks: 60 },
          { id: 'written', label: 'Written Marks', maxMarks: 40 },
        ],
      },
    ],
  },
  {
    id: 'du_iba',
    numberLabel: '10',
    name: 'DU IBA',
    banglaName: 'ঢাবি IBA',
    group: 'general_science',
    formatSummary: 'MCQ 70 + Written 30',
    durationSummary: '2 hours',
    marksSummary: '100 marks',
    variants: [
      {
        id: 'du_iba_standard',
        label: 'DU IBA',
        durationMinutes: 120,
        durationDisplay: '2 hours',
        totalMaxMarks: 100,
        formatLabel: 'MCQ 70 + Written 30',
        components: [
          { id: 'mcq', label: 'MCQ Marks', maxMarks: 70 },
          { id: 'written', label: 'Written Marks', maxMarks: 30 },
        ],
      },
    ],
  },
  {
    id: 'ju',
    numberLabel: '11',
    name: 'Jahangirnagar University',
    banglaName: 'জাহাঙ্গীরনগর',
    group: 'general_science',
    formatSummary: 'All MCQ (80 questions)',
    durationSummary: '55 min',
    marksSummary: '90 marks',
    questionCount: 80,
    variants: [
      {
        id: 'ju_standard',
        label: 'Jahangirnagar University',
        durationMinutes: 55,
        durationDisplay: '55 minutes',
        totalMaxMarks: 90,
        formatLabel: 'All MCQ (80 questions)',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 90 }],
      },
    ],
  },
  {
    id: 'ru',
    numberLabel: '12',
    name: 'Rajshahi University',
    banglaName: 'রাজশাহী',
    group: 'general_science',
    formatSummary: 'All MCQ (80 questions)',
    durationSummary: '1 hour',
    marksSummary: '100 marks',
    questionCount: 80,
    variants: [
      {
        id: 'ru_standard',
        label: 'Rajshahi University',
        durationMinutes: 60,
        durationDisplay: '1 hour',
        totalMaxMarks: 100,
        formatLabel: 'All MCQ (80 questions)',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 100 }],
      },
    ],
  },
  {
    id: 'cu',
    numberLabel: '13',
    name: 'University of Chittagong',
    banglaName: 'চট্টগ্রাম',
    group: 'general_science',
    formatSummary: 'All MCQ',
    durationSummary: '1 hour',
    marksSummary: '100 marks',
    variants: [
      {
        id: 'cu_standard',
        label: 'University of Chittagong',
        durationMinutes: 60,
        durationDisplay: '1 hour',
        totalMaxMarks: 100,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 100 }],
      },
    ],
  },
  {
    id: 'jnu',
    numberLabel: '14',
    name: 'Jagannath University (A–D Units)',
    banglaName: 'জগন্নাথ (A-D ইউনিট)',
    group: 'general_science',
    formatSummary: 'All MCQ',
    durationSummary: '1 hour',
    marksSummary: '72 marks',
    variants: [
      {
        id: 'jnu_standard',
        label: 'Jagannath University (A–D Units)',
        durationMinutes: 60,
        durationDisplay: '1 hour',
        totalMaxMarks: 72,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 72 }],
      },
    ],
  },
  {
    id: 'sust',
    numberLabel: '15',
    name: 'SUST',
    banglaName: 'সাস্ট',
    group: 'general_science',
    formatSummary: 'All MCQ',
    durationSummary: '1h 30m',
    marksSummary: '80 marks',
    variants: [
      {
        id: 'sust_standard',
        label: 'SUST',
        durationMinutes: 90,
        durationDisplay: '1 hour 30 minutes',
        totalMaxMarks: 80,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 80 }],
      },
    ],
  },
  {
    id: 'gst',
    numberLabel: '16',
    name: 'GST (General, Science & Tech Cluster)',
    banglaName: 'গুচ্ছ (GST)',
    group: 'general_science',
    formatSummary: 'All MCQ',
    durationSummary: '1 hour',
    marksSummary: '100 marks',
    variants: [
      {
        id: 'gst_standard',
        label: 'GST Cluster',
        durationMinutes: 60,
        durationDisplay: '1 hour',
        totalMaxMarks: 100,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 100 }],
      },
    ],
  },
  {
    id: 'agri_cluster',
    numberLabel: '17',
    name: 'Agricultural Universities Cluster',
    banglaName: 'কৃষি গুচ্ছ',
    group: 'general_science',
    formatSummary: 'All MCQ',
    durationSummary: '1 hour',
    marksSummary: '100 marks',
    variants: [
      {
        id: 'agri_cluster_standard',
        label: 'Agricultural Universities Cluster',
        durationMinutes: 60,
        durationDisplay: '1 hour',
        totalMaxMarks: 100,
        formatLabel: 'All MCQ',
        components: [{ id: 'mcq', label: 'MCQ Marks', maxMarks: 100 }],
      },
    ],
  },

  // ========================
  // C. Private & Other (BRAC English-section details only)
  // ========================
  {
    id: 'brac',
    name: 'BRAC University',
    banglaName: 'BRAC University (ইংরেজি অংশ)',
    group: 'private_other',
    formatSummary: 'English Section Components Only',
    durationSummary: '25m / 35m',
    marksSummary: '20 / 40',
    partialSectionOnly: true,
    footnote:
      'Source PDF states the exam varies by subject and provides only English-section details (MCQ 20 marks in 25 min; Composition Written 40 marks in 35 min). These are not the complete BRAC admission exam totals.',
    variants: [
      {
        id: 'brac_english_mcq',
        label: 'English MCQ (20 marks · 25 min)',
        shortLabel: 'English MCQ · 20m / 25min',
        durationMinutes: 25,
        durationDisplay: '25 minutes',
        totalMaxMarks: 20,
        formatLabel: 'English Section — MCQ',
        components: [{ id: 'english_mcq', label: 'English MCQ Marks', maxMarks: 20 }],
        note: 'Partial section only — not the full BRAC admission exam.',
      },
      {
        id: 'brac_composition_written',
        label: 'Composition Written (40 marks · 35 min)',
        shortLabel: 'Composition · 40m / 35min',
        durationMinutes: 35,
        durationDisplay: '35 minutes',
        totalMaxMarks: 40,
        formatLabel: 'English Section — Composition (Written)',
        components: [
          { id: 'composition_written', label: 'Composition (Written) Marks', maxMarks: 40 },
        ],
        note: 'Partial section only — not the full BRAC admission exam.',
      },
    ],
  },

  // ========================
  // D. HSC Board Examination — Separate MCQ & CQ Cards
  // ========================
  {
    id: 'hsc_mcq',
    name: 'HSC MCQ',
    banglaName: 'HSC বোর্ড — MCQ',
    group: 'hsc_board',
    formatSummary: 'MCQ Only',
    durationSummary: '30m / 25m',
    marksSummary: '30 / 25 marks',
    footnote: 'Select a predefined subject category. Separate timer session from HSC CQ.',
    variants: [
      {
        id: 'hsc_mcq_general',
        label: 'General Subjects (30 marks · 30 min)',
        shortLabel: 'General · 30m / 30min',
        durationMinutes: 30,
        durationDisplay: '30 minutes',
        totalMaxMarks: 30,
        formatLabel: 'HSC MCQ — General Subjects',
        components: [{ id: 'mcq', label: 'MCQ Marks (General)', maxMarks: 30 }],
      },
      {
        id: 'hsc_mcq_science',
        label: 'Science & Practical Subjects (25 marks · 25 min)',
        shortLabel: 'Science/Practical · 25m / 25min',
        durationMinutes: 25,
        durationDisplay: '25 minutes',
        totalMaxMarks: 25,
        formatLabel: 'HSC MCQ — Science & Practical Subjects',
        components: [{ id: 'mcq', label: 'MCQ Marks (Science/Practical)', maxMarks: 25 }],
      },
    ],
  },
  {
    id: 'hsc_cq',
    name: 'HSC CQ (Creative/Written)',
    banglaName: 'HSC বোর্ড — সৃজনশীল (লিখিত)',
    group: 'hsc_board',
    formatSummary: 'CQ / Written Only',
    durationSummary: '2h 30m / 2h 35m',
    marksSummary: '70 / 50 marks',
    footnote: 'Select a predefined subject category. Separate timer session from HSC MCQ.',
    variants: [
      {
        id: 'hsc_cq_general',
        label: 'General Subjects (70 marks · 2h 30m)',
        shortLabel: 'General · 70m / 2h 30m',
        durationMinutes: 150,
        durationDisplay: '2 hours 30 minutes',
        totalMaxMarks: 70,
        formatLabel: 'HSC CQ — General Subjects',
        components: [{ id: 'cq', label: 'CQ / Written Marks (General)', maxMarks: 70 }],
      },
      {
        id: 'hsc_cq_science',
        label: 'Science & Practical Subjects (50 marks · 2h 35m)',
        shortLabel: 'Science/Practical · 50m / 2h 35m',
        durationMinutes: 155,
        durationDisplay: '2 hours 35 minutes',
        totalMaxMarks: 50,
        formatLabel: 'HSC CQ — Science & Practical Subjects',
        components: [{ id: 'cq', label: 'CQ / Written Marks (Science/Practical)', maxMarks: 50 }],
      },
    ],
  },
];

export const FIXED_EXAM_MAP: Record<string, FixedExamDef> = FIXED_EXAMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, FixedExamDef>
);

export const SOURCE_LIMITATION_NOTE =
  'NSU, BUP, Khulna University, and other institutions are not included in the attached PDF (vorti-porikkha-manbonton.pdf). Always verify with the official circular before final preparation.';
