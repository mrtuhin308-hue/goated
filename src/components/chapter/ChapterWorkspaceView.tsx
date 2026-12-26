import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  FolderOpen,
  Play,
  RotateCw,
  Timer,
} from 'lucide-react';
import { SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import {
  ChapterSectionTab,
  ChapterStatus,
  PriorityLevel,
  RecallRating,
} from '../../types/study';
import { analyzeWeaknessesAndRetention } from '../../utils/intelligence';
import {
  diffDaysBetweenDateKeys,
  formatDateKeyReadable,
  formatDurationCompact,
  formatHms,
  formatIsoDateTime,
  formatIsoShort,
  getDhakaDateKey,
} from '../../utils/time';
import { TopicTrackerSection } from './TopicTrackerSection';
import { ProblemTrackerSection } from './ProblemTrackerSection';
import { FormulaBankSection } from './FormulaBankSection';
import { DifficultQuestionsSection } from './DifficultQuestionsSection';
import { ChapterNotesSection } from './ChapterNotesSection';

interface ChapterWorkspaceViewProps {
  chapterId: string;
  initialTab?: ChapterSectionTab;
  onBackToPaper: () => void;
  onStartPomodoroWithChapter: (chapterId: string) => void;
  onOpenTopic: (topicId: string) => void;
}

export const ChapterWorkspaceView: React.FC<ChapterWorkspaceViewProps> = ({
  chapterId,
  initialTab = 'topics',
  onBackToPaper,
  onStartPomodoroWithChapter,
  onOpenTopic,
}) => {
  const {
    chapters,
    topics,
    problems,
    formulas,
    questions,
    notes,
    sessions,
    revisions,
    mistakes,
    recallSessions,
    quizAttempts,
    todayKey,
    activeTopicTimers,
    getTopicTimerElapsedSeconds,
    updateChapterStatus,
    updateChapterPriority,
    updateSessionReflection,
    completeRevision,
    postponeRevision,
    registerFlushHandler,
  } = useStudy();

  const [activeTab, setActiveTab] = useState<ChapterSectionTab>(initialTab);
  const [editingReflectionId, setEditingReflectionId] = useState<string | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState({
    studied: '',
    understood: '',
    struggledWith: '',
    nextStep: '',
  });
  const [ratingTargetRevId, setRatingTargetRevId] = useState<string | null>(null);

  const reflTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyReflRef = useRef<{
    sessionId: string;
    draft: typeof reflectionDraft;
  } | null>(null);

  const flushReflection = useCallback(async () => {
    if (reflTimerRef.current) {
      clearTimeout(reflTimerRef.current);
      reflTimerRef.current = null;
    }
    const pending = dirtyReflRef.current;
    if (!pending) return;
    dirtyReflRef.current = null;
    await updateSessionReflection(pending.sessionId, pending.draft, { silent: true });
  }, [updateSessionReflection]);

  const scheduleReflectionSave = useCallback(
    (sessionId: string, nextDraft: typeof reflectionDraft) => {
      dirtyReflRef.current = { sessionId, draft: nextDraft };
      if (reflTimerRef.current) clearTimeout(reflTimerRef.current);
      reflTimerRef.current = setTimeout(() => {
        void flushReflection();
      }, 450);
    },
    [flushReflection]
  );

  useEffect(() => {
    const unregister = registerFlushHandler(flushReflection);
    return () => {
      unregister();
      void flushReflection();
    };
  }, [flushReflection, registerFlushHandler]);

  const chapter = chapters.find((c) => c.id === chapterId);

  const chapterAnalysis = useMemo(() => {
    if (!chapter) return null;
    const analysis = analyzeWeaknessesAndRetention({
      chapters: [chapter],
      topics,
      revisions,
      mistakes,
      recallSessions,
      quizAttempts,
      sessions,
      todayKey,
    });
    const chMistakes = mistakes.filter((m) => m.chapterId === chapter.id);
    const chRecalls = recallSessions.filter((r) => r.chapterId === chapter.id);
    const chQuizAnswers = quizAttempts.flatMap((a) =>
      a.chapterIds.includes(chapter.id)
        ? (a.answers || []).filter((ans) => ans.isCorrect !== null)
        : []
    );
    const chManualTests = quizAttempts.filter(
      (a) =>
        a.chapterIds.includes(chapter.id) &&
        typeof a.obtainedMarks === 'number' &&
        typeof a.totalMarks === 'number' &&
        a.totalMarks > 0
    );
    const quizAcc =
      chManualTests.length > 0
        ? Math.round(
            (chManualTests.reduce((s, a) => s + (a.obtainedMarks || 0), 0) /
              chManualTests.reduce((s, a) => s + (a.totalMarks || 0), 0)) *
              100
          )
        : chQuizAnswers.length > 0
          ? Math.round(
              (chQuizAnswers.filter((a) => a.isCorrect).length / chQuizAnswers.length) * 100
            )
          : null;

    return {
      weakness: analysis.chapterWeaknesses[0] || null,
      mistakes: chMistakes,
      recalls: chRecalls,
      quizAnsweredCount:
        chManualTests.length > 0 ? chManualTests.length : chQuizAnswers.length,
      quizIsManualTestCount: chManualTests.length > 0,
      quizAcc,
    };
  }, [chapter, mistakes, quizAttempts, recallSessions, revisions, sessions, todayKey, topics]);

  if (!chapter) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-8 text-center">
        <p className="text-sm text-slate-600 dark:text-[#94A3B8]">
          Chapter not found or was deleted.
        </p>
        <button
          type="button"
          onClick={onBackToPaper}
          className="mt-4 px-4 py-2 rounded-lg text-sm font-medium bg-[#22C55E] text-[#080D14]"
        >
          Back to Subject
        </button>
      </div>
    );
  }

  const subject = SUBJECT_MAP[chapter.subjectId];
  const paper = subject.papers.find((p) => p.key === chapter.paperKey);

  const chTopics = topics.filter((t) => t.chapterId === chapter.id && !t.archived);
  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const completedTopics = chTopics.filter((t) => t.status === 'completed').length;
  const inProgressTopics = chTopics.filter((t) => t.status === 'in_progress').length;
  const remainingTopics = chTopics.length - completedTopics;
  const topicPct =
    chTopics.length > 0 ? Math.round((completedTopics / chTopics.length) * 100) : 0;

  const chProblems = problems.filter((p) => p.chapterId === chapter.id);
  const chFormulas = formulas.filter((f) => f.chapterId === chapter.id);
  const chQuestions = questions.filter((q) => q.chapterId === chapter.id);
  const chNotes = notes.filter((n) => n.chapterId === chapter.id);
  const chSessions = sessions.filter((s) => s.chapterId === chapter.id);
  const chRevisions = revisions.filter((r) => r.chapterId === chapter.id);

  const liveTopicSecondsInChapter = chTopics.reduce(
    (sum, t) => sum + getTopicTimerElapsedSeconds(t.id),
    0
  );
  const totalTopicStudySeconds =
    chTopics.reduce((sum, t) => sum + (t.accumulatedSeconds || 0), 0) + liveTopicSecondsInChapter;

  const runningOrPausedTopicTimers = chTopics
    .map((t) => ({ topic: t, timer: activeTopicTimers[t.id] }))
    .filter((entry) => Boolean(entry.timer));

  const startRefIso = chapter.firstStudiedAt || chapter.createdAt;
  const elapsedCalendarDays = chapter.completedAt
    ? Math.max(
        1,
        diffDaysBetweenDateKeys(
          getDhakaDateKey(startRefIso),
          getDhakaDateKey(chapter.completedAt)
        ) + 1
      )
    : null;

  const tabs: { id: ChapterSectionTab; label: string; count?: number }[] = [
    { id: 'topics', label: 'Topics', count: chTopics.length },
    { id: 'problems', label: 'Problems', count: chProblems.length },
    { id: 'formulas', label: 'Formulas', count: chFormulas.length },
    { id: 'questions', label: 'Difficult Qs', count: chQuestions.length },
    { id: 'notes', label: 'Notes', count: chNotes.length },
    { id: 'revisions', label: 'Revisions', count: chRevisions.length },
    { id: 'history', label: 'Session History', count: chSessions.length },
    { id: 'analysis', label: 'Analysis' },
  ];

  const statusOptions: { value: ChapterStatus; label: string }[] = [
    { value: 'not_started', label: 'Not Started' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'completed', label: 'Completed' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToPaper}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] text-slate-700 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {subject.englishName}
          {subject.hasTwoPapers && paper ? ` · ${paper.label}` : ''}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onStartPomodoroWithChapter(chapter.id)}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors whitespace-nowrap"
          >
            <Timer className="w-3.5 h-3.5 text-[#22C55E]" />
            Focus Pomodoro on Chapter
          </button>
        </div>
      </div>

      {/* Chapter Overview & Topic-Based Summary (No Chapter Timer) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {subject.banglaName} — {subject.englishName}
              {subject.hasTwoPapers && paper ? ` · ${paper.label}` : ''}
              {chapter.displayNumber ? ` · ${chapter.displayNumber}` : ''}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] mt-1 leading-snug">
              {chapter.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                  Status:
                </span>
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148]">
                  {statusOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateChapterStatus(chapter.id, opt.value)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        chapter.status === opt.value
                          ? opt.value === 'completed'
                            ? 'bg-[#22C55E] text-[#080D14] font-semibold'
                            : 'bg-white dark:bg-[#132337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                          : 'text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                  Priority:
                </span>
                <select
                  aria-label="Chapter priority"
                  value={chapter.priority || 'medium'}
                  onChange={(e) =>
                    updateChapterPriority(chapter.id, e.target.value as PriorityLevel)
                  }
                  className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-[#F1F5F9]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-[#94A3B8]">
                  {chTopics.length > 0
                    ? `Topic Completion (${completedTopics} of ${chTopics.length} topics)`
                    : 'Topic Completion'}
                </span>
                <span className="font-semibold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                  {topicPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                  style={{ width: `${topicPct}%` }}
                />
              </div>
            </div>

            {chapter.status === 'completed' && chapter.completedAt && (
              <div className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/[0.06] px-4 py-3 text-xs flex flex-wrap items-center gap-x-5 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#22C55E]">
                  <CheckCircle2 className="w-4 h-4" />
                  Completed {formatIsoShort(chapter.completedAt)}
                </span>
                {elapsedCalendarDays !== null && (
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-[#F1F5F9] tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {elapsedCalendarDays} calendar day{elapsedCalendarDays === 1 ? '' : 's'}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-[#F1F5F9] tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {formatDurationCompact(totalTopicStudySeconds)} topic time
                </span>
                {chRevisions.length > 0 && (
                  <span className="text-slate-500 dark:text-[#94A3B8] tabular-nums">
                    {chRevisions.filter((r) => r.status === 'completed').length}/{chRevisions.length} revisions done
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Topic-Based Study Overview Card */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Topic Study Overview
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  Start individual timers on any topic below or open its workspace
                </p>
              </div>
              <span className="font-mono-tabular text-sm font-bold text-[#22C55E]">
                {formatDurationCompact(totalTopicStudySeconds)}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Total Topics</p>
                <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                  {chTopics.length}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Completed</p>
                <p className="mt-1 text-lg font-bold text-[#22C55E] tabular-nums">
                  {completedTopics}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">In Progress</p>
                <p className="mt-1 text-lg font-bold text-sky-400 tabular-nums">
                  {inProgressTopics}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Remaining</p>
                <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                  {remainingTopics}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {runningOrPausedTopicTimers.length > 0 ? (
              runningOrPausedTopicTimers.map(({ topic, timer }) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => onOpenTopic(topic.id)}
                  className="w-full rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/[0.06] px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#22C55E]/10 transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <Play
                      className={`w-3.5 h-3.5 shrink-0 ${
                        timer?.status === 'running' ? 'text-[#22C55E]' : 'text-amber-400'
                      }`}
                    />
                    <span className="text-xs font-medium text-slate-900 dark:text-[#F1F5F9] truncate">
                      {topic.title}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-[#22C55E] shrink-0">
                    {formatHms(getTopicTimerElapsedSeconds(topic.id))}
                  </span>
                </button>
              ))
            ) : (
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8]">
                <span>No topic timer currently active</span>
                {chTopics.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenTopic(chTopics[0].id)}
                    className="inline-flex items-center gap-1 text-[#22C55E] font-medium hover:underline"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Open First Topic
                  </button>
                )}
              </div>
            )}

            {chapter.accumulatedSeconds > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                Historical chapter-timer log preserved: {formatDurationCompact(chapter.accumulatedSeconds)}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Section Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-[#1E3148]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
              activeTab === tab.id
                ? 'border-[#22C55E] text-[#22C55E] bg-[#22C55E]/[0.06]'
                : 'border-transparent text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className="text-xs font-mono-tabular opacity-75">({tab.count})</span>
            )}
          </button>
        ))}
      </div>

      {/* Section Content */}
      <div>
        {activeTab === 'topics' && (
          <TopicTrackerSection
            chapterId={chapter.id}
            onOpenTopic={onOpenTopic}
          />
        )}
        {activeTab === 'problems' && <ProblemTrackerSection chapterId={chapter.id} />}
        {activeTab === 'formulas' && <FormulaBankSection chapterId={chapter.id} />}
        {activeTab === 'questions' && <DifficultQuestionsSection chapterId={chapter.id} />}
        {activeTab === 'notes' && <ChapterNotesSection chapterId={chapter.id} />}

        {/* Tab 6: Revision History */}
        {activeTab === 'revisions' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Chapter & Topic Revision Schedule
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Rate recall quality when completing revisions to adapt future spaced repetition intervals.
              </p>
            </div>

            {chRevisions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-8 text-center">
                <RotateCw className="w-7 h-7 mx-auto text-slate-400 mb-2" />
                <p className="text-sm font-medium text-slate-700 dark:text-[#F1F5F9]">
                  No revisions generated for this chapter yet
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
                  Schedule revisions inside any Topic Workspace or mark the chapter Completed above.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {chRevisions.map((rev) => {
                  const isOverdue = rev.status === 'pending' && rev.scheduledDateKey < todayKey;
                  const pickingRating = ratingTargetRevId === rev.id;
                  const linkedTopic = rev.topicId ? topicMap.get(rev.topicId) : null;
                  return (
                    <div
                      key={rev.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                          Revision {rev.revisionNumber} of {rev.totalRevisions} ({rev.intervalDays}d interval)
                        </p>
                        {linkedTopic && (
                          <button
                            type="button"
                            onClick={() => onOpenTopic(linkedTopic.id)}
                            className="text-xs font-medium text-[#22C55E] hover:underline mt-0.5 text-left"
                          >
                            Topic: {linkedTopic.title}
                          </button>
                        )}
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
                          Scheduled: {formatDateKeyReadable(rev.scheduledDateKey)}
                          {rev.completedAt && ` · Completed ${formatIsoShort(rev.completedAt)}`}
                          {rev.recallRating && ` · Recall: ${rev.recallRating}`}
                        </p>
                      </div>

                      {rev.status === 'completed' ? (
                        <span className="text-xs font-semibold text-[#22C55E]">Completed</span>
                      ) : pickingRating ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(['again', 'difficult', 'good', 'easy'] as RecallRating[]).map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={async () => {
                                await completeRevision(rev.id, r);
                                setRatingTargetRevId(null);
                              }}
                              className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize ${
                                r === 'again'
                                  ? 'bg-rose-500/15 text-rose-400 hover:bg-rose-500/25'
                                  : r === 'difficult'
                                    ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25'
                                    : r === 'good'
                                      ? 'bg-[#22C55E] text-[#080D14]'
                                      : 'bg-sky-500/20 text-sky-400 hover:bg-sky-500/30'
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setRatingTargetRevId(null)}
                            className="text-xs text-slate-400 px-2"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-medium ${
                              isOverdue ? 'text-rose-500' : 'text-sky-400'
                            }`}
                          >
                            {isOverdue ? 'Overdue' : 'Pending'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setRatingTargetRevId(rev.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] text-[#080D14]"
                          >
                            Complete & Rate
                          </button>
                          <button
                            type="button"
                            onClick={() => postponeRevision(rev.id, 1)}
                            className="px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8]"
                          >
                            +1d
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 7: Session History with Optional Session Reflection */}
        {activeTab === 'history' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Chapter Study History & Session Reflections
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
                {chSessions.length} saved session{chSessions.length === 1 ? '' : 's'} · Topic
                study time {formatHms(totalTopicStudySeconds)}
                {chapter.accumulatedSeconds > 0
                  ? ` · Historical chapter timer ${formatHms(chapter.accumulatedSeconds)}`
                  : ''}
              </p>
            </div>

            {chSessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-8 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-[#F1F5F9]">
                  No study sessions recorded yet
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
                  Start and save an individual Topic Timer or link a Pomodoro focus session to record study history here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {chSessions.map((sess) => {
                  const isEditingRefl = editingReflectionId === sess.id;
                  const linkedTopic = sess.topicId ? topicMap.get(sess.topicId) : null;
                  const sourceLabel =
                    sess.source === 'topic_timer'
                      ? 'Topic Study Timer'
                      : sess.source === 'pomodoro'
                        ? 'Pomodoro Focus Session'
                        : 'Historical Chapter Timer';
                  return (
                    <div
                      key={sess.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div>
                          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">
                            {sourceLabel}
                            {linkedTopic ? ` — ${linkedTopic.title}` : ''}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                            {formatIsoDateTime(sess.startedAt)} — {formatIsoDateTime(sess.endedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-tabular text-sm font-semibold text-[#22C55E]">
                            {formatHms(sess.durationSeconds)}
                          </span>
                          {linkedTopic && (
                            <button
                              type="button"
                              onClick={() => onOpenTopic(linkedTopic.id)}
                              className="px-2.5 py-1 rounded-md text-xs border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]"
                            >
                              Open Topic
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingRefl) {
                                setEditingReflectionId(null);
                              } else {
                                setEditingReflectionId(sess.id);
                                setReflectionDraft({
                                  studied: sess.reflection?.studied || '',
                                  understood: sess.reflection?.understood || '',
                                  struggledWith: sess.reflection?.struggledWith || '',
                                  nextStep: sess.reflection?.nextStep || '',
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]"
                          >
                            <Edit3 className="w-3 h-3" />
                            {sess.reflection ? 'Edit Reflection' : 'Add Reflection'}
                          </button>
                        </div>
                      </div>

                      {sess.reflection && !isEditingRefl && (
                        <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {sess.reflection.studied && (
                            <div>
                              <span className="font-semibold text-[#22C55E]">Studied:</span>{' '}
                              <span className="text-slate-700 dark:text-[#F1F5F9]">
                                {sess.reflection.studied}
                              </span>
                            </div>
                          )}
                          {sess.reflection.understood && (
                            <div>
                              <span className="font-semibold text-sky-400">Understood:</span>{' '}
                              <span className="text-slate-700 dark:text-[#F1F5F9]">
                                {sess.reflection.understood}
                              </span>
                            </div>
                          )}
                          {sess.reflection.struggledWith && (
                            <div>
                              <span className="font-semibold text-amber-400">Struggled With:</span>{' '}
                              <span className="text-slate-700 dark:text-[#F1F5F9]">
                                {sess.reflection.struggledWith}
                              </span>
                            </div>
                          )}
                          {sess.reflection.nextStep && (
                            <div>
                              <span className="font-semibold text-[#86D6A5]">Next Step:</span>{' '}
                              <span className="text-slate-700 dark:text-[#F1F5F9]">
                                {sess.reflection.nextStep}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {isEditingRefl && (
                        <div className="rounded-lg bg-slate-50 dark:bg-[#080D14] border border-[#22C55E]/40 p-3 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={reflectionDraft.studied}
                              onChange={(e) => {
                                const next = { ...reflectionDraft, studied: e.target.value };
                                setReflectionDraft(next);
                                scheduleReflectionSave(sess.id, next);
                              }}
                              onBlur={() => void flushReflection()}
                              placeholder="What I studied..."
                              className="rounded-md border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                            />
                            <input
                              type="text"
                              value={reflectionDraft.understood}
                              onChange={(e) => {
                                const next = { ...reflectionDraft, understood: e.target.value };
                                setReflectionDraft(next);
                                scheduleReflectionSave(sess.id, next);
                              }}
                              onBlur={() => void flushReflection()}
                              placeholder="What I understood well..."
                              className="rounded-md border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                            />
                            <input
                              type="text"
                              value={reflectionDraft.struggledWith}
                              onChange={(e) => {
                                const next = { ...reflectionDraft, struggledWith: e.target.value };
                                setReflectionDraft(next);
                                scheduleReflectionSave(sess.id, next);
                              }}
                              onBlur={() => void flushReflection()}
                              placeholder="What I struggled with..."
                              className="rounded-md border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                            />
                            <input
                              type="text"
                              value={reflectionDraft.nextStep}
                              onChange={(e) => {
                                const next = { ...reflectionDraft, nextStep: e.target.value };
                                setReflectionDraft(next);
                                scheduleReflectionSave(sess.id, next);
                              }}
                              onBlur={() => void flushReflection()}
                              placeholder="Next step..."
                              className="rounded-md border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#86D6A5]">
                              Reflection auto-saves automatically
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await flushReflection();
                                setEditingReflectionId(null);
                              }}
                              className="px-3.5 py-1 rounded-md text-xs font-semibold bg-[#22C55E] text-[#080D14]"
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 8: Chapter Performance Analysis */}
        {activeTab === 'analysis' && chapterAnalysis && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Chapter Performance Analysis
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Computed strictly from your saved topic sessions, recall ratings, test attempts, and mistake entries.
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4">
                <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Estimated Retention
                </span>
                <p className="mt-1.5 text-2xl font-bold text-[#22C55E] tabular-nums">
                  {chapterAnalysis.weakness?.retentionEstimate !== null &&
                  chapterAnalysis.weakness?.retentionEstimate !== undefined
                    ? `${chapterAnalysis.weakness.retentionEstimate}%`
                    : 'Not Enough Data'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-1">
                  Local estimate from recall & test results
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4">
                <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Logged Mistakes
                </span>
                <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                  {chapterAnalysis.mistakes.length}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-1 tabular-nums">
                  {chapterAnalysis.mistakes.filter((m) => !m.resolved).length} unresolved
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4">
                <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Test & Exam Average
                </span>
                <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                  {chapterAnalysis.quizAcc !== null ? `${chapterAnalysis.quizAcc}%` : '—'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-1 tabular-nums">
                  {chapterAnalysis.quizIsManualTestCount
                    ? `${chapterAnalysis.quizAnsweredCount} scored test${
                        chapterAnalysis.quizAnsweredCount === 1 ? '' : 's'
                      }`
                    : `${chapterAnalysis.quizAnsweredCount} scored answers`}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4">
                <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Active Recall Logs
                </span>
                <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                  {chapterAnalysis.recalls.length}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-1">
                  Recall practice sessions
                </p>
              </div>
            </div>

            {chapterAnalysis.weakness ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 flex items-start gap-3">
                <Activity className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    Attention Suggested (Weakness Score: {chapterAnalysis.weakness.score}/100)
                  </h3>
                  <ul className="mt-1.5 list-disc list-inside text-xs text-slate-600 dark:text-[#94A3B8] space-y-1">
                    {chapterAnalysis.weakness.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-5 text-xs text-slate-500 dark:text-[#94A3B8]">
                No weakness alerts flagged for this chapter based on current evidence. Continue logging topic sessions, active recall practice, test attempts, and mistakes to build a richer chapter profile.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
