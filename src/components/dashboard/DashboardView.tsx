import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  Layers,
  RotateCw,
  Target,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { AppView, SubjectId } from '../../types/study';
import { computeTodaySummary } from '../../utils/analytics';
import {
  addDaysToDateKey,
  computeExamCountdown,
  formatDurationCompact,
  formatHoursDecimal,
  formatIsoDateTime,
} from '../../utils/time';

interface DashboardViewProps {
  onNavigate: (view: AppView) => void;
  onSelectSubject?: (subjectId: SubjectId) => void;
  onOpenChapter?: (chapterId: string) => void;
  onOpenTopic?: (topicId: string) => void;
}

/**
 * ORCA Dashboard — Strictly SIX widgets only:
 * 1. Total Study Hours
 * 2. Chapter Status
 * 3. Topic Progress
 * 4. Revision
 * 5. Study Tracker & Goal
 * 6. Exam Countdown
 */
export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    now,
    todayKey,
    chapters,
    topics,
    sessions,
    pomodoroRecords,
    revisions,
    settings,
    updateSettings,
    addToast,
  } = useStudy();

  const [editingExam, setEditingExam] = useState(false);
  const [examInput, setExamInput] = useState(settings.examDateIso || '');

  // 1. Total Study Hours
  const totalStudySeconds = useMemo(
    () => sessions.reduce((sum, s) => sum + s.durationSeconds, 0),
    [sessions]
  );

  // 2. Chapter Status
  const chapterStats = useMemo(() => {
    const total = chapters.length;
    const completed = chapters.filter((c) => c.status === 'completed').length;
    const inProgress = chapters.filter((c) => c.status === 'in_progress').length;
    const notStarted = Math.max(0, total - completed - inProgress);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, notStarted, pct };
  }, [chapters]);

  // 3. Topic Progress
  const topicStats = useMemo(() => {
    const active = topics.filter((t) => !t.archived);
    const total = active.length;
    const completed = active.filter((t) => t.status === 'completed' || t.completed).length;
    const inProgress = active.filter((t) => t.status === 'in_progress').length;
    const remaining = Math.max(0, total - completed);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, remaining, pct };
  }, [topics]);

  // 4. Revision
  const revisionStats = useMemo(() => {
    const overdue = revisions.filter(
      (r) => r.status === 'pending' && r.scheduledDateKey < todayKey
    ).length;
    const dueToday = revisions.filter(
      (r) => r.status === 'pending' && r.scheduledDateKey === todayKey
    ).length;
    const upcoming = revisions.filter(
      (r) => r.status === 'pending' && r.scheduledDateKey > todayKey
    ).length;
    const completed = revisions.filter((r) => r.status === 'completed').length;
    return { overdue, dueToday, upcoming, completed };
  }, [revisions, todayKey]);

  // 5. Study Tracker & Goal
  const todaySummary = useMemo(
    () => computeTodaySummary(sessions, topics, pomodoroRecords, settings, todayKey),
    [pomodoroRecords, sessions, settings, todayKey, topics]
  );
  const weeklyStats = useMemo(() => {
    const startKey = addDaysToDateKey(todayKey, -6);
    const weekSeconds = sessions
      .filter((s) => s.dateKey >= startKey && s.dateKey <= todayKey)
      .reduce((sum, s) => sum + s.durationSeconds, 0);
    const targetSeconds = Math.max(1, settings.weeklyStudyMinutesTarget) * 60;
    const pct = Math.min(100, Math.round((weekSeconds / targetSeconds) * 100));
    return { weekSeconds, targetSeconds, pct };
  }, [sessions, settings.weeklyStudyMinutesTarget, todayKey]);

  // 6. Exam Countdown
  const countdown = useMemo(
    () => computeExamCountdown(settings.examDateIso, now),
    [now, settings.examDateIso]
  );

  const handleSaveExamDate = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({ examDateIso: examInput ? examInput : null });
    setEditingExam(false);
    addToast({ title: 'Exam countdown updated', tone: 'success' });
  };

  const dailyPct = Math.min(
    100,
    Math.round(
      (todaySummary.todayStudySeconds / Math.max(1, settings.dailyStudyMinutesTarget * 60)) * 100
    )
  );

  return (
    <div className="space-y-6 pb-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#B4D580]">ORCA</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F6F4] sm:text-3xl">
          Dashboard
        </h1>
      </div>

      {/* EXACTLY SIX WIDGETS */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* Widget 1: Total Study Hours */}
        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          className="flex min-h-[200px] flex-col justify-between rounded-3xl bg-[#B4D580] p-6 text-left text-[#000000] transition-transform hover:scale-[1.01]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#000000]/70">
              Total Study Hours
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#000000] text-[#B4D580]">
              <Clock className="h-4.5 w-4.5" />
            </span>
          </div>
          <div>
            <div className="text-4xl font-extrabold tracking-tight tabular-nums">
              {formatHoursDecimal(totalStudySeconds)}
              <span className="ml-1 text-lg font-bold text-[#000000]/70">hrs</span>
            </div>
            <p className="mt-2 text-xs font-semibold text-[#000000]/75 tabular-nums">
              Today: {formatDurationCompact(todaySummary.todayStudySeconds)} · {sessions.length} recorded
              sessions
            </p>
            <div className="mt-4 orca-hatch-track-light h-2 w-full overflow-hidden rounded-full">
              <div
                className="h-full rounded-full bg-[#000000] transition-all duration-300"
                style={{ width: `${dailyPct}%` }}
              />
            </div>
          </div>
        </button>

        {/* Widget 2: Chapter Status */}
        <button
          type="button"
          onClick={() => onNavigate('subjects')}
          className="flex min-h-[200px] flex-col justify-between rounded-3xl border border-[#22302B] bg-[#0D1311] p-6 text-left transition-colors hover:border-[#B4D580]/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#98A6A2]">
              Chapter Status
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0B2E33] text-[#B4D580]">
              <Layers className="h-4.5 w-4.5" />
            </span>
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-3xl font-bold tabular-nums text-[#F3F6F4]">
                {chapterStats.completed}
                <span className="text-base font-normal text-[#6F807B]">
                  {' '}
                  / {chapterStats.total}
                </span>
              </div>
              <span className="text-sm font-bold tabular-nums text-[#B4D580]">
                {chapterStats.pct}%
              </span>
            </div>
            <div className="mt-3 orca-hatch-track h-2 w-full overflow-hidden rounded-full">
              <div
                className="h-full rounded-full bg-[#B4D580] transition-all duration-300"
                style={{ width: `${chapterStats.pct}%` }}
              />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-[#141D1A] px-2.5 py-2">
                <div className="text-[10px] text-[#6F807B]">Done</div>
                <div className="font-bold tabular-nums text-[#B4D580]">
                  {chapterStats.completed}
                </div>
              </div>
              <div className="rounded-xl bg-[#141D1A] px-2.5 py-2">
                <div className="text-[10px] text-[#6F807B]">Active</div>
                <div className="font-bold tabular-nums text-[#F3F6F4]">
                  {chapterStats.inProgress}
                </div>
              </div>
              <div className="rounded-xl bg-[#141D1A] px-2.5 py-2">
                <div className="text-[10px] text-[#6F807B]">Pending</div>
                <div className="font-bold tabular-nums text-[#98A6A2]">
                  {chapterStats.notStarted}
                </div>
              </div>
            </div>
          </div>
        </button>

        {/* Widget 3: Topic Progress */}
        <button
          type="button"
          onClick={() => onNavigate('subjects')}
          className="flex min-h-[200px] flex-col justify-between rounded-3xl border border-[#22302B] bg-[#0D1311] p-6 text-left transition-colors hover:border-[#B4D580]/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#98A6A2]">
              Topic Progress
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0B2E33] text-[#B4D580]">
              <BookOpen className="h-4.5 w-4.5" />
            </span>
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-3xl font-bold tabular-nums text-[#F3F6F4]">
                {topicStats.completed}
                <span className="text-base font-normal text-[#6F807B]"> / {topicStats.total}</span>
              </div>
              <span className="text-sm font-bold tabular-nums text-[#B4D580]">
                {topicStats.pct}%
              </span>
            </div>
            <div className="mt-3 orca-hatch-track h-2 w-full overflow-hidden rounded-full">
              <div
                className="h-full rounded-full bg-[#B4D580] transition-all duration-300"
                style={{ width: `${topicStats.pct}%` }}
              />
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-[#98A6A2] tabular-nums">
              <span>{topicStats.inProgress} in progress</span>
              <span>{topicStats.remaining} remaining</span>
            </div>
          </div>
        </button>

        {/* Widget 4: Revision */}
        <button
          type="button"
          onClick={() => onNavigate('revisions')}
          className="flex min-h-[200px] flex-col justify-between rounded-3xl border border-[#22302B] bg-[#0D1311] p-6 text-left transition-colors hover:border-[#B4D580]/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#98A6A2]">
              Revision
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0B2E33] text-[#B4D580]">
              <RotateCw className="h-4.5 w-4.5" />
            </span>
          </div>
          <div className="space-y-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tabular-nums text-[#F3F6F4]">
                {revisionStats.dueToday + revisionStats.overdue}
              </span>
              <span className="text-xs font-medium text-[#98A6A2]">due now</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-[#141D1A] px-2.5 py-2">
                <div className="text-[10px] text-[#6F807B]">Overdue</div>
                <div
                  className={`font-bold tabular-nums ${
                    revisionStats.overdue > 0 ? 'text-amber-300' : 'text-[#F3F6F4]'
                  }`}
                >
                  {revisionStats.overdue}
                </div>
              </div>
              <div className="rounded-xl bg-[#141D1A] px-2.5 py-2">
                <div className="text-[10px] text-[#6F807B]">Upcoming</div>
                <div className="font-bold tabular-nums text-[#F3F6F4]">
                  {revisionStats.upcoming}
                </div>
              </div>
              <div className="rounded-xl bg-[#141D1A] px-2.5 py-2">
                <div className="text-[10px] text-[#6F807B]">Done</div>
                <div className="font-bold tabular-nums text-[#B4D580]">
                  {revisionStats.completed}
                </div>
              </div>
            </div>
          </div>
        </button>

        {/* Widget 5: Study Tracker & Goal */}
        <button
          type="button"
          onClick={() => onNavigate('wifey')}
          className="flex min-h-[200px] flex-col justify-between rounded-3xl border border-[#22302B] bg-[#0B2E33]/55 p-6 text-left transition-colors hover:border-[#B4D580]/55"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#B4D580]">
              Study Tracker & Goal
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#000000]/35 text-[#B4D580]">
              <Target className="h-4.5 w-4.5" />
            </span>
          </div>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#D8E2DE]">Daily Goal</span>
                <span className="font-bold tabular-nums text-[#B4D580]">
                  {formatDurationCompact(todaySummary.todayStudySeconds)} /{' '}
                  {formatDurationCompact(settings.dailyStudyMinutesTarget * 60)}
                </span>
              </div>
              <div className="mt-1.5 orca-hatch-track h-2 w-full overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full bg-[#B4D580] transition-all duration-300"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#D8E2DE]">Weekly Goal (7d)</span>
                <span className="font-bold tabular-nums text-[#F3F6F4]">
                  {formatHoursDecimal(weeklyStats.weekSeconds)}h /{' '}
                  {(settings.weeklyStudyMinutesTarget / 60).toFixed(0)}h ({weeklyStats.pct}%)
                </span>
              </div>
              <div className="mt-1.5 orca-hatch-track h-2 w-full overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full bg-[#D0E4A8] transition-all duration-300"
                  style={{ width: `${weeklyStats.pct}%` }}
                />
              </div>
            </div>
          </div>
        </button>

        {/* Widget 6: Exam Countdown */}
        <div className="flex min-h-[200px] flex-col justify-between rounded-3xl border border-[#22302B] bg-[#0D1311] p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#98A6A2]">
              Exam Countdown
            </span>
            <button
              type="button"
              onClick={() => {
                setExamInput(settings.examDateIso || '');
                setEditingExam((v) => !v);
              }}
              aria-label="Edit exam date"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0B2E33] text-[#B4D580] transition-colors hover:bg-[#B4D580] hover:text-[#000000]"
            >
              {editingExam ? <CheckCircle2 className="h-4.5 w-4.5" /> : <Edit3 className="h-4 w-4" />}
            </button>
          </div>

          {editingExam ? (
            <form onSubmit={handleSaveExamDate} className="mt-3 space-y-2.5">
              <input
                type="datetime-local"
                value={examInput}
                onChange={(e) => setExamInput(e.target.value)}
                className="w-full rounded-xl border border-[#22302B] bg-[#141D1A] px-3 py-2 text-xs text-[#F3F6F4] focus:border-[#B4D580] focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-[#B4D580] px-3 py-2 text-xs font-bold text-[#000000]"
                >
                  Save Date
                </button>
                <button
                  type="button"
                  onClick={() => setEditingExam(false)}
                  className="rounded-xl border border-[#22302B] px-3 py-2 text-xs text-[#98A6A2]"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : countdown ? (
            <div>
              {countdown.isPast ? (
                <div className="text-2xl font-bold text-[#B4D580]">Exam Date Reached</div>
              ) : (
                <div className="grid grid-cols-4 gap-2 text-center">
                  {[
                    { label: 'Days', val: countdown.days },
                    { label: 'Hrs', val: countdown.hours },
                    { label: 'Min', val: countdown.minutes },
                    { label: 'Sec', val: countdown.seconds },
                  ].map((part) => (
                    <div key={part.label} className="rounded-2xl bg-[#141D1A] py-2.5">
                      <div className="text-xl font-extrabold tabular-nums text-[#B4D580]">
                        {String(part.val).padStart(2, '0')}
                      </div>
                      <div className="text-[10px] font-medium text-[#6F807B]">{part.label}</div>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-3 flex items-center gap-1.5 text-xs text-[#98A6A2]">
                <CalendarClock className="h-3.5 w-3.5 text-[#B4D580]" />
                {formatIsoDateTime(settings.examDateIso!)}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-medium text-[#D8E2DE]">No exam date configured yet.</p>
              <button
                type="button"
                onClick={() => setEditingExam(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#B4D580] px-4 py-2 text-xs font-bold text-[#000000]"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Set Exam Date
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
