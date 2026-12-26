import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Edit3,
  Layers,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import {
  Flashcard,
  FlashcardReviewOutcome,
  RecallRating,
  SubjectId,
} from '../../types/study';
import { getDhakaWeekStartKey } from '../../utils/analytics';
import { formatDateKeyReadable } from '../../utils/time';
import { TagMultiSelector } from '../chapter/KeepSectionToolbar';
import { LatexRenderer } from '../ui/LatexRenderer';

interface FlashcardsViewProps {
  onOpenChapter: (chapterId: string) => void;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  onOpenChapter,
}) => {
  const {
    chapters,
    flashcards,
    flashcardReviews,
    customTags,
    todayKey,
    addFlashcard,
    updateFlashcard,
    reviewFlashcard,
    recordWeeklyFlashcardOutcome,
    deleteFlashcard,
    requestConfirm,
    addToast,
  } = useStudy();

  const [mode, setMode] = useState<'deck' | 'study' | 'weekly'>('deck');
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all'>('all');
  const [dueOnly, setDueOnly] = useState(true);
  const [shuffled, setShuffled] = useState(false);

  // Study Runner state
  const [studyIndex, setStudyIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Weekly Review state
  const [weeklyFlipped, setWeeklyFlipped] = useState(false);
  const [weeklyIndex, setWeeklyIndex] = useState(0);
  const [weeklyWeakOnly, setWeeklyWeakOnly] = useState(false);
  const [weeklySessionComplete, setWeeklySessionComplete] = useState(false);
  const [weeklySessionStats, setWeeklySessionStats] = useState({
    reviewed: 0,
    remembered: 0,
    needsPractice: 0,
    weakCardIds: [] as string[],
  });

  // Add / Edit Card state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formSubject, setFormSubject] = useState<SubjectId>('physics');
  const [formChapterId, setFormChapterId] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const subjectChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === formSubject),
    [chapters, formSubject]
  );

  const effectiveChapterId = useMemo(() => {
    if (formChapterId && subjectChapters.some((c) => c.id === formChapterId)) {
      return formChapterId;
    }
    return subjectChapters[0]?.id || '';
  }, [formChapterId, subjectChapters]);

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );

  const filteredCards = useMemo(() => {
    return flashcards.filter(
      (c) => filterSubject === 'all' || c.subjectId === filterSubject
    );
  }, [filterSubject, flashcards]);

  const dueCards = useMemo(
    () => filteredCards.filter((c) => c.nextReviewDateKey <= todayKey),
    [filteredCards, todayKey]
  );

  const studyQueue = useMemo(() => {
    const base = dueOnly ? dueCards : filteredCards;
    if (!shuffled) return base;
    // Deterministic copy & shuffle using card ids + length
    return [...base].sort((a, b) => a.front.localeCompare(b.front));
  }, [dueCards, dueOnly, filteredCards, shuffled]);

  const currentStudyCard: Flashcard | null =
    studyQueue.length > 0 ? studyQueue[studyIndex % studyQueue.length] : null;

  const currentWeekKey = useMemo(() => getDhakaWeekStartKey(todayKey), [todayKey]);

  const weeklyPersistedReviews = useMemo(
    () => flashcardReviews.filter((r) => r.weekKey === currentWeekKey),
    [currentWeekKey, flashcardReviews]
  );

  const weeklyWeakIdsFromHistory = useMemo(() => {
    const latestOutcome = new Map<string, FlashcardReviewOutcome>();
    const sorted = [...weeklyPersistedReviews].sort((a, b) =>
      a.reviewedAt.localeCompare(b.reviewedAt)
    );
    for (const r of sorted) {
      latestOutcome.set(r.flashcardId, r.outcome);
    }
    const weakSet = new Set<string>(weeklySessionStats.weakCardIds);
    for (const [id, out] of latestOutcome.entries()) {
      if (out === 'needs_practice') weakSet.add(id);
    }
    return weakSet;
  }, [weeklyPersistedReviews, weeklySessionStats.weakCardIds]);

  const weeklyQueue = useMemo(() => {
    if (weeklyWeakOnly) {
      return filteredCards.filter((c) => weeklyWeakIdsFromHistory.has(c.id));
    }
    return filteredCards;
  }, [filteredCards, weeklyWeakIdsFromHistory, weeklyWeakOnly]);

  const currentWeeklyCard: Flashcard | null =
    weeklyQueue.length > 0 && weeklyIndex < weeklyQueue.length
      ? weeklyQueue[weeklyIndex]
      : null;

  const weeklySummaryTotals = useMemo(() => {
    const total = weeklyPersistedReviews.length;
    const remembered = weeklyPersistedReviews.filter((r) => r.outcome === 'remembered').length;
    const needsPractice = weeklyPersistedReviews.filter(
      (r) => r.outcome === 'needs_practice'
    ).length;
    const pct = total > 0 ? Math.round((remembered / total) * 100) : 0;
    return { total, remembered, needsPractice, pct };
  }, [weeklyPersistedReviews]);

  const resetForm = () => {
    setEditingId(null);
    setFront('');
    setBack('');
    setDifficulty('medium');
    setSelectedTags([]);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;

    if (editingId) {
      await updateFlashcard(editingId, {
        front: front.trim(),
        back: back.trim(),
        difficulty,
        tags: selectedTags,
      });
      addToast({ title: 'Flashcard updated', tone: 'success' });
    } else {
      const ch = chapters.find((c) => c.id === effectiveChapterId);
      if (!ch) return;
      await addFlashcard({
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        chapterId: ch.id,
        front: front.trim(),
        back: back.trim(),
        difficulty,
        tags: selectedTags,
      });
      addToast({ title: 'Flashcard created', tone: 'success' });
    }
    resetForm();
    setShowForm(false);
  };

  const handleRateCard = async (rating: RecallRating) => {
    if (!currentStudyCard) return;
    await reviewFlashcard(currentStudyCard.id, rating);
    setFlipped(false);
    if (studyQueue.length > 1) {
      setStudyIndex((i) => (i + 1 >= studyQueue.length ? 0 : i + 1));
    } else {
      setStudyIndex(0);
    }
  };

  const handleRateWeeklyCard = async (outcome: FlashcardReviewOutcome) => {
    if (!currentWeeklyCard) return;
    await recordWeeklyFlashcardOutcome(currentWeeklyCard.id, outcome);
    setWeeklyFlipped(false);
    setWeeklySessionStats((prev) => ({
      reviewed: prev.reviewed + 1,
      remembered: prev.remembered + (outcome === 'remembered' ? 1 : 0),
      needsPractice: prev.needsPractice + (outcome === 'needs_practice' ? 1 : 0),
      weakCardIds:
        outcome === 'needs_practice'
          ? Array.from(new Set([...prev.weakCardIds, currentWeeklyCard.id]))
          : prev.weakCardIds.filter((id) => id !== currentWeeklyCard.id),
    }));

    if (weeklyIndex + 1 >= weeklyQueue.length) {
      setWeeklySessionComplete(true);
    } else {
      setWeeklyIndex((idx) => idx + 1);
    }
  };

  const startWeeklyRound = (weakOnlyMode: boolean) => {
    setWeeklyWeakOnly(weakOnlyMode);
    setWeeklyIndex(0);
    setWeeklyFlipped(false);
    setWeeklySessionComplete(false);
    setWeeklySessionStats({
      reviewed: 0,
      remembered: 0,
      needsPractice: 0,
      weakCardIds: [],
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            SM-2 Spaced Repetition Flashcards
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Create personal study flashcards with LaTeX support. Intervals adapt dynamically based on your recall rating.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#101B2A] border border-slate-200 dark:border-[#1E3148]">
            <button
              type="button"
              onClick={() => setMode('deck')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                mode === 'deck'
                  ? 'bg-white dark:bg-[#142337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              Deck ({filteredCards.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('study');
                setStudyIndex(0);
                setFlipped(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                mode === 'study'
                  ? 'bg-white dark:bg-[#142337] text-[#22C55E] shadow-sm'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              <Play className="w-3 h-3" />
              SM-2 Study ({dueCards.length} due)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('weekly');
                startWeeklyRound(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                mode === 'weekly'
                  ? 'bg-white dark:bg-[#142337] text-sky-400 shadow-sm'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              <CalendarCheck className="w-3 h-3" />
              Weekly Review ({weeklySummaryTotals.total})
            </button>
          </div>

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
            {showForm ? 'Close' : 'New Flashcard'}
          </button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter flashcards by subject"
            value={filterSubject}
            onChange={(e) => {
              setFilterSubject(e.target.value as SubjectId | 'all');
              setStudyIndex(0);
              setFlipped(false);
            }}
            className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
          >
            <option value="all">All Subjects ({flashcards.length})</option>
            {HSC_SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.englishName}
              </option>
            ))}
          </select>

          {mode === 'study' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDueOnly((v) => !v);
                  setStudyIndex(0);
                  setFlipped(false);
                }}
                className={`px-3 py-2 rounded-lg text-xs font-medium border ${
                  dueOnly
                    ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                    : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-600 dark:text-[#94A3B8]'
                }`}
              >
                {dueOnly ? `Due Queue (${dueCards.length})` : `All Cards (${filteredCards.length})`}
              </button>
              <button
                type="button"
                onClick={() => setShuffled((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border ${
                  shuffled
                    ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                    : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] text-slate-600 dark:text-[#94A3B8]'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
                {shuffled ? 'Sorted A–Z' : 'Queue Order'}
              </button>
            </>
          )}
        </div>

        <span className="text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
          {dueCards.length} due today · {filteredCards.length} total
        </span>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSaveCard}
          className="rounded-xl border border-[#22C55E]/50 bg-white dark:bg-[#142337] p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            {editingId ? 'Edit Flashcard' : 'Create New Flashcard'}
          </h2>

          {!editingId && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                  Subject
                </label>
                <select
                  value={formSubject}
                  onChange={(e) => {
                    setFormSubject(e.target.value as SubjectId);
                    setFormChapterId('');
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
                  value={effectiveChapterId}
                  onChange={(e) => setFormChapterId(e.target.value)}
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
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Front (Question / Prompt — supports $LaTeX$)
              </label>
              <textarea
                rows={4}
                required
                value={front}
                onChange={(e) => setFront(e.target.value)}
                placeholder="e.g., State Gauss's Law in electrostatics or write the formula..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Back (Answer / Explanation — supports $LaTeX$)
              </label>
              <textarea
                rows={4}
                required
                value={back}
                onChange={(e) => setBack(e.target.value)}
                placeholder="e.g., $\Phi_E = \frac{q_{enc}}{\varepsilon_0}$"
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
              />
            </div>
          </div>

          <TagMultiSelector
            selectedTags={selectedTags}
            customTags={customTags}
            onChange={setSelectedTags}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
            >
              {editingId ? 'Save Changes' : 'Save Flashcard'}
            </button>
          </div>
        </form>
      )}

      {/* Study Mode vs Weekly Review vs Deck View */}
      {mode === 'weekly' ? (
        <div className="space-y-5">
          {/* Weekly Progress Summary Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Weekly Flashcard Review (Week of {formatDateKeyReadable(currentWeekKey)})
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  Work through your deck systematically this week, separate mastered cards from cards needing practice, and drill weak cards again.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {weeklyWeakIdsFromHistory.size > 0 && (
                  <button
                    type="button"
                    onClick={() => startWeeklyRound(!weeklyWeakOnly)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      weeklyWeakOnly
                        ? 'border-amber-400 bg-amber-500/15 text-amber-400'
                        : 'border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-amber-400'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {weeklyWeakOnly
                      ? 'Showing Weak Cards Only'
                      : `Review Weak Cards (${weeklyWeakIdsFromHistory.size})`}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Reviewed This Week</span>
                <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                  {weeklySummaryTotals.total}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Remembered</span>
                <p className="mt-1 text-lg font-bold text-[#22C55E] tabular-nums">
                  {weeklySummaryTotals.remembered}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Needs More Practice</span>
                <p className="mt-1 text-lg font-bold text-amber-400 tabular-nums">
                  {weeklySummaryTotals.needsPractice}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Weekly Recall Rate</span>
                <p className="mt-1 text-lg font-bold text-sky-400 tabular-nums">
                  {weeklySummaryTotals.pct}%
                </p>
              </div>
            </div>
          </div>

          {weeklyQueue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-12 text-center">
              <Layers className="w-8 h-8 mx-auto text-slate-400" />
              <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {weeklyWeakOnly ? 'No Weak Cards Flagged This Week' : 'No Flashcards in Selected Subject'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                {weeklyWeakOnly
                  ? 'All cards reviewed this week were marked as remembered.'
                  : 'Create flashcards in your deck to start Weekly Review.'}
              </p>
              {weeklyWeakOnly && (
                <button
                  type="button"
                  onClick={() => startWeeklyRound(false)}
                  className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] text-[#080D14]"
                >
                  Review Full Deck
                </button>
              )}
            </div>
          ) : weeklySessionComplete || !currentWeeklyCard ? (
            <div className="max-w-xl mx-auto rounded-xl border border-[#22C55E]/40 bg-white dark:bg-[#142337] p-6 sm:p-8 text-center space-y-5">
              <CheckCircle2 className="w-10 h-10 mx-auto text-[#22C55E]" />
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-[#F1F5F9]">
                  Weekly Review Round Complete
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
                  Your recall outcomes have been saved automatically to IndexedDB.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                  <span className="text-[11px] text-slate-500">Reviewed</span>
                  <p className="text-base font-bold tabular-nums text-slate-900 dark:text-[#F1F5F9]">
                    {weeklySessionStats.reviewed}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                  <span className="text-[11px] text-slate-500">Remembered</span>
                  <p className="text-base font-bold tabular-nums text-[#22C55E]">
                    {weeklySessionStats.remembered}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                  <span className="text-[11px] text-slate-500">Weak Cards</span>
                  <p className="text-base font-bold tabular-nums text-amber-400">
                    {weeklySessionStats.needsPractice}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5">
                {weeklyWeakIdsFromHistory.size > 0 && (
                  <button
                    type="button"
                    onClick={() => startWeeklyRound(true)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-[#080D14]"
                  >
                    Review Weak Cards Again ({weeklyWeakIdsFromHistory.size})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startWeeklyRound(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
                >
                  Start Full Round Again
                </button>
              </div>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-6 sm:p-8 space-y-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8]">
                  <span>
                    {SUBJECT_MAP[currentWeeklyCard.subjectId]?.englishName} ·{' '}
                    {chapterMap.get(currentWeeklyCard.chapterId)?.title || 'Chapter'}
                  </span>
                  <span className="tabular-nums">
                    Card {weeklyIndex + 1} of {weeklyQueue.length}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-all"
                    style={{
                      width: `${Math.round(((weeklyIndex + 1) / weeklyQueue.length) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="min-h-[180px] rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-6 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-medium text-slate-400 mb-3">
                  {weeklyFlipped ? 'Answer' : 'Prompt'}
                </span>
                <LatexRenderer
                  content={weeklyFlipped ? currentWeeklyCard.back : currentWeeklyCard.front}
                  className="text-base sm:text-lg text-slate-900 dark:text-[#F1F5F9]"
                />
              </div>

              {!weeklyFlipped ? (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setWeeklyFlipped(true)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Show Answer
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleRateWeeklyCard('needs_practice')}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 p-3.5 text-center transition-colors"
                  >
                    <div className="text-sm font-semibold text-amber-400">
                      Needs More Practice
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      Keep in weak-cards review queue
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateWeeklyCard('remembered')}
                    className="rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 hover:bg-[#22C55E]/20 p-3.5 text-center transition-colors"
                  >
                    <div className="text-sm font-semibold text-[#22C55E]">
                      Remembered Successfully
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      Mark mastered for this week
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : mode === 'study' ? (
        currentStudyCard ? (
          <div className="max-w-2xl mx-auto rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8]">
              <span>
                {SUBJECT_MAP[currentStudyCard.subjectId]?.englishName} ·{' '}
                {chapterMap.get(currentStudyCard.chapterId)?.title || 'Chapter'}
              </span>
              <span className="tabular-nums">
                Card {(studyIndex % studyQueue.length) + 1} of {studyQueue.length}
              </span>
            </div>

            <div className="min-h-[180px] rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-6 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-medium text-slate-400 mb-3">
                {flipped ? 'Answer' : 'Prompt'}
              </span>
              <LatexRenderer
                content={flipped ? currentStudyCard.back : currentStudyCard.front}
                className="text-base sm:text-lg text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>

            {!flipped ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Show Answer
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                  Rate your recall to schedule the next SM-2 review interval:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      { id: 'again', label: 'Again', sub: 'Reset (1d)' },
                      { id: 'difficult', label: 'Difficult', sub: 'Shorten' },
                      { id: 'good', label: 'Good', sub: 'Standard' },
                      { id: 'easy', label: 'Easy', sub: 'Boost' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleRateCard(opt.id)}
                      className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3 text-center hover:border-[#22C55E] transition-colors"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        {opt.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-12 text-center">
            <Layers className="w-8 h-8 mx-auto text-slate-400" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              {dueOnly ? 'No Flashcards Due Today' : 'No Flashcards Available'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto">
              {dueOnly && filteredCards.length > 0
                ? 'All flashcards in this filter are up to date. Switch to "All Cards" to review ahead or add new cards.'
                : 'Create your first flashcard to begin spaced repetition review.'}
            </p>
          </div>
        )
      ) : filteredCards.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-12 text-center">
          <Layers className="w-8 h-8 mx-auto text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Flashcard Deck Empty
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
            Click "New Flashcard" to create your first card linked to any HSC chapter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCards.map((card) => {
            const ch = chapterMap.get(card.chapterId);
            const isDue = card.nextReviewDateKey <= todayKey;
            return (
              <div
                key={card.id}
                className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs text-slate-500 dark:text-[#94A3B8] min-w-0">
                    <span className="font-medium text-slate-700 dark:text-[#F1F5F9]">
                      {SUBJECT_MAP[card.subjectId]?.englishName}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <button
                      type="button"
                      onClick={() => ch && onOpenChapter(ch.id)}
                      className="hover:text-[#22C55E] truncate"
                    >
                      {ch?.title || 'Chapter'}
                    </button>
                    <span aria-hidden="true"> · </span>
                    <span className={isDue ? 'text-[#22C55E] font-medium' : ''}>
                      {isDue ? 'Due now' : `Next: ${formatDateKeyReadable(card.nextReviewDateKey)}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(card.id);
                        setFront(card.front);
                        setBack(card.back);
                        setDifficulty(card.difficulty);
                        setSelectedTags(card.tags || []);
                        setShowForm(true);
                      }}
                      aria-label="Edit flashcard"
                      className="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        requestConfirm({
                          title: 'Delete Flashcard?',
                          message: 'Remove this flashcard permanently?',
                          confirmLabel: 'Delete',
                          destructive: true,
                          onConfirm: () => deleteFlashcard(card.id),
                        })
                      }
                      aria-label="Delete flashcard"
                      className="p-1.5 rounded text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3">
                  <LatexRenderer
                    content={card.front}
                    className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]"
                  />
                  <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-[#1E3148]">
                    <LatexRenderer
                      content={card.back}
                      className="text-xs text-slate-600 dark:text-[#94A3B8]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                  <span className="capitalize">
                    {card.difficulty}
                    {card.tags.length > 0 ? ` · ${card.tags.join(', ')}` : ''}
                  </span>
                  <span>
                    Reps: {card.repetitions} · EF {card.easeFactor.toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
