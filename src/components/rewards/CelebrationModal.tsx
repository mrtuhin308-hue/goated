import React, { useEffect } from 'react';
import { Award, Sparkles, TreeDeciduous, X } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';

export const CelebrationModal: React.FC = () => {
  const { activeCelebration, dismissCelebration } = useStudy();

  useEffect(() => {
    if (!activeCelebration) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissCelebration();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCelebration, dismissCelebration]);

  if (!activeCelebration) return null;

  const isFlourish = activeCelebration.kind === 'flourish_stage';

  const Icon = isFlourish ? TreeDeciduous : Award;
  const kindLabel = activeCelebration.badgeLabel || (isFlourish ? 'FLOURISH Stage Unlocked' : 'Academic Milestone Unlocked');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      onClick={dismissCelebration}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl border border-[#22C55E]/40 bg-white dark:bg-[#101B2A] p-6 sm:p-7 shadow-2xl overflow-hidden"
      >
        {/* Subtle ambient crest backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-[#22C55E]/15 blur-3xl"
        />

        <button
          type="button"
          onClick={dismissCelebration}
          aria-label="Dismiss celebration"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-[#F1F5F9] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative text-center space-y-4">
          <div className="mx-auto w-16 h-16 rounded-2xl border border-[#22C55E]/40 bg-[#22C55E]/15 flex items-center justify-center text-[#22C55E] motion-safe:animate-pulse">
            <Icon className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#22C55E]">
              <Sparkles className="w-3.5 h-3.5" />
              {kindLabel}
            </p>
            <h2
              id="celebration-modal-title"
              className="text-xl font-bold text-slate-900 dark:text-[#F1F5F9]"
            >
              {activeCelebration.title}
            </h2>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {activeCelebration.subtitle}
            </p>
            {activeCelebration.description && (
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed pt-1">
                {activeCelebration.description}
              </p>
            )}
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={dismissCelebration}
              className="w-full py-2.5 px-5 rounded-xl text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] transition-colors"
            >
              Continue Studying
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
