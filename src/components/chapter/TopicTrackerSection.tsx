import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Edit3,
  FolderOpen,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { TopicStatus } from '../../types/study';
import {
  formatDurationCompact,
  formatHms,
  formatIsoDateTime,
  formatIsoShort,
} from '../../utils/time';
import { KeepSectionToolbar, TagMultiSelector } from './KeepSectionToolbar';

interface TopicTrackerSectionProps {
  chapterId: string;
  onOpenTopic: (topicId: string) => void;
}

const STATUS_OPTIONS: { value: TopicStatus; label: string }[] = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

export const TopicTrackerSection: React.FC<TopicTrackerSectionProps> = ({
  chapterId,
  onOpenTopic,
}) => {
  const {
    topics,
    customTags,
    activeTopicTimers,
    getTopicTimerElapsedSeconds,
    startTopicTimer,
    pauseTopicTimer,
    resumeTopicTimer,
    stopAndSaveTopicTimer,
    resetTopicTimer,
    updateTopic,
    reorderTopics,
    deleteTopic,
    registerFlushHandler,
    requestConfirm,
  } = useStudy();

  const chapterTopics = useMemo(
    () =>
      topics
        .filter((t) => t.chapterId === chapterId)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt)),
    [chapterId, topics]
  );

  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);

  const editTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyEditRef = useRef<{
    id: string;
    title: string;
    description: string;
    tags: string[];
  } | null>(null);

  const flushTopicEdit = useCallback(async () => {
    if (editTimerRef.current) {
      clearTimeout(editTimerRef.current);
      editTimerRef.current = null;
    }
    const pending = dirtyEditRef.current;
    if (!pending) return;
    dirtyEditRef.current = null;
    if (pending.title.trim()) {
      await updateTopic(pending.id, {
        title: pending.title.trim(),
        description: pending.description,
        tags: pending.tags,
      });
    }
  }, [updateTopic]);

  const scheduleTopicEditSave = useCallback(
    (id: string, title: string, description: string, tags: string[]) => {
      dirtyEditRef.current = { id, title, description, tags };
      if (editTimerRef.current) clearTimeout(editTimerRef.current);
      editTimerRef.current = setTimeout(() => {
        void flushTopicEdit();
      }, 450);
    },
    [flushTopicEdit]
  );

  useEffect(() => {
    const unregister = registerFlushHandler(flushTopicEdit);
    return () => {
      unregister();
      void flushTopicEdit();
    };
  }, [flushTopicEdit, registerFlushHandler]);

  const archivedCount = chapterTopics.filter((t) => t.archived).length;
  const activeTopics = chapterTopics.filter((t) => !t.archived);
  const completedCount = activeTopics.filter(
    (t) => t.status === 'completed' || t.completed
  ).length;
  const inProgressCount = activeTopics.filter((t) => t.status === 'in_progress').length;
  const remainingCount = activeTopics.length - completedCount;
  const completionPct =
    activeTopics.length > 0 ? Math.round((completedCount / activeTopics.length) * 100) : 0;

  const canReorder = !showArchived && !search.trim() && !selectedTag;

  const visibleTopics = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chapterTopics
      .filter((t) => Boolean(t.archived) === showArchived)
      .filter((t) => !selectedTag || (t.tags || []).includes(selectedTag))
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
          (a.order ?? 0) - (b.order ?? 0) ||
          a.createdAt.localeCompare(b.createdAt)
      );
  }, [chapterTopics, search, selectedTag, showArchived]);

  const handleMove = async (topicId: string, direction: -1 | 1) => {
    const currentOrderIds = visibleTopics.map((t) => t.id);
    const idx = currentOrderIds.indexOf(topicId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= currentOrderIds.length) return;
    const swapped = [...currentOrderIds];
    const [moved] = swapped.splice(idx, 1);
    swapped.splice(targetIdx, 0, moved);
    await reorderTopics(chapterId, swapped);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Chapter Topics
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {completedCount} completed · {inProgressCount} in progress · {remainingCount} remaining ·{' '}
            {completionPct}% complete
          </p>
        </div>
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
        placeholder="Search chapter topics..."
      />

      {visibleTopics.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-[#F1F5F9]">
            {showArchived ? 'No archived topics' : 'No topics match this filter'}
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
            {showArchived
              ? 'Archived topic cards appear here.'
              : 'Clear search or tag filters to view all syllabus topics for this chapter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleTopics.map((topic, idx) => {
            const isEditing = editingId === topic.id;
            const timerState = activeTopicTimers[topic.id];
            const liveElapsed = getTopicTimerElapsedSeconds(topic.id);
            const totalTopicSeconds = (topic.accumulatedSeconds || 0) + liveElapsed;
            const isCompleted = topic.status === 'completed' || Boolean(topic.completed);

            return (
              <div
                key={topic.id}
                data-testid={`topic-row-${topic.id}`}
                className={`rounded-xl border p-4 transition-colors ${
                  timerState?.status === 'running'
                    ? 'border-[#22C55E] bg-[#22C55E]/[0.05] dark:bg-[#132337]'
                    : topic.pinned
                      ? 'border-[#22C55E]/55 bg-[#22C55E]/[0.03] dark:bg-[#132337]'
                      : isCompleted
                        ? 'border-[#22C55E]/30 bg-white dark:bg-[#132337]/80'
                        : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337]'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEditTitle(v);
                        scheduleTopicEditSave(topic.id, v, editDesc, editTags);
                      }}
                      onBlur={() => void flushTopicEdit()}
                      className="w-full rounded-lg border border-[#22C55E] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={editDesc}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEditDesc(v);
                        scheduleTopicEditSave(topic.id, editTitle, v, editTags);
                      }}
                      onBlur={() => void flushTopicEdit()}
                      placeholder="Optional description..."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-white dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] focus:outline-none"
                    />
                    <TagMultiSelector
                      selectedTags={editTags}
                      customTags={customTags}
                      onChange={(tags) => {
                        setEditTags(tags);
                        scheduleTopicEditSave(topic.id, editTitle, editDesc, tags);
                      }}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#86D6A5]">
                        Changes auto-save automatically
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await flushTopicEdit();
                          setEditingId(null);
                        }}
                        className="px-3 py-1 rounded-md bg-[#22C55E] text-[#080D14] text-xs font-semibold"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Left: Topic completion checkbox, title & status */}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isCompleted}
                          onChange={() =>
                            updateTopic(topic.id, { completed: !isCompleted })
                          }
                          aria-label={`Mark ${topic.title} as completed`}
                          className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-[#1E3148] accent-[#22C55E] cursor-pointer shrink-0"
                        />
                        <button
                          type="button"
                          onClick={() => onOpenTopic(topic.id)}
                          className={`text-left text-sm sm:text-base font-medium leading-snug hover:text-[#22C55E] transition-colors ${
                            isCompleted
                              ? 'line-through text-slate-500 dark:text-[#94A3B8]'
                              : 'text-slate-900 dark:text-[#F1F5F9]'
                          }`}
                        >
                          {topic.title}
                        </button>
                      </div>

                      {topic.description && (
                        <p className="pl-7 text-xs text-slate-600 dark:text-[#94A3B8] whitespace-pre-wrap leading-relaxed">
                          {topic.description}
                        </p>
                      )}

                      <div className="pl-7 flex flex-wrap items-center gap-3 text-xs">
                        {/* Manual Status Selector */}
                        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148]">
                          {STATUS_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => updateTopic(topic.id, { status: opt.value })}
                              className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                                topic.status === opt.value
                                  ? opt.value === 'completed'
                                    ? 'bg-[#22C55E] text-[#080D14] font-semibold'
                                    : opt.value === 'in_progress'
                                      ? 'bg-sky-500/20 text-sky-400 font-semibold'
                                      : 'bg-white dark:bg-[#132337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                                  : 'text-slate-500 dark:text-[#94A3B8] hover:text-slate-800 dark:hover:text-[#F1F5F9]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                          Total: {formatDurationCompact(totalTopicSeconds)}
                        </span>

                        {topic.lastStudiedAt && (
                          <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                            Last studied {formatIsoDateTime(topic.lastStudiedAt)}
                          </span>
                        )}

                        {topic.completedAt && isCompleted && (
                          <span className="text-[11px] text-[#22C55E] tabular-nums">
                            Done {formatIsoShort(topic.completedAt)}
                          </span>
                        )}

                        {topic.tags && topic.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {topic.tags.map((tg) => (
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
                    </div>

                    {/* Right: Independent Topic Timer + Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 lg:pl-0">
                      <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5">
                        <span
                          className={`font-mono-tabular text-xs font-semibold ${
                            timerState?.status === 'running'
                              ? 'text-[#22C55E]'
                              : timerState?.status === 'paused'
                                ? 'text-amber-400'
                                : 'text-slate-600 dark:text-[#94A3B8]'
                          }`}
                        >
                          {formatHms(liveElapsed)}
                        </span>

                        {!timerState && (
                          <button
                            type="button"
                            onClick={() => startTopicTimer(topic.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
                          >
                            <Play className="w-3 h-3" />
                            Start
                          </button>
                        )}

                        {timerState?.status === 'running' && (
                          <button
                            type="button"
                            onClick={() => pauseTopicTimer(topic.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-[#080D14] transition-colors whitespace-nowrap"
                          >
                            <Pause className="w-3 h-3" />
                            Pause
                          </button>
                        )}

                        {timerState?.status === 'paused' && (
                          <button
                            type="button"
                            onClick={() => resumeTopicTimer(topic.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
                          >
                            <Play className="w-3 h-3" />
                            Resume
                          </button>
                        )}

                        {timerState && (
                          <>
                            <button
                              type="button"
                              onClick={() => stopAndSaveTopicTimer(topic.id)}
                              title="Stop & Save session"
                              aria-label="Stop and save topic timer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E] hover:bg-[#22C55E]/20 whitespace-nowrap"
                            >
                              <Square className="w-3 h-3" />
                              Finish
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                requestConfirm({
                                  title: 'Reset Topic Timer?',
                                  message: `Discard current unsaved session timer for "${topic.title}"? Previously saved study history will remain intact.`,
                                  confirmLabel: 'Reset Timer',
                                  destructive: true,
                                  onConfirm: () => resetTopicTimer(topic.id),
                                })
                              }
                              aria-label="Reset topic timer"
                              className="p-1 rounded-md text-slate-400 hover:text-rose-500"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenTopic(topic.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#080D14] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors whitespace-nowrap"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[#22C55E]" />
                        Workspace
                      </button>

                      <div className="flex items-center gap-0.5">
                        {canReorder && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMove(topic.id, -1)}
                              disabled={idx === 0}
                              aria-label="Move topic up"
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9] disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMove(topic.id, 1)}
                              disabled={idx === visibleTopics.length - 1}
                              aria-label="Move topic down"
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9] disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => updateTopic(topic.id, { pinned: !topic.pinned })}
                          aria-label={topic.pinned ? 'Unpin topic' : 'Pin topic'}
                          className={`p-1.5 rounded-md ${
                            topic.pinned
                              ? 'text-[#22C55E]'
                              : 'text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTopic(topic.id, { archived: !topic.archived })}
                          aria-label={topic.archived ? 'Unarchive topic' : 'Archive topic'}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void flushTopicEdit();
                            setEditingId(topic.id);
                            setEditTitle(topic.title);
                            setEditDesc(topic.description);
                            setEditTags(topic.tags || []);
                          }}
                          aria-label="Edit topic"
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm({
                              title: 'Delete Topic?',
                              message: `Remove topic "${topic.title}" from this chapter?`,
                              confirmLabel: 'Delete',
                              destructive: true,
                              onConfirm: () => deleteTopic(topic.id),
                            })
                          }
                          aria-label="Delete topic"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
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
