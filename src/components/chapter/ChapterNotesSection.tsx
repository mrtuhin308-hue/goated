import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Pin, Plus, Trash2 } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { ChapterNote, CustomTag } from '../../types/study';
import { formatIsoDateTime } from '../../utils/time';
import { KeepSectionToolbar, TagMultiSelector } from './KeepSectionToolbar';

interface ChapterNotesSectionProps {
  chapterId: string;
  topicId?: string | null;
}

const AutoSaveNoteCard: React.FC<{
  note: ChapterNote;
  customTags: CustomTag[];
  registerFlushHandler: (handler: () => void | Promise<void>) => () => void;
  onUpdate: (
    patch: Partial<Pick<ChapterNote, 'title' | 'content' | 'pinned' | 'archived' | 'tags'>>
  ) => Promise<void>;
  onDelete: () => void;
}> = ({ note, customTags, registerFlushHandler, onUpdate, onDelete }) => {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [saveLabel, setSaveLabel] = useState<'Saved' | 'Saving...'>('Saved');
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef<{ title: string; content: string } | null>(null);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (dirtyRef.current === null) {
      setTitle(note.title);
      setContent(note.content);
    }
  }, [note.id, note.title, note.content]);

  const flushNote = useCallback(async () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    const pending = dirtyRef.current;
    if (!pending) return;
    dirtyRef.current = null;
    await onUpdateRef.current({ title: pending.title, content: pending.content });
    setSaveLabel('Saved');
  }, []);

  const scheduleSave = (nextTitle: string, nextContent: string) => {
    dirtyRef.current = { title: nextTitle, content: nextContent };
    setSaveLabel('Saving...');
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      void flushNote();
    }, 450);
  };

  useEffect(() => {
    const unregister = registerFlushHandler(flushNote);
    return () => {
      unregister();
      void flushNote();
    };
  }, [flushNote, registerFlushHandler]);

  return (
    <div
      className={`rounded-xl border p-4 transition-colors flex flex-col justify-between ${
        note.pinned
          ? 'border-[#22C55E]/50 bg-[#22C55E]/[0.04] dark:bg-[#132337]'
          : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337]'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => {
              const v = e.target.value;
              setTitle(v);
              scheduleSave(v, content);
            }}
            onBlur={() => void flushNote()}
            placeholder="Note title..."
            className="flex-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] placeholder:text-slate-400 focus:outline-none"
          />
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onUpdate({ pinned: !note.pinned })}
              aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
              className={`p-1 rounded-md transition-colors ${
                note.pinned
                  ? 'text-[#22C55E]'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ archived: !note.archived })}
              aria-label={note.archived ? 'Unarchive note' : 'Archive note'}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9] transition-colors"
            >
              <Archive className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label="Delete note"
              className="p-1 rounded-md text-slate-400 hover:text-rose-500 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <textarea
          rows={5}
          value={content}
          onChange={(e) => {
            const v = e.target.value;
            setContent(v);
            scheduleSave(title, v);
          }}
          onBlur={() => void flushNote()}
          placeholder="Write summary points, key definitions, or quick reminders... Auto-saves automatically."
          className="mt-2.5 w-full resize-y bg-transparent text-xs sm:text-sm text-slate-700 dark:text-[#F1F5F9] placeholder:text-slate-400 focus:outline-none leading-relaxed"
        />

        {customTags.length > 0 && (
          <TagMultiSelector
            selectedTags={note.tags || []}
            customTags={customTags}
            onChange={(tags) => onUpdate({ tags })}
          />
        )}
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-[#1E3148]/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-[#94A3B8]">
        <span>Updated {formatIsoDateTime(note.updatedAt)}</span>
        <span className={saveLabel === 'Saving...' ? 'text-amber-400' : 'text-[#86D6A5]'}>
          {saveLabel}
        </span>
      </div>
    </div>
  );
};

export const ChapterNotesSection: React.FC<ChapterNotesSectionProps> = ({ chapterId, topicId }) => {
  const {
    notes,
    customTags,
    addNote,
    updateNote,
    deleteNote,
    registerFlushHandler,
    requestConfirm,
  } = useStudy();
  const chapterNotes = notes.filter(
    (n) => n.chapterId === chapterId && (!topicId || n.topicId === topicId)
  );

  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newTags, setNewTags] = useState<string[]>([]);
  const [expandedComposer, setExpandedComposer] = useState(false);

  const newDraftRef = useRef<{ title: string; content: string; tags: string[] } | null>(null);
  const newComposerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushNewComposer = useCallback(async () => {
    if (newComposerTimerRef.current) {
      clearTimeout(newComposerTimerRef.current);
      newComposerTimerRef.current = null;
    }
    const pending = newDraftRef.current;
    if (!pending) return;
    if (!pending.title.trim() && !pending.content.trim()) {
      newDraftRef.current = null;
      return;
    }
    newDraftRef.current = null;
    setNewTitle('');
    setNewContent('');
    setNewTags([]);
    setExpandedComposer(false);
    await addNote(chapterId, {
      title: pending.title,
      content: pending.content,
      tags: pending.tags,
      topicId: topicId ?? null,
    });
  }, [addNote, chapterId, topicId]);

  useEffect(() => {
    const unregister = registerFlushHandler(flushNewComposer);
    return () => {
      unregister();
      void flushNewComposer();
    };
  }, [flushNewComposer, registerFlushHandler]);

  const updateNewDraft = (titleVal: string, contentVal: string, tagsVal: string[]) => {
    newDraftRef.current = { title: titleVal, content: contentVal, tags: tagsVal };
    if (newComposerTimerRef.current) clearTimeout(newComposerTimerRef.current);
    // Keep draft queued for blur/unmount/Add Note rather than creating half-typed cards mid-word
  };

  const archivedCount = chapterNotes.filter((n) => n.archived).length;
  const visibleNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chapterNotes
      .filter((n) => Boolean(n.archived) === showArchived)
      .filter((n) => !selectedTag || (n.tags || []).includes(selectedTag))
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q)
      );
  }, [chapterNotes, search, selectedTag, showArchived]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() && !newContent.trim()) return;
    newDraftRef.current = { title: newTitle, content: newContent, tags: newTags };
    await flushNewComposer();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
          {topicId ? 'Topic Study Notes' : 'Chapter Notes'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
          Independent note cards with pin, archive, tags, search, and instant autosave.
        </p>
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
        placeholder="Search chapter notes..."
      />

      <form
        onSubmit={handleCreate}
        className="max-w-2xl rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-4 space-y-2.5"
      >
        {(expandedComposer || newContent.length > 0) && (
          <input
            type="text"
            value={newTitle}
            onChange={(e) => {
              const v = e.target.value;
              setNewTitle(v);
              updateNewDraft(v, newContent, newTags);
            }}
            placeholder="Note title..."
            className="w-full bg-transparent text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] placeholder:text-slate-400 focus:outline-none"
          />
        )}
        <textarea
          rows={expandedComposer ? 3 : 1}
          value={newContent}
          onFocus={() => setExpandedComposer(true)}
          onChange={(e) => {
            const v = e.target.value;
            setNewContent(v);
            updateNewDraft(newTitle, v, newTags);
          }}
          placeholder="Take a chapter note..."
          className="w-full bg-transparent text-sm text-slate-700 dark:text-[#F1F5F9] placeholder:text-slate-400 focus:outline-none resize-none"
        />
        {(expandedComposer || newTitle.trim() || newContent.trim()) && (
          <>
            <TagMultiSelector
              selectedTags={newTags}
              customTags={customTags}
              onChange={(tags) => {
                setNewTags(tags);
                updateNewDraft(newTitle, newContent, tags);
              }}
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  newDraftRef.current = null;
                  setExpandedComposer(false);
                  setNewTitle('');
                  setNewContent('');
                  setNewTags([]);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-[#94A3B8]"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={!newTitle.trim() && !newContent.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Note
              </button>
            </div>
          </>
        )}
      </form>

      {visibleNotes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-[#F1F5F9]">
            {showArchived ? 'No archived notes' : 'No chapter notes match this view'}
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
            Use the composer above to create flexible note cards for summaries, mnemonics, or key takeaways.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleNotes.map((note) => (
            <AutoSaveNoteCard
              key={note.id}
              note={note}
              customTags={customTags}
              registerFlushHandler={registerFlushHandler}
              onUpdate={(patch) => updateNote(note.id, patch)}
              onDelete={() =>
                requestConfirm({
                  title: 'Delete Note?',
                  message: `Delete note "${note.title || 'Untitled Note'}"?`,
                  confirmLabel: 'Delete',
                  destructive: true,
                  onConfirm: () => deleteNote(note.id),
                })
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};
