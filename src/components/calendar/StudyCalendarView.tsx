import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  RotateCw,
  Search,
  StickyNote,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { CalendarNoteCategory } from '../../types/study';
import {
  addDaysToDateKey,
  formatDateKeyReadable,
  formatDurationCompact,
  getDhakaDateKey,
} from '../../utils/time';

const CALENDAR_NOTE_CATEGORIES: { id: CalendarNoteCategory; label: string; badgeClass: string }[] = [
  { id: 'exam_date', label: 'Exam Date', badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30' },
  { id: 'assignment', label: 'Assignment', badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  { id: 'goal', label: 'Goal', badgeClass: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30' },
  { id: 'reminder', label: 'Reminder', badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
  { id: 'planned_revision', label: 'Planned Revision', badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' },
  { id: 'note', label: 'Note', badgeClass: 'bg-violet-500/15 text-violet-400 border-violet-500/30' },
];

interface StudyCalendarViewProps {
  onOpenChapter: (chapterId: string) => void;
}

export const StudyCalendarView: React.FC<StudyCalendarViewProps> = ({
  onOpenChapter,
}) => {
  const {
    chapters,
    topics,
    sessions,
    revisions,
    plannerTasks,
    calendarNotes,
    settings,
    todayKey,
    rescheduleRevision,
    updatePlannerTask,
    addCalendarNote,
    updateCalendarNote,
    deleteCalendarNote,
    requestConfirm,
    addToast,
  } = useStudy();

  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>(
    settings.preferredCalendarView || 'month'
  );

  const [todayYear, todayMonth] = todayKey.split('-').map(Number);
  const [displayYear, setDisplayYear] = useState(todayYear);
  const [displayMonth, setDisplayMonth] = useState(todayMonth);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  // Personal Academic Notes state
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteCategory, setNoteCategory] = useState<CalendarNoteCategory>('note');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteSearchQuery, setNoteSearchQuery] = useState('');
  const [noteSearchCategory, setNoteSearchCategory] = useState<CalendarNoteCategory | 'all'>('all');

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );
  const topicMap = useMemo(
    () => new Map(topics.map((t) => [t.id, t])),
    [topics]
  );

  const dayDataMap = useMemo(() => {
    const map = new Map<
      string,
      {
        studySeconds: number;
        sessionCount: number;
        completedChapters: typeof chapters;
        completedRevisions: typeof revisions;
        upcomingRevisions: typeof revisions;
        overdueRevisions: typeof revisions;
        tasks: typeof plannerTasks;
        notes: typeof calendarNotes;
      }
    >();

    const ensure = (key: string) => {
      let item = map.get(key);
      if (!item) {
        item = {
          studySeconds: 0,
          sessionCount: 0,
          completedChapters: [],
          completedRevisions: [],
          upcomingRevisions: [],
          overdueRevisions: [],
          tasks: [],
          notes: [],
        };
        map.set(key, item);
      }
      return item;
    };

    for (const s of sessions) {
      const d = ensure(s.dateKey);
      d.studySeconds += s.durationSeconds;
      d.sessionCount += 1;
    }

    for (const ch of chapters) {
      if (ch.status === 'completed' && ch.completedAt) {
        const key = getDhakaDateKey(ch.completedAt);
        ensure(key).completedChapters.push(ch);
      }
    }

    for (const rev of revisions) {
      if (rev.status === 'completed') {
        const key = rev.completedDateKey || rev.scheduledDateKey;
        ensure(key).completedRevisions.push(rev);
      } else if (rev.scheduledDateKey < todayKey) {
        ensure(rev.scheduledDateKey).overdueRevisions.push(rev);
      } else {
        ensure(rev.scheduledDateKey).upcomingRevisions.push(rev);
      }
    }

    for (const task of plannerTasks) {
      ensure(task.scheduledDateKey).tasks.push(task);
    }

    for (const note of calendarNotes) {
      ensure(note.dateKey).notes.push(note);
    }

    return map;
  }, [calendarNotes, chapters, plannerTasks, revisions, sessions, todayKey]);

  const filteredAllNotes = useMemo(() => {
    const q = noteSearchQuery.trim().toLowerCase();
    return calendarNotes
      .filter((n) => {
        if (noteSearchCategory !== 'all' && n.category !== noteSearchCategory) return false;
        if (q) {
          const hay = `${n.title} ${n.content} ${n.dateKey}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.updatedAt.localeCompare(a.updatedAt));
  }, [calendarNotes, noteSearchCategory, noteSearchQuery]);

  const resetNoteForm = () => {
    setEditingNoteId(null);
    setNoteCategory('note');
    setNoteTitle('');
    setNoteContent('');
    setShowNoteForm(false);
  };

  const handleSaveCalendarNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteContent.trim()) return;
    const finalTitle = noteTitle.trim() || noteContent.trim().slice(0, 48);
    if (editingNoteId) {
      await updateCalendarNote(editingNoteId, {
        dateKey: selectedDateKey,
        category: noteCategory,
        title: finalTitle,
        content: noteContent.trim(),
      });
      addToast({ title: 'Calendar note updated', tone: 'success' });
    } else {
      await addCalendarNote({
        dateKey: selectedDateKey,
        category: noteCategory,
        title: finalTitle,
        content: noteContent.trim(),
      });
      addToast({ title: 'Academic note added to calendar', tone: 'success' });
    }
    resetNoteForm();
  };

  const monthCells = useMemo(() => {
    const firstUtc = new Date(Date.UTC(displayYear, displayMonth - 1, 1));
    const startWeekday = firstUtc.getUTCDay();
    const daysInMonth = new Date(Date.UTC(displayYear, displayMonth, 0)).getUTCDate();

    const cells: { dateKey: string; dayNum: number; inCurrentMonth: boolean }[] = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const dt = new Date(Date.UTC(displayYear, displayMonth - 1, -i));
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate()
      ).padStart(2, '0')}`;
      cells.push({ dateKey: key, dayNum: dt.getUTCDate(), inCurrentMonth: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${displayYear}-${String(displayMonth).padStart(2, '0')}-${String(d).padStart(
        2,
        '0'
      )}`;
      cells.push({ dateKey: key, dayNum: d, inCurrentMonth: true });
    }

    while (cells.length % 7 !== 0) {
      const idx = cells.length - (startWeekday + daysInMonth) + 1;
      const dt = new Date(Date.UTC(displayYear, displayMonth, idx));
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate()
      ).padStart(2, '0')}`;
      cells.push({ dateKey: key, dayNum: dt.getUTCDate(), inCurrentMonth: false });
    }

    return cells;
  }, [displayMonth, displayYear]);

  const weekCells = useMemo(() => {
    const [sy, sm, sd] = selectedDateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(sy, sm - 1, sd));
    const weekday = dt.getUTCDay();
    const startKey = addDaysToDateKey(selectedDateKey, -weekday);
    return Array.from({ length: 7 }, (_, i) => {
      const k = addDaysToDateKey(startKey, i);
      return {
        dateKey: k,
        dayNum: Number(k.split('-')[2]),
        inCurrentMonth: Number(k.split('-')[1]) === displayMonth,
      };
    });
  }, [displayMonth, selectedDateKey]);

  // 365-Day Heatmap (52 weeks x 7 days)
  const heatmapWeeks = useMemo(() => {
    const totalDays = 364;
    const startKey = addDaysToDateKey(todayKey, -(totalDays - 1));
    const weeks: { dateKey: string; seconds: number }[][] = [];
    for (let w = 0; w < 52; w++) {
      const col: { dateKey: string; seconds: number }[] = [];
      for (let d = 0; d < 7; d++) {
        const key = addDaysToDateKey(startKey, w * 7 + d);
        col.push({
          dateKey: key,
          seconds: dayDataMap.get(key)?.studySeconds || 0,
        });
      }
      weeks.push(col);
    }
    return weeks;
  }, [dayDataMap, todayKey]);

  const monthTitle = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(displayYear, displayMonth - 1, 1)));

  const stepMonth = (delta: number) => {
    const dt = new Date(Date.UTC(displayYear, displayMonth - 1 + delta, 1));
    setDisplayYear(dt.getUTCFullYear());
    setDisplayMonth(dt.getUTCMonth() + 1);
  };

  const selectedData = dayDataMap.get(selectedDateKey);
  const selectedSessions = sessions.filter((s) => s.dateKey === selectedDateKey);
  const goalSeconds = settings.dailyStudyMinutesTarget * 60;

  const heatColor = (sec: number) => {
    if (sec === 0) return 'bg-slate-100 dark:bg-[#080D14] border-slate-200 dark:border-[#1E3148]';
    if (sec < 1800) return 'bg-[#22C55E]/25 border-[#22C55E]/30';
    if (sec < 5400) return 'bg-[#22C55E]/50 border-[#22C55E]/50';
    if (sec < 10800) return 'bg-[#22C55E]/75 border-[#22C55E]/75';
    return 'bg-[#22C55E] border-[#22C55E]';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Study Calendar & 365-Day Heatmap
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Switch between Daily, Weekly, and Monthly schedules, reschedule revisions or tasks inline, and inspect your 365-day study consistency heatmap.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#101B2A] border border-slate-200 dark:border-[#1E3148] self-start sm:self-auto">
          {(
            [
              { id: 'day', label: 'Daily' },
              { id: 'week', label: 'Weekly' },
              { id: 'month', label: 'Monthly' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                viewMode === tab.id
                  ? 'bg-white dark:bg-[#142337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Calendar + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {viewMode !== 'day' && (
          <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 sm:p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {monthTitle}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setDisplayYear(todayYear);
                    setDisplayMonth(todayMonth);
                    setSelectedDateKey(todayKey);
                  }}
                  className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => stepMonth(-1)}
                  aria-label="Previous month"
                  className="p-1.5 rounded-md border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepMonth(1)}
                  aria-label="Next month"
                  className="p-1.5 rounded-md border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-slate-500 dark:text-[#94A3B8] mb-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {(viewMode === 'month' ? monthCells : weekCells).map((cell) => {
                const info = dayDataMap.get(cell.dateKey);
                const isSelected = cell.dateKey === selectedDateKey;
                const isToday = cell.dateKey === todayKey;
                const goalMet = info && info.studySeconds >= goalSeconds;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    className={`min-h-[68px] sm:min-h-[82px] rounded-lg border p-2 text-left flex flex-col justify-between transition-all ${
                      isSelected
                        ? 'border-[#22C55E] bg-[#22C55E]/10'
                        : isToday
                        ? 'border-sky-400/60 bg-sky-500/5'
                        : 'border-slate-100 dark:border-[#1E3148]/80 hover:border-slate-300 dark:hover:border-[#2A4260]'
                    } ${!cell.inCurrentMonth && viewMode === 'month' ? 'opacity-45' : ''}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          isToday ? 'text-sky-400' : 'text-slate-800 dark:text-[#F1F5F9]'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {goalMet && (
                        <Target
                          className="w-3 h-3 text-[#22C55E]"
                          aria-label="Daily study goal reached"
                        />
                      )}
                    </div>

                    {info && (
                      <div className="space-y-0.5 w-full">
                        {info.studySeconds > 0 && (
                          <div className="text-[10px] font-mono-tabular text-[#22C55E] truncate">
                            {formatDurationCompact(info.studySeconds)}
                          </div>
                        )}
                        <div className="flex items-center gap-1 flex-wrap">
                          {info.tasks.length > 0 && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-amber-400"
                              title="Scheduled planner tasks"
                            />
                          )}
                          {info.completedChapters.length > 0 && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#22C55E]"
                              title="Chapter completed"
                            />
                          )}
                          {info.upcomingRevisions.length > 0 && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-sky-400"
                              title="Upcoming revision"
                            />
                          )}
                          {info.overdueRevisions.length > 0 && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-rose-500"
                              title="Overdue revision"
                            />
                          )}
                          {info.notes.length > 0 && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-violet-400"
                              title={`${info.notes.length} personal note${info.notes.length > 1 ? 's' : ''}`}
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E3148] flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" /> Completed / Study
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-400" /> Upcoming Revision
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500" /> Overdue Revision
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" /> Planner Task
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-violet-400" /> Academic Note
              </span>
            </div>
          </div>
        )}

        {/* Selected Day Agenda & Inline Rescheduler */}
        <div
          className={`${
            viewMode === 'day' ? 'xl:col-span-12' : 'xl:col-span-4'
          } rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-[#1E3148] pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {formatDateKeyReadable(selectedDateKey)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
                {selectedData
                  ? `${formatDurationCompact(selectedData.studySeconds)} studied · ${selectedData.sessionCount} session${
                      selectedData.sessionCount === 1 ? '' : 's'
                    }`
                  : 'No study activity logged on this date'}
              </p>
            </div>
            {viewMode === 'day' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(addDaysToDateKey(selectedDateKey, -1))}
                  className="p-1.5 rounded border border-slate-200 dark:border-[#1E3148]"
                  aria-label="Previous day"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(todayKey)}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-[#1E3148] text-xs"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(addDaysToDateKey(selectedDateKey, 1))}
                  className="p-1.5 rounded border border-slate-200 dark:border-[#1E3148]"
                  aria-label="Next day"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Planner Tasks on this Date (Reschedulable) */}
          {selectedData && selectedData.tasks.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-[#F1F5F9]">
                Planned Tasks ({selectedData.tasks.length})
              </p>
              {selectedData.tasks.map((t) => (
                <div
                  key={t.id}
                  className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-2.5 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-medium truncate ${
                        t.completed
                          ? 'line-through text-slate-500'
                          : 'text-slate-900 dark:text-[#F1F5F9]'
                      }`}
                    >
                      {t.title}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updatePlannerTask(t.id, { completed: !t.completed })
                      }
                      className="text-[#22C55E] shrink-0"
                    >
                      {t.completed ? 'Done' : 'Complete'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>{t.estimatedMinutes} min</span>
                    <input
                      type="date"
                      aria-label="Reschedule task"
                      value={t.scheduledDateKey}
                      onChange={(e) =>
                        e.target.value &&
                        updatePlannerTask(t.id, { scheduledDateKey: e.target.value })
                      }
                      className="rounded border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-1.5 py-0.5 text-[11px]"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Revisions on this Date (Inline Reschedulable) */}
          {selectedData &&
            (selectedData.overdueRevisions.length > 0 ||
              selectedData.upcomingRevisions.length > 0 ||
              selectedData.completedRevisions.length > 0) && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-[#F1F5F9]">
                  Revisions
                </p>
                {[
                  ...selectedData.overdueRevisions,
                  ...selectedData.upcomingRevisions,
                  ...selectedData.completedRevisions,
                ].map((rev) => {
                  const ch = chapterMap.get(rev.chapterId);
                  const tp = rev.topicId ? topicMap.get(rev.topicId) : undefined;
                  const isOverdue = rev.status === 'pending' && rev.scheduledDateKey < todayKey;
                  return (
                    <div
                      key={rev.id}
                      className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-2.5 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => ch && onOpenChapter(ch.id)}
                          className="font-medium text-slate-900 dark:text-[#F1F5F9] hover:text-[#22C55E] truncate text-left"
                        >
                          {tp ? `${tp.title} (${ch?.title || 'Topic'})` : ch?.title || 'Chapter'}
                        </button>
                        <span
                          className={
                            rev.status === 'completed'
                              ? 'text-[#22C55E]'
                              : isOverdue
                              ? 'text-rose-500'
                              : 'text-sky-400'
                          }
                        >
                          {rev.status === 'completed'
                            ? 'Done'
                            : isOverdue
                            ? 'Overdue'
                            : 'Scheduled'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        <span>
                          {SUBJECT_MAP[rev.subjectId]?.englishName} · Rev #{rev.revisionNumber}
                        </span>
                        {rev.status === 'pending' && (
                          <input
                            type="date"
                            aria-label="Reschedule revision"
                            value={rev.scheduledDateKey}
                            onChange={(e) =>
                              e.target.value && rescheduleRevision(rev.id, e.target.value)
                            }
                            className="rounded border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-1.5 py-0.5 text-[11px]"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          {selectedData && selectedData.completedChapters.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-[#F1F5F9]">
                Chapters Completed
              </p>
              {selectedData.completedChapters.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onOpenChapter(ch.id)}
                  className="w-full text-left flex items-center gap-2 rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/5 p-2.5 text-xs"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                  <span className="font-medium text-slate-900 dark:text-[#F1F5F9] truncate">
                    {ch.title}
                  </span>
                </button>
              ))}
            </div>
          )}

          {selectedSessions.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-[#F1F5F9]">
                Study Sessions
              </p>
              <div className="space-y-1.5">
                {selectedSessions.map((s) => {
                  const ch = s.chapterId ? chapterMap.get(s.chapterId) : null;
                  const tp = s.topicId ? topicMap.get(s.topicId) : null;
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs"
                    >
                      <span className="truncate text-slate-800 dark:text-[#F1F5F9]">
                        {tp
                          ? `${tp.title}${ch ? ` · ${ch.title}` : ''}`
                          : ch
                            ? ch.title
                            : 'General Pomodoro Focus'}
                      </span>
                      <span className="font-mono-tabular text-[#22C55E] shrink-0">
                        {formatDurationCompact(s.durationSeconds)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Personal Academic Notes on Selected Date */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-[#1E3148]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-[#F1F5F9] inline-flex items-center gap-1.5">
                <StickyNote className="w-3.5 h-3.5 text-violet-400" />
                Personal Academic Notes ({selectedData?.notes.length || 0})
              </p>
              <button
                type="button"
                onClick={() => {
                  if (showNoteForm) {
                    resetNoteForm();
                  } else {
                    setEditingNoteId(null);
                    setNoteCategory('note');
                    setNoteTitle('');
                    setNoteContent('');
                    setShowNoteForm(true);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#22C55E]/15 text-[#22C55E] hover:bg-[#22C55E]/25"
              >
                {showNoteForm ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                {showNoteForm ? 'Cancel' : 'Add Note'}
              </button>
            </div>

            {showNoteForm && (
              <form
                onSubmit={handleSaveCalendarNote}
                className="rounded-lg border border-[#22C55E]/40 bg-slate-50 dark:bg-[#080D14] p-3 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label="Note category"
                    value={noteCategory}
                    onChange={(e) => setNoteCategory(e.target.value as CalendarNoteCategory)}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                  >
                    {CALENDAR_NOTE_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Title (e.g., Physics Mock Exam, Assignment Due)"
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                  />
                </div>
                <textarea
                  rows={2}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Details, syllabus scope, or reminder note..."
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
                  >
                    {editingNoteId ? 'Save Changes' : 'Save Note'}
                  </button>
                </div>
              </form>
            )}

            {selectedData && selectedData.notes.length > 0 ? (
              <div className="space-y-2">
                {selectedData.notes.map((note) => {
                  const catMeta =
                    CALENDAR_NOTE_CATEGORIES.find((c) => c.id === note.category) ||
                    CALENDAR_NOTE_CATEGORIES[5];
                  return (
                    <div
                      key={note.id}
                      className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${catMeta.badgeClass}`}
                          >
                            {catMeta.label}
                          </span>
                          <p className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9]">
                            {note.title}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(note.id);
                              setNoteCategory(note.category);
                              setNoteTitle(note.title);
                              setNoteContent(note.content);
                              setShowNoteForm(true);
                            }}
                            aria-label="Edit academic note"
                            className="p-1 rounded text-slate-400 hover:text-[#22C55E]"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requestConfirm({
                                title: 'Delete Calendar Note?',
                                message: `Remove "${note.title}" from ${formatDateKeyReadable(note.dateKey)}?`,
                                confirmLabel: 'Delete',
                                destructive: true,
                                onConfirm: () => deleteCalendarNote(note.id),
                              })
                            }
                            aria-label="Delete academic note"
                            className="p-1 rounded text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      {note.content && (
                        <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] whitespace-pre-wrap">
                          {note.content}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              !showNoteForm && (
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  No personal notes for this date. Add exam dates, assignments, goals, or reminders above.
                </p>
              )
            )}
          </div>

          {!selectedData && (
            <div className="py-4 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              <RotateCw className="w-5 h-5 mx-auto mb-2 opacity-50" />
              Select any date or heatmap square to inspect activity.
            </div>
          )}
        </div>
      </div>

      {/* Search & Filter All Personal Academic Notes */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Academic Notes &amp; Reminders Index
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Search across all scheduled exam dates, assignments, goals, and calendar reminders. Click any entry to jump to that date.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={noteSearchQuery}
                onChange={(e) => setNoteSearchQuery(e.target.value)}
                placeholder="Search notes..."
                className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>
            <select
              aria-label="Filter calendar notes by category"
              value={noteSearchCategory}
              onChange={(e) =>
                setNoteSearchCategory(e.target.value as CalendarNoteCategory | 'all')
              }
              className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="all">All Categories ({calendarNotes.length})</option>
              {CALENDAR_NOTE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredAllNotes.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] py-3">
            {calendarNotes.length === 0
              ? 'No personal academic notes added yet. Select a calendar date above to create one.'
              : 'No calendar notes match your current filter.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredAllNotes.slice(0, 12).map((note) => {
              const catMeta =
                CALENDAR_NOTE_CATEGORIES.find((c) => c.id === note.category) ||
                CALENDAR_NOTE_CATEGORIES[5];
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => {
                    setSelectedDateKey(note.dateKey);
                    const [yy, mm] = note.dateKey.split('-').map(Number);
                    if (yy && mm) {
                      setDisplayYear(yy);
                      setDisplayMonth(mm);
                    }
                  }}
                  className="text-left rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3 hover:border-[#22C55E] transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${catMeta.badgeClass}`}
                    >
                      {catMeta.label}
                    </span>
                    <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-[#94A3B8]">
                      {formatDateKeyReadable(note.dateKey)}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                    {note.title}
                  </p>
                  {note.content && (
                    <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] line-clamp-2">
                      {note.content}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 365-Day Study Activity Heatmap */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              365-Day Study Heatmap
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Click any square to inspect that date's study sessions and tasks.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
            <span>Less</span>
            <span className="w-3 h-3 rounded-sm border bg-slate-100 dark:bg-[#080D14] border-slate-200 dark:border-[#1E3148]" />
            <span className="w-3 h-3 rounded-sm border bg-[#22C55E]/25 border-[#22C55E]/30" />
            <span className="w-3 h-3 rounded-sm border bg-[#22C55E]/50 border-[#22C55E]/50" />
            <span className="w-3 h-3 rounded-sm border bg-[#22C55E]/75 border-[#22C55E]/75" />
            <span className="w-3 h-3 rounded-sm border bg-[#22C55E] border-[#22C55E]" />
            <span>More</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-1">
            {heatmapWeeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1">
                {week.map((day) => (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => {
                      setSelectedDateKey(day.dateKey);
                      const [yy, mm] = day.dateKey.split('-').map(Number);
                      if (yy && mm) {
                        setDisplayYear(yy);
                        setDisplayMonth(mm);
                      }
                    }}
                    title={`${formatDateKeyReadable(day.dateKey)}: ${formatDurationCompact(day.seconds)}`}
                    aria-label={`${day.dateKey} study time ${formatDurationCompact(day.seconds)}`}
                    className={`w-3 h-3 rounded-[3px] border transition-transform hover:scale-125 ${heatColor(
                      day.seconds
                    )} ${day.dateKey === selectedDateKey ? 'ring-1 ring-[#F1F5F9]' : ''}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
