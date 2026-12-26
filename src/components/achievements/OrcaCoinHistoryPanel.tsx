import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Search } from 'lucide-react';
import { OrcaCoinAccountState, OrcaCoinTransactionType } from '../../types/study';
import { OrcaCoinIcon } from './OrcaBadgeArtwork';

interface OrcaCoinHistoryPanelProps {
  account: OrcaCoinAccountState;
}

const SOURCE_LABELS: Record<string, string> = {
  wifey_routine: 'WIFEY Daily Routine',
  achievement_unlock: 'Achievement Unlock',
  store_purchase: 'Rewards Store',
  badge_redemption: 'Badge Redemption',
  mystery_box: 'Mystery Box',
  admin_adjustment: 'Admin Adjustment',
};

export const OrcaCoinHistoryPanel: React.FC<OrcaCoinHistoryPanelProps> = ({ account }) => {
  const [filterType, setFilterType] = useState<'all' | OrcaCoinTransactionType>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return account.transactions.filter((tx) => {
      if (filterType !== 'all' && tx.type !== filterType) return false;
      if (!q) return true;
      return (
        tx.id.toLowerCase().includes(q) ||
        tx.label.toLowerCase().includes(q) ||
        (tx.detail || '').toLowerCase().includes(q) ||
        (SOURCE_LABELS[tx.source] || tx.source).toLowerCase().includes(q)
      );
    });
  }, [account.transactions, filterType, query]);

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="flex flex-col gap-4 rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#F3F6F4]">Complete Coin History</h2>
            <p className="text-xs text-[#98A6A2]">
              Immutable transaction ledger for account{' '}
              <span className="font-mono text-[#D8E2DE]">{account.userId}</span>.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-2xl border border-[#1E2B27] bg-[#000000] px-3.5 py-2 text-xs tabular-nums">
            <OrcaCoinIcon size="sm" />
            <span className="text-[#98A6A2]">Balance:</span>
            <span className="font-extrabold text-[#F5D67B]">
              {account.balance.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl border border-[#22302B] bg-[#080C0B] p-1">
            {(
              [
                { id: 'all', label: `All (${account.transactions.length})` },
                {
                  id: 'earned',
                  label: `Earned (+${account.totalEarned.toLocaleString()})`,
                },
                {
                  id: 'spent',
                  label: `Spent (-${account.totalSpent.toLocaleString()})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterType(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filterType === opt.id
                    ? 'bg-[#B4D580] text-[#000000]'
                    : 'text-[#98A6A2] hover:text-[#F3F6F4]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6F807B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, source, or item..."
              className="w-full rounded-xl border border-[#22302B] bg-[#080C0B] py-2 pl-9 pr-3 text-xs text-[#F3F6F4] placeholder-[#6F807B] focus:border-[#B4D580] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Transaction Table */}
      <div className="overflow-hidden rounded-3xl border border-[#22302B] bg-[#0D1311]">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#D8E2DE]">No matching transactions found.</p>
            <p className="mt-1 text-xs text-[#8C9C97]">
              Complete achievements or WIFEY daily study routines to populate your Coin ledger.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#1D2824] bg-[#080C0B] text-[10px] uppercase tracking-wider text-[#6F807B]">
                  <th className="px-5 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Reward Source / Item</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">Updated Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17211E]">
                {filtered.map((tx) => {
                  const isEarned = tx.type === 'earned';
                  return (
                    <tr key={tx.id} className="hover:bg-[#111816]">
                      <td className="px-5 py-3 font-mono text-[11px] text-[#98A6A2]">
                        {tx.id}
                      </td>
                      <td className="px-4 py-3 text-[#C6D5CF] tabular-nums">
                        {new Date(tx.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            isEarned
                              ? 'bg-[#B4D580]/15 text-[#B4D580]'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {isEarned ? (
                            <ArrowDownLeft className="h-3 w-3" />
                          ) : (
                            <ArrowUpRight className="h-3 w-3" />
                          )}
                          {tx.type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#F3F6F4]">{tx.label}</p>
                        <p className="text-[11px] text-[#8C9C97]">
                          {SOURCE_LABELS[tx.source] || tx.source}
                          {tx.detail ? ` · ${tx.detail}` : ''}
                        </p>
                      </td>
                      <td
                        className={`px-4 py-3 text-right text-sm font-extrabold tabular-nums ${
                          isEarned ? 'text-[#B4D580]' : 'text-amber-300'
                        }`}
                      >
                        {isEarned ? '+' : '-'}
                        {tx.amount.toLocaleString()}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-bold tabular-nums text-[#F5D67B]">
                        {tx.balanceAfter.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
