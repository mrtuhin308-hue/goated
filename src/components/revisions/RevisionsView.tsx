import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FlaskConical,
  HelpCircle,
  Info,
  RotateCw,
  SlidersHorizontal,
} from 'lucide-react';
import { DEFAULT_REVISION_RULES, HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import {
  getNotificationPermissionState,
  requestRevisionNotificationPermission,
} from '../../services/notifications';
import {
  RevisionItem,
  RevisionPerformanceRating,
  RevisionRuleConfig,
  SubjectId,
} from '../../types/study';
import {
  computeAdaptiveNextRevisionDays,
  normalizeRecallToPerformance,
} from '../../utils/intelligence';
import {
  addDaysToDateKey,
  diffDaysBetweenDateKeys,
  formatDateKeyReadable,
  formatIsoShort,
  getDhakaDateKey,
} from '../../utils/time';
import { LatexRenderer } from '../ui/LatexRenderer';

interface RevisionsViewProps {
  onOpenChapter: (chapterId: string) => void;
  onOpenTopic?: (topicId: string) => void;
}

type MainTab = 'spaced' | 'formulas' | 'difficult_questions';
type RevisionFilter = 'today' | 'upcoming' | 'overdue' | 'completed' | 'all';

export const RevisionsView: React.FC<RevisionsViewProps> = ({
  onOpenChapter,
  onOpenTopic,
}) => {
  const {
    revisions,
    chapters,
    topics,
    notes,
    formulas,
    questions,
    todayKey,
    settings,
    updateSettings,
    completeRevision,
    postponeRevision,
    rescheduleRevision,
    updateFormula,
    updateQuestion,
    addToast,
  } = useStudy();

  const [mainTab, setMainTab] = useState<MainTab>('spaced');
  const [filter, setFilter] = useState<RevisionFilter>('today');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [showRulesConfig, setShowRulesConfig] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [ratingTargetId, setRatingTargetId] = useState<string | null>(null);
  const [permState, setPermState] = useState(() => getNotificationPermissionState());

  // Configurable revision intervals & rule inputs
  const activeIntervals = useMemo(
    () => (settings.revisionIntervals?.length ? settings.revisionIntervals : [1, 3, 7, 30]),
    [settings.revisionIntervals]
  );
  const activeRules: RevisionRuleConfig = useMemo(
    () => settings.revisionRules || DEFAULT_REVISION_RULES,
    [settings.revisionRules]
  );
  const [intervalsInput, setIntervalsInput] = useState(activeIntervals.join(', '));
  useEffect(() => {
    setIntervalsInput(activeIntervals.join(', '));
  }, [activeIntervals]);

  // Formula Revision Mode state
  const [formulaSubject, setFormulaSubject] = useState<SubjectId | 'all'>('all');
  const [onlyNeedsRevision, setOnlyNeedsRevision] = useState(true);
  const [revealedFormulaIds, setRevealedFormulaIds] = useState<Set<string>>(new Set());

  // Difficult Questions Queue state
  const [questionSubject, setQuestionSubject] = useState<SubjectId | 'all'>('all');
  const [revealedQuestionIds, setRevealedQuestionIds] = useState<Set<string>>(new Set());

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );
  const topicMap = useMemo(
    () => new Map(topics.map((t) => [t.id, t])),
    [topics]
  );

  const subjectScopedRevisions = useMemo(
    () =>
      subjectFilter === 'all'
        ? revisions
        : revisions.filter((r) => r.subjectId === subjectFilter),
    [revisions, subjectFilter]
  );

  const categorized = useMemo(() => {
    const overdue: RevisionItem[] = [];
    const today: RevisionItem[] = [];
    const upcoming: RevisionItem[] = [];
    const completed: RevisionItem[] = [];

    for (const r of subjectScopedRevisions) {
      if (r.status === 'completed') {
        completed.push(r);
      } else if (r.scheduledDateKey < todayKey) {
        overdue.push(r);
      } else if (r.scheduledDateKey === todayKey) {
        today.push(r);
      } else {
        upcoming.push(r);
      }
    }

    return {
      overdue: overdue.sort((a, b) => a.scheduledDateKey.localeCompare(b.scheduledDateKey)),
      today: today.sort((a, b) => a.revisionNumber - b.revisionNumber),
      upcoming: upcoming.sort((a, b) => a.scheduledDateKey.localeCompare(b.scheduledDateKey)),
      completed: completed.sort((a, b) =>
        (b.completedAt || b.updatedAt).localeCompare(a.completedAt || a.updatedAt)
      ),
      all: [
        ...overdue,
        ...today,
        ...upcoming,
        ...completed.sort((a, b) =>
          (b.completedAt || b.updatedAt).localeCompare(a.completedAt || a.updatedAt)
        ),
      ],
    };
  }, [subjectScopedRevisions, todayKey]);

  const visibleList = useMemo(() => {
    switch (filter) {
      case 'today':
        return categorized.today;
      case 'upcoming':
        return categorized.upcoming;
      case 'overdue':
        return categorized.overdue;
      case 'completed':
        return categorized.completed;
      case 'all':
      default:
        return categorized.all;
    }
  }, [categorized, filter]);

  const completedHistoryByScope = useMemo(() => {
    const map = new Map<string, RevisionItem[]>();
    for (const r of revisions) {
      if (r.status !== 'completed') continue;
      const scopeKey = `${r.chapterId}::${r.topicId || ''}`;
      const list = map.get(scopeKey) || [];
      list.push(r);
      map.set(scopeKey, list);
    }
    for (const [k, list] of map.entries()) {
      map.set(
        k,
        list.sort((a, b) =>
          (b.completedDateKey || b.scheduledDateKey).localeCompare(
            a.completedDateKey || a.scheduledDateKey
          )
        )
      );
    }
    return map;
  }, [revisions]);

  const handleSaveIntervals = async (raw: string) => {
    const parsed = raw
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 365);
    if (parsed.length === 0) return;
    const uniqueSorted = Array.from(new Set(parsed)).sort((a, b) => a - b);
    await updateSettings({ revisionIntervals: uniqueSorted });
  };

  const handleUpdateRules = async (patch: Partial<RevisionRuleConfig>) => {
    await updateSettings({
      revisionRules: {
        ...activeRules,
        ...patch,
      },
    });
  };

  const formulaQueue = useMemo(() => {
    return formulas.filter((f) => {
      if (f.archived) return false;
      if (formulaSubject !== 'all' && f.subjectId !== formulaSubject) return false;
      if (onlyNeedsRevision && !f.needsRevision) return false;
      return true;
    });
  }, [formulaSubject, formulas, onlyNeedsRevision]);

  const difficultQueue = useMemo(() => {
    return questions.filter((q) => {
      if (q.archived) return false;
      if (questionSubject !== 'all' && q.subjectId !== questionSubject) return false;
      return q.markedForRevision || !q.solved;
    });
  }, [questionSubject, questions]);

  const handleEnableNotifications = async () => {
    const res = await requestRevisionNotificationPermission();
    setPermState(res);
    if (res === 'granted') {
      await updateSettings({ notificationsEnabled: true });
      addToast({
        title: 'Local revision reminders enabled',
        description: 'Browser notifications will alert you while ORCA is open.',
        tone: 'success',
      });
    } else if (res === 'denied') {
      await updateSettings({ notificationsEnabled: false });
      addToast({
        title: 'Browser notification permission denied',
        description: 'Reminders remain visible inside your Dashboard, Notification Center, and Revisions view.',
        tone: 'warning',
      });
    } else {
      addToast({
        title: 'Browser notifications unavailable',
        description: 'In-app revision reminders remain active.',
        tone: 'info',
      });
    }
  };

  const toggleRevealFormula = (id: string) => {
    setRevealedFormulaIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleRevealQuestion = (id: string) => {
    setRevealedQuestionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Adaptive Revision Engine
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Spaced chapter revisions adjusted by recall difficulty, plus dedicated Formula Revision Mode and Difficult Question practice queue.
          </p>
        </div>

        <button
          type="button"
          onClick={handleEnableNotifications}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap self-start sm:self-auto ${
            permState === 'granted' && settings.notificationsEnabled
              ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
              : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E]'
          }`}
        >
          {permState === 'granted' && settings.notificationsEnabled ? (
            <>
              <Bell className="w-4 h-4" />
              Local Reminders Active
            </>
          ) : permState === 'denied' ? (
            <>
              <BellOff className="w-4 h-4 text-amber-400" />
              Permission Denied (Using In-App)
            </>
          ) : (
            <>
              <Bell className="w-4 h-4 text-[#22C55E]" />
              Enable Browser Reminders
            </>
          )}
        </button>
      </div>

      {/* Top Mode Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#101B2A] border border-slate-200 dark:border-[#1E3148] w-fit max-w-full">
        {(
          [
            {
              id: 'spaced',
              label: `Chapter Revisions (${categorized.overdue.length + categorized.today.length} due)`,
              icon: RotateCw,
            },
            {
              id: 'formulas',
              label: `Formula Revision (${formulas.filter((f) => !f.archived && f.needsRevision).length})`,
              icon: FlaskConical,
            },
            {
              id: 'difficult_questions',
              label: `Difficult Question Queue (${questions.filter((q) => !q.archived && (q.markedForRevision || !q.solved)).length})`,
              icon: HelpCircle,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMainTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                mainTab === tab.id
                  ? 'bg-white dark:bg-[#142337] text-[#22C55E] shadow-sm'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {mainTab === 'spaced' && (
        <>
          {/* 5 Revision Categories Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {(
              [
                {
                  id: 'today' as RevisionFilter,
                  label: "Today's Revisions",
                  count: categorized.today.length,
                  accent: 'text-[#22C55E]',
                },
                {
                  id: 'upcoming' as RevisionFilter,
                  label: 'Upcoming Revisions',
                  count: categorized.upcoming.length,
                  accent: 'text-sky-400',
                },
                {
                  id: 'overdue' as RevisionFilter,
                  label: 'Overdue Revisions',
                  count: categorized.overdue.length,
                  accent: 'text-rose-500',
                },
                {
                  id: 'completed' as RevisionFilter,
                  label: 'Completed Revisions',
                  count: categorized.completed.length,
                  accent: 'text-emerald-400',
                },
                {
                  id: 'all' as RevisionFilter,
                  label: 'All Revisions',
                  count: categorized.all.length,
                  accent: 'text-slate-900 dark:text-[#F1F5F9]',
                },
              ]
            ).map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => setFilter(card.id)}
                className={`text-left rounded-xl border p-4 transition-colors ${
                  filter === card.id
                    ? 'border-[#22C55E] bg-[#22C55E]/[0.06] dark:bg-[#142337]'
                    : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] hover:border-[#22C55E]/50'
                }`}
              >
                <span className="text-xs text-slate-500 dark:text-[#94A3B8]">{card.label}</span>
                <p className={`mt-1 text-2xl font-bold tabular-nums ${card.accent}`}>
                  {card.count}
                </p>
              </button>
            ))}
          </div>

          {/* Filter Bar + Subject Filter + Configurable Rules Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#101B2A] border border-slate-200 dark:border-[#1E3148] max-w-full overflow-x-auto">
              {(
                [
                  { id: 'today', label: `Today (${categorized.today.length})` },
                  { id: 'upcoming', label: `Upcoming (${categorized.upcoming.length})` },
                  { id: 'overdue', label: `Overdue (${categorized.overdue.length})` },
                  { id: 'completed', label: `Completed (${categorized.completed.length})` },
                  { id: 'all', label: `All (${categorized.all.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-white dark:bg-[#142337] text-[#22C55E] shadow-sm'
                      : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter revisions by subject"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value as SubjectId | 'all')}
                className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] px-3 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
              >
                <option value="all">All Subjects</option>
                {HSC_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.englishName}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowRulesConfig((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  showRulesConfig
                    ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                    : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Revision Rules
              </button>
            </div>
          </div>

          {/* Collapsible Configurable Rule-Based Revision Engine */}
          {showRulesConfig && (
            <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    Configurable Spaced Repetition Rules (Deterministic)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                    Default schedule triggers at +1, +3, +7, and +30 days after topic or chapter completion. All rule edits auto-save immediately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setIntervalsInput('1, 3, 7, 30');
                    await updateSettings({
                      revisionIntervals: [1, 3, 7, 30],
                      revisionRules: DEFAULT_REVISION_RULES,
                    });
                    addToast({ title: 'Reset revision rules to defaults (+1, +3, +7, +30)', tone: 'info' });
                  }}
                  className="text-xs text-[#22C55E] hover:underline"
                >
                  Reset Defaults
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1">
                    Default Intervals (days, comma-separated)
                  </label>
                  <input
                    type="text"
                    value={intervalsInput}
                    onChange={(e) => setIntervalsInput(e.target.value)}
                    onBlur={() => void handleSaveIntervals(intervalsInput)}
                    placeholder="1, 3, 7, 30"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1">
                    Easy Multiplier / Min Days
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step={0.5}
                      min={1}
                      max={5}
                      value={activeRules.easyMultiplier}
                      onChange={(e) =>
                        void handleUpdateRules({ easyMultiplier: Number(e.target.value) || 2 })
                      }
                      className="w-16 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] tabular-nums"
                    />
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={activeRules.easyMinDays}
                      onChange={(e) =>
                        void handleUpdateRules({ easyMinDays: Number(e.target.value) || 7 })
                      }
                      className="w-16 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1">
                    Partial Multiplier / Min Days
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step={0.25}
                      min={0.5}
                      max={3}
                      value={activeRules.partialMultiplier}
                      onChange={(e) =>
                        void handleUpdateRules({ partialMultiplier: Number(e.target.value) || 1 })
                      }
                      className="w-16 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] tabular-nums"
                    />
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={activeRules.partialMinDays}
                      onChange={(e) =>
                        void handleUpdateRules({ partialMinDays: Number(e.target.value) || 3 })
                      }
                      className="w-16 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1">
                    Difficult Fixed Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    value={activeRules.difficultDays}
                    onChange={(e) =>
                      void handleUpdateRules({ difficultDays: Number(e.target.value) || 1 })
                    }
                    className="w-20 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {visibleList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-10 text-center">
              <RotateCw className="w-8 h-8 mx-auto text-slate-400" />
              <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                No Revisions in This View
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto">
                Complete any topic or chapter to automatically generate its +1, +3, +7, +30 day spaced revision schedule.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleList.map((rev) => {
                const chapter = chapterMap.get(rev.chapterId);
                const topic = rev.topicId ? topicMap.get(rev.topicId) : undefined;
                const subject = SUBJECT_MAP[rev.subjectId];
                const paper = subject?.papers.find((p) => p.key === rev.paperKey);
                const isOverdue = rev.status === 'pending' && rev.scheduledDateKey < todayKey;
                const isToday = rev.status === 'pending' && rev.scheduledDateKey === todayKey;
                const isRescheduling = rescheduleTarget === rev.id;
                const isRatingOpen = ratingTargetId === rev.id;

                const originalCompletedDateKey =
                  rev.sourceCompletedDateKey ||
                  (topic?.completedAt
                    ? getDhakaDateKey(topic.completedAt)
                    : chapter?.completedAt
                      ? getDhakaDateKey(chapter.completedAt)
                      : getDhakaDateKey(rev.createdAt));

                const nextSameScopePending = revisions
                  .filter(
                    (other) =>
                      other.id !== rev.id &&
                      other.status === 'pending' &&
                      other.chapterId === rev.chapterId &&
                      (other.topicId || null) === (rev.topicId || null) &&
                      other.scheduledDateKey >= rev.scheduledDateKey
                  )
                  .sort((a, b) => a.scheduledDateKey.localeCompare(b.scheduledDateKey))[0];

                const reviewNotes = isRatingOpen
                  ? notes.filter(
                      (n) =>
                        !n.archived &&
                        n.chapterId === rev.chapterId &&
                        (!rev.topicId || n.topicId === rev.topicId || !n.topicId)
                    )
                  : [];
                const reviewFormulas = isRatingOpen
                  ? formulas.filter(
                      (f) =>
                        !f.archived &&
                        f.chapterId === rev.chapterId &&
                        (!rev.topicId || f.topicId === rev.topicId || !f.topicId)
                    )
                  : [];

                const perfLabel = (() => {
                  const p =
                    rev.performanceRating ||
                    (rev.recallRating ? normalizeRecallToPerformance(rev.recallRating) : null);
                  if (!p) return null;
                  return p === 'easy'
                    ? 'Easy to remember'
                    : p === 'partial'
                      ? 'Partially remembered'
                      : 'Difficult to remember';
                })();

                const sourceLabel =
                  rev.sourceType === 'active_recall'
                    ? 'Active Recall Weak Topic'
                    : rev.sourceType === 'mistake'
                      ? 'Mistake Center Weak Topic'
                      : rev.topicId
                        ? 'Topic Auto-Revision'
                        : 'Chapter Auto-Revision';

                const scopeKey = `${rev.chapterId}::${rev.topicId || ''}`;
                const priorCompleted = (completedHistoryByScope.get(scopeKey) || []).find(
                  (c) =>
                    c.id !== rev.id &&
                    (c.revisionNumber < rev.revisionNumber ||
                      (c.completedDateKey || c.scheduledDateKey) < rev.scheduledDateKey)
                );
                const lastRevisionDateKey =
                  priorCompleted?.completedDateKey ||
                  priorCompleted?.scheduledDateKey ||
                  originalCompletedDateKey;

                const nextRevisionDateKey =
                  rev.status === 'pending'
                    ? rev.scheduledDateKey
                    : nextSameScopePending?.scheduledDateKey || null;

                const dayDiff = diffDaysBetweenDateKeys(todayKey, rev.scheduledDateKey);
                const remainingLabel =
                  rev.status === 'completed'
                    ? 'Completed'
                    : dayDiff === 0
                      ? 'Due Today'
                      : dayDiff > 0
                        ? `In ${dayDiff} ${dayDiff === 1 ? 'day' : 'days'}`
                        : `${Math.abs(dayDiff)} ${Math.abs(dayDiff) === 1 ? 'day' : 'days'} overdue`;

                const statusLabel =
                  rev.status === 'completed'
                    ? 'Completed'
                    : isOverdue
                      ? 'Overdue'
                      : isToday
                        ? 'Due Today'
                        : 'Upcoming';

                return (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                          <span className="font-semibold text-slate-800 dark:text-[#F1F5F9]">
                            {subject?.englishName}
                          </span>
                          {subject?.hasTwoPapers && paper && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{paper.label}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            Revision {rev.revisionNumber} of {rev.totalRevisions} ({rev.intervalDays}d)
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[11px] text-slate-400">{sourceLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              rev.status === 'completed'
                                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                : isOverdue
                                  ? 'bg-rose-500/15 text-rose-500'
                                  : isToday
                                    ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                    : 'bg-sky-500/15 text-sky-400'
                            }`}
                          >
                            {statusLabel}
                            {rev.status === 'completed' && perfLabel ? ` · ${perfLabel}` : ''}
                          </span>
                        </div>

                        {topic ? (
                          <div className="space-y-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenTopic
                                  ? onOpenTopic(topic.id)
                                  : chapter && onOpenChapter(chapter.id)
                              }
                              className="text-left text-base font-semibold text-slate-900 dark:text-[#F1F5F9] hover:text-[#22C55E] transition-colors block"
                            >
                              Topic: {topic.title}
                            </button>
                            {chapter && (
                              <button
                                type="button"
                                onClick={() => onOpenChapter(chapter.id)}
                                className="text-xs text-slate-500 dark:text-[#94A3B8] hover:text-[#22C55E] transition-colors text-left"
                              >
                                Chapter: {chapter.title}
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => chapter && onOpenChapter(chapter.id)}
                            className="text-left text-base font-semibold text-slate-900 dark:text-[#F1F5F9] hover:text-[#22C55E] transition-colors block"
                          >
                            Chapter: {chapter?.title || 'Deleted Chapter'}
                          </button>
                        )}

                        {rev.reason && (
                          <p className="text-xs text-amber-500 dark:text-amber-400">
                            Trigger: {rev.reason}
                          </p>
                        )}

                        {/* Structured Revision Timing Metadata */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
                          <div className="rounded-lg border border-slate-100 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5">
                            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                              Subject
                            </span>
                            <span className="text-xs font-medium text-slate-800 dark:text-[#F1F5F9] truncate block">
                              {subject?.englishName || rev.subjectId}
                            </span>
                          </div>
                          <div className="rounded-lg border border-slate-100 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5">
                            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                              Chapter
                            </span>
                            <span className="text-xs font-medium text-slate-800 dark:text-[#F1F5F9] truncate block">
                              {chapter?.title || 'Chapter'}
                            </span>
                          </div>
                          <div className="rounded-lg border border-slate-100 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5">
                            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                              Last Revision
                            </span>
                            <span className="text-xs font-medium font-mono-tabular text-slate-800 dark:text-[#F1F5F9] block">
                              {formatDateKeyReadable(lastRevisionDateKey)}
                            </span>
                          </div>
                          <div className="rounded-lg border border-slate-100 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5">
                            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                              Next Revision
                            </span>
                            <span className="text-xs font-medium font-mono-tabular text-sky-400 block">
                              {nextRevisionDateKey ? formatDateKeyReadable(nextRevisionDateKey) : 'Cycle Complete'}
                            </span>
                          </div>
                          <div className="rounded-lg border border-slate-100 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5">
                            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                              Remaining
                            </span>
                            <span
                              className={`text-xs font-semibold font-mono-tabular block ${
                                rev.status === 'completed'
                                  ? 'text-[#22C55E]'
                                  : isOverdue
                                    ? 'text-rose-500'
                                    : isToday
                                      ? 'text-[#22C55E]'
                                      : 'text-sky-400'
                              }`}
                            >
                              {remainingLabel}
                            </span>
                          </div>
                          <div className="rounded-lg border border-slate-100 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5">
                            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                              Status
                            </span>
                            <span
                              className={`text-xs font-semibold block ${
                                rev.status === 'completed'
                                  ? 'text-[#22C55E]'
                                  : isOverdue
                                    ? 'text-rose-500'
                                    : isToday
                                      ? 'text-[#22C55E]'
                                      : 'text-sky-400'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                        </div>

                        {rev.status === 'completed' && rev.completedAt && (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <BookOpen className="w-3.5 h-3.5" />
                              Originally Completed: {formatDateKeyReadable(originalCompletedDateKey)}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#22C55E] tabular-nums">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Reviewed: {formatIsoShort(rev.completedAt)}
                            </span>
                          </div>
                        )}
                      </div>

                      {rev.status === 'pending' && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                          {isRescheduling ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="date"
                                value={rescheduleDate}
                                onChange={async (e) => {
                                  const v = e.target.value;
                                  setRescheduleDate(v);
                                  if (v) {
                                    await rescheduleRevision(rev.id, v);
                                  }
                                }}
                                className="rounded-lg border border-[#22C55E] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                              />
                              <button
                                type="button"
                                onClick={() => setRescheduleTarget(null)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] text-[#080D14]"
                              >
                                Done
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setRatingTargetId((cur) => (cur === rev.id ? null : rev.id))
                                }
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {isRatingOpen ? 'Close Review' : 'Review & Complete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => postponeRevision(rev.id, 1)}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors whitespace-nowrap"
                              >
                                <Clock className="w-3.5 h-3.5" />
                                Postpone +1d
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRescheduleTarget(rev.id);
                                  setRescheduleDate(rev.scheduledDateKey);
                                }}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors whitespace-nowrap"
                              >
                                Reschedule
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {isRatingOpen && rev.status === 'pending' && (
                      <div className="pt-4 border-t border-slate-100 dark:border-[#1E3148] space-y-4">
                        {/* Review Notes & Formulas inside the Revision Engine */}
                        <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-800 dark:text-[#F1F5F9]">
                              Reference Review Material ({reviewNotes.length} notes · {reviewFormulas.length} formulas)
                            </span>
                            {chapter && (
                              <button
                                type="button"
                                onClick={() =>
                                  topic && onOpenTopic
                                    ? onOpenTopic(topic.id)
                                    : onOpenChapter(chapter.id)
                                }
                                className="text-[11px] font-medium text-[#22C55E] hover:underline"
                              >
                                Open Full Workspace
                              </button>
                            )}
                          </div>

                          {reviewNotes.length === 0 && reviewFormulas.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                              No saved notes or formulas attached to this chapter/topic yet. Recall key concepts from your textbook, then rate your memory below.
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-1">
                              {reviewNotes.map((n) => (
                                <div
                                  key={n.id}
                                  className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] p-2.5 text-xs space-y-1"
                                >
                                  <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                                    {n.title || 'Note'}
                                  </p>
                                  <p className="text-slate-600 dark:text-[#94A3B8] whitespace-pre-wrap line-clamp-4">
                                    {n.content}
                                  </p>
                                </div>
                              ))}
                              {reviewFormulas.map((f) => (
                                <div
                                  key={f.id}
                                  className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] p-2.5 text-xs space-y-1"
                                >
                                  <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                                    {f.title}
                                  </p>
                                  <LatexRenderer content={f.content} />
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                            Select recall difficulty to mark complete & automatically adjust next revision date:
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {(
                              [
                                {
                                  id: 'easy' as RevisionPerformanceRating,
                                  label: 'Easy to remember',
                                  tone: 'border-emerald-500/40 hover:bg-emerald-500/15 hover:text-emerald-400',
                                },
                                {
                                  id: 'partial' as RevisionPerformanceRating,
                                  label: 'Partially remembered',
                                  tone: 'border-amber-500/40 hover:bg-amber-500/15 hover:text-amber-400',
                                },
                                {
                                  id: 'difficult' as RevisionPerformanceRating,
                                  label: 'Difficult to remember',
                                  tone: 'border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-400',
                                },
                              ]
                            ).map((opt) => {
                              const nextD = computeAdaptiveNextRevisionDays(
                                rev.intervalDays,
                                opt.id,
                                activeIntervals,
                                activeRules
                              );
                              const nextK = addDaysToDateKey(todayKey, nextD);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={async () => {
                                    await completeRevision(rev.id, opt.id);
                                    setRatingTargetId(null);
                                  }}
                                  className={`px-3 py-2 rounded-lg text-xs font-medium border bg-slate-50 dark:bg-[#080D14] text-slate-800 dark:text-[#F1F5F9] transition-colors ${opt.tone}`}
                                >
                                  {opt.label}{' '}
                                  <span className="opacity-75 font-mono-tabular">
                                    (+{nextD}d · {nextK.slice(5)})
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {mainTab === 'formulas' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter formulas by subject"
                value={formulaSubject}
                onChange={(e) => setFormulaSubject(e.target.value as SubjectId | 'all')}
                className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
              >
                <option value="all">All Subjects</option>
                {HSC_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.englishName}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setOnlyNeedsRevision((v) => !v)}
                className={`px-3 py-2 rounded-lg text-xs font-medium border ${
                  onlyNeedsRevision
                    ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                    : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-600 dark:text-[#94A3B8]'
                }`}
              >
                {onlyNeedsRevision ? 'Marked Needs Revision Only' : 'Showing All Saved Formulas'}
              </button>
            </div>
            <span className="text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
              {formulaQueue.length} formulas
            </span>
          </div>

          {formulaQueue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-10 text-center">
              <FlaskConical className="w-8 h-8 mx-auto text-slate-400" />
              <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                No Formulas in Revision Queue
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                Add formulas inside any chapter's Formula Bank or toggle "Showing All Saved Formulas" above to practice from memory.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {formulaQueue.map((f) => {
                const ch = chapterMap.get(f.chapterId);
                const topic = f.topicId ? topicMap.get(f.topicId) : undefined;
                const revealed = revealedFormulaIds.has(f.id);
                return (
                  <div
                    key={f.id}
                    className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                          {SUBJECT_MAP[f.subjectId]?.englishName} ·{' '}
                          <button
                            type="button"
                            onClick={() => ch && onOpenChapter(ch.id)}
                            className="hover:text-[#22C55E]"
                          >
                            {ch?.title || 'Chapter'}
                          </button>
                          {topic && (
                            <>
                              {' · '}
                              <button
                                type="button"
                                onClick={() => onOpenTopic?.(topic.id)}
                                className="hover:text-[#22C55E]"
                              >
                                {topic.title}
                              </button>
                            </>
                          )}
                        </p>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] mt-0.5">
                          {f.title}
                        </h3>
                      </div>
                      {f.lastPracticedAt && (
                        <span className="text-[11px] text-[#22C55E]">
                          Practiced {formatIsoShort(f.lastPracticedAt)}
                        </span>
                      )}
                    </div>

                    {revealed ? (
                      <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3 space-y-1.5">
                        <LatexRenderer content={f.content} />
                        {f.explanation && (
                          <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                            {f.explanation}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#1E3148] p-4 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                        Recall the formula from memory, then click Reveal to check.
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleRevealFormula(f.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E]"
                      >
                        {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {revealed ? 'Hide Equation' : 'Reveal Equation'}
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateFormula(f.id, {
                              lastPracticedAt: new Date().toISOString(),
                              needsRevision: false,
                            });
                            addToast({ title: 'Formula marked practiced', tone: 'success' });
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] text-[#080D14]"
                        >
                          Mark Practiced
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {mainTab === 'difficult_questions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              aria-label="Filter difficult questions by subject"
              value={questionSubject}
              onChange={(e) => setQuestionSubject(e.target.value as SubjectId | 'all')}
              className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="all">All Subjects</option>
              {HSC_SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.englishName}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
              {difficultQueue.length} queued for revision
            </span>
          </div>

          {difficultQueue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-10 text-center">
              <HelpCircle className="w-8 h-8 mx-auto text-slate-400" />
              <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Difficult Question Queue Clear
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                Any difficult question marked as unresolved or queued for revision inside chapter workspaces will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {difficultQueue.map((q) => {
                const ch = chapterMap.get(q.chapterId);
                const topic = q.topicId ? topicMap.get(q.topicId) : undefined;
                const revealed = revealedQuestionIds.has(q.id);
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                          {SUBJECT_MAP[q.subjectId]?.englishName} ·{' '}
                          <button
                            type="button"
                            onClick={() => ch && onOpenChapter(ch.id)}
                            className="hover:text-[#22C55E]"
                          >
                            {ch?.title || 'Chapter'}
                          </button>
                          {topic && (
                            <>
                              {' · '}
                              <button
                                type="button"
                                onClick={() => onOpenTopic?.(topic.id)}
                                className="hover:text-[#22C55E]"
                              >
                                {topic.title}
                              </button>
                            </>
                          )}
                          {' · '}
                          <span className={q.solved ? 'text-[#22C55E]' : 'text-amber-400'}>
                            {q.solved ? 'Solved (Revision Check)' : 'Unsolved'}
                          </span>
                        </p>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] mt-0.5">
                          {q.title}
                        </h3>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
                        Attempts logged: {q.difficultyCount || 1}
                      </span>
                    </div>

                    {q.description && (
                      <p className="text-xs text-slate-600 dark:text-[#94A3B8] whitespace-pre-wrap">
                        {q.description}
                      </p>
                    )}

                    {revealed && q.solution && (
                      <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3 text-xs text-slate-700 dark:text-[#F1F5F9] whitespace-pre-wrap">
                        <span className="font-semibold text-[#22C55E] block mb-1">
                          Saved Solution:
                        </span>
                        {q.solution}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {q.solution ? (
                        <button
                          type="button"
                          onClick={() => toggleRevealQuestion(q.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9]"
                        >
                          {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {revealed ? 'Hide Solution' : 'Show Solution'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">No solution saved yet</span>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(q.id, {
                              difficultyCount: (q.difficultyCount || 1) + 1,
                              markedForRevision: true,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-amber-400"
                        >
                          Still Tricky (+1)
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await updateQuestion(q.id, {
                              solved: true,
                              markedForRevision: false,
                            });
                            addToast({ title: 'Marked revised & cleared from queue', tone: 'success' });
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] text-[#080D14]"
                        >
                          Mark Revised
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Honest Local Notification Note */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#101B2A] p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-[#94A3B8]">
        <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          All revision schedules and alerts run locally in your browser using IndexedDB and the Service Worker. Local browser notifications trigger while ORCA is open and notification permission is granted.
        </p>
      </div>
    </div>
  );
};
