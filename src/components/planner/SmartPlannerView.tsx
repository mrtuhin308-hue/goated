import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Layers,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { PriorityLevel, SubjectId } from '../../types/study';
import {
  computeGroupedStudyPriorities,
  computeStudyPriorities,
  generateSuggestedSchedule,
  PriorityGroupId,
} from '../../utils/intelligence';
import { addDaysToDateKey, formatDateKeyReadable } from '../../utils/time';
import { CustomStudyTargetGenerator } from './CustomStudyTargetGenerator';

interface SmartPlannerViewProps {
  onOpenChapter: (chapterId: string) => void;
}

export const SmartPlannerView: React.FC<SmartPlannerViewProps> = ({
  onOpenChapter,
}) => {
  const {
    chapters,
    revisions,
    mistakes,
    plannerTasks,
    examDeadlines,
    settings,
    todayKey,
    updateSettings,
    addPlannerTask,
    addPlannerTasks,
    updatePlannerTask,
    deletePlannerTask,
    registerFlushHandler,
    requestConfirm,
    addToast,
  } = useStudy();

  const [plannerSection, setPlannerSection] = useState<'daily' | 'targets'>('daily');
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState<SubjectId | ''>('physics');
  const [chapterId, setChapterId] = useState<string>('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('45');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [notes, setNotes] = useState('');
  const [dailyHoursInput, setDailyHoursInput] = useState(
    String(settings.availableDailyStudyHours || 4)
  );
  const [expandedGroups, setExpandedGroups] = useState<
    Partial<Record<PriorityGroupId, boolean>>
  >({});

  const hoursTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyHoursRef = useRef<string | null>(null);

  const flushAvailableHours = useCallback(async () => {
    if (hoursTimerRef.current) {
      clearTimeout(hoursTimerRef.current);
      hoursTimerRef.current = null;
    }
    const raw = dirtyHoursRef.current;
    if (raw === null) return;
    dirtyHoursRef.current = null;
    const parsed = Math.max(0.5, Math.min(16, Number(raw) || 4));
    await updateSettings({ availableDailyStudyHours: parsed });
  }, [updateSettings]);

  useEffect(() => {
    const unregister = registerFlushHandler(flushAvailableHours);
    return () => {
      unregister();
      void flushAvailableHours();
    };
  }, [flushAvailableHours, registerFlushHandler]);

  const recommendations = useMemo(
    () =>
      computeStudyPriorities({
        chapters,
        revisions,
        mistakes,
        settings,
        examDeadlines,
        todayKey,
      }),
    [chapters, examDeadlines, mistakes, revisions, settings, todayKey]
  );

  const groupedRecommendations = useMemo(
    () =>
      computeGroupedStudyPriorities({
        chapters,
        revisions,
        mistakes,
        settings,
        examDeadlines,
        todayKey,
      }),
    [chapters, examDeadlines, mistakes, revisions, settings, todayKey]
  );

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );

  const filteredChaptersForSubject = useMemo(() => {
    if (!subjectId) return [];
    return chapters.filter((c) => c.subjectId === subjectId);
  }, [chapters, subjectId]);

  const upcoming7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDaysToDateKey(todayKey, i));
  }, [todayKey]);

  const tasksForSelectedDate = useMemo(() => {
    return plannerTasks
      .filter((t) => t.scheduledDateKey === selectedDateKey)
      .sort((a, b) => Number(a.completed) - Number(b.completed));
  }, [plannerTasks, selectedDateKey]);

  const overdueTasks = useMemo(() => {
    return plannerTasks.filter(
      (t) => !t.completed && t.scheduledDateKey < todayKey
    );
  }, [plannerTasks, todayKey]);

  const plannedMinutesForSelected = tasksForSelectedDate.reduce(
    (sum, t) => sum + t.estimatedMinutes,
    0
  );
  const completedMinutesForSelected = tasksForSelectedDate
    .filter((t) => t.completed)
    .reduce((sum, t) => sum + t.estimatedMinutes, 0);

  const handleHoursChange = (val: string) => {
    setDailyHoursInput(val);
    dirtyHoursRef.current = val;
    if (hoursTimerRef.current) clearTimeout(hoursTimerRef.current);
    hoursTimerRef.current = setTimeout(() => {
      void flushAvailableHours();
    }, 450);
  };

  const handleGenerateSchedule = async (daysCount: number) => {
    const hours = Math.max(0.5, Math.min(16, Number(dailyHoursInput) || settings.availableDailyStudyHours || 4));
    const generated = generateSuggestedSchedule({
      recommendations,
      existingTasks: plannerTasks,
      availableHoursPerDay: hours,
      startDateKey: selectedDateKey,
      daysCount,
    });
    if (generated.length === 0) {
      addToast({
        title: 'No new tasks generated',
        description:
          recommendations.length === 0
            ? 'All chapters and revisions are currently clear.'
            : 'Selected day(s) are already filled to capacity or already include these chapters.',
        tone: 'info',
      });
      return;
    }
    await addPlannerTasks(generated);
    addToast({
      title: `Generated ${generated.length} study task${generated.length > 1 ? 's' : ''}`,
      description: `Scheduled across ${daysCount === 1 ? formatDateKeyReadable(selectedDateKey) : `${daysCount} days`} based on priorities and due revisions.`,
      tone: 'success',
    });
  };

  const handleAddManualTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const linkedCh = chapterId ? chapterMap.get(chapterId) : null;
    await addPlannerTask({
      title: title.trim(),
      subjectId: linkedCh ? linkedCh.subjectId : subjectId || null,
      paperKey: linkedCh ? linkedCh.paperKey : null,
      chapterId: linkedCh ? linkedCh.id : null,
      scheduledDateKey: selectedDateKey,
      estimatedMinutes: Math.max(10, Math.min(360, parseInt(estimatedMinutes, 10) || 45)),
      priority,
      completed: false,
      source: 'manual',
      notes: notes.trim(),
    });
    setTitle('');
    setChapterId('');
    setNotes('');
    setShowAddForm(false);
    addToast({ title: 'Study task scheduled', tone: 'success' });
  };

  const handleAddFromPriority = async (recId: string) => {
    const rec = recommendations.find((r) => r.id === recId);
    if (!rec) return;
    const ch = chapterMap.get(rec.chapterId);
    await addPlannerTask({
      title: rec.title,
      subjectId: rec.subjectId,
      paperKey: ch?.paperKey ?? null,
      chapterId: rec.chapterId,
      scheduledDateKey: selectedDateKey,
      estimatedMinutes: rec.suggestedMinutes,
      priority: rec.score >= 85 ? 'high' : 'medium',
      completed: false,
      source: 'suggested',
      notes: rec.reasons.join(' · '),
    });
    addToast({
      title: 'Added to planner',
      description: `Scheduled for ${formatDateKeyReadable(selectedDateKey)}.`,
      tone: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Smart Study Planner & Priority Engine
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Organize daily study sessions, carry out due revisions, and auto-schedule tasks weighted by exam urgency, subject priority, and unresolved mistakes.
          </p>
        </div>

        {plannerSection === 'daily' && (
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Study Task
          </button>
        )}
      </div>

      {/* Minimal Mode Switcher (Preserves full existing Daily Planner) */}
      <div className="inline-flex rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-100 dark:bg-[#080D14] p-1 gap-1">
        <button
          type="button"
          onClick={() => setPlannerSection('daily')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            plannerSection === 'daily'
              ? 'bg-white dark:bg-[#142337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
              : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
          }`}
        >
          <Calendar className="w-3.5 h-3.5 text-[#22C55E]" />
          Daily Tasks & Priorities
        </button>
        <button
          type="button"
          onClick={() => setPlannerSection('targets')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            plannerSection === 'targets'
              ? 'bg-white dark:bg-[#142337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
              : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
          }`}
        >
          <Target className="w-3.5 h-3.5 text-[#22C55E]" />
          Custom Study Targets
        </button>
      </div>

      {plannerSection === 'targets' ? (
        <CustomStudyTargetGenerator onOpenChapter={onOpenChapter} />
      ) : (
        <>
      {/* Capacity & Schedule Generator Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="daily-study-hours-input"
            className="text-xs font-medium text-slate-600 dark:text-[#94A3B8]"
          >
            Available Study Hours / Day:
          </label>
          <input
            id="daily-study-hours-input"
            type="number"
            min={0.5}
            max={16}
            step={0.5}
            value={dailyHoursInput}
            onChange={(e) => handleHoursChange(e.target.value)}
            onBlur={() => void flushAvailableHours()}
            className="w-20 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#22C55E]"
          />
          <span className="text-[11px] text-[#86D6A5]">Auto-saved</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleGenerateSchedule(1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E] hover:bg-[#22C55E]/20 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Suggest Day Plan
          </button>
          <button
            type="button"
            onClick={() => handleGenerateSchedule(7)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
          >
            <Calendar className="w-3.5 h-3.5" />
            Auto-Plan 7 Days
          </button>
        </div>
      </div>

      {/* Manual Task Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddManualTask}
          className="rounded-xl border border-[#22C55E]/50 bg-white dark:bg-[#142337] p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Schedule Study Task for {formatDateKeyReadable(selectedDateKey)}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Task Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Solve Physics Chapter 3 numericals"
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Subject (Optional)
              </label>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value as SubjectId | '');
                  setChapterId('');
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              >
                <option value="">General / Unlinked</option>
                {HSC_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.englishName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Chapter (Optional)
              </label>
              <select
                value={chapterId}
                disabled={!subjectId}
                onChange={(e) => setChapterId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] disabled:opacity-60"
              >
                <option value="">All / No Specific Chapter</option>
                {filteredChaptersForSubject.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Duration (minutes)
              </label>
              <input
                type="number"
                min={10}
                max={360}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Specific page range, topic, or target..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
            >
              Save Task
            </button>
          </div>
        </form>
      )}

      {/* 7-Day Date Selector Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {upcoming7Days.map((dayKey) => {
          const dayTasks = plannerTasks.filter((t) => t.scheduledDateKey === dayKey);
          const doneCount = dayTasks.filter((t) => t.completed).length;
          const totalMins = dayTasks.reduce((s, t) => s + t.estimatedMinutes, 0);
          const active = dayKey === selectedDateKey;
          return (
            <button
              key={dayKey}
              type="button"
              onClick={() => setSelectedDateKey(dayKey)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-[#22C55E] bg-[#22C55E]/10'
                  : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] hover:border-[#22C55E]/50'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                  {dayKey === todayKey ? 'Today' : dayKey.slice(5)}
                </span>
                <span className="text-[11px] text-[#22C55E] tabular-nums">
                  {doneCount}/{dayTasks.length}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                {totalMins}m planned
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Split: Selected Date Tasks + Priority Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Selected Day Schedule (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-[#1E3148] pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Schedule · {formatDateKeyReadable(selectedDateKey)}
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
                  {completedMinutesForSelected} / {plannedMinutesForSelected} min completed · Target capacity {Math.round(settings.availableDailyStudyHours * 60)} min
                </p>
              </div>
              <input
                type="date"
                aria-label="Jump to date"
                value={selectedDateKey}
                onChange={(e) => e.target.value && setSelectedDateKey(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1 text-xs text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>

            {tasksForSelectedDate.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-[#94A3B8]">
                <Layers className="w-7 h-7 mx-auto mb-2 opacity-40" />
                No tasks scheduled for this date. Add a task manually or click "Suggest Day Plan".
              </div>
            ) : (
              <div className="space-y-2.5">
                {tasksForSelectedDate.map((task) => {
                  const subj = task.subjectId ? SUBJECT_MAP[task.subjectId] : null;
                  return (
                    <div
                      key={task.id}
                      className={`rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        task.completed
                          ? 'border-slate-200 dark:border-[#1E3148]/60 bg-slate-50/70 dark:bg-[#080D14]/40 opacity-75'
                          : 'border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            updatePlannerTask(task.id, { completed: !task.completed })
                          }
                          aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                          className="mt-0.5 text-[#22C55E] shrink-0"
                        >
                          {task.completed ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-400 hover:text-[#22C55E]" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                            {subj && (
                              <span className="font-medium text-slate-700 dark:text-[#F1F5F9]">
                                {subj.englishName}
                              </span>
                            )}
                            {subj && <span aria-hidden="true">·</span>}
                            <span className="capitalize">{task.priority} priority</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{task.estimatedMinutes} min</span>
                            {task.source === 'suggested' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#22C55E]">Suggested</span>
                              </>
                            )}
                          </div>

                          {task.chapterId ? (
                            <button
                              type="button"
                              onClick={() => onOpenChapter(task.chapterId!)}
                              className={`mt-1 text-left text-sm font-semibold hover:text-[#22C55E] transition-colors ${
                                task.completed
                                  ? 'line-through text-slate-500'
                                  : 'text-slate-900 dark:text-[#F1F5F9]'
                              }`}
                            >
                              {task.title}
                            </button>
                          ) : (
                            <p
                              className={`mt-1 text-sm font-semibold ${
                                task.completed
                                  ? 'line-through text-slate-500'
                                  : 'text-slate-900 dark:text-[#F1F5F9]'
                              }`}
                            >
                              {task.title}
                            </p>
                          )}

                          {task.notes && (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8]">
                              {task.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <input
                          type="date"
                          aria-label="Reschedule task date"
                          value={task.scheduledDateKey}
                          onChange={(e) =>
                            e.target.value &&
                            updatePlannerTask(task.id, {
                              scheduledDateKey: e.target.value,
                            })
                          }
                          className="rounded border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-2 py-1 text-[11px] text-slate-700 dark:text-[#F1F5F9]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm({
                              title: 'Delete Study Task?',
                              message: `Remove "${task.title}" from your planner?`,
                              confirmLabel: 'Delete',
                              destructive: true,
                              onConfirm: () => deletePlannerTask(task.id),
                            })
                          }
                          aria-label="Delete task"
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

          {overdueTasks.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-white dark:bg-[#142337] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-amber-500">
                  Overdue Unfinished Tasks ({overdueTasks.length})
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    for (const t of overdueTasks) {
                      await updatePlannerTask(t.id, { scheduledDateKey: todayKey });
                    }
                    addToast({ title: 'Moved overdue tasks to today', tone: 'info' });
                  }}
                  className="text-xs font-medium text-[#22C55E] hover:underline"
                >
                  Move All to Today
                </button>
              </div>
              <div className="space-y-2">
                {overdueTasks.slice(0, 5).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-[#F1F5F9] truncate">
                        {t.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        Was due {formatDateKeyReadable(t.scheduledDateKey)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updatePlannerTask(t.id, { scheduledDateKey: todayKey })}
                      className="px-2.5 py-1 rounded text-[11px] font-medium bg-[#22C55E]/15 text-[#22C55E] whitespace-nowrap"
                    >
                      Reschedule Today
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Priority Engine Recommendations (5 cols) */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="border-b border-slate-100 dark:border-[#1E3148] pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Priority Recommendations
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Grouped by PCM, Biology, Bangla, English, and ICT — sorted by revision urgency, subject priority, exam deadlines, and unresolved mistakes.
            </p>
          </div>

          <div className="space-y-3.5">
            {groupedRecommendations.map(({ group, recommendations: groupRecs }) => {
              const isExpanded = Boolean(expandedGroups[group.id]);
              const visibleRecs = isExpanded ? groupRecs : groupRecs.slice(0, 4);

              return (
                <section
                  key={group.id}
                  aria-label={`${group.title} Priority Recommendations`}
                  className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50/70 dark:bg-[#080D14]/70 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-[#F1F5F9]">
                          {group.title}
                        </h3>
                        <span className="text-[11px] font-mono-tabular font-semibold text-[#22C55E]">
                          ({groupRecs.length})
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                        {group.subtitle}
                      </p>
                    </div>
                    {groupRecs.length > 4 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [group.id]: !isExpanded,
                          }))
                        }
                        className="text-[11px] font-medium text-[#22C55E] hover:underline whitespace-nowrap shrink-0"
                      >
                        {isExpanded ? 'Show top 4' : `Show all (${groupRecs.length})`}
                      </button>
                    )}
                  </div>

                  {groupRecs.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 dark:border-[#1E3148] px-3 py-3 text-center text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      No pending recommendations in {group.title}.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {visibleRecs.map((rec, idx) => (
                        <div
                          key={rec.id}
                          className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] p-3 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                              <span className="font-mono-tabular font-semibold text-[#22C55E]">
                                #{idx + 1}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{rec.subtitle}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                                <Clock className="w-3 h-3" /> {rec.suggestedMinutes}m
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenChapter(rec.chapterId)}
                              className="mt-1 text-left text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] hover:text-[#22C55E] block truncate max-w-full"
                            >
                              {rec.title}
                            </button>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                              {rec.reasons.join(' · ')}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddFromPriority(rec.id)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#22C55E]/40 text-[#22C55E] hover:bg-[#22C55E] hover:text-[#080D14] transition-colors whitespace-nowrap shrink-0"
                          >
                            + Add
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
