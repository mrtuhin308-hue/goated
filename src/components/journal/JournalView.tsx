import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Clock, Edit3, Plus, Trash2, X } from 'lucide-react';
import { SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { JournalEntry } from '../../types/study';
import {
  formatDateKeyReadable,
  formatDurationCompact,
  formatIsoDateTime,
} from '../../utils/time';

interface JournalViewProps {
  onOpenChapter?: (chapterId: string) => void;
}

export const JournalView: React.FC<JournalViewProps> = ({ onOpenChapter }) => {
  const {
    chapters,
    topics,
    sessions,
    journalEntries,
    todayKey,
    saveJournalEntry,
    deleteJournalEntry,
    registerFlushHandler,
    requestConfirm,
  } = useStudy();

  const [tab, setTab] = useState<'journal' | 'reflections'>('journal');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    dateKey: todayKey,
    chapterId: '' as string,
    studiedToday: '',
    learned: '',
    problemsFaced: '',
    improvementsNeeded: '',
    planForTomorrow: '',
  });

  const draftIdRef = useRef<string | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyFormRef = useRef<typeof form | null>(null);

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );
  const topicMap = useMemo(
    () => new Map(topics.map((t) => [t.id, t])),
    [topics]
  );

  const sessionsWithReflections = useMemo(
    () => sessions.filter((s) => Boolean(s.reflection)),
    [sessions]
  );

  const flushJournalDraft = useCallback(async () => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    const pending = dirtyFormRef.current;
    if (!pending) return;
    dirtyFormRef.current = null;
    const hasAnyContent =
      pending.studiedToday.trim() ||
      pending.learned.trim() ||
      pending.problemsFaced.trim() ||
      pending.improvementsNeeded.trim() ||
      pending.planForTomorrow.trim();
    if (!hasAnyContent) return;

    const saved = await saveJournalEntry(
      {
        id: draftIdRef.current || undefined,
        dateKey: pending.dateKey || todayKey,
        chapterId: pending.chapterId || null,
        studiedToday: pending.studiedToday,
        learned: pending.learned,
        problemsFaced: pending.problemsFaced,
        improvementsNeeded: pending.improvementsNeeded,
        planForTomorrow: pending.planForTomorrow,
      },
      { silent: true }
    );
    draftIdRef.current = saved.id;
    setEditingId(saved.id);
  }, [saveJournalEntry, todayKey]);

  const scheduleDraftSave = useCallback(
    (nextForm: typeof form, immediate = false) => {
      dirtyFormRef.current = nextForm;
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      if (immediate) {
        void flushJournalDraft();
        return;
      }
      draftTimerRef.current = setTimeout(() => {
        void flushJournalDraft();
      }, 450);
    },
    [flushJournalDraft]
  );

  useEffect(() => {
    const unregister = registerFlushHandler(flushJournalDraft);
    return () => {
      unregister();
      void flushJournalDraft();
    };
  }, [flushJournalDraft, registerFlushHandler]);

  const resetForm = () => {
    draftIdRef.current = null;
    dirtyFormRef.current = null;
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    setEditingId(null);
    setForm({
      dateKey: todayKey,
      chapterId: '',
      studiedToday: '',
      learned: '',
      problemsFaced: '',
      improvementsNeeded: '',
      planForTomorrow: '',
    });
  };

  const handleEdit = (entry: JournalEntry) => {
    void flushJournalDraft();
    draftIdRef.current = entry.id;
    setEditingId(entry.id);
    setForm({
      dateKey: entry.dateKey,
      chapterId: entry.chapterId || '',
      studiedToday: entry.studiedToday,
      learned: entry.learned,
      problemsFaced: entry.problemsFaced,
      improvementsNeeded: entry.improvementsNeeded,
      planForTomorrow: entry.planForTomorrow,
    });
    setShowForm(true);
  };

  const handleDone = async (e: React.FormEvent) => {
    e.preventDefault();
    await flushJournalDraft();
    resetForm();
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Study Journal & Session Reflections
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Reflect on daily progress, link reflections to specific chapters, and review session-level takeaways.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#101B2A] border border-slate-200 dark:border-[#1E3148]">
            <button
              type="button"
              onClick={() => setTab('journal')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                tab === 'journal'
                  ? 'bg-white dark:bg-[#142337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              Daily Journal ({journalEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('reflections')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                tab === 'reflections'
                  ? 'bg-white dark:bg-[#142337] text-[#22C55E] shadow-sm'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              Session Reflections ({sessionsWithReflections.length})
            </button>
          </div>

          {tab === 'journal' && (
            <button
              type="button"
              onClick={() => {
                if (showForm) {
                  setShowForm(false);
                  resetForm();
                } else {
                  resetForm();
                  setShowForm(true);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
            >
              {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showForm ? 'Close Editor' : 'New Journal Entry'}
            </button>
          )}
        </div>
      </div>

      {tab === 'journal' ? (
        <>
          {showForm && (
            <form
              onSubmit={handleDone}
              className="rounded-xl border border-[#22C55E]/50 bg-white dark:bg-[#142337] p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    {editingId ? 'Edit Journal Entry' : 'New Daily Reflection'}
                  </h2>
                  <p className="text-[11px] text-[#22C55E]">
                    Journal entries auto-save as you type
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                      Chapter Link
                    </label>
                    <select
                      value={form.chapterId}
                      onChange={(e) => {
                        const next = { ...form, chapterId: e.target.value };
                        setForm(next);
                        scheduleDraftSave(next, true);
                      }}
                      className="rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] max-w-[200px]"
                    >
                      <option value="">General (All Chapters)</option>
                      {chapters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {SUBJECT_MAP[c.subjectId]?.englishName} · {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                      Date
                    </label>
                    <input
                      type="date"
                      value={form.dateKey}
                      onChange={(e) => {
                        const next = { ...form, dateKey: e.target.value };
                        setForm(next);
                        scheduleDraftSave(next, true);
                      }}
                      className="rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                    What I studied today
                  </label>
                  <textarea
                    rows={3}
                    value={form.studiedToday}
                    onChange={(e) => {
                      const next = { ...form, studiedToday: e.target.value };
                      setForm(next);
                      scheduleDraftSave(next);
                    }}
                    onBlur={() => void flushJournalDraft()}
                    placeholder="Subjects, chapters, or problem sets covered..."
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                    What I learned
                  </label>
                  <textarea
                    rows={3}
                    value={form.learned}
                    onChange={(e) => {
                      const next = { ...form, learned: e.target.value };
                      setForm(next);
                      scheduleDraftSave(next);
                    }}
                    onBlur={() => void flushJournalDraft()}
                    placeholder="Core insights, derivations, or concepts clarified..."
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                    What problems I faced
                  </label>
                  <textarea
                    rows={3}
                    value={form.problemsFaced}
                    onChange={(e) => {
                      const next = { ...form, problemsFaced: e.target.value };
                      setForm(next);
                      scheduleDraftSave(next);
                    }}
                    onBlur={() => void flushJournalDraft()}
                    placeholder="Difficult topics, concentration dips, or unsolved questions..."
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                    What I need to improve
                  </label>
                  <textarea
                    rows={3}
                    value={form.improvementsNeeded}
                    onChange={(e) => {
                      const next = { ...form, improvementsNeeded: e.target.value };
                      setForm(next);
                      scheduleDraftSave(next);
                    }}
                    onBlur={() => void flushJournalDraft()}
                    placeholder="Speed, accuracy, formula recall, time management..."
                    className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                  My plan for tomorrow
                </label>
                <textarea
                  rows={2}
                  value={form.planForTomorrow}
                  onChange={(e) => {
                    const next = { ...form, planForTomorrow: e.target.value };
                    setForm(next);
                    scheduleDraftSave(next);
                  }}
                  onBlur={() => void flushJournalDraft()}
                  placeholder="Priority chapters, revisions, or practice targets for tomorrow..."
                  className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
                >
                  Done
                </button>
              </div>
            </form>
          )}

          {journalEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-10 text-center">
              <BookOpen className="w-8 h-8 mx-auto text-slate-400" />
              <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Your Study Journal is Empty
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto">
                Create your first daily journal entry to record what you studied, key learnings, and your plan for tomorrow.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {journalEntries.map((entry) => {
                const linkedCh = entry.chapterId ? chapterMap.get(entry.chapterId) : null;
                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5"
                  >
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#1E3148]">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                            {formatDateKeyReadable(entry.dateKey)}
                          </h3>
                          {linkedCh && (
                            <button
                              type="button"
                              onClick={() => onOpenChapter?.(linkedCh.id)}
                              className="text-xs text-[#22C55E] hover:underline"
                            >
                              · {SUBJECT_MAP[linkedCh.subjectId]?.englishName}: {linkedCh.title}
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5">
                          Updated {formatIsoDateTime(entry.updatedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(entry)}
                          aria-label="Edit journal entry"
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm({
                              title: 'Delete Journal Entry?',
                              message: `Delete your journal entry for ${formatDateKeyReadable(entry.dateKey)}?`,
                              confirmLabel: 'Delete',
                              destructive: true,
                              onConfirm: () => deleteJournalEntry(entry.id),
                            })
                          }
                          aria-label="Delete journal entry"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
                      {entry.studiedToday && (
                        <div>
                          <p className="text-[11px] font-semibold text-[#22C55E] uppercase tracking-wide">
                            Studied Today
                          </p>
                          <p className="mt-1 text-slate-700 dark:text-[#F1F5F9] whitespace-pre-wrap leading-relaxed">
                            {entry.studiedToday}
                          </p>
                        </div>
                      )}
                      {entry.learned && (
                        <div>
                          <p className="text-[11px] font-semibold text-sky-400 uppercase tracking-wide">
                            Key Learnings
                          </p>
                          <p className="mt-1 text-slate-700 dark:text-[#F1F5F9] whitespace-pre-wrap leading-relaxed">
                            {entry.learned}
                          </p>
                        </div>
                      )}
                      {entry.problemsFaced && (
                        <div>
                          <p className="text-[11px] font-semibold text-amber-400 uppercase tracking-wide">
                            Problems Faced
                          </p>
                          <p className="mt-1 text-slate-700 dark:text-[#F1F5F9] whitespace-pre-wrap leading-relaxed">
                            {entry.problemsFaced}
                          </p>
                        </div>
                      )}
                      {entry.improvementsNeeded && (
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wide">
                            Improvements Needed
                          </p>
                          <p className="mt-1 text-slate-700 dark:text-[#F1F5F9] whitespace-pre-wrap leading-relaxed">
                            {entry.improvementsNeeded}
                          </p>
                        </div>
                      )}
                    </div>

                    {entry.planForTomorrow && (
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E3148]">
                        <p className="text-[11px] font-semibold text-[#86D6A5] uppercase tracking-wide">
                          Plan for Tomorrow
                        </p>
                        <p className="mt-1 text-xs sm:text-sm text-slate-700 dark:text-[#F1F5F9] whitespace-pre-wrap leading-relaxed">
                          {entry.planForTomorrow}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : sessionsWithReflections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-10 text-center">
          <Clock className="w-8 h-8 mx-auto text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            No Session Reflections Yet
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto">
            Add reflections to any completed topic timer session inside its Topic Workspace History tab, or write live notes during Pomodoro focus sessions.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sessionsWithReflections.map((sess) => {
            const ch = sess.chapterId ? chapterMap.get(sess.chapterId) : null;
            const tp = sess.topicId ? topicMap.get(sess.topicId) : null;
            return (
              <div
                key={sess.id}
                className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                  <div>
                    {ch ? (
                      <button
                        type="button"
                        onClick={() => onOpenChapter?.(ch.id)}
                        className="font-semibold text-slate-900 dark:text-[#F1F5F9] hover:text-[#22C55E]"
                      >
                        {SUBJECT_MAP[ch.subjectId]?.englishName} · {ch.title}
                        {tp ? ` · ${tp.title}` : ''}
                      </button>
                    ) : (
                      <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                        Pomodoro Focus Session
                      </span>
                    )}
                    <span aria-hidden="true"> · </span>
                    <span>{formatIsoDateTime(sess.endedAt)}</span>
                  </div>
                  <span className="font-mono-tabular font-semibold text-[#22C55E]">
                    {formatDurationCompact(sess.durationSeconds)}
                  </span>
                </div>
                {sess.reflection && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                    {sess.reflection.studied && (
                      <div>
                        <span className="font-semibold text-[#22C55E]">Studied:</span>{' '}
                        <span className="text-slate-700 dark:text-[#F1F5F9]">
                          {sess.reflection.studied}
                        </span>
                      </div>
                    )}
                    {sess.reflection.understood && (
                      <div>
                        <span className="font-semibold text-sky-400">Understood:</span>{' '}
                        <span className="text-slate-700 dark:text-[#F1F5F9]">
                          {sess.reflection.understood}
                        </span>
                      </div>
                    )}
                    {sess.reflection.struggledWith && (
                      <div>
                        <span className="font-semibold text-amber-400">Struggled With:</span>{' '}
                        <span className="text-slate-700 dark:text-[#F1F5F9]">
                          {sess.reflection.struggledWith}
                        </span>
                      </div>
                    )}
                    {sess.reflection.nextStep && (
                      <div>
                        <span className="font-semibold text-[#86D6A5]">Next Step:</span>{' '}
                        <span className="text-slate-700 dark:text-[#F1F5F9]">
                          {sess.reflection.nextStep}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
