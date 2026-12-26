import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  Lock,
  LockOpen,
  RotateCcw,
  Unlock,
} from 'lucide-react';
import {
  ENDGAME_50_DAYS,
  ENDGAME_CHECKBOX_FIELDS,
  ENDGAME_SUBJECTS,
  ENDGAME_SUBJECT_MAP,
  ENDGAME_TOTAL_TASKS,
  isEndgameTaskComplete,
} from '../../constants/endgame50';
import {
  createInitialEndgameState,
  loadEndgameState,
  saveEndgameState,
} from '../../services/storage';
import {
  Endgame50State,
  EndgameSubjectKey,
  EndgameTaskCheckboxState,
} from '../../types/study';
import { useStudy } from '../../context/StudyContext';

const EMPTY_CHECKBOX: EndgameTaskCheckboxState = {
  mcq: false,
  cq: false,
  engineering: false,
  mainBook: false,
};

function CircularProgress({
  percent,
  size = 104,
  stroke = 8,
  trackColor = 'rgba(255,255,255,0.1)',
  barColor = '#B4D580',
  textColor = '#F3F6F4',
  subLabel,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  trackColor?: string;
  barColor?: string;
  textColor?: string;
  subLabel?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={barColor}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-bold tabular-nums leading-none" style={{ color: textColor, fontSize: size >= 96 ? 18 : 13 }}>
          {clamped.toFixed(size >= 96 ? 1 : 0)}%
        </span>
        {subLabel && (
          <span className="mt-1 text-[10px] font-medium text-[#98A6A2]">{subLabel}</span>
        )}
      </div>
    </div>
  );
}

export const Endgame50View: React.FC = () => {
  const { addToast, requestConfirm } = useStudy();
  const [state, setState] = useState<Endgame50State>(() => createInitialEndgameState());
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [expandedDay, setExpandedDay] = useState<number>(1);
  const [filterMode, setFilterMode] = useState<'all' | 'unlocked' | 'completed' | 'locked'>('all');
  const [subjectFilter, setSubjectFilter] = useState<EndgameSubjectKey | 'all'>('all');

  useEffect(() => {
    let active = true;
    loadEndgameState()
      .then((loaded) => {
        if (!active) return;
        setState(loaded);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setSaveError(err instanceof Error ? err.message : 'Failed to load 50 Day Endgame progress.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistState = async (next: Endgame50State) => {
    setState(next);
    setSaveError(null);
    try {
      await saveEndgameState(next);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save 50 Day Endgame progress.';
      setSaveError(msg);
      addToast({ title: msg, tone: 'error' });
    }
  };

  const computedDays = useMemo(() => {
    const manualSet = new Set(state.manuallyUnlockedDays);
    const list: Array<{
      dayNumber: number;
      label: string;
      summary: string;
      tasks: (typeof ENDGAME_50_DAYS)[number]['tasks'];
      completedTasks: number;
      totalTasks: number;
      checkedBoxes: number;
      totalBoxes: number;
      progressPct: number;
      isComplete: boolean;
      isUnlocked: boolean;
      isManuallyUnlocked: boolean;
    }> = [];

    for (let i = 0; i < ENDGAME_50_DAYS.length; i++) {
      const day = ENDGAME_50_DAYS[i];
      let completedTasks = 0;
      let checkedBoxes = 0;
      const totalTasks = day.tasks.length;
      const totalBoxes = totalTasks * 4;

      for (const t of day.tasks) {
        const cb = state.taskProgress[t.id] || EMPTY_CHECKBOX;
        if (cb.mcq) checkedBoxes++;
        if (cb.cq) checkedBoxes++;
        if (cb.engineering) checkedBoxes++;
        if (cb.mainBook) checkedBoxes++;
        if (isEndgameTaskComplete(cb)) completedTasks++;
      }

      const isComplete = completedTasks === totalTasks && totalTasks > 0;
      const prevComplete = i === 0 ? true : list[i - 1].isComplete;
      const isManuallyUnlocked = manualSet.has(day.dayNumber);
      const isUnlocked = i === 0 || prevComplete || isManuallyUnlocked;
      const progressPct = totalBoxes > 0 ? (checkedBoxes / totalBoxes) * 100 : 0;

      list.push({
        dayNumber: day.dayNumber,
        label: day.label,
        summary: day.summary,
        tasks: day.tasks,
        completedTasks,
        totalTasks,
        checkedBoxes,
        totalBoxes,
        progressPct,
        isComplete,
        isUnlocked,
        isManuallyUnlocked,
      });
    }
    return list;
  }, [state.taskProgress, state.manuallyUnlockedDays]);

  const analytics = useMemo(() => {
    const totalCheckboxes = ENDGAME_TOTAL_TASKS * 4;
    let completedTasks = 0;
    let completedCheckboxes = 0;
    let completedDays = 0;

    const subjectStats: Record<
      EndgameSubjectKey,
      { totalTasks: number; completedTasks: number; checkedBoxes: number; totalBoxes: number }
    > = {
      higher_math: { totalTasks: 0, completedTasks: 0, checkedBoxes: 0, totalBoxes: 0 },
      biology: { totalTasks: 0, completedTasks: 0, checkedBoxes: 0, totalBoxes: 0 },
      bangla: { totalTasks: 0, completedTasks: 0, checkedBoxes: 0, totalBoxes: 0 },
      physics: { totalTasks: 0, completedTasks: 0, checkedBoxes: 0, totalBoxes: 0 },
      english: { totalTasks: 0, completedTasks: 0, checkedBoxes: 0, totalBoxes: 0 },
      chemistry: { totalTasks: 0, completedTasks: 0, checkedBoxes: 0, totalBoxes: 0 },
      ict: { totalTasks: 0, completedTasks: 0, checkedBoxes: 0, totalBoxes: 0 },
      revision: { totalTasks: 0, completedTasks: 0, checkedBoxes: 0, totalBoxes: 0 },
    };

    for (const day of computedDays) {
      if (day.isComplete) completedDays++;
      completedTasks += day.completedTasks;
      completedCheckboxes += day.checkedBoxes;
      for (const task of day.tasks) {
        const s = subjectStats[task.subjectKey];
        s.totalTasks++;
        s.totalBoxes += 4;
        const cb = state.taskProgress[task.id] || EMPTY_CHECKBOX;
        if (cb.mcq) s.checkedBoxes++;
        if (cb.cq) s.checkedBoxes++;
        if (cb.engineering) s.checkedBoxes++;
        if (cb.mainBook) s.checkedBoxes++;
        if (isEndgameTaskComplete(cb)) s.completedTasks++;
      }
    }

    const overallPct = totalCheckboxes > 0 ? (completedCheckboxes / totalCheckboxes) * 100 : 0;
    const activeDay =
      computedDays.find((d) => d.isUnlocked && !d.isComplete) ||
      computedDays[computedDays.length - 1];

    return {
      totalTasks: ENDGAME_TOTAL_TASKS,
      completedTasks,
      totalCheckboxes,
      completedCheckboxes,
      completedDays,
      overallPct,
      subjectStats,
      activeDay,
    };
  }, [computedDays, state.taskProgress]);

  const handleToggleCheckbox = async (
    taskId: string,
    dayNumber: number,
    field: 'mcq' | 'cq' | 'engineering' | 'mainBook'
  ) => {
    const dayInfo = computedDays.find((d) => d.dayNumber === dayNumber);
    if (!dayInfo || !dayInfo.isUnlocked) {
      addToast({ title: `Day ${dayNumber} is locked. Complete Day ${dayNumber - 1} or manually unlock it first.`, tone: 'info' });
      return;
    }

    const prevCb = state.taskProgress[taskId] || EMPTY_CHECKBOX;
    const updatedCb: EndgameTaskCheckboxState = {
      ...prevCb,
      [field]: !prevCb[field],
      updatedAt: new Date().toISOString(),
    };

    const nextProgress = {
      ...state.taskProgress,
      [taskId]: updatedCb,
    };

    // Check if the day just became complete
    const allTasksComplete = dayInfo.tasks.every((t) =>
      isEndgameTaskComplete(t.id === taskId ? updatedCb : nextProgress[t.id])
    );

    const nextCompletedAt = { ...state.dayCompletedAt };
    if (allTasksComplete && !nextCompletedAt[String(dayNumber)]) {
      nextCompletedAt[String(dayNumber)] = new Date().toISOString();
      addToast({ title: `দিন ${dayNumber} completed! Next day unlocked.`, tone: 'success' });
    } else if (!allTasksComplete && nextCompletedAt[String(dayNumber)]) {
      delete nextCompletedAt[String(dayNumber)];
    }

    await persistState({
      ...state,
      taskProgress: nextProgress,
      dayCompletedAt: nextCompletedAt,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleManualUnlock = async (dayNumber: number) => {
    if (state.manuallyUnlockedDays.includes(dayNumber)) return;
    await persistState({
      ...state,
      manuallyUnlockedDays: [...state.manuallyUnlockedDays, dayNumber].sort((a, b) => a - b),
      updatedAt: new Date().toISOString(),
    });
    setExpandedDay(dayNumber);
    addToast({ title: `দিন ${dayNumber} manually unlocked. Existing progress preserved.`, tone: 'success' });
  };

  const handleUnlockAll = () => {
    requestConfirm({
      title: 'Unlock all 50 days?',
      message: 'This manually unlocks every locked day without changing or erasing any progress.',
      confirmLabel: 'Unlock All',
      onConfirm: async () => {
        const all = ENDGAME_50_DAYS.map((d) => d.dayNumber);
        await persistState({
          ...state,
          manuallyUnlockedDays: all,
          updatedAt: new Date().toISOString(),
        });
        addToast({ title: 'All 50 days unlocked.', tone: 'success' });
      },
    });
  };

  const handleRestoreSequentialLock = () => {
    requestConfirm({
      title: 'Restore sequential day locks?',
      message: 'Days whose previous day is incomplete will be locked again. All checked progress will be preserved safely.',
      confirmLabel: 'Restore Locks',
      onConfirm: async () => {
        await persistState({
          ...state,
          manuallyUnlockedDays: [],
          updatedAt: new Date().toISOString(),
        });
        addToast({ title: 'Sequential locks restored. Progress preserved.', tone: 'info' });
      },
    });
  };

  const handleJumpToActiveDay = () => {
    if (!analytics.activeDay) return;
    setFilterMode('all');
    setSubjectFilter('all');
    setExpandedDay(analytics.activeDay.dayNumber);
    const el = document.getElementById(`endgame-day-${analytics.activeDay.dayNumber}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const filteredDays = useMemo(() => {
    return computedDays.filter((day) => {
      if (filterMode === 'unlocked' && !day.isUnlocked) return false;
      if (filterMode === 'completed' && !day.isComplete) return false;
      if (filterMode === 'locked' && day.isUnlocked) return false;
      if (subjectFilter !== 'all') {
        return day.tasks.some((t) => t.subjectKey === subjectFilter);
      }
      return true;
    });
  }, [computedDays, filterMode, subjectFilter]);

  if (loading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center rounded-3xl border border-[#22302B] bg-[#0D1311]">
        <p className="text-sm text-[#98A6A2]">Loading 50 Day Endgame...</p>
      </div>
    );
  }

  const activeDay = analytics.activeDay;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B4D580]">
            <Flag className="h-3.5 w-3.5" />
            <span>Independent Roadmap</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F6F4] sm:text-3xl">
            50 Day Endgame
          </h1>
          <p className="mt-1 text-sm text-[#98A6A2]">
            সম্পূর্ণ সিলেবাস ৫০ দিনে রিভিশন করার ডেইলি প্রোটোকল · 4 independent checks per task
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUnlockAll}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-[#22302B] bg-[#0D1311] px-3.5 py-2 text-xs font-medium text-[#E5ECE9] transition-colors hover:border-[#B4D580]/60 hover:text-[#B4D580]"
          >
            <Unlock className="h-3.5 w-3.5" />
            Unlock All
          </button>
          {state.manuallyUnlockedDays.length > 0 && (
            <button
              type="button"
              onClick={handleRestoreSequentialLock}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[#22302B] bg-[#0D1311] px-3.5 py-2 text-xs font-medium text-[#98A6A2] transition-colors hover:border-[#B4D580]/40 hover:text-[#F3F6F4]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Locks
            </button>
          )}
        </div>
      </div>

      {saveError && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {saveError}
        </div>
      )}

      {/* Hero Active Day Card (Soft Sage Green #B4D580, FW Mentorship inspired) */}
      <div className="rounded-3xl bg-[#B4D580] p-6 text-[#000000] shadow-sm sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-full bg-[#000000]/12 px-2.5 py-0.5 text-xs font-semibold">
              {activeDay.isComplete ? 'Completed' : 'এখন'}
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {activeDay.label}
            </h2>
            <p className="mt-1.5 text-sm font-medium text-[#000000]/80">
              {activeDay.summary}
            </p>
            <div className="mt-5">
              <div className="orca-hatch-track-light h-2.5 w-full overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full bg-[#000000] transition-all duration-300"
                  style={{ width: `${activeDay.progressPct}%` }}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#000000]/80">
                <span>
                  {activeDay.totalTasks - activeDay.completedTasks} task
                  {activeDay.totalTasks - activeDay.completedTasks === 1 ? '' : 's'} remaining ·{' '}
                  {activeDay.checkedBoxes}/{activeDay.totalBoxes} checkboxes
                </span>
                <button
                  type="button"
                  onClick={handleJumpToActiveDay}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#000000] px-4 py-2 text-xs font-semibold text-[#B4D580] transition-transform hover:scale-[1.02]"
                >
                  <span>চালিয়ে যাও</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-center sm:pl-4">
            <CircularProgress
              percent={activeDay.progressPct}
              size={96}
              stroke={8}
              trackColor="rgba(0,0,0,0.14)"
              barColor="#000000"
              textColor="#000000"
            />
          </div>
        </div>
      </div>

      {/* Overall Circular Progress & Stats */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex items-center gap-5 rounded-3xl border border-[#22302B] bg-[#0D1311] p-6 lg:col-span-2">
          <CircularProgress
            percent={analytics.overallPct}
            size={112}
            stroke={9}
            trackColor="rgba(180,213,128,0.14)"
            barColor="#B4D580"
            textColor="#F3F6F4"
            subLabel="পুরো কোর্স"
          />
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#0B2E33]/55 p-3.5">
              <div className="text-xs font-medium text-[#98A6A2]">Tasks Done</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[#F3F6F4]">
                {analytics.completedTasks}
                <span className="text-sm font-normal text-[#6F807B]">/{analytics.totalTasks}</span>
              </div>
            </div>
            <div className="rounded-2xl bg-[#0B2E33]/55 p-3.5">
              <div className="text-xs font-medium text-[#98A6A2]">Days Done</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[#F3F6F4]">
                {analytics.completedDays}
                <span className="text-sm font-normal text-[#6F807B]">/50</span>
              </div>
            </div>
            <div className="rounded-2xl bg-[#0B2E33]/55 p-3.5">
              <div className="text-xs font-medium text-[#98A6A2]">Checks Done</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[#B4D580]">
                {analytics.completedCheckboxes}
                <span className="text-sm font-normal text-[#6F807B]">
                  /{analytics.totalCheckboxes}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-center rounded-3xl border border-[#22302B] bg-[#0D1311] p-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#98A6A2]">
            Unlocked Days
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums text-[#F3F6F4]">
            {computedDays.filter((d) => d.isUnlocked).length}
            <span className="text-base font-normal text-[#6F807B]"> / 50</span>
          </div>
          <div className="mt-3 orca-hatch-track h-2 w-full overflow-hidden rounded-full">
            <div
              className="h-full rounded-full bg-[#B4D580] transition-all duration-300"
              style={{
                width: `${(computedDays.filter((d) => d.isUnlocked).length / 50) * 100}%`,
              }}
            />
          </div>
          <p className="mt-2.5 text-xs text-[#98A6A2]">
            Day N unlocks when Day N-1 hits 100% — or unlock manually anytime.
          </p>
        </div>
      </div>

      {/* Subject-wise Analytics (all 8 subjects) */}
      <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#F3F6F4]">সাবজেক্ট অনুযায়ী</h3>
            <p className="text-xs text-[#98A6A2]">
              Click any subject to filter the 50-day plan
            </p>
          </div>
          {subjectFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setSubjectFilter('all')}
              className="rounded-full border border-[#22302B] px-3 py-1 text-xs font-medium text-[#B4D580] hover:bg-[#0B2E33]/60"
            >
              Clear Subject Filter
            </button>
          )}
        </div>
        <div className="space-y-3">
          {ENDGAME_SUBJECTS.map((subj) => {
            const st = analytics.subjectStats[subj.key];
            const pct = st.totalBoxes > 0 ? (st.checkedBoxes / st.totalBoxes) * 100 : 0;
            const pending = st.totalTasks - st.completedTasks;
            const isSelected = subjectFilter === subj.key;
            return (
              <button
                key={subj.key}
                type="button"
                onClick={() => setSubjectFilter(isSelected ? 'all' : subj.key)}
                className={`block w-full rounded-2xl p-3 text-left transition-colors ${
                  isSelected
                    ? 'bg-[#0B2E33] ring-1 ring-[#B4D580]/60'
                    : 'hover:bg-[#141D1A]'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: subj.dotColor }}
                    />
                    <span className="font-semibold text-[#F3F6F4]">{subj.label}</span>
                    <span className="hidden text-xs text-[#6F807B] sm:inline">
                      {subj.englishLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs tabular-nums">
                    <span className="text-[#98A6A2]">
                      {st.completedTasks}/{st.totalTasks} done · {pending} pending
                    </span>
                    <span className="w-12 text-right font-bold text-[#F3F6F4]">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1C2824]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: subj.dotColor }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Full 50-Day Plan */}
      <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-[#F3F6F4]">পুরো প্ল্যান</h3>
            <span className="rounded-full bg-[#0B2E33] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#B4D580]">
              {filteredDays.length} / 50
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'unlocked', 'completed', 'locked'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMode(m)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  filterMode === m
                    ? 'bg-[#B4D580] font-semibold text-[#000000]'
                    : 'bg-[#141D1A] text-[#98A6A2] hover:text-[#F3F6F4]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredDays.map((day) => {
            const isExpanded = expandedDay === day.dayNumber;
            const isCurrent = day.dayNumber === activeDay.dayNumber && !day.isComplete;

            return (
              <div
                key={day.dayNumber}
                id={`endgame-day-${day.dayNumber}`}
                className={`overflow-hidden rounded-2xl border transition-colors ${
                  isCurrent
                    ? 'border-[#B4D580]/70 bg-[#0B2E33]/35'
                    : day.isComplete
                      ? 'border-[#B4D580]/35 bg-[#0D1512]'
                      : day.isUnlocked
                        ? 'border-[#22302B] bg-[#111816]'
                        : 'border-[#1C2522] bg-[#0A0E0D] opacity-90'
                }`}
              >
                {/* Day Header Row */}
                <div className="flex items-center gap-3 p-4">
                  <button
                    type="button"
                    onClick={() => setExpandedDay(isExpanded ? -1 : day.dayNumber)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        day.isComplete
                          ? 'bg-[#B4D580] text-[#000000]'
                          : day.isUnlocked
                            ? 'bg-[#0B2E33] text-[#F3F6F4] ring-1 ring-[#B4D580]/30'
                            : 'bg-[#18201E] text-[#6F807B]'
                      }`}
                    >
                      {day.isComplete ? (
                        <Check className="h-4 w-4 stroke-[3]" />
                      ) : day.isUnlocked ? (
                        day.dayNumber
                      ) : (
                        <Lock className="h-3.5 w-3.5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#F3F6F4]">{day.label}</span>
                        {isCurrent && (
                          <span className="rounded-full bg-[#B4D580] px-2 py-0.5 text-[10px] font-bold text-[#000000]">
                            এখন
                          </span>
                        )}
                        {day.isComplete && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#B4D580]/15 px-2 py-0.5 text-[10px] font-semibold text-[#B4D580]">
                            <CheckCircle2 className="h-3 w-3" /> Complete
                          </span>
                        )}
                        {!day.isComplete && day.isManuallyUnlocked && day.dayNumber > 1 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#0B2E33] px-2 py-0.5 text-[10px] font-medium text-[#D0E4A8]">
                            <LockOpen className="h-3 w-3" /> Unlocked Manually
                          </span>
                        )}
                        {!day.isUnlocked && (
                          <span className="rounded-full bg-[#1C2623] px-2 py-0.5 text-[10px] font-medium text-[#98A6A2]">
                            Locked
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#98A6A2]">{day.summary}</p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-3">
                    {!day.isUnlocked && (
                      <button
                        type="button"
                        onClick={() => handleManualUnlock(day.dayNumber)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#B4D580]/40 bg-[#0B2E33] px-2.5 py-1.5 text-[11px] font-semibold text-[#B4D580] transition-colors hover:bg-[#B4D580] hover:text-[#000000]"
                      >
                        <Unlock className="h-3 w-3" />
                        <span className="hidden sm:inline">Unlock</span>
                      </button>
                    )}
                    <div className="hidden text-right sm:block">
                      <div className="text-xs font-bold tabular-nums text-[#F3F6F4]">
                        {day.progressPct.toFixed(0)}%
                      </div>
                      <div className="text-[10px] tabular-nums text-[#6F807B]">
                        {day.completedTasks}/{day.totalTasks} tasks
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedDay(isExpanded ? -1 : day.dayNumber)}
                      aria-label={isExpanded ? 'Collapse day' : 'Expand day'}
                      className="rounded-xl p-1.5 text-[#98A6A2] hover:bg-[#1C2824] hover:text-[#F3F6F4]"
                    >
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Task List with 4 Independent Checkboxes */}
                {isExpanded && (
                  <div className="border-t border-[#22302B] bg-[#090D0C] px-4 py-4">
                    {!day.isUnlocked ? (
                      <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#22302B] bg-[#0D1311] p-4 sm:flex-row sm:items-center">
                        <div className="flex items-center gap-3">
                          <Lock className="h-5 w-5 text-[#98A6A2]" />
                          <div>
                            <p className="text-sm font-semibold text-[#F3F6F4]">
                              {day.label} is sequentially locked
                            </p>
                            <p className="text-xs text-[#98A6A2]">
                              Complete দিন {day.dayNumber - 1} to unlock automatically, or override with manual unlock.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleManualUnlock(day.dayNumber)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#B4D580] px-4 py-2 text-xs font-semibold text-[#000000] transition-opacity hover:opacity-90"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          Manual Unlock
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {day.tasks.map((task) => {
                          const cb = state.taskProgress[task.id] || EMPTY_CHECKBOX;
                          const taskDone = isEndgameTaskComplete(cb);
                          const subj = ENDGAME_SUBJECT_MAP[task.subjectKey];
                          const checkedCount =
                            (cb.mcq ? 1 : 0) +
                            (cb.cq ? 1 : 0) +
                            (cb.engineering ? 1 : 0) +
                            (cb.mainBook ? 1 : 0);

                          return (
                            <div
                              key={task.id}
                              className={`rounded-2xl border p-4 transition-colors ${
                                taskDone
                                  ? 'border-[#B4D580]/45 bg-[#0B2E33]/40'
                                  : 'border-[#22302B] bg-[#0D1311]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: subj.dotColor }}
                                  />
                                  <span
                                    className={`text-sm font-semibold ${
                                      taskDone ? 'text-[#B4D580]' : 'text-[#F3F6F4]'
                                    }`}
                                  >
                                    {task.title}
                                  </span>
                                  <span className="rounded-full bg-[#16201D] px-2 py-0.5 text-[10px] font-medium text-[#98A6A2]">
                                    {subj.label}
                                  </span>
                                </div>
                                <span
                                  className={`text-xs font-semibold tabular-nums ${
                                    taskDone ? 'text-[#B4D580]' : 'text-[#98A6A2]'
                                  }`}
                                >
                                  {taskDone ? 'Completed' : `${checkedCount}/4 checked`}
                                </span>
                              </div>

                              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                {ENDGAME_CHECKBOX_FIELDS.map((field) => {
                                  const checked = cb[field.key];
                                  return (
                                    <button
                                      key={field.key}
                                      type="button"
                                      onClick={() =>
                                        handleToggleCheckbox(task.id, day.dayNumber, field.key)
                                      }
                                      className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                                        checked
                                          ? 'border-[#B4D580] bg-[#B4D580] text-[#000000]'
                                          : 'border-[#22302B] bg-[#141D1A] text-[#E5ECE9] hover:border-[#B4D580]/50'
                                      }`}
                                    >
                                      <span
                                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                          checked
                                            ? 'border-[#000000] bg-[#000000] text-[#B4D580]'
                                            : 'border-[#44544F] bg-transparent'
                                        }`}
                                      >
                                        {checked && <Check className="h-3 w-3 stroke-[3]" />}
                                      </span>
                                      <span className="truncate">{field.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
