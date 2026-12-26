import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';

export const ConfirmModal: React.FC = () => {
  const { confirmDialog, closeConfirm } = useStudy();
  const [busy, setBusy] = useState(false);

  if (!confirmDialog) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await confirmDialog.onConfirm();
      closeConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`p-2 rounded-lg shrink-0 ${
                confirmDialog.destructive
                  ? 'bg-rose-500/10 text-rose-500'
                  : 'bg-[#22C55E]/10 text-[#22C55E]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]"
              >
                {confirmDialog.title}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                {confirmDialog.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeConfirm}
            aria-label="Close confirmation dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={closeConfirm}
            disabled={busy}
            className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#101B2A] transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className={`px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors whitespace-nowrap ${
              confirmDialog.destructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] font-semibold'
            }`}
          >
            {busy ? 'Processing...' : confirmDialog.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
