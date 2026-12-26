import {
  DashboardWidgetConfig,
  PriorityLevel,
  StudySettings,
  SubjectDefinition,
  SubjectId,
} from '../types/study';

export const HSC_SUBJECTS: SubjectDefinition[] = [
  {
    id: 'bangla',
    order: 1,
    banglaName: 'বাংলা',
    englishName: 'Bangla',
    hasTwoPapers: true,
    code: '101–102',
    papers: [
      { key: 'paper_1', label: 'First Paper', banglaLabel: '১ম পত্র' },
      { key: 'paper_2', label: 'Second Paper', banglaLabel: '২য় পত্র' },
    ],
  },
  {
    id: 'english',
    order: 2,
    banglaName: 'ইংরেজি',
    englishName: 'English',
    hasTwoPapers: true,
    code: '107–108',
    papers: [
      { key: 'paper_1', label: 'First Paper', banglaLabel: '1st Paper' },
      { key: 'paper_2', label: 'Second Paper', banglaLabel: '2nd Paper' },
    ],
  },
  {
    id: 'ict',
    order: 3,
    banglaName: 'তথ্য ও যোগাযোগ প্রযুক্তি',
    englishName: 'ICT',
    hasTwoPapers: false,
    code: '275',
    papers: [{ key: 'single', label: 'Single Paper', banglaLabel: 'অধ্যায়' }],
  },
  {
    id: 'physics',
    order: 4,
    banglaName: 'পদার্থবিজ্ঞান',
    englishName: 'Physics',
    hasTwoPapers: true,
    code: '174–175',
    papers: [
      { key: 'paper_1', label: 'First Paper', banglaLabel: '১ম পত্র' },
      { key: 'paper_2', label: 'Second Paper', banglaLabel: '২য় পত্র' },
    ],
  },
  {
    id: 'chemistry',
    order: 5,
    banglaName: 'রসায়ন',
    englishName: 'Chemistry',
    hasTwoPapers: true,
    code: '176–177',
    papers: [
      { key: 'paper_1', label: 'First Paper', banglaLabel: '১ম পত্র' },
      { key: 'paper_2', label: 'Second Paper', banglaLabel: '২য় পত্র' },
    ],
  },
  {
    id: 'biology',
    order: 6,
    banglaName: 'জীববিজ্ঞান',
    englishName: 'Biology',
    hasTwoPapers: true,
    code: '178–179',
    papers: [
      { key: 'paper_1', label: 'First Paper', banglaLabel: '১ম পত্র' },
      { key: 'paper_2', label: 'Second Paper', banglaLabel: '২য় পত্র' },
    ],
  },
  {
    id: 'higher_math',
    order: 7,
    banglaName: 'উচ্চতর গণিত',
    englishName: 'Higher Mathematics',
    hasTwoPapers: true,
    code: '265–266',
    papers: [
      { key: 'paper_1', label: 'First Paper', banglaLabel: '১ম পত্র' },
      { key: 'paper_2', label: 'Second Paper', banglaLabel: '২য় পত্র' },
    ],
  },
];

export const SUBJECT_MAP: Record<SubjectId, SubjectDefinition> = HSC_SUBJECTS.reduce(
  (acc, subj) => {
    acc[subj.id] = subj;
    return acc;
  },
  {} as Record<SubjectId, SubjectDefinition>
);

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'overview_metrics', label: 'Study KPI Overview', visible: true },
  { id: 'exam_countdown', label: 'Upcoming Examination Countdown', visible: true },
  { id: 'goals_progress', label: 'Daily & Weekly Study Goals', visible: true },
  { id: 'recommended_tasks', label: "Today's Recommended Tasks & Continue Studying", visible: true },
  { id: 'subject_progress', label: 'Subject Progress Overview', visible: true },
  { id: 'revisions_summary', label: "Today's & Upcoming Revisions", visible: true },
  { id: 'weakness_radar', label: 'Weak Subject Detection & Insights', visible: true },
  { id: 'performance_graph', label: 'Study Performance Graph', visible: true },
  { id: 'recent_activity', label: 'Recently Studied Chapters & Sessions', visible: true },
  { id: 'calendar_preview', label: 'Study Calendar Preview', visible: true },
];

export const DEFAULT_SUBJECT_PRIORITIES: Record<SubjectId, PriorityLevel> = {
  bangla: 'medium',
  english: 'medium',
  ict: 'medium',
  physics: 'high',
  chemistry: 'high',
  biology: 'medium',
  higher_math: 'high',
};

export const DEFAULT_REVISION_RULES = {
  easyMultiplier: 2.0,
  easyMinDays: 7,
  partialMultiplier: 1.0,
  partialMinDays: 3,
  difficultDays: 1,
};

export const DEFAULT_SETTINGS: StudySettings = {
  id: 'user_settings',
  theme: 'dark',
  dailyStudyMinutesTarget: 240,
  weeklyStudyMinutesTarget: 1500,
  monthlyStudyMinutesTarget: 6000,
  dailyTopicTarget: 5,
  dailyPomodoroTarget: 4,
  weeklyChapterTarget: 3,
  weeklyRevisionTarget: 10,
  availableDailyStudyHours: 4,
  examDateIso: null,
  revisionIntervals: [1, 3, 7, 30],
  revisionRules: DEFAULT_REVISION_RULES,
  pomodoroFocusMinutes: 50,
  pomodoroBreakMinutes: 10,
  preferredCalendarView: 'month',
  subjectPriorities: DEFAULT_SUBJECT_PRIORITIES,
  dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
  notificationsEnabled: false,
  notifiedRevisionKeys: [],
  lastBackupAt: null,
  updatedAt: new Date().toISOString(),
};
