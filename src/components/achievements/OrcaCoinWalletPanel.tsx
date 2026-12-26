import React, { useMemo } from 'react';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Clock, History, Lock, Sparkles } from 'lucide-react';
import { WIFEY_ROUTINE_COIN_REWARDS } from '../../constants/orcaEconomy';
import { WIFEY_ROUTINES } from '../../constants/wifeyRoutines';
import { OrcaCoinAccountState } from '../../types/study';
import { getLocalDateKey } from '../../utils/localDate';
import { getRoutineRewardKey } from '../../services/orcaEconomy';
import { OrcaCoinIcon } from './OrcaBadgeArtwork';

interface OrcaCoinWalletPanelProps {
  account: OrcaCoinAccountState;
  onOpenHistory: () => void;
  onOpenStore: () => void;
}

const DIFFICULTY_BADGE: Record<'easy' | 'medium' | 'hard' | 'extreme', string> = {
  easy: 'bg-[#16231F] text-[#B4D580]',
  medium: 'bg-[#0B2E33] text-[#CFE8ED]',
  hard: 'bg-amber-500/15 text-amber-300',
  extreme: 'bg-[#D4AF37]/20 text-[#F5D67B]',
};

export const OrcaCoinWalletPanel: React.FC<OrcaCoinWalletPanelProps> = ({
  account,
  onOpenHistory,
  onOpenStore,
}) => {
  const localTodayKey = getLocalDateKey();
  const recentTx = useMemo(() => account.transactions.slice(0, 6), [account.transactions]);

  const sortedRoutines = useMemo(
    () =>
      [...WIFEY_ROUTINES].sort((a, b) => a.durationSeconds - b.durationSeconds),
    []
  );

  return (
    <div className="space-y-6">
      {/* Main Coin Wallet Hero Card */}
      <div className="rounded-3xl border border-[#B4D580]/30 bg-gradient-to-br from-[#0B2E33] via-[#07191B] to-[#000000] p-6 sm:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#000000]/70 p-1 ring-2 ring-[#D4AF37]/60 sm:h-24 sm:w-24">
              <OrcaCoinIcon size="xl" className="h-full w-full" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#B4D580]">
                ORCA Coin Wallet · Virtual Reward Currency
              </p>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="text-4xl font-black tracking-tight tabular-nums text-[#F5D67B] sm:text-5xl">
                  {account.balance.toLocaleString()}
                </span>
                <span className="text-sm font-bold uppercase tracking-wider text-[#B4D580]">
                  ORCA Coins
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#A9B7B2]">
                Account ID: <span className="font-mono text-[#D8E2DE]">{account.userId}</span> · Saved locally in IndexedDB
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenStore}
              className="inline-flex items-center gap-2 rounded-full bg-[#B4D580] px-5 py-2.5 text-xs font-bold text-[#000000] transition-opacity hover:opacity-90"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Open Rewards Store
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-2 rounded-full border border-[#2A3F3A] bg-[#0D1311] px-4 py-2.5 text-xs font-semibold text-[#F3F6F4] hover:border-[#B4D580]"
            >
              <History className="h-3.5 w-3.5 text-[#B4D580]" />
              Full Ledger
            </button>
          </div>
        </div>

        {/* Balance Breakdown Strip */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#1E3330] bg-[#000000]/45 p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#98A6A2]">
              Current Balance
            </span>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#F5D67B]">
              {account.balance.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-[#1E3330] bg-[#000000]/45 p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#98A6A2]">
              Total Coins Earned
            </span>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#B4D580]">
              +{account.totalEarned.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-[#1E3330] bg-[#000000]/45 p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#98A6A2]">
              Total Coins Spent
            </span>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#F3F6F4]">
              -{account.totalSpent.toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {/* Recent Transactions */}
      <section className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#F3F6F4]">Recent Transactions</h2>
            <p className="text-xs text-[#98A6A2]">
              Every coin addition and deduction is recorded with an updated balance.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="text-xs font-semibold text-[#B4D580] hover:underline"
          >
            View all ({account.transactions.length})
          </button>
        </div>

        {recentTx.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-[#2A3B36] bg-[#080C0B] px-4 py-8 text-center">
            <p className="text-sm font-medium text-[#D8E2DE]">No Coin transactions yet.</p>
            <p className="mt-1 text-xs text-[#8C9C97]">
              Complete an achievement milestone or finish a WIFEY daily study routine target to earn your first ORCA Coins.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#1D2824]">
            {recentTx.map((tx) => {
              const isEarned = tx.type === 'earned';
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isEarned
                          ? 'bg-[#B4D580]/15 text-[#B4D580]'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {isEarned ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#F3F6F4]">{tx.label}</p>
                      <p className="truncate text-[11px] text-[#8C9C97]">
                        {tx.detail ? `${tx.detail} · ` : ''}
                        {new Date(tx.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p
                      className={`text-sm font-extrabold ${
                        isEarned ? 'text-[#B4D580]' : 'text-amber-300'
                      }`}
                    >
                      {isEarned ? '+' : '-'}
                      {tx.amount}
                    </p>
                    <p className="text-[10px] text-[#6F807B]">
                      Bal: {tx.balanceAfter.toLocaleString()}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* WIFEY 17 Routine Daily Reward Schedule */}
      <section className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#F3F6F4]">
              WIFEY Daily Routine Coin Rewards (All 17 Routines)
            </h2>
            <p className="mt-0.5 text-xs text-[#98A6A2]">
              Coins are awarded automatically once per local calendar day when your actual active study time completes the routine target. Same routine can earn again on new days.
            </p>
          </div>
          <span className="rounded-full bg-[#0B2E33] px-3 py-1 text-[11px] font-semibold text-[#B4D580]">
            Today: {localTodayKey}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#1D2824] text-[10px] uppercase tracking-wider text-[#6F807B]">
                <th className="py-2.5 pr-3">Routine</th>
                <th className="py-2.5 pr-3">Required Study</th>
                <th className="py-2.5 pr-3">Difficulty</th>
                <th className="py-2.5 pr-3 text-right">Daily Reward</th>
                <th className="py-2.5 pl-3 text-right">Today</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#17211E]">
              {sortedRoutines.map((routine) => {
                const cfg = WIFEY_ROUTINE_COIN_REWARDS[routine.id];
                const key = getRoutineRewardKey(account.userId, routine.id, localTodayKey);
                const claimedToday = Boolean(account.claimedRoutineRewardKeys[key]);
                return (
                  <tr key={routine.id} className="hover:bg-[#111816]">
                    <td className="py-2.5 pr-3 font-medium text-[#F3F6F4]">{routine.title}</td>
                    <td className="py-2.5 pr-3 text-[#98A6A2] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {routine.durationLabel}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          DIFFICULTY_BADGE[cfg?.difficulty || 'easy']
                        }`}
                      >
                        {cfg?.difficulty || 'easy'}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <span className="inline-flex items-center gap-1 font-bold tabular-nums text-[#F5D67B]">
                        <OrcaCoinIcon size="xs" /> {cfg?.coins ?? 0}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {claimedToday ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B4D580]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Earned
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#6F807B]">Available</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Honest Admin Economy Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-[#22302B] bg-[#0D1311] px-4 py-3.5 text-xs text-[#98A6A2]">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#B4D580]" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[#F3F6F4]">Economy Controls &amp; Admin Governance:</span>{' '}
          Reward values, store prices, and Mystery Box pools are centrally configured. Manual balance adjustments, verified badge approvals, and external voucher publishing require an authorized administrator role and are not exposed to standard student accounts in local-only mode.
        </p>
      </div>
    </div>
  );
};
