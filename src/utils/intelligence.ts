import { computeFlourishProgress, createInitialFlourishState } from '../constants/flourish';
import { DEFAULT_REVISION_RULES, HSC_SUBJECTS, SUBJECT_MAP } from '../constants/subjects';
import {
  ActiveRecallRecord,
  Chapter,
  ExamDeadline,
  Flashcard,
  FlashcardReviewRecord,
  FlourishState,
  MistakeCategory,
  MistakeEntry,
  PlannerTask,
  PomodoroRecord,
  PriorityLevel,
  QuizAttempt,
  RecallRating,
  RevisionItem,
  RevisionPerformanceRating,
  RevisionRuleConfig,
  StudySession,
  StudySettings,
  SubjectId,
  Topic,
} from '../types/study';
import { getDhakaWeekStartKey } from './analytics';
import { addDaysToDateKey, diffDaysBetweenDateKeys, generateId, getDhakaDateKey } from './time';

const PRIORITY_WEIGHT: Record<PriorityLevel, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export function normalizeRecallToPerformance(
  rating?: RecallRating | RevisionPerformanceRating | null
): RevisionPerformanceRating {
  if (rating === 'easy') return 'easy';
  if (rating === 'difficult' || rating === 'again') return 'difficult';
  return 'partial';
}

export function getMistakeCategoryLabel(cat: MistakeCategory | string): string {
  switch (cat) {
    case 'calculation':
      return 'Calculation Error';
    case 'conceptual':
      return 'Conceptual Error';
    case 'formula':
      return 'Formula Error';
    case 'sign_error':
      return 'Sign Error';
    case 'misunderstood_question':
      return 'Misunderstood Question';
    case 'incorrect_method':
      return 'Incorrect Method';
    case 'forgotten_information':
      return 'Forgotten Information';
    case 'other':
      return 'Other';
    case 'memory':
      return 'Memory Gap';
    case 'carelessness':
      return 'Carelessness / Misread';
    case 'time_management':
      return 'Time Management';
    case 'incomplete_answer':
      return 'Incomplete Answer';
    default:
      return String(cat).replace(/_/g, ' ');
  }
}

// Feature 02: Adaptive Revision Engine (Configurable Deterministic Rules)
export function computeAdaptiveNextRevisionDays(
  currentIntervalDays: number,
  rating: RecallRating | RevisionPerformanceRating,
  baseIntervals: number[],
  rules: RevisionRuleConfig = DEFAULT_REVISION_RULES
): number {
  const sorted = [...baseIntervals].sort((a, b) => a - b);
  const perf = normalizeRecallToPerformance(rating);

  if (rating === 'again' || perf === 'difficult') {
    return Math.max(1, Math.round(rules.difficultDays || 1));
  }
  if (perf === 'easy') {
    const scaled = Math.round(Math.max(1, currentIntervalDays) * (rules.easyMultiplier || 2.0));
    const skipStep = sorted.filter((d) => d > currentIntervalDays)[1];
    return Math.max(rules.easyMinDays || 7, skipStep ? Math.max(skipStep, scaled) : scaled);
  }
  // 'partial' / 'good'
  const nextStep = sorted.find((d) => d > currentIntervalDays);
  const scaled = Math.round(Math.max(1, currentIntervalDays) * (rules.partialMultiplier || 1.0));
  return Math.max(rules.partialMinDays || 3, nextStep ?? Math.max(scaled, currentIntervalDays + 2));
}

// Feature 04: Flashcard SM-2 Spaced Repetition
export function computeFlashcardNextReview(
  card: Flashcard,
  rating: RecallRating,
  todayKey: string
): Pick<Flashcard, 'easeFactor' | 'intervalDays' | 'repetitions' | 'nextReviewDateKey' | 'lastRating'> {
  let ease = card.easeFactor || 2.5;
  let reps = card.repetitions || 0;
  let interval = card.intervalDays || 1;

  if (rating === 'again') {
    reps = 0;
    interval = 1;
    ease = Math.max(1.3, ease - 0.2);
  } else if (rating === 'difficult') {
    reps += 1;
    interval = reps === 1 ? 1 : Math.max(2, Math.round(interval * 1.2));
    ease = Math.max(1.3, ease - 0.14);
  } else if (rating === 'good') {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 6;
    else interval = Math.round(interval * ease);
  } else {
    // easy
    reps += 1;
    if (reps === 1) interval = 3;
    else if (reps === 2) interval = 8;
    else interval = Math.round(interval * ease * 1.3);
    ease = Math.min(3.0, ease + 0.12);
  }

  return {
    easeFactor: Number(ease.toFixed(2)),
    intervalDays: interval,
    repetitions: reps,
    nextReviewDateKey: addDaysToDateKey(todayKey, interval),
    lastRating: rating,
  };
}

export interface ChapterWeaknessReport {
  chapter: Chapter;
  subjectName: string;
  score: number; // Higher = weaker (0-100)
  reasons: string[];
  mistakeCount: number;
  overdueRevisionCount: number;
  retentionEstimate: number | null; // null if insufficient evidence
}

export interface SubjectWeaknessSummary {
  subjectId: SubjectId;
  subjectName: string;
  banglaName: string;
  hasEnoughData: boolean;
  weaknessScore: number;
  reasons: string[];
  mistakeCount: number;
  overdueRevisions: number;
  totalStudySeconds: number;
}

// Feature 09 & 10: Evidence-Based Weakness Detection & Retention Estimates
export function analyzeWeaknessesAndRetention(params: {
  chapters: Chapter[];
  topics: Topic[];
  revisions: RevisionItem[];
  mistakes: MistakeEntry[];
  recallSessions: ActiveRecallRecord[];
  quizAttempts: QuizAttempt[];
  sessions: StudySession[];
  todayKey: string;
}) {
  const {
    chapters,
    topics,
    revisions,
    mistakes,
    recallSessions,
    quizAttempts,
    sessions,
    todayKey,
  } = params;

  const chapterWeaknesses: ChapterWeaknessReport[] = [];

  for (const ch of chapters) {
    const chMistakes = mistakes.filter((m) => m.chapterId === ch.id && !m.resolved);
    const chOverdue = revisions.filter(
      (r) =>
        r.chapterId === ch.id &&
        r.status === 'pending' &&
        r.scheduledDateKey < todayKey
    );
    const chCompletedRevs = revisions.filter(
      (r) => r.chapterId === ch.id && r.status === 'completed'
    );
    const chRecalls = recallSessions.filter((r) => r.chapterId === ch.id);
    const chTopics = topics.filter((t) => t.chapterId === ch.id && !t.archived);
    const chQuizAnswers = quizAttempts.flatMap((a) =>
      a.chapterIds.includes(ch.id)
        ? (a.answers || []).filter((ans) => ans.isCorrect !== null)
        : []
    );
    const chManualTests = quizAttempts.filter(
      (a) =>
        a.chapterIds.includes(ch.id) &&
        typeof a.obtainedMarks === 'number' &&
        typeof a.totalMarks === 'number' &&
        a.totalMarks > 0
    );

    // Retention estimate strictly from recall ratings, revision ratings & scored tests
    const ratingSignals: number[] = [];
    for (const r of chCompletedRevs) {
      if (r.recallRating === 'again') ratingSignals.push(25);
      else if (r.recallRating === 'difficult') ratingSignals.push(55);
      else if (r.recallRating === 'good') ratingSignals.push(82);
      else if (r.recallRating === 'easy') ratingSignals.push(95);
    }
    for (const rc of chRecalls) {
      if (rc.rating === 'again') ratingSignals.push(25);
      else if (rc.rating === 'difficult') ratingSignals.push(55);
      else if (rc.rating === 'good') ratingSignals.push(80);
      else if (rc.rating === 'easy') ratingSignals.push(95);
    }
    for (const ans of chQuizAnswers) {
      ratingSignals.push(ans.isCorrect ? 95 : 25);
    }
    for (const mt of chManualTests) {
      const pct = Math.max(0, Math.min(100, Math.round(((mt.obtainedMarks || 0) / (mt.totalMarks || 1)) * 100)));
      ratingSignals.push(pct);
    }

    const retentionEstimate =
      ratingSignals.length > 0
        ? Math.round(
            ratingSignals.reduce((sum, v) => sum + v, 0) / ratingSignals.length
          )
        : null;

    // Only flag weakness when genuine evidence exists
    const reasons: string[] = [];
    let score = 0;

    if (chMistakes.length >= 2) {
      score += Math.min(40, chMistakes.length * 12);
      reasons.push(`${chMistakes.length} unresolved mistakes`);
    } else if (chMistakes.length === 1) {
      score += 12;
      reasons.push('1 unresolved mistake');
    }

    if (chOverdue.length > 0) {
      score += Math.min(35, chOverdue.length * 15);
      reasons.push(`${chOverdue.length} overdue revision${chOverdue.length > 1 ? 's' : ''}`);
    }

    if (retentionEstimate !== null && retentionEstimate < 65) {
      score += Math.round((70 - retentionEstimate) * 0.8);
      reasons.push(`Low estimated retention (${retentionEstimate}%)`);
    }

    if (ch.status === 'in_progress' && chTopics.length >= 2) {
      const pct =
        chTopics.filter((t) => t.status === 'completed' || t.completed).length / chTopics.length;
      if (pct < 0.4) {
        score += 12;
        reasons.push(`Only ${Math.round(pct * 100)}% topics finished`);
      }
    }

    if (score >= 18 && reasons.length > 0) {
      chapterWeaknesses.push({
        chapter: ch,
        subjectName: SUBJECT_MAP[ch.subjectId].englishName,
        score: Math.min(100, score),
        reasons,
        mistakeCount: chMistakes.length,
        overdueRevisionCount: chOverdue.length,
        retentionEstimate,
      });
    }
  }

  chapterWeaknesses.sort((a, b) => b.score - a.score);

  const subjectSummaries: SubjectWeaknessSummary[] = HSC_SUBJECTS.map((subj) => {
    const subjMistakes = mistakes.filter(
      (m) => m.subjectId === subj.id && !m.resolved
    ).length;
    const subjOverdue = revisions.filter(
      (r) =>
        r.subjectId === subj.id &&
        r.status === 'pending' &&
        r.scheduledDateKey < todayKey
    ).length;
    const subjAttempts = quizAttempts.filter((a) => a.subjectId === subj.id);
    const subjManual = subjAttempts.filter(
      (a) => typeof a.obtainedMarks === 'number' && typeof a.totalMarks === 'number' && a.totalMarks > 0
    );
    const subjAuto = subjAttempts.reduce((s, a) => s + a.autoScoredCount, 0);
    const subjCorrect = subjAttempts.reduce((s, a) => s + a.autoCorrectCount, 0);
    const subjStudySec = sessions
      .filter((s) => s.subjectId === subj.id)
      .reduce((sum, s) => sum + s.durationSeconds, 0);
    const subjRecalls = recallSessions.filter((r) => r.subjectId === subj.id);

    const evidenceCount = subjMistakes + subjOverdue + subjAuto + subjManual.length + subjRecalls.length;
    const hasEnoughData = evidenceCount >= 2;

    const reasons: string[] = [];
    let score = 0;
    if (subjMistakes > 0) {
      score += Math.min(40, subjMistakes * 10);
      reasons.push(`${subjMistakes} unresolved mistake${subjMistakes > 1 ? 's' : ''}`);
    }
    if (subjOverdue > 0) {
      score += Math.min(35, subjOverdue * 12);
      reasons.push(`${subjOverdue} overdue revision${subjOverdue > 1 ? 's' : ''}`);
    }
    if (subjManual.length > 0) {
      const obtainedSum = subjManual.reduce((s, a) => s + (a.obtainedMarks || 0), 0);
      const totalSum = subjManual.reduce((s, a) => s + (a.totalMarks || 0), 0);
      const acc = totalSum > 0 ? Math.round((obtainedSum / totalSum) * 100) : 0;
      if (acc < 70) {
        score += 70 - acc;
        reasons.push(`${acc}% test average`);
      }
    } else if (subjAuto >= 3) {
      const acc = Math.round((subjCorrect / subjAuto) * 100);
      if (acc < 70) {
        score += 70 - acc;
        reasons.push(`${acc}% quiz accuracy`);
      }
    }

    return {
      subjectId: subj.id,
      subjectName: subj.englishName,
      banglaName: subj.banglaName,
      hasEnoughData,
      weaknessScore: Math.min(100, score),
      reasons,
      mistakeCount: subjMistakes,
      overdueRevisions: subjOverdue,
      totalStudySeconds: subjStudySec,
    };
  }).sort((a, b) => b.weaknessScore - a.weaknessScore);

  return { chapterWeaknesses, subjectSummaries };
}

export interface PriorityRecommendation {
  id: string;
  kind: 'revision' | 'chapter';
  title: string;
  subtitle: string;
  subjectId: SubjectId;
  chapterId: string;
  score: number;
  suggestedMinutes: number;
  reasons: string[];
}

// Feature 11: Study Priority Engine
export function computeStudyPriorities(params: {
  chapters: Chapter[];
  revisions: RevisionItem[];
  mistakes: MistakeEntry[];
  settings: StudySettings;
  examDeadlines: ExamDeadline[];
  todayKey: string;
}): PriorityRecommendation[] {
  const { chapters, revisions, mistakes, settings, examDeadlines, todayKey } = params;
  const recs: PriorityRecommendation[] = [];

  // Nearest exam days by subject or overall
  const nearestOverallDays = (() => {
    const candidates: number[] = [];
    if (settings.examDateIso) {
      const d = diffDaysBetweenDateKeys(todayKey, settings.examDateIso.slice(0, 10));
      if (d >= 0) candidates.push(d);
    }
    for (const ex of examDeadlines) {
      const d = diffDaysBetweenDateKeys(todayKey, ex.examDateIso.slice(0, 10));
      if (d >= 0) candidates.push(d);
    }
    return candidates.length > 0 ? Math.min(...candidates) : null;
  })();

  const examUrgencyBoost =
    nearestOverallDays !== null && nearestOverallDays <= 30
      ? 25
      : nearestOverallDays !== null && nearestOverallDays <= 90
      ? 12
      : 0;

  // 1. Overdue & Today Revisions
  for (const rev of revisions) {
    if (rev.status !== 'pending') continue;
    const daysDelta = diffDaysBetweenDateKeys(todayKey, rev.scheduledDateKey);
    if (daysDelta > 2) continue;

    const ch = chapters.find((c) => c.id === rev.chapterId);
    if (!ch) continue;
    const subj = SUBJECT_MAP[rev.subjectId];
    const subjWeight = PRIORITY_WEIGHT[settings.subjectPriorities[rev.subjectId] || 'medium'];

    let score = 50 + subjWeight * 6 + examUrgencyBoost;
    const reasons: string[] = [];
    if (daysDelta < 0) {
      score += Math.min(40, Math.abs(daysDelta) * 8);
      reasons.push(`Overdue by ${Math.abs(daysDelta)}d`);
    } else if (daysDelta === 0) {
      score += 22;
      reasons.push('Scheduled for today');
    } else {
      reasons.push(`Due in ${daysDelta}d`);
    }
    reasons.push(`Revision #${rev.revisionNumber}`);

    recs.push({
      id: `rec_rev_${rev.id}`,
      kind: 'revision',
      title: `Revise: ${ch.title}`,
      subtitle: `${subj.englishName} · Revision ${rev.revisionNumber}`,
      subjectId: rev.subjectId,
      chapterId: ch.id,
      score,
      suggestedMinutes: 35,
      reasons,
    });
  }

  // 2. Unfinished / High-Priority / High-Mistake Chapters
  for (const ch of chapters) {
    if (ch.status === 'completed') continue;
    const subj = SUBJECT_MAP[ch.subjectId];
    const subjWeight = PRIORITY_WEIGHT[settings.subjectPriorities[ch.subjectId] || 'medium'];
    const chWeight = PRIORITY_WEIGHT[ch.priority || 'medium'];
    const unresolvedMistakes = mistakes.filter(
      (m) => m.chapterId === ch.id && !m.resolved
    ).length;

    let score = subjWeight * 8 + chWeight * 10 + examUrgencyBoost;
    const reasons: string[] = [];

    if (ch.status === 'in_progress') {
      score += 18;
      reasons.push('In progress');
    } else {
      reasons.push('Not started');
    }

    if (unresolvedMistakes > 0) {
      score += Math.min(24, unresolvedMistakes * 8);
      reasons.push(`${unresolvedMistakes} unresolved mistake${unresolvedMistakes > 1 ? 's' : ''}`);
    }

    if ((ch.priority || 'medium') === 'critical' || (ch.priority || 'medium') === 'high') {
      reasons.push(`${ch.priority} priority`);
    }

    recs.push({
      id: `rec_ch_${ch.id}`,
      kind: 'chapter',
      title: ch.title,
      subtitle: `${subj.englishName}`,
      subjectId: ch.subjectId,
      chapterId: ch.id,
      score,
      suggestedMinutes: 50,
      reasons,
    });
  }

  return recs.sort((a, b) => b.score - a.score);
}

export type PriorityGroupId = 'pcm' | 'biology' | 'bangla' | 'english' | 'ict';

export interface PriorityGroupDefinition {
  id: PriorityGroupId;
  title: string;
  subtitle: string;
  subjectIds: SubjectId[];
}

export const PRIORITY_SUBJECT_GROUPS: PriorityGroupDefinition[] = [
  {
    id: 'pcm',
    title: 'PCM',
    subtitle: 'Physics (পদার্থবিজ্ঞান) · Chemistry (রসায়ন) · Higher Mathematics (উচ্চতর গণিত)',
    subjectIds: ['physics', 'chemistry', 'higher_math'],
  },
  {
    id: 'biology',
    title: 'Biology',
    subtitle: 'জীববিজ্ঞান',
    subjectIds: ['biology'],
  },
  {
    id: 'bangla',
    title: 'Bangla',
    subtitle: 'বাংলা',
    subjectIds: ['bangla'],
  },
  {
    id: 'english',
    title: 'English',
    subtitle: 'ইংরেজি',
    subjectIds: ['english'],
  },
  {
    id: 'ict',
    title: 'ICT',
    subtitle: 'তথ্য ও যোগাযোগ প্রযুক্তি',
    subjectIds: ['ict'],
  },
];

export interface GroupedPriorityRecommendations {
  group: PriorityGroupDefinition;
  recommendations: PriorityRecommendation[];
}

export function computeGroupedStudyPriorities(params: {
  chapters: Chapter[];
  revisions: RevisionItem[];
  mistakes: MistakeEntry[];
  settings: StudySettings;
  examDeadlines: ExamDeadline[];
  todayKey: string;
}): GroupedPriorityRecommendations[] {
  const allRecs = computeStudyPriorities(params);
  return PRIORITY_SUBJECT_GROUPS.map((group) => {
    const allowed = new Set<SubjectId>(group.subjectIds);
    const items = allRecs
      .filter((rec) => allowed.has(rec.subjectId))
      .sort((a, b) => b.score - a.score);
    return {
      group,
      recommendations: items,
    };
  });
}

// Feature 01: Smart Study Planner Schedule Generator
export function generateSuggestedSchedule(params: {
  recommendations: PriorityRecommendation[];
  existingTasks: PlannerTask[];
  availableHoursPerDay: number;
  startDateKey: string;
  daysCount: number;
}): PlannerTask[] {
  const { recommendations, existingTasks, availableHoursPerDay, startDateKey, daysCount } = params;
  const maxMinutesPerDay = Math.max(30, Math.round(availableHoursPerDay * 60));
  const created: PlannerTask[] = [];
  const nowIso = new Date().toISOString();

  // Avoid scheduling duplicate chapter tasks already present on the same date
  const usedKeys = new Set(
    existingTasks
      .filter((t) => !t.completed && t.chapterId)
      .map((t) => `${t.scheduledDateKey}_${t.chapterId}`)
  );

  let recIdx = 0;
  for (let d = 0; d < daysCount && recIdx < recommendations.length; d++) {
    const dayKey = addDaysToDateKey(startDateKey, d);
    const alreadyAllocated = existingTasks
      .filter((t) => t.scheduledDateKey === dayKey && !t.completed)
      .reduce((sum, t) => sum + t.estimatedMinutes, 0);

    let remaining = maxMinutesPerDay - alreadyAllocated;
    while (remaining >= 30 && recIdx < recommendations.length) {
      const rec = recommendations[recIdx];
      recIdx += 1;
      const dedupKey = `${dayKey}_${rec.chapterId}`;
      if (usedKeys.has(dedupKey)) continue;
      usedKeys.add(dedupKey);

      const mins = Math.min(remaining, rec.suggestedMinutes);
      created.push({
        id: generateId(),
        title: rec.title,
        subjectId: rec.subjectId,
        paperKey: null,
        chapterId: rec.chapterId,
        scheduledDateKey: dayKey,
        estimatedMinutes: mins,
        priority: rec.score >= 85 ? 'high' : 'medium',
        completed: false,
        source: 'suggested',
        notes: rec.reasons.join(' · '),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      remaining -= mins;
    }
  }

  return created;
}

// Feature 16: Exam Readiness Score (Estimate Only — transparent breakdown)
export function computeExamReadiness(params: {
  chapters: Chapter[];
  topics: Topic[];
  revisions: RevisionItem[];
  quizAttempts: QuizAttempt[];
  weaknessesCount: number;
}) {
  const { chapters, topics, revisions, quizAttempts, weaknessesCount } = params;

  const syllabusPct =
    chapters.length > 0
      ? Math.round(
          (chapters.filter((c) => c.status === 'completed').length / chapters.length) * 100
        )
      : 0;

  const activeTopics = topics.filter((t) => !t.archived);
  const topicPct =
    activeTopics.length > 0
      ? Math.round(
          (activeTopics.filter((t) => t.status === 'completed' || t.completed).length /
            activeTopics.length) *
            100
        )
      : syllabusPct;

  const revisionPct =
    revisions.length > 0
      ? Math.round(
          (revisions.filter((r) => r.status === 'completed').length / revisions.length) * 100
        )
      : 0;

  const manualScored = quizAttempts.filter(
    (a) => typeof a.obtainedMarks === 'number' && typeof a.totalMarks === 'number' && a.totalMarks > 0
  );
  const manualObtained = manualScored.reduce((s, a) => s + (a.obtainedMarks || 0), 0);
  const manualTotal = manualScored.reduce((s, a) => s + (a.totalMarks || 0), 0);

  const totalAutoQ = quizAttempts.reduce((s, a) => s + a.autoScoredCount, 0);
  const totalAutoCorrect = quizAttempts.reduce((s, a) => s + a.autoCorrectCount, 0);
  const quizPct =
    manualTotal > 0
      ? Math.round((manualObtained / manualTotal) * 100)
      : totalAutoQ > 0
      ? Math.round((totalAutoCorrect / totalAutoQ) * 100)
      : null;

  // Transparent weighted estimate
  const hasAnyData =
    chapters.some((c) => c.status !== 'not_started') ||
    activeTopics.some(
      (t) => t.status !== 'not_started' || (t.accumulatedSeconds || 0) > 0
    ) ||
    revisions.length > 0 ||
    manualTotal > 0 ||
    totalAutoQ > 0;

  if (!hasAnyData) {
    return {
      hasEnoughData: false,
      overallScore: 0,
      syllabusPct,
      topicPct,
      revisionPct,
      quizPct,
      weaknessPenalty: 0,
    };
  }

  const weaknessPenalty = Math.min(15, weaknessesCount * 2);
  const rawScore =
    syllabusPct * 0.4 +
    topicPct * 0.25 +
    revisionPct * 0.2 +
    (quizPct !== null ? quizPct : syllabusPct) * 0.15 -
    weaknessPenalty;

  return {
    hasEnoughData: true,
    overallScore: Math.max(0, Math.min(100, Math.round(rawScore))),
    syllabusPct,
    topicPct,
    revisionPct,
    quizPct,
    weaknessPenalty,
  };
}

// Feature 15 & 28: Study Consistency & Performance Insights
export function computeConsistencyAndInsights(params: {
  sessions: StudySession[];
  pomodoroRecords: PomodoroRecord[];
  mistakes: MistakeEntry[];
  chapters: Chapter[];
  todayKey: string;
}) {
  const { sessions, pomodoroRecords, mistakes, chapters, todayKey } = params;

  const dayMap = new Map<string, number>();
  for (const s of sessions) {
    if (s.durationSeconds >= 60) {
      dayMap.set(s.dateKey, (dayMap.get(s.dateKey) || 0) + s.durationSeconds);
    }
  }

  const last7Keys = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(todayKey, -i));
  const last30Keys = Array.from({ length: 30 }, (_, i) => addDaysToDateKey(todayKey, -i));

  const activeLast7 = last7Keys.filter((k) => dayMap.has(k)).length;
  const activeLast30 = last30Keys.filter((k) => dayMap.has(k)).length;
  const missedLast30 = 30 - activeLast30;

  const totalLast30Seconds = last30Keys.reduce((sum, k) => sum + (dayMap.get(k) || 0), 0);
  const avgDailySecondsLast30 = Math.round(totalLast30Seconds / 30);

  // Insights strictly from real records
  const subjectTotals = new Map<SubjectId, number>();
  for (const s of sessions) {
    if (s.subjectId) {
      subjectTotals.set(s.subjectId, (subjectTotals.get(s.subjectId) || 0) + s.durationSeconds);
    }
  }
  const subjEntries = Array.from(subjectTotals.entries()).sort((a, b) => b[1] - a[1]);
  const mostStudiedSubject = subjEntries.length > 0 ? SUBJECT_MAP[subjEntries[0][0]].englishName : null;

  // Least studied among subjects that have chapters
  const leastStudiedSubject = (() => {
    if (sessions.length < 3) return null;
    const ranked = HSC_SUBJECTS.map((subj) => ({
      name: subj.englishName,
      sec: subjectTotals.get(subj.id) || 0,
    })).sort((a, b) => a.sec - b.sec);
    return ranked[0]?.name || null;
  })();

  // Most productive weekday
  const weekdayTotals = new Map<string, number>();
  for (const [key, sec] of dayMap.entries()) {
    const [y, m, d] = key.split('-').map(Number);
    const wd = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(y, m - 1, d))
    );
    weekdayTotals.set(wd, (weekdayTotals.get(wd) || 0) + sec);
  }
  const topWeekday =
    Array.from(weekdayTotals.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  // Most frequent mistake category
  const catCounts = new Map<string, number>();
  for (const m of mistakes) {
    catCounts.set(m.category, (catCounts.get(m.category) || 0) + 1);
  }
  const topMistakeCategory =
    Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  // Most difficult chapter (by mistake count)
  const chMistakeCounts = new Map<string, number>();
  for (const m of mistakes) {
    chMistakeCounts.set(m.chapterId, (chMistakeCounts.get(m.chapterId) || 0) + 1);
  }
  const hardestChEntry = Array.from(chMistakeCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  const mostDifficultChapter = hardestChEntry
    ? chapters.find((c) => c.id === hardestChEntry[0])?.title || null
    : null;

  const focusCycles = pomodoroRecords.filter((p) => p.mode === 'focus');
  const avgFocusMinutes =
    focusCycles.length > 0
      ? Math.round(
          focusCycles.reduce((s, p) => s + p.durationSeconds, 0) / focusCycles.length / 60
        )
      : null;

  return {
    weeklyConsistencyPct: Math.round((activeLast7 / 7) * 100),
    monthlyConsistencyPct: Math.round((activeLast30 / 30) * 100),
    activeLast7,
    activeLast30,
    missedLast30,
    avgDailySecondsLast30,
    mostStudiedSubject,
    leastStudiedSubject,
    topWeekday,
    topMistakeCategory,
    mostDifficultChapter,
    avgFocusMinutes,
    todayDateKey: getDhakaDateKey(),
  };
}

export interface DeterministicRecommendation {
  id: string;
  ruleName: string;
  severity: 'critical' | 'high' | 'medium';
  triggerMetric: string;
  explanation: string;
  targetSubjectId?: SubjectId;
  targetChapterId?: string;
  suggestedAction: string;
  suggestedView: 'revisions' | 'mistakes' | 'recall' | 'pomodoro' | 'subjects';
}

export interface RepeatedMistakeTopicItem {
  topicId: string | null;
  topicTitle: string;
  chapterId: string;
  chapterTitle: string;
  subjectId: SubjectId;
  subjectName: string;
  totalMistakes: number;
  unresolvedMistakes: number;
}

export interface AdvancedAnalyticsReport {
  revisionAnalysis: {
    total: number;
    completed: number;
    upcoming: number;
    overdue: number;
    completionPct: number;
    onTimeRate: number;
    trendDirection: 'improving' | 'declining' | 'steady' | 'insufficient_data';
    trendDeltaPct: number;
    weakChapters: { chapterId: string; title: string; subjectName: string; overdueCount: number; difficultCount: number }[];
    frequentlyForgottenTopics: { topicId: string; title: string; chapterId: string; chapterTitle: string; subjectName: string; difficultCount: number; overdueCount: number }[];
    performanceSeries: { dateKey: string; label: string; scorePct: number; count: number }[];
  };
  recallAnalysis: {
    total: number;
    fullCount: number;
    partialCount: number;
    noneCount: number;
    successRatePct: number;
    strongTopics: { key: string; title: string; chapterTitle: string; subjectName: string; scorePct: number; attempts: number }[];
    weakTopics: { key: string; topicId: string | null; chapterId: string; title: string; chapterTitle: string; subjectName: string; scorePct: number; attempts: number }[];
    lowestRecallChapters: { chapterId: string; title: string; subjectName: string; scorePct: number; attempts: number }[];
    trendSeries: { dateKey: string; label: string; successPct: number; attempts: number }[];
  };
  mistakeAnalysis: {
    total: number;
    corrected: number;
    unresolved: number;
    repeatedTopicsCount: number;
    repeatedTopics: RepeatedMistakeTopicItem[];
    byCategory: { category: MistakeCategory; label: string; count: number; unresolvedCount: number }[];
    bySubject: { subjectId: SubjectId; subjectName: string; total: number; unresolved: number }[];
    byChapter: { chapterId: string; title: string; subjectName: string; total: number; unresolved: number }[];
  };
  flourishAnalysis: {
    stageNumber: number;
    stageName: string;
    stageSubtitle: string;
    growthPoints: number;
    cumulativeValidSeconds: number;
    progressToNextPct: number;
    nextStageName: string | null;
    unlockedCosmeticsCount: number;
  };
  flashcardReviewAnalysis: {
    totalReviews: number;
    thisWeekReviews: number;
    thisWeekRemembered: number;
    thisWeekNeedsPractice: number;
    thisWeekAccuracyPct: number;
    allTimeRemembered: number;
    allTimeNeedsPractice: number;
  };
  automaticSummary: {
    lowestCompletionSubject: { subjectName: string; pct: number; completed: number; total: number } | null;
    mostOverdueRevisionSubject: { subjectName: string; overdueCount: number } | null;
    monthlyConsistencyPct: number;
    activeLast30: number;
  };
  recommendations: DeterministicRecommendation[];
}

export function computeAdvancedAnalyticsReport(params: {
  chapters: Chapter[];
  topics: Topic[];
  sessions: StudySession[];
  pomodoroRecords: PomodoroRecord[];
  revisions: RevisionItem[];
  recallSessions: ActiveRecallRecord[];
  mistakes: MistakeEntry[];
  flourishState?: FlourishState;
  flashcardReviews?: FlashcardReviewRecord[];
  todayKey: string;
  startDateKey: string | null;
  endDateKey: string;
}): AdvancedAnalyticsReport {
  const {
    chapters,
    topics,
    sessions,
    revisions,
    recallSessions,
    mistakes,
    flourishState,
    flashcardReviews = [],
    todayKey,
    startDateKey,
    endDateKey,
  } = params;

  const inRange = (dk?: string | null) => {
    if (!dk) return !startDateKey;
    if (startDateKey && dk < startDateKey) return false;
    if (dk > endDateKey) return false;
    return true;
  };

  const chapterMap = new Map(chapters.map((c) => [c.id, c]));
  const topicMap = new Map(topics.map((t) => [t.id, t]));

  // 1. Revision Analysis
  const scopedRevisions = startDateKey
    ? revisions.filter((r) => inRange(r.completedDateKey || r.scheduledDateKey))
    : revisions;
  const completedRevs = scopedRevisions.filter((r) => r.status === 'completed');
  const overdueRevs = revisions.filter((r) => r.status === 'pending' && r.scheduledDateKey < todayKey);
  const upcomingRevs = revisions.filter((r) => r.status === 'pending' && r.scheduledDateKey >= todayKey);
  const onTimeCompleted = completedRevs.filter(
    (r) => r.completedDateKey && r.completedDateKey <= r.scheduledDateKey
  ).length;

  const revScoreOf = (r: RevisionItem): number | null => {
    const perf = r.performanceRating || (r.recallRating ? normalizeRecallToPerformance(r.recallRating) : null);
    if (!perf) return null;
    if (perf === 'easy') return 100;
    if (perf === 'partial') return 60;
    return 25;
  };

  const scoredCompletedRevs = completedRevs
    .filter((r) => revScoreOf(r) !== null)
    .sort((a, b) => (a.completedDateKey || a.scheduledDateKey).localeCompare(b.completedDateKey || b.scheduledDateKey));

  let trendDirection: 'improving' | 'declining' | 'steady' | 'insufficient_data' = 'insufficient_data';
  let trendDeltaPct = 0;
  if (scoredCompletedRevs.length >= 4) {
    const mid = Math.floor(scoredCompletedRevs.length / 2);
    const firstAvg =
      scoredCompletedRevs.slice(0, mid).reduce((s, r) => s + (revScoreOf(r) || 0), 0) / mid;
    const secondAvg =
      scoredCompletedRevs.slice(mid).reduce((s, r) => s + (revScoreOf(r) || 0), 0) /
      (scoredCompletedRevs.length - mid);
    trendDeltaPct = Math.round(secondAvg - firstAvg);
    if (trendDeltaPct >= 8) trendDirection = 'improving';
    else if (trendDeltaPct <= -8) trendDirection = 'declining';
    else trendDirection = 'steady';
  } else if (scoredCompletedRevs.length >= 1) {
    trendDirection = 'steady';
  }

  const revDateBuckets = new Map<string, { sum: number; count: number }>();
  for (const r of scoredCompletedRevs) {
    const dk = r.completedDateKey || r.scheduledDateKey;
    const sc = revScoreOf(r) || 0;
    const prev = revDateBuckets.get(dk) || { sum: 0, count: 0 };
    revDateBuckets.set(dk, { sum: prev.sum + sc, count: prev.count + 1 });
  }
  const performanceSeries = Array.from(revDateBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([dk, v]) => ({
      dateKey: dk,
      label: dk.slice(5),
      scorePct: Math.round(v.sum / v.count),
      count: v.count,
    }));

  const weakChRevMap = new Map<string, { overdueCount: number; difficultCount: number }>();
  for (const r of overdueRevs) {
    const cur = weakChRevMap.get(r.chapterId) || { overdueCount: 0, difficultCount: 0 };
    cur.overdueCount += 1;
    weakChRevMap.set(r.chapterId, cur);
  }
  for (const r of completedRevs) {
    if (revScoreOf(r) === 25) {
      const cur = weakChRevMap.get(r.chapterId) || { overdueCount: 0, difficultCount: 0 };
      cur.difficultCount += 1;
      weakChRevMap.set(r.chapterId, cur);
    }
  }
  const weakChapters = Array.from(weakChRevMap.entries())
    .map(([chapterId, counts]) => {
      const ch = chapterMap.get(chapterId);
      return {
        chapterId,
        title: ch?.title || 'Chapter',
        subjectName: ch ? SUBJECT_MAP[ch.subjectId].englishName : '',
        ...counts,
      };
    })
    .filter((x) => x.overdueCount > 0 || x.difficultCount > 0)
    .sort((a, b) => b.difficultCount * 2 + b.overdueCount - (a.difficultCount * 2 + a.overdueCount))
    .slice(0, 8);

  const forgottenTopicMap = new Map<string, { difficultCount: number; overdueCount: number }>();
  for (const r of overdueRevs) {
    if (!r.topicId) continue;
    const cur = forgottenTopicMap.get(r.topicId) || { difficultCount: 0, overdueCount: 0 };
    cur.overdueCount += 1;
    forgottenTopicMap.set(r.topicId, cur);
  }
  for (const r of completedRevs) {
    if (!r.topicId) continue;
    if (revScoreOf(r) === 25) {
      const cur = forgottenTopicMap.get(r.topicId) || { difficultCount: 0, overdueCount: 0 };
      cur.difficultCount += 1;
      forgottenTopicMap.set(r.topicId, cur);
    }
  }
  const frequentlyForgottenTopics = Array.from(forgottenTopicMap.entries())
    .map(([topicId, counts]) => {
      const tp = topicMap.get(topicId);
      const ch = tp ? chapterMap.get(tp.chapterId) : undefined;
      return {
        topicId,
        title: tp?.title || 'Topic',
        chapterId: ch?.id || '',
        chapterTitle: ch?.title || 'Chapter',
        subjectName: tp ? SUBJECT_MAP[tp.subjectId].englishName : '',
        ...counts,
      };
    })
    .sort((a, b) => b.difficultCount * 2 + b.overdueCount - (a.difficultCount * 2 + a.overdueCount))
    .slice(0, 8);

  // 2. Active Recall Analysis
  const scopedRecalls = recallSessions.filter((r) => inRange(r.dateKey));
  const recallPerfOf = (r: ActiveRecallRecord): 'full' | 'partial' | 'none' => {
    if (r.performance) return r.performance;
    if (r.rating === 'easy' || r.rating === 'good') return 'full';
    if (r.rating === 'difficult') return 'partial';
    return 'none';
  };
  let fullCount = 0;
  let partialCount = 0;
  let noneCount = 0;
  for (const rc of scopedRecalls) {
    const p = recallPerfOf(rc);
    if (p === 'full') fullCount += 1;
    else if (p === 'partial') partialCount += 1;
    else noneCount += 1;
  }
  const successRatePct =
    scopedRecalls.length > 0
      ? Math.round(((fullCount + partialCount * 0.5) / scopedRecalls.length) * 100)
      : 0;

  const recallTopicBuckets = new Map<
    string,
    { topicId: string | null; chapterId: string; title: string; chapterTitle: string; subjectName: string; sum: number; attempts: number }
  >();
  const recallChBuckets = new Map<
    string,
    { title: string; subjectName: string; sum: number; attempts: number }
  >();
  const recallDateBuckets = new Map<string, { sum: number; count: number }>();

  for (const rc of scopedRecalls) {
    const p = recallPerfOf(rc);
    const pts = p === 'full' ? 100 : p === 'partial' ? 50 : 0;
    const ch = chapterMap.get(rc.chapterId);
    const tp = rc.topicId ? topicMap.get(rc.topicId) : undefined;
    const subjectName = SUBJECT_MAP[rc.subjectId]?.englishName || rc.subjectId;

    const tKey = rc.topicId || `ch:${rc.chapterId}`;
    const existingT = recallTopicBuckets.get(tKey) || {
      topicId: rc.topicId ?? null,
      chapterId: rc.chapterId,
      title: tp?.title || `${ch?.title || 'Chapter'} (General)`,
      chapterTitle: ch?.title || 'Chapter',
      subjectName,
      sum: 0,
      attempts: 0,
    };
    existingT.sum += pts;
    existingT.attempts += 1;
    recallTopicBuckets.set(tKey, existingT);

    const existingCh = recallChBuckets.get(rc.chapterId) || {
      title: ch?.title || 'Chapter',
      subjectName,
      sum: 0,
      attempts: 0,
    };
    existingCh.sum += pts;
    existingCh.attempts += 1;
    recallChBuckets.set(rc.chapterId, existingCh);

    const dBucket = recallDateBuckets.get(rc.dateKey) || { sum: 0, count: 0 };
    dBucket.sum += pts;
    dBucket.count += 1;
    recallDateBuckets.set(rc.dateKey, dBucket);
  }

  const allRecallTopics = Array.from(recallTopicBuckets.entries()).map(([key, v]) => ({
    key,
    topicId: v.topicId,
    chapterId: v.chapterId,
    title: v.title,
    chapterTitle: v.chapterTitle,
    subjectName: v.subjectName,
    scorePct: Math.round(v.sum / v.attempts),
    attempts: v.attempts,
  }));

  const strongTopics = allRecallTopics
    .filter((t) => t.scorePct >= 75)
    .sort((a, b) => b.scorePct - a.scorePct || b.attempts - a.attempts)
    .slice(0, 8);
  const weakTopics = allRecallTopics
    .filter((t) => t.scorePct < 70)
    .sort((a, b) => a.scorePct - b.scorePct || b.attempts - a.attempts)
    .slice(0, 8);
  const lowestRecallChapters = Array.from(recallChBuckets.entries())
    .map(([chapterId, v]) => ({
      chapterId,
      title: v.title,
      subjectName: v.subjectName,
      scorePct: Math.round(v.sum / v.attempts),
      attempts: v.attempts,
    }))
    .filter((c) => c.scorePct < 75)
    .sort((a, b) => a.scorePct - b.scorePct || b.attempts - a.attempts)
    .slice(0, 8);

  const trendSeries = Array.from(recallDateBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([dk, v]) => ({
      dateKey: dk,
      label: dk.slice(5),
      successPct: Math.round(v.sum / v.count),
      attempts: v.count,
    }));

  // 3. Mistake Analysis
  const scopedMistakes = mistakes.filter((m) => inRange(m.dateKey));
  const correctedMistakes = scopedMistakes.filter((m) => m.resolved).length;
  const unresolvedMistakes = scopedMistakes.length - correctedMistakes;

  const mistakeTopicGroups = new Map<string, RepeatedMistakeTopicItem>();
  for (const m of mistakes) {
    const key = m.topicId ? `tp:${m.topicId}` : `ch:${m.chapterId}`;
    const tp = m.topicId ? topicMap.get(m.topicId) : undefined;
    const ch = chapterMap.get(m.chapterId);
    const cur = mistakeTopicGroups.get(key) || {
      topicId: m.topicId ?? null,
      topicTitle: tp?.title || `${ch?.title || 'Chapter'} (General)`,
      chapterId: m.chapterId,
      chapterTitle: ch?.title || 'Chapter',
      subjectId: m.subjectId,
      subjectName: SUBJECT_MAP[m.subjectId]?.englishName || m.subjectId,
      totalMistakes: 0,
      unresolvedMistakes: 0,
    };
    cur.totalMistakes += 1;
    if (!m.resolved) cur.unresolvedMistakes += 1;
    mistakeTopicGroups.set(key, cur);
  }
  const repeatedTopics = Array.from(mistakeTopicGroups.values())
    .filter((x) => x.totalMistakes >= 2)
    .sort((a, b) => b.unresolvedMistakes - a.unresolvedMistakes || b.totalMistakes - a.totalMistakes);

  const catCounts = new Map<MistakeCategory, { count: number; unresolved: number }>();
  for (const m of scopedMistakes) {
    const cur = catCounts.get(m.category) || { count: 0, unresolved: 0 };
    cur.count += 1;
    if (!m.resolved) cur.unresolved += 1;
    catCounts.set(m.category, cur);
  }
  const byCategory = Array.from(catCounts.entries())
    .map(([category, v]) => ({
      category,
      label: getMistakeCategoryLabel(category),
      count: v.count,
      unresolvedCount: v.unresolved,
    }))
    .sort((a, b) => b.count - a.count);

  const bySubjectMistakes = HSC_SUBJECTS.map((s) => {
    const items = scopedMistakes.filter((m) => m.subjectId === s.id);
    return {
      subjectId: s.id,
      subjectName: s.englishName,
      total: items.length,
      unresolved: items.filter((m) => !m.resolved).length,
    };
  })
    .filter((s) => s.total > 0)
    .sort((a, b) => b.total - a.total);

  const chMistakeMap = new Map<string, { total: number; unresolved: number }>();
  for (const m of scopedMistakes) {
    const cur = chMistakeMap.get(m.chapterId) || { total: 0, unresolved: 0 };
    cur.total += 1;
    if (!m.resolved) cur.unresolved += 1;
    chMistakeMap.set(m.chapterId, cur);
  }
  const byChapterMistakes = Array.from(chMistakeMap.entries())
    .map(([chapterId, v]) => {
      const ch = chapterMap.get(chapterId);
      return {
        chapterId,
        title: ch?.title || 'Chapter',
        subjectName: ch ? SUBJECT_MAP[ch.subjectId].englishName : '',
        ...v,
      };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  // 4. FLOURISH & Flashcard Weekly Review Analysis
  const flourishSummary = computeFlourishProgress(
    flourishState || createInitialFlourishState()
  );
  const currentWeekKey = getDhakaWeekStartKey(todayKey);
  const thisWeekFlashcards = flashcardReviews.filter((r) => r.weekKey === currentWeekKey);
  const thisWeekRemembered = thisWeekFlashcards.filter((r) => r.outcome === 'remembered').length;
  const thisWeekNeedsPractice = thisWeekFlashcards.filter(
    (r) => r.outcome === 'needs_practice'
  ).length;
  const allTimeRemembered = flashcardReviews.filter((r) => r.outcome === 'remembered').length;
  const allTimeNeedsPractice = flashcardReviews.filter(
    (r) => r.outcome === 'needs_practice'
  ).length;
  const scopedFlashcardReviews = startDateKey
    ? flashcardReviews.filter((r) => inRange(r.dateKey))
    : flashcardReviews;

  // 5. Automatic Summary Reports
  const subjectCompletions = HSC_SUBJECTS.map((subj) => {
    const subjChs = chapters.filter((c) => c.subjectId === subj.id);
    const done = subjChs.filter((c) => c.status === 'completed').length;
    const pct = subjChs.length > 0 ? Math.round((done / subjChs.length) * 100) : 0;
    return {
      subjectId: subj.id,
      subjectName: subj.englishName,
      completed: done,
      total: subjChs.length,
      pct,
    };
  }).filter((s) => s.total > 0);
  const lowestCompletionSubject =
    subjectCompletions.sort((a, b) => a.pct - b.pct)[0] || null;

  const overdueBySubject = HSC_SUBJECTS.map((subj) => ({
    subjectId: subj.id,
    subjectName: subj.englishName,
    overdueCount: overdueRevs.filter((r) => r.subjectId === subj.id).length,
  }))
    .filter((s) => s.overdueCount > 0)
    .sort((a, b) => b.overdueCount - a.overdueCount);
  const mostOverdueRevisionSubject = overdueBySubject[0] || null;

  const last30Keys = Array.from({ length: 30 }, (_, i) => addDaysToDateKey(todayKey, -i));
  const activeDaySet = new Set(sessions.filter((s) => s.durationSeconds >= 60).map((s) => s.dateKey));
  const activeLast30 = last30Keys.filter((k) => activeDaySet.has(k)).length;
  const monthlyConsistencyPct = Math.round((activeLast30 / 30) * 100);

  // 6. Deterministic IF-THEN Recommendation Engine
  const recommendations: DeterministicRecommendation[] = [];

  if (overdueRevs.length > 0 && mostOverdueRevisionSubject) {
    recommendations.push({
      id: 'rule_overdue_revisions',
      ruleName: 'IF Overdue Revisions > 0',
      severity: overdueRevs.length >= 4 ? 'critical' : 'high',
      triggerMetric: `${overdueRevs.length} overdue revision${overdueRevs.length > 1 ? 's' : ''} (${mostOverdueRevisionSubject.subjectName}: ${mostOverdueRevisionSubject.overdueCount})`,
      explanation: `${mostOverdueRevisionSubject.subjectName} has ${mostOverdueRevisionSubject.overdueCount} overdue spaced revision${mostOverdueRevisionSubject.overdueCount > 1 ? 's' : ''}. Completing overdue reviews first prevents forgetting curve decay.`,
      targetSubjectId: mostOverdueRevisionSubject.subjectId,
      suggestedAction: 'Clear Today & Overdue Revisions',
      suggestedView: 'revisions',
    });
  }

  if (repeatedTopics.length > 0) {
    const topRep = repeatedTopics[0];
    recommendations.push({
      id: 'rule_repeated_mistakes',
      ruleName: 'IF Topic Mistakes >= 2',
      severity: topRep.unresolvedMistakes >= 2 ? 'critical' : 'high',
      triggerMetric: `${topRep.topicTitle} (${topRep.totalMistakes} errors, ${topRep.unresolvedMistakes} unresolved)`,
      explanation: `Repeated mistakes detected in ${topRep.subjectName} · ${topRep.topicTitle}. Review mistake explanations and drill with Active Recall.`,
      targetSubjectId: topRep.subjectId,
      targetChapterId: topRep.chapterId,
      suggestedAction: 'Review Mistakes & Retest Topic',
      suggestedView: 'mistakes',
    });
  }

  if (weakTopics.length > 0) {
    const worstTopic = weakTopics[0];
    recommendations.push({
      id: 'rule_low_active_recall',
      ruleName: 'IF Active Recall Score < 70%',
      severity: worstTopic.scorePct < 45 ? 'critical' : 'high',
      triggerMetric: `${worstTopic.title} (${worstTopic.scorePct}% recall across ${worstTopic.attempts} attempt${worstTopic.attempts > 1 ? 's' : ''})`,
      explanation: `Recall strength for "${worstTopic.title}" (${worstTopic.subjectName}) is below 70%. Schedule an extra Spaced Revision or run a targeted Active Recall drill.`,
      targetChapterId: worstTopic.chapterId,
      suggestedAction: 'Run Active Recall Drill',
      suggestedView: 'recall',
    });
  }

  if (lowestCompletionSubject && lowestCompletionSubject.pct < 50 && chapters.some((c) => c.status !== 'not_started')) {
    recommendations.push({
      id: 'rule_low_subject_completion',
      ruleName: 'IF Lowest Subject Completion < 50%',
      severity: lowestCompletionSubject.pct < 20 ? 'high' : 'medium',
      triggerMetric: `${lowestCompletionSubject.subjectName} at ${lowestCompletionSubject.pct}% (${lowestCompletionSubject.completed}/${lowestCompletionSubject.total} chapters)`,
      explanation: `${lowestCompletionSubject.subjectName} currently trails behind your other HSC subjects. Dedicate a focused Pomodoro block to raise syllabus coverage.`,
      targetSubjectId: lowestCompletionSubject.subjectId,
      suggestedAction: 'Open Focus Timer',
      suggestedView: 'pomodoro',
    });
  }

  const last7Keys = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(todayKey, -i));
  const activeLast7 = last7Keys.filter((k) => activeDaySet.has(k)).length;
  if (sessions.length > 0 && activeLast7 < 4) {
    recommendations.push({
      id: 'rule_consistency_drop',
      ruleName: 'IF Weekly Active Days < 4 of 7',
      severity: activeLast7 <= 1 ? 'high' : 'medium',
      triggerMetric: `${activeLast7}/7 active days in the last week (${monthlyConsistencyPct}% 30d consistency)`,
      explanation:
        'Weekly study consistency dropped below 4 active days. Start a short 25-minute focus cycle in Focus Timer to rebuild steady daily rhythm.',
      suggestedAction: 'Start 25m Focus Cycle',
      suggestedView: 'pomodoro',
    });
  }

  return {
    revisionAnalysis: {
      total: scopedRevisions.length,
      completed: completedRevs.length,
      upcoming: upcomingRevs.length,
      overdue: overdueRevs.length,
      completionPct:
        scopedRevisions.length > 0
          ? Math.round((completedRevs.length / scopedRevisions.length) * 100)
          : 0,
      onTimeRate:
        completedRevs.length > 0 ? Math.round((onTimeCompleted / completedRevs.length) * 100) : 0,
      trendDirection,
      trendDeltaPct,
      weakChapters,
      frequentlyForgottenTopics,
      performanceSeries,
    },
    recallAnalysis: {
      total: scopedRecalls.length,
      fullCount,
      partialCount,
      noneCount,
      successRatePct,
      strongTopics,
      weakTopics,
      lowestRecallChapters,
      trendSeries,
    },
    mistakeAnalysis: {
      total: scopedMistakes.length,
      corrected: correctedMistakes,
      unresolved: unresolvedMistakes,
      repeatedTopicsCount: repeatedTopics.length,
      repeatedTopics,
      byCategory,
      bySubject: bySubjectMistakes,
      byChapter: byChapterMistakes,
    },
    flourishAnalysis: {
      stageNumber: flourishSummary.stage.stageNumber,
      stageName: flourishSummary.stage.name,
      stageSubtitle: flourishSummary.stage.subtitle,
      growthPoints: flourishSummary.growthPoints,
      cumulativeValidSeconds: flourishSummary.cumulativeValidSeconds,
      progressToNextPct: flourishSummary.progressToNextPct,
      nextStageName: flourishSummary.nextStage?.name ?? null,
      unlockedCosmeticsCount:
        flourishSummary.unlockedEnvironments.length +
        flourishSummary.unlockedFoliage.length +
        flourishSummary.unlockedSeasons.length,
    },
    flashcardReviewAnalysis: {
      totalReviews: scopedFlashcardReviews.length,
      thisWeekReviews: thisWeekFlashcards.length,
      thisWeekRemembered,
      thisWeekNeedsPractice,
      thisWeekAccuracyPct:
        thisWeekFlashcards.length > 0
          ? Math.round((thisWeekRemembered / thisWeekFlashcards.length) * 100)
          : 0,
      allTimeRemembered,
      allTimeNeedsPractice,
    },
    automaticSummary: {
      lowestCompletionSubject,
      mostOverdueRevisionSubject,
      monthlyConsistencyPct,
      activeLast30,
    },
    recommendations,
  };
}
