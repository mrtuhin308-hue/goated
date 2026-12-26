import React, { useMemo } from 'react';
import {
  AlertCircle,
  Bell,
  Calendar,
  Layers,
  RotateCw,
  X,
} from 'lucide-react';
import { SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import {
  getNotificationPermissionState,
  requestRevisionNotificationPermission,
} from '../../services/notifications';
import { AppView } from '../../types/study';
import { diffDaysBetweenDateKeys, formatDateKeyReadable } from '../../utils/time';

interface NotificationCenterPopoverProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onOpenChapter: (chapterId: string) => void;
}

export const NotificationCenterPopover: React.FC<NotificationCenterPopoverProps> = ({
  open,
  onClose,
  onNavigate,
  onOpenChapter,
}) => {
  const {
    revisions,
    chapters,
    flashcards,
    examDeadlines,
    settings,
    todayKey,
    updateSettings,
    addToast,
  } = useStudy();

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );

  const overdueRevs = useMemo(
    () =>
      revisions.filter(
        (r) => r.status === 'pending' && r.scheduledDateKey < todayKey
      ),
    [revisions, todayKey]
  );

  const todayRevs = useMemo(
    () =>
      revisions.filter(
        (r) => r.status === 'pending' && r.scheduledDateKey === todayKey
      ),
    [revisions, todayKey]
  );

  const dueFlashcardsCount = useMemo(
    () => flashcards.filter((f) => f.nextReviewDateKey <= todayKey).length,
    [flashcards, todayKey]
  );

  const upcomingDeadlines = useMemo(() => {
    const items: { id: string; title: string; dateKey: string; daysLeft: number }[] = [];
    if (settings.examDateIso) {
      const dk = settings.examDateIso.slice(0, 10);
      const diff = diffDaysBetweenDateKeys(todayKey, dk);
      if (diff >= 0 && diff <= 14) {
        items.push({ id: 'primary_hsc', title: 'HSC Examination', dateKey: dk, daysLeft: diff });
      }
    }
    for (const ex of examDeadlines) {
      const dk = ex.examDateIso.slice(0, 10);
      const diff = diffDaysBetweenDateKeys(todayKey, dk);
      if (diff >= 0 && diff <= 14) {
        items.push({ id: ex.id, title: ex.title, dateKey: dk, daysLeft: diff });
      }
    }
    return items.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [examDeadlines, settings.examDateIso, todayKey]);

  if (!open) return null;

  const perm = getNotificationPermissionState();

  const handleEnableBrowserNotifications = async () => {
    const res = await requestRevisionNotificationPermission();
    if (res === 'granted') {
      await updateSettings({ notificationsEnabled: true });
      addToast({ title: 'Local browser notifications enabled', tone: 'success' });
    } else {
      await updateSettings({ notificationsEnabled: false });
      addToast({
        title: 'Notification permission not granted',
        description: 'All alerts remain available in this Notification Center.',
        tone: 'info',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Notification Center"
    >
      <div
        className="absolute right-4 sm:right-6 top-16 w-[calc(100vw-2rem)] sm:w-96 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#1E3148] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#22C55E]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Notification Center
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E3148]">
          {/* Browser Permission Prompt */}
          {(!settings.notificationsEnabled || perm !== 'granted') && (
            <div className="p-3.5 bg-slate-50 dark:bg-[#080D14] flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 dark:text-[#94A3B8]">
                Local browser alerts while app is open
              </span>
              <button
                type="button"
                onClick={handleEnableBrowserNotifications}
                className="px-2.5 py-1 rounded font-semibold bg-[#22C55E] text-[#080D14] whitespace-nowrap"
              >
                Enable
              </button>
            </div>
          )}

          {/* Overdue Revisions */}
          {overdueRevs.length > 0 && (
            <div className="p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-rose-500 inline-flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Overdue Revisions ({overdueRevs.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('revisions');
                    onClose();
                  }}
                  className="text-[#22C55E] hover:underline"
                >
                  Review All
                </button>
              </div>
              {overdueRevs.slice(0, 4).map((r) => {
                const ch = chapterMap.get(r.chapterId);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      if (ch) onOpenChapter(ch.id);
                      onClose();
                    }}
                    className="w-full text-left rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs hover:border-[#22C55E]"
                  >
                    <p className="font-medium text-slate-900 dark:text-[#F1F5F9] truncate">
                      {ch?.title || 'Chapter'}
                    </p>
                    <p className="text-[11px] text-rose-400">
                      {SUBJECT_MAP[r.subjectId]?.englishName} · Due{' '}
                      {formatDateKeyReadable(r.scheduledDateKey)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* Due Today Revisions */}
          {todayRevs.length > 0 && (
            <div className="p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#22C55E] inline-flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5" />
                  Due Today ({todayRevs.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('revisions');
                    onClose();
                  }}
                  className="text-[#22C55E] hover:underline"
                >
                  Open Revisions
                </button>
              </div>
              {todayRevs.slice(0, 4).map((r) => {
                const ch = chapterMap.get(r.chapterId);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      if (ch) onOpenChapter(ch.id);
                      onClose();
                    }}
                    className="w-full text-left rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs hover:border-[#22C55E]"
                  >
                    <p className="font-medium text-slate-900 dark:text-[#F1F5F9] truncate">
                      {ch?.title || 'Chapter'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      {SUBJECT_MAP[r.subjectId]?.englishName} · Rev #{r.revisionNumber}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* Due Flashcards */}
          {dueFlashcardsCount > 0 && (
            <div className="p-3.5 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 text-slate-800 dark:text-[#F1F5F9]">
                <Layers className="w-4 h-4 text-[#22C55E]" />
                <span>
                  <strong className="tabular-nums">{dueFlashcardsCount}</strong> flashcard
                  {dueFlashcardsCount > 1 ? 's' : ''} due for review
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onNavigate('revisions');
                  onClose();
                }}
                className="text-[#22C55E] font-medium hover:underline"
              >
                Study
              </button>
            </div>
          )}

          {/* Upcoming Exam Deadlines */}
          {upcomingDeadlines.length > 0 && (
            <div className="p-3.5 space-y-2">
              <span className="text-xs font-semibold text-amber-400 inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Upcoming Deadlines
              </span>
              {upcomingDeadlines.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 flex items-center justify-between text-xs"
                >
                  <span className="font-medium text-slate-900 dark:text-[#F1F5F9] truncate">
                    {ex.title}
                  </span>
                  <span className="font-mono-tabular text-amber-400 shrink-0">
                    {ex.daysLeft === 0 ? 'Today' : `${ex.daysLeft}d left`}
                  </span>
                </div>
              ))}
            </div>
          )}

          {overdueRevs.length === 0 &&
            todayRevs.length === 0 &&
            dueFlashcardsCount === 0 &&
            upcomingDeadlines.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                No overdue revisions, due flashcards, or upcoming exam alerts right now.
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
