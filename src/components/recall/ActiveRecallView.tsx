import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CalendarPlus,
  CheckCircle2,
  Columns2,
  Eye,
  EyeOff,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import {
  ActiveRecallMethod,
  ActiveRecallPerformance,
  ActiveRecallRecord,
  RecallRating,
  SubjectId,
} from '../../types/study';
import { formatDateKeyReadable, formatIsoDateTime } from '../../utils/time';
import { LatexRenderer } from '../ui/LatexRenderer';

interface ActiveRecallViewProps {
  onOpenChapter: (chapterId: string) => void;
  onOpenTopic?: (topicId: string) => void;
  initialSelection?: {
    subjectId?: SubjectId;
    chapterId?: string;
    topicId?: string | null;
  } | null;
}

const RECALL_METHODS: {
  id: ActiveRecallMethod;
  label: string;
  guidance: string;
  promptPlaceholder: string;
}[] = [
  {
    id: 'free_recall',
    label: 'Free Recall',
    guidance: 'Close your book and write everything you remember about this topic in your own words.',
    promptPlaceholder: 'e.g., Recall main laws, definitions, and applications of this topic...',
  },
  {
    id: 'brain_dump',
    label: 'Brain Dump',
    guidance: 'Set a rapid 5–10 minute pace and write down every keyword, relation, and idea without filtering.',
    promptPlaceholder: 'e.g., 5-minute brain dump on key points and sub-topics...',
  },
  {
    id: 'question_based',
    label: 'Question-Based Recall',
    guidance: 'Convert topic headings into direct questions and answer them strictly from memory.',
    promptPlaceholder: 'e.g., Why does conservation of angular momentum apply when net torque is zero?',
  },
  {
    id: 'formula_recall',
    label: 'Formula Recall',
    guidance: 'Write out every equation, variable meaning, SI unit, and validity condition without peeking.',
    promptPlaceholder: 'e.g., Write all formulas and units for this topic from memory...',
  },
  {
    id: 'concept_explanation',
    label: 'Concept Explanation',
    guidance: 'Explain the core principle simply as if teaching a beginner—highlight where your clarity breaks down.',
    promptPlaceholder: 'e.g., Explain the mechanism in simple step-by-step language...',
  },
  {
    id: 'self_testing',
    label: 'Self-Testing',
    guidance: 'Answer past board or model questions from memory before checking reference notes.',
    promptPlaceholder: 'e.g., Solve board/CQ stem questions without opening notes...',
  },
  {
    id: 'step_by_step',
    label: 'Step-by-Step Problem Recall',
    guidance: 'Reconstruct a mathematical derivation or problem-solving sequence step by step.',
    promptPlaceholder: 'e.g., Derive the full formula or solve the numerical problem step by step...',
  },
];

const RECALL_METHOD_MAP = Object.fromEntries(
  RECALL_METHODS.map((m) => [m.id, m])
) as Record<ActiveRecallMethod, (typeof RECALL_METHODS)[number]>;

const PERFORMANCE_OPTIONS: {
  id: ActiveRecallPerformance;
  label: string;
  mappedRating: RecallRating;
  description: string;
}[] = [
  {
    id: 'full',
    label: 'Fully remembered',
    mappedRating: 'easy',
    description: 'Accurate & complete',
  },
  {
    id: 'partial',
    label: 'Partially remembered',
    mappedRating: 'difficult',
    description: 'Missed key details',
  },
  {
    id: 'none',
    label: 'Not remembered',
    mappedRating: 'again',
    description: 'Needs extra revision',
  },
];

function getPerformanceFromRecord(rec: ActiveRecallRecord): ActiveRecallPerformance {
  if (rec.performance) return rec.performance;
  if (rec.rating === 'easy' || rec.rating === 'good') return 'full';
  if (rec.rating === 'difficult') return 'partial';
  return 'none';
}

function getPerformanceBadge(perf: ActiveRecallPerformance) {
  if (perf === 'full') {
    return {
      label: 'Fully remembered',
      cls: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30',
    };
  }
  if (perf === 'partial') {
    return {
      label: 'Partially remembered',
      cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    };
  }
  return {
    label: 'Not remembered',
    cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  };
}

export const ActiveRecallView: React.FC<ActiveRecallViewProps> = ({
  onOpenChapter,
  onOpenTopic,
  initialSelection,
}) => {
  const {
    chapters,
    topics,
    notes,
    formulas,
    recallSessions,
    addRecallSession,
    deleteRecallSession,
    scheduleCustomRevision,
    requestConfirm,
    addToast,
  } = useStudy();

  const [subjectId, setSubjectId] = useState<SubjectId>(
    initialSelection?.subjectId || 'physics'
  );
  const [chapterId, setChapterId] = useState<string>(initialSelection?.chapterId || '');
  const [topicId, setTopicId] = useState<string>(initialSelection?.topicId || '');
  const [method, setMethod] = useState<ActiveRecallMethod>('free_recall');
  const [selectedNoteId, setSelectedNoteId] = useState<string>('');
  const [promptQuestion, setPromptQuestion] = useState('');
  const [userAnswer, setUserAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [performance, setPerformance] = useState<ActiveRecallPerformance>('full');
  const [confidence, setConfidence] = useState<number>(3);
  const [autoScheduleExtraRevision, setAutoScheduleExtraRevision] = useState<boolean>(true);

  const [expandedCompareIds, setExpandedCompareIds] = useState<Record<string, boolean>>({});
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all'>('all');
  const [filterMethod, setFilterMethod] = useState<ActiveRecallMethod | 'all'>('all');
  const [filterPerformance, setFilterPerformance] = useState<ActiveRecallPerformance | 'all'>(
    'all'
  );

  useEffect(() => {
    if (!initialSelection) return;
    if (initialSelection.subjectId) setSubjectId(initialSelection.subjectId);
    if (initialSelection.chapterId) setChapterId(initialSelection.chapterId);
    if (initialSelection.topicId !== undefined) setTopicId(initialSelection.topicId || '');
    setSelectedNoteId('');
    setRevealed(false);
  }, [initialSelection]);

  const subjectChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === subjectId),
    [chapters, subjectId]
  );

  const activeChapterId = useMemo(() => {
    if (chapterId && subjectChapters.some((c) => c.id === chapterId)) {
      return chapterId;
    }
    return subjectChapters[0]?.id || '';
  }, [chapterId, subjectChapters]);

  const chapterTopics = useMemo(
    () =>
      topics
        .filter((t) => t.chapterId === activeChapterId && !t.archived)
        .sort((a, b) => a.order - b.order),
    [activeChapterId, topics]
  );

  const activeTopicId = useMemo(() => {
    if (topicId && chapterTopics.some((t) => t.id === topicId)) {
      return topicId;
    }
    return '';
  }, [chapterTopics, topicId]);

  const activeTopic = chapterTopics.find((t) => t.id === activeTopicId) || null;
  const activeChapter = chapters.find((c) => c.id === activeChapterId) || null;

  const scopedNotes = useMemo(() => {
    const chNotes = notes.filter((n) => n.chapterId === activeChapterId && !n.archived);
    if (!activeTopicId) return chNotes;
    const tpNotes = chNotes.filter((n) => n.topicId === activeTopicId);
    return tpNotes.length > 0 ? tpNotes : chNotes;
  }, [activeChapterId, activeTopicId, notes]);

  const scopedFormulas = useMemo(() => {
    const chFormulas = formulas.filter((f) => f.chapterId === activeChapterId && !f.archived);
    if (!activeTopicId) return chFormulas;
    const tpFormulas = chFormulas.filter((f) => f.topicId === activeTopicId);
    return tpFormulas.length > 0 ? tpFormulas : chFormulas;
  }, [activeChapterId, activeTopicId, formulas]);

  const selectedNote = scopedNotes.find((n) => n.id === selectedNoteId) || null;
  const methodMeta = RECALL_METHOD_MAP[method];

  const referenceContent = useMemo(() => {
    if (selectedNote) {
      return `${selectedNote.title ? `${selectedNote.title}\n\n` : ''}${selectedNote.content}`;
    }
    const parts: string[] = [];
    if (scopedNotes.length > 0) {
      parts.push(
        scopedNotes
          .map((n) => `${n.title ? `${n.title}: ` : ''}${n.content}`)
          .join('\n\n')
      );
    }
    if (scopedFormulas.length > 0) {
      parts.push(
        'Formulas:\n' +
          scopedFormulas.map((f) => `• ${f.title}: ${f.content}`).join('\n')
      );
    }
    return (
      parts.join('\n\n') ||
      'No saved notes or formulas found for this selection yet — compare against your textbook.'
    );
  }, [scopedFormulas, scopedNotes, selectedNote]);

  // Deterministic Recall Statistics & Strong/Weak Topic detection
  const recallAnalytics = useMemo(() => {
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    const topicMap = new Map(topics.map((t) => [t.id, t]));

    let fullCount = 0;
    let partialCount = 0;
    let noneCount = 0;

    const topicBuckets = new Map<
      string,
      {
        key: string;
        subjectId: SubjectId;
        subjectName: string;
        chapterId: string;
        chapterTitle: string;
        topicId: string | null;
        title: string;
        sum: number;
        attempts: number;
        noneAttempts: number;
      }
    >();

    for (const rec of recallSessions) {
      const perf = getPerformanceFromRecord(rec);
      if (perf === 'full') fullCount += 1;
      else if (perf === 'partial') partialCount += 1;
      else noneCount += 1;

      const pts = perf === 'full' ? 100 : perf === 'partial' ? 50 : 0;
      const ch = chapterMap.get(rec.chapterId);
      const tp = rec.topicId ? topicMap.get(rec.topicId) : undefined;
      const key = rec.topicId ? `tp:${rec.topicId}` : `ch:${rec.chapterId}`;
      const existing = topicBuckets.get(key) || {
        key,
        subjectId: rec.subjectId,
        subjectName: SUBJECT_MAP[rec.subjectId]?.englishName || rec.subjectId,
        chapterId: rec.chapterId,
        chapterTitle: ch?.title || 'Chapter',
        topicId: rec.topicId ?? null,
        title: tp?.title || `${ch?.title || 'Chapter'} (General)`,
        sum: 0,
        attempts: 0,
        noneAttempts: 0,
      };
      existing.sum += pts;
      existing.attempts += 1;
      if (perf === 'none') existing.noneAttempts += 1;
      topicBuckets.set(key, existing);
    }

    const total = recallSessions.length;
    const successRatePct =
      total > 0 ? Math.round(((fullCount + partialCount * 0.5) / total) * 100) : 0;

    const topicScores = Array.from(topicBuckets.values()).map((b) => ({
      ...b,
      scorePct: Math.round(b.sum / b.attempts),
    }));

    const strongTopics = topicScores
      .filter((t) => t.scorePct >= 75)
      .sort((a, b) => b.scorePct - a.scorePct || b.attempts - a.attempts);
    const weakTopics = topicScores
      .filter((t) => t.scorePct < 70 || t.noneAttempts > 0)
      .sort((a, b) => a.scorePct - b.scorePct || b.noneAttempts - a.noneAttempts);

    return {
      total,
      fullCount,
      partialCount,
      noneCount,
      successRatePct,
      strongTopics,
      weakTopics,
    };
  }, [chapters, recallSessions, topics]);

  const filteredHistory = useMemo(() => {
    return recallSessions.filter((rec) => {
      if (filterSubject !== 'all' && rec.subjectId !== filterSubject) return false;
      const recMethod = rec.method || 'free_recall';
      if (filterMethod !== 'all' && recMethod !== filterMethod) return false;
      const recPerf = getPerformanceFromRecord(rec);
      if (filterPerformance !== 'all' && recPerf !== filterPerformance) return false;
      return true;
    });
  }, [filterMethod, filterPerformance, filterSubject, recallSessions]);

  const handleSaveRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChapter || !userAnswer.trim()) return;

    const perfOption =
      PERFORMANCE_OPTIONS.find((p) => p.id === performance) || PERFORMANCE_OPTIONS[0];
    const defaultPrompt = `${methodMeta.label}: ${
      activeTopic ? activeTopic.title : activeChapter.title
    }`;

    await addRecallSession({
      subjectId: activeChapter.subjectId,
      paperKey: activeChapter.paperKey,
      chapterId: activeChapter.id,
      topicId: activeTopicId || null,
      method,
      performance,
      sourceNoteId: selectedNote?.id || null,
      promptQuestion: promptQuestion.trim() || defaultPrompt,
      userAnswer: userAnswer.trim(),
      referenceText: referenceContent,
      rating: perfOption.mappedRating,
      confidence,
    });

    if (performance === 'none' && autoScheduleExtraRevision) {
      await scheduleCustomRevision({
        chapterId: activeChapter.id,
        topicId: activeTopicId || null,
        sourceType: 'active_recall',
        reason: `Not remembered during ${methodMeta.label}`,
        daysOffset: 1,
      });
    } else {
      addToast({ title: 'Active recall attempt recorded', tone: 'success' });
    }

    setPromptQuestion('');
    setUserAnswer('');
    setRevealed(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
          Active Recall Studio
        </h1>
        <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
          Select a subject, chapter, topic, and recall method. Write from memory before revealing reference notes, evaluate your recall accuracy, and auto-schedule extra revisions for weak areas.
        </p>
      </div>

      {/* Selector Bar: Subject -> Chapter -> Topic -> Method -> Source */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Subject
            </label>
            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value as SubjectId);
                setChapterId('');
                setTopicId('');
                setSelectedNoteId('');
                setRevealed(false);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
            >
              {HSC_SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.englishName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Chapter
            </label>
            <select
              value={activeChapterId}
              onChange={(e) => {
                setChapterId(e.target.value);
                setTopicId('');
                setSelectedNoteId('');
                setRevealed(false);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
            >
              {subjectChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Topic
            </label>
            <select
              value={activeTopicId}
              disabled={chapterTopics.length === 0}
              onChange={(e) => {
                setTopicId(e.target.value);
                setSelectedNoteId('');
                setRevealed(false);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] disabled:opacity-60"
            >
              <option value="">
                {chapterTopics.length === 0 ? 'No topics in chapter' : 'Whole Chapter (General)'}
              </option>
              {chapterTopics.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {tp.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Reference Source
            </label>
            <select
              value={selectedNoteId}
              onChange={(e) => {
                setSelectedNoteId(e.target.value);
                setRevealed(false);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="">
                {activeTopicId ? 'All Matching Notes & Formulas' : 'All Chapter Notes & Formulas'}
              </option>
              {scopedNotes.map((n) => (
                <option key={n.id} value={n.id}>
                  Note: {n.title || n.content.slice(0, 40)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 7 Active Recall Methods */}
        <div className="pt-2 border-t border-slate-100 dark:border-[#1E3148] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-[#F1F5F9]">
              Active Recall Method
            </span>
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              {methodMeta.guidance}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {RECALL_METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethod(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  method === m.id
                    ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
                    : 'border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recall Input (7 cols) */}
        <form
          onSubmit={handleSaveRecall}
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#22C55E]">
              {methodMeta.label}
            </span>
            {activeTopic && (
              <span className="text-xs text-sky-400 font-medium truncate">
                Topic: {activeTopic.title}
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Recall Prompt / Question (Optional)
            </label>
            <input
              type="text"
              value={promptQuestion}
              onChange={(e) => setPromptQuestion(e.target.value)}
              placeholder={methodMeta.promptPlaceholder}
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Write Everything You Recall From Memory
            </label>
            <textarea
              rows={7}
              required
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
              placeholder="Write definitions, formulas, derivations, or core concepts before revealing your notes..."
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => setRevealed((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-800 dark:text-[#F1F5F9] hover:border-[#22C55E] transition-colors"
            >
              {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4 text-[#22C55E]" />}
              {revealed ? 'Hide Reference Notes' : 'Reveal Reference Notes'}
            </button>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-[#94A3B8]">Confidence (1–5):</span>
              {[1, 2, 3, 4, 5].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setConfidence(lvl)}
                  className={`w-7 h-7 rounded text-xs font-semibold tabular-nums border ${
                    confidence === lvl
                      ? 'border-[#22C55E] bg-[#22C55E] text-[#080D14]'
                      : 'border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Clear Performance Rating Options */}
          <div className="pt-3 border-t border-slate-100 dark:border-[#1E3148] space-y-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-[#F1F5F9]">
              Self-Evaluation: How well did you recall this?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PERFORMANCE_OPTIONS.map((opt) => {
                const selected = performance === opt.id;
                const activeCls =
                  opt.id === 'full'
                    ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
                    : opt.id === 'partial'
                    ? 'border-amber-500 bg-amber-500/15 text-amber-400'
                    : 'border-rose-500 bg-rose-500/15 text-rose-400';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPerformance(opt.id)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      selected
                        ? activeCls
                        : 'border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] text-slate-600 dark:text-[#94A3B8]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{opt.label}</p>
                    <p className="text-[11px] opacity-80 mt-0.5">{opt.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-[#94A3B8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoScheduleExtraRevision}
                  onChange={(e) => setAutoScheduleExtraRevision(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 dark:border-[#1E3148] accent-[#22C55E]"
                />
                Auto-schedule extra revision (+1d) if Not remembered
              </label>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
              >
                <CheckCircle2 className="w-4 h-4" />
                Save Recall Attempt
              </button>
            </div>
          </div>
        </form>

        {/* Reference Preview Box (5 cols) */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-[#1E3148] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Reference Notes & Formulas
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                {activeTopicId
                  ? `Showing ${scopedNotes.length} notes & ${scopedFormulas.length} formulas`
                  : `Showing chapter notes (${scopedNotes.length}) & formulas (${scopedFormulas.length})`}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              {activeTopic && onOpenTopic && (
                <button
                  type="button"
                  onClick={() => onOpenTopic(activeTopic.id)}
                  className="text-xs font-medium text-sky-400 hover:underline"
                >
                  Open Topic
                </button>
              )}
              {activeChapterId && (
                <button
                  type="button"
                  onClick={() => onOpenChapter(activeChapterId)}
                  className="text-xs font-medium text-[#22C55E] hover:underline"
                >
                  Open Chapter
                </button>
              )}
            </div>
          </div>

          {!revealed ? (
            <div className="py-12 text-center space-y-2">
              <EyeOff className="w-7 h-7 mx-auto text-slate-400" />
              <p className="text-xs font-medium text-slate-700 dark:text-[#F1F5F9]">
                Reference Hidden for Active Recall
              </p>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-xs mx-auto">
                Finish writing from memory first, then click "Reveal Reference Notes" to verify side by side.
              </p>
            </div>
          ) : (
            <div className="max-h-[420px] overflow-y-auto space-y-3 text-xs sm:text-sm text-slate-700 dark:text-[#F1F5F9]">
              {selectedNote ? (
                <div>
                  {selectedNote.title && (
                    <p className="font-semibold mb-1">{selectedNote.title}</p>
                  )}
                  <p className="whitespace-pre-wrap leading-relaxed">{selectedNote.content}</p>
                </div>
              ) : (
                <>
                  {scopedNotes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3"
                    >
                      {n.title && <p className="font-semibold text-xs mb-1">{n.title}</p>}
                      <p className="text-xs whitespace-pre-wrap">{n.content}</p>
                    </div>
                  ))}
                  {scopedFormulas.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3"
                    >
                      <p className="font-semibold text-xs mb-1">{f.title}</p>
                      <LatexRenderer content={f.content} className="text-xs" />
                    </div>
                  ))}
                  {scopedNotes.length === 0 && scopedFormulas.length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                      No saved notes or formulas in this selection yet. Compare your answer against your textbook.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Recall Statistics & Strong/Weak Topics */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Recall Statistics & Topic Mastery
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Calculated strictly from your recorded Active Recall attempts
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Total Attempts</span>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
              {recallAnalytics.total}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Fully Remembered</span>
            <p className="mt-1 text-xl font-bold text-[#22C55E] tabular-nums">
              {recallAnalytics.fullCount}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Partially</span>
            <p className="mt-1 text-xl font-bold text-amber-400 tabular-nums">
              {recallAnalytics.partialCount}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Not Remembered</span>
            <p className="mt-1 text-xl font-bold text-rose-400 tabular-nums">
              {recallAnalytics.noneCount}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Recall Success %</span>
            <p className="mt-1 text-xl font-bold text-[#22C55E] tabular-nums">
              {recallAnalytics.total > 0 ? `${recallAnalytics.successRatePct}%` : '—'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Weak Topics */}
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-rose-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Weak Topics (Score &lt; 70% or Forgotten)
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                {recallAnalytics.weakTopics.length}
              </span>
            </div>
            {recallAnalytics.weakTopics.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                No weak recall topics detected yet.
              </p>
            ) : (
              <div className="space-y-2">
                {recallAnalytics.weakTopics.slice(0, 6).map((item) => (
                  <div
                    key={item.key}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate tabular-nums">
                        {item.subjectName} · {item.scorePct}% ({item.attempts} attempts)
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSubjectId(item.subjectId);
                          setChapterId(item.chapterId);
                          setTopicId(item.topicId || '');
                          setRevealed(false);
                        }}
                        className="px-2 py-1 rounded text-[11px] font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E]"
                      >
                        Drill
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          scheduleCustomRevision({
                            chapterId: item.chapterId,
                            topicId: item.topicId,
                            sourceType: 'active_recall',
                            reason: `Weak Active Recall (${item.scorePct}%)`,
                            daysOffset: 1,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-[#22C55E]/15 text-[#22C55E] hover:bg-[#22C55E]/25"
                      >
                        <CalendarPlus className="w-3 h-3" />
                        +1d Rev
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Strong Topics */}
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#22C55E] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Strong Topics (Score &gt;= 75%)
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                {recallAnalytics.strongTopics.length}
              </span>
            </div>
            {recallAnalytics.strongTopics.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Complete recall sessions with high accuracy to build your strong topics list.
              </p>
            ) : (
              <div className="space-y-2">
                {recallAnalytics.strongTopics.slice(0, 6).map((item) => (
                  <div
                    key={item.key}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate tabular-nums">
                        {item.subjectName} · {item.chapterTitle}
                      </p>
                    </div>
                    <span className="text-xs font-mono-tabular font-semibold text-[#22C55E] shrink-0">
                      {item.scorePct}% ({item.attempts}x)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* History */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Recall Attempt History
            </h2>
            <span className="text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
              {filteredHistory.length} / {recallSessions.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter history by subject"
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value as SubjectId | 'all')}
              className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="all">All Subjects</option>
              {HSC_SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.englishName}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter history by method"
              value={filterMethod}
              onChange={(e) => setFilterMethod(e.target.value as ActiveRecallMethod | 'all')}
              className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="all">All Methods</option>
              {RECALL_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter history by performance"
              value={filterPerformance}
              onChange={(e) =>
                setFilterPerformance(e.target.value as ActiveRecallPerformance | 'all')
              }
              className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
            >
              <option value="all">All Outcomes</option>
              <option value="full">Fully remembered</option>
              <option value="partial">Partially remembered</option>
              <option value="none">Not remembered</option>
            </select>
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
            <Brain className="w-7 h-7 mx-auto mb-2 opacity-40" />
            {recallSessions.length === 0
              ? 'Complete your first active recall session above to build recall evidence for your chapters and topics.'
              : 'No recall attempts match the active filter.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredHistory.slice(0, 25).map((rec) => {
              const ch = chapters.find((c) => c.id === rec.chapterId);
              const tp = rec.topicId ? topics.find((t) => t.id === rec.topicId) : null;
              const subj = SUBJECT_MAP[rec.subjectId];
              const perf = getPerformanceFromRecord(rec);
              const badge = getPerformanceBadge(perf);
              const recMethodLabel =
                RECALL_METHOD_MAP[rec.method || 'free_recall']?.label || 'Free Recall';
              const isComparing = Boolean(expandedCompareIds[rec.id]);

              return (
                <div
                  key={rec.id}
                  className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                        <span className="font-medium text-slate-700 dark:text-[#F1F5F9]">
                          {subj?.englishName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => ch && onOpenChapter(ch.id)}
                          className="hover:text-[#22C55E]"
                        >
                          {ch?.title || 'Chapter'}
                        </button>
                        {tp && (
                          <>
                            <span aria-hidden="true">·</span>
                            {onOpenTopic ? (
                              <button
                                type="button"
                                onClick={() => onOpenTopic(tp.id)}
                                className="text-sky-400 hover:underline"
                              >
                                {tp.title}
                              </button>
                            ) : (
                              <span className="text-sky-400">{tp.title}</span>
                            )}
                          </>
                        )}
                        <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-[11px] font-medium text-slate-700 dark:text-[#F1F5F9]">
                          {recMethodLabel}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="tabular-nums">Confidence {rec.confidence}/5</span>
                        <span>· {formatDateKeyReadable(rec.dateKey)}</span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                        {rec.promptQuestion}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCompareIds((prev) => ({
                            ...prev,
                            [rec.id]: !prev[rec.id],
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E] hover:text-[#22C55E]"
                      >
                        <Columns2 className="w-3.5 h-3.5" />
                        {isComparing ? 'Hide Compare' : 'Compare'}
                      </button>

                      {perf !== 'full' && ch && (
                        <button
                          type="button"
                          onClick={() =>
                            scheduleCustomRevision({
                              chapterId: ch.id,
                              topicId: rec.topicId || null,
                              sourceType: 'active_recall',
                              reason: `Follow-up for ${recMethodLabel}`,
                              daysOffset: 1,
                            })
                          }
                          title="Schedule extra revision (+1 day)"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border border-[#22C55E]/40 text-[#22C55E] hover:bg-[#22C55E]/10"
                        >
                          <RotateCw className="w-3 h-3" />
                          +1d Rev
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: 'Delete Recall Record?',
                            message: 'Delete this active recall attempt?',
                            confirmLabel: 'Delete',
                            destructive: true,
                            onConfirm: () => deleteRecallSession(rec.id),
                          })
                        }
                        aria-label="Delete recall record"
                        className="p-1.5 rounded text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {!isComparing ? (
                    <p className="text-xs text-slate-600 dark:text-[#94A3B8] whitespace-pre-wrap leading-relaxed">
                      {rec.userAnswer}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 mb-1.5">
                          Your Recalled Answer
                        </p>
                        <p className="text-xs text-slate-700 dark:text-[#F1F5F9] whitespace-pre-wrap leading-relaxed">
                          {rec.userAnswer}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#22C55E] mb-1.5">
                          Reference Content
                        </p>
                        <p className="text-xs text-slate-600 dark:text-[#94A3B8] whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                          {rec.referenceText}
                        </p>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-400">
                    Recorded {formatIsoDateTime(rec.createdAt)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
