import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarClock,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Plus,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { generateChaptersCsv, validateBackupJson } from '../../services/storage';
import { CustomTag, PriorityLevel, SubjectId } from '../../types/study';
import { computeExamCountdown } from '../../utils/time';

interface SettingsBackupViewProps {
  onNavigateToData?: () => void;
}

export const SettingsBackupView: React.FC<SettingsBackupViewProps> = ({
  onNavigateToData,
}) => {
  const {
    now,
    settings,
    examDeadlines,
    customTags,
    updateSettings,
    addExamDeadline,
    deleteExamDeadline,
    addCustomTag,
    deleteCustomTag,
    exportBackup,
    importBackup,
    getFullState,
    registerFlushHandler,
    requestConfirm,
    addToast,
    todayKey,
  } = useStudy();

  const [studyTarget, setStudyTarget] = useState(String(settings.dailyStudyMinutesTarget));
  const [weeklyTarget, setWeeklyTarget] = useState(String(settings.weeklyStudyMinutesTarget));
  const [monthlyTarget, setMonthlyTarget] = useState(String(settings.monthlyStudyMinutesTarget));
  const [topicTarget, setTopicTarget] = useState(String(settings.dailyTopicTarget));
  const [pomodoroTarget, setPomodoroTarget] = useState(String(settings.dailyPomodoroTarget));
  const [weeklyChapterTarget, setWeeklyChapterTarget] = useState(
    String(settings.weeklyChapterTarget)
  );
  const [weeklyRevisionTarget, setWeeklyRevisionTarget] = useState(
    String(settings.weeklyRevisionTarget)
  );
  const [availableHours, setAvailableHours] = useState(
    String(settings.availableDailyStudyHours)
  );
  const [examDate, setExamDate] = useState(settings.examDateIso || '');
  const [intervalsInput, setIntervalsInput] = useState(settings.revisionIntervals.join(', '));
  const [focusMins, setFocusMins] = useState(String(settings.pomodoroFocusMinutes));
  const [breakMins, setBreakMins] = useState(String(settings.pomodoroBreakMinutes));
  const [preferredCalView, setPreferredCalView] = useState<'day' | 'week' | 'month'>(
    settings.preferredCalendarView
  );

  // Multi-Exam Deadline Form
  const [deadlineTitle, setDeadlineTitle] = useState('');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineSubject, setDeadlineSubject] = useState<string>('');
  const [deadlineNotes, setDeadlineNotes] = useState('');

  // Custom Tag Form
  const [tagName, setTagName] = useState('');
  const [tagCategory, setTagCategory] = useState<CustomTag['category']>('general');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const prefTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyPrefsRef = useRef<{
    studyTarget: string;
    weeklyTarget: string;
    monthlyTarget: string;
    topicTarget: string;
    pomodoroTarget: string;
    weeklyChapterTarget: string;
    weeklyRevisionTarget: string;
    availableHours: string;
    examDate: string;
    intervalsInput: string;
    focusMins: string;
    breakMins: string;
    preferredCalView: 'day' | 'week' | 'month';
  } | null>(null);

  const commitPreferences = useCallback(
    async (draft: NonNullable<typeof dirtyPrefsRef.current>) => {
      const parsedIntervals = draft.intervalsInput
        .split(',')
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => !Number.isNaN(n) && n > 0)
        .sort((a, b) => a - b);

      await updateSettings({
        dailyStudyMinutesTarget: Math.max(15, parseInt(draft.studyTarget, 10) || 240),
        weeklyStudyMinutesTarget: Math.max(60, parseInt(draft.weeklyTarget, 10) || 1500),
        monthlyStudyMinutesTarget: Math.max(240, parseInt(draft.monthlyTarget, 10) || 6000),
        dailyTopicTarget: Math.max(1, parseInt(draft.topicTarget, 10) || 5),
        dailyPomodoroTarget: Math.max(1, parseInt(draft.pomodoroTarget, 10) || 4),
        weeklyChapterTarget: Math.max(1, parseInt(draft.weeklyChapterTarget, 10) || 3),
        weeklyRevisionTarget: Math.max(1, parseInt(draft.weeklyRevisionTarget, 10) || 10),
        availableDailyStudyHours: Math.max(
          0.5,
          Math.min(16, parseFloat(draft.availableHours) || 4)
        ),
        examDateIso: draft.examDate.trim() || null,
        revisionIntervals: parsedIntervals.length > 0 ? parsedIntervals : [1, 3, 7, 30],
        pomodoroFocusMinutes: Math.max(5, Math.min(120, parseInt(draft.focusMins, 10) || 50)),
        pomodoroBreakMinutes: Math.max(1, Math.min(60, parseInt(draft.breakMins, 10) || 10)),
        preferredCalendarView: draft.preferredCalView,
      });
    },
    [updateSettings]
  );

  const flushPreferences = useCallback(async () => {
    if (prefTimerRef.current) {
      clearTimeout(prefTimerRef.current);
      prefTimerRef.current = null;
    }
    const pending = dirtyPrefsRef.current;
    if (!pending) return;
    dirtyPrefsRef.current = null;
    await commitPreferences(pending);
  }, [commitPreferences]);

  const schedulePreferencesSave = useCallback(
    (
      override: Partial<NonNullable<typeof dirtyPrefsRef.current>> = {},
      immediate = false
    ) => {
      const next = {
        studyTarget,
        weeklyTarget,
        monthlyTarget,
        topicTarget,
        pomodoroTarget,
        weeklyChapterTarget,
        weeklyRevisionTarget,
        availableHours,
        examDate,
        intervalsInput,
        focusMins,
        breakMins,
        preferredCalView,
        ...override,
      };
      dirtyPrefsRef.current = next;
      if (prefTimerRef.current) clearTimeout(prefTimerRef.current);
      if (immediate) {
        prefTimerRef.current = null;
        dirtyPrefsRef.current = null;
        void commitPreferences(next);
        return;
      }
      prefTimerRef.current = setTimeout(() => {
        void flushPreferences();
      }, 450);
    },
    [
      availableHours,
      breakMins,
      commitPreferences,
      examDate,
      flushPreferences,
      focusMins,
      intervalsInput,
      monthlyTarget,
      pomodoroTarget,
      preferredCalView,
      studyTarget,
      topicTarget,
      weeklyChapterTarget,
      weeklyRevisionTarget,
      weeklyTarget,
    ]
  );

  useEffect(() => {
    const unregister = registerFlushHandler(flushPreferences);
    return () => {
      unregister();
      void flushPreferences();
    };
  }, [flushPreferences, registerFlushHandler]);

  const handlePriorityChange = async (subjectId: SubjectId, priority: PriorityLevel) => {
    await updateSettings({
      subjectPriorities: {
        ...settings.subjectPriorities,
        [subjectId]: priority,
      },
    });
  };

  const handleToggleWidget = async (id: string) => {
    const next = settings.dashboardWidgets.map((w) =>
      w.id === id ? { ...w, visible: !w.visible } : w
    );
    await updateSettings({ dashboardWidgets: next });
  };

  const handleMoveWidget = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= settings.dashboardWidgets.length) return;
    const next = [...settings.dashboardWidgets];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    await updateSettings({ dashboardWidgets: next });
  };

  const handleAddDeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deadlineTitle.trim() || !deadlineDate) return;
    await addExamDeadline({
      title: deadlineTitle.trim(),
      examDateIso: deadlineDate,
      subjectId: deadlineSubject ? (deadlineSubject as SubjectId) : null,
      notes: deadlineNotes.trim(),
    });
    setDeadlineTitle('');
    setDeadlineDate('');
    setDeadlineSubject('');
    setDeadlineNotes('');
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagName.trim()) return;
    await addCustomTag(tagName.trim(), tagCategory);
    setTagName('');
  };

  const handleExportJson = () => {
    const payload = exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lumora-hsc-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    updateSettings({ lastBackupAt: new Date().toISOString() });
    addToast({ title: 'JSON backup downloaded', tone: 'success' });
  };

  const handleExportCsv = () => {
    const csv = generateChaptersCsv(getFullState());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lumora-hsc-chapters-${todayKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast({ title: 'CSV study report downloaded', tone: 'success' });
  };

  const handleSelectBackupFile = async (file: File) => {
    try {
      const text = await file.text();
      const validation = validateBackupJson(text);
      if (!validation.valid || !validation.payload || !validation.counts) {
        addToast({
          title: 'Backup validation failed',
          description: validation.error || 'Malformed JSON backup file.',
          tone: 'error',
        });
        return;
      }

      const { counts, payload } = validation;
      requestConfirm({
        title: 'Restore Study Backup?',
        message: `This will replace your current study records with the backup from ${payload.exportedAt.slice(
          0,
          10
        )} (${counts.chapters} chapters, ${counts.topics} topics, ${counts.sessions} sessions, ${
          counts.revisions
        } revisions, ${counts.flashcards} flashcards).`,
        confirmLabel: 'Restore Backup',
        destructive: true,
        onConfirm: () => importBackup(payload),
      });
    } catch {
      addToast({
        title: 'Unable to read file',
        description: 'Please select a valid UTF-8 JSON backup file.',
        tone: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Settings, Targets & Customization
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Configure daily/weekly/monthly goals, exam deadlines, subject priorities, custom tags, and dashboard widgets.
          </p>
        </div>

        {onNavigateToData && (
          <button
            type="button"
            onClick={onNavigateToData}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E] self-start sm:self-auto"
          >
            <Database className="w-4 h-4 text-[#22C55E]" />
            Open Data Health Center
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Study Goals & Schedule Form (Auto-Saved) */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Goals, Planner Capacity & Timer Configuration
          </h2>
          <span className="text-[11px] font-medium text-[#22C55E]">
            Changes auto-save automatically
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="settings-daily-study-target"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Daily Study Target (min)
            </label>
            <input
              id="settings-daily-study-target"
              type="number"
              min={15}
              max={960}
              value={studyTarget}
              onChange={(e) => {
                const v = e.target.value;
                setStudyTarget(v);
                schedulePreferencesSave({ studyTarget: v });
              }}
              onBlur={() => void flushPreferences()}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div>
            <label
              htmlFor="settings-weekly-study-target"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Weekly Study Target (min)
            </label>
            <input
              id="settings-weekly-study-target"
              type="number"
              min={60}
              max={6000}
              value={weeklyTarget}
              onChange={(e) => {
                const v = e.target.value;
                setWeeklyTarget(v);
                schedulePreferencesSave({ weeklyTarget: v });
              }}
              onBlur={() => void flushPreferences()}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div>
            <label
              htmlFor="settings-monthly-study-target"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Monthly Study Target (min)
            </label>
            <input
              id="settings-monthly-study-target"
              type="number"
              min={240}
              max={25000}
              value={monthlyTarget}
              onChange={(e) => {
                const v = e.target.value;
                setMonthlyTarget(v);
                schedulePreferencesSave({ monthlyTarget: v });
              }}
              onBlur={() => void flushPreferences()}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div>
            <label
              htmlFor="settings-available-hours"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Planner Daily Hours Capacity
            </label>
            <input
              id="settings-available-hours"
              type="number"
              step="0.5"
              min={0.5}
              max={16}
              value={availableHours}
              onChange={(e) => {
                const v = e.target.value;
                setAvailableHours(v);
                schedulePreferencesSave({ availableHours: v });
              }}
              onBlur={() => void flushPreferences()}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#22C55E]"
            />
          </div>

          <div>
            <label
              htmlFor="settings-daily-topic-target"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Daily Topic Target
            </label>
            <input
              id="settings-daily-topic-target"
              type="number"
              min={1}
              max={100}
              value={topicTarget}
              onChange={(e) => {
                const v = e.target.value;
                setTopicTarget(v);
                schedulePreferencesSave({ topicTarget: v });
              }}
              onBlur={() => void flushPreferences()}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div>
            <label
              htmlFor="settings-daily-pomodoro-target"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Daily Pomodoro Target
            </label>
            <input
              id="settings-daily-pomodoro-target"
              type="number"
              min={1}
              max={24}
              value={pomodoroTarget}
              onChange={(e) => {
                const v = e.target.value;
                setPomodoroTarget(v);
                schedulePreferencesSave({ pomodoroTarget: v });
              }}
              onBlur={() => void flushPreferences()}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div>
            <label
              htmlFor="settings-weekly-chapter-target"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Weekly Chapter Target
            </label>
            <input
              id="settings-weekly-chapter-target"
              type="number"
              min={1}
              max={50}
              value={weeklyChapterTarget}
              onChange={(e) => {
                const v = e.target.value;
                setWeeklyChapterTarget(v);
                schedulePreferencesSave({ weeklyChapterTarget: v });
              }}
              onBlur={() => void flushPreferences()}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div>
            <label
              htmlFor="settings-weekly-revision-target"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Weekly Revision Target
            </label>
            <input
              id="settings-weekly-revision-target"
              type="number"
              min={1}
              max={100}
              value={weeklyRevisionTarget}
              onChange={(e) => {
                const v = e.target.value;
                setWeeklyRevisionTarget(v);
                schedulePreferencesSave({ weeklyRevisionTarget: v });
              }}
              onBlur={() => void flushPreferences()}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#22C55E]"
            />
          </div>

          <div>
            <label
              htmlFor="settings-primary-exam-date"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Primary HSC Exam Date (Asia/Dhaka)
            </label>
            <input
              id="settings-primary-exam-date"
              type="datetime-local"
              value={examDate}
              onChange={(e) => {
                const v = e.target.value;
                setExamDate(v);
                schedulePreferencesSave({ examDate: v });
              }}
              onBlur={() => void flushPreferences()}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div>
            <label
              htmlFor="settings-revision-intervals"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Revision Intervals (days)
            </label>
            <input
              id="settings-revision-intervals"
              type="text"
              value={intervalsInput}
              onChange={(e) => {
                const v = e.target.value;
                setIntervalsInput(v);
                schedulePreferencesSave({ intervalsInput: v });
              }}
              onBlur={() => void flushPreferences()}
              placeholder="1, 3, 7, 30"
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] font-mono focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="settings-focus-mins"
                className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
              >
                Focus (min)
              </label>
              <input
                id="settings-focus-mins"
                type="number"
                min={5}
                max={120}
                value={focusMins}
                onChange={(e) => {
                  const v = e.target.value;
                  setFocusMins(v);
                  schedulePreferencesSave({ focusMins: v });
                }}
                onBlur={() => void flushPreferences()}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="settings-break-mins"
                className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
              >
                Break (min)
              </label>
              <input
                id="settings-break-mins"
                type="number"
                min={1}
                max={60}
                value={breakMins}
                onChange={(e) => {
                  const v = e.target.value;
                  setBreakMins(v);
                  schedulePreferencesSave({ breakMins: v });
                }}
                onBlur={() => void flushPreferences()}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] tabular-nums"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="settings-calendar-view"
              className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
            >
              Default Calendar View
            </label>
            <select
              id="settings-calendar-view"
              value={preferredCalView}
              onChange={(e) => {
                const v = e.target.value as 'day' | 'week' | 'month';
                setPreferredCalView(v);
                schedulePreferencesSave({ preferredCalView: v }, true);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </div>
        </div>
      </div>

      {/* Subject Priority Weights & Multi-Exam Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Subject Priority Weights
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Influences Smart Planner study recommendations across your 7 HSC subjects
            </p>
          </div>

          <div className="space-y-2.5">
            {HSC_SUBJECTS.map((subj) => (
              <div
                key={subj.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                    {subj.englishName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                    {subj.banglaName}
                  </p>
                </div>
                <select
                  value={settings.subjectPriorities[subj.id] || 'medium'}
                  onChange={(e) =>
                    handlePriorityChange(subj.id, e.target.value as PriorityLevel)
                  }
                  className="rounded-md border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#142337] px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-[#F1F5F9]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Multi-Exam Deadlines */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#22C55E]" />
              Exam Deadlines & Test Schedule
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Track individual college exams, model tests, or practical dates alongside the main HSC exam
            </p>
          </div>

          <form onSubmit={handleAddDeadline} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={deadlineTitle}
              onChange={(e) => setDeadlineTitle(e.target.value)}
              placeholder="Exam title (e.g. Physics 1st Paper Model Test)"
              required
              className="sm:col-span-5 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
            />
            <input
              type="datetime-local"
              value={deadlineDate}
              onChange={(e) => setDeadlineDate(e.target.value)}
              required
              className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
            />
            <select
              value={deadlineSubject}
              onChange={(e) => setDeadlineSubject(e.target.value)}
              className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="">All Subjects</option>
              {HSC_SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.englishName}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={deadlineNotes}
              onChange={(e) => setDeadlineNotes(e.target.value)}
              placeholder="Optional syllabus / room notes..."
              className="sm:col-span-9 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
            />
            <button
              type="submit"
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Exam
            </button>
          </form>

          {examDeadlines.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              No secondary exam deadlines added yet.
            </p>
          ) : (
            <div className="space-y-2">
              {examDeadlines.map((ex) => {
                const cd = computeExamCountdown(ex.examDateIso, now);
                return (
                  <div
                    key={ex.id}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                        {ex.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate">
                        {ex.subjectId ? `${SUBJECT_MAP[ex.subjectId]?.englishName} · ` : ''}
                        {ex.examDateIso.replace('T', ' ')}
                        {cd && !cd.isPast ? ` · ${cd.days}d ${cd.hours}h remaining` : cd ? ' · Passed' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteExamDeadline(ex.id)}
                      aria-label="Delete exam deadline"
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Dashboard Widget Customizer + Custom Tag Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Dashboard Widget Order & Visibility
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Reorder or hide modules on your main ORCA Dashboard
            </p>
          </div>

          <div className="space-y-2">
            {settings.dashboardWidgets.map((widget, idx) => (
              <div
                key={widget.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2"
              >
                <span
                  className={`text-xs font-medium ${
                    widget.visible
                      ? 'text-slate-900 dark:text-[#F1F5F9]'
                      : 'text-slate-400 line-through'
                  }`}
                >
                  {idx + 1}. {widget.label}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveWidget(idx, -1)}
                    aria-label="Move widget up"
                    className="p-1.5 rounded text-slate-500 hover:text-[#22C55E] disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === settings.dashboardWidgets.length - 1}
                    onClick={() => handleMoveWidget(idx, 1)}
                    aria-label="Move widget down"
                    className="p-1.5 rounded text-slate-500 hover:text-[#22C55E] disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleWidget(widget.id)}
                    aria-label={widget.visible ? 'Hide widget' : 'Show widget'}
                    className={`p-1.5 rounded ${
                      widget.visible ? 'text-[#22C55E]' : 'text-slate-400'
                    }`}
                  >
                    {widget.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Custom Tags */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#22C55E]" />
              Custom Tag Library
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Organize chapters, flashcards, formulas, and questions with custom labels
            </p>
          </div>

          <form onSubmit={handleAddTag} className="flex items-center gap-2">
            <input
              type="text"
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder="New tag (e.g. Board-2023)"
              required
              className="flex-1 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
            />
            <select
              value={tagCategory}
              onChange={(e) => setTagCategory(e.target.value as CustomTag['category'])}
              className="rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="general">General</option>
              <option value="topic">Topic</option>
              <option value="concept">Concept</option>
              <option value="formula">Formula</option>
              <option value="question">Question</option>
              <option value="priority">Priority</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>

          {customTags.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              No custom tags defined yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1E3148]/70 max-h-64 overflow-y-auto">
              {customTags.map((tag) => (
                <div key={tag.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-[#F1F5F9]">
                      #{tag.name}
                    </span>{' '}
                    <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] capitalize">
                      · {tag.category}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteCustomTag(tag.id)}
                    aria-label="Delete custom tag"
                    className="p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Backup & Export */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Local IndexedDB Backup & Export
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
            All ORCA study data is stored locally in IndexedDB on this browser. Export periodic JSON backups to transfer across devices or protect against browser storage resets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors"
          >
            <Download className="w-4 h-4" />
            Export Full JSON Backup
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#22C55E]" />
            Export Chapters CSV
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handleSelectBackupFile(file);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors"
          >
            <Upload className="w-4 h-4" />
            Import JSON Backup
          </button>
        </div>
      </div>
    </div>
  );
};
