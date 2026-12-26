import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import {
  generateChaptersCsv,
  generateTopicsCsv,
  validateBackupJson,
} from '../../services/storage';
import { formatIsoDateTime } from '../../utils/time';

export const DataManagementView: React.FC = () => {
  const {
    chapters,
    topics,
    problems,
    formulas,
    questions,
    notes,
    sessions,
    pomodoroRecords,
    revisions,
    journalEntries,
    plannerTasks,
    recallSessions,
    flashcards,
    quizAttempts,
    mistakes,
    studyResources,
    examDeadlines,
    customTags,
    calendarNotes,
    flashcardReviews,
    achievementUnlocks,
    personalRecords,
    flourishState,
    settings,
    todayKey,
    detectDuplicates,
    cleanDuplicates,
    exportBackup,
    importBackup,
    getFullState,
    requestConfirm,
    addToast,
  } = useStudy();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [scanResult, setScanResult] = useState<ReturnType<typeof detectDuplicates> | null>(
    null
  );

  const storeCounts = useMemo(
    () => [
      { label: 'Chapters', count: chapters.length },
      { label: 'Topics', count: topics.length },
      { label: 'Study Sessions', count: sessions.length },
      { label: 'Pomodoro Logs', count: pomodoroRecords.length },
      { label: 'Revisions', count: revisions.length },
      { label: 'Planner Tasks', count: plannerTasks.length },
      { label: 'Formulas', count: formulas.length },
      { label: 'Problems', count: problems.length },
      { label: 'Difficult Questions', count: questions.length },
      { label: 'Chapter Notes', count: notes.length },
      { label: 'Active Recall Logs', count: recallSessions.length },
      { label: 'Flashcards', count: flashcards.length },
      { label: 'Test & Mock Records', count: quizAttempts.length },
      { label: 'Mistake Logs', count: mistakes.length },
      { label: 'Study Resources', count: studyResources.length },
      { label: 'Journal Entries', count: journalEntries.length },
      { label: 'Calendar Notes', count: calendarNotes.length },
      { label: 'Flashcard Reviews', count: flashcardReviews.length },
      { label: 'Achievement Unlocks', count: achievementUnlocks.length },
      { label: 'Personal Records', count: personalRecords.length },
      { label: 'FLOURISH Stage', count: flourishState.highestStageReached },
      { label: 'Exam Deadlines & Tags', count: examDeadlines.length + customTags.length },
    ],
    [
      achievementUnlocks.length,
      calendarNotes.length,
      chapters.length,
      customTags.length,
      examDeadlines.length,
      flashcardReviews.length,
      flashcards.length,
      flourishState.highestStageReached,
      formulas.length,
      journalEntries.length,
      mistakes.length,
      notes.length,
      personalRecords.length,
      plannerTasks.length,
      pomodoroRecords.length,
      problems.length,
      questions.length,
      quizAttempts.length,
      recallSessions.length,
      revisions.length,
      sessions.length,
      studyResources.length,
      topics.length,
    ]
  );

  const totalRecords = storeCounts.reduce((sum, item) => sum + item.count, 0);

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
    addToast({ title: 'Full JSON backup downloaded', tone: 'success' });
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
    addToast({ title: 'Chapters CSV exported', tone: 'success' });
  };

  const handleExportTopicsCsv = () => {
    const csv = generateTopicsCsv(getFullState());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lumora-hsc-topics-${todayKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast({ title: 'Topics CSV exported', tone: 'success' });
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
        message: `This will replace your current local IndexedDB records with the backup from ${payload.exportedAt.slice(
          0,
          10
        )} (${counts.chapters} chapters, ${counts.topics} topics, ${counts.sessions} sessions, ${
          counts.revisions
        } revisions, ${counts.flashcards} flashcards, ${counts.mistakes} mistakes).`,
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

  const handleScanDuplicates = () => {
    const res = detectDuplicates();
    setScanResult(res);
    addToast({
      title:
        res.totalDuplicates === 0
          ? 'No duplicates found'
          : `${res.totalDuplicates} duplicate record${res.totalDuplicates > 1 ? 's' : ''} detected`,
      tone: res.totalDuplicates === 0 ? 'success' : 'warning',
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
          Data Health, Backup & Recovery Center
        </h1>
        <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
          Inspect local IndexedDB storage health, scan for duplicate entries, and create or restore portable JSON/CSV backups.
        </p>
      </div>

      {/* Local Storage Architecture Notice */}
      <div className="rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/[0.05] p-5 flex items-start gap-3.5">
        <HardDrive className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs sm:text-sm">
          <h2 className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
            100% Local-First Persistence (IndexedDB)
          </h2>
          <p className="text-slate-600 dark:text-[#94A3B8] leading-relaxed">
            All study records are stored privately inside your browser's local IndexedDB database with no external server, login, or cloud database required. Because local browser storage stays on this device only, export periodic JSON backups before clearing browser data or switching devices.
          </p>
        </div>
      </div>

      {/* Backup & Recovery Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-[#1E3148] pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Portable Backup & Restore
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Last backup:{' '}
                {settings.lastBackupAt
                  ? formatIsoDateTime(settings.lastBackupAt)
                  : 'No backup exported yet'}
              </p>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-[#22C55E]">
              {totalRecords} total records
            </span>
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

            <button
              type="button"
              onClick={handleExportTopicsCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#22C55E]" />
              Export Topics CSV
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
              Restore from JSON Backup
            </button>
          </div>
        </div>

        {/* Duplicate Scanner & Cleanup */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Duplicate Integrity Check
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Scan chapters, topics, formulas, and flashcards for accidental duplicates.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleScanDuplicates}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#22C55E]" />
              Scan for Duplicates
            </button>

            {scanResult && scanResult.totalDuplicates > 0 && (
              <button
                type="button"
                onClick={() =>
                  requestConfirm({
                    title: 'Clean Duplicate Records?',
                    message: `Remove ${scanResult.totalDuplicates} detected duplicate item(s)? Your original entries will be preserved.`,
                    confirmLabel: 'Remove Duplicates',
                    onConfirm: async () => {
                      await cleanDuplicates();
                      setScanResult(detectDuplicates());
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] text-[#080D14]"
              >
                Clean {scanResult.totalDuplicates} Duplicates
              </button>
            )}
          </div>

          {scanResult && (
            <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3 text-xs space-y-1 text-slate-600 dark:text-[#94A3B8] tabular-nums">
              {scanResult.totalDuplicates === 0 ? (
                <div className="flex items-center gap-2 text-[#22C55E] font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Database verified clean (0 duplicate items).
                </div>
              ) : (
                <>
                  <p>Duplicate Chapters: {scanResult.duplicateChapterIds.length}</p>
                  <p>Duplicate Topics: {scanResult.duplicateTopicIds.length}</p>
                  <p>Duplicate Formulas: {scanResult.duplicateFormulaIds.length}</p>
                  <p>Duplicate Flashcards: {scanResult.duplicateFlashcardIds.length}</p>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Store Breakdown Grid */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-[#22C55E]" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            IndexedDB Store Breakdown
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {storeCounts.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3"
            >
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] block truncate">
                {item.label}
              </span>
              <span className="mt-1 block text-lg font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                {item.count}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
