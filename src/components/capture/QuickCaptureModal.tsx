import React, { useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { HSC_SUBJECTS } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { MistakeCategory, SubjectId } from '../../types/study';

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
}

type CaptureKind =
  | 'note'
  | 'mistake'
  | 'question'
  | 'formula'
  | 'flashcard'
  | 'task';

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  open,
  onClose,
}) => {
  const {
    chapters,
    todayKey,
    addNote,
    addMistake,
    addQuestion,
    addFormula,
    addFlashcard,
    addPlannerTask,
    addToast,
  } = useStudy();

  const [kind, setKind] = useState<CaptureKind>('note');
  const [subjectId, setSubjectId] = useState<SubjectId>('physics');
  const [chapterId, setChapterId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [extra, setExtra] = useState('');
  const [mistakeCat, setMistakeCat] = useState<MistakeCategory>('conceptual');

  const subjectChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === subjectId),
    [chapters, subjectId]
  );

  const effectiveChapterId = useMemo(() => {
    if (chapterId && subjectChapters.some((c) => c.id === chapterId)) {
      return chapterId;
    }
    return subjectChapters[0]?.id || '';
  }, [chapterId, subjectChapters]);

  useEffect(() => {
    if (!open) {
      setTitle('');
      setBody('');
      setExtra('');
    }
  }, [open]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ch = chapters.find((c) => c.id === effectiveChapterId);
    if (!ch) return;

    if (kind === 'note') {
      if (!title.trim() && !body.trim()) return;
      await addNote(ch.id, { title: title.trim(), content: body.trim() });
    } else if (kind === 'mistake') {
      if (!title.trim()) return;
      await addMistake({
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        chapterId: ch.id,
        category: mistakeCat,
        title: title.trim(),
        details: body.trim(),
        correction: extra.trim(),
        resolved: false,
      });
    } else if (kind === 'question') {
      if (!title.trim()) return;
      await addQuestion(ch.id, {
        title: title.trim(),
        description: body.trim(),
        solution: extra.trim(),
        solved: false,
        markedForRevision: true,
      });
    } else if (kind === 'formula') {
      if (!title.trim() || !body.trim()) return;
      await addFormula(ch.id, {
        title: title.trim(),
        content: body.trim(),
        explanation: extra.trim(),
        needsRevision: true,
      });
    } else if (kind === 'flashcard') {
      if (!title.trim() || !body.trim()) return;
      await addFlashcard({
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        chapterId: ch.id,
        front: title.trim(),
        back: body.trim(),
        difficulty: 'medium',
        tags: [],
      });
    } else if (kind === 'task') {
      if (!title.trim()) return;
      await addPlannerTask({
        title: title.trim(),
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        chapterId: ch.id,
        scheduledDateKey: todayKey,
        estimatedMinutes: 45,
        priority: 'medium',
        completed: false,
        source: 'manual',
        notes: body.trim(),
      });
    }

    addToast({ title: `Saved ${kind} to ${ch.title}`, tone: 'success' });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Universal Quick Capture"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#101B2A] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E3148] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-[#F1F5F9]">
              Quick Capture
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Save a note, mistake, difficult question, formula, flashcard, or task from anywhere.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick capture"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-[#080D14] border border-slate-200 dark:border-[#1E3148]">
            {(
              [
                { id: 'note', label: 'Note' },
                { id: 'formula', label: 'Formula' },
                { id: 'mistake', label: 'Mistake' },
                { id: 'question', label: 'Difficult Q' },
                { id: 'flashcard', label: 'Flashcard' },
                { id: 'task', label: 'Planner Task' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setKind(item.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  kind === item.id
                    ? 'bg-white dark:bg-[#142337] text-[#22C55E] shadow-sm'
                    : 'text-slate-500 dark:text-[#94A3B8]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Subject
              </label>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value as SubjectId);
                  setChapterId('');
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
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
                onChange={(e) => setChapterId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
              >
                {subjectChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {kind === 'mistake' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Mistake Category
              </label>
              <select
                value={mistakeCat}
                onChange={(e) => setMistakeCat(e.target.value as MistakeCategory)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
              >
                <option value="conceptual">Conceptual Error</option>
                <option value="calculation">Calculation Error</option>
                <option value="formula">Formula Error</option>
                <option value="sign_error">Sign Error</option>
                <option value="misunderstood_question">Misunderstood Question</option>
                <option value="incorrect_method">Incorrect Method</option>
                <option value="forgotten_information">Forgotten Information</option>
                <option value="other">Other</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              {kind === 'flashcard'
                ? 'Front Prompt'
                : kind === 'formula'
                ? 'Formula Name'
                : 'Title / Summary'}
            </label>
            <input
              type="text"
              required={kind !== 'note'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'flashcard'
                  ? 'Question or concept prompt...'
                  : kind === 'formula'
                  ? 'e.g., Kinetic Energy of Rotation'
                  : 'Short clear title...'
              }
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              {kind === 'flashcard'
                ? 'Back Answer'
                : kind === 'formula'
                ? 'LaTeX Equation (e.g., $E_k = \\frac{1}{2}I\\omega^2$)'
                : 'Details / Content'}
            </label>
            <textarea
              rows={3}
              required={kind === 'flashcard' || kind === 'formula'}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write details here..."
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
            />
          </div>

          {(kind === 'mistake' || kind === 'question' || kind === 'formula') && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                {kind === 'mistake'
                  ? 'Correction / Fix (Optional)'
                  : kind === 'formula'
                  ? 'Explanation / Units (Optional)'
                  : 'Solution (Optional)'}
              </label>
              <input
                type="text"
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                placeholder="Optional..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
            >
              <Plus className="w-3.5 h-3.5" />
              Capture
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
