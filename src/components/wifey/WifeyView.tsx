import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Heart,
  Moon,
  Sun,
  Timer,
  Play,
  ClipboardList,
} from 'lucide-react';
import {
  WIFEY_ROUTINES,
  WIFEY_ROUTINE_MAP,
  formatSecondsHms,
} from '../../constants/wifeyRoutines';
import {
  createInitialWifeyState,
  loadWifeyState,
  saveWifeyState,
} from '../../services/storage';
import { WifeyState } from '../../types/study';
import { useStudy } from '../../context/StudyContext';
import { getLocalDateKey, formatLocalDateReadable } from '../../utils/localDate';
import { awardWifeyRoutineReward } from '../../services/orcaEconomy';
import { PomodoroView } from '../pomodoro/PomodoroView';

interface WifeyViewProps {
  initialTab?: 'routines' | 'timer';
}

export const WifeyView: React.FC<WifeyViewProps> = ({ initialTab = 'routines' }) => {
  const {
    sessions,
    activePomodoro,
    activeChapterTimers,
    activeTopicTimers,
    getPomodoroElapsedSeconds,
    getChapterTimerElapsedSeconds,
    getTopicTimerElapsedSeconds,
    setPomodoroCustomDurations,
    addToast,
  } = useStudy();

  const [tab, setTab] = useState<'routines' | 'timer'>(initialTab);
  const [wifeyState, setWifeyState] = useState<WifeyState>(() => createInitialWifeyState());
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>(WIFEY_ROUTINES[16].id);
  const [loading, setLoading] = useState(true);
  const [localTodayKey, setLocalTodayKey] = useState<string>(() => getLocalDateKey());
  const rewardCheckedKeysRef = useRef<Set<string>>(new Set());

  // Sync tab if initialTab changes (e.g. from deep-link)
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Keep local calendar date accurate across midnight
  useEffect(() => {
    const interval = window.setInterval(() => {
      const next = getLocalDateKey();
      setLocalTodayKey((prev) => (prev === next ? prev : next));
    }, 15000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    loadWifeyState()
      .then((loaded) => {
        if (!active) return;
        setWifeyState(loaded);
        if (loaded.activeRoutineId && WIFEY_ROUTINE_MAP[loaded.activeRoutineId]) {
          setSelectedRoutineId(loaded.activeRoutineId);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Active routine applies ONLY to the current local calendar day (auto-resets daily while preserving history)
  const activeRoutine = useMemo(() => {
    if (
      wifeyState.activeRoutineId &&
      wifeyState.activeDateKey === localTodayKey &&
      WIFEY_ROUTINE_MAP[wifeyState.activeRoutineId]
    ) {
      return WIFEY_ROUTINE_MAP[wifeyState.activeRoutineId];
    }
    return null;
  }, [wifeyState.activeRoutineId, wifeyState.activeDateKey, localTodayKey]);

  // Compute REAL active study seconds for the current LOCAL calendar date (avoiding double counting flushed seconds)
  const { studiedTodaySeconds, lifetimeStudySeconds } = useMemo(() => {
    let todaySaved = 0;
    let lifetimeSaved = 0;
    for (const s of sessions) {
      const dur = Math.max(0, Math.floor(s.durationSeconds || 0));
      lifetimeSaved += dur;
      if (getLocalDateKey(s.startedAt) === localTodayKey) {
        todaySaved += dur;
      }
    }

    // Live un-flushed running focus time from Pomodoro
    let liveExtra = 0;
    if (activePomodoro && activePomodoro.mode === 'focus' && activePomodoro.status === 'running') {
      const totalPomElapsed = getPomodoroElapsedSeconds();
      const alreadyFlushed = activePomodoro.flushedFocusSeconds || 0;
      liveExtra += Math.max(0, totalPomElapsed - alreadyFlushed);
    }
    // Live running topic & chapter timers
    for (const tid of Object.keys(activeTopicTimers)) {
      if (activeTopicTimers[tid].status === 'running') {
        liveExtra += Math.max(0, getTopicTimerElapsedSeconds(tid));
      }
    }
    for (const cid of Object.keys(activeChapterTimers)) {
      if (activeChapterTimers[cid].status === 'running') {
        liveExtra += Math.max(0, getChapterTimerElapsedSeconds(cid));
      }
    }

    return {
      studiedTodaySeconds: todaySaved + liveExtra,
      lifetimeStudySeconds: lifetimeSaved + liveExtra,
    };
  }, [
    sessions,
    localTodayKey,
    activePomodoro,
    activeTopicTimers,
    activeChapterTimers,
    getPomodoroElapsedSeconds,
    getTopicTimerElapsedSeconds,
    getChapterTimerElapsedSeconds,
  ]);

  const targetSeconds = activeRoutine?.durationSeconds ?? 0;
  const remainingSeconds = activeRoutine ? Math.max(0, targetSeconds - studiedTodaySeconds) : 0;
  const targetCompleted = Boolean(activeRoutine && studiedTodaySeconds >= targetSeconds);
  const progressPct =
    activeRoutine && targetSeconds > 0
      ? Math.min(100, (studiedTodaySeconds / targetSeconds) * 100)
      : 0;

  // Record completion timestamp in dailyHistory and award daily ORCA Coins when target hits 00:00:00
  useEffect(() => {
    if (!activeRoutine || !targetCompleted) return;
    const existing = wifeyState.dailyHistory[localTodayKey];
    if (!existing || !existing.completedAt) {
      const next: WifeyState = {
        ...wifeyState,
        dailyHistory: {
          ...wifeyState.dailyHistory,
          [localTodayKey]: {
            dateKey: localTodayKey,
            routineId: activeRoutine.id,
            targetSeconds: activeRoutine.durationSeconds,
            completedAt: new Date().toISOString(),
          },
        },
        updatedAt: new Date().toISOString(),
      };
      setWifeyState(next);
      void saveWifeyState(next);
    }

    // Atomic duplicate-safe ORCA Coin reward (User ID + Routine ID + Local Calendar Date)
    const localGuardKey = `${activeRoutine.id}:${localTodayKey}`;
    if (!rewardCheckedKeysRef.current.has(localGuardKey)) {
      rewardCheckedKeysRef.current.add(localGuardKey);
      void awardWifeyRoutineReward({
        routineId: activeRoutine.id,
        localDateKey: localTodayKey,
        studiedSeconds: studiedTodaySeconds,
      })
        .then((res) => {
          if (res.ok && res.data) {
            addToast({
              title: `+${res.data.awardedCoins} ORCA Coins earned`,
              description: `Completed daily routine: ${res.data.routineTitle}`,
              tone: 'success',
            });
          } else if (!res.alreadyClaimed) {
            // Allow retry only if validation/IO failed unexpectedly
            rewardCheckedKeysRef.current.delete(localGuardKey);
          }
        })
        .catch(() => {
          rewardCheckedKeysRef.current.delete(localGuardKey);
        });
    }
  }, [activeRoutine, targetCompleted, localTodayKey, wifeyState, studiedTodaySeconds, addToast]);

  const selectedRoutine = WIFEY_ROUTINE_MAP[selectedRoutineId] || WIFEY_ROUTINES[0];

  const handleActivateRoutine = async (routineId: string, openTimer = false) => {
    const routine = WIFEY_ROUTINE_MAP[routineId];
    if (!routine) return;

    const alreadyCompleted = studiedTodaySeconds >= routine.durationSeconds;
    const next: WifeyState = {
      ...wifeyState,
      activeRoutineId: routine.id,
      activeDateKey: localTodayKey,
      dailyHistory: {
        ...wifeyState.dailyHistory,
        [localTodayKey]: {
          dateKey: localTodayKey,
          routineId: routine.id,
          targetSeconds: routine.durationSeconds,
          completedAt: alreadyCompleted ? new Date().toISOString() : null,
        },
      },
      updatedAt: new Date().toISOString(),
    };

    setWifeyState(next);
    setSelectedRoutineId(routine.id);

    try {
      await saveWifeyState(next);
      // Apply routine focus/break preset only when Focus Timer is idle so active sessions stay untouched
      if (!activePomodoro || activePomodoro.status === 'idle') {
        await setPomodoroCustomDurations(routine.defaultFocusMinutes, routine.defaultBreakMinutes);
      }
      addToast({
        title: `WIFEY active: ${routine.title}`,
        description: `Daily target ${formatSecondsHms(routine.durationSeconds)}`,
        tone: 'success',
      });
      if (openTimer) {
        setTab('timer');
      }
    } catch (err) {
      addToast({ title: err instanceof Error ? err.message : 'Failed to activate routine.', tone: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[280px] items-center justify-center rounded-3xl border border-[#22302B] bg-[#0D1311]">
        <p className="text-sm text-[#98A6A2]">Loading WIFEY routines...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B4D580]">
            <Heart className="h-3.5 w-3.5 fill-[#B4D580]" />
            <span>WIFEY · Daily Study Control</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F6F4] sm:text-3xl">
            {tab === 'routines' ? '17 Study Routines' : 'Focus Timer'}
          </h1>
          <p className="mt-1 text-sm text-[#98A6A2]">
            {formatLocalDateReadable(localTodayKey)} · Selecting a routine sets your Focus Timer’s cumulative daily study target.
          </p>
        </div>

        <div className="inline-flex rounded-2xl border border-[#22302B] bg-[#0D1311] p-1">
          <button
            type="button"
            onClick={() => setTab('routines')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'routines'
                ? 'bg-[#B4D580] text-[#000000]'
                : 'text-[#98A6A2] hover:text-[#F3F6F4]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${tab === 'routines' ? 'fill-[#000000]' : ''}`} />
            Routines (17)
          </button>
          <button
            type="button"
            onClick={() => setTab('timer')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'timer'
                ? 'bg-[#B4D580] text-[#000000]'
                : 'text-[#98A6A2] hover:text-[#F3F6F4]'
            }`}
          >
            <Timer className="h-3.5 w-3.5" />
            Focus Timer
          </button>
        </div>
      </div>

      {/* Live Daily Target Bar */}
      <div
        className={`rounded-3xl p-5 sm:p-6 ${
          activeRoutine
            ? targetCompleted
              ? 'bg-[#B4D580] text-[#000000]'
              : 'border border-[#B4D580]/40 bg-[#0B2E33] text-[#F3F6F4]'
            : 'border border-[#22302B] bg-[#0D1311] text-[#F3F6F4]'
        }`}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-xs font-semibold uppercase tracking-wider ${
                  activeRoutine && targetCompleted ? 'text-[#000000]/75' : 'text-[#B4D580]'
                }`}
              >
                {activeRoutine ? 'Active Routine Today' : 'No Routine Selected Today'}
              </span>
              {activeRoutine && targetCompleted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#000000] px-2.5 py-0.5 text-[11px] font-semibold text-[#B4D580]">
                  <CheckCircle2 className="h-3 w-3" /> Target Complete
                </span>
              )}
            </div>
            <h2 className="mt-1 text-xl font-bold tracking-tight">
              {activeRoutine
                ? activeRoutine.title
                : 'Select one of the 17 routines below to set today’s study target'}
            </h2>
            {activeRoutine && (
              <div className="mt-3">
                <div
                  className={`h-2 w-full overflow-hidden rounded-full ${
                    targetCompleted ? 'orca-hatch-track-light' : 'orca-hatch-track'
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      targetCompleted ? 'bg-[#000000]' : 'bg-[#B4D580]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:shrink-0">
            <div
              className={`rounded-2xl px-3.5 py-2.5 ${
                activeRoutine && targetCompleted ? 'bg-[#000000]/10' : 'bg-[#000000]/35'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                Daily Target
              </div>
              <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                {activeRoutine ? formatSecondsHms(targetSeconds) : '—'}
              </div>
            </div>
            <div
              className={`rounded-2xl px-3.5 py-2.5 ${
                activeRoutine && targetCompleted ? 'bg-[#000000]/10' : 'bg-[#000000]/35'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                Studied Today
              </div>
              <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                {formatSecondsHms(studiedTodaySeconds)}
              </div>
            </div>
            <div
              className={`rounded-2xl px-3.5 py-2.5 ${
                activeRoutine && targetCompleted ? 'bg-[#000000]/10' : 'bg-[#000000]/35'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                Remaining
              </div>
              <div
                className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
                  activeRoutine && !targetCompleted ? 'text-[#B4D580]' : ''
                }`}
              >
                {activeRoutine ? formatSecondsHms(remainingSeconds) : '—'}
              </div>
            </div>
            <div
              className={`rounded-2xl px-3.5 py-2.5 ${
                activeRoutine && targetCompleted ? 'bg-[#000000]/10' : 'bg-[#000000]/35'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                Lifetime Total
              </div>
              <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                {formatSecondsHms(lifetimeStudySeconds)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {tab === 'timer' ? (
        <PomodoroView />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* 17 Routine Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:col-span-7">
            {WIFEY_ROUTINES.map((routine) => {
              const isSelected = selectedRoutine.id === routine.id;
              const isActiveToday = activeRoutine?.id === routine.id;
              return (
                <button
                  key={routine.id}
                  type="button"
                  onClick={() => setSelectedRoutineId(routine.id)}
                  className={`flex flex-col rounded-3xl border p-4 text-left transition-all ${
                    isActiveToday
                      ? 'border-[#B4D580] bg-[#0B2E33]/75 ring-1 ring-[#B4D580]/40'
                      : isSelected
                        ? 'border-[#B4D580]/60 bg-[#121A18]'
                        : 'border-[#22302B] bg-[#0D1311] hover:border-[#3A4F48]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-semibold tabular-nums text-[#6F807B]">
                      #{String(routine.order).padStart(2, '0')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isActiveToday && (
                        <span className="rounded-full bg-[#B4D580] px-2 py-0.5 text-[10px] font-bold text-[#000000]">
                          Active
                        </span>
                      )}
                      {routine.badge && !isActiveToday && (
                        <span className="rounded-full bg-[#0B2E33] px-2 py-0.5 text-[10px] font-semibold text-[#B4D580]">
                          {routine.badge}
                        </span>
                      )}
                    </div>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold leading-snug text-[#F3F6F4]">
                    {routine.title}
                  </h3>
                  <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-[#B4D580]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{routine.durationLabel}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#98A6A2]">
                    {routine.wakeUp && (
                      <span className="inline-flex items-center gap-1">
                        <Sun className="h-3 w-3" /> {routine.wakeUp}
                      </span>
                    )}
                    {routine.sleep && (
                      <span className="inline-flex items-center gap-1">
                        <Moon className="h-3 w-3" /> {routine.sleep}
                      </span>
                    )}
                    {routine.examTime && (
                      <span className="inline-flex items-center gap-1">
                        <ClipboardList className="h-3 w-3" /> Exam {routine.examTime}
                      </span>
                    )}
                    {routine.startNote && <span>Start: Immediately</span>}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail & Activate Panel */}
          <div className="xl:col-span-5">
            <div className="sticky top-6 rounded-3xl border border-[#22302B] bg-[#0D1311] p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#0B2E33] px-2.5 py-1 text-[11px] font-semibold text-[#B4D580]">
                  Routine {selectedRoutine.order} of 17
                </span>
                <span className="font-mono text-xs font-bold tabular-nums text-[#98A6A2]">
                  {formatSecondsHms(selectedRoutine.durationSeconds)}
                </span>
              </div>

              <h2 className="mt-3 text-xl font-bold text-[#F3F6F4]">{selectedRoutine.title}</h2>

              <div className="mt-4 space-y-4">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6F807B]">
                    Purpose
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-[#D8E2DE]">
                    {selectedRoutine.purpose}
                  </p>
                </div>

                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6F807B]">
                    {selectedRoutine.detailsLabel}
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {selectedRoutine.details.map((line, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-[#D8E2DE]">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B4D580]" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-[#141D1A] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6F807B]">
                      Study Duration
                    </div>
                    <div className="mt-1 text-sm font-bold text-[#B4D580]">
                      {selectedRoutine.durationLabel}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#141D1A] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6F807B]">
                      Focus / Break Cycle
                    </div>
                    <div className="mt-1 text-sm font-bold text-[#F3F6F4]">
                      {selectedRoutine.defaultFocusMinutes}m / {selectedRoutine.defaultBreakMinutes}m
                    </div>
                  </div>
                  {selectedRoutine.wakeUp && (
                    <div className="rounded-2xl bg-[#141D1A] p-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6F807B]">
                        Wake-Up
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#F3F6F4]">
                        {selectedRoutine.wakeUp}
                      </div>
                    </div>
                  )}
                  {selectedRoutine.sleep && (
                    <div className="rounded-2xl bg-[#141D1A] p-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6F807B]">
                        Sleep
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#F3F6F4]">
                        {selectedRoutine.sleep}
                      </div>
                    </div>
                  )}
                  {selectedRoutine.examTime && (
                    <div className="col-span-2 rounded-2xl bg-[#0B2E33]/70 p-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#B4D580]">
                        Examination Time
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#F3F6F4]">
                        {selectedRoutine.examTime}
                      </div>
                    </div>
                  )}
                  {selectedRoutine.startNote && (
                    <div className="col-span-2 rounded-2xl bg-[#0B2E33]/70 p-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#B4D580]">
                        Start
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#F3F6F4]">
                        {selectedRoutine.startNote}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => handleActivateRoutine(selectedRoutine.id, false)}
                    className="flex-1 rounded-2xl bg-[#B4D580] px-4 py-3 text-sm font-bold text-[#000000] transition-opacity hover:opacity-90"
                  >
                    {activeRoutine?.id === selectedRoutine.id
                      ? 'Active for Today'
                      : 'Set as Today’s Target'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleActivateRoutine(selectedRoutine.id, true)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#B4D580]/50 bg-[#0B2E33] px-4 py-3 text-sm font-semibold text-[#B4D580] transition-colors hover:bg-[#103E44]"
                  >
                    <Play className="h-4 w-4" />
                    Start Timer
                  </button>
                </div>

                <p className="text-[11px] leading-relaxed text-[#6F807B]">
                  Switching routines recalculates remaining study time using today’s already completed actual study time without erasing history.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
