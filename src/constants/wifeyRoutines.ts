export interface WifeyRoutine {
  id: string;
  order: number;
  title: string;
  purpose: string;
  detailsLabel: string;
  details: string[];
  durationLabel: string;
  durationMinutes: number;
  durationSeconds: number;
  wakeUp?: string;
  sleep?: string;
  examTime?: string;
  startNote?: string;
  badge?: string;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
}

export const WIFEY_ROUTINES: WifeyRoutine[] = [
  {
    id: 'recovery_day_summer',
    order: 1,
    title: 'রিকভারি ডে (গ্রীষ্ম)',
    purpose: 'A mental reset day for when you feel overwhelmed, irritated, or exhausted.',
    detailsLabel: 'Activities',
    details: [
      'Get sufficient sleep.',
      'Organize the desk and books.',
      'Reset the study plan.',
      'Complete light study rather than forcing an excessive workload.',
    ],
    durationLabel: '4 hours 50 minutes',
    durationMinutes: 4 * 60 + 50,
    durationSeconds: (4 * 60 + 50) * 60,
    wakeUp: '04:45',
    sleep: '22:15',
    defaultFocusMinutes: 40,
    defaultBreakMinutes: 15,
  },
  {
    id: 'deep_work_90_20',
    order: 2,
    title: 'ডিপ ওয়ার্ক ৯০/২০',
    purpose: 'A structured deep-work routine.',
    detailsLabel: 'Structure',
    details: [
      '90 minutes of focused study.',
      '20 minutes of break.',
      'Five rounds.',
    ],
    durationLabel: '8 hours',
    durationMinutes: 8 * 60,
    durationSeconds: 8 * 60 * 60,
    startNote: 'Immediately when activated.',
    defaultFocusMinutes: 90,
    defaultBreakMinutes: 20,
  },
  {
    id: 'ultradian_3x90',
    order: 3,
    title: 'আলট্রাডিয়ান ৩×৯০',
    purpose:
      'Three major 90-minute study sessions with longer breaks. Suitable for limited available time when you want concentrated study.',
    detailsLabel: 'Structure',
    details: [
      'Three major 90-minute study sessions.',
      'Longer recovery breaks between sessions.',
      'Ideal for limited time with concentrated output.',
    ],
    durationLabel: '5 hours 15 minutes',
    durationMinutes: 5 * 60 + 15,
    durationSeconds: (5 * 60 + 15) * 60,
    startNote: 'Immediately when activated.',
    defaultFocusMinutes: 90,
    defaultBreakMinutes: 25,
  },
  {
    id: 'pomodoro_25_5',
    order: 4,
    title: 'পোমোডোরো ২৫/৫',
    purpose: 'A low-resistance routine for days when motivation is low.',
    detailsLabel: 'Structure',
    details: [
      '25 minutes of study.',
      '5 minutes of break.',
      'Eight rounds.',
      'One longer break.',
    ],
    durationLabel: '3 hours 20 minutes',
    durationMinutes: 3 * 60 + 20,
    durationSeconds: (3 * 60 + 20) * 60,
    startNote: 'Immediately when activated.',
    defaultFocusMinutes: 25,
    defaultBreakMinutes: 5,
  },
  {
    id: 'rule_52_17',
    order: 5,
    title: '৫২/১৭',
    purpose: 'A study routine for work that requires time to get into a focused state.',
    detailsLabel: 'Structure',
    details: ['52 minutes of study.', '17 minutes of break.'],
    durationLabel: '5 hours 12 minutes',
    durationMinutes: 5 * 60 + 12,
    durationSeconds: (5 * 60 + 12) * 60,
    startNote: 'Immediately when activated.',
    defaultFocusMinutes: 52,
    defaultBreakMinutes: 17,
  },
  {
    id: 'model_test_day_summer',
    order: 6,
    title: 'মডেল টেস্ট ডে (গ্রীষ্ম)',
    purpose: 'A complete board-style examination practice day.',
    detailsLabel: 'After the examination',
    details: [
      'Identify mistakes.',
      'Write and review answers.',
      'Solve incorrect questions again.',
    ],
    examTime: '10:00–13:00',
    durationLabel: '12 hours 50 minutes',
    durationMinutes: 12 * 60 + 50,
    durationSeconds: (12 * 60 + 50) * 60,
    wakeUp: '04:45',
    sleep: '22:30',
    defaultFocusMinutes: 60,
    defaultBreakMinutes: 10,
  },
  {
    id: 'exam_day_summer',
    order: 7,
    title: 'পরীক্ষার দিন (গ্রীষ্ম)',
    purpose: 'A routine for an actual examination day.',
    detailsLabel: 'Requirements',
    details: [
      'Do not study completely new material in the morning.',
      'Revise familiar material.',
      'Take a short rest after the examination.',
      'Prepare for the next examination.',
      'Maintain approximately seven hours of sleep.',
    ],
    examTime: '10:00–13:00',
    durationLabel: '10 hours 15 minutes',
    durationMinutes: 10 * 60 + 15,
    durationSeconds: (10 * 60 + 15) * 60,
    wakeUp: '04:45',
    sleep: '21:45',
    defaultFocusMinutes: 45,
    defaultBreakMinutes: 10,
  },
  {
    id: 'ramadan',
    order: 8,
    title: 'রমাদান (রমাদান)',
    purpose:
      'A study routine designed around Sehri and Iftar. The schedule supports productive study while fasting.',
    detailsLabel: 'Focus',
    details: [
      'Structured around Sehri and Iftar timings.',
      'Supports productive study while fasting.',
    ],
    durationLabel: '10 hours 45 minutes',
    durationMinutes: 10 * 60 + 45,
    durationSeconds: (10 * 60 + 45) * 60,
    wakeUp: '04:00',
    sleep: '23:30',
    defaultFocusMinutes: 50,
    defaultBreakMinutes: 10,
  },
  {
    id: 'exam_cram_summer',
    order: 9,
    title: 'এক্সাম ক্র্যাম (গ্রীষ্ম)',
    purpose: 'For the period immediately before an examination.',
    detailsLabel: 'Requirements',
    details: [
      'Short 45-minute study sessions.',
      'Frequent self-testing.',
      'Approximately 11 hours of study.',
      'Approximately seven hours of sleep.',
    ],
    durationLabel: '11 hours 10 minutes',
    durationMinutes: 11 * 60 + 10,
    durationSeconds: (11 * 60 + 10) * 60,
    wakeUp: '04:45',
    sleep: '21:45',
    defaultFocusMinutes: 45,
    defaultBreakMinutes: 10,
  },
  {
    id: 'revision_sprint_summer',
    order: 10,
    title: 'রিভিশন স্প্রিন্ট (গ্রীষ্ম)',
    purpose: 'A dedicated revision day. Do not prioritize new study material.',
    detailsLabel: 'Revise content studied',
    details: ['Yesterday.', 'Three days ago.', 'Seven days ago.', 'Thirty days ago.'],
    durationLabel: '12 hours 30 minutes',
    durationMinutes: 12 * 60 + 30,
    durationSeconds: (12 * 60 + 30) * 60,
    wakeUp: '04:45',
    sleep: '21:45',
    defaultFocusMinutes: 50,
    defaultBreakMinutes: 10,
  },
  {
    id: 'weekend_deep_dive_summer',
    order: 11,
    title: 'উইকেন্ড ডিপ ডাইভ (গ্রীষ্ম)',
    purpose: 'A weekly backlog recovery and preparation routine.',
    detailsLabel: 'Activities',
    details: [
      'Morning: Complete pending weekly work.',
      'Afternoon: Weekly revision and testing.',
      'Evening: Plan the next week.',
    ],
    durationLabel: '13 hours 40 minutes',
    durationMinutes: 13 * 60 + 40,
    durationSeconds: (13 * 60 + 40) * 60,
    wakeUp: '04:45',
    sleep: '22:45',
    defaultFocusMinutes: 60,
    defaultBreakMinutes: 10,
  },
  {
    id: 'standard_summer',
    order: 12,
    title: 'স্ট্যান্ডার্ড (গ্রীষ্ম)',
    purpose: 'The default daily study routine.',
    detailsLabel: 'Requirements',
    details: [
      'Early wake-up.',
      'Sleep at 22:30.',
      'Organize study around the five daily prayers.',
    ],
    durationLabel: '10 hours 55 minutes',
    durationMinutes: 10 * 60 + 55,
    durationSeconds: (10 * 60 + 55) * 60,
    wakeUp: '04:45',
    sleep: '22:30',
    defaultFocusMinutes: 50,
    defaultBreakMinutes: 10,
  },
  {
    id: 'early_bird_summer',
    order: 13,
    title: 'আর্লি বার্ড (গ্রীষ্ম)',
    purpose:
      'A routine for users who prefer waking during Tahajjud time. Use the quiet early morning hours for focused study.',
    detailsLabel: 'Focus',
    details: [
      'Wake during Tahajjud time.',
      'Use quiet early morning hours for focused study.',
    ],
    durationLabel: '10 hours 30 minutes',
    durationMinutes: 10 * 60 + 30,
    durationSeconds: (10 * 60 + 30) * 60,
    wakeUp: '03:30',
    sleep: '21:30',
    defaultFocusMinutes: 50,
    defaultBreakMinutes: 10,
  },
  {
    id: 'night_owl_summer',
    order: 14,
    title: 'নাইট আউল (গ্রীষ্ম)',
    purpose: 'A routine for users who prefer studying at night.',
    detailsLabel: 'Requirements',
    details: [
      'Start the day around noon.',
      'Complete the main study sessions after Isha.',
      'Continue studying until Fajr.',
      'Sleep after Fajr.',
    ],
    durationLabel: '11 hours 25 minutes',
    durationMinutes: 11 * 60 + 25,
    durationSeconds: (11 * 60 + 25) * 60,
    wakeUp: '11:30',
    sleep: '05:15',
    defaultFocusMinutes: 55,
    defaultBreakMinutes: 10,
  },
  {
    id: 'college_coaching_day_summer',
    order: 15,
    title: 'কলেজ / কোচিং ডে (গ্রীষ্ম)',
    purpose:
      'A routine for days with college or coaching classes. Organize personal study around class time and commuting.',
    detailsLabel: 'Focus',
    details: [
      'Organize personal study around class time and commuting.',
      'Maximize focused self-study before and after classes.',
    ],
    durationLabel: '7 hours 10 minutes',
    durationMinutes: 7 * 60 + 10,
    durationSeconds: (7 * 60 + 10) * 60,
    wakeUp: '04:45',
    sleep: '22:45',
    defaultFocusMinutes: 50,
    defaultBreakMinutes: 10,
  },
  {
    id: 'hard_mode_16h_summer',
    order: 16,
    title: 'হার্ড মোড ১৬ ঘণ্টা (গ্রীষ্ম)',
    purpose: 'An intensive routine intended only for the period immediately before examinations.',
    detailsLabel: 'Requirements',
    details: [
      'Approximately 16 hours of study.',
      'Approximately five hours of sleep.',
      'Do not use for more than 7–10 consecutive days.',
    ],
    durationLabel: '16 hours 10 minutes',
    durationMinutes: 16 * 60 + 10,
    durationSeconds: (16 * 60 + 10) * 60,
    wakeUp: '04:45',
    sleep: '23:45',
    defaultFocusMinutes: 60,
    defaultBreakMinutes: 8,
  },
  {
    id: 'beast_mode_18h_summer',
    order: 17,
    title: 'বিস্ট মোড ১৮ ঘণ্টা (গ্রীষ্ম) [চলছে]',
    purpose: 'An extremely intensive final examination preparation routine.',
    detailsLabel: 'Requirements',
    details: [
      'Approximately 18 hours of study.',
      'Approximately four hours of sleep.',
      'Minimal breaks.',
      'Intended only for the final 2–3 days before an examination.',
    ],
    durationLabel: '18 hours',
    durationMinutes: 18 * 60,
    durationSeconds: 18 * 60 * 60,
    wakeUp: '03:45',
    sleep: '23:45',
    badge: 'চলছে',
    defaultFocusMinutes: 60,
    defaultBreakMinutes: 5,
  },
];

export const WIFEY_ROUTINE_MAP: Record<string, WifeyRoutine> = WIFEY_ROUTINES.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<string, WifeyRoutine>
);

export function formatSecondsHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
