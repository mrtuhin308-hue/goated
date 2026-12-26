import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  GraduationCap,
  Info,
  ListChecks,
  Lock,
  Play,
  Square,
  Stethoscope,
} from 'lucide-react';
import {
  FIXED_EXAMS,
  FIXED_EXAM_GROUPS,
  FixedExamDef,
  SOURCE_LIMITATION_NOTE,
} from '../../constants/fixedExams';
import { formatSecondsHms } from '../../constants/wifeyRoutines';
import { useStudy } from '../../context/StudyContext';
import {
  createInitialFixedExamState,
  loadFixedExamState,
  saveFixedExamState,
} from '../../services/storage';
import {
  ActiveFixedExamSession,
  FixedExamAttemptRecord,
  FixedExamComponentMark,
  FixedExamGroup,
  FixedExamState,
} from '../../types/study';
import { ExamHistoryAnalytics } from './ExamHistoryAnalytics';

const ACTIVE_SESSION_MIRROR_KEY = 'orca_fixed_exam_active_session';

function readMirroredSession(): ActiveFixedExamSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_MIRROR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveFixedExamSession;
    if (parsed && parsed.sessionId && typeof parsed.endsAtMs === 'number') {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeMirroredSession(session: ActiveFixedExamSession | null) {
  try {
    if (!session) {
      localStorage.removeItem(ACTIVE_SESSION_MIRROR_KEY);
    } else {
      localStorage.setItem(ACTIVE_SESSION_MIRROR_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

function groupIcon(group: FixedExamGroup) {
  switch (group) {
    case 'medical_engineering':
      return Stethoscope;
    case 'general_science':
      return GraduationCap;
    case 'private_other':
      return Building2;
    case 'hsc_board':
      return BookOpen;
  }
}

export const ExamView: React.FC = () => {
  const { addToast, requestConfirm } = useStudy();
  const [state, setState] = useState<FixedExamState>(() => createInitialFixedExamState());
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'exams' | 'history'>('exams');

  // Selected locked variant per multi-variant card (BUET, BRAC, HSC MCQ, HSC CQ)
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({
    buet: 'buet_standard',
    brac: 'brac_english_mcq',
    hsc_mcq: 'hsc_mcq_general',
    hsc_cq: 'hsc_cq_general',
  });

  // Live wall-clock tick for timestamp-based countdown
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Result entry inputs keyed by component.id
  const [markInputs, setMarkInputs] = useState<Record<string, string>>({});
  const [markErrors, setMarkErrors] = useState<Record<string, string>>({});
  const [resultError, setResultError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const persistState = useCallback(async (next: FixedExamState) => {
    setState(next);
    writeMirroredSession(next.activeSession);
    try {
      await saveFixedExamState(next);
    } catch (err) {
      addToast({
        title: err instanceof Error ? err.message : 'Failed to save exam state.',
        tone: 'error',
      });
    }
  }, [addToast]);

  // Initial load from IndexedDB + reconcile mirrored active session (survives fast refresh/reopen)
  useEffect(() => {
    let active = true;
    loadFixedExamState()
      .then(async (loaded) => {
        if (!active) return;
        const mirror = readMirroredSession();
        let activeSession = loaded.activeSession || mirror;

        // Immediately transition to awaiting_result if deadline already passed while away
        if (activeSession && activeSession.status === 'running' && Date.now() >= activeSession.endsAtMs) {
          activeSession = {
            ...activeSession,
            status: 'awaiting_result',
            endedEarly: false,
            endedAtMs: activeSession.endsAtMs,
          };
          const updated: FixedExamState = {
            ...loaded,
            activeSession,
            updatedAt: new Date().toISOString(),
          };
          setState(updated);
          writeMirroredSession(activeSession);
          await saveFixedExamState(updated);
        } else {
          setState({ ...loaded, activeSession });
          writeMirroredSession(activeSession);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        const mirror = readMirroredSession();
        if (mirror) {
          setState((prev) => ({ ...prev, activeSession: mirror }));
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeSession = state.activeSession;

  // Timestamp-based countdown interval: auto-ends exam precisely when Date.now() >= endsAtMs
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running') return;

    const check = () => {
      const current = Date.now();
      setNowMs(current);
      if (current >= activeSession.endsAtMs) {
        const finished: ActiveFixedExamSession = {
          ...activeSession,
          status: 'awaiting_result',
          endedEarly: false,
          endedAtMs: activeSession.endsAtMs,
        };
        void persistState({
          ...state,
          activeSession: finished,
          updatedAt: new Date().toISOString(),
        });
        addToast({
          title: 'Time is up!',
          description: `${activeSession.examName} ended automatically. Enter your obtained marks.`,
          tone: 'info',
        });
      }
    };

    check();
    const timerId = window.setInterval(check, 250);
    return () => window.clearInterval(timerId);
  }, [activeSession, persistState, state, addToast]);

  // Clear mark inputs whenever entering a new awaiting_result session
  useEffect(() => {
    if (activeSession?.status === 'awaiting_result') {
      const initial: Record<string, string> = {};
      for (const comp of activeSession.components) {
        initial[comp.id] = '';
      }
      setMarkInputs(initial);
      setMarkErrors({});
      setResultError(null);
    }
  }, [activeSession?.sessionId, activeSession?.status]);

  const handleStartExam = async (exam: FixedExamDef) => {
    if (activeSession) {
      addToast({
        title: 'An exam session is already active',
        description: 'Finish or submit marks for the current exam before starting another.',
        tone: 'info',
      });
      return;
    }

    const chosenVariantId = selectedVariants[exam.id] || exam.variants[0].id;
    const variant = exam.variants.find((v) => v.id === chosenVariantId) || exam.variants[0];
    const startedAtMs = Date.now();
    const endsAtMs = startedAtMs + variant.durationMinutes * 60 * 1000;

    const session: ActiveFixedExamSession = {
      sessionId: `fx_${startedAtMs}_${Math.random().toString(36).slice(2, 7)}`,
      examId: exam.id,
      examName: exam.name,
      variantId: variant.id,
      variantLabel: variant.label,
      group: exam.group,
      formatLabel: variant.formatLabel,
      durationMinutes: variant.durationMinutes,
      totalMaxMarks: variant.totalMaxMarks,
      components: variant.components.map((c) => ({
        id: c.id,
        label: c.label,
        maxMarks: c.maxMarks,
      })),
      startedAtMs,
      endsAtMs,
      status: 'running',
      endedEarly: false,
      endedAtMs: null,
    };

    setNowMs(startedAtMs);
    await persistState({
      ...state,
      activeSession: session,
      updatedAt: new Date(startedAtMs).toISOString(),
    });
    addToast({
      title: `${exam.name} started`,
      description: `Locked duration: ${variant.durationDisplay}`,
      tone: 'success',
    });
  };

  const handleFinishEarly = () => {
    if (!activeSession || activeSession.status !== 'running') return;
    requestConfirm({
      title: 'Finish exam early?',
      message: `End "${activeSession.examName}" now and move to the obtained marks entry screen? You will not be able to resume this countdown.`,
      confirmLabel: 'Finish Exam',
      onConfirm: async () => {
        const now = Date.now();
        const ended: ActiveFixedExamSession = {
          ...activeSession,
          status: 'awaiting_result',
          endedEarly: true,
          endedAtMs: Math.min(now, activeSession.endsAtMs),
        };
        await persistState({
          ...state,
          activeSession: ended,
          updatedAt: new Date(now).toISOString(),
        });
      },
    });
  };

  const handleSubmitResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || activeSession.status !== 'awaiting_result' || submitting) return;

    const nextErrors: Record<string, string> = {};
    const resolvedComponents: FixedExamComponentMark[] = [];
    let totalObtained = 0;

    for (const comp of activeSession.components) {
      const raw = (markInputs[comp.id] ?? '').trim();
      if (raw === '') {
        nextErrors[comp.id] = 'Required. Enter obtained marks.';
        continue;
      }
      if (!/^-?\d+(\.\d+)?$/.test(raw)) {
        nextErrors[comp.id] = 'Numeric marks only.';
        continue;
      }
      const val = Number(raw);
      if (!Number.isFinite(val)) {
        nextErrors[comp.id] = 'Enter a valid number.';
        continue;
      }
      if (val < 0) {
        nextErrors[comp.id] = 'Marks cannot be negative.';
        continue;
      }
      if (val > comp.maxMarks) {
        nextErrors[comp.id] = `Cannot exceed fixed maximum (${comp.maxMarks}).`;
        continue;
      }
      resolvedComponents.push({
        id: comp.id,
        label: comp.label,
        maxMarks: comp.maxMarks,
        obtainedMarks: val,
      });
      totalObtained += val;
    }

    setMarkErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setResultError('Please fix the highlighted marks before saving.');
      return;
    }

    setResultError(null);
    setSubmitting(true);

    try {
      const endedMs = activeSession.endedAtMs ?? Date.now();
      const elapsedSeconds = Math.max(
        0,
        Math.min(
          activeSession.durationMinutes * 60,
          Math.floor((endedMs - activeSession.startedAtMs) / 1000)
        )
      );
      const maxMarks = activeSession.totalMaxMarks;
      const percentage = maxMarks > 0 ? (totalObtained / maxMarks) * 100 : 0;

      const record: FixedExamAttemptRecord = {
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        examId: activeSession.examId,
        examName: activeSession.examName,
        variantId: activeSession.variantId,
        variantLabel: activeSession.variantLabel,
        group: activeSession.group,
        formatLabel: activeSession.formatLabel,
        durationMinutes: activeSession.durationMinutes,
        elapsedSeconds,
        endedEarly: activeSession.endedEarly,
        completionStatus: activeSession.endedEarly ? 'ended_early' : 'time_up',
        maxMarks,
        obtainedMarks: Number(totalObtained.toFixed(2)),
        percentage: Number(percentage.toFixed(2)),
        components: resolvedComponents,
        startedAt: new Date(activeSession.startedAtMs).toISOString(),
        completedAt: new Date().toISOString(),
      };

      const nextState: FixedExamState = {
        ...state,
        activeSession: null,
        attempts: [record, ...state.attempts], // ALWAYS append new record; never overwrite older attempts
        updatedAt: new Date().toISOString(),
      };

      await persistState(nextState);
      setTab('history');
      addToast({
        title: `Result saved: ${record.obtainedMarks}/${record.maxMarks} (${record.percentage.toFixed(1)}%)`,
        description: `${record.examName} added to your attempt history.`,
        tone: 'success',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Live preview sum & percentage for result entry screen
  const livePreview = useMemo(() => {
    if (!activeSession || activeSession.status !== 'awaiting_result') return null;
    let sum = 0;
    let anyValid = false;
    for (const comp of activeSession.components) {
      const val = Number((markInputs[comp.id] ?? '').trim());
      if (Number.isFinite(val) && val >= 0 && val <= comp.maxMarks && (markInputs[comp.id] ?? '').trim() !== '') {
        sum += val;
        anyValid = true;
      }
    }
    const pct = activeSession.totalMaxMarks > 0 ? (sum / activeSession.totalMaxMarks) * 100 : 0;
    return { sum, max: activeSession.totalMaxMarks, pct, anyValid };
  }, [activeSession, markInputs]);

  // Attempt counts per examId for card badges
  const attemptCountsByExam = useMemo(() => {
    const map: Record<string, { count: number; bestPct: number }> = {};
    for (const a of state.attempts) {
      if (!map[a.examId]) {
        map[a.examId] = { count: 1, bestPct: a.percentage };
      } else {
        map[a.examId].count += 1;
        if (a.percentage > map[a.examId].bestPct) {
          map[a.examId].bestPct = a.percentage;
        }
      }
    }
    return map;
  }, [state.attempts]);

  if (loading) {
    return (
      <div className="flex min-h-[280px] items-center justify-center rounded-3xl border border-[#22302B] bg-[#0D1311]">
        <p className="text-sm text-[#98A6A2]">Loading Fixed Exam System...</p>
      </div>
    );
  }

  // ========================
  // 1. ACTIVE COUNTDOWN VIEW
  // ========================
  if (activeSession && activeSession.status === 'running') {
    const remainingSeconds = Math.max(0, Math.ceil((activeSession.endsAtMs - nowMs) / 1000));
    const totalSeconds = activeSession.durationMinutes * 60;
    const elapsedPct = Math.min(100, Math.max(0, ((totalSeconds - remainingSeconds) / totalSeconds) * 100));
    const isUrgent = remainingSeconds <= 300; // last 5 minutes

    return (
      <div className="mx-auto max-w-3xl space-y-6 pb-8">
        <div className="rounded-3xl border border-[#B4D580]/50 bg-[#0B2E33] p-6 text-[#F3F6F4] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B4D580] px-3 py-1 text-xs font-bold text-[#000000]">
              <Lock className="h-3 w-3" /> Exam In Progress · Fixed Rules
            </span>
            <span className="text-xs font-medium text-[#D0E4A8]">
              {activeSession.formatLabel}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {activeSession.examName}
          </h1>
          <p className="mt-1 text-sm text-[#C6D5CF]">
            {activeSession.variantLabel} · Maximum Marks:{' '}
            <strong className="text-[#B4D580]">{activeSession.totalMaxMarks}</strong> · Fixed Duration:{' '}
            <strong className="text-[#B4D580]">{activeSession.durationMinutes} min</strong>
          </p>

          {/* Locked Countdown Clock */}
          <div className="my-8 rounded-3xl border border-[#B4D580]/25 bg-[#000000]/55 px-6 py-10 text-center">
            <div className="text-xs font-semibold uppercase tracking-widest text-[#98A6A2]">
              Remaining Time
            </div>
            <div
              className={`mt-2 font-mono text-5xl font-black tracking-tight tabular-nums sm:text-7xl ${
                isUrgent ? 'text-amber-300' : 'text-[#B4D580]'
              }`}
            >
              {formatSecondsHms(remainingSeconds)}
            </div>
            <div className="mx-auto mt-6 max-w-md orca-hatch-track h-2.5 overflow-hidden rounded-full">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isUrgent ? 'bg-amber-300' : 'bg-[#B4D580]'
                }`}
                style={{ width: `${elapsedPct}%` }}
              />
            </div>
            <p className="mt-3 text-xs text-[#8C9C97]">
              Countdown is timestamp-locked. Refreshing or switching tabs will not reset the timer.
            </p>
          </div>

          {/* Fixed Components Preview (read-only) */}
          {activeSession.components.length > 1 && (
            <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeSession.components.map((comp) => (
                <div
                  key={comp.id}
                  className="rounded-2xl border border-[#B4D580]/20 bg-[#000000]/35 px-4 py-3"
                >
                  <div className="text-xs text-[#98A6A2]">{comp.label}</div>
                  <div className="mt-0.5 text-lg font-bold tabular-nums text-[#F3F6F4]">
                    Max {comp.maxMarks} marks
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#98A6A2]">
              When time reaches 00:00:00, the exam ends automatically and opens result entry.
            </p>
            <button
              type="button"
              onClick={handleFinishEarly}
              className="inline-flex items-center gap-2 rounded-full bg-[#B4D580] px-5 py-3 text-sm font-bold text-[#000000] transition-opacity hover:opacity-90"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Finish Exam
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ========================
  // 2. RESULT ENTRY VIEW (Marks Only — No Upload / Auto-Grading)
  // ========================
  if (activeSession && activeSession.status === 'awaiting_result') {
    return (
      <div className="mx-auto max-w-2xl space-y-6 pb-8">
        <form
          onSubmit={handleSubmitResult}
          className="rounded-3xl border border-[#B4D580]/50 bg-[#0D1311] p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B4D580] px-3 py-1 text-xs font-bold text-[#000000]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {activeSession.endedEarly ? 'Exam Finished Early' : 'Time Up — Exam Complete'}
            </span>
            <span className="rounded-full bg-[#0B2E33] px-3 py-1 text-xs font-semibold text-[#B4D580]">
              Result Entry
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold text-[#F3F6F4]">
            {activeSession.examName}
          </h1>
          <p className="mt-1 text-sm text-[#98A6A2]">
            {activeSession.variantLabel} · Enter only the marks you obtained. Maximum marks are locked.
          </p>

          <div className="mt-6 space-y-4">
            {activeSession.components.map((comp) => (
              <div
                key={comp.id}
                className="rounded-2xl border border-[#22302B] bg-[#111816] p-4"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor={`mark_${comp.id}`}
                    className="text-sm font-semibold text-[#F3F6F4]"
                  >
                    {comp.label}
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#0B2E33] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#B4D580]">
                    <Lock className="h-3 w-3" /> Out of {comp.maxMarks}
                  </span>
                </div>
                <input
                  id={`mark_${comp.id}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={comp.maxMarks}
                  step="any"
                  value={markInputs[comp.id] ?? ''}
                  onChange={(e) => {
                    setMarkInputs((prev) => ({ ...prev, [comp.id]: e.target.value }));
                    setMarkErrors((prev) => ({ ...prev, [comp.id]: '' }));
                  }}
                  placeholder={`0 – ${comp.maxMarks}`}
                  className={`w-full rounded-xl border bg-[#090D0C] px-4 py-3 text-base font-bold tabular-nums text-[#F3F6F4] placeholder-[#5B6B66] focus:outline-none ${
                    markErrors[comp.id]
                      ? 'border-red-500/70'
                      : 'border-[#22302B] focus:border-[#B4D580]'
                  }`}
                />
                {markErrors[comp.id] && (
                  <p className="mt-1.5 text-xs text-red-300">{markErrors[comp.id]}</p>
                )}
              </div>
            ))}
          </div>

          {/* Live Calculated Total & Percentage */}
          {livePreview && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0B2E33]/75 px-5 py-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B4D580]">
                  Calculated Total
                </div>
                <div className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#F3F6F4]">
                  {livePreview.anyValid ? livePreview.sum : '—'}{' '}
                  <span className="text-sm font-normal text-[#98A6A2]">
                    / {livePreview.max}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B4D580]">
                  Percentage
                </div>
                <div className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#B4D580]">
                  {livePreview.anyValid ? `${livePreview.pct.toFixed(1)}%` : '—'}
                </div>
              </div>
            </div>
          )}

          {resultError && (
            <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
              {resultError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#B4D580] px-5 py-3.5 text-sm font-bold text-[#000000] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Award className="h-4 w-4" />
            {submitting ? 'Saving Result...' : 'Save Result to History'}
          </button>
        </form>
      </div>
    );
  }

  // ========================
  // 3. MAIN FIXED EXAM SYSTEM CATALOG & ANALYTICS
  // ========================
  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B4D580]">
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Fixed Exam System · 2026–27 Source Rules</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F6F4] sm:text-3xl">
            Exam
          </h1>
          <p className="mt-1 text-sm text-[#98A6A2]">
            All 17 admission exams, BRAC English components, and separate HSC MCQ & CQ exams with locked PDF rules.
          </p>
        </div>

        <div className="inline-flex self-start rounded-2xl border border-[#22302B] bg-[#0D1311] p-1 sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('exams')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'exams'
                ? 'bg-[#B4D580] text-[#000000]'
                : 'text-[#98A6A2] hover:text-[#F3F6F4]'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Fixed Exams ({FIXED_EXAMS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'history'
                ? 'bg-[#B4D580] text-[#000000]'
                : 'text-[#98A6A2] hover:text-[#F3F6F4]'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Results & Analytics ({state.attempts.length})
          </button>
        </div>
      </div>

      {tab === 'history' ? (
        <ExamHistoryAnalytics attempts={state.attempts} />
      ) : (
        <div className="space-y-8">
          {FIXED_EXAM_GROUPS.map((groupMeta) => {
            const GroupIcon = groupIcon(groupMeta.id);
            const groupExams = FIXED_EXAMS.filter((e) => e.group === groupMeta.id);

            return (
              <section key={groupMeta.id} className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0B2E33] text-[#B4D580]">
                    <GroupIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#F3F6F4]">
                      {groupMeta.title}{' '}
                      <span className="text-sm font-medium text-[#B4D580]">
                        · {groupMeta.banglaTitle}
                      </span>
                    </h2>
                    <p className="text-xs text-[#98A6A2]">{groupMeta.subtitle}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {groupExams.map((exam) => {
                    const hasMultiple = exam.variants.length > 1;
                    const activeVariantId = selectedVariants[exam.id] || exam.variants[0].id;
                    const activeVariant =
                      exam.variants.find((v) => v.id === activeVariantId) || exam.variants[0];
                    const stat = attemptCountsByExam[exam.id];

                    return (
                      <div
                        key={exam.id}
                        className="flex flex-col justify-between rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 transition-colors hover:border-[#B4D580]/55"
                      >
                        <div>
                          {/* Top Row: Number / Badges */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {exam.numberLabel && (
                                <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-[#0B2E33] px-2 text-[11px] font-bold tabular-nums text-[#B4D580]">
                                  #{exam.numberLabel}
                                </span>
                              )}
                              {exam.previousYearNote && (
                                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  Previous-Year Info
                                </span>
                              )}
                              {exam.partialSectionOnly && (
                                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  English Section Only
                                </span>
                              )}
                              {stat && (
                                <span className="rounded-full bg-[#B4D580]/15 px-2.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#B4D580]">
                                  {stat.count} attempt{stat.count === 1 ? '' : 's'} · Best{' '}
                                  {stat.bestPct.toFixed(0)}%
                                </span>
                              )}
                            </div>
                            <span
                              title="Rules are locked from the authoritative PDF"
                              className="shrink-0 text-[#6F807B]"
                            >
                              <Lock className="h-3.5 w-3.5" />
                            </span>
                          </div>

                          {/* Exam Name */}
                          <h3 className="mt-3 text-lg font-bold text-[#F3F6F4]">{exam.name}</h3>
                          <p className="text-xs text-[#98A6A2]">{exam.banglaName}</p>

                          {/* Locked Variant Picker for BUET / BRAC / HSC MCQ / HSC CQ */}
                          {hasMultiple && (
                            <div className="mt-3.5 space-y-1.5">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6F807B]">
                                Select Fixed Format
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {exam.variants.map((variant) => {
                                  const selected = variant.id === activeVariant.id;
                                  return (
                                    <button
                                      key={variant.id}
                                      type="button"
                                      onClick={() =>
                                        setSelectedVariants((prev) => ({
                                          ...prev,
                                          [exam.id]: variant.id,
                                        }))
                                      }
                                      className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                        selected
                                          ? 'bg-[#B4D580] text-[#000000]'
                                          : 'border border-[#22302B] bg-[#141D1A] text-[#C6D5CF] hover:border-[#B4D580]/50'
                                      }`}
                                    >
                                      {variant.shortLabel || variant.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Fixed Rules Strip */}
                          <div className="mt-4 grid grid-cols-2 gap-2.5">
                            <div className="rounded-2xl bg-[#141D1A] px-3 py-2.5">
                              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#6F807B]">
                                <Clock className="h-3 w-3" /> Duration
                              </div>
                              <div className="mt-0.5 text-sm font-bold tabular-nums text-[#F3F6F4]">
                                {activeVariant.durationDisplay}
                              </div>
                            </div>
                            <div className="rounded-2xl bg-[#141D1A] px-3 py-2.5">
                              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#6F807B]">
                                <Award className="h-3 w-3" /> Max Marks
                              </div>
                              <div className="mt-0.5 text-sm font-bold tabular-nums text-[#B4D580]">
                                {activeVariant.totalMaxMarks}
                              </div>
                            </div>
                          </div>

                          {/* Format & Components */}
                          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="inline-flex items-center gap-1 rounded-xl bg-[#0B2E33]/70 px-2.5 py-1 font-semibold text-[#D8E2DE]">
                              {activeVariant.formatLabel.toLowerCase().includes('written') &&
                              !activeVariant.formatLabel.toLowerCase().includes('mcq') ? (
                                <FileText className="h-3 w-3 text-[#B4D580]" />
                              ) : (
                                <ListChecks className="h-3 w-3 text-[#B4D580]" />
                              )}
                              {activeVariant.formatLabel}
                            </span>
                            {exam.questionCount && (
                              <span className="rounded-xl bg-[#141D1A] px-2.5 py-1 font-medium text-[#98A6A2]">
                                {exam.questionCount} questions
                              </span>
                            )}
                          </div>

                          {exam.footnote && (
                            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-[#8C9C97]">
                              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B4D580]" />
                              <span>{exam.footnote}</span>
                            </p>
                          )}
                        </div>

                        {/* Start Exam Action */}
                        <button
                          type="button"
                          onClick={() => handleStartExam(exam)}
                          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#B4D580] px-4 py-2.5 text-sm font-bold text-[#000000] transition-opacity hover:opacity-90"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          Start Exam
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Explicit Source Limitation Banner */}
          <div className="flex items-start gap-3 rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 text-xs leading-relaxed text-[#98A6A2]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <strong className="text-[#F3F6F4]">Source Limitation:</strong>{' '}
              {SOURCE_LIMITATION_NOTE}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
