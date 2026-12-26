import React, { useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  Layers,
} from 'lucide-react';
import { HSC_SUBJECTS } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { PaperKey, SubjectId } from '../../types/study';
import { formatDurationCompact } from '../../utils/time';
import { SyllabusDecoderSection } from './SyllabusDecoderSection';

interface SubjectsViewProps {
  onSelectSubject: (subjectId: SubjectId, paperKey?: PaperKey) => void;
  onOpenChapter: (chapterId: string) => void;
  onOpenTopic: (topicId: string) => void;
}

export const SubjectsView: React.FC<SubjectsViewProps> = ({
  onSelectSubject,
  onOpenChapter,
  onOpenTopic,
}) => {
  const { chapters, topics, getTopicTimerElapsedSeconds } = useStudy();
  const [tab, setTab] = useState<'subjects' | 'syllabus_map' | 'syllabus_decoder'>('subjects');
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({
    physics: true,
  });
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});

  const toggleSubj = (id: string) =>
    setExpandedSubjects((p) => ({ ...p, [id]: !p[id] }));
  const toggleChap = (id: string) =>
    setExpandedChapters((p) => ({ ...p, [id]: !p[id] }));

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B4D580]">
            Academic Library
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F6F4] sm:text-3xl">
            Subjects
          </h1>
          <p className="mt-1 text-sm text-[#98A6A2]">
            All seven HSC subjects with paper separation, chapters, and topic-level progress.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 self-start rounded-2xl border border-[#22302B] bg-[#0D1311] p-1 sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('subjects')}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'subjects'
                ? 'bg-[#B4D580] text-[#000000]'
                : 'text-[#98A6A2] hover:text-[#F3F6F4]'
            }`}
          >
            Seven Subject
          </button>
          <button
            type="button"
            onClick={() => setTab('syllabus_map')}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'syllabus_map'
                ? 'bg-[#B4D580] text-[#000000]'
                : 'text-[#98A6A2] hover:text-[#F3F6F4]'
            }`}
          >
            Syllabus Map
          </button>
          <button
            type="button"
            onClick={() => setTab('syllabus_decoder')}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'syllabus_decoder'
                ? 'bg-[#B4D580] text-[#000000]'
                : 'text-[#98A6A2] hover:text-[#F3F6F4]'
            }`}
          >
            Syllabus Decoder
          </button>
        </div>
      </div>

      {tab === 'syllabus_decoder' ? (
        <SyllabusDecoderSection />
      ) : tab === 'subjects' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {HSC_SUBJECTS.map((subj) => {
            const subjChapters = chapters.filter((c) => c.subjectId === subj.id);
            const completedChapters = subjChapters.filter((c) => c.status === 'completed').length;
            const totalChapters = subjChapters.length;

            const subjTopics = topics.filter((t) => t.subjectId === subj.id && !t.archived);
            const completedTopics = subjTopics.filter(
              (t) => t.status === 'completed' || t.completed
            ).length;
            const topicSeconds = subjTopics.reduce(
              (sum, t) => sum + (t.accumulatedSeconds || 0) + getTopicTimerElapsedSeconds(t.id),
              0
            );
            const legacyChapterSeconds = subjChapters.reduce(
              (sum, c) => sum + (c.accumulatedSeconds || 0),
              0
            );
            const totalSeconds = topicSeconds + legacyChapterSeconds;

            let progressPct = 0;
            if (subjTopics.length > 0) {
              progressPct = Math.round((completedTopics / subjTopics.length) * 100);
            } else if (totalChapters > 0) {
              progressPct = Math.round((completedChapters / totalChapters) * 100);
            }

            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => onSelectSubject(subj.id)}
                className="group flex flex-col justify-between rounded-3xl border border-[#22302B] bg-[#0D1311] p-6 text-left transition-all duration-200 hover:border-[#B4D580]/60 hover:bg-[#101815]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="inline-block text-[11px] font-semibold text-[#98A6A2]">
                        {subj.hasTwoPapers ? 'First & Second Paper' : 'Single Paper'} · {subj.code}
                      </span>
                      <h2 className="mt-1 truncate text-lg font-bold text-[#F3F6F4]">
                        {subj.englishName}{' '}
                        <span className="font-semibold text-[#B4D580]">{subj.banglaName}</span>
                      </h2>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B2E33] text-[#B4D580] transition-colors group-hover:bg-[#B4D580] group-hover:text-[#000000]">
                      <ArrowUpRight className="h-4.5 w-4.5" />
                    </span>
                  </div>

                  <div className="mt-6">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-3xl font-extrabold tabular-nums text-[#F3F6F4]">
                        {progressPct}
                        <span className="text-base font-semibold text-[#98A6A2]">%</span>
                      </span>
                      <span className="text-xs font-medium tabular-nums text-[#98A6A2]">
                        {completedTopics}/{subjTopics.length} topics
                      </span>
                    </div>
                    <div className="mt-3 orca-hatch-track h-2 w-full overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full bg-[#B4D580] transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-3 gap-2 border-t border-[#1D2824] pt-4 text-xs">
                  <div>
                    <div className="flex items-center gap-1 text-[#6F807B]">
                      <Layers className="h-3.5 w-3.5" />
                      <span>Chapters</span>
                    </div>
                    <p className="mt-1 font-bold tabular-nums text-[#F3F6F4]">
                      {completedChapters}/{totalChapters}
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-[#6F807B]">
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Topics</span>
                    </div>
                    <p className="mt-1 font-bold tabular-nums text-[#F3F6F4]">
                      {completedTopics}/{subjTopics.length}
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-[#6F807B]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Time</span>
                    </div>
                    <p className="mt-1 font-bold tabular-nums text-[#B4D580]">
                      {formatDurationCompact(totalSeconds)}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {HSC_SUBJECTS.map((subj) => {
            const subjChapters = chapters.filter((c) => c.subjectId === subj.id);
            const doneChs = subjChapters.filter((c) => c.status === 'completed').length;
            const pct =
              subjChapters.length > 0 ? Math.round((doneChs / subjChapters.length) * 100) : 0;
            const isOpen = Boolean(expandedSubjects[subj.id]);

            return (
              <div
                key={subj.id}
                className="overflow-hidden rounded-3xl border border-[#22302B] bg-[#0D1311]"
              >
                <button
                  type="button"
                  onClick={() => toggleSubj(subj.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#121A18]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#B4D580]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#6F807B]" />
                    )}
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-bold text-[#F3F6F4] sm:text-base">
                        {subj.banglaName} — {subj.englishName}
                      </h2>
                      <p className="text-xs tabular-nums text-[#98A6A2]">
                        {doneChs}/{subjChapters.length} chapters completed
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-[#1C2824] sm:block">
                      <div
                        className="h-full rounded-full bg-[#B4D580]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-xs font-bold tabular-nums text-[#B4D580]">
                      {pct}%
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div className="space-y-5 border-t border-[#22302B] bg-[#080C0B] p-4 sm:p-5">
                    {subj.papers.map((paper) => {
                      const pChs = subjChapters
                        .filter((c) => c.paperKey === paper.key)
                        .sort((a, b) => a.order - b.order);
                      const pDone = pChs.filter((c) => c.status === 'completed').length;

                      return (
                        <div key={paper.key} className="space-y-2.5">
                          <button
                            type="button"
                            onClick={() => onSelectSubject(subj.id, paper.key)}
                            className="text-xs font-semibold text-[#B4D580] hover:underline"
                          >
                            {subj.hasTwoPapers
                              ? `${paper.label} (${paper.banglaLabel})`
                              : 'All Chapters'}{' '}
                            · {pDone}/{pChs.length} done
                          </button>

                          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                            {pChs.map((ch) => {
                              const chTopics = topics.filter(
                                (t) => t.chapterId === ch.id && !t.archived
                              );
                              const chTopicsDone = chTopics.filter(
                                (t) => t.status === 'completed' || t.completed
                              ).length;
                              const chapOpen = Boolean(expandedChapters[ch.id]);

                              return (
                                <div
                                  key={ch.id}
                                  className="rounded-2xl border border-[#22302B] bg-[#0D1311] p-3.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        chTopics.length > 0 ? toggleChap(ch.id) : onOpenChapter(ch.id)
                                      }
                                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                    >
                                      {ch.status === 'completed' ? (
                                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B4D580]" />
                                      ) : (
                                        <Circle
                                          className={`h-4 w-4 shrink-0 ${
                                            ch.status === 'in_progress'
                                              ? 'text-[#D0E4A8]'
                                              : 'text-[#5B6B66]'
                                          }`}
                                        />
                                      )}
                                      <span className="truncate text-xs font-medium text-[#F3F6F4]">
                                        {ch.displayNumber ? `${ch.displayNumber}: ` : ''}
                                        {ch.title}
                                      </span>
                                    </button>
                                    <div className="flex shrink-0 items-center gap-2">
                                      <span className="text-[11px] tabular-nums text-[#98A6A2]">
                                        {chTopicsDone}/{chTopics.length} tp
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onOpenChapter(ch.id)}
                                        className="text-[11px] font-semibold text-[#B4D580] hover:underline"
                                      >
                                        Open
                                      </button>
                                    </div>
                                  </div>

                                  {chapOpen && chTopics.length > 0 && (
                                    <div className="mt-2.5 space-y-1.5 border-t border-[#1D2824] pl-6 pt-2">
                                      {chTopics.map((t) => (
                                        <button
                                          key={t.id}
                                          type="button"
                                          onClick={() => onOpenTopic(t.id)}
                                          className="flex w-full items-center justify-between gap-2 text-left text-[11px] transition-colors hover:text-[#B4D580]"
                                        >
                                          <span className="flex min-w-0 items-center gap-2">
                                            <span
                                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                                t.status === 'completed' || t.completed
                                                  ? 'bg-[#B4D580]'
                                                  : t.status === 'in_progress'
                                                    ? 'bg-[#D0E4A8]'
                                                    : 'bg-[#5B6B66]'
                                              }`}
                                            />
                                            <span
                                              className={`truncate ${
                                                t.status === 'completed' || t.completed
                                                  ? 'text-[#98A6A2]'
                                                  : 'text-[#E5ECE9]'
                                              }`}
                                            >
                                              {t.title}
                                            </span>
                                          </span>
                                          {(t.accumulatedSeconds || 0) > 0 && (
                                            <span className="shrink-0 font-mono text-[10px] text-[#6F807B]">
                                              {formatDurationCompact(t.accumulatedSeconds)}
                                            </span>
                                          )}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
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
