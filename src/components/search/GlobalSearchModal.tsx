import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookMarked,
  BookOpen,
  CheckSquare,
  FileText,
  FlaskConical,
  HelpCircle,
  Layers,
  Library,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { AppView, ChapterSectionTab, PaperKey, SubjectId } from '../../types/study';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateToSubject: (subjectId: SubjectId, paperKey?: PaperKey) => void;
  onNavigateToChapter: (chapterId: string, tab?: ChapterSectionTab) => void;
  onNavigateToTopic?: (topicId: string) => void;
  onNavigateToView: (view: AppView) => void;
}

type SearchCategory =
  | 'all'
  | 'chapters'
  | 'notes_formulas'
  | 'questions_cards'
  | 'journal_resources';

interface SearchHit {
  id: string;
  category: Exclude<SearchCategory, 'all'>;
  kind:
    | 'Subject'
    | 'Paper'
    | 'Chapter'
    | 'Topic'
    | 'Note'
    | 'Problem'
    | 'Formula'
    | 'Difficult Q'
    | 'Flashcard'
    | 'Mistake'
    | 'Resource'
    | 'Journal';
  title: string;
  context: string;
  onSelect: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  onNavigateToSubject,
  onNavigateToChapter,
  onNavigateToTopic,
  onNavigateToView,
}) => {
  const {
    chapters,
    topics,
    notes,
    problems,
    formulas,
    questions,
    flashcards,
    mistakes,
    studyResources,
    journalEntries,
  } = useStudy();

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<SearchCategory>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setActiveFilter('all');
    }
  }, [open]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const hits: SearchHit[] = [];
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));

    // 1. Subjects & Papers
    for (const subj of HSC_SUBJECTS) {
      if (
        subj.englishName.toLowerCase().includes(q) ||
        subj.banglaName.toLowerCase().includes(q) ||
        subj.code.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `subj-${subj.id}`,
          category: 'chapters',
          kind: 'Subject',
          title: `${subj.banglaName} — ${subj.englishName}`,
          context: subj.hasTwoPapers ? 'First & Second Paper' : 'Single Paper',
          onSelect: () => {
            onNavigateToSubject(subj.id);
            onClose();
          },
        });
      }

      for (const p of subj.papers) {
        if (
          p.label.toLowerCase().includes(q) ||
          p.banglaLabel.toLowerCase().includes(q) ||
          `${subj.englishName} ${p.label}`.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `paper-${subj.id}-${p.key}`,
            category: 'chapters',
            kind: 'Paper',
            title: `${subj.englishName} · ${p.label}`,
            context: `${subj.banglaName} (${p.banglaLabel})`,
            onSelect: () => {
              onNavigateToSubject(subj.id, p.key);
              onClose();
            },
          });
        }
      }
    }

    // 2. Chapters
    for (const ch of chapters) {
      if (ch.title.toLowerCase().includes(q)) {
        const subj = SUBJECT_MAP[ch.subjectId];
        const paper = subj?.papers.find((p) => p.key === ch.paperKey);
        hits.push({
          id: `ch-${ch.id}`,
          category: 'chapters',
          kind: 'Chapter',
          title: ch.title,
          context: `${subj?.englishName}${subj?.hasTwoPapers && paper ? ` · ${paper.label}` : ''}`,
          onSelect: () => {
            onNavigateToChapter(ch.id, 'topics');
            onClose();
          },
        });
      }
    }

    // 3. Topics
    for (const t of topics) {
      if (t.archived) continue;
      if (t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)) {
        const ch = chapterMap.get(t.chapterId);
        hits.push({
          id: `topic-${t.id}`,
          category: 'chapters',
          kind: 'Topic',
          title: t.title,
          context: `${SUBJECT_MAP[t.subjectId]?.englishName} · ${ch?.title || 'Chapter'}`,
          onSelect: () => {
            if (onNavigateToTopic) {
              onNavigateToTopic(t.id);
            } else {
              onNavigateToChapter(t.chapterId, 'topics');
            }
            onClose();
          },
        });
      }
    }

    // 4. Notes
    for (const n of notes) {
      if (n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)) {
        const ch = chapterMap.get(n.chapterId);
        hits.push({
          id: `note-${n.id}`,
          category: 'notes_formulas',
          kind: 'Note',
          title: n.title || n.content.slice(0, 60),
          context: `${SUBJECT_MAP[n.subjectId]?.englishName} · ${ch?.title || 'Chapter'}`,
          onSelect: () => {
            onNavigateToChapter(n.chapterId, 'notes');
            onClose();
          },
        });
      }
    }

    // 5. Problems
    for (const p of problems) {
      if (
        p.title.toLowerCase().includes(q) ||
        p.struggleReason.toLowerCase().includes(q) ||
        p.solution.toLowerCase().includes(q)
      ) {
        const ch = chapterMap.get(p.chapterId);
        hits.push({
          id: `prob-${p.id}`,
          category: 'notes_formulas',
          kind: 'Problem',
          title: p.title,
          context: `${SUBJECT_MAP[p.subjectId]?.englishName} · ${ch?.title || 'Chapter'}`,
          onSelect: () => {
            onNavigateToChapter(p.chapterId, 'problems');
            onClose();
          },
        });
      }
    }

    // 6. Formulas
    for (const f of formulas) {
      if (
        f.title.toLowerCase().includes(q) ||
        f.content.toLowerCase().includes(q) ||
        f.explanation.toLowerCase().includes(q)
      ) {
        const ch = chapterMap.get(f.chapterId);
        hits.push({
          id: `form-${f.id}`,
          category: 'notes_formulas',
          kind: 'Formula',
          title: f.title,
          context: `${SUBJECT_MAP[f.subjectId]?.englishName} · ${ch?.title || 'Chapter'}`,
          onSelect: () => {
            onNavigateToChapter(f.chapterId, 'formulas');
            onClose();
          },
        });
      }
    }

    // 7. Difficult Questions
    for (const dq of questions) {
      if (
        dq.title.toLowerCase().includes(q) ||
        dq.description.toLowerCase().includes(q) ||
        dq.solution.toLowerCase().includes(q)
      ) {
        const ch = chapterMap.get(dq.chapterId);
        hits.push({
          id: `q-${dq.id}`,
          category: 'questions_cards',
          kind: 'Difficult Q',
          title: dq.title,
          context: `${SUBJECT_MAP[dq.subjectId]?.englishName} · ${ch?.title || 'Chapter'}`,
          onSelect: () => {
            onNavigateToChapter(dq.chapterId, 'questions');
            onClose();
          },
        });
      }
    }

    // 8. Flashcards
    for (const fc of flashcards) {
      if (
        fc.front.toLowerCase().includes(q) ||
        fc.back.toLowerCase().includes(q) ||
        fc.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        const ch = chapterMap.get(fc.chapterId);
        hits.push({
          id: `fc-${fc.id}`,
          category: 'questions_cards',
          kind: 'Flashcard',
          title: fc.front.slice(0, 70),
          context: `${SUBJECT_MAP[fc.subjectId]?.englishName} · ${ch?.title || 'Chapter'}`,
          onSelect: () => {
            onNavigateToView('revisions');
            onClose();
          },
        });
      }
    }

    // 9. Mistakes
    for (const m of mistakes) {
      if (
        m.title.toLowerCase().includes(q) ||
        m.details.toLowerCase().includes(q) ||
        m.correction.toLowerCase().includes(q)
      ) {
        const ch = chapterMap.get(m.chapterId);
        hits.push({
          id: `mk-${m.id}`,
          category: 'questions_cards',
          kind: 'Mistake',
          title: m.title,
          context: `${SUBJECT_MAP[m.subjectId]?.englishName} · ${ch?.title || 'Chapter'}`,
          onSelect: () => {
            onNavigateToView('analytics');
            onClose();
          },
        });
      }
    }

    // 11. Study Resources
    for (const res of studyResources) {
      if (
        res.title.toLowerCase().includes(q) ||
        res.urlOrReference.toLowerCase().includes(q) ||
        res.description.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `res-${res.id}`,
          category: 'journal_resources',
          kind: 'Resource',
          title: res.title,
          context: `${SUBJECT_MAP[res.subjectId]?.englishName} · ${res.urlOrReference}`,
          onSelect: () => {
            onNavigateToView('resources');
            onClose();
          },
        });
      }
    }

    // 12. Journal Entries
    for (const je of journalEntries) {
      if (
        je.studiedToday.toLowerCase().includes(q) ||
        je.learned.toLowerCase().includes(q) ||
        je.problemsFaced.toLowerCase().includes(q) ||
        je.planForTomorrow.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `je-${je.id}`,
          category: 'journal_resources',
          kind: 'Journal',
          title: je.studiedToday.slice(0, 75) || `Journal · ${je.dateKey}`,
          context: `Journal Entry · ${je.dateKey}`,
          onSelect: () => {
            onNavigateToView('resources');
            onClose();
          },
        });
      }
    }

    const filtered =
      activeFilter === 'all' ? hits : hits.filter((h) => h.category === activeFilter);
    return filtered.slice(0, 50);
  }, [
    activeFilter,
    chapters,
    flashcards,
    formulas,
    journalEntries,
    mistakes,
    notes,
    onClose,
    onNavigateToChapter,
    onNavigateToSubject,
    onNavigateToTopic,
    onNavigateToView,
    problems,
    query,
    questions,
    studyResources,
    topics,
  ]);

  if (!open) return null;

  const iconForKind = (kind: SearchHit['kind']) => {
    switch (kind) {
      case 'Subject':
      case 'Paper':
        return <BookOpen className="w-4 h-4 text-[#22C55E]" />;
      case 'Chapter':
        return <Layers className="w-4 h-4 text-[#22C55E]" />;
      case 'Topic':
        return <CheckSquare className="w-4 h-4 text-sky-400" />;
      case 'Note':
        return <FileText className="w-4 h-4 text-slate-400" />;
      case 'Problem':
        return <AlertCircle className="w-4 h-4 text-amber-400" />;
      case 'Formula':
        return <FlaskConical className="w-4 h-4 text-[#86D6A5]" />;
      case 'Difficult Q':
        return <HelpCircle className="w-4 h-4 text-rose-400" />;
      case 'Flashcard':
        return <Sparkles className="w-4 h-4 text-[#22C55E]" />;
      case 'Mistake':
        return <AlertTriangle className="w-4 h-4 text-rose-400" />;
      case 'Resource':
        return <Library className="w-4 h-4 text-sky-400" />;
      case 'Journal':
        return <BookMarked className="w-4 h-4 text-[#86D6A5]" />;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Study Search"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 backdrop-blur-[2px] pt-14 sm:pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-[#1E3148]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chapters, formulas, flashcards, mistakes, journal..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-[#F1F5F9] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'chapters', label: 'Subjects & Chapters' },
              { id: 'notes_formulas', label: 'Notes & Formulas' },
              { id: 'questions_cards', label: 'Questions, Cards & Mistakes' },
              { id: 'journal_resources', label: 'Journal & Resources' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                activeFilter === tab.id
                  ? 'bg-[#22C55E] text-[#080D14] font-semibold'
                  : 'text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="max-h-[58vh] overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E3148]/70">
          {!query.trim() ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-[#94A3B8]">
              Search across all 7 HSC subjects, chapters, topics, notes, formulas, flashcards, mistakes, resources, and journal logs.
            </div>
          ) : results.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-[#94A3B8]">
              No matching records found for "{query.trim()}".
            </div>
          ) : (
            results.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={hit.onSelect}
                className="w-full flex items-center gap-3.5 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-[#142337] transition-colors"
              >
                <div className="p-2 rounded-lg bg-slate-100 dark:bg-[#142337] shrink-0">
                  {iconForKind(hit.kind)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9] truncate">
                    {hit.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8] truncate mt-0.5">
                    {hit.kind} · {hit.context}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
