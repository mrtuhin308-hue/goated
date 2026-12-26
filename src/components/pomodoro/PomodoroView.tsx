import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coffee,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Square,
  X,
} from 'lucide-react';
import { FLOURISH_CONFIG } from '../../constants/flourish';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { PaperKey, SubjectId } from '../../types/study';
import {
  addDaysToDateKey,
  formatDurationCompact,
  formatHmsMs,
  formatIsoDateTime,
  formatMmSs,
} from '../../utils/time';
import { FlourishTree } from './FlourishTree';
import {
  computePomodoroRemainingMs,
  FocusTimerPiPPortal,
  getPomodoroTargetSeconds,
  useFocusTimerPiP,
} from './FocusTimerPiP';

const SMART_BREAK_STEPS = [
  'Stand up and stretch shoulders, neck, and back',
  'Drink a full glass of water',
  'Look 20 feet away for 20 seconds to rest your eyes',
  'Avoid heavy social media scrolling before next cycle',
];

export const PomodoroView: React.FC = () => {
  const {
    chapters,
    topics,
    pomodoroRecords,
    activePomodoro,
    flourishState,
    settings,
    todayKey,
    getPomodoroElapsedSeconds,
    startPomodoro,
    pausePomodoro,
    resumePomodoro,
    resetPomodoro,
    skipPomodoroBreak,
    endPomodoroSession,
    setPomodoroLinkedChapter,
    setPomodoroLinkedTopic,
    setPomodoroSessionNotes,
    setPomodoroCustomDurations,
    updateFlourishCosmetics,
    registerFlushHandler,
    requestConfirm,
  } = useStudy();

  const [fullscreenFocus, setFullscreenFocus] = useState(false);
  const [checkedBreakItems, setCheckedBreakItems] = useState<number[]>([]);
  const mainMsReadoutRef = useRef<HTMLDivElement | null>(null);
  const fullscreenMsReadoutRef = useRef<HTMLDivElement | null>(null);

  const pip = useFocusTimerPiP(settings.theme);

  const mode = activePomodoro?.mode ?? 'focus';
  const isLongBreak = Boolean(mode === 'break' && activePomodoro?.isLongBreak);
  const status = activePomodoro?.status ?? 'idle';
  const focusMins = activePomodoro?.focusDurationMinutes ?? settings.pomodoroFocusMinutes ?? 50;
  const breakMins = isLongBreak
    ? activePomodoro?.longBreakDurationMinutes ?? Math.min(30, (activePomodoro?.breakDurationMinutes ?? settings.pomodoroBreakMinutes ?? 10) * 2)
    : activePomodoro?.breakDurationMinutes ?? settings.pomodoroBreakMinutes ?? 10;
  const targetSec = getPomodoroTargetSeconds(
    activePomodoro,
    settings.pomodoroFocusMinutes ?? 50,
    settings.pomodoroBreakMinutes ?? 10
  );
  const elapsedSec = getPomodoroElapsedSeconds();
  const remainingSec = Math.max(0, targetSec - elapsedSec);
  const activeSessionCreditedSec =
    activePomodoro?.activeFocusSessionId
      ? flourishState.awardedSessionSeconds?.[activePomodoro.activeFocusSessionId] ?? 0
      : 0;
  const liveExtraFocusSeconds =
    mode === 'focus' && status !== 'idle'
      ? Math.max(0, elapsedSec - activeSessionCreditedSec)
      : 0;
  const linkedChapterId = activePomodoro?.linkedChapterId ?? null;
  const linkedTopicId = activePomodoro?.linkedTopicId ?? null;
  const sessionNotes = activePomodoro?.sessionNotes ?? '';

  // Smooth high-resolution HH:MM:SS.mmm update synchronized to the single authoritative deadline
  useEffect(() => {
    let anchorEpochMs = Date.now();
    let anchorPerfMs = performance.now();

    const paint = (epochMs: number) => {
      const text = formatHmsMs(computePomodoroRemainingMs(activePomodoro, targetSec, epochMs));
      if (mainMsReadoutRef.current) mainMsReadoutRef.current.textContent = text;
      if (fullscreenMsReadoutRef.current) fullscreenMsReadoutRef.current.textContent = text;
    };

    paint(anchorEpochMs);
    if (status !== 'running') return;

    let rafId = 0;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const estimated = anchorEpochMs + (performance.now() - anchorPerfMs);
      const wall = Date.now();
      if (Math.abs(wall - estimated) > 250) {
        anchorEpochMs = wall;
        anchorPerfMs = performance.now();
        paint(wall);
      } else {
        paint(estimated);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [activePomodoro, status, targetSec, fullscreenFocus]);

  const linkedChapter = useMemo(
    () => (linkedChapterId ? chapters.find((c) => c.id === linkedChapterId) || null : null),
    [chapters, linkedChapterId]
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState<SubjectId | ''>(
    linkedChapter?.subjectId ?? ''
  );
  const [selectedPaperKey, setSelectedPaperKey] = useState<PaperKey>(
    linkedChapter?.paperKey ?? 'paper_1'
  );

  useEffect(() => {
    if (linkedChapter) {
      setSelectedSubjectId(linkedChapter.subjectId);
      setSelectedPaperKey(linkedChapter.paperKey);
    } else if (!linkedChapterId && status !== 'idle') {
      setSelectedSubjectId('');
    }
  }, [linkedChapter, linkedChapterId, status]);

  const [customFocusInput, setCustomFocusInput] = useState(String(focusMins));
  const [customBreakInput, setCustomBreakInput] = useState(String(breakMins));

  useEffect(() => {
    setCustomFocusInput(String(focusMins));
    setCustomBreakInput(String(breakMins));
  }, [focusMins, breakMins]);

  // Debounced auto-save + flush for session notes
  const [notesDraft, setNotesDraft] = useState(sessionNotes);
  const notesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyNotesRef = useRef<string | null>(null);

  useEffect(() => {
    if (dirtyNotesRef.current === null) {
      setNotesDraft(sessionNotes);
    }
  }, [sessionNotes]);

  const flushNotes = useCallback(async () => {
    if (notesTimerRef.current) {
      clearTimeout(notesTimerRef.current);
      notesTimerRef.current = null;
    }
    const pending = dirtyNotesRef.current;
    if (pending === null) return;
    dirtyNotesRef.current = null;
    await setPomodoroSessionNotes(pending);
  }, [setPomodoroSessionNotes]);

  const handleNotesChange = (val: string) => {
    setNotesDraft(val);
    dirtyNotesRef.current = val;
    if (notesTimerRef.current) clearTimeout(notesTimerRef.current);
    notesTimerRef.current = setTimeout(() => {
      void flushNotes();
    }, 450);
  };

  useEffect(() => {
    const unregister = registerFlushHandler(flushNotes);
    return () => {
      unregister();
      void flushNotes();
    };
  }, [flushNotes, registerFlushHandler]);

  const stats = useMemo(() => {
    const focusRecs = pomodoroRecords.filter((p) => p.mode === 'focus');
    const breakRecs = pomodoroRecords.filter((p) => p.mode === 'break');
    const completedFocus = focusRecs.filter((p) => p.completed).length;
    const totalFocusSec = focusRecs.reduce((s, p) => s + p.durationSeconds, 0);
    const totalBreakSec = breakRecs.reduce((s, p) => s + p.durationSeconds, 0);
    const todayCount = focusRecs.filter((p) => p.completed && p.dateKey === todayKey).length;
    const todayFocusSec = focusRecs
      .filter((p) => p.dateKey === todayKey)
      .reduce((s, p) => s + p.durationSeconds, 0);
    const todayBreakSec = breakRecs
      .filter((p) => p.dateKey === todayKey)
      .reduce((s, p) => s + p.durationSeconds, 0);
    const weekStartKey = addDaysToDateKey(todayKey, -6);
    const weekFocusSec = focusRecs
      .filter((p) => p.dateKey >= weekStartKey && p.dateKey <= todayKey)
      .reduce((s, p) => s + p.durationSeconds, 0);
    const weekCount = focusRecs.filter(
      (p) => p.completed && p.dateKey >= weekStartKey && p.dateKey <= todayKey
    ).length;

    return {
      completedFocus,
      totalFocusSec,
      totalBreakSec,
      todayCount,
      todayFocusSec,
      todayBreakSec,
      weekFocusSec,
      weekCount,
    };
  }, [pomodoroRecords, todayKey]);

  // Healthy study-break pacing guidance (non-intrusive)
  const continuousMinutesExceeded =
    mode === 'focus' &&
    status === 'running' &&
    elapsedSec >= FLOURISH_CONFIG.recommendedContinuousMinutesBeforeBreak * 60;
  const needsHydrationBreakReminder =
    stats.todayFocusSec >= 120 * 60 && stats.todayBreakSec < 10 * 60;

  const selectedSubject = selectedSubjectId ? SUBJECT_MAP[selectedSubjectId] : null;

  const filteredChapters = useMemo(() => {
    if (!selectedSubject) return [];
    const effectivePaper = selectedSubject.hasTwoPapers
      ? selectedPaperKey
      : selectedSubject.papers[0].key;
    return chapters
      .filter((c) => c.subjectId === selectedSubject.id && c.paperKey === effectivePaper)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt));
  }, [chapters, selectedPaperKey, selectedSubject]);

  const chapterTopics = useMemo(() => {
    if (!linkedChapterId) return [];
    return topics
      .filter((t) => t.chapterId === linkedChapterId && !t.archived)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt));
  }, [linkedChapterId, topics]);

  const linkedTopic = linkedTopicId
    ? topics.find((t) => t.id === linkedTopicId) || null
    : null;

  const handleSubjectChange = async (nextSubjectId: string) => {
    if (!nextSubjectId) {
      setSelectedSubjectId('');
      await setPomodoroLinkedChapter(null);
      return;
    }
    const sid = nextSubjectId as SubjectId;
    const subj = SUBJECT_MAP[sid];
    const defaultPaper = subj.papers[0].key;
    setSelectedSubjectId(sid);
    setSelectedPaperKey(defaultPaper);
    const matching = chapters
      .filter((c) => c.subjectId === sid && c.paperKey === defaultPaper)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt));
    await setPomodoroLinkedChapter(matching[0]?.id || null);
  };

  const handlePaperChange = async (nextPaper: PaperKey) => {
    setSelectedPaperKey(nextPaper);
    if (!selectedSubjectId) return;
    const matching = chapters
      .filter((c) => c.subjectId === selectedSubjectId && c.paperKey === nextPaper)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt));
    await setPomodoroLinkedChapter(matching[0]?.id || null);
  };

  const applyCustomDurations = async (nextFocusStr: string, nextBreakStr: string) => {
    if (status !== 'idle') return;
    const fParsed = parseInt(nextFocusStr, 10);
    const bParsed = parseInt(nextBreakStr, 10);
    if (Number.isNaN(fParsed) || Number.isNaN(bParsed)) return;
    const f = Math.max(5, Math.min(180, fParsed));
    const b = Math.max(1, Math.min(60, bParsed));
    await setPomodoroCustomDurations(f, b);
  };

  const toggleBreakStep = (idx: number) => {
    setCheckedBreakItems((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  return (
    <div className="space-y-6">
      {/* Full-Screen Distraction-Free Focus Overlay */}
      {fullscreenFocus && (
        <div className="fixed inset-0 z-50 bg-[#080D14] text-[#F1F5F9] flex flex-col items-center justify-between p-6 sm:p-10">
          <div className="w-full max-w-3xl flex items-center justify-between">
            <div className="text-xs text-[#94A3B8]">
              <span className="font-semibold text-[#22C55E] uppercase tracking-wider">
                {mode === 'focus'
                  ? 'Distraction-Free Focus'
                  : isLongBreak
                    ? 'Long Recovery Break'
                    : 'Recovery Break'}
              </span>
              {linkedChapter && <span> · {linkedChapter.title}</span>}
              {linkedTopic && <span> · {linkedTopic.title}</span>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void pip.togglePiP()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                  pip.pipOpen
                    ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
                    : 'border-[#1E3148] text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#22C55E]'
                }`}
              >
                <PictureInPicture2 className="w-3.5 h-3.5" />
                {pip.pipOpen ? 'Close PiP' : 'Float PiP'}
              </button>
              <button
                type="button"
                onClick={() => setFullscreenFocus(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[#1E3148] text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#22C55E]"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Exit Focus Screen
              </button>
            </div>
          </div>

          <div className="w-full max-w-xl text-center space-y-6">
            <div>
              <div className="font-mono-tabular text-7xl sm:text-8xl font-bold tracking-tight">
                {formatMmSs(remainingSec)}
              </div>
              <div
                ref={fullscreenMsReadoutRef}
                className="mt-2 font-mono-tabular text-sm sm:text-base font-medium text-[#94A3B8] tracking-wide"
              >
                {formatHmsMs(computePomodoroRemainingMs(activePomodoro, targetSec, Date.now()))}
              </div>
            </div>
            <div className="h-2 w-full rounded-full bg-[#101B2A] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  mode === 'focus' ? 'bg-[#22C55E]' : 'bg-sky-400'
                }`}
                style={{
                  width: `${Math.min(100, Math.round((elapsedSec / Math.max(1, targetSec)) * 100))}%`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {status === 'idle' && (
                <button
                  type="button"
                  onClick={async () => {
                    await flushNotes();
                    await startPomodoro(linkedChapterId, linkedTopicId);
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
                >
                  <Play className="w-4 h-4" />
                  Start Focus
                </button>
              )}
              {status === 'running' && (
                <button
                  type="button"
                  onClick={pausePomodoro}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold bg-amber-500 text-[#080D14]"
                >
                  <Pause className="w-4 h-4" />
                  Pause
                </button>
              )}
              {status === 'paused' && (
                <button
                  type="button"
                  onClick={resumePomodoro}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold bg-[#22C55E] text-[#080D14]"
                >
                  <Play className="w-4 h-4" />
                  Resume
                </button>
              )}
              {mode === 'break' && status !== 'idle' && (
                <button
                  type="button"
                  onClick={skipPomodoroBreak}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-lg text-sm font-medium border border-sky-500/40 bg-sky-500/10 text-sky-400"
                >
                  <SkipForward className="w-4 h-4" />
                  Skip Break
                </button>
              )}
            </div>

            <div className="text-left pt-4">
              <label className="block text-xs text-[#94A3B8] mb-1.5">
                Live Session Notes (auto-saved automatically)
              </label>
              <textarea
                rows={3}
                value={notesDraft}
                onChange={(e) => handleNotesChange(e.target.value)}
                onBlur={() => void flushNotes()}
                placeholder="Jot down quick distractions, key takeaways, or next steps without breaking focus..."
                className="w-full rounded-lg border border-[#1E3148] bg-[#101B2A] px-3 py-2 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
              />
            </div>
          </div>

          <div className="text-xs text-[#94A3B8] tabular-nums">
            Today: {stats.todayCount} / {settings.dailyPomodoroTarget} focus cycles completed
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Focus Timer
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            {focusMins}-minute deep focus followed by a {breakMins}-minute recovery break. Every
            completed session expands your FLOURISH universe and saves automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            data-testid="pomodoro-pip-button"
            onClick={() => void pip.togglePiP()}
            title={
              pip.pipSupported
                ? pip.pipOpen
                  ? 'Close floating PiP timer (session keeps running)'
                  : 'Pop out floating Picture-in-Picture timer'
                : 'Requires Google Chrome / Edge Document Picture-in-Picture support'
            }
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
              pip.pipOpen
                ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
                : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E]'
            }`}
          >
            <PictureInPicture2 className="w-3.5 h-3.5 text-[#22C55E]" />
            {pip.pipOpen ? 'Floating PiP Active' : 'Float Timer (PiP)'}
          </button>

          <button
            type="button"
            onClick={() => setFullscreenFocus(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E] whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#22C55E]" />
            Distraction-Free Full Screen
          </button>
        </div>
      </div>

      {/* Document PiP Portal (Single Source of Truth) */}
      {pip.pipWindow && pip.pipOpen && (
        <FocusTimerPiPPortal
          pipWindow={pip.pipWindow}
          activePomodoro={activePomodoro}
          targetSeconds={targetSec}
          linkedLabel={
            linkedTopic
              ? `${linkedChapter ? `${linkedChapter.title} · ` : ''}${linkedTopic.title}`
              : linkedChapter?.title ?? null
          }
          todayCycles={stats.todayCount}
          dailyCycleTarget={settings.dailyPomodoroTarget}
          theme={settings.theme}
          mode={pip.pipPrefs.mode}
          opacity={pip.pipPrefs.opacity}
          onStart={async () => {
            await flushNotes();
            await startPomodoro(linkedChapterId, linkedTopicId);
          }}
          onPause={pausePomodoro}
          onResume={resumePomodoro}
          onSkipBreak={skipPomodoroBreak}
          onClosePiP={pip.closePiP}
          onChangeMode={pip.setPiPMode}
          onChangeOpacity={pip.setPiPOpacity}
        />
      )}

      {/* PiP Status / Unsupported Browser Feedback */}
      {pip.pipError && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-2.5 flex items-start justify-between gap-3 text-xs text-slate-700 dark:text-[#F1F5F9]">
          <p>{pip.pipError}</p>
          <button
            type="button"
            onClick={pip.clearPiPError}
            aria-label="Dismiss PiP message"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Healthy Study Pacing Reminder Banner */}
      {(continuousMinutesExceeded || needsHydrationBreakReminder) && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.06] px-4 py-3 flex items-start gap-3 text-xs text-slate-700 dark:text-[#F1F5F9]">
          <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-sky-400">Healthy Focus Balance Reminder</p>
            <p className="mt-0.5 text-slate-600 dark:text-[#94A3B8]">
              {continuousMinutesExceeded
                ? `You have focused continuously for over ${FLOURISH_CONFIG.recommendedContinuousMinutesBeforeBreak} minutes. Taking a short stretch, eye rest, and water break helps retention.`
                : 'You have studied over 2 hours today with minimal break time logged. Remember to rest your eyes and hydrate between cycles.'}
            </p>
          </div>
        </div>
      )}

      {/* Main Pomodoro Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Timer & Controls (7 cols) */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span
                className={`text-xs font-semibold uppercase tracking-wider ${
                  mode === 'focus' ? 'text-[#22C55E]' : 'text-sky-400'
                }`}
              >
                {mode === 'focus'
                  ? 'Focus Session'
                  : isLongBreak
                    ? 'Long Break Session'
                    : 'Smart Break Session'}
              </span>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                {mode === 'focus'
                  ? `${focusMins} min concentration cycle`
                  : `${breakMins} min ${isLongBreak ? 'long ' : ''}recovery break`}
              </p>
            </div>

            <span className="text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
              Today: {stats.todayCount} / {settings.dailyPomodoroTarget} cycles
            </span>
          </div>

          {/* Giant Countdown Display */}
          <div className="py-4 text-center">
            <div
              data-testid="pomodoro-countdown"
              className="font-mono-tabular text-6xl sm:text-7xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]"
            >
              {formatMmSs(remainingSec)}
            </div>
            <div
              ref={mainMsReadoutRef}
              data-testid="pomodoro-countdown-ms"
              className="mt-1.5 font-mono-tabular text-xs sm:text-sm font-medium text-slate-500 dark:text-[#94A3B8] tracking-wide"
            >
              {formatHmsMs(computePomodoroRemainingMs(activePomodoro, targetSec, Date.now()))}
            </div>
            <div className="mt-4 max-w-md mx-auto">
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    mode === 'focus' ? 'bg-[#22C55E]' : 'bg-sky-400'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.round((elapsedSec / Math.max(1, targetSec)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Smart Break Management Checklist when in break mode */}
          {mode === 'break' && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.06] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
                <Coffee className="w-4 h-4" />
                Smart Break Recovery Checklist
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SMART_BREAK_STEPS.map((step, idx) => {
                  const done = checkedBreakItems.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleBreakStep(idx)}
                      className={`text-left rounded-lg border px-3 py-2 text-xs flex items-center gap-2 transition-colors ${
                        done
                          ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E] line-through'
                          : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#080D14] text-slate-700 dark:text-[#F1F5F9]'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          done ? 'text-[#22C55E]' : 'text-slate-400'
                        }`}
                      />
                      <span>{step}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom Cycle Duration Strip + Cascading Study Selector */}
          <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5 space-y-3.5">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label
                  htmlFor="pomodoro-focus-minutes"
                  className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1"
                >
                  Focus (min)
                </label>
                <input
                  id="pomodoro-focus-minutes"
                  type="number"
                  min={5}
                  max={180}
                  disabled={status !== 'idle'}
                  value={customFocusInput}
                  onChange={(e) => {
                    const v = e.target.value;
                    setCustomFocusInput(v);
                    const n = parseInt(v, 10);
                    if (!Number.isNaN(n) && n >= 5 && n <= 180) {
                      void applyCustomDurations(v, customBreakInput);
                    }
                  }}
                  onBlur={() => void applyCustomDurations(customFocusInput, customBreakInput)}
                  className="w-20 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] tabular-nums disabled:opacity-60"
                />
              </div>
              <div>
                <label
                  htmlFor="pomodoro-break-minutes"
                  className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1"
                >
                  Break (min)
                </label>
                <input
                  id="pomodoro-break-minutes"
                  type="number"
                  min={1}
                  max={60}
                  disabled={status !== 'idle'}
                  value={customBreakInput}
                  onChange={(e) => {
                    const v = e.target.value;
                    setCustomBreakInput(v);
                    const n = parseInt(v, 10);
                    if (!Number.isNaN(n) && n >= 1 && n <= 60) {
                      void applyCustomDurations(customFocusInput, v);
                    }
                  }}
                  onBlur={() => void applyCustomDurations(customFocusInput, customBreakInput)}
                  className="w-20 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] tabular-nums disabled:opacity-60"
                />
              </div>
              <div className="flex items-center gap-1 ml-auto">
                {[
                  { label: '25/5', f: 25, b: 5 },
                  { label: '50/10', f: 50, b: 10 },
                  { label: '90/15', f: 90, b: 15 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={status !== 'idle'}
                    onClick={() => {
                      setCustomFocusInput(String(preset.f));
                      setCustomBreakInput(String(preset.b));
                      void setPomodoroCustomDurations(preset.f, preset.b);
                    }}
                    className={`px-2.5 py-1.5 rounded text-[11px] font-mono-tabular border transition-colors disabled:opacity-50 ${
                      focusMins === preset.f && breakMins === preset.b
                        ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                        : 'border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Cascading Subject -> Paper -> Chapter -> Topic Selectors */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-600 dark:text-[#94A3B8]">
                Link Focus Session (Subject → Paper → Chapter → Topic)
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="pomodoro-subject-select"
                    className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1"
                  >
                    Subject
                  </label>
                  <select
                    id="pomodoro-subject-select"
                    value={selectedSubjectId}
                    disabled={status !== 'idle'}
                    onChange={(e) => void handleSubjectChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E] disabled:opacity-60"
                  >
                    <option value="">General Focus Session (No specific subject)</option>
                    {HSC_SUBJECTS.map((subj) => (
                      <option key={subj.id} value={subj.id}>
                        {subj.banglaName} — {subj.englishName}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedSubject?.hasTwoPapers && (
                  <div>
                    <label
                      htmlFor="pomodoro-paper-select"
                      className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1"
                    >
                      Paper
                    </label>
                    <select
                      id="pomodoro-paper-select"
                      value={selectedPaperKey}
                      disabled={status !== 'idle'}
                      onChange={(e) => void handlePaperChange(e.target.value as PaperKey)}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E] disabled:opacity-60"
                    >
                      {selectedSubject.papers.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.label} ({p.banglaLabel})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {selectedSubject && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="pomodoro-chapter-select"
                      className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1"
                    >
                      Chapter
                    </label>
                    <select
                      id="pomodoro-chapter-select"
                      value={linkedChapterId || ''}
                      disabled={status !== 'idle' || filteredChapters.length === 0}
                      onChange={(e) => void setPomodoroLinkedChapter(e.target.value || null)}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E] disabled:opacity-60"
                    >
                      {filteredChapters.length === 0 ? (
                        <option value="">No chapters available</option>
                      ) : (
                        filteredChapters.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.displayNumber ? `${ch.displayNumber} · ` : ''}
                            {ch.title}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="pomodoro-topic-select"
                      className="block text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1"
                    >
                      Topic (Optional)
                    </label>
                    <select
                      id="pomodoro-topic-select"
                      value={linkedTopicId || ''}
                      disabled={status !== 'idle' || !linkedChapterId || chapterTopics.length === 0}
                      onChange={(e) => void setPomodoroLinkedTopic(e.target.value || null)}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E] disabled:opacity-60"
                    >
                      <option value="">
                        {chapterTopics.length === 0
                          ? 'No topics in this chapter'
                          : 'Whole Chapter (No specific topic)'}
                      </option>
                      {chapterTopics.map((tp) => (
                        <option key={tp.id} value={tp.id}>
                          {tp.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {(linkedTopic || linkedChapter) && (
                <p className="text-[11px] text-[#22C55E]">
                  Focus time will auto-save directly to "
                  {linkedTopic ? linkedTopic.title : linkedChapter?.title}" without double-counting.
                </p>
              )}
            </div>
          </div>

          {/* Live Session Notes */}
          <div>
            <label
              htmlFor="pomodoro-session-notes"
              className="block text-xs font-medium text-slate-500 dark:text-[#94A3B8] mb-1"
            >
              Session Focus Notes (auto-saved automatically)
            </label>
            <textarea
              id="pomodoro-session-notes"
              rows={2}
              value={notesDraft}
              onChange={(e) => handleNotesChange(e.target.value)}
              onBlur={() => void flushNotes()}
              placeholder="Write what you are solving or learning during this focus block..."
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
            />
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {status === 'idle' && (
              <button
                type="button"
                onClick={async () => {
                  await flushNotes();
                  await startPomodoro(linkedChapterId, linkedTopicId);
                }}
                className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                Start Focus
              </button>
            )}

            {status === 'running' && (
              <button
                type="button"
                onClick={pausePomodoro}
                className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-600 text-[#080D14] transition-colors whitespace-nowrap"
              >
                <Pause className="w-4 h-4" />
                Pause
              </button>
            )}

            {status === 'paused' && (
              <button
                type="button"
                onClick={resumePomodoro}
                className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                Resume
              </button>
            )}

            {mode === 'break' && status !== 'idle' && (
              <button
                type="button"
                onClick={skipPomodoroBreak}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg text-sm font-medium border border-sky-500/40 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20 transition-colors whitespace-nowrap"
              >
                <SkipForward className="w-4 h-4" />
                Skip Break
              </button>
            )}

            {status !== 'idle' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm({
                      title: 'Finish Focus Session?',
                      message:
                        mode === 'focus' && elapsedSec >= 1
                          ? 'Finishing now will save your focus time so far to your session history and linked study item.'
                          : 'Finishing now will return the Focus Timer to idle.',
                      confirmLabel: 'Finish & Save',
                      onConfirm: async () => {
                        await flushNotes();
                        await endPomodoroSession();
                      },
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5" />
                  End Session
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm({
                      title: 'Reset Focus Timer?',
                      message: `Discard the current unsaved cycle timer and reset to ${focusMins}:00?`,
                      confirmLabel: 'Reset',
                      destructive: true,
                      onConfirm: resetPomodoro,
                    })
                  }
                  aria-label="Reset Focus timer"
                  className="inline-flex items-center justify-center p-3 rounded-lg border border-slate-200 dark:border-[#1E3148] text-slate-500 hover:text-rose-500 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* FLOURISH Living Solar Universe Showcase (5 cols) */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 flex flex-col justify-between">
          <FlourishTree
            flourishState={flourishState}
            elapsedSessionSeconds={mode === 'focus' ? elapsedSec : targetSec}
            liveExtraFocusSeconds={liveExtraFocusSeconds}
            targetSessionSeconds={targetSec}
            isRunning={status === 'running'}
            isPaused={status === 'paused'}
            mode={mode}
            onSelectCosmetics={updateFlourishCosmetics}
          />
        </div>
      </div>

      {/* Focus Timer Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Completed Focus Cycles
          </span>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
            {stats.completedFocus}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">Total Focus Time</span>
          <p
            data-testid="pomodoro-total-focus-time"
            className="mt-1.5 text-2xl font-bold text-[#22C55E] tabular-nums"
          >
            {formatDurationCompact(stats.totalFocusSec)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">Total Break Time</span>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
            {formatDurationCompact(stats.totalBreakSec)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4">
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">Last 7 Days Focus</span>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
            {formatDurationCompact(stats.weekFocusSec)} · {stats.weekCount} cycles
          </p>
        </div>
      </div>

      {/* Recent Focus & Break Log */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#1E3148] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Recent Focus & Break Log
          </h2>
          <span className="text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
            {pomodoroRecords.length} total entries
          </span>
        </div>
        {pomodoroRecords.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-[#94A3B8]">
            Start a Focus Timer session to begin recording focus and break logs.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#1E3148]">
            {pomodoroRecords.slice(0, 12).map((rec) => {
              const ch = rec.chapterId ? chapters.find((c) => c.id === rec.chapterId) : null;
              const tp = rec.topicId ? topics.find((t) => t.id === rec.topicId) : null;
              const subj = rec.subjectId ? SUBJECT_MAP[rec.subjectId] : null;
              return (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {rec.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-[#F1F5F9] truncate">
                        {rec.mode === 'focus' ? 'Focus Session' : 'Break Session'}
                        {tp ? ` · ${tp.title}` : ch ? ` · ${ch.title}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                        {subj ? `${subj.englishName} · ` : ''}
                        {tp && ch ? `${ch.title} · ` : ''}
                        {formatIsoDateTime(rec.endedAt)}
                        {rec.completed ? ' · Completed' : ' · Partial'}
                      </p>
                      {rec.sessionNotes && (
                        <p className="text-xs text-slate-600 dark:text-[#86D6A5] mt-0.5 truncate">
                          Note: {rec.sessionNotes}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-slate-800 dark:text-[#F1F5F9]">
                    {formatDurationCompact(rec.durationSeconds)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
