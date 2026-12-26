import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { PaperKey, QuizAttempt, SubjectId } from '../../types/study';
import {
  formatDurationCompact,
  formatHms,
  formatIsoDateTime,
} from '../../utils/time';

interface MockExamViewProps {
  onNavigateToMistakes: () => void;
}

const MOCK_TIMER_STORAGE_KEY = 'shikor-active-mock-timer';

interface ActiveMockTimerState {
  title: string;
  subjectId: SubjectId | null;
  paperKey: PaperKey | null;
  chapterId: string | null;
  targetDurationMinutes: number; // 0 = open stopwatch
  status: 'running' | 'paused' | 'finishing';
  accumulatedBeforeRunSeconds: number;
  runStartedAtMs: number | null;
  startedAtIso: string;
}

function loadSavedMockTimer(): ActiveMockTimerState | null {
  try {
    const raw = localStorage.getItem(MOCK_TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveMockTimerState;
    if (!parsed || typeof parsed.accumulatedBeforeRunSeconds !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const MockExamView: React.FC<MockExamViewProps> = ({
  onNavigateToMistakes,
}) => {
  const {
    now,
    chapters,
    quizAttempts,
    submitQuizAttempt,
    deleteQuizAttempt,
    requestConfirm,
    addToast,
  } = useStudy();

  // Setup Form State
  const [examTitle, setExamTitle] = useState('');
  const [subjectId, setSubjectId] = useState<SubjectId | 'all'>('all');
  const [chapterId, setChapterId] = useState('');
  const [targetMinutesInput, setTargetMinutesInput] = useState('60');

  // Active Mock Timer State (persisted across reload)
  const [activeTimer, setActiveTimer] = useState<ActiveMockTimerState | null>(
    loadSavedMockTimer
  );

  // Score Entry State (when finishing)
  const [obtainedMarksInput, setObtainedMarksInput] = useState('');
  const [totalMarksInput, setTotalMarksInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  // History Filter State
  const [historySubjectFilter, setHistorySubjectFilter] = useState<
    SubjectId | 'all'
  >('all');

  useEffect(() => {
    try {
      if (activeTimer) {
        localStorage.setItem(MOCK_TIMER_STORAGE_KEY, JSON.stringify(activeTimer));
      } else {
        localStorage.removeItem(MOCK_TIMER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [activeTimer]);

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );

  const subjectChapters = useMemo(() => {
    if (subjectId === 'all') return [];
    return chapters.filter((c) => c.subjectId === subjectId);
  }, [chapters, subjectId]);

  const elapsedSeconds = useMemo(() => {
    if (!activeTimer) return 0;
    if (activeTimer.status === 'running' && activeTimer.runStartedAtMs) {
      return (
        activeTimer.accumulatedBeforeRunSeconds +
        Math.max(0, Math.floor((now.getTime() - activeTimer.runStartedAtMs) / 1000))
      );
    }
    return activeTimer.accumulatedBeforeRunSeconds;
  }, [activeTimer, now]);

  const targetSeconds = activeTimer ? activeTimer.targetDurationMinutes * 60 : 0;
  const remainingSeconds = targetSeconds > 0 ? Math.max(0, targetSeconds - elapsedSeconds) : null;

  const handleStartMockExam = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenChapter = chapterId ? chapterMap.get(chapterId) || null : null;
    const resolvedSubjectId: SubjectId | null =
      chosenChapter?.subjectId ?? (subjectId === 'all' ? null : subjectId);
    const resolvedPaperKey: PaperKey | null = chosenChapter?.paperKey ?? null;

    const parsedTarget = targetMinutesInput.trim()
      ? Math.max(0, Math.min(360, parseInt(targetMinutesInput, 10) || 0))
      : 0;

    const defaultTitle = chosenChapter
      ? `${SUBJECT_MAP[chosenChapter.subjectId].englishName} — ${chosenChapter.title} Mock Exam`
      : resolvedSubjectId
      ? `${SUBJECT_MAP[resolvedSubjectId].englishName} Mock Exam`
      : 'Full HSC Mock Exam';

    const nowMs = Date.now();
    setActiveTimer({
      title: examTitle.trim() || defaultTitle,
      subjectId: resolvedSubjectId,
      paperKey: resolvedPaperKey,
      chapterId: chosenChapter?.id ?? null,
      targetDurationMinutes: parsedTarget,
      status: 'running',
      accumulatedBeforeRunSeconds: 0,
      runStartedAtMs: nowMs,
      startedAtIso: new Date(nowMs).toISOString(),
    });
    setObtainedMarksInput('');
    setTotalMarksInput('');
    setNotesInput('');
  };

  const handlePauseTimer = () => {
    if (!activeTimer || activeTimer.status !== 'running') return;
    const extra = activeTimer.runStartedAtMs
      ? Math.max(0, Math.floor((Date.now() - activeTimer.runStartedAtMs) / 1000))
      : 0;
    setActiveTimer({
      ...activeTimer,
      status: 'paused',
      accumulatedBeforeRunSeconds: activeTimer.accumulatedBeforeRunSeconds + extra,
      runStartedAtMs: null,
    });
  };

  const handleResumeTimer = () => {
    if (!activeTimer || activeTimer.status === 'running') return;
    setActiveTimer({
      ...activeTimer,
      status: 'running',
      runStartedAtMs: Date.now(),
    });
  };

  const handleFinishExam = () => {
    if (!activeTimer) return;
    const extra =
      activeTimer.status === 'running' && activeTimer.runStartedAtMs
        ? Math.max(0, Math.floor((Date.now() - activeTimer.runStartedAtMs) / 1000))
        : 0;
    setActiveTimer({
      ...activeTimer,
      status: 'finishing',
      accumulatedBeforeRunSeconds: activeTimer.accumulatedBeforeRunSeconds + extra,
      runStartedAtMs: null,
    });
  };

  const handleDiscardExam = () => {
    if (!activeTimer) return;
    if (elapsedSeconds <= 5) {
      setActiveTimer(null);
      return;
    }
    requestConfirm({
      title: 'Discard Mock Exam Timer?',
      message: `Discard "${activeTimer.title}" (${formatHms(elapsedSeconds)}) without saving a record?`,
      confirmLabel: 'Discard',
      destructive: true,
      onConfirm: () => {
        setActiveTimer(null);
        setObtainedMarksInput('');
        setTotalMarksInput('');
        setNotesInput('');
      },
    });
  };

  const handleSaveMockRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTimer) return;

    const obtained = parseFloat(obtainedMarksInput);
    if (Number.isNaN(obtained) || obtained < 0) {
      addToast({
        title: 'Enter valid marks',
        description: 'Please enter the marks you obtained (0 or higher).',
        tone: 'warning',
      });
      return;
    }

    const totalRaw = totalMarksInput.trim();
    const total = totalRaw ? parseFloat(totalRaw) : undefined;
    if (total !== undefined && (Number.isNaN(total) || total <= 0)) {
      addToast({
        title: 'Invalid total marks',
        description: 'Total marks must be greater than 0, or leave it blank.',
        tone: 'warning',
      });
      return;
    }

    const finalSeconds = Math.max(1, activeTimer.accumulatedBeforeRunSeconds);
    const nowIso = new Date().toISOString();

    await submitQuizAttempt({
      mode: 'mock_exam',
      title: activeTimer.title,
      quizId: null,
      subjectId: activeTimer.subjectId,
      paperKey: activeTimer.paperKey,
      chapterIds: activeTimer.chapterId ? [activeTimer.chapterId] : [],
      durationMinutes: activeTimer.targetDurationMinutes,
      elapsedSeconds: finalSeconds,
      obtainedMarks: obtained,
      totalMarks: total,
      notes: notesInput.trim() || undefined,
      answers: [],
      autoScoredCount: 0,
      autoCorrectCount: 0,
      pendingSelfAssessmentCount: 0,
      startedAt: activeTimer.startedAtIso,
      submittedAt: nowIso,
    });

    setActiveTimer(null);
    setExamTitle('');
    setObtainedMarksInput('');
    setTotalMarksInput('');
    setNotesInput('');

    addToast({
      title: 'Mock exam record saved',
      description: `Saved ${
        total !== undefined ? `${obtained}/${total}` : `${obtained} marks`
      } in ${formatDurationCompact(finalSeconds)}.`,
      tone: 'success',
    });
  };

  const mockAttempts = useMemo(
    () =>
      quizAttempts
        .filter((a) => a.mode === 'mock_exam')
        .filter((a) =>
          historySubjectFilter === 'all' ? true : a.subjectId === historySubjectFilter
        ),
    [historySubjectFilter, quizAttempts]
  );

  const summaryStats = useMemo(() => {
    const allMocks = quizAttempts.filter((a) => a.mode === 'mock_exam');
    const totalSeconds = allMocks.reduce((s, a) => s + a.elapsedSeconds, 0);
    const pctRecords = allMocks.filter(
      (a) =>
        typeof a.obtainedMarks === 'number' &&
        typeof a.totalMarks === 'number' &&
        a.totalMarks > 0
    );
    const avgPct =
      pctRecords.length > 0
        ? Math.round(
            pctRecords.reduce(
              (s, a) => s + ((a.obtainedMarks || 0) / (a.totalMarks || 1)) * 100,
              0
            ) / pctRecords.length
          )
        : null;
    return {
      count: allMocks.length,
      totalSeconds,
      avgPct,
    };
  }, [quizAttempts]);

  const formatScoreBadge = (att: QuizAttempt): string => {
    if (typeof att.obtainedMarks === 'number') {
      if (typeof att.totalMarks === 'number' && att.totalMarks > 0) {
        const pct = Math.round((att.obtainedMarks / att.totalMarks) * 100);
        return `${att.obtainedMarks} / ${att.totalMarks} (${pct}%)`;
      }
      return `${att.obtainedMarks} marks`;
    }
    if (att.autoScoredCount > 0) {
      return `${att.autoCorrectCount}/${att.autoScoredCount}`;
    }
    return 'Recorded';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Timed Mock Exam Tracker
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Time your paper mock exams with pause and resume controls, then enter your obtained marks to keep a permanent performance log.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateToMistakes}
          className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E] self-start sm:self-auto"
        >
          Mistake Center
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Mock Exams Logged
          </span>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
            {summaryStats.count}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Total Exam Time
          </span>
          <p className="mt-1 text-2xl font-bold text-[#22C55E] tabular-nums">
            {formatDurationCompact(summaryStats.totalSeconds)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Average Mock Score
          </span>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
            {summaryStats.avgPct !== null ? `${summaryStats.avgPct}%` : '—'}
          </p>
        </div>
      </div>

      {/* Timer / Configurator + History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-5">
          {!activeTimer ? (
            <form onSubmit={handleStartMockExam} className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Start Mock Exam
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  Set an optional target duration or run an open-ended exam timer
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                  Exam Title (Optional)
                </label>
                <input
                  type="text"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="e.g., Chemistry 1st Paper Model Test"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                  Subject (Optional)
                </label>
                <select
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value as SubjectId | 'all');
                    setChapterId('');
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
                >
                  <option value="all">Full / Multi-Subject</option>
                  {HSC_SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.englishName} ({s.banglaName})
                    </option>
                  ))}
                </select>
              </div>

              {subjectId !== 'all' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                    Chapter (Optional)
                  </label>
                  <select
                    value={chapterId}
                    onChange={(e) => setChapterId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
                  >
                    <option value="">All Chapters in Subject</option>
                    {subjectChapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                  Target Duration in Minutes (Optional, 0 for stopwatch only)
                </label>
                <input
                  type="number"
                  min={0}
                  max={360}
                  value={targetMinutesInput}
                  onChange={(e) => setTargetMinutesInput(e.target.value)}
                  placeholder="e.g., 60"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors"
              >
                <Play className="w-4 h-4" />
                Start Mock Exam
              </button>
            </form>
          ) : activeTimer.status === 'finishing' ? (
            <form onSubmit={handleSaveMockRecord} className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-[#1E3148] pb-3">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#22C55E]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mock Exam Finished
                  </span>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] mt-0.5">
                    {activeTimer.title}
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] block">
                    Duration
                  </span>
                  <span className="font-mono-tabular text-base font-bold text-[#22C55E]">
                    {formatHms(elapsedSeconds)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                    Marks Obtained *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    autoFocus
                    value={obtainedMarksInput}
                    onChange={(e) => setObtainedMarksInput(e.target.value)}
                    placeholder="e.g., 78"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                    Total Marks (Optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="0.5"
                    value={totalMarksInput}
                    onChange={(e) => setTotalMarksInput(e.target.value)}
                    placeholder="e.g., 100"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                  Exam Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Time management notes or areas to review..."
                  className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  Save Mock Exam
                </button>
                <button
                  type="button"
                  onClick={handleResumeTimer}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]"
                >
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </button>
                <button
                  type="button"
                  onClick={handleDiscardExam}
                  aria-label="Discard mock exam timer"
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-[#1E3148] text-slate-500 hover:text-rose-500 hover:border-rose-500/40"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                      activeTimer.status === 'running'
                        ? 'text-[#22C55E]'
                        : 'text-amber-500'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {activeTimer.status === 'running'
                      ? 'Mock Exam Running'
                      : 'Mock Exam Paused'}
                  </span>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] mt-0.5 truncate">
                    {activeTimer.title}
                  </h2>
                  {activeTimer.subjectId && (
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8] truncate">
                      {SUBJECT_MAP[activeTimer.subjectId]?.englishName}
                      {activeTimer.chapterId &&
                        ` · ${chapterMap.get(activeTimer.chapterId)?.title || ''}`}
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] py-6 px-4 text-center space-y-2">
                <div className="font-mono-tabular text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
                  {formatHms(elapsedSeconds)}
                </div>
                {remainingSeconds !== null ? (
                  <p
                    className={`text-xs font-mono-tabular ${
                      remainingSeconds === 0
                        ? 'text-rose-500 font-semibold'
                        : remainingSeconds <= 120
                        ? 'text-amber-500 font-semibold'
                        : 'text-slate-500 dark:text-[#94A3B8]'
                    }`}
                  >
                    {remainingSeconds === 0
                      ? `Target ${activeTimer.targetDurationMinutes}m reached`
                      : `Remaining: ${formatHms(remainingSeconds)} of ${activeTimer.targetDurationMinutes}m`}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                    Elapsed mock exam time · Persists across reload
                  </p>
                )}
              </div>

              {remainingSeconds === 0 && activeTimer.targetDurationMinutes > 0 && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  Target duration elapsed. Finish exam when ready to enter your marks.
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {activeTimer.status === 'running' ? (
                  <button
                    type="button"
                    onClick={handlePauseTimer}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-600 text-[#080D14] transition-colors"
                  >
                    <Pause className="w-4 h-4" />
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleResumeTimer}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    Resume
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleFinishExam}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-semibold border border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E] hover:bg-[#22C55E]/25 transition-colors"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  Finish Exam
                </button>

                <button
                  type="button"
                  onClick={handleDiscardExam}
                  aria-label="Discard mock exam timer"
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-[#1E3148] text-slate-500 hover:text-rose-500 hover:border-rose-500/40"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mock Exam History */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-[#1E3148] pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Mock Exam History ({mockAttempts.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Saved mock exam durations and manually entered marks
              </p>
            </div>

            <select
              aria-label="Filter mock exam history by subject"
              value={historySubjectFilter}
              onChange={(e) =>
                setHistorySubjectFilter(e.target.value as SubjectId | 'all')
              }
              className="rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="all">All Subjects</option>
              {HSC_SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.englishName}
                </option>
              ))}
            </select>
          </div>

          {mockAttempts.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              No mock exam records saved yet. Start a mock exam timer on the left and enter your marks when finished.
            </p>
          ) : (
            <div className="space-y-2.5">
              {mockAttempts.map((att) => {
                const subj = att.subjectId ? SUBJECT_MAP[att.subjectId] : null;
                const ch =
                  att.chapterIds.length > 0 ? chapterMap.get(att.chapterIds[0]) : null;
                return (
                  <div
                    key={att.id}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-4 py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                        {att.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
                        {subj ? subj.englishName : 'General'}
                        {ch ? ` · ${ch.title}` : ''} ·{' '}
                        {formatIsoDateTime(att.submittedAt)} · Time:{' '}
                        <span className="text-slate-700 dark:text-[#F1F5F9] font-medium">
                          {formatDurationCompact(att.elapsedSeconds)}
                        </span>
                        {att.durationMinutes > 0 ? ` / ${att.durationMinutes}m target` : ''}
                      </p>
                      {att.notes && (
                        <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                          {att.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2.5 py-1 rounded-md bg-[#22C55E]/15 text-[#22C55E] font-mono-tabular text-xs font-semibold">
                        {formatScoreBadge(att)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: 'Delete Mock Exam Record?',
                            message: `Delete "${att.title}" from your mock exam history?`,
                            confirmLabel: 'Delete',
                            destructive: true,
                            onConfirm: () => deleteQuizAttempt(att.id),
                          })
                        }
                        aria-label="Delete mock exam record"
                        className="p-1.5 rounded text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
