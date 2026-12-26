import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, CheckCircle2, Circle, Edit3, Pin, Plus, Trash2 } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { formatIsoShort } from '../../utils/time';
import { KeepSectionToolbar, TagMultiSelector } from './KeepSectionToolbar';

interface ProblemTrackerSectionProps {
  chapterId: string;
  topicId?: string | null;
}

export const ProblemTrackerSection: React.FC<ProblemTrackerSectionProps> = ({ chapterId, topicId }) => {
  const {
    problems,
    customTags,
    addProblem,
    updateProblem,
    deleteProblem,
    registerFlushHandler,
    requestConfirm,
  } = useStudy();
  const chapterProblems = problems.filter(
    (p) => p.chapterId === chapterId && (!topicId || p.topicId === topicId)
  );

  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [struggleReason, setStruggleReason] = useState('');
  const [solution, setSolution] = useState('');
  const [solved, setSolved] = useState(false);
  const [newTags, setNewTags] = useState<string[]>([]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState({
    title: '',
    struggleReason: '',
    solution: '',
    solved: false,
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
      await updateProblem(pending.id, pending.data);
    }
  }, [updateProblem]);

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

  const archivedCount = chapterProblems.filter((p) => p.archived).length;
  const visibleProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chapterProblems
      .filter((p) => Boolean(p.archived) === showArchived)
      .filter((p) => !selectedTag || (p.tags || []).includes(selectedTag))
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.struggleReason.toLowerCase().includes(q) ||
          p.solution.toLowerCase().includes(q)
      )
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [chapterProblems, search, selectedTag, showArchived]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addProblem(chapterId, {
      title,
      struggleReason,
      solution,
      solved,
      tags: newTags,
      topicId: topicId ?? null,
    });
    setTitle('');
    setStruggleReason('');
    setSolution('');
    setSolved(false);
    setNewTags([]);
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Problem & Mistake Tracker
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {chapterProblems.filter((p) => p.solved && !p.archived).length} solved ·{' '}
            {chapterProblems.filter((p) => !p.solved && !p.archived).length} unsolved
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Problem Card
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
        placeholder="Search problem cards..."
      />

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#22C55E]/50 bg-white dark:bg-[#132337] p-4 space-y-3"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Problem / Mistake
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Describe the problem you encountered..."
              autoFocus
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Why I Struggled With It
            </label>
            <textarea
              rows={2}
              value={struggleReason}
              onChange={(e) => setStruggleReason(e.target.value)}
              placeholder="Conceptual gap, calculation error, misread condition..."
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Possible Solution / Fix
            </label>
            <textarea
              rows={2}
              value={solution}
              onChange={(e) => setSolution(e.target.value)}
              placeholder="Steps or approach to resolve it..."
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <TagMultiSelector selectedTags={newTags} customTags={customTags} onChange={setNewTags} />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-[#F1F5F9] cursor-pointer">
              <input
                type="checkbox"
                checked={solved}
                onChange={(e) => setSolved(e.target.checked)}
                className="accent-[#22C55E] rounded"
              />
              Mark as Solved
            </label>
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
                Save Problem
              </button>
            </div>
          </div>
        </form>
      )}

      {visibleProblems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-[#F1F5F9]">
            {showArchived ? 'No archived problems' : 'No problem cards match this view'}
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
            Log problem blockers, reasoning errors, and solutions here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleProblems.map((prob) => {
            const isEditing = editingId === prob.id;
            return (
              <div
                key={prob.id}
                className={`rounded-xl border p-4 flex flex-col justify-between ${
                  prob.pinned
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
                        scheduleEditSave(prob.id, next);
                      }}
                      onBlur={() => void flushEdit()}
                      className="w-full rounded-lg border border-[#22C55E] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-sm text-slate-900 dark:text-[#F1F5F9]"
                    />
                    <textarea
                      rows={2}
                      value={editData.struggleReason}
                      onChange={(e) => {
                        const next = { ...editData, struggleReason: e.target.value };
                        setEditData(next);
                        scheduleEditSave(prob.id, next);
                      }}
                      onBlur={() => void flushEdit()}
                      placeholder="Why I struggled..."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                    />
                    <textarea
                      rows={2}
                      value={editData.solution}
                      onChange={(e) => {
                        const next = { ...editData, solution: e.target.value };
                        setEditData(next);
                        scheduleEditSave(prob.id, next);
                      }}
                      onBlur={() => void flushEdit()}
                      placeholder="Possible solution..."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                    />
                    <TagMultiSelector
                      selectedTags={editData.tags}
                      customTags={customTags}
                      onChange={(tags) => {
                        const next = { ...editData, tags };
                        setEditData(next);
                        scheduleEditSave(prob.id, next, true);
                      }}
                    />
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-[#F1F5F9]">
                        <input
                          type="checkbox"
                          checked={editData.solved}
                          onChange={(e) => {
                            const next = { ...editData, solved: e.target.checked };
                            setEditData(next);
                            scheduleEditSave(prob.id, next, true);
                          }}
                          className="accent-[#22C55E]"
                        />
                        Solved
                      </label>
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
                          {prob.title}
                        </h3>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateProblem(prob.id, { pinned: !prob.pinned })}
                            aria-label="Pin problem"
                            className={`p-1 rounded-md ${
                              prob.pinned ? 'text-[#22C55E]' : 'text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateProblem(prob.id, { archived: !prob.archived })}
                            aria-label="Archive problem"
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(prob.id);
                              setEditData({
                                title: prob.title,
                                struggleReason: prob.struggleReason,
                                solution: prob.solution,
                                solved: prob.solved,
                                tags: prob.tags || [],
                              });
                            }}
                            aria-label="Edit problem"
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requestConfirm({
                                title: 'Delete Problem Card?',
                                message: `Delete "${prob.title}"?`,
                                confirmLabel: 'Delete',
                                destructive: true,
                                onConfirm: () => deleteProblem(prob.id),
                              })
                            }
                            aria-label="Delete problem"
                            className="p-1 rounded-md text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {prob.struggleReason && (
                        <div className="mt-3">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                            Why I struggled
                          </p>
                          <p className="text-xs text-slate-700 dark:text-[#F1F5F9] mt-0.5 whitespace-pre-wrap leading-relaxed">
                            {prob.struggleReason}
                          </p>
                        </div>
                      )}

                      {prob.solution && (
                        <div className="mt-3">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                            Possible solution
                          </p>
                          <p className="text-xs text-slate-700 dark:text-[#F1F5F9] mt-0.5 whitespace-pre-wrap leading-relaxed">
                            {prob.solution}
                          </p>
                        </div>
                      )}

                      {prob.tags && prob.tags.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {prob.tags.map((tg) => (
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

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E3148] flex items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        Logged {formatIsoShort(prob.createdAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateProblem(prob.id, { solved: !prob.solved })}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                          prob.solved
                            ? 'bg-[#22C55E]/15 text-[#22C55E]'
                            : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        {prob.solved ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Circle className="w-3.5 h-3.5" />
                        )}
                        {prob.solved ? 'Solved' : 'Unsolved'}
                      </button>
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
