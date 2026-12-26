import {
  computeFlourishProgress,
  FLOURISH_CONFIG,
} from '../constants/flourish';
import {
  AchievementCategory,
  AchievementUnlockRecord,
  ActiveRecallRecord,
  Chapter,
  ChapterNote,
  DifficultQuestion,
  FlashcardReviewRecord,
  FlourishState,
  FormulaItem,
  MissionSettingsState,
  MistakeEntry,
  PersonalProgressRecord,
  PomodoroRecord,
  RevisionItem,
  StudyProblem,
  StudySession,
  StudySettings,
  Topic,
} from '../types/study';
import { addDaysToDateKey, diffDaysBetweenDateKeys, getDhakaDateKey } from './time';

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  activeDateKeys: Set<string>;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressText: string;
  progressPct: number;
  category: AchievementCategory;
  badgeTier: 'bronze' | 'silver' | 'gold' | 'emerald';
  unlockedAt?: string;
}

export function getDhakaWeekStartKey(dateKey: string = getDhakaDateKey()): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const utc = new Date(Date.UTC(y, m - 1, d));
  const day = utc.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  return addDaysToDateKey(dateKey, offsetToMonday);
}

export function computeStreakStats(
  sessions: StudySession[],
  topics: Topic[],
  revisions: RevisionItem[],
  pomodoroRecords: PomodoroRecord[],
  todayKey: string = getDhakaDateKey()
): StreakStats {
  const activeDates = new Set<string>();

  for (const s of sessions) {
    if (s.durationSeconds >= 60) {
      activeDates.add(s.dateKey);
    }
  }
  for (const t of topics) {
    if (!t.archived && (t.completed || t.status === 'completed') && t.completedAt) {
      activeDates.add(getDhakaDateKey(t.completedAt));
    }
  }
  for (const r of revisions) {
    if (r.status === 'completed' && r.completedDateKey) {
      activeDates.add(r.completedDateKey);
    }
  }
  for (const p of pomodoroRecords) {
    if (p.mode === 'focus' && p.durationSeconds >= 60) {
      activeDates.add(p.dateKey);
    }
  }

  const sorted = Array.from(activeDates).sort();
  const totalActiveDays = sorted.length;

  let longestStreak = 0;
  let running = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0) {
      running = 1;
    } else {
      const gap = diffDaysBetweenDateKeys(sorted[i - 1], sorted[i]);
      running = gap === 1 ? running + 1 : 1;
    }
    if (running > longestStreak) longestStreak = running;
  }

  let currentStreak = 0;
  if (activeDates.size > 0) {
    const cursorStart = activeDates.has(todayKey)
      ? todayKey
      : addDaysToDateKey(todayKey, -1);

    if (activeDates.has(cursorStart)) {
      let cursor = cursorStart;
      while (activeDates.has(cursor)) {
        currentStreak += 1;
        cursor = addDaysToDateKey(cursor, -1);
      }
    }
  }

  return {
    currentStreak,
    longestStreak,
    totalActiveDays,
    activeDateKeys: activeDates,
  };
}

export interface WeekStudyComparison {
  currentWeekStartKey: string;
  previousWeekStartKey: string;
  currentWeekSeconds: number;
  previousWeekSeconds: number;
  bestWeekKey: string | null;
  bestWeekSeconds: number;
  bestDayKey: string | null;
  bestDaySeconds: number;
  weeklyDeltaPct: number | null;
  improvedOverLastWeek: boolean;
  isPersonalBestWeek: boolean;
}

export function computeWeekStudyComparison(
  sessions: StudySession[],
  todayKey: string = getDhakaDateKey()
): WeekStudyComparison {
  const validSessions = sessions.filter((s) => s.durationSeconds >= 60);
  const currentWeekStartKey = getDhakaWeekStartKey(todayKey);
  const previousWeekStartKey = addDaysToDateKey(currentWeekStartKey, -7);

  const weekBuckets = new Map<string, number>();
  const dayBuckets = new Map<string, number>();

  for (const s of validSessions) {
    const wk = getDhakaWeekStartKey(s.dateKey);
    weekBuckets.set(wk, (weekBuckets.get(wk) || 0) + s.durationSeconds);
    dayBuckets.set(s.dateKey, (dayBuckets.get(s.dateKey) || 0) + s.durationSeconds);
  }

  const currentWeekSeconds = weekBuckets.get(currentWeekStartKey) || 0;
  const previousWeekSeconds = weekBuckets.get(previousWeekStartKey) || 0;

  let bestWeekKey: string | null = null;
  let bestWeekSeconds = 0;
  let priorBestWeekSeconds = 0;
  for (const [wk, sec] of weekBuckets.entries()) {
    if (sec > bestWeekSeconds) {
      bestWeekSeconds = sec;
      bestWeekKey = wk;
    }
    if (wk !== currentWeekStartKey && sec > priorBestWeekSeconds) {
      priorBestWeekSeconds = sec;
    }
  }

  let bestDayKey: string | null = null;
  let bestDaySeconds = 0;
  for (const [dk, sec] of dayBuckets.entries()) {
    if (sec > bestDaySeconds) {
      bestDaySeconds = sec;
      bestDayKey = dk;
    }
  }

  const weeklyDeltaPct =
    previousWeekSeconds > 0
      ? Math.round(((currentWeekSeconds - previousWeekSeconds) / previousWeekSeconds) * 100)
      : null;

  const improvedOverLastWeek =
    previousWeekSeconds >= 1800 &&
    (currentWeekSeconds - previousWeekSeconds >= 1800 ||
      (weeklyDeltaPct !== null && weeklyDeltaPct >= 15));

  const isPersonalBestWeek =
    currentWeekSeconds >= 7200 &&
    (priorBestWeekSeconds === 0 || currentWeekSeconds >= priorBestWeekSeconds);

  return {
    currentWeekStartKey,
    previousWeekStartKey,
    currentWeekSeconds,
    previousWeekSeconds,
    bestWeekKey,
    bestWeekSeconds,
    bestDayKey,
    bestDaySeconds,
    weeklyDeltaPct,
    improvedOverLastWeek,
    isPersonalBestWeek,
  };
}

export function computeAchievements(params: {
  chapters: Chapter[];
  topics: Topic[];
  problems: StudyProblem[];
  formulas: FormulaItem[];
  questions: DifficultQuestion[];
  notes: ChapterNote[];
  sessions: StudySession[];
  pomodoroRecords: PomodoroRecord[];
  revisions: RevisionItem[];
  recallSessions?: ActiveRecallRecord[];
  mistakes?: MistakeEntry[];
  flashcardReviews?: FlashcardReviewRecord[];
  flourishState?: FlourishState;
  achievementUnlocks?: AchievementUnlockRecord[];
  streak: StreakStats;
  todayKey?: string;
}): AchievementItem[] {
  const todayKey = params.todayKey || getDhakaDateKey();
  const validSessions = params.sessions.filter(
    (s) => s.durationSeconds >= FLOURISH_CONFIG.minValidSessionSeconds
  );
  const totalValidStudySeconds = validSessions.reduce((sum, s) => sum + s.durationSeconds, 0);
  const totalHours = totalValidStudySeconds / 3600;
  const validSessionCount = validSessions.length;

  const completedChapters = params.chapters.filter((c) => c.status === 'completed').length;
  const completedTopics = params.topics.filter(
    (t) => !t.archived && (t.completed || t.status === 'completed')
  ).length;
  const completedRevisions = params.revisions.filter((r) => r.status === 'completed').length;
  const recallCount = (params.recallSessions || []).length;
  const correctedMistakes = (params.mistakes || []).filter(
    (m) => m.status === 'corrected' || m.resolved
  ).length;
  const flashcardReviews = params.flashcardReviews || [];
  const totalFlashcardReviews = flashcardReviews.length;
  const currentWeekKey = getDhakaWeekStartKey(todayKey);
  const thisWeekFlashcardReviews = flashcardReviews.filter(
    (r) => r.weekKey === currentWeekKey
  ).length;

  const stageReached = params.flourishState?.highestStageReached || 1;
  const weekComparison = computeWeekStudyComparison(params.sessions, todayKey);
  const unlockMap = new Map(
    (params.achievementUnlocks || []).map((u) => [u.id, u.unlockedAt])
  );

  // Healthy balance check: >= 5 active days in last 7 days with at least 1 break logged
  const last7Keys = new Set(Array.from({ length: 7 }, (_, i) => addDaysToDateKey(todayKey, -i)));
  const activeLast7 = Array.from(last7Keys).filter((k) =>
    params.streak.activeDateKeys.has(k)
  ).length;
  const hasBreakLogged = params.pomodoroRecords.some(
    (p) => p.mode === 'break' && p.durationSeconds >= 60 && last7Keys.has(p.dateKey)
  );

  const pct = (current: number, target: number) =>
    Math.min(100, Math.max(0, Math.round((current / Math.max(1, target)) * 100)));

  const items: Omit<AchievementItem, 'unlockedAt'>[] = [
    // Category 1: Study Milestones
    {
      id: 'first_session',
      title: 'First Study Session',
      description: 'Complete your first verified study session (minimum 1 minute).',
      unlocked: validSessionCount >= 1,
      progressText: `${Math.min(1, validSessionCount)} / 1 session`,
      progressPct: pct(validSessionCount, 1),
      category: 'study_milestones',
      badgeTier: 'bronze',
    },
    {
      id: 'first_hour',
      title: '1-Hour Milestone',
      description: 'Accumulate 1 full hour of genuine study time.',
      unlocked: totalHours >= 1,
      progressText: `${Math.min(1, totalHours).toFixed(1)} / 1.0 h`,
      progressPct: pct(totalHours, 1),
      category: 'study_milestones',
      badgeTier: 'bronze',
    },
    {
      id: 'five_hours',
      title: '5-Hour Dedication',
      description: 'Accumulate 5 hours of documented study across sessions.',
      unlocked: totalHours >= 5,
      progressText: `${Math.min(5, totalHours).toFixed(1)} / 5.0 h`,
      progressPct: pct(totalHours, 5),
      category: 'study_milestones',
      badgeTier: 'silver',
    },
    {
      id: 'ten_hours',
      title: '10-Hour Foundation',
      description: 'Accumulate 10 hours of focused preparation.',
      unlocked: totalHours >= 10,
      progressText: `${Math.min(10, totalHours).toFixed(1)} / 10.0 h`,
      progressPct: pct(totalHours, 10),
      category: 'study_milestones',
      badgeTier: 'silver',
    },
    {
      id: 'fourteen_hours',
      title: '14-Hour Scholar',
      description: 'Accumulate 14 hours of cumulative study across multiple sessions and days.',
      unlocked: totalHours >= 14,
      progressText: `${Math.min(14, totalHours).toFixed(1)} / 14.0 h`,
      progressPct: pct(totalHours, 14),
      category: 'study_milestones',
      badgeTier: 'emerald',
    },
    {
      id: 'twentyfive_hours',
      title: '25-Hour Momentum',
      description: 'Accumulate 25 hours of sustained HSC study effort.',
      unlocked: totalHours >= 25,
      progressText: `${Math.min(25, totalHours).toFixed(1)} / 25.0 h`,
      progressPct: pct(totalHours, 25),
      category: 'study_milestones',
      badgeTier: 'gold',
    },
    {
      id: 'fifty_hours',
      title: '50-Hour Marathon Scholar',
      description: 'Accumulate 50 hours of documented preparation.',
      unlocked: totalHours >= 50,
      progressText: `${Math.min(50, totalHours).toFixed(1)} / 50.0 h`,
      progressPct: pct(totalHours, 50),
      category: 'study_milestones',
      badgeTier: 'gold',
    },
    {
      id: 'hundred_hours',
      title: '100-Hour Mastery Archive',
      description: 'Accumulate 100 hours of verified deep study.',
      unlocked: totalHours >= 100,
      progressText: `${Math.min(100, totalHours).toFixed(1)} / 100.0 h`,
      progressPct: pct(totalHours, 100),
      category: 'study_milestones',
      badgeTier: 'emerald',
    },

    // Category 2: Consistency
    {
      id: 'three_day_streak',
      title: 'Three-Day Spark',
      description: 'Maintain 3 consecutive active study days.',
      unlocked: params.streak.longestStreak >= 3,
      progressText: `${Math.min(3, params.streak.longestStreak)} / 3 days`,
      progressPct: pct(params.streak.longestStreak, 3),
      category: 'consistency',
      badgeTier: 'bronze',
    },
    {
      id: 'seven_day_streak',
      title: 'Seven-Day Discipline',
      description: 'Maintain 7 consecutive active study days.',
      unlocked: params.streak.longestStreak >= 7,
      progressText: `${Math.min(7, params.streak.longestStreak)} / 7 days`,
      progressPct: pct(params.streak.longestStreak, 7),
      category: 'consistency',
      badgeTier: 'silver',
    },
    {
      id: 'fourteen_day_streak',
      title: 'Fortnight Consistency',
      description: 'Maintain 14 consecutive active study days.',
      unlocked: params.streak.longestStreak >= 14,
      progressText: `${Math.min(14, params.streak.longestStreak)} / 14 days`,
      progressPct: pct(params.streak.longestStreak, 14),
      category: 'consistency',
      badgeTier: 'gold',
    },
    {
      id: 'thirty_day_streak',
      title: 'Monthly Consistency',
      description: 'Maintain 30 consecutive active study days.',
      unlocked: params.streak.longestStreak >= 30,
      progressText: `${Math.min(30, params.streak.longestStreak)} / 30 days`,
      progressPct: pct(params.streak.longestStreak, 30),
      category: 'consistency',
      badgeTier: 'emerald',
    },

    // Category 3: Revision
    {
      id: 'first_revision',
      title: 'First Spaced Review',
      description: 'Complete your first scheduled spaced revision.',
      unlocked: completedRevisions >= 1,
      progressText: `${Math.min(1, completedRevisions)} / 1`,
      progressPct: pct(completedRevisions, 1),
      category: 'revision',
      badgeTier: 'bronze',
    },
    {
      id: 'ten_revisions',
      title: 'Memory Retention',
      description: 'Complete 10 spaced repetition revisions.',
      unlocked: completedRevisions >= 10,
      progressText: `${Math.min(10, completedRevisions)} / 10`,
      progressPct: pct(completedRevisions, 10),
      category: 'revision',
      badgeTier: 'silver',
    },
    {
      id: 'thirty_revisions',
      title: 'Spaced Mastery',
      description: 'Complete 30 spaced repetition revisions across topics and chapters.',
      unlocked: completedRevisions >= 30,
      progressText: `${Math.min(30, completedRevisions)} / 30`,
      progressPct: pct(completedRevisions, 30),
      category: 'revision',
      badgeTier: 'gold',
    },

    // Category 4: Flashcard
    {
      id: 'flashcard_starter',
      title: 'Flashcard Starter',
      description: 'Review 5 flashcards across SM-2 or Weekly Review mode.',
      unlocked: totalFlashcardReviews >= 5,
      progressText: `${Math.min(5, totalFlashcardReviews)} / 5 reviews`,
      progressPct: pct(totalFlashcardReviews, 5),
      category: 'flashcard',
      badgeTier: 'bronze',
    },
    {
      id: 'flashcard_weekly_sprint',
      title: 'Weekly Recall Finisher',
      description: 'Review 15 flashcards within a single study week.',
      unlocked: thisWeekFlashcardReviews >= 15,
      progressText: `${Math.min(15, thisWeekFlashcardReviews)} / 15 this week`,
      progressPct: pct(thisWeekFlashcardReviews, 15),
      category: 'flashcard',
      badgeTier: 'silver',
    },
    {
      id: 'flashcard_deck_mastery',
      title: 'Deck Mastery',
      description: 'Log 50 total flashcard review rounds.',
      unlocked: totalFlashcardReviews >= 50,
      progressText: `${Math.min(50, totalFlashcardReviews)} / 50 reviews`,
      progressPct: pct(totalFlashcardReviews, 50),
      category: 'flashcard',
      badgeTier: 'gold',
    },

    // Category 5: Academic Progress
    {
      id: 'first_chapter',
      title: 'Chapter Milestone',
      description: 'Complete your first HSC chapter.',
      unlocked: completedChapters >= 1,
      progressText: `${Math.min(1, completedChapters)} / 1 chapter`,
      progressPct: pct(completedChapters, 1),
      category: 'academic_progress',
      badgeTier: 'bronze',
    },
    {
      id: 'five_chapters',
      title: 'Syllabus Momentum',
      description: 'Complete 5 HSC chapters.',
      unlocked: completedChapters >= 5,
      progressText: `${Math.min(5, completedChapters)} / 5 chapters`,
      progressPct: pct(completedChapters, 5),
      category: 'academic_progress',
      badgeTier: 'gold',
    },
    {
      id: 'twenty_topics',
      title: 'Topic Mastery',
      description: 'Complete 20 individual chapter topics.',
      unlocked: completedTopics >= 20,
      progressText: `${Math.min(20, completedTopics)} / 20 topics`,
      progressPct: pct(completedTopics, 20),
      category: 'academic_progress',
      badgeTier: 'silver',
    },
    {
      id: 'knowledge_vault',
      title: 'Structured Vault',
      description: 'Log at least 1 formula, 1 problem, and 1 difficult question.',
      unlocked:
        params.formulas.length >= 1 &&
        params.problems.length >= 1 &&
        params.questions.length >= 1,
      progressText: `${[params.formulas.length >= 1, params.problems.length >= 1, params.questions.length >= 1].filter(Boolean).length} / 3 logged`,
      progressPct: pct(
        [
          params.formulas.length >= 1,
          params.problems.length >= 1,
          params.questions.length >= 1,
        ].filter(Boolean).length,
        3
      ),
      category: 'academic_progress',
      badgeTier: 'bronze',
    },
    {
      id: 'active_recall_habit',
      title: 'Active Recall Practitioner',
      description: 'Complete 5 Active Recall drills across your HSC subjects.',
      unlocked: recallCount >= 5,
      progressText: `${Math.min(5, recallCount)} / 5 drills`,
      progressPct: pct(recallCount, 5),
      category: 'academic_progress',
      badgeTier: 'silver',
    },
    {
      id: 'mistake_transformer',
      title: 'Mistake Transformer',
      description: 'Practice and mark 3 logged mistakes as corrected.',
      unlocked: correctedMistakes >= 3,
      progressText: `${Math.min(3, correctedMistakes)} / 3 corrected`,
      progressPct: pct(correctedMistakes, 3),
      category: 'academic_progress',
      badgeTier: 'silver',
    },

    // Category 6: FLOURISH Cosmic Expansion
    {
      id: 'flourish_stage_2',
      title: 'FLOURISH: Early Orbit',
      description: 'Expand your FLOURISH universe to Stage 2 (2 hours cumulative study).',
      unlocked: stageReached >= 2,
      progressText: stageReached >= 2 ? 'Stage 2 reached' : `${Math.min(120, Math.floor(totalValidStudySeconds / 60))} / 120m`,
      progressPct: stageReached >= 2 ? 100 : pct(Math.floor(totalValidStudySeconds / 60), 120),
      category: 'flourish_growth',
      badgeTier: 'bronze',
    },
    {
      id: 'flourish_stage_3',
      title: 'FLOURISH: Solar System Rising',
      description: 'Expand your FLOURISH universe to Stage 3 (6 hours cumulative study).',
      unlocked: stageReached >= 3,
      progressText: stageReached >= 3 ? 'Stage 3 reached' : `${Math.min(360, Math.floor(totalValidStudySeconds / 60))} / 360m`,
      progressPct: stageReached >= 3 ? 100 : pct(Math.floor(totalValidStudySeconds / 60), 360),
      category: 'flourish_growth',
      badgeTier: 'silver',
    },
    {
      id: 'flourish_stage_4',
      title: 'FLOURISH: Radiant Horizon',
      description: 'Expand your FLOURISH universe to Stage 4 (14 hours cumulative study).',
      unlocked: stageReached >= 4,
      progressText: stageReached >= 4 ? 'Stage 4 reached' : `${Math.min(840, Math.floor(totalValidStudySeconds / 60))} / 840m`,
      progressPct: stageReached >= 4 ? 100 : pct(Math.floor(totalValidStudySeconds / 60), 840),
      category: 'flourish_growth',
      badgeTier: 'gold',
    },
    {
      id: 'flourish_stage_5',
      title: 'FLOURISH: Infinite Universe',
      description: 'Expand your FLOURISH universe to Stage 5 (30 hours cumulative study).',
      unlocked: stageReached >= 5,
      progressText: stageReached >= 5 ? 'Stage 5 reached' : `${Math.min(1800, Math.floor(totalValidStudySeconds / 60))} / 1800m`,
      progressPct: stageReached >= 5 ? 100 : pct(Math.floor(totalValidStudySeconds / 60), 1800),
      category: 'flourish_growth',
      badgeTier: 'emerald',
    },

    // Category 7: Personal Improvement
    {
      id: 'weekly_step_up',
      title: 'Weekly Step Up',
      description: 'Improve weekly study time by 15% (or +30 min) compared to your prior week.',
      unlocked: weekComparison.improvedOverLastWeek || unlockMap.has('weekly_step_up'),
      progressText: weekComparison.improvedOverLastWeek
        ? `+${weekComparison.weeklyDeltaPct ?? 0}% vs prior week`
        : weekComparison.previousWeekSeconds < 1800
          ? 'Log 30m+ in prior week to compare'
          : `${Math.round(weekComparison.currentWeekSeconds / 60)}m / ${Math.round(Math.max(weekComparison.previousWeekSeconds * 1.15, weekComparison.previousWeekSeconds + 1800) / 60)}m`,
      progressPct: weekComparison.improvedOverLastWeek
        ? 100
        : weekComparison.previousWeekSeconds >= 1800
          ? pct(
              weekComparison.currentWeekSeconds,
              Math.max(weekComparison.previousWeekSeconds * 1.15, weekComparison.previousWeekSeconds + 1800)
            )
          : 0,
      category: 'personal_improvement',
      badgeTier: 'silver',
    },
    {
      id: 'personal_best_week',
      title: 'Personal Best Week',
      description: 'Set a new weekly study record of at least 2 hours.',
      unlocked: weekComparison.isPersonalBestWeek || unlockMap.has('personal_best_week'),
      progressText: `${(weekComparison.currentWeekSeconds / 3600).toFixed(1)}h this week`,
      progressPct: weekComparison.isPersonalBestWeek
        ? 100
        : pct(weekComparison.currentWeekSeconds, Math.max(7200, weekComparison.bestWeekSeconds)),
      category: 'personal_improvement',
      badgeTier: 'gold',
    },
    {
      id: 'balanced_study_rhythm',
      title: 'Healthy Study Balance',
      description: 'Study on 5+ days in the last week while logging proper recovery breaks.',
      unlocked: (activeLast7 >= 5 && hasBreakLogged) || unlockMap.has('balanced_study_rhythm'),
      progressText: `${activeLast7}/5 active days · ${hasBreakLogged ? 'Break logged' : 'Log a break'}`,
      progressPct: Math.min(
        100,
        Math.round(((Math.min(5, activeLast7) / 5) * 0.8 + (hasBreakLogged ? 0.2 : 0)) * 100)
      ),
      category: 'personal_improvement',
      badgeTier: 'emerald',
    },
  ];

  return items.map((item) => {
    const persistedUnlock = unlockMap.get(item.id);
    const unlocked = item.unlocked || Boolean(persistedUnlock);
    return {
      ...item,
      unlocked,
      progressPct: unlocked ? 100 : item.progressPct,
      unlockedAt: persistedUnlock,
    };
  });
}

export interface MissionProgressItem {
  id: string;
  scope: 'daily' | 'weekly';
  title: string;
  current: number;
  target: number;
  unit: string;
  pct: number;
  completed: boolean;
}

export interface MissionsAnalyticsSummary {
  enabled: boolean;
  dailyMissions: MissionProgressItem[];
  weeklyChallenges: MissionProgressItem[];
  dailyCompletedCount: number;
  weeklyCompletedCount: number;
  healthyPacingNote: string;
}

export function computeMissionsAndChallenges(params: {
  missionState: MissionSettingsState;
  sessions: StudySession[];
  topics: Topic[];
  revisions: RevisionItem[];
  flashcardReviews: FlashcardReviewRecord[];
  pomodoroRecords: PomodoroRecord[];
  todayKey: string;
}): MissionsAnalyticsSummary {
  const { missionState, sessions, topics, revisions, flashcardReviews, pomodoroRecords, todayKey } =
    params;
  const weekStartKey = getDhakaWeekStartKey(todayKey);

  const todayFocusMinutes = Math.floor(
    sessions
      .filter((s) => s.dateKey === todayKey && s.durationSeconds >= 60)
      .reduce((sum, s) => sum + s.durationSeconds, 0) / 60
  );
  const todayTopicsDone = topics.filter(
    (t) =>
      !t.archived &&
      (t.completed || t.status === 'completed') &&
      t.completedAt &&
      getDhakaDateKey(t.completedAt) === todayKey
  ).length;
  const todayRevisionsDone = revisions.filter(
    (r) => r.status === 'completed' && r.completedDateKey === todayKey
  ).length;

  const weekStudyHours = Number(
    (
      sessions
        .filter((s) => s.dateKey >= weekStartKey && s.dateKey <= todayKey && s.durationSeconds >= 60)
        .reduce((sum, s) => sum + s.durationSeconds, 0) / 3600
    ).toFixed(1)
  );
  const weekFlashcardReviews = flashcardReviews.filter((r) => r.weekKey === weekStartKey).length;
  const weekRevisionsDone = revisions.filter(
    (r) =>
      r.status === 'completed' &&
      r.completedDateKey &&
      r.completedDateKey >= weekStartKey &&
      r.completedDateKey <= todayKey
  ).length;

  const mk = (
    id: string,
    scope: 'daily' | 'weekly',
    title: string,
    current: number,
    target: number,
    unit: string
  ): MissionProgressItem => ({
    id,
    scope,
    title,
    current,
    target: Math.max(1, target),
    unit,
    pct: Math.min(100, Math.round((current / Math.max(1, target)) * 100)),
    completed: current >= Math.max(1, target),
  });

  const dailyMissions = [
    mk(
      'daily_focus_minutes',
      'daily',
      'Focused Study Time',
      todayFocusMinutes,
      missionState.dailyFocusMinutesTarget,
      'min'
    ),
    mk(
      'daily_topics',
      'daily',
      'Complete Chapter Topics',
      todayTopicsDone,
      missionState.dailyTopicsTarget,
      'topics'
    ),
    mk(
      'daily_revisions',
      'daily',
      'Complete Scheduled Revisions',
      todayRevisionsDone,
      missionState.dailyRevisionsTarget,
      'revisions'
    ),
  ];

  const weeklyChallenges = [
    mk(
      'weekly_hours',
      'weekly',
      'Weekly Study Volume',
      weekStudyHours,
      missionState.weeklyStudyHoursTarget,
      'h'
    ),
    mk(
      'weekly_flashcards',
      'weekly',
      'Weekly Flashcard Reviews',
      weekFlashcardReviews,
      missionState.weeklyFlashcardTarget,
      'cards'
    ),
    mk(
      'weekly_revisions',
      'weekly',
      'Weekly Spaced Revisions',
      weekRevisionsDone,
      missionState.weeklyRevisionsTarget,
      'revisions'
    ),
  ];

  const todayBreakMin = Math.floor(
    pomodoroRecords
      .filter((p) => p.mode === 'break' && p.dateKey === todayKey)
      .reduce((sum, p) => sum + p.durationSeconds, 0) / 60
  );

  const healthyPacingNote =
    todayFocusMinutes >= 150 && todayBreakMin < 10
      ? 'You have logged high study minutes today. Remember to take regular breaks and rest your eyes.'
      : 'Optional pace goals adjust to your schedule with zero streak penalty when resting.';

  return {
    enabled: missionState.enabled,
    dailyMissions,
    weeklyChallenges,
    dailyCompletedCount: dailyMissions.filter((m) => m.completed).length,
    weeklyCompletedCount: weeklyChallenges.filter((m) => m.completed).length,
    healthyPacingNote,
  };
}

export interface GrowthJourneyItem {
  id: string;
  dateKey: string;
  timestamp: string;
  title: string;
  detail: string;
  kind: 'flourish' | 'achievement' | 'record';
}

export function computePersonalRecordsAndJourney(params: {
  sessions: StudySession[];
  flourishState: FlourishState;
  achievementUnlocks: AchievementUnlockRecord[];
  personalRecords: PersonalProgressRecord[];
  flashcardReviews: FlashcardReviewRecord[];
  todayKey: string;
}) {
  const weekComparison = computeWeekStudyComparison(params.sessions, params.todayKey);
  const flourishSummary = computeFlourishProgress(params.flourishState);

  const longestSessionSeconds = params.sessions.reduce(
    (max, s) => (s.durationSeconds > max ? s.durationSeconds : max),
    0
  );

  const thisWeekKey = getDhakaWeekStartKey(params.todayKey);
  const weeklyReviews = params.flashcardReviews.filter((r) => r.weekKey === thisWeekKey);
  const weeklyRemembered = weeklyReviews.filter((r) => r.outcome === 'remembered').length;

  const journey: GrowthJourneyItem[] = [];

  for (const stage of FLOURISH_CONFIG.stages) {
    const unlockedAt = params.flourishState.stageUnlockDates[stage.id];
    if (unlockedAt && stage.stageNumber > 1) {
      journey.push({
        id: `journey_fl_${stage.id}`,
        dateKey: getDhakaDateKey(unlockedAt),
        timestamp: unlockedAt,
        title: `FLOURISH Reached Stage ${stage.stageNumber}: ${stage.name}`,
        detail: `${stage.subtitle} (${Math.round(stage.minMinutes / 60)}h cumulative study)`,
        kind: 'flourish',
      });
    }
  }

  for (const unlock of params.achievementUnlocks) {
    journey.push({
      id: `journey_ach_${unlock.id}`,
      dateKey: unlock.unlockedDateKey,
      timestamp: unlock.unlockedAt,
      title: `Milestone Unlocked: ${unlock.title}`,
      detail: `Permanent reward recorded on ${unlock.unlockedDateKey}`,
      kind: 'achievement',
    });
  }

  for (const rec of params.personalRecords) {
    journey.push({
      id: `journey_rec_${rec.id}`,
      dateKey: rec.dateKey,
      timestamp: rec.createdAt,
      title: rec.title,
      detail: rec.detail,
      kind: 'record',
    });
  }

  journey.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    weekComparison,
    flourishSummary,
    longestSessionSeconds,
    weeklyFlashcardTotal: weeklyReviews.length,
    weeklyFlashcardRemembered: weeklyRemembered,
    journey,
  };
}

export function computeTodaySummary(
  sessions: StudySession[],
  topics: Topic[],
  pomodoroRecords: PomodoroRecord[],
  settings: StudySettings,
  todayKey: string = getDhakaDateKey()
) {
  const todayStudySeconds = sessions
    .filter((s) => s.dateKey === todayKey)
    .reduce((sum, s) => sum + s.durationSeconds, 0);

  const todayCompletedTopics = topics.filter(
    (t) =>
      !t.archived &&
      (t.completed || t.status === 'completed') &&
      t.completedAt &&
      getDhakaDateKey(t.completedAt) === todayKey
  ).length;

  const todayPomodoros = pomodoroRecords.filter(
    (p) => p.mode === 'focus' && p.completed && p.dateKey === todayKey
  ).length;

  const studyTargetSec = Math.max(1, settings.dailyStudyMinutesTarget) * 60;
  const studyPct = Math.min(100, Math.round((todayStudySeconds / studyTargetSec) * 100));
  const topicPct = Math.min(
    100,
    Math.round((todayCompletedTopics / Math.max(1, settings.dailyTopicTarget)) * 100)
  );
  const pomodoroPct = Math.min(
    100,
    Math.round((todayPomodoros / Math.max(1, settings.dailyPomodoroTarget)) * 100)
  );

  const overallGoalPct = Math.round((studyPct + topicPct + pomodoroPct) / 3);

  return {
    todayStudySeconds,
    todayCompletedTopics,
    todayPomodoros,
    studyPct,
    topicPct,
    pomodoroPct,
    overallGoalPct,
  };
}

export interface TopicSubjectBreakdownItem {
  subjectId: Topic['subjectId'];
  totalTopics: number;
  completedTopics: number;
  inProgressTopics: number;
  notStartedTopics: number;
  completionPct: number;
  topicStudySeconds: number;
  topicSessionCount: number;
  legacyChapterSeconds: number;
}

export interface TopicAnalyticsSummary {
  totalTopics: number;
  completedTopics: number;
  inProgressTopics: number;
  notStartedTopics: number;
  completionPct: number;
  totalTopicStudySeconds: number;
  topicTimerSessionSeconds: number;
  topicLinkedPomodoroSeconds: number;
  legacyChapterTimerSeconds: number;
  topTopics: {
    topic: Topic;
    chapterTitle: string;
    studySeconds: number;
  }[];
  bySubject: TopicSubjectBreakdownItem[];
}

export function computeTopicAnalyticsSummary(
  chapters: Chapter[],
  topics: Topic[],
  sessions: StudySession[]
): TopicAnalyticsSummary {
  const activeTopics = topics.filter((t) => !t.archived);
  const completedTopics = activeTopics.filter(
    (t) => t.status === 'completed' || t.completed
  ).length;
  const inProgressTopics = activeTopics.filter(
    (t) => t.status === 'in_progress'
  ).length;
  const notStartedTopics = Math.max(
    0,
    activeTopics.length - completedTopics - inProgressTopics
  );
  const completionPct =
    activeTopics.length > 0
      ? Math.round((completedTopics / activeTopics.length) * 100)
      : 0;

  let topicTimerSessionSeconds = 0;
  let topicLinkedPomodoroSeconds = 0;
  let legacyChapterTimerSeconds = 0;

  const topicSessionCounts = new Map<string, number>();
  const subjectTopicSessionCounts = new Map<Topic['subjectId'], number>();

  for (const s of sessions) {
    if (s.source === 'topic_timer') {
      topicTimerSessionSeconds += s.durationSeconds;
      if (s.topicId) {
        topicSessionCounts.set(s.topicId, (topicSessionCounts.get(s.topicId) || 0) + 1);
      }
      if (s.subjectId) {
        subjectTopicSessionCounts.set(
          s.subjectId,
          (subjectTopicSessionCounts.get(s.subjectId) || 0) + 1
        );
      }
    } else if (s.source === 'pomodoro' && s.topicId) {
      topicLinkedPomodoroSeconds += s.durationSeconds;
      topicSessionCounts.set(s.topicId, (topicSessionCounts.get(s.topicId) || 0) + 1);
      if (s.subjectId) {
        subjectTopicSessionCounts.set(
          s.subjectId,
          (subjectTopicSessionCounts.get(s.subjectId) || 0) + 1
        );
      }
    } else if (s.source === 'chapter_timer') {
      legacyChapterTimerSeconds += s.durationSeconds;
    }
  }

  const totalTopicStudySeconds = activeTopics.reduce(
    (sum, t) => sum + (t.accumulatedSeconds || 0),
    0
  );

  const chapterMap = new Map(chapters.map((c) => [c.id, c]));
  const topTopics = [...activeTopics]
    .filter((t) => (t.accumulatedSeconds || 0) > 0)
    .sort((a, b) => (b.accumulatedSeconds || 0) - (a.accumulatedSeconds || 0))
    .slice(0, 10)
    .map((topic) => ({
      topic,
      chapterTitle: chapterMap.get(topic.chapterId)?.title || 'Chapter',
      studySeconds: topic.accumulatedSeconds || 0,
    }));

  const subjectIds: Topic['subjectId'][] = [
    'bangla',
    'english',
    'ict',
    'physics',
    'chemistry',
    'biology',
    'higher_math',
  ];

  const bySubject: TopicSubjectBreakdownItem[] = subjectIds.map((subjectId) => {
    const subjTopics = activeTopics.filter((t) => t.subjectId === subjectId);
    const done = subjTopics.filter(
      (t) => t.status === 'completed' || t.completed
    ).length;
    const inProg = subjTopics.filter((t) => t.status === 'in_progress').length;
    const notStarted = Math.max(0, subjTopics.length - done - inProg);
    const topicStudySeconds = subjTopics.reduce(
      (sum, t) => sum + (t.accumulatedSeconds || 0),
      0
    );
    const legacyChapterSeconds = chapters
      .filter((c) => c.subjectId === subjectId)
      .reduce((sum, c) => sum + (c.accumulatedSeconds || 0), 0);

    return {
      subjectId,
      totalTopics: subjTopics.length,
      completedTopics: done,
      inProgressTopics: inProg,
      notStartedTopics: notStarted,
      completionPct:
        subjTopics.length > 0 ? Math.round((done / subjTopics.length) * 100) : 0,
      topicStudySeconds,
      topicSessionCount: subjectTopicSessionCounts.get(subjectId) || 0,
      legacyChapterSeconds,
    };
  });

  return {
    totalTopics: activeTopics.length,
    completedTopics,
    inProgressTopics,
    notStartedTopics,
    completionPct,
    totalTopicStudySeconds,
    topicTimerSessionSeconds,
    topicLinkedPomodoroSeconds,
    legacyChapterTimerSeconds,
    topTopics,
    bySubject,
  };
}
