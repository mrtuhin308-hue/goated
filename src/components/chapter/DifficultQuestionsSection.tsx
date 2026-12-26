import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, CheckCircle2, Circle, Edit3, Pin, Plus, RotateCw, Trash2 } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { formatIsoShort } from '../../utils/time';
import { KeepSectionToolbar, TagMultiSelector } from './KeepSectionToolbar';

interface DifficultQuestionsSectionProps {
  chapterId: string;
  topicId?: string | null;
}

export const DifficultQuestionsSection: React.FC<DifficultQuestionsSectionProps> = ({
  chapterId,
  topicId,
}) => {
  const {
    questions,
    customTags,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    registerFlushHandler,
    requestConfirm,
  } = useStudy();
  const chapterQuestions = questions.filter(
    (q) => q.chapterId === chapterId && (!topicId || q.topicId === topicId)
  );

  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [solution, setSolution] = useState('');
  const [solved, setSolved] = useState(false);
  const [markedForRevision, setMarkedForRevision] = useState(true);
  const [newTags, setNewTags] = useState<string[]>([]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState({
    title: '',
    description: '',
    solution: '',
    solved: false,
    markedForRevision: true,
    tags: [] as string[],
  });

  const editTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyEditRef = useRef<{ id: string; data: typeof editData } | null>(null);

  const flushEdit = useCallback(async () => {
    if (editTimerRef.current) {
      clearTimeout(editTimerRef.current);
      editTimerRef.current = null;
    }
    const pending = dirtyEditRef.current;
    if (!pending) return;
    dirtyEditRef.current = null;
    if (pending.data.title.trim()) {
      await updateQuestion(pending.id, pending.data);
    }
  }, [updateQuestion]);

  const scheduleEditSave = useCallback(
    (id: string, next: typeof editData, immediate = false) => {
      dirtyEditRef.current = { id, data: next };
      if (editTimerRef.current) clearTimeout(editTimerRef.current);
      if (immediate) {
        void flushEdit();
        return;
      }
      editTimerRef.current = setTimeout(() => {
        void flushEdit();
      }, 450);
    },
    [flushEdit]
  );

  useEffect(() => {
    const unregister = registerFlushHandler(flushEdit);
    return () => {
      unregister();
      void flushEdit();
    };
  }, [flushEdit, registerFlushHandler]);

  const archivedCount = chapterQuestions.filter((q) => q.archived).length;
  const visibleQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chapterQuestions
      .filter((item) => Boolean(item.archived) === showArchived)
      .filter((item) => !selectedTag || (item.tags || []).includes(selectedTag))
      .filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.solution.toLowerCase().includes(q)
      )
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [chapterQuestions, search, selectedTag, showArchived]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addQuestion(chapterId, {
      title,
      description,
      solution,
      solved,
      markedForRevision,
      tags: newTags,
      topicId: topicId ?? null,
    });
    setTitle('');
    setDescription('');
    setSolution('');
    setSolved(false);
    setMarkedForRevision(true);
    setNewTags([]);
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Difficult Questions
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {chapterQuestions.filter((q) => q.solved && !q.archived).length} solved ·{' '}
            {chapterQuestions.filter((q) => !q.solved && !q.archived).length} unsolved
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Question
        </button>
      </div>

      <KeepSectionToolbar
        search={search}
        onSearchChange={setSearch}
        selectedTag={selectedTag}
        onSelectTag={setSelectedTag}
        showArchived={showArchived}
        onToggleArchived={() => setShowArchived((v) => !v)}
        archivedCount={archivedCount}
        customTags={customTags}
        placeholder="Search difficult questions..."
      />

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#22C55E]/50 bg-white dark:bg-[#132337] p-4 space-y-3"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Question title or board/admission reference..."
            autoFocus
            className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
          />
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Question statement / stem..."
            className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
          />
          <textarea
            rows={2}
            value={solution}
            onChange={(e) => setSolution(e.target.value)}
            placeholder="Optional solution or explanation..."
            className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
          />
          <TagMultiSelector selectedTags={newTags} customTags={customTags} onChange={setNewTags} />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-[#F1F5F9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={solved}
                  onChange={(e) => setSolved(e.target.checked)}
                  className="accent-[#22C55E]"
                />
                Solved
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-[#F1F5F9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={markedForRevision}
                  onChange={(e) => setMarkedForRevision(e.target.checked)}
                  className="accent-[#22C55E]"
                />
                Include in Revision Queue
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!title.trim()}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] disabled:opacity-40"
              >
                Save Question
              </button>
            </div>
          </div>
        </form>
      )}

      {visibleQuestions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-[#F1F5F9]">
            {showArchived ? 'No archived questions' : 'No difficult questions match this view'}
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
            Save tricky MCQ, CQ, or conceptual questions here so you can revisit them before exams.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleQuestions.map((q) => {
            const isEditing = editingId === q.id;
            return (
              <div
                key={q.id}
                className={`rounded-xl border p-4 flex flex-col justify-between ${
                  q.pinned
                    ? 'border-[#22C55E]/55 bg-[#22C55E]/[0.04] dark:bg-[#132337]'
                    : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337]'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editData.title}
                      onChange={(e) => {
                        const next = { ...editData, title: e.target.value };
                        setEditData(next);
                        scheduleEditSave(q.id, next);
                      }}
                      onBlur={() => void flushEdit()}
                      className="w-full rounded-lg border border-[#22C55E] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-sm text-slate-900 dark:text-[#F1F5F9]"
                    />
                    <textarea
                      rows={3}
                      value={editData.description}
                      onChange={(e) => {
                        const next = { ...editData, description: e.target.value };
                        setEditData(next);
                        scheduleEditSave(q.id, next);
                      }}
                      onBlur={() => void flushEdit()}
                      placeholder="Question description..."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                    />
                    <textarea
                      rows={2}
                      value={editData.solution}
                      onChange={(e) => {
                        const next = { ...editData, solution: e.target.value };
                        setEditData(next);
                        scheduleEditSave(q.id, next);
                      }}
                      onBlur={() => void flushEdit()}
                      placeholder="Solution / explanation..."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                    />
                    <TagMultiSelector
                      selectedTags={editData.tags}
                      customTags={customTags}
                      onChange={(tags) => {
                        const next = { ...editData, tags };
                        setEditData(next);
                        scheduleEditSave(q.id, next, true);
                      }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-[#F1F5F9]">
                          <input
                            type="checkbox"
                            checked={editData.solved}
                            onChange={(e) => {
                              const next = { ...editData, solved: e.target.checked };
                              setEditData(next);
                              scheduleEditSave(q.id, next, true);
                            }}
                            className="accent-[#22C55E]"
                          />
                          Solved
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-[#F1F5F9]">
                          <input
                            type="checkbox"
                            checked={editData.markedForRevision}
                            onChange={(e) => {
                              const next = {
                                ...editData,
                                markedForRevision: e.target.checked,
                              };
                              setEditData(next);
                              scheduleEditSave(q.id, next, true);
                            }}
                            className="accent-[#22C55E]"
                          />
                          Revise
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await flushEdit();
                          setEditingId(null);
                        }}
                        className="px-3 py-1 rounded-md bg-[#22C55E] text-[#080D14] text-xs font-semibold"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                          {q.title}
                        </h3>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateQuestion(q.id, { pinned: !q.pinned })}
                            aria-label="Pin question"
                            className={`p-1 rounded-md ${
                              q.pinned ? 'text-[#22C55E]' : 'text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateQuestion(q.id, { archived: !q.archived })}
                            aria-label="Archive question"
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(q.id);
                              setEditData({
                                title: q.title,
                                description: q.description,
                                solution: q.solution,
                                solved: q.solved,
                                markedForRevision: q.markedForRevision ?? true,
                                tags: q.tags || [],
                              });
                            }}
                            aria-label="Edit question"
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requestConfirm({
                                title: 'Delete Question?',
                                message: `Delete "${q.title}"?`,
                                confirmLabel: 'Delete',
                                destructive: true,
                                onConfirm: () => deleteQuestion(q.id),
                              })
                            }
                            aria-label="Delete question"
                            className="p-1 rounded-md text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {q.description && (
                        <p className="mt-2.5 text-xs text-slate-700 dark:text-[#F1F5F9] whitespace-pre-wrap leading-relaxed">
                          {q.description}
                        </p>
                      )}

                      {q.solution && (
                        <div className="mt-3 rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] p-3">
                          <p className="text-[11px] font-medium text-[#22C55E] mb-1">
                            Solution / Explanation
                          </p>
                          <p className="text-xs text-slate-700 dark:text-[#F1F5F9] whitespace-pre-wrap leading-relaxed">
                            {q.solution}
                          </p>
                        </div>
                      )}

                      {q.tags && q.tags.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {q.tags.map((tg) => (
                            <span
                              key={tg}
                              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#080D14] text-[10px] text-slate-600 dark:text-[#94A3B8]"
                            >
                              {tg}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E3148] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        <span>Added {formatIsoShort(q.createdAt)}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(q.id, {
                              difficultyCount: (q.difficultyCount || 1) + 1,
                            })
                          }
                          title="Record another struggle attempt"
                          className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:border-amber-400 tabular-nums"
                        >
                          Hard ×{q.difficultyCount || 1} (+1)
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(q.id, { markedForRevision: !q.markedForRevision })
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium ${
                            q.markedForRevision
                              ? 'bg-sky-500/15 text-sky-400'
                              : 'bg-slate-100 dark:bg-[#080D14] text-slate-500'
                          }`}
                        >
                          <RotateCw className="w-3 h-3" />
                          {q.markedForRevision ? 'Queued' : 'Queue'}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQuestion(q.id, { solved: !q.solved })}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                            q.solved
                              ? 'bg-[#22C55E]/15 text-[#22C55E]'
                              : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {q.solved ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Circle className="w-3.5 h-3.5" />
                          )}
                          {q.solved ? 'Solved' : 'Unsolved'}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
