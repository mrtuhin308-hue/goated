import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Square,
  Timer,
  Trash2,
} from 'lucide-react';
import { SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import {
  MistakeCategory,
  RecallRating,
  TopicSectionTab,
  TopicStatus,
} from '../../types/study';
import {
  formatDateKeyReadable,
  formatDurationCompact,
  formatHms,
  formatIsoDateTime,
  formatIsoShort,
} from '../../utils/time';
import { ChapterNotesSection } from '../chapter/ChapterNotesSection';
import { DifficultQuestionsSection } from '../chapter/DifficultQuestionsSection';
import { FormulaBankSection } from '../chapter/FormulaBankSection';
import { ProblemTrackerSection } from '../chapter/ProblemTrackerSection';

interface TopicWorkspaceViewProps {
  topicId: string;
  onBackToChapter: (chapterId: string) => void;
  onStartPomodoroWithTopic: (topicId: string) => void;
}

const STATUS_OPTIONS: { value: TopicStatus; label: string }[] = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

const MISTAKE_CATEGORIES: { value: MistakeCategory; label: string }[] = [
  { value: 'conceptual', label: 'Conceptual Error' },
  { value: 'calculation', label: 'Calculation Error' },
  { value: 'formula', label: 'Formula Error' },
  { value: 'sign_error', label: 'Sign Error' },
  { value: 'misunderstood_question', label: 'Misunderstood Question' },
  { value: 'incorrect_method', label: 'Incorrect Method' },
  { value: 'forgotten_information', label: 'Forgotten Information' },
  { value: 'other', label: 'Other' },
];

export const TopicWorkspaceView: React.FC<TopicWorkspaceViewProps> = ({
  topicId,
  onBackToChapter,
  onStartPomodoroWithTopic,
}) => {
  const {
    topics,
    chapters,
    notes,
    formulas,
    problems,
    questions,
    mistakes,
    revisions,
    sessions,
    todayKey,
    activeTopicTimers,
    getTopicTimerElapsedSeconds,
    startTopicTimer,
    pauseTopicTimer,
    resumeTopicTimer,
    stopAndSaveTopicTimer,
    resetTopicTimer,
    updateTopic,
    updateSessionReflection,
    scheduleTopicRevisions,
    completeRevision,
    postponeRevision,
    addMistake,
    updateMistake,
    deleteMistake,
    registerFlushHandler,
    requestConfirm,
  } = useStudy();

  const [activeTab, setActiveTab] = useState<TopicSectionTab>('notes');
  const [editingMeta, setEditingMeta] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');

  const [editingReflectionId, setEditingReflectionId] = useState<string | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState({
    studied: '',
    understood: '',
    struggledWith: '',
    nextStep: '',
  });
  const [ratingTargetRevId, setRatingTargetRevId] = useState<string | null>(null);

  const metaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyMetaRef = useRef<{ id: string; title: string; description: string } | null>(null);
  const reflTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyReflRef = useRef<{
    sessionId: string;
    draft: typeof reflectionDraft;
  } | null>(null);

  const flushAllDrafts = useCallback(async () => {
    if (metaTimerRef.current) {
      clearTimeout(metaTimerRef.current);
      metaTimerRef.current = null;
    }
    const pendingMeta = dirtyMetaRef.current;
    if (pendingMeta) {
      dirtyMetaRef.current = null;
      if (pendingMeta.title.trim()) {
        await updateTopic(pendingMeta.id, {
          title: pendingMeta.title.trim(),
          description: pendingMeta.description,
        });
      }
    }

    if (reflTimerRef.current) {
      clearTimeout(reflTimerRef.current);
      reflTimerRef.current = null;
    }
    const pendingRefl = dirtyReflRef.current;
    if (pendingRefl) {
      dirtyReflRef.current = null;
      await updateSessionReflection(pendingRefl.sessionId, pendingRefl.draft, { silent: true });
    }
  }, [updateSessionReflection, updateTopic]);

  const scheduleMetaSave = useCallback(
    (id: string, title: string, description: string) => {
      dirtyMetaRef.current = { id, title, description };
      if (metaTimerRef.current) clearTimeout(metaTimerRef.current);
      metaTimerRef.current = setTimeout(() => {
        void flushAllDrafts();
      }, 450);
    },
    [flushAllDrafts]
  );

  const scheduleReflectionSave = useCallback(
    (sessionId: string, nextDraft: typeof reflectionDraft) => {
      dirtyReflRef.current = { sessionId, draft: nextDraft };
      if (reflTimerRef.current) clearTimeout(reflTimerRef.current);
      reflTimerRef.current = setTimeout(() => {
        void flushAllDrafts();
      }, 450);
    },
    [flushAllDrafts]
  );

  useEffect(() => {
    const unregister = registerFlushHandler(flushAllDrafts);
    return () => {
      unregister();
      void flushAllDrafts();
    };
  }, [flushAllDrafts, registerFlushHandler]);

  // Topic-scoped mistake form
  const [showMistakeForm, setShowMistakeForm] = useState(false);
  const [mistakeTitle, setMistakeTitle] = useState('');
  const [mistakeCategory, setMistakeCategory] = useState<MistakeCategory>('conceptual');
  const [mistakeDetails, setMistakeDetails] = useState('');
  const [mistakeCorrection, setMistakeCorrection] = useState('');

  const topic = topics.find((t) => t.id === topicId);
  const chapter = topic ? chapters.find((c) => c.id === topic.chapterId) : null;

  if (!topic || !chapter) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-8 text-center">
        <p className="text-sm text-slate-600 dark:text-[#94A3B8]">
          Topic not found or was removed.
        </p>
        {chapter && (
          <button
            type="button"
            onClick={() => onBackToChapter(chapter.id)}
            className="mt-4 px-4 py-2 rounded-lg text-sm font-medium bg-[#22C55E] text-[#080D14]"
          >
            Back to Chapter
          </button>
        )}
      </div>
    );
  }

  const subject = SUBJECT_MAP[topic.subjectId];
  const paper = subject.papers.find((p) => p.key === topic.paperKey);

  const timerState = activeTopicTimers[topic.id];
  const currentElapsed = getTopicTimerElapsedSeconds(topic.id);
  const totalAccumulatedWithLive = (topic.accumulatedSeconds || 0) + currentElapsed;

  const topicNotes = notes.filter((n) => n.topicId === topic.id && !n.archived);
  const topicFormulas = formulas.filter((f) => f.topicId === topic.id && !f.archived);
  const topicProblems = problems.filter((p) => p.topicId === topic.id && !p.archived);
  const topicQuestions = questions.filter((q) => q.topicId === topic.id && !q.archived);
  const topicMistakes = mistakes.filter((m) => m.topicId === topic.id);
  const topicRevisions = revisions.filter((r) => r.topicId === topic.id);
  const topicSessions = sessions.filter((s) => s.topicId === topic.id);

  const tabs: { id: TopicSectionTab; label: string; count?: number }[] = [
    { id: 'notes', label: 'Study Notes', count: topicNotes.length },
    { id: 'formulas', label: 'Formulas', count: topicFormulas.length },
    {
      id: 'problems',
      label: 'Problems & Mistakes',
      count: topicProblems.length + topicMistakes.length,
    },
    { id: 'questions', label: 'Difficult Qs', count: topicQuestions.length },
    { id: 'revisions', label: 'Revision Schedule', count: topicRevisions.length },
    { id: 'history', label: 'Session History', count: topicSessions.length },
  ];

  const handleSaveMistake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mistakeTitle.trim()) return;
    await addMistake({
      subjectId: topic.subjectId,
      paperKey: topic.paperKey,
      chapterId: topic.chapterId,
      topicId: topic.id,
      category: mistakeCategory,
      title: mistakeTitle.trim(),
      details: mistakeDetails.trim(),
      correction: mistakeCorrection.trim(),
      resolved: false,
    });
    setMistakeTitle('');
    setMistakeDetails('');
    setMistakeCorrection('');
    setShowMistakeForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onBackToChapter(chapter.id)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] text-slate-700 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {chapter.title}
        </button>

        <button
          type="button"
          onClick={() => onStartPomodoroWithTopic(topic.id)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors whitespace-nowrap"
        >
          <Timer className="w-3.5 h-3.5 text-[#22C55E]" />
          Focus Pomodoro on This Topic
        </button>
      </div>

      {/* Topic Header + Independent Topic Timer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {subject.englishName}
              {subject.hasTwoPapers && paper ? ` · ${paper.label}` : ''} · {chapter.title}
            </p>

            {editingMeta ? (
              <div className="mt-2 space-y-2.5">
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => {
                    const v = e.target.value;
                    setTitleDraft(v);
                    scheduleMetaSave(topic.id, v, descDraft);
                  }}
                  onBlur={() => void flushAllDrafts()}
                  className="w-full rounded-lg border border-[#22C55E] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-base font-semibold text-slate-900 dark:text-[#F1F5F9] focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={descDraft}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDescDraft(v);
                    scheduleMetaSave(topic.id, titleDraft, v);
                  }}
                  onBlur={() => void flushAllDrafts()}
                  placeholder="Optional topic notes or scope..."
                  className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9] focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#86D6A5]">
                    Changes auto-save automatically
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await flushAllDrafts();
                      setEditingMeta(false);
                    }}
                    className="px-3.5 py-1.5 rounded-md bg-[#22C55E] text-[#080D14] text-xs font-semibold"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-1 flex items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={topic.status === 'completed' || Boolean(topic.completed)}
                    onChange={() =>
                      updateTopic(topic.id, {
                        completed: !(topic.status === 'completed' || Boolean(topic.completed)),
                      })
                    }
                    aria-label={`Mark ${topic.title} as completed`}
                    className="mt-1.5 h-4 w-4 rounded border-slate-300 dark:border-[#1E3148] accent-[#22C55E] cursor-pointer shrink-0"
                  />
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] leading-snug">
                      {topic.title}
                    </h1>
                    {topic.description && (
                      <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1.5 whitespace-pre-wrap">
                        {topic.description}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(topic.title);
                    setDescDraft(topic.description);
                    setEditingMeta(true);
                  }}
                  aria-label="Edit topic details"
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-[#F1F5F9]"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                Topic Status:
              </span>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148]">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateTopic(topic.id, { status: opt.value })}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      topic.status === opt.value
                        ? opt.value === 'completed'
                          ? 'bg-[#22C55E] text-[#080D14] font-semibold'
                          : opt.value === 'in_progress'
                            ? 'bg-sky-500/20 text-sky-400 font-semibold'
                            : 'bg-white dark:bg-[#132337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                        : 'text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-[#1E3148] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#22C55E]" />
              Total studied: {formatDurationCompact(totalAccumulatedWithLive)}
            </span>
            {topic.firstStudiedAt && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                First studied {formatIsoShort(topic.firstStudiedAt)}
              </span>
            )}
            {topic.lastStudiedAt && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Last studied {formatIsoDateTime(topic.lastStudiedAt)}
              </span>
            )}
            {topic.status === 'completed' && topic.completedAt && (
              <span className="inline-flex items-center gap-1.5 text-[#22C55E] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Completed {formatIsoShort(topic.completedAt)}
              </span>
            )}
          </div>
        </div>

        {/* Independent Topic Timer Card */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Topic Study Timer
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Independent per-topic tracking persisted in IndexedDB
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8] tabular-nums">
              Total: {formatDurationCompact(totalAccumulatedWithLive)}
            </span>
          </div>

          <div className="my-5 text-center rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] py-4 px-3">
            <div className="font-mono-tabular text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
              {formatHms(currentElapsed)}
            </div>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
              {timerState?.status === 'running'
                ? 'Active topic session running'
                : timerState?.status === 'paused'
                  ? 'Topic session paused'
                  : 'Ready to track this topic'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!timerState && (
              <button
                type="button"
                onClick={() => startTopicTimer(topic.id)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                Start Timer
              </button>
            )}

            {timerState?.status === 'running' && (
              <button
                type="button"
                onClick={() => pauseTopicTimer(topic.id)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-600 text-[#080D14] transition-colors whitespace-nowrap"
              >
                <Pause className="w-4 h-4" />
                Pause
              </button>
            )}

            {timerState?.status === 'paused' && (
              <button
                type="button"
                onClick={() => resumeTopicTimer(topic.id)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                Resume
              </button>
            )}

            {timerState && (
              <>
                <button
                  type="button"
                  onClick={() => stopAndSaveTopicTimer(topic.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium border border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E] hover:bg-[#22C55E]/20 transition-colors whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop & Save
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm({
                      title: 'Reset Topic Timer?',
                      message:
                        'Discard the current unsaved timer session without removing previously saved study history?',
                      confirmLabel: 'Reset Timer',
                      destructive: true,
                      onConfirm: () => resetTopicTimer(topic.id),
                    })
                  }
                  aria-label="Reset current topic timer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:text-rose-500 hover:border-rose-500/40 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Section Tabs */}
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

      {/* Tab Content */}
      <div>
        {activeTab === 'notes' && <ChapterNotesSection chapterId={chapter.id} topicId={topic.id} />}
        {activeTab === 'formulas' && <FormulaBankSection chapterId={chapter.id} topicId={topic.id} />}
        {activeTab === 'questions' && (
          <DifficultQuestionsSection chapterId={chapter.id} topicId={topic.id} />
        )}

        {activeTab === 'problems' && (
          <div className="space-y-8">
            <ProblemTrackerSection chapterId={chapter.id} topicId={topic.id} />

            {/* Topic Mistake Log */}
            <div className="pt-4 border-t border-slate-200 dark:border-[#1E3148] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    Topic Mistake Notes
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                    Logged mistakes linked directly to this topic and synced with Mistake Center.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMistakeForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Log Topic Mistake
                </button>
              </div>

              {showMistakeForm && (
                <form
                  onSubmit={handleSaveMistake}
                  className="rounded-xl border border-[#22C55E]/50 bg-white dark:bg-[#132337] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={mistakeTitle}
                      onChange={(e) => setMistakeTitle(e.target.value)}
                      placeholder="Mistake summary..."
                      className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
                    />
                    <select
                      value={mistakeCategory}
                      onChange={(e) => setMistakeCategory(e.target.value as MistakeCategory)}
                      className="rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
                    >
                      {MISTAKE_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={mistakeDetails}
                    onChange={(e) => setMistakeDetails(e.target.value)}
                    placeholder="What went wrong..."
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
                  />
                  <textarea
                    rows={2}
                    value={mistakeCorrection}
                    onChange={(e) => setMistakeCorrection(e.target.value)}
                    placeholder="Correct approach..."
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMistakeForm(false)}
                      className="px-3 py-1.5 rounded-lg text-xs text-slate-500"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!mistakeTitle.trim()}
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] text-[#080D14] disabled:opacity-40"
                    >
                      Save Mistake
                    </button>
                  </div>
                </form>
              )}

              {topicMistakes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-6 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                  No mistake notes logged for this topic yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {topicMistakes.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                            {m.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] capitalize">
                            {m.category.replace('_', ' ')} · {formatDateKeyReadable(m.dateKey)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateMistake(m.id, { resolved: !m.resolved })}
                            className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                              m.resolved
                                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                : 'bg-amber-500/15 text-amber-400'
                            }`}
                          >
                            {m.resolved ? 'Resolved' : 'Open'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMistake(m.id)}
                            aria-label="Delete mistake"
                            className="p-1 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {m.details && (
                        <p className="text-xs text-slate-600 dark:text-[#94A3B8] whitespace-pre-wrap">
                          {m.details}
                        </p>
                      )}
                      {m.correction && (
                        <p className="text-xs text-[#22C55E] whitespace-pre-wrap">
                          Fix: {m.correction}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'revisions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Topic Revision Schedule
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  Schedule adaptive spaced repetition intervals dedicated to this topic.
                </p>
              </div>
              <button
                type="button"
                onClick={() => scheduleTopicRevisions(topic.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Schedule Topic Revisions
              </button>
            </div>

            {topicRevisions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-8 text-center">
                <RotateCw className="w-7 h-7 mx-auto text-slate-400 mb-2" />
                <p className="text-sm font-medium text-slate-700 dark:text-[#F1F5F9]">
                  No revisions scheduled for this topic yet
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
                  Click "Schedule Topic Revisions" above to generate spaced recall reminders.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {topicRevisions.map((rev) => {
                  const isOverdue = rev.status === 'pending' && rev.scheduledDateKey < todayKey;
                  const pickingRating = ratingTargetRevId === rev.id;
                  return (
                    <div
                      key={rev.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                          Revision {rev.revisionNumber} of {rev.totalRevisions} ({rev.intervalDays}d interval)
                        </p>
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

        {activeTab === 'history' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Topic Study Session History
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
                {topicSessions.length} saved session{topicSessions.length === 1 ? '' : 's'} · Total{' '}
                {formatHms(topic.accumulatedSeconds || 0)}
              </p>
            </div>

            {topicSessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-8 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-[#F1F5F9]">
                  No study sessions saved for this topic yet
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
                  Start and save the Topic Study Timer above to build topic-wise session history.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {topicSessions.map((sess) => {
                  const isEditingRefl = editingReflectionId === sess.id;
                  return (
                    <div
                      key={sess.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div>
                          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">
                            {sess.source === 'pomodoro'
                              ? 'Pomodoro Focus Session'
                              : 'Topic Study Timer'}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                            {formatIsoDateTime(sess.startedAt)} — {formatIsoDateTime(sess.endedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-tabular text-sm font-semibold text-[#22C55E]">
                            {formatHms(sess.durationSeconds)}
                          </span>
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
                              onBlur={() => void flushAllDrafts()}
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
                              onBlur={() => void flushAllDrafts()}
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
                              onBlur={() => void flushAllDrafts()}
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
                              onBlur={() => void flushAllDrafts()}
                              placeholder="Next step for this topic..."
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
                                await flushAllDrafts();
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
      </div>
    </div>
  );
};
