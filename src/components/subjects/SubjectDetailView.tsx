import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Edit3,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { Chapter, PaperKey, PriorityLevel, SubjectId } from '../../types/study';
import { formatDurationCompact, formatHms } from '../../utils/time';

interface SubjectDetailViewProps {
  subjectId: SubjectId;
  selectedPaper: PaperKey | null;
  onSelectPaper: (paperKey: PaperKey | null) => void;
  onBackToSubjects: () => void;
  onOpenChapter: (chapterId: string) => void;
}

export const SubjectDetailView: React.FC<SubjectDetailViewProps> = ({
  subjectId,
  selectedPaper,
  onSelectPaper,
  onBackToSubjects,
  onOpenChapter,
}) => {
  const {
    chapters,
    topics,
    activeTopicTimers,
    getTopicTimerElapsedSeconds,
    addChapters,
    updateChapterTitle,
    updateChapterPriority,
    deleteChapter,
    requestConfirm,
    addToast,
  } = useStudy();

  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'not_started' | 'in_progress' | 'completed'>('all');

  const subject = SUBJECT_MAP[subjectId];
  const effectivePaper: PaperKey | null = subject.hasTwoPapers
    ? selectedPaper
    : 'single';

  const activePaperMeta = subject.papers.find((p) => p.key === effectivePaper);
  const paperChapters = useMemo(
    () =>
      chapters
        .filter((c) => c.subjectId === subject.id && c.paperKey === effectivePaper)
        .sort((a, b) => a.order - b.order),
    [chapters, effectivePaper, subject.id]
  );

  const filteredChapters = useMemo(() => {
    if (statusFilter === 'all') return paperChapters;
    return paperChapters.filter((c) => c.status === statusFilter);
  }, [paperChapters, statusFilter]);

  const groupedSections = useMemo(() => {
    const groups: { sectionLabel: string | null; items: Chapter[] }[] = [];
    for (const ch of filteredChapters) {
      const label = ch.sectionGroup || null;
      const last = groups[groups.length - 1];
      if (!last || last.sectionLabel !== label) {
        groups.push({ sectionLabel: label, items: [ch] });
      } else {
        last.items.push(ch);
      }
    }
    return groups;
  }, [filteredChapters]);

  // Paper Selection Interface for Two-Paper Subjects
  if (subject.hasTwoPapers && !effectivePaper) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToSubjects}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] text-slate-700 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Subjects
          </button>
        </div>

        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            {subject.banglaName} — {subject.englishName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Select a paper to open its preloaded HSC chapters, study timer, notes, formulas, and revisions.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {subject.papers.map((paper) => {
            const pChapters = chapters.filter(
              (c) => c.subjectId === subject.id && c.paperKey === paper.key
            );
            const pCompleted = pChapters.filter((c) => c.status === 'completed').length;
            const pTopics = topics.filter(
              (t) => t.subjectId === subject.id && t.paperKey === paper.key && !t.archived
            );
            const pCompletedTopics = pTopics.filter((t) => t.status === 'completed').length;
            const pSeconds =
              pTopics.reduce(
                (sum, t) => sum + (t.accumulatedSeconds || 0) + getTopicTimerElapsedSeconds(t.id),
                0
              ) + pChapters.reduce((sum, c) => sum + (c.accumulatedSeconds || 0), 0);
            const pct =
              pTopics.length > 0
                ? Math.round((pCompletedTopics / pTopics.length) * 100)
                : pChapters.length > 0
                  ? Math.round((pCompleted / pChapters.length) * 100)
                  : 0;

            return (
              <button
                key={paper.key}
                type="button"
                onClick={() => onSelectPaper(paper.key)}
                className="group text-left rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-6 hover:border-[#22C55E]/70 transition-all duration-200"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-[#22C55E]">
                      {subject.englishName} · {paper.banglaLabel}
                    </p>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-[#F1F5F9] mt-1">
                      {paper.label}
                    </h2>
                  </div>
                  <div className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-[#080D14] text-xs font-semibold text-slate-700 dark:text-[#F1F5F9] tabular-nums">
                    {pct}%
                  </div>
                </div>

                <div className="mt-5 h-2 w-full rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-[#1E3148] grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-[#94A3B8]">Chapters</span>
                    <p className="mt-1 font-semibold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                      {pCompleted} / {pChapters.length}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-[#94A3B8]">Topics</span>
                    <p className="mt-1 font-semibold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                      {pCompletedTopics} / {pTopics.length}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-[#94A3B8]">Study Time</span>
                    <p className="mt-1 font-semibold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                      {formatDurationCompact(pSeconds)}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const handleAddManualChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newChapterTitle.trim();
    if (!trimmed || !effectivePaper) return;
    await addChapters(subject.id, effectivePaper, [trimmed], 'manual');
    setNewChapterTitle('');
    addToast({ title: 'Chapter added', description: trimmed, tone: 'success' });
  };

  const handleSaveRename = async (chapterId: string) => {
    if (editingTitle.trim()) {
      await updateChapterTitle(chapterId, editingTitle);
    }
    setEditingId(null);
  };

  const statusBadgeText = (status: string) => {
    if (status === 'completed') return 'Completed';
    if (status === 'in_progress') return 'In Progress';
    return 'Not Started';
  };

  const statusDotColor = (status: string) => {
    if (status === 'completed') return 'text-[#22C55E]';
    if (status === 'in_progress') return 'text-sky-400';
    return 'text-slate-400';
  };

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Paper Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (subject.hasTwoPapers) {
                onSelectPaper(null);
              } else {
                onBackToSubjects();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] text-slate-700 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {subject.hasTwoPapers ? 'Papers' : 'Subjects'}
          </button>

          {subject.hasTwoPapers && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0D1724] border border-slate-200 dark:border-[#1E3148]">
              {subject.papers.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onSelectPaper(p.key)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    effectivePaper === p.key
                      ? 'bg-white dark:bg-[#132337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                      : 'text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Status Filter */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0D1724] border border-slate-200 dark:border-[#1E3148]">
          {(
            [
              { id: 'all', label: `All (${paperChapters.length})` },
              {
                id: 'not_started',
                label: `Not Started (${paperChapters.filter((c) => c.status === 'not_started').length})`,
              },
              {
                id: 'in_progress',
                label: `Active (${paperChapters.filter((c) => c.status === 'in_progress').length})`,
              },
              {
                id: 'completed',
                label: `Done (${paperChapters.filter((c) => c.status === 'completed').length})`,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === f.id
                  ? 'bg-white dark:bg-[#132337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Subject + Paper Heading & Add Custom Chapter */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F1F5F9]">
              {subject.banglaName} — {subject.englishName}
              {subject.hasTwoPapers && activePaperMeta ? ` · ${activePaperMeta.label}` : ''}
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1 tabular-nums">
              {paperChapters.length} chapter{paperChapters.length === 1 ? '' : 's'} ·{' '}
              {paperChapters.filter((c) => c.status === 'completed').length} completed ·{' '}
              {formatDurationCompact(
                topics
                  .filter(
                    (t) =>
                      t.subjectId === subject.id && t.paperKey === effectivePaper && !t.archived
                  )
                  .reduce(
                    (sum, t) =>
                      sum + (t.accumulatedSeconds || 0) + getTopicTimerElapsedSeconds(t.id),
                    0
                  ) + paperChapters.reduce((sum, c) => sum + c.accumulatedSeconds, 0)
              )}{' '}
              total study time
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <form onSubmit={handleAddManualChapter} className="flex items-center gap-2 flex-1 sm:flex-initial">
              <input
                type="text"
                value={newChapterTitle}
                onChange={(e) => setNewChapterTitle(e.target.value)}
                placeholder="Add custom chapter..."
                className="flex-1 sm:w-56 rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Chapter List */}
      {filteredChapters.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] bg-white/60 dark:bg-[#0D1724]/60 p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-[#22C55E]/10 text-[#22C55E] flex items-center justify-center">
            <Layers className="w-6 h-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            No Chapters Match Filter
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto">
            Switch the status filter above or add a custom chapter.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedSections.map((group, gIdx) => (
            <div key={group.sectionLabel || `group-${gIdx}`} className="space-y-3">
              {group.sectionLabel && (
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#22C55E] px-1">
                  {group.sectionLabel}
                </h2>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {group.items.map((ch) => {
                  const chTopics = topics.filter((t) => t.chapterId === ch.id && !t.archived);
                  const chCompletedTopics = chTopics.filter((t) => t.status === 'completed').length;
                  const topicPct =
                    chTopics.length > 0
                      ? Math.round((chCompletedTopics / chTopics.length) * 100)
                      : 0;
                  const activeTopicTimerEntry = chTopics
                    .map((t) => ({ topic: t, timer: activeTopicTimers[t.id] }))
                    .find((x) => Boolean(x.timer));
                  const liveTopicSeconds = chTopics.reduce(
                    (sum, t) => sum + getTopicTimerElapsedSeconds(t.id),
                    0
                  );
                  const totalChapterTopicAndLegacySeconds =
                    chTopics.reduce((sum, t) => sum + (t.accumulatedSeconds || 0), 0) +
                    liveTopicSeconds +
                    (ch.accumulatedSeconds || 0);

                  return (
                    <div
                      key={ch.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#132337] p-5 hover:border-[#22C55E]/50 transition-all duration-200 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-xs text-slate-500 dark:text-[#94A3B8] flex flex-wrap items-center gap-1.5">
                              <span className="tabular-nums font-medium">
                                {ch.displayNumber || `Chapter ${String(ch.order).padStart(2, '0')}`}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className={`font-medium ${statusDotColor(ch.status)}`}>
                                {statusBadgeText(ch.status)}
                              </span>
                              {activeTopicTimerEntry && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#22C55E] font-mono-tabular">
                                    {activeTopicTimerEntry.timer?.status === 'running'
                                      ? 'Topic Running'
                                      : 'Topic Paused'}{' '}
                                    ({formatHms(getTopicTimerElapsedSeconds(activeTopicTimerEntry.topic.id))})
                                  </span>
                                </>
                              )}
                            </p>

                            {editingId === ch.id ? (
                              <div className="mt-1.5 flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editingTitle}
                                  onChange={(e) => setEditingTitle(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveRename(ch.id);
                                    if (e.key === 'Escape') setEditingId(null);
                                  }}
                                  autoFocus
                                  className="flex-1 rounded-md border border-[#22C55E] bg-white dark:bg-[#080D14] px-2.5 py-1 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveRename(ch.id)}
                                  aria-label="Save chapter title"
                                  className="p-1.5 rounded-md bg-[#22C55E] text-[#080D14]"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  aria-label="Cancel rename"
                                  className="p-1.5 rounded-md border border-slate-200 dark:border-[#1E3148] text-slate-400"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onOpenChapter(ch.id)}
                                className="mt-1 text-left w-full group"
                              >
                                <h3 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] group-hover:text-[#22C55E] transition-colors leading-snug">
                                  {ch.title}
                                </h3>
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <select
                              aria-label="Chapter priority"
                              value={ch.priority || 'medium'}
                              onChange={(e) =>
                                updateChapterPriority(ch.id, e.target.value as PriorityLevel)
                              }
                              className="rounded-md border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-[#94A3B8] focus:outline-none focus:border-[#22C55E]"
                            >
                              <option value="low">Low</option>
                              <option value="medium">Medium</option>
                              <option value="high">High</option>
                              <option value="critical">Critical</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(ch.id);
                                setEditingTitle(ch.title);
                              }}
                              aria-label="Edit chapter title"
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9] transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                requestConfirm({
                                  title: 'Delete Chapter?',
                                  message: `This will permanently delete "${ch.title}" along with its topics, problems, formulas, difficult questions, notes, flashcards, mistakes, and scheduled revisions.`,
                                  confirmLabel: 'Delete Chapter',
                                  destructive: true,
                                  onConfirm: () => deleteChapter(ch.id),
                                })
                              }
                              aria-label="Delete chapter"
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="mt-4 space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8]">
                            <span>Topic Progress</span>
                            <span className="tabular-nums font-medium text-slate-800 dark:text-[#F1F5F9]">
                              {topicPct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                              style={{ width: `${topicPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-[#1E3148] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="w-3.5 h-3.5" />
                            {chCompletedTopics}/{chTopics.length} topics
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {formatDurationCompact(totalChapterTopicAndLegacySeconds)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenChapter(ch.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-[#0D1724] hover:bg-[#22C55E] hover:text-[#080D14] text-slate-800 dark:text-[#F1F5F9] transition-colors whitespace-nowrap"
                        >
                          Open Workspace
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
