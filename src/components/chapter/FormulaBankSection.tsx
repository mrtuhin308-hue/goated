import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Edit3, Pin, Plus, RotateCw, Trash2 } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { LatexRenderer } from '../ui/LatexRenderer';
import { KeepSectionToolbar, TagMultiSelector } from './KeepSectionToolbar';

interface FormulaBankSectionProps {
  chapterId: string;
  topicId?: string | null;
}

export const FormulaBankSection: React.FC<FormulaBankSectionProps> = ({ chapterId, topicId }) => {
  const {
    formulas,
    customTags,
    addFormula,
    updateFormula,
    deleteFormula,
    registerFlushHandler,
    requestConfirm,
  } = useStudy();
  const chapterFormulas = formulas.filter(
    (f) => f.chapterId === chapterId && (!topicId || f.topicId === topicId)
  );

  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [explanation, setExplanation] = useState('');
  const [needsRevision, setNeedsRevision] = useState(false);
  const [newTags, setNewTags] = useState<string[]>([]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState({
    title: '',
    content: '',
    explanation: '',
    needsRevision: false,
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
    if (pending.data.title.trim() && pending.data.content.trim()) {
      await updateFormula(pending.id, pending.data);
    }
  }, [updateFormula]);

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

  const archivedCount = chapterFormulas.filter((f) => f.archived).length;
  const visibleFormulas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chapterFormulas
      .filter((f) => Boolean(f.archived) === showArchived)
      .filter((f) => !selectedTag || (f.tags || []).includes(selectedTag))
      .filter(
        (f) =>
          !q ||
          f.title.toLowerCase().includes(q) ||
          f.content.toLowerCase().includes(q) ||
          f.explanation.toLowerCase().includes(q)
      )
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [chapterFormulas, search, selectedTag, showArchived]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    await addFormula(chapterId, {
      title,
      content,
      explanation,
      needsRevision,
      tags: newTags,
      topicId: topicId ?? null,
    });
    setTitle('');
    setContent('');
    setExplanation('');
    setNeedsRevision(false);
    setNewTags([]);
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Formula Bank
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
            Supports LaTeX mathematical notation (e.g. \frac&#123;a&#125;&#123;b&#125; or $E = mc^2$) and Formula Revision marking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Formula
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
        placeholder="Search formulas..."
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
            placeholder="Formula title..."
            autoFocus
            className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
          />
          <textarea
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Formula or LaTeX expression..."
            className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm font-mono text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
          />
          {content.trim() && (
            <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mb-1">
                Live LaTeX Preview
              </p>
              <LatexRenderer content={content} />
            </div>
          )}
          <textarea
            rows={2}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Optional explanation, units, or boundary conditions..."
            className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
          />
          <TagMultiSelector selectedTags={newTags} customTags={customTags} onChange={setNewTags} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#F1F5F9] cursor-pointer">
              <input
                type="checkbox"
                checked={needsRevision}
                onChange={(e) => setNeedsRevision(e.target.checked)}
                className="accent-[#22C55E]"
              />
              Queue in Formula Revision Mode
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
                disabled={!title.trim() || !content.trim()}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] disabled:opacity-40"
              >
                Save Formula
              </button>
            </div>
          </div>
        </form>
      )}

      {visibleFormulas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-[#F1F5F9]">
            {showArchived ? 'No archived formulas' : 'No formulas match this view'}
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
            Add equations and derivations with LaTeX formatting using "+ Add Formula".
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleFormulas.map((item) => {
            const isEditing = editingId === item.id;
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 flex flex-col justify-between ${
                  item.pinned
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
                        scheduleEditSave(item.id, next);
                      }}
                      onBlur={() => void flushEdit()}
                      className="w-full rounded-lg border border-[#22C55E] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-sm text-slate-900 dark:text-[#F1F5F9]"
                    />
                    <textarea
                      rows={2}
                      value={editData.content}
                      onChange={(e) => {
                        const next = { ...editData, content: e.target.value };
                        setEditData(next);
                        scheduleEditSave(item.id, next);
                      }}
                      onBlur={() => void flushEdit()}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-[#F1F5F9]"
                    />
                    {editData.content.trim() && (
                      <div className="rounded-md border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-2">
                        <LatexRenderer content={editData.content} />
                      </div>
                    )}
                    <textarea
                      rows={2}
                      value={editData.explanation}
                      onChange={(e) => {
                        const next = { ...editData, explanation: e.target.value };
                        setEditData(next);
                        scheduleEditSave(item.id, next);
                      }}
                      onBlur={() => void flushEdit()}
                      placeholder="Optional explanation..."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                    />
                    <TagMultiSelector
                      selectedTags={editData.tags}
                      customTags={customTags}
                      onChange={(tags) => {
                        const next = { ...editData, tags };
                        setEditData(next);
                        scheduleEditSave(item.id, next, true);
                      }}
                    />
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-[#F1F5F9]">
                        <input
                          type="checkbox"
                          checked={editData.needsRevision}
                          onChange={(e) => {
                            const next = { ...editData, needsRevision: e.target.checked };
                            setEditData(next);
                            scheduleEditSave(item.id, next, true);
                          }}
                          className="accent-[#22C55E]"
                        />
                        Needs Revision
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
                          {item.title}
                        </h3>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateFormula(item.id, { pinned: !item.pinned })}
                            aria-label="Pin formula"
                            className={`p-1 rounded-md ${
                              item.pinned ? 'text-[#22C55E]' : 'text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateFormula(item.id, { archived: !item.archived })}
                            aria-label="Archive formula"
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setEditData({
                                title: item.title,
                                content: item.content,
                                explanation: item.explanation,
                                needsRevision: Boolean(item.needsRevision),
                                tags: item.tags || [],
                              });
                            }}
                            aria-label="Edit formula"
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requestConfirm({
                                title: 'Delete Formula?',
                                message: `Delete formula "${item.title}"?`,
                                confirmLabel: 'Delete',
                                destructive: true,
                                onConfirm: () => deleteFormula(item.id),
                              })
                            }
                            aria-label="Delete formula"
                            className="p-1 rounded-md text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 rounded-lg bg-slate-50 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148] px-3 py-3 text-slate-900 dark:text-[#F1F5F9]">
                        <LatexRenderer content={item.content} />
                      </div>

                      {item.explanation && (
                        <p className="mt-2.5 text-xs text-slate-600 dark:text-[#94A3B8] whitespace-pre-wrap leading-relaxed">
                          {item.explanation}
                        </p>
                      )}

                      {item.tags && item.tags.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {item.tags.map((tg) => (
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

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E3148] flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          updateFormula(item.id, { needsRevision: !item.needsRevision })
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium ${
                          item.needsRevision
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-slate-100 dark:bg-[#080D14] text-slate-500 dark:text-[#94A3B8]'
                        }`}
                      >
                        <RotateCw className="w-3 h-3" />
                        {item.needsRevision ? 'In Revision Queue' : 'Add to Formula Revision'}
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
