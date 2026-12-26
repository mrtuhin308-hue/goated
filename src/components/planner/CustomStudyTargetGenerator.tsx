import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  Edit3,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  Target,
  Trash2,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import {
  loadCustomStudyTargets,
  saveCustomStudyTargets,
} from '../../services/storage';
import { Chapter, CustomStudyTarget, Topic } from '../../types/study';
import {
  computeTargetProgress,
  EXTREME_DAILY_MINUTES,
  formatHoursMinutes,
  generateCustomStudyTarget,
  isTopicCompleted,
  MAX_DAILY_REALISTIC_MINUTES,
  recalculateCustomStudyTarget,
} from '../../utils/targetScheduler';
import { formatDateKeyReadable } from '../../utils/time';

interface CustomStudyTargetGeneratorProps {
  onOpenChapter: (chapterId: string) => void;
}

const DURATION_PRESETS = [7, 15, 30, 50];
const HOUR_PRESETS = [30, 50, 100, 150];

export const CustomStudyTargetGenerator: React.FC<CustomStudyTargetGeneratorProps> = ({
  onOpenChapter,
}) => {
  const {
    chapters,
    topics,
    sessions,
    todayKey,
    updateTopic,
    requestConfirm,
    addToast,
  } = useStudy();

  const [targets, setTargets] = useState<CustomStudyTarget[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeTargetId, setActiveTargetId] = useState<string | null>(null);

  // Builder / Editor modal state
  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [nameInput, setNameInput] = useState('');
  const [durationInput, setDurationInput] = useState('30');
  const [hoursInput, setHoursInput] = useState('100');
  const [minutesInput, setMinutesInput] = useState('0');
  const [selectedTopicIds, setSelectedTopicIds] = useState<Set<string>>(() => new Set());
  const [resetCompletedOnEdit, setResetCompletedOnEdit] = useState(false);
  const [selectorSearch, setSelectorSearch] = useState('');
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Daily schedule accordion state
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});

  // Load saved targets from IndexedDB appState store
  useEffect(() => {
    let mounted = true;
    loadCustomStudyTargets()
      .then((saved) => {
        if (!mounted) return;
        setTargets(saved);
        if (saved.length > 0) {
          setActiveTargetId(saved[0].id);
          // Default-expand today if inside target, else Day 1
          const first = saved[0];
          const todayInTarget = first.days.find((d) => d.dateKey === todayKey);
          const initialKey = todayInTarget ? todayInTarget.dateKey : first.days[0]?.dateKey;
          if (initialKey) setExpandedDays({ [initialKey]: true });
        } else {
          setFormMode('create');
        }
        setLoaded(true);
      })
      .catch(() => {
        if (!mounted) return;
        setLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, [todayKey]);

  const activeTargets = targets;
  const activeTarget = useMemo(
    () => activeTargets.find((t) => t.id === activeTargetId) || activeTargets[0] || null,
    [activeTargets, activeTargetId]
  );

  const activeTopics = useMemo(() => topics.filter((t) => !t.archived), [topics]);
  const topicMap = useMemo(() => new Map(activeTopics.map((t) => [t.id, t])), [activeTopics]);
  const chapterMap = useMemo(() => new Map(chapters.map((c) => [c.id, c])), [chapters]);

  // Build hierarchical Subject -> Chapter[] -> Topic[] catalog
  const catalog = useMemo(() => {
    const q = selectorSearch.trim().toLowerCase();
    return HSC_SUBJECTS.map((subj) => {
      const subjChapters = chapters
        .filter((c) => c.subjectId === subj.id)
        .sort((a, b) => {
          const pA = a.paperKey === 'paper_2' ? 1 : 0;
          const pB = b.paperKey === 'paper_2' ? 1 : 0;
          if (pA !== pB) return pA - pB;
          return (a.order ?? 999) - (b.order ?? 999);
        });

      const chapterEntries = subjChapters
        .map((ch) => {
          const chTopics = activeTopics
            .filter((t) => t.chapterId === ch.id)
            .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

          if (!q) {
            return { chapter: ch, topics: chTopics, allTopicsCount: chTopics.length };
          }
          const subjMatch =
            subj.englishName.toLowerCase().includes(q) ||
            subj.code.toLowerCase().includes(q) ||
            (subj.banglaName && subj.banglaName.toLowerCase().includes(q));
          const chMatch = ch.title.toLowerCase().includes(q);
          const matchedTopics =
            subjMatch || chMatch
              ? chTopics
              : chTopics.filter((t) => t.title.toLowerCase().includes(q));
          return {
            chapter: ch,
            topics: matchedTopics,
            allTopicsCount: chTopics.length,
          };
        })
        .filter((entry) => entry.topics.length > 0);

      const allTopicsInSubj = chapterEntries.flatMap((e) => e.topics);
      return {
        subject: subj,
        chapters: chapterEntries,
        allTopics: allTopicsInSubj,
      };
    }).filter((entry) => entry.chapters.length > 0);
  }, [chapters, activeTopics, selectorSearch]);

  const parsedDurationDays = Math.floor(Number(durationInput) || 0);
  const parsedTotalMinutes =
    Math.max(0, Math.floor(Number(hoursInput) || 0)) * 60 +
    Math.max(0, Math.min(59, Math.floor(Number(minutesInput) || 0)));

  const liveAvgMinutesPerDay =
    parsedDurationDays > 0 && parsedTotalMinutes > 0
      ? parsedTotalMinutes / parsedDurationDays
      : 0;

  const selectedTopicStats = useMemo(() => {
    let total = 0;
    let completed = 0;
    let uncompleted = 0;
    const chapterIds = new Set<string>();
    selectedTopicIds.forEach((tid) => {
      const t = topicMap.get(tid);
      if (!t) return;
      total += 1;
      if (t.chapterId) chapterIds.add(t.chapterId);
      if (isTopicCompleted(t)) completed += 1;
      else uncompleted += 1;
    });
    return { total, chapters: chapterIds.size, completed, uncompleted };
  }, [selectedTopicIds, topicMap]);

  const activeProgress = useMemo(() => {
    if (!activeTarget) return null;
    return computeTargetProgress(activeTarget, activeTopics, sessions, todayKey);
  }, [activeTarget, activeTopics, sessions, todayKey]);

  const persistTargets = async (next: CustomStudyTarget[]) => {
    setTargets(next);
    await saveCustomStudyTargets(next);
  };

  const openCreateForm = () => {
    setFormError(null);
    setNameInput('');
    setDurationInput('30');
    setHoursInput('100');
    setMinutesInput('0');
    setSelectedTopicIds(new Set());
    setResetCompletedOnEdit(false);
    setSelectorSearch('');
    setFormMode('create');
  };

  const openEditForm = (target: CustomStudyTarget) => {
    setFormError(null);
    setNameInput(target.name);
    setDurationInput(String(target.durationDays));
    setHoursInput(String(Math.floor(target.totalTargetMinutes / 60)));
    setMinutesInput(String(target.totalTargetMinutes % 60));
    setSelectedTopicIds(new Set(target.selectedTopicIds));
    setResetCompletedOnEdit(false);
    setSelectorSearch('');
    // Expand subjects that currently have selected topics
    const subjExpand: Record<string, boolean> = {};
    target.selectedSubjectIds.forEach((sid) => {
      subjExpand[sid] = true;
    });
    setExpandedSubjects(subjExpand);
    setFormMode('edit');
  };

  const toggleTopicSelection = (topicId: string) => {
    setSelectedTopicIds((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) next.delete(topicId);
      else next.add(topicId);
      return next;
    });
  };

  const toggleChapterSelection = (chTopics: Topic[]) => {
    const ids = chTopics.map((t) => t.id);
    if (ids.length === 0) return;
    setSelectedTopicIds((prev) => {
      const next = new Set(prev);
      const allSelected = ids.every((id) => next.has(id));
      if (allSelected) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleSubjectSelection = (subjTopics: Topic[]) => {
    const ids = subjTopics.map((t) => t.id);
    if (ids.length === 0) return;
    setSelectedTopicIds((prev) => {
      const next = new Set(prev);
      const allSelected = ids.every((id) => next.has(id));
      if (allSelected) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleSelectAllVisible = () => {
    setSelectedTopicIds((prev) => {
      const next = new Set(prev);
      catalog.forEach((s) => s.allTopics.forEach((t) => next.add(t.id)));
      return next;
    });
  };

  const handleClearAllSelection = () => {
    setSelectedTopicIds(new Set());
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const idsArray = Array.from(selectedTopicIds);

    if (formMode === 'edit' && activeTarget) {
      const result = recalculateCustomStudyTarget(
        activeTarget,
        {
          name: nameInput,
          durationDays: parsedDurationDays,
          totalTargetMinutes: parsedTotalMinutes,
          selectedTopicIds: idsArray,
          resetCompleted: resetCompletedOnEdit,
        },
        chapters,
        activeTopics,
        todayKey
      );
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      const nextList = targets.map((t) => (t.id === activeTarget.id ? result.target : t));
      await persistTargets(nextList);
      setActiveTargetId(result.target.id);
      const firstOpenDay =
        result.target.days.find((d) => d.dateKey >= todayKey)?.dateKey ||
        result.target.days[0]?.dateKey;
      if (firstOpenDay) setExpandedDays({ [firstOpenDay]: true });
      setFormMode('closed');
      addToast({
        title: 'Study target recalculated',
        description: `Redistributed unfinished topics across ${result.target.durationDays} days while preserving completed progress.`,
        tone: 'success',
      });
      return;
    }

    const result = generateCustomStudyTarget({
      name: nameInput,
      durationDays: parsedDurationDays,
      totalTargetMinutes: parsedTotalMinutes,
      startDateKey: todayKey,
      selectedTopicIds: idsArray,
      chapters,
      topics: activeTopics,
    });
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    const nextList = [result.target, ...targets];
    await persistTargets(nextList);
    setActiveTargetId(result.target.id);
    const firstDayKey = result.target.days[0]?.dateKey;
    if (firstDayKey) setExpandedDays({ [firstDayKey]: true });
    setFormMode('closed');
    addToast({
      title: 'Custom study target generated',
      description: `${result.target.durationDays} days · ${formatHoursMinutes(result.target.totalTargetMinutes)} total (${formatHoursMinutes(result.target.totalTargetMinutes / result.target.durationDays)}/day avg).`,
      tone: 'success',
    });
  };

  const handleDeleteTarget = (target: CustomStudyTarget) => {
    requestConfirm({
      title: 'Delete study target?',
      message: `Remove "${target.name}" from your custom targets? Your chapter and topic completion records will not be affected.`,
      confirmLabel: 'Delete Target',
      destructive: true,
      onConfirm: async () => {
        const nextList = targets.filter((t) => t.id !== target.id);
        await persistTargets(nextList);
        if (activeTargetId === target.id) {
          setActiveTargetId(nextList[0]?.id || null);
          if (nextList.length === 0) setFormMode('create');
        }
        addToast({ title: 'Study target removed', tone: 'info' });
      },
    });
  };

  const handleToggleTopicDone = async (topicId: string) => {
    const live = topicMap.get(topicId);
    if (!live) return;
    const currentlyDone = isTopicCompleted(live);
    await updateTopic(topicId, {
      completed: !currentlyDone,
      status: !currentlyDone ? 'completed' : 'not_started',
    });
  };

  const handleExpandCollapseAllDays = () => {
    if (!activeTarget) return;
    const allOpen = activeTarget.days.every((d) => expandedDays[d.dateKey]);
    if (allOpen) {
      setExpandedDays({});
    } else {
      const next: Record<string, boolean> = {};
      activeTarget.days.forEach((d) => {
        next[d.dateKey] = true;
      });
      setExpandedDays(next);
    }
  };

  if (!loaded) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-8 text-center text-sm text-slate-500 dark:text-[#94A3B8]">
        Loading custom study targets…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Switcher Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#22C55E] mr-1">
            <Target className="w-4 h-4" />
            Study Targets
          </div>
          {activeTargets.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {activeTargets.map((t) => {
                const isActive = activeTarget?.id === t.id && formMode !== 'create';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTargetId(t.id);
                      setFormMode('closed');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors truncate max-w-[220px] ${
                      isActive
                        ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
                        : 'border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E]/60'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
              No saved targets yet — build your first custom schedule below.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTarget && formMode === 'closed' && (
            <>
              <button
                type="button"
                onClick={() => openEditForm(activeTarget)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit & Recalculate
              </button>
              <button
                type="button"
                onClick={() => handleDeleteTarget(activeTarget)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1E3148] text-slate-400 hover:text-[#EF4444] hover:border-[#EF4444]/40 transition-colors"
                aria-label="Delete active study target"
                title="Delete target"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => (formMode === 'create' ? setFormMode('closed') : openCreateForm())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New Target
          </button>
        </div>
      </div>

      {/* Create / Edit Target Builder */}
      {formMode !== 'closed' && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-xl border border-[#22C55E]/40 bg-white dark:bg-[#142337] p-5 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-[#F1F5F9]">
                {formMode === 'edit'
                  ? 'Edit & Recalculate Study Target'
                  : 'Custom Study Target Generator'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Pick any duration, total study hours, and exact subjects, chapters, or topics from your HSC catalog.
              </p>
            </div>
            {activeTargets.length > 0 && (
              <button
                type="button"
                onClick={() => setFormMode('closed')}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-[#F1F5F9]"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Target Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="cst-name-input"
                className="block text-xs font-medium text-slate-700 dark:text-[#F1F5F9]"
              >
                Target Name
              </label>
              <input
                id="cst-name-input"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g., Physics & Math Final Sprint"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            {/* Duration Days */}
            <div className="space-y-1.5">
              <label
                htmlFor="cst-days-input"
                className="block text-xs font-medium text-slate-700 dark:text-[#F1F5F9]"
              >
                Target Duration (Days)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="cst-days-input"
                  type="number"
                  min={1}
                  max={365}
                  value={durationInput}
                  onChange={(e) => setDurationInput(e.target.value)}
                  className="w-24 px-3 py-2 rounded-lg text-sm font-mono-tabular bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
                />
                <div className="flex flex-wrap gap-1">
                  {DURATION_PRESETS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDurationInput(String(d))}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors ${
                        parsedDurationDays === d
                          ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
                          : 'border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]/60'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Total Study Hours + Minutes */}
            <div className="space-y-1.5">
              <label
                htmlFor="cst-hours-input"
                className="block text-xs font-medium text-slate-700 dark:text-[#F1F5F9]"
              >
                Total Study Target (Hours & Minutes)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1">
                  <input
                    id="cst-hours-input"
                    type="number"
                    min={0}
                    max={5000}
                    value={hoursInput}
                    onChange={(e) => setHoursInput(e.target.value)}
                    className="w-20 px-2.5 py-2 rounded-lg text-sm font-mono-tabular bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
                  />
                  <span className="text-xs text-slate-500">h</span>
                </div>
                <div className="inline-flex items-center gap-1">
                  <input
                    id="cst-minutes-input"
                    type="number"
                    min={0}
                    max={59}
                    value={minutesInput}
                    onChange={(e) => setMinutesInput(e.target.value)}
                    className="w-16 px-2.5 py-2 rounded-lg text-sm font-mono-tabular bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
                  />
                  <span className="text-xs text-slate-500">m</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {HOUR_PRESETS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => {
                        setHoursInput(String(h));
                        setMinutesInput('0');
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                        parsedTotalMinutes === h * 60
                          ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
                          : 'border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]/60'
                      }`}
                    >
                      {h}h
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Live Daily Average & Workload Advisory */}
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700 dark:text-[#F1F5F9]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#22C55E]" />
                Daily Average:{' '}
                <strong className="font-mono-tabular text-[#22C55E]">
                  {liveAvgMinutesPerDay > 0
                    ? `${formatHoursMinutes(liveAvgMinutesPerDay)} / day`
                    : '—'}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums text-slate-600 dark:text-[#94A3B8]">
                Selected:{' '}
                <strong className="text-slate-900 dark:text-[#F1F5F9]">
                  {selectedTopicStats.chapters}
                </strong>{' '}
                {selectedTopicStats.chapters === 1 ? 'chapter' : 'chapters'} ·{' '}
                <strong className="text-slate-900 dark:text-[#F1F5F9]">
                  {selectedTopicStats.total}
                </strong>{' '}
                {selectedTopicStats.total === 1 ? 'topic' : 'topics'}
                {selectedTopicStats.completed > 0 && (
                  <span>
                    ({selectedTopicStats.uncompleted} remaining · {selectedTopicStats.completed} completed)
                  </span>
                )}
              </span>
            </div>

            {liveAvgMinutesPerDay > MAX_DAILY_REALISTIC_MINUTES && (
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  liveAvgMinutesPerDay > EXTREME_DAILY_MINUTES
                    ? 'text-[#EF4444]'
                    : 'text-[#F59E0B]'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {liveAvgMinutesPerDay > EXTREME_DAILY_MINUTES
                  ? 'Very intense daily load — consider extending days or lowering total hours.'
                  : 'Heavy daily workload (over 10h/day) — plan breaks carefully.'}
              </span>
            )}
          </div>

          {/* Hierarchical Subject -> Chapter -> Topic Selector */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-[#F1F5F9]">
                Select Subjects, Chapters & Individual Topics
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={selectorSearch}
                    onChange={(e) => setSelectorSearch(e.target.value)}
                    placeholder="Filter subject, chapter, topic..."
                    className="pl-8 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E] w-56"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSelectAllVisible}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={handleClearAllSelection}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-[#1E3148] text-slate-500 dark:text-[#94A3B8] hover:border-[#EF4444]/50 hover:text-[#EF4444] transition-colors"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="max-h-96 overflow-y-auto rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] divide-y divide-slate-200 dark:divide-[#1E3148]">
              {catalog.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                  No chapters or topics match "{selectorSearch}".
                </div>
              ) : (
                catalog.map(({ subject, chapters: subjChapters, allTopics }) => {
                  const selectedInSubj = allTopics.filter((t) => selectedTopicIds.has(t.id)).length;
                  const allSubjSelected = allTopics.length > 0 && selectedInSubj === allTopics.length;
                  const someSubjSelected = selectedInSubj > 0 && !allSubjSelected;
                  const isSubjExpanded = Boolean(selectorSearch.trim() || expandedSubjects[subject.id]);

                  return (
                    <div key={subject.id}>
                      <div className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-white/60 dark:hover:bg-[#101B2A]/60 transition-colors">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSubjects((prev) => ({
                                ...prev,
                                [subject.id]: !prev[subject.id],
                              }))
                            }
                            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                            aria-label={`Toggle ${subject.englishName}`}
                          >
                            {isSubjExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                          <input
                            type="checkbox"
                            checked={allSubjSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = someSubjSelected;
                            }}
                            onChange={() => toggleSubjectSelection(allTopics)}
                            className="accent-[#22C55E] w-4 h-4 cursor-pointer shrink-0"
                            aria-label={`Select all topics in ${subject.englishName}`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSubjects((prev) => ({
                                ...prev,
                                [subject.id]: !prev[subject.id],
                              }))
                            }
                            className="text-left min-w-0 flex-1"
                          >
                            <span className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9]">
                              {subject.englishName}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] ml-2">
                              {subjChapters.length} chapters
                            </span>
                          </button>
                        </div>
                        <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-[#94A3B8] shrink-0">
                          {selectedInSubj}/{allTopics.length}
                        </span>
                      </div>

                      {isSubjExpanded && (
                        <div className="pl-7 pr-2 pb-2 space-y-1">
                          {subjChapters.map(({ chapter, topics: chTopics }) => {
                            const selectedInCh = chTopics.filter((t) => selectedTopicIds.has(t.id)).length;
                            const allChSelected = chTopics.length > 0 && selectedInCh === chTopics.length;
                            const someChSelected = selectedInCh > 0 && !allChSelected;
                            const isChExpanded = Boolean(selectorSearch.trim() || expandedChapters[chapter.id]);
                            const paperLabel = subject.papers.find((p) => p.key === chapter.paperKey)?.label || chapter.paperKey;

                            return (
                              <div
                                key={chapter.id}
                                className="rounded-lg border border-slate-200/80 dark:border-[#1E3148]/80 bg-white dark:bg-[#142337]/70"
                              >
                                <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedChapters((prev) => ({
                                          ...prev,
                                          [chapter.id]: !prev[chapter.id],
                                        }))
                                      }
                                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                                      aria-label={`Toggle ${chapter.title}`}
                                    >
                                      {isChExpanded ? (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <input
                                      type="checkbox"
                                      checked={allChSelected}
                                      ref={(el) => {
                                        if (el) el.indeterminate = someChSelected;
                                      }}
                                      onChange={() => toggleChapterSelection(chTopics)}
                                      className="accent-[#22C55E] w-3.5 h-3.5 cursor-pointer shrink-0"
                                      aria-label={`Select all topics in ${chapter.title}`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedChapters((prev) => ({
                                          ...prev,
                                          [chapter.id]: !prev[chapter.id],
                                        }))
                                      }
                                      className="text-left min-w-0 flex-1 flex items-center gap-1.5"
                                    >
                                      <span className="text-[10px] font-medium text-slate-500 dark:text-[#94A3B8] shrink-0">
                                        {paperLabel}
                                      </span>
                                      <span className="text-xs font-medium text-slate-800 dark:text-[#F1F5F9] truncate">
                                        {chapter.title}
                                      </span>
                                    </button>
                                  </div>
                                  <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-[#94A3B8] shrink-0">
                                    {selectedInCh}/{chTopics.length}
                                  </span>
                                </div>

                                {isChExpanded && (
                                  <div className="pl-9 pr-3 pb-2 space-y-1 border-t border-slate-100 dark:border-[#1E3148]/60 pt-1.5">
                                    {chTopics.map((topic) => {
                                      const checked = selectedTopicIds.has(topic.id);
                                      const done = isTopicCompleted(topic);
                                      return (
                                        <label
                                          key={topic.id}
                                          className="flex items-center justify-between gap-2 py-1 text-xs cursor-pointer hover:text-[#22C55E] transition-colors"
                                        >
                                          <span className="flex items-center gap-2 min-w-0">
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={() => toggleTopicSelection(topic.id)}
                                              className="accent-[#22C55E] w-3.5 h-3.5 shrink-0"
                                            />
                                            <span
                                              className={`truncate ${
                                                done
                                                  ? 'text-slate-400 dark:text-[#64748B] line-through'
                                                  : 'text-slate-700 dark:text-[#F1F5F9]'
                                              }`}
                                            >
                                              {topic.title}
                                            </span>
                                          </span>
                                          {done && (
                                            <span className="text-[10px] font-medium text-[#22C55E] shrink-0">
                                              Done
                                            </span>
                                          )}
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {formMode === 'edit' && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-[#94A3B8] cursor-pointer">
              <input
                type="checkbox"
                checked={resetCompletedOnEdit}
                onChange={(e) => setResetCompletedOnEdit(e.target.checked)}
                className="accent-[#22C55E] w-3.5 h-3.5"
              />
              Reset already-completed topics back into the schedule (unchecked preserves completed topics safely)
            </label>
          )}

          {formError && (
            <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            {activeTargets.length > 0 && (
              <button
                type="button"
                onClick={() => setFormMode('closed')}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors"
            >
              {formMode === 'edit' ? (
                <>
                  <RefreshCw className="w-4 h-4" />
                  Recalculate Target Schedule
                </>
              ) : (
                <>
                  <Target className="w-4 h-4" />
                  Generate Study Target
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Active Target Progress Dashboard & Daily Schedule */}
      {activeTarget && activeProgress && formMode === 'closed' && (
        <div className="space-y-5">
          {/* Progress Summary Card */}
          <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-[#F1F5F9]">
                  {activeTarget.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
                  {formatDateKeyReadable(activeTarget.startDateKey)} →{' '}
                  {formatDateKeyReadable(activeTarget.endDateKey)} · {activeTarget.durationDays} days ·{' '}
                  {formatHoursMinutes(activeProgress.dailyAverageMinutes)}/day average
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-[#98A6A2]">Duration:</span>
                {[7, 30, 50].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={async () => {
                      const result = recalculateCustomStudyTarget(
                        activeTarget,
                        {
                          name: activeTarget.name,
                          durationDays: d,
                          totalTargetMinutes: activeTarget.totalTargetMinutes,
                          selectedTopicIds: activeTarget.selectedTopicIds,
                          resetCompleted: false,
                        },
                        chapters,
                        activeTopics,
                        todayKey
                      );
                      if (!result.ok) {
                        addToast({ title: result.error, tone: 'error' });
                        return;
                      }
                      await persistTargets(
                        targets.map((t) => (t.id === activeTarget.id ? result.target : t))
                      );
                      addToast({
                        title: `Workload redistributed across ${d} days`,
                        tone: 'success',
                      });
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      activeTarget.durationDays === d
                        ? 'bg-[#B4D580] text-[#000000]'
                        : 'border border-[#22302B] bg-[#0D1311] text-[#D8E2DE] hover:border-[#B4D580]/50'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => openEditForm(activeTarget)}
                  className="rounded-full border border-[#22302B] bg-[#0D1311] px-3 py-1 text-[11px] font-semibold text-[#B4D580] hover:border-[#B4D580]/60"
                >
                  Custom
                </button>
                <span className="text-xs font-mono-tabular font-semibold text-[#B4D580]">
                  {activeProgress.completionPct}% Topics Done
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Topics Progress</p>
                <p className="text-base font-bold font-mono-tabular text-slate-900 dark:text-[#F1F5F9] mt-0.5">
                  {activeProgress.completedTopics}/{activeProgress.totalSelectedTopics}
                </p>
                <p className="text-[11px] text-[#22C55E] tabular-nums">
                  {activeProgress.remainingTopics} remaining
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Total Target Time</p>
                <p className="text-base font-bold font-mono-tabular text-slate-900 dark:text-[#F1F5F9] mt-0.5">
                  {formatHoursMinutes(activeProgress.targetMinutes)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                  {formatHoursMinutes(activeProgress.dailyAverageMinutes)}/day avg
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Recorded Study</p>
                <p className="text-base font-bold font-mono-tabular text-[#22C55E] mt-0.5">
                  {formatHoursMinutes(activeProgress.recordedMinutes)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                  {activeProgress.studyTimePct}% of hour goal
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Remaining Hours</p>
                <p className="text-base font-bold font-mono-tabular text-slate-900 dark:text-[#F1F5F9] mt-0.5">
                  {formatHoursMinutes(activeProgress.remainingMinutes)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                  Synced with Focus logs
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  <span>Topic Completion</span>
                  <span className="font-mono-tabular">{activeProgress.completionPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-[#101B2A] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                    style={{ width: `${activeProgress.completionPct}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  <span>Study Hours Logged</span>
                  <span className="font-mono-tabular">{activeProgress.studyTimePct}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-[#101B2A] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
                    style={{ width: `${activeProgress.studyTimePct}%` }}
                  />
                </div>
              </div>
            </div>

            {activeTarget.completedTopicIdsPreserved.length > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                {activeTarget.completedTopicIdsPreserved.length} previously completed topic
                {activeTarget.completedTopicIdsPreserved.length === 1 ? ' is' : 's are'} preserved
                and excluded from future redistribution while counted in your overall progress.
              </p>
            )}
          </div>

          {/* Interactive Daily Schedule Accordion */}
          <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#22C55E]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Daily Study Schedule
                </h3>
              </div>
              <button
                type="button"
                onClick={handleExpandCollapseAllDays}
                className="text-xs font-medium text-slate-500 hover:text-[#22C55E] transition-colors"
              >
                {activeTarget.days.every((d) => expandedDays[d.dateKey])
                  ? 'Collapse All'
                  : 'Expand All'}
              </button>
            </div>

            <div className="space-y-2">
              {activeTarget.days.map((day) => {
                const dp = activeProgress.byDay[day.dateKey];
                const isOpen = Boolean(expandedDays[day.dateKey]);
                const isToday = day.dateKey === todayKey;

                // Group day's topics by subject/chapter label for compact preview
                const uniqueSubjects = Array.from(
                  new Set(
                    day.topics.map(
                      (st) => SUBJECT_MAP[st.subjectId]?.englishName || st.subjectId
                    )
                  )
                );

                return (
                  <div
                    key={day.dateKey}
                    className={`rounded-xl border transition-colors ${
                      isToday
                        ? 'border-[#22C55E]/60 bg-[#22C55E]/5'
                        : 'border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDays((prev) => ({
                          ...prev,
                          [day.dateKey]: !prev[day.dateKey],
                        }))
                      }
                      className="w-full text-left px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-[#F1F5F9]">
                              Day {day.dayNumber}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                              {formatDateKeyReadable(day.dateKey)}
                            </span>
                            {isToday && (
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#22C55E]">
                                Today
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate mt-0.5">
                            {day.topics.length === 0
                              ? 'Revision, practice & catch-up buffer day'
                              : `${uniqueSubjects.join(' · ')} · ${day.topics.length} topic${day.topics.length === 1 ? '' : 's'}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0 pl-6 sm:pl-0">
                        <div className="text-right">
                          <div className="text-xs font-bold font-mono-tabular text-slate-900 dark:text-[#F1F5F9]">
                            {formatHoursMinutes(day.targetMinutes)}
                          </div>
                          {dp && day.topics.length > 0 && (
                            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                              {dp.completedTopics}/{dp.totalTopics} done ({dp.completionPct}%)
                            </div>
                          )}
                        </div>
                        {dp && day.topics.length > 0 && (
                          <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-[#101B2A] overflow-hidden hidden sm:block">
                            <div
                              className="h-full rounded-full bg-[#22C55E] transition-all"
                              style={{ width: `${dp.completionPct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-slate-200 dark:border-[#1E3148] px-4 py-3 space-y-2">
                        {day.topics.length === 0 ? (
                          <div className="text-xs text-slate-500 dark:text-[#94A3B8] py-2 flex items-center gap-2">
                            <BookOpen className="w-4 h-4 text-[#22C55E] shrink-0" />
                            Use these {formatHoursMinutes(day.targetMinutes)} to revise earlier topics, solve problems, or clear pending mistakes.
                          </div>
                        ) : (
                          day.topics.map((st) => {
                            const liveTopic = topicMap.get(st.topicId);
                            const ch: Chapter | undefined = chapterMap.get(st.chapterId);
                            const subj = SUBJECT_MAP[st.subjectId];
                            const done = isTopicCompleted(liveTopic);

                            return (
                              <div
                                key={`${day.dateKey}-${st.topicId}`}
                                className="flex items-start justify-between gap-3 rounded-lg border border-slate-200/80 dark:border-[#1E3148]/80 bg-white dark:bg-[#142337] px-3 py-2.5"
                              >
                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleTopicDone(st.topicId)}
                                    disabled={!liveTopic}
                                    className="mt-0.5 text-slate-400 hover:text-[#22C55E] transition-colors shrink-0 disabled:opacity-40"
                                    aria-label={
                                      done
                                        ? `Mark ${liveTopic?.title || 'topic'} incomplete`
                                        : `Mark ${liveTopic?.title || 'topic'} complete`
                                    }
                                  >
                                    {done ? (
                                      <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                                    ) : (
                                      <Circle className="w-4 h-4" />
                                    )}
                                  </button>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-[10px] font-semibold text-[#22C55E]">
                                        {subj?.englishName || st.subjectId}
                                      </span>
                                      <span className="text-[10px] text-slate-400">·</span>
                                      <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                                        {ch?.title || 'Chapter'}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onOpenChapter(st.chapterId)}
                                      className={`mt-0.5 inline-flex items-center gap-1 text-left text-xs font-medium hover:text-[#22C55E] transition-colors ${
                                        done
                                          ? 'line-through text-slate-400 dark:text-[#64748B]'
                                          : 'text-slate-900 dark:text-[#F1F5F9]'
                                      }`}
                                    >
                                      <span>{liveTopic?.title || 'Archived Topic'}</span>
                                      <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                                    </button>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <div className="text-xs font-mono-tabular font-semibold text-slate-700 dark:text-[#F1F5F9]">
                                    {formatHoursMinutes(st.allocatedMinutes)}
                                  </div>
                                  <div className="text-[10px] text-slate-400 tabular-nums">
                                    wt {st.weight.toFixed(1)}
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
