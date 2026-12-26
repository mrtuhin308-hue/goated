import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  Brain,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Flame,
  Gauge,
  Layers,
  RotateCw,
  ShieldAlert,
  Target,
  TreeDeciduous,
  TrendingUp,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { AppView, SubjectId } from '../../types/study';
import {
  computeAchievements,
  computeMissionsAndChallenges,
  computeStreakStats,
  computeTopicAnalyticsSummary,
} from '../../utils/analytics';
import {
  analyzeWeaknessesAndRetention,
  computeAdvancedAnalyticsReport,
  computeConsistencyAndInsights,
  computeExamReadiness,
  getMistakeCategoryLabel,
} from '../../utils/intelligence';
import {
  addDaysToDateKey,
  diffDaysBetweenDateKeys,
  formatDateKeyReadable,
  formatDurationCompact,
  formatHoursDecimal,
} from '../../utils/time';

type RangeKey = '7d' | '30d' | '90d' | 'custom' | 'all';
type ReportScope = 'weekly' | 'monthly' | 'subject';

interface StudyAnalyticsViewProps {
  onNavigate?: (view: AppView) => void;
  onOpenChapter?: (chapterId: string) => void;
  onPracticeRecall?: (selection: {
    subjectId?: SubjectId;
    chapterId?: string;
    topicId?: string | null;
  }) => void;
}

export const StudyAnalyticsView: React.FC<StudyAnalyticsViewProps> = ({
  onNavigate,
  onOpenChapter,
  onPracticeRecall,
}) => {
  const {
    chapters,
    topics,
    problems,
    formulas,
    questions,
    notes,
    sessions,
    pomodoroRecords,
    revisions,
    mistakes,
    recallSessions,
    quizAttempts,
    flashcardReviews,
    flourishState,
    achievementUnlocks,
    missionState,
    todayKey,
    addToast,
  } = useStudy();

  const [range, setRange] = useState<RangeKey>('30d');
  const [customStartDate, setCustomStartDate] = useState<string>(() =>
    addDaysToDateKey(todayKey, -13)
  );
  const [customEndDate, setCustomEndDate] = useState<string>(todayKey);
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [reportScope, setReportScope] = useState<ReportScope>('weekly');
  const [reportSubject, setReportSubject] = useState<SubjectId>('physics');
  const [copiedReport, setCopiedReport] = useState(false);

  const { startDateKey, endDateKey } = useMemo(() => {
    if (range === '7d') {
      return { startDateKey: addDaysToDateKey(todayKey, -6), endDateKey: todayKey };
    }
    if (range === '30d') {
      return { startDateKey: addDaysToDateKey(todayKey, -29), endDateKey: todayKey };
    }
    if (range === '90d') {
      return { startDateKey: addDaysToDateKey(todayKey, -89), endDateKey: todayKey };
    }
    if (range === 'custom') {
      const s = customStartDate || addDaysToDateKey(todayKey, -13);
      const e = customEndDate || todayKey;
      return s <= e
        ? { startDateKey: s, endDateKey: e }
        : { startDateKey: e, endDateKey: s };
    }
    return { startDateKey: null as string | null, endDateKey: todayKey };
  }, [customEndDate, customStartDate, range, todayKey]);

  const filteredSessions = useMemo(() => {
    if (!startDateKey) return sessions;
    return sessions.filter((s) => s.dateKey >= startDateKey && s.dateKey <= endDateKey);
  }, [endDateKey, sessions, startDateKey]);

  const filteredPomodoros = useMemo(() => {
    if (!startDateKey) return pomodoroRecords;
    return pomodoroRecords.filter(
      (p) => p.dateKey >= startDateKey && p.dateKey <= endDateKey
    );
  }, [endDateKey, pomodoroRecords, startDateKey]);

  const totalStudySeconds = useMemo(
    () => filteredSessions.reduce((sum, s) => sum + s.durationSeconds, 0),
    [filteredSessions]
  );

  // Study Time by Subject
  const subjectData = useMemo(() => {
    const totals = new Map<string, number>();
    for (const s of filteredSessions) {
      if (s.subjectId) {
        totals.set(s.subjectId, (totals.get(s.subjectId) || 0) + s.durationSeconds);
      }
    }
    return HSC_SUBJECTS.map((subj) => ({
      name: subj.englishName,
      minutes: Math.round((totals.get(subj.id) || 0) / 60),
      hours: Number(((totals.get(subj.id) || 0) / 3600).toFixed(2)),
    }));
  }, [filteredSessions]);

  // Subject Comparison Table (All-time real records across 7 HSC subjects)
  const subjectComparison = useMemo(() => {
    return HSC_SUBJECTS.map((subj) => {
      const subjChs = chapters.filter((c) => c.subjectId === subj.id);
      const completedCh = subjChs.filter((c) => c.status === 'completed').length;
      const subjSecs = sessions
        .filter((s) => s.subjectId === subj.id)
        .reduce((sum, s) => sum + s.durationSeconds, 0);
      const unresolvedMistakes = mistakes.filter(
        (m) => m.subjectId === subj.id && !m.resolved
      ).length;
      const subjAttempts = quizAttempts.filter((a) => a.subjectId === subj.id);
      const manualScored = subjAttempts.filter(
        (a) =>
          typeof a.obtainedMarks === 'number' &&
          typeof a.totalMarks === 'number' &&
          a.totalMarks > 0
      );
      const manualObtained = manualScored.reduce((s, a) => s + (a.obtainedMarks || 0), 0);
      const manualTotal = manualScored.reduce((s, a) => s + (a.totalMarks || 0), 0);
      const autoCount = subjAttempts.reduce((s, a) => s + a.autoScoredCount, 0);
      const autoCorrect = subjAttempts.reduce((s, a) => s + a.autoCorrectCount, 0);
      const quizAccuracy =
        manualTotal > 0
          ? Math.round((manualObtained / manualTotal) * 100)
          : autoCount > 0
          ? Math.round((autoCorrect / autoCount) * 100)
          : null;
      const testCountLabel =
        manualScored.length > 0
          ? `${manualScored.length} test${manualScored.length === 1 ? '' : 's'}`
          : `${autoCount} Qs`;

      return {
        subject: subj,
        totalChapters: subjChs.length,
        completedChapters: completedCh,
        completionPct:
          subjChs.length > 0 ? Math.round((completedCh / subjChs.length) * 100) : 0,
        studySeconds: subjSecs,
        unresolvedMistakes,
        quizAccuracy,
        testCountLabel,
      };
    });
  }, [chapters, mistakes, quizAttempts, sessions]);

  // Time Series (Daily / Weekly / Monthly)
  const durationSeries = useMemo(() => {
    if (granularity === 'daily') {
      const span =
        range === 'custom' && startDateKey
          ? Math.min(60, Math.max(1, diffDaysBetweenDateKeys(startDateKey, endDateKey) + 1))
          : range === '7d'
          ? 7
          : 30;
      const start =
        range === 'custom' && startDateKey
          ? addDaysToDateKey(endDateKey, -(span - 1))
          : addDaysToDateKey(todayKey, -(span - 1));
      const dayTotals = new Map<string, number>();
      for (const s of filteredSessions) {
        dayTotals.set(s.dateKey, (dayTotals.get(s.dateKey) || 0) + s.durationSeconds);
      }
      const arr = [];
      for (let i = 0; i < span; i++) {
        const key = addDaysToDateKey(start, i);
        const mins = Math.round((dayTotals.get(key) || 0) / 60);
        arr.push({
          label: key.slice(5),
          fullDate: formatDateKeyReadable(key),
          minutes: mins,
        });
      }
      return arr;
    }

    if (granularity === 'weekly') {
      const weekBuckets = new Map<string, number>();
      for (const s of filteredSessions) {
        const [y, m, d] = s.dateKey.split('-').map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d));
        const weekStartKey = addDaysToDateKey(s.dateKey, -dt.getUTCDay());
        weekBuckets.set(
          weekStartKey,
          (weekBuckets.get(weekStartKey) || 0) + s.durationSeconds
        );
      }
      return Array.from(weekBuckets.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-12)
        .map(([wk, sec]) => ({
          label: wk.slice(5),
          fullDate: `Week of ${formatDateKeyReadable(wk)}`,
          minutes: Math.round(sec / 60),
        }));
    }

    const monthBuckets = new Map<string, number>();
    for (const s of filteredSessions) {
      const mk = s.dateKey.slice(0, 7);
      monthBuckets.set(mk, (monthBuckets.get(mk) || 0) + s.durationSeconds);
    }
    return Array.from(monthBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([mk, sec]) => ({
        label: mk,
        fullDate: mk,
        minutes: Math.round(sec / 60),
      }));
  }, [endDateKey, filteredSessions, granularity, range, startDateKey, todayKey]);

  // Top Chapters by study time
  const topChapters = useMemo(() => {
    const chTotals = new Map<string, number>();
    for (const s of filteredSessions) {
      if (s.chapterId) {
        chTotals.set(s.chapterId, (chTotals.get(s.chapterId) || 0) + s.durationSeconds);
      }
    }
    return chapters
      .map((ch) => ({
        chapter: ch,
        seconds: chTotals.get(ch.id) || 0,
      }))
      .filter((x) => x.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 8);
  }, [chapters, filteredSessions]);

  // Revision Performance
  const revisionStats = useMemo(() => {
    const completed = revisions.filter((r) => r.status === 'completed').length;
    const overdue = revisions.filter(
      (r) => r.status === 'pending' && r.scheduledDateKey < todayKey
    ).length;
    const upcoming = revisions.filter(
      (r) => r.status === 'pending' && r.scheduledDateKey >= todayKey
    ).length;
    const onTime = revisions.filter(
      (r) =>
        r.status === 'completed' &&
        r.completedDateKey &&
        r.completedDateKey <= r.scheduledDateKey
    ).length;
    return {
      total: revisions.length,
      completed,
      overdue,
      upcoming,
      onTimeRate: completed > 0 ? Math.round((onTime / completed) * 100) : 0,
    };
  }, [revisions, todayKey]);

  // Focus Stats
  const focusStats = useMemo(() => {
    const focusCycles = filteredPomodoros.filter((p) => p.mode === 'focus');
    const completed = focusCycles.filter((p) => p.completed).length;
    const focusSec = focusCycles.reduce((s, p) => s + p.durationSeconds, 0);
    return { completed, totalCycles: focusCycles.length, focusSec };
  }, [filteredPomodoros]);

  // Topic-Based Analytics (strictly from active topics & topic sessions)
  const topicAnalytics = useMemo(
    () => computeTopicAnalyticsSummary(chapters, topics, sessions),
    [chapters, sessions, topics]
  );

  // Intelligence Modules
  const weaknessAnalysis = useMemo(
    () =>
      analyzeWeaknessesAndRetention({
        chapters,
        topics,
        revisions,
        mistakes,
        recallSessions,
        quizAttempts,
        sessions,
        todayKey,
      }),
    [chapters, mistakes, quizAttempts, recallSessions, revisions, sessions, todayKey, topics]
  );

  // Per-chapter retention estimates across chapters with actual recall/revision/quiz signals
  const retentionEstimates = useMemo(() => {
    const list: {
      chapterTitle: string;
      subjectName: string;
      retentionPct: number;
      signalCount: number;
    }[] = [];

    for (const ch of chapters) {
      const revs = revisions.filter((r) => r.chapterId === ch.id && r.status === 'completed' && r.recallRating);
      const recs = recallSessions.filter((r) => r.chapterId === ch.id);
      const qAns = quizAttempts.flatMap((a) =>
        a.chapterIds.includes(ch.id)
          ? (a.answers || []).filter((ans) => ans.isCorrect !== null)
          : []
      );
      const manualTests = quizAttempts.filter(
        (a) =>
          a.chapterIds.includes(ch.id) &&
          typeof a.obtainedMarks === 'number' &&
          typeof a.totalMarks === 'number' &&
          a.totalMarks > 0
      );
      const signals: number[] = [];
      for (const r of revs) {
        if (r.recallRating === 'again') signals.push(25);
        else if (r.recallRating === 'difficult') signals.push(55);
        else if (r.recallRating === 'good') signals.push(82);
        else if (r.recallRating === 'easy') signals.push(95);
      }
      for (const rc of recs) {
        if (rc.rating === 'again') signals.push(25);
        else if (rc.rating === 'difficult') signals.push(55);
        else if (rc.rating === 'good') signals.push(80);
        else if (rc.rating === 'easy') signals.push(95);
      }
      for (const qa of qAns) {
        signals.push(qa.isCorrect ? 95 : 25);
      }
      for (const mt of manualTests) {
        signals.push(
          Math.max(0, Math.min(100, Math.round(((mt.obtainedMarks || 0) / (mt.totalMarks || 1)) * 100)))
        );
      }

      if (signals.length > 0) {
        list.push({
          chapterTitle: ch.title,
          subjectName: SUBJECT_MAP[ch.subjectId].englishName,
          retentionPct: Math.round(signals.reduce((s, v) => s + v, 0) / signals.length),
          signalCount: signals.length,
        });
      }
    }

    return list.sort((a, b) => a.retentionPct - b.retentionPct);
  }, [chapters, quizAttempts, recallSessions, revisions]);

  const readiness = useMemo(
    () =>
      computeExamReadiness({
        chapters,
        topics,
        revisions,
        quizAttempts,
        weaknessesCount: weaknessAnalysis.chapterWeaknesses.length,
      }),
    [chapters, quizAttempts, revisions, topics, weaknessAnalysis.chapterWeaknesses.length]
  );

  const consistencyInsights = useMemo(
    () =>
      computeConsistencyAndInsights({
        sessions,
        pomodoroRecords,
        mistakes,
        chapters,
        todayKey,
      }),
    [chapters, mistakes, pomodoroRecords, sessions, todayKey]
  );

  // Streak & Achievements
  const streak = useMemo(
    () => computeStreakStats(sessions, topics, revisions, pomodoroRecords, todayKey),
    [pomodoroRecords, revisions, sessions, todayKey, topics]
  );

  const achievements = useMemo(
    () =>
      computeAchievements({
        chapters,
        topics,
        problems,
        formulas,
        questions,
        notes,
        sessions,
        pomodoroRecords,
        revisions,
        recallSessions,
        mistakes,
        flashcardReviews,
        flourishState,
        achievementUnlocks,
        streak,
        todayKey,
      }),
    [
      achievementUnlocks,
      chapters,
      flashcardReviews,
      flourishState,
      formulas,
      mistakes,
      notes,
      pomodoroRecords,
      problems,
      questions,
      recallSessions,
      revisions,
      sessions,
      streak,
      todayKey,
      topics,
    ]
  );

  const missionSummary = useMemo(
    () =>
      computeMissionsAndChallenges({
        missionState,
        sessions,
        topics,
        revisions,
        flashcardReviews,
        pomodoroRecords,
        todayKey,
      }),
    [flashcardReviews, missionState, pomodoroRecords, revisions, sessions, todayKey, topics]
  );

  // Deterministic Advanced Analytics & Automated Rule-Based Reports (No AI)
  const advancedReport = useMemo(
    () =>
      computeAdvancedAnalyticsReport({
        chapters,
        topics,
        sessions,
        pomodoroRecords,
        revisions,
        recallSessions,
        mistakes,
        flourishState,
        flashcardReviews,
        todayKey,
        startDateKey,
        endDateKey,
      }),
    [
      chapters,
      endDateKey,
      flashcardReviews,
      flourishState,
      mistakes,
      pomodoroRecords,
      recallSessions,
      revisions,
      sessions,
      startDateKey,
      todayKey,
      topics,
    ]
  );

  // Study Report Generator
  const generatedReportMarkdown = useMemo(() => {
    const lines: string[] = [];
    if (reportScope === 'weekly' || reportScope === 'monthly') {
      const days = reportScope === 'weekly' ? 7 : 30;
      const startKey = addDaysToDateKey(todayKey, -(days - 1));
      const scopeSessions = sessions.filter((s) => s.dateKey >= startKey && s.dateKey <= todayKey);
      const scopeSecs = scopeSessions.reduce((sum, s) => sum + s.durationSeconds, 0);
      const scopeTopics = topics.filter(
        (t) => t.completed && t.completedAt && t.completedAt.slice(0, 10) >= startKey
      ).length;
      const scopeRevs = revisions.filter(
        (r) => r.status === 'completed' && r.completedDateKey && r.completedDateKey >= startKey
      ).length;
      const scopeMistakes = mistakes.filter((m) => m.dateKey >= startKey).length;

      lines.push(`# ORCA HSC ${reportScope === 'weekly' ? 'Weekly' : 'Monthly'} Study Report`);
      lines.push(`Generated: ${formatDateKeyReadable(todayKey)} (Asia/Dhaka)`);
      lines.push(`Period: ${formatDateKeyReadable(startKey)} to ${formatDateKeyReadable(todayKey)}`);
      lines.push('');
      lines.push('## Summary Metrics');
      lines.push(`- Total Study Time: ${formatDurationCompact(scopeSecs)} (${formatHoursDecimal(scopeSecs)}h)`);
      lines.push(`- Study Sessions Logged: ${scopeSessions.length}`);
      lines.push(`- Topics Completed: ${scopeTopics}`);
      lines.push(`- Revisions Completed: ${scopeRevs} (${revisionStats.overdue} currently overdue)`);
      lines.push(`- Mistakes Logged: ${scopeMistakes}`);
      lines.push(`- Current Streak: ${streak.currentStreak} days`);
      if (advancedReport.recallAnalysis.total > 0) {
        lines.push(
          `- Active Recall Success: ${advancedReport.recallAnalysis.successRatePct}% (${advancedReport.recallAnalysis.total} attempts)`
        );
      }
      lines.push(
        `- FLOURISH Botanical Tree: Stage ${advancedReport.flourishAnalysis.stageNumber} (${advancedReport.flourishAnalysis.stageName}, ${advancedReport.flourishAnalysis.growthPoints} pts)`
      );
      if (advancedReport.flashcardReviewAnalysis.thisWeekReviews > 0) {
        lines.push(
          `- Weekly Flashcard Review: ${advancedReport.flashcardReviewAnalysis.thisWeekRemembered}/${advancedReport.flashcardReviewAnalysis.thisWeekReviews} remembered (${advancedReport.flashcardReviewAnalysis.thisWeekAccuracyPct}%)`
        );
      }
      lines.push('');
      lines.push('## Subject Time Breakdown');
      for (const subj of HSC_SUBJECTS) {
        const sec = scopeSessions
          .filter((s) => s.subjectId === subj.id)
          .reduce((sum, s) => sum + s.durationSeconds, 0);
        if (sec > 0) {
          lines.push(`- ${subj.englishName}: ${formatDurationCompact(sec)}`);
        }
      }
      if (scopeSessions.every((s) => !s.subjectId || s.durationSeconds === 0)) {
        lines.push('- No chapter-linked study sessions logged in this period.');
      }
      if (readiness.hasEnoughData) {
        lines.push('');
        lines.push(`## Estimated Exam Readiness: ${readiness.overallScore}%`);
        lines.push(`- Syllabus Completion: ${readiness.syllabusPct}%`);
        lines.push(`- Topic Coverage: ${readiness.topicPct}%`);
        lines.push(`- Revision Completion: ${readiness.revisionPct}%`);
      }
    } else {
      const subj = SUBJECT_MAP[reportSubject];
      const subjChs = chapters.filter((c) => c.subjectId === reportSubject);
      const doneChs = subjChs.filter((c) => c.status === 'completed');
      const inProgChs = subjChs.filter((c) => c.status === 'in_progress');
      const subjSecs = sessions
        .filter((s) => s.subjectId === reportSubject)
        .reduce((sum, s) => sum + s.durationSeconds, 0);
      const subjMistakes = mistakes.filter((m) => m.subjectId === reportSubject && !m.resolved);

      lines.push(`# ORCA HSC Subject Report — ${subj.englishName} (${subj.banglaName})`);
      lines.push(`Generated: ${formatDateKeyReadable(todayKey)} (Asia/Dhaka)`);
      lines.push('');
      lines.push('## Overview');
      lines.push(`- Total Tracked Study Time: ${formatDurationCompact(subjSecs)}`);
      lines.push(`- Chapters Completed: ${doneChs.length} / ${subjChs.length}`);
      lines.push(`- Chapters In Progress: ${inProgChs.length}`);
      lines.push(`- Unresolved Mistakes: ${subjMistakes.length}`);
      lines.push('');
      lines.push('## Chapter Status Breakdown');
      for (const ch of subjChs) {
        lines.push(
          `- [${ch.status === 'completed' ? 'DONE' : ch.status === 'in_progress' ? 'ACTIVE' : 'TODO'}] ${ch.title} (${formatDurationCompact(ch.accumulatedSeconds)})`
        );
      }
    }

    return lines.join('\n');
  }, [
    chapters,
    mistakes,
    readiness,
    reportScope,
    reportSubject,
    revisions,
    sessions,
    streak.currentStreak,
    todayKey,
    topics,
  ]);

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(generatedReportMarkdown);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
      addToast({ title: 'Study report copied to clipboard', tone: 'success' });
    } catch {
      addToast({ title: 'Clipboard unavailable', tone: 'warning' });
    }
  };

  const handleDownloadReport = () => {
    const blob = new Blob([generatedReportMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lumora-report-${reportScope}-${todayKey}.md`;
    a.click();
    URL.revokeObjectURL(url);
    addToast({ title: 'Study report downloaded', tone: 'success' });
  };

  const completedChaptersCount = chapters.filter((c) => c.status === 'completed').length;
  const completedTopicsCount = topics.filter(
    (t) => !t.archived && (t.completed || t.status === 'completed')
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Academic Intelligence & Analytics
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Live analytics, consistency metrics, retention estimates, readiness breakdown, and exportable reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#101B2A] border border-slate-200 dark:border-[#1E3148]">
            {(
              [
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: '90d', label: '90 Days' },
                { id: 'custom', label: 'Custom' },
                { id: 'all', label: 'All Time' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  range === opt.id
                    ? 'bg-white dark:bg-[#142337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                    : 'text-slate-500 dark:text-[#94A3B8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {range === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#94A3B8]">
              <input
                type="date"
                aria-label="Analytics start date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] px-2.5 py-1 text-xs text-slate-900 dark:text-[#F1F5F9]"
              />
              <span>to</span>
              <input
                type="date"
                aria-label="Analytics end date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] px-2.5 py-1 text-xs text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>
          )}
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Study Time ({range === 'all' ? 'All Time' : range === 'custom' ? 'Custom' : range.toUpperCase()})
          </span>
          <p className="mt-1.5 text-2xl font-bold text-[#22C55E] tabular-nums">
            {formatDurationCompact(totalStudySeconds)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Completed Chapters / Topics
          </span>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
            {completedChaptersCount} ch · {completedTopicsCount} tp
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">Focus Sessions</span>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
            {focusStats.completed} ({formatDurationCompact(focusStats.focusSec)})
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">Revision Completion</span>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
            {revisionStats.completed} / {revisionStats.total}
          </p>
        </div>
      </div>

      {/* Topic-Based Progress & Study Time Breakdown */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Topic-Based Progress & Study Time
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Calculated strictly from individual topic statuses and topic-level study sessions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-slate-500 dark:text-[#94A3B8]">
            <span>
              Topic Timer:{' '}
              <strong className="text-[#22C55E]">
                {formatDurationCompact(topicAnalytics.topicTimerSessionSeconds)}
              </strong>
            </span>
            <span>·</span>
            <span>
              Topic Pomodoro:{' '}
              <strong className="text-sky-400">
                {formatDurationCompact(topicAnalytics.topicLinkedPomodoroSeconds)}
              </strong>
            </span>
            {topicAnalytics.legacyChapterTimerSeconds > 0 && (
              <>
                <span>·</span>
                <span>
                  Historical Chapter Timer:{' '}
                  <strong className="text-slate-700 dark:text-[#F1F5F9]">
                    {formatDurationCompact(topicAnalytics.legacyChapterTimerSeconds)}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Total Topics</span>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
              {topicAnalytics.totalTopics}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Completed</span>
            <p className="mt-1 text-xl font-bold text-[#22C55E] tabular-nums">
              {topicAnalytics.completedTopics}{' '}
              <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                ({topicAnalytics.completionPct}%)
              </span>
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">In Progress</span>
            <p className="mt-1 text-xl font-bold text-sky-400 tabular-nums">
              {topicAnalytics.inProgressTopics}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Remaining</span>
            <p className="mt-1 text-xl font-bold text-slate-700 dark:text-[#F1F5F9] tabular-nums">
              {topicAnalytics.notStartedTopics}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Total Topic Time</span>
            <p className="mt-1 text-xl font-bold text-[#22C55E] tabular-nums">
              {formatDurationCompact(topicAnalytics.totalTopicStudySeconds)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E3148] text-slate-500 dark:text-[#94A3B8]">
                  <th className="py-2 pr-3 font-semibold">Subject</th>
                  <th className="py-2 px-2 font-semibold">Topics</th>
                  <th className="py-2 px-2 font-semibold">Done</th>
                  <th className="py-2 px-2 font-semibold">In Progress</th>
                  <th className="py-2 px-2 font-semibold">Remaining</th>
                  <th className="py-2 pl-2 font-semibold">Topic Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3148]/70">
                {topicAnalytics.bySubject.map((row) => {
                  const subj = SUBJECT_MAP[row.subjectId];
                  return (
                    <tr key={row.subjectId}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-[#F1F5F9]">
                        {subj?.englishName || row.subjectId}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums text-slate-600 dark:text-[#94A3B8]">
                        {row.totalTopics}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums text-[#22C55E] font-semibold">
                        {row.completedTopics} ({row.completionPct}%)
                      </td>
                      <td className="py-2.5 px-2 tabular-nums text-sky-400">
                        {row.inProgressTopics}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums text-slate-500 dark:text-[#94A3B8]">
                        {row.notStartedTopics}
                      </td>
                      <td className="py-2.5 pl-2 font-mono-tabular text-slate-800 dark:text-[#F1F5F9]">
                        {formatDurationCompact(row.topicStudySeconds)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
              Most Studied Topics
            </h3>
            {topicAnalytics.topTopics.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#1E3148] p-5 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                Track individual topic timers or focus sessions inside any chapter to see topic-level study time breakdown.
              </div>
            ) : (
              <div className="space-y-2">
                {topicAnalytics.topTopics.slice(0, 6).map(({ topic, chapterTitle, studySeconds }) => {
                  const maxSec = topicAnalytics.topTopics[0].studySeconds || 1;
                  const pct = Math.max(4, Math.round((studySeconds / maxSec) * 100));
                  return (
                    <div key={topic.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-[#F1F5F9] truncate">
                          {topic.title}
                        </span>
                        <span className="font-mono-tabular text-[#22C55E] shrink-0">
                          {formatDurationCompact(studySeconds)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-[#94A3B8]">
                        <span className="truncate">
                          {SUBJECT_MAP[topic.subjectId]?.englishName} · {chapterTitle}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#22C55E]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Exam Readiness Estimate + Consistency & Performance Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
                <Gauge className="w-4 h-4 text-[#22C55E]" />
                Exam Readiness Estimate
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Transparent weighted estimate based strictly on logged progress
              </p>
            </div>
            {readiness.hasEnoughData && (
              <span className="text-2xl font-bold text-[#22C55E] tabular-nums">
                {readiness.overallScore}%
              </span>
            )}
          </div>

          {!readiness.hasEnoughData ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#1E3148] p-5 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              Not Enough Evidence — Complete chapters, track topics, or finish quizzes to compute your readiness estimate.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {[
                { label: 'Syllabus Completion (40% weight)', value: `${readiness.syllabusPct}%`, pct: readiness.syllabusPct },
                { label: 'Topic Mastery (25% weight)', value: `${readiness.topicPct}%`, pct: readiness.topicPct },
                { label: 'Revision Completion (20% weight)', value: `${readiness.revisionPct}%`, pct: readiness.revisionPct },
                {
                  label: 'Test & Exam Score (15% weight)',
                  value: readiness.quizPct !== null ? `${readiness.quizPct}%` : 'No scored tests yet',
                  pct: readiness.quizPct ?? 0,
                },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-[#94A3B8]">{row.label}</span>
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-[#F1F5F9]">
                      {row.value}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#22C55E]"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
              ))}
              {readiness.weaknessPenalty > 0 && (
                <p className="text-[11px] text-amber-500 pt-1">
                  Weakness adjustment: -{readiness.weaknessPenalty} pts ({weaknessAnalysis.chapterWeaknesses.length} flagged chapters)
                </p>
              )}
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] pt-1 border-t border-slate-100 dark:border-[#1E3148]">
                Estimate only — reflects documented study volume and self-logged accuracy, not an official exam prediction.
              </p>
            </div>
          )}
        </div>

        {/* Study Consistency & Automated Performance Insights */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#22C55E]" />
                Study Consistency & Performance Insights
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Rolling 7-day & 30-day discipline metrics derived from real session timestamps
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">7d Consistency</span>
              <p className="mt-1 text-lg font-bold text-[#22C55E] tabular-nums">
                {consistencyInsights.weeklyConsistencyPct}%
              </p>
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">
                {consistencyInsights.activeLast7}/7 days
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">30d Consistency</span>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                {consistencyInsights.monthlyConsistencyPct}%
              </p>
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">
                {consistencyInsights.activeLast30} active · {consistencyInsights.missedLast30} missed
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">30d Daily Avg</span>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                {formatDurationCompact(consistencyInsights.avgDailySecondsLast30)}
              </p>
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">per calendar day</span>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Current Streak</span>
              <p className="mt-1 text-lg font-bold text-[#22C55E] tabular-nums">
                {streak.currentStreak}d
              </p>
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">
                Best: {streak.longestStreak}d
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-[#1E3148] text-xs">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-[#080D14] px-3 py-2 border border-slate-200 dark:border-[#1E3148]">
              <span className="text-slate-500 dark:text-[#94A3B8]">Most Studied Subject</span>
              <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {consistencyInsights.mostStudiedSubject || 'Not Enough Data'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-[#080D14] px-3 py-2 border border-slate-200 dark:border-[#1E3148]">
              <span className="text-slate-500 dark:text-[#94A3B8]">Least Studied Subject</span>
              <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {consistencyInsights.leastStudiedSubject || 'Not Enough Data'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-[#080D14] px-3 py-2 border border-slate-200 dark:border-[#1E3148]">
              <span className="text-slate-500 dark:text-[#94A3B8]">Top Weekday</span>
              <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {consistencyInsights.topWeekday || 'Not Enough Data'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-[#080D14] px-3 py-2 border border-slate-200 dark:border-[#1E3148]">
              <span className="text-slate-500 dark:text-[#94A3B8]">Avg Focus Cycle</span>
              <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {consistencyInsights.avgFocusMinutes !== null
                  ? `${consistencyInsights.avgFocusMinutes} min`
                  : 'Not Enough Data'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-[#080D14] px-3 py-2 border border-slate-200 dark:border-[#1E3148]">
              <span className="text-slate-500 dark:text-[#94A3B8]">Top Mistake Category</span>
              <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {consistencyInsights.topMistakeCategory
                  ? getMistakeCategoryLabel(consistencyInsights.topMistakeCategory)
                  : 'None logged'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-[#080D14] px-3 py-2 border border-slate-200 dark:border-[#1E3148]">
              <span className="text-slate-500 dark:text-[#94A3B8]">Most Flagged Chapter</span>
              <span className="font-semibold text-slate-900 dark:text-[#F1F5F9] truncate max-w-[160px]">
                {consistencyInsights.mostDifficultChapter || 'None logged'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Study Duration Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Minutes studied</p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148]">
              {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGranularity(g)}
                  className={`px-2.5 py-1 rounded text-xs font-medium capitalize ${
                    granularity === g
                      ? 'bg-white dark:bg-[#142337] text-slate-900 dark:text-[#F1F5F9]'
                      : 'text-slate-500 dark:text-[#94A3B8]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            {filteredSessions.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-[#94A3B8]">
                No study sessions recorded in this date range yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={durationSeries}>
                  <defs>
                    <linearGradient id="studyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22C55E" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#22C55E" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3148" opacity={0.35} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101B2A',
                      borderColor: '#1E3148',
                      borderRadius: '8px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => [`${value ?? 0} min`, 'Studied']}
                  />
                  <Area
                    type="monotone"
                    dataKey="minutes"
                    stroke="#22C55E"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#studyAreaGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Study Time by Subject
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Minutes across all 7 HSC subjects
            </p>
          </div>
          <div className="h-64 w-full">
            {filteredSessions.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-[#94A3B8]">
                Record a topic timer or linked Pomodoro session to view subject distribution.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3148" opacity={0.35} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={110}
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101B2A',
                      borderColor: '#1E3148',
                      borderRadius: '8px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => [`${value ?? 0} min`, 'Study Time']}
                  />
                  <Bar dataKey="minutes" fill="#22C55E" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Subject Comparison Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Subject Performance Comparison
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
            Side-by-side comparison across syllabus completion, logged study hours, mistakes, and quiz accuracy
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E3148] text-slate-500 dark:text-[#94A3B8]">
                <th className="py-2.5 pr-4 font-semibold">Subject</th>
                <th className="py-2.5 px-3 font-semibold">Syllabus</th>
                <th className="py-2.5 px-3 font-semibold">Study Time</th>
                <th className="py-2.5 px-3 font-semibold">Unresolved Mistakes</th>
                <th className="py-2.5 pl-3 font-semibold">Quiz Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E3148]/70">
              {subjectComparison.map((row) => (
                <tr key={row.subject.id}>
                  <td className="py-3 pr-4">
                    <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                      {row.subject.englishName}
                    </span>{' '}
                    <span className="text-slate-500 dark:text-[#94A3B8]">
                      · {row.subject.banglaName}
                    </span>
                  </td>
                  <td className="py-3 px-3 tabular-nums">
                    <span className="font-semibold text-[#22C55E]">{row.completionPct}%</span>{' '}
                    <span className="text-slate-500 dark:text-[#94A3B8]">
                      ({row.completedChapters}/{row.totalChapters})
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono-tabular text-slate-700 dark:text-[#F1F5F9]">
                    {formatDurationCompact(row.studySeconds)}
                  </td>
                  <td className="py-3 px-3 tabular-nums">
                    <span
                      className={
                        row.unresolvedMistakes > 0
                          ? 'text-rose-500 font-semibold'
                          : 'text-slate-500 dark:text-[#94A3B8]'
                      }
                    >
                      {row.unresolvedMistakes}
                    </span>
                  </td>
                  <td className="py-3 pl-3 tabular-nums text-slate-700 dark:text-[#F1F5F9]">
                    {row.quizAccuracy !== null
                      ? `${row.quizAccuracy}% (${row.testCountLabel})`
                      : 'Not Enough Data'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Knowledge Retention Estimates + Top Chapters */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#22C55E]" />
                Knowledge Retention Estimates
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Estimated recall strength from your revision ratings, Active Recall logs, and quiz scores
              </p>
            </div>
          </div>

          {retentionEstimates.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#1E3148] p-6 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              Not Enough Evidence — Rate revisions, log Active Recall sessions, or complete quizzes to view chapter retention estimates.
            </div>
          ) : (
            <div className="space-y-3">
              {retentionEstimates.slice(0, 8).map((item, idx) => (
                <div key={`${item.chapterTitle}-${idx}`} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 dark:text-[#F1F5F9] truncate">
                      {item.subjectName} · {item.chapterTitle}
                    </span>
                    <span
                      className={`font-mono-tabular font-semibold shrink-0 ${
                        item.retentionPct < 60
                          ? 'text-rose-500'
                          : item.retentionPct < 80
                          ? 'text-amber-500'
                          : 'text-[#22C55E]'
                      }`}
                    >
                      ~{item.retentionPct}% ({item.signalCount} signals)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        item.retentionPct < 60
                          ? 'bg-rose-500'
                          : item.retentionPct < 80
                          ? 'bg-amber-500'
                          : 'bg-[#22C55E]'
                      }`}
                      style={{ width: `${item.retentionPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Study Time by Chapter
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mb-4">
            Top studied chapters in the selected period
          </p>
          {topChapters.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              No chapter study sessions recorded in this date range.
            </p>
          ) : (
            <div className="space-y-3">
              {topChapters.map(({ chapter, seconds }) => {
                const maxSec = topChapters[0].seconds || 1;
                const pct = Math.round((seconds / maxSec) * 100);
                return (
                  <div key={chapter.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-[#F1F5F9] truncate">
                        {SUBJECT_MAP[chapter.subjectId]?.englishName} · {chapter.title}
                      </span>
                      <span className="font-mono-tabular text-[#22C55E] shrink-0">
                        {formatDurationCompact(seconds)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#22C55E]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 6.7 & 6.8 Automated Deterministic Reports & Rule-Based Recommendations (No AI) */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#22C55E]" />
            Automated Study Reports &amp; Rule-Based Recommendations
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
            Computed deterministically from your syllabus completion, revision history, Active Recall logs, mistake patterns, and technique timers
          </p>
        </div>

        {/* 6.7 Automatic Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Lowest Completion Subject
            </span>
            <p className="mt-1 text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
              {advancedReport.automaticSummary.lowestCompletionSubject
                ? `${advancedReport.automaticSummary.lowestCompletionSubject.subjectName} (${advancedReport.automaticSummary.lowestCompletionSubject.pct}%)`
                : 'No chapters yet'}
            </p>
            {advancedReport.automaticSummary.lowestCompletionSubject && (
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
                {advancedReport.automaticSummary.lowestCompletionSubject.completed}/
                {advancedReport.automaticSummary.lowestCompletionSubject.total} chapters completed
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Most Overdue Revisions
            </span>
            <p className="mt-1 text-sm font-bold text-rose-400">
              {advancedReport.automaticSummary.mostOverdueRevisionSubject
                ? `${advancedReport.automaticSummary.mostOverdueRevisionSubject.subjectName} (${advancedReport.automaticSummary.mostOverdueRevisionSubject.overdueCount})`
                : 'None overdue'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
              {advancedReport.revisionAnalysis.overdue} total overdue across all subjects
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Monthly Study Consistency
            </span>
            <p className="mt-1 text-sm font-bold text-[#22C55E] tabular-nums">
              {advancedReport.automaticSummary.monthlyConsistencyPct}%
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
              {advancedReport.automaticSummary.activeLast30} active days in last 30 days
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Revision Recall Trend
            </span>
            <p
              className={`mt-1 text-sm font-bold capitalize ${
                advancedReport.revisionAnalysis.trendDirection === 'improving'
                  ? 'text-[#22C55E]'
                  : advancedReport.revisionAnalysis.trendDirection === 'declining'
                  ? 'text-rose-400'
                  : 'text-slate-900 dark:text-[#F1F5F9]'
              }`}
            >
              {advancedReport.revisionAnalysis.trendDirection === 'insufficient_data'
                ? 'Insufficient Data'
                : `${advancedReport.revisionAnalysis.trendDirection}${
                    advancedReport.revisionAnalysis.trendDeltaPct !== 0
                      ? ` (${advancedReport.revisionAnalysis.trendDeltaPct > 0 ? '+' : ''}${advancedReport.revisionAnalysis.trendDeltaPct}%)`
                      : ''
                  }`}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
              On-time rate: {advancedReport.revisionAnalysis.onTimeRate}%
            </p>
          </div>
        </div>

        {/* 6.8 Deterministic IF-THEN Recommendations */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
            Actionable Study Rules Triggered ({advancedReport.recommendations.length})
          </h3>
          {advancedReport.recommendations.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#1E3148] p-5 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              No bottleneck rules triggered right now — keep completing study sessions, revisions, and Active Recall drills.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {advancedReport.recommendations.map((rec) => {
                const sevCls =
                  rec.severity === 'critical'
                    ? 'border-rose-500/40 bg-rose-500/[0.05]'
                    : rec.severity === 'high'
                    ? 'border-amber-500/40 bg-amber-500/[0.05]'
                    : 'border-sky-500/35 bg-sky-500/[0.04]';
                const badgeCls =
                  rec.severity === 'critical'
                    ? 'text-rose-400 bg-rose-500/15'
                    : rec.severity === 'high'
                    ? 'text-amber-400 bg-amber-500/15'
                    : 'text-sky-400 bg-sky-500/15';
                return (
                  <div
                    key={rec.id}
                    className={`rounded-lg border p-3.5 flex flex-col justify-between gap-2.5 ${sevCls}`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-[#F1F5F9]">
                          {rec.ruleName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${badgeCls}`}
                        >
                          {rec.severity}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-[#22C55E] tabular-nums">
                        Trigger: {rec.triggerMetric}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                        {rec.explanation}
                      </p>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          if (rec.suggestedView === 'recall' && onPracticeRecall && rec.targetChapterId) {
                            onPracticeRecall({
                              subjectId: rec.targetSubjectId,
                              chapterId: rec.targetChapterId,
                            });
                          } else if (onNavigate) {
                            onNavigate(rec.suggestedView === 'mistakes' ? 'revisions' : rec.suggestedView);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
                      >
                        {rec.suggestedAction}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 6.3 & 6.4 Revision Analytics + Active Recall Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revision Analytics */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
                <RotateCw className="w-4 h-4 text-[#22C55E]" />
                Spaced Revision Analytics
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Completion rate, performance trend, weak chapters, and forgotten topics
              </p>
            </div>
            <span className="text-sm font-bold text-[#22C55E] tabular-nums">
              {advancedReport.revisionAnalysis.completionPct}% done
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">Completed</span>
              <p className="text-sm font-bold text-[#22C55E] tabular-nums">
                {advancedReport.revisionAnalysis.completed}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">Upcoming</span>
              <p className="text-sm font-bold text-sky-400 tabular-nums">
                {advancedReport.revisionAnalysis.upcoming}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">Overdue</span>
              <p className="text-sm font-bold text-rose-400 tabular-nums">
                {advancedReport.revisionAnalysis.overdue}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">On-Time</span>
              <p className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                {advancedReport.revisionAnalysis.onTimeRate}%
              </p>
            </div>
          </div>

          <div className="h-48 w-full">
            {advancedReport.revisionAnalysis.performanceSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-[#94A3B8]">
                Complete rated revisions to plot recall score over time.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={advancedReport.revisionAnalysis.performanceSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3148" opacity={0.35} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101B2A',
                      borderColor: '#1E3148',
                      borderRadius: '8px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => [`${value ?? 0}%`, 'Recall Score']}
                  />
                  <Line
                    type="monotone"
                    dataKey="scorePct"
                    stroke="#22C55E"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>

          {advancedReport.revisionAnalysis.frequentlyForgottenTopics.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-[#1E3148]">
              <p className="text-xs font-semibold text-amber-400">
                Frequently Forgotten / Overdue Topics
              </p>
              <div className="space-y-1">
                {advancedReport.revisionAnalysis.frequentlyForgottenTopics.slice(0, 4).map((tp) => (
                  <button
                    key={tp.topicId}
                    type="button"
                    onClick={() => onOpenChapter && tp.chapterId && onOpenChapter(tp.chapterId)}
                    className="w-full flex items-center justify-between gap-2 text-left text-xs rounded px-2 py-1 hover:bg-slate-50 dark:hover:bg-[#080D14]"
                  >
                    <span className="truncate text-slate-800 dark:text-[#F1F5F9]">
                      {tp.subjectName} · {tp.title}
                    </span>
                    <span className="text-[11px] font-mono-tabular text-rose-400 shrink-0">
                      {tp.difficultCount} hard · {tp.overdueCount} overdue
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Active Recall Analytics */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
                <Brain className="w-4 h-4 text-[#22C55E]" />
                Active Recall Performance
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Success percentage, strong vs weak topics, and recall trend
              </p>
            </div>
            <span className="text-sm font-bold text-[#22C55E] tabular-nums">
              {advancedReport.recallAnalysis.total > 0
                ? `${advancedReport.recallAnalysis.successRatePct}% score`
                : 'No logs'}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">Attempts</span>
              <p className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                {advancedReport.recallAnalysis.total}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">Fully</span>
              <p className="text-sm font-bold text-[#22C55E] tabular-nums">
                {advancedReport.recallAnalysis.fullCount}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">Partially</span>
              <p className="text-sm font-bold text-amber-400 tabular-nums">
                {advancedReport.recallAnalysis.partialCount}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">Not Recalled</span>
              <p className="text-sm font-bold text-rose-400 tabular-nums">
                {advancedReport.recallAnalysis.noneCount}
              </p>
            </div>
          </div>

          <div className="h-48 w-full">
            {advancedReport.recallAnalysis.trendSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-[#94A3B8]">
                Log Active Recall sessions to track recall success progression.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={advancedReport.recallAnalysis.trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3148" opacity={0.35} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101B2A',
                      borderColor: '#1E3148',
                      borderRadius: '8px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => [`${value ?? 0}%`, 'Success Rate']}
                  />
                  <Area
                    type="monotone"
                    dataKey="successPct"
                    stroke="#38BDF8"
                    fill="#38BDF8"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {(advancedReport.recallAnalysis.lowestRecallChapters.length > 0 ||
            advancedReport.recallAnalysis.strongTopics.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-[#1E3148] text-xs">
              <div>
                <p className="font-semibold text-rose-400 mb-1">Lowest Recall Chapters</p>
                {advancedReport.recallAnalysis.lowestRecallChapters.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">None flagged</p>
                ) : (
                  advancedReport.recallAnalysis.lowestRecallChapters.slice(0, 3).map((c) => (
                    <p key={c.chapterId} className="text-[11px] text-slate-700 dark:text-[#F1F5F9] truncate">
                      {c.title} ({c.scorePct}%)
                    </p>
                  ))
                )}
              </div>
              <div>
                <p className="font-semibold text-[#22C55E] mb-1">Top Mastered Recall Topics</p>
                {advancedReport.recallAnalysis.strongTopics.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">None &gt;= 75% yet</p>
                ) : (
                  advancedReport.recallAnalysis.strongTopics.slice(0, 3).map((t) => (
                    <p key={t.key} className="text-[11px] text-slate-700 dark:text-[#F1F5F9] truncate">
                      {t.title} ({t.scorePct}%)
                    </p>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 6.5 & 6.6 Mistake Analytics + Study Techniques & Workflows Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Mistake Root-Cause & Repeated Topics */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Mistake Root-Cause Analytics
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Errors by category, resolution count, and repeated mistake topics
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-[#94A3B8]">
              {advancedReport.mistakeAnalysis.corrected}/{advancedReport.mistakeAnalysis.total} fixed
            </span>
          </div>

          <div className="h-52 w-full">
            {advancedReport.mistakeAnalysis.byCategory.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-[#94A3B8]">
                No mistakes logged in this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={advancedReport.mistakeAnalysis.byCategory}
                  layout="vertical"
                  margin={{ left: 30 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3148" opacity={0.35} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis
                    dataKey="label"
                    type="category"
                    width={130}
                    tick={{ fontSize: 10, fill: '#94A3B8' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101B2A',
                      borderColor: '#1E3148',
                      borderRadius: '8px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Total" fill="#F59E0B" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {advancedReport.mistakeAnalysis.repeatedTopics.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-[#1E3148]">
              <p className="text-xs font-semibold text-amber-400">
                Repeated Mistake Topics ({advancedReport.mistakeAnalysis.repeatedTopics.length})
              </p>
              <div className="space-y-1">
                {advancedReport.mistakeAnalysis.repeatedTopics.slice(0, 4).map((rt) => (
                  <div
                    key={`${rt.chapterId}_${rt.topicId || 'ch'}`}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="truncate text-slate-800 dark:text-[#F1F5F9]">
                      {rt.subjectName} · {rt.topicTitle}
                    </span>
                    <span className="font-mono-tabular text-rose-400 shrink-0">
                      {rt.totalMistakes} total ({rt.unresolvedMistakes} open)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* FLOURISH Growth, Weekly Flashcards & Missions Analytics */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
                <TreeDeciduous className="w-4 h-4 text-[#22C55E]" />
                FLOURISH Progress &amp; Weekly Flashcards
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Botanical growth earned from valid focus sessions, weekly flashcard recall rate, and mission completion
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-[#22C55E]">
              Stage {advancedReport.flourishAnalysis.stageNumber}/5
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {advancedReport.flourishAnalysis.stageName}
              </span>
              <span className="font-mono-tabular text-[#22C55E]">
                {advancedReport.flourishAnalysis.growthPoints} pts (
                {formatDurationCompact(advancedReport.flourishAnalysis.cumulativeValidSeconds)})
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#142337] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#22C55E] transition-all"
                style={{ width: `${advancedReport.flourishAnalysis.progressToNextPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              {advancedReport.flourishAnalysis.nextStageName
                ? `${advancedReport.flourishAnalysis.progressToNextPct}% toward ${advancedReport.flourishAnalysis.nextStageName}`
                : 'Maximum Grand Flourish stage reached'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2.5">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">
                Weekly Flashcards
              </span>
              <p className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                {advancedReport.flashcardReviewAnalysis.thisWeekReviews}
              </p>
              <span className="text-[10px] text-sky-400 tabular-nums">
                {advancedReport.flashcardReviewAnalysis.thisWeekAccuracyPct}% remembered
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2.5">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">
                Daily Missions
              </span>
              <p className="text-sm font-bold text-[#22C55E] tabular-nums">
                {missionSummary.dailyCompletedCount}/{missionSummary.dailyMissions.length}
              </p>
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">Today</span>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-2.5">
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">
                Weekly Challenges
              </span>
              <p className="text-sm font-bold text-amber-400 tabular-nums">
                {missionSummary.weeklyCompletedCount}/{missionSummary.weeklyChallenges.length}
              </p>
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">This week</span>
            </div>
          </div>

          {onNavigate && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('pomodoro')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#22C55E] hover:underline"
              >
                Grow FLOURISH in Focus Timer <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('achievements')}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:underline ml-auto"
              >
                Open Missions &amp; Rewards Hub <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Study Report Generator */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#22C55E]" />
              Study Report Generator
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Generate clean Markdown reports for weekly, monthly, or subject-level review
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148]">
              {(
                [
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
                  { id: 'subject', label: 'By Subject' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setReportScope(s.id)}
                  className={`px-2.5 py-1 rounded text-xs font-medium ${
                    reportScope === s.id
                      ? 'bg-white dark:bg-[#142337] text-slate-900 dark:text-[#F1F5F9]'
                      : 'text-slate-500 dark:text-[#94A3B8]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {reportScope === 'subject' && (
              <select
                value={reportSubject}
                onChange={(e) => setReportSubject(e.target.value as SubjectId)}
                className="rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
              >
                {HSC_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.englishName}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleCopyReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E]"
            >
              {copiedReport ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
              Copy
            </button>

            <button
              type="button"
              onClick={handleDownloadReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
            >
              <Download className="w-3.5 h-3.5" />
              Download .md
            </button>
          </div>
        </div>

        <pre className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-4 text-xs font-mono text-slate-700 dark:text-[#94A3B8] overflow-x-auto max-h-64 whitespace-pre-wrap leading-relaxed">
          {generatedReportMarkdown}
        </pre>
      </div>

      {/* Achievements Section */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Study Milestones & Achievements
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
              {achievements.filter((a) => a.unlocked).length} of {achievements.length} milestones reached
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {achievements.map((item) => {
            const Icon =
              item.category === 'study_milestones'
                ? Clock
                : item.category === 'consistency'
                  ? Flame
                  : item.category === 'revision'
                    ? RotateCw
                    : item.category === 'flashcard'
                      ? Layers
                      : item.category === 'flourish_growth'
                        ? TreeDeciduous
                        : item.category === 'personal_improvement'
                          ? TrendingUp
                          : Award;

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 transition-colors ${
                  item.unlocked
                    ? 'border-[#22C55E]/45 bg-[#22C55E]/[0.05]'
                    : 'border-slate-200 dark:border-[#1E3148] bg-slate-50/70 dark:bg-[#080D14]/60 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`p-2 rounded-lg ${
                      item.unlocked
                        ? 'bg-[#22C55E]/15 text-[#22C55E]'
                        : 'bg-slate-200 dark:bg-[#142337] text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[11px] font-medium tabular-nums ${
                      item.unlocked ? 'text-[#22C55E]' : 'text-slate-500 dark:text-[#94A3B8]'
                    }`}
                  >
                    {item.unlocked ? 'Unlocked' : item.progressText}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
