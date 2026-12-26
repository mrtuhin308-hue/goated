import React, { useMemo, useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import {
  EXCLUSIVE_BADGES,
  ExclusiveBadgeTrack,
} from '../../constants/orcaEconomy';
import { OrcaCoinAccountState, OrcaEquippedCosmetics } from '../../types/study';
import { OrcaBadgeEmblem, OrcaCoinIcon } from './OrcaBadgeArtwork';

interface OrcaBadgesGalleryPanelProps {
  account: OrcaCoinAccountState;
  busyBadgeId: string | null;
  onRedeemBadge: (badgeId: string) => void;
  onToggleEquip: (slot: keyof OrcaEquippedCosmetics, itemId: string) => void;
}

const TRACK_TABS: Array<{ id: ExclusiveBadgeTrack | 'all'; label: string }> = [
  { id: 'all', label: 'All Tracks' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'medical', label: 'Medical' },
  { id: 'university', label: 'University & Admission' },
];

export const OrcaBadgesGalleryPanel: React.FC<OrcaBadgesGalleryPanelProps> = ({
  account,
  busyBadgeId,
  onRedeemBadge,
  onToggleEquip,
}) => {
  const [track, setTrack] = useState<ExclusiveBadgeTrack | 'all'>('all');

  const redeemable = useMemo(
    () =>
      EXCLUSIVE_BADGES.filter(
        (b) => b.acquisition === 'redeemable' && (track === 'all' || b.track === track)
      ),
    [track]
  );

  const verifiedOnly = useMemo(
    () =>
      EXCLUSIVE_BADGES.filter(
        (b) => b.acquisition === 'verified' && (track === 'all' || b.track === track)
      ),
    [track]
  );

  return (
    <div className="space-y-7">
      {/* Header + Track Filters */}
      <div className="flex flex-col gap-4 rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="text-lg font-bold text-[#F3F6F4]">Exclusive Badges &amp; Titles</h2>
          <p className="mt-1 text-xs text-[#98A6A2]">
            Aspirational identities may be redeemed with ORCA Coins. Actual admission achievements require official Admin verification and can never be purchased.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TRACK_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTrack(t.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                track === t.id
                  ? 'bg-[#B4D580] text-[#000000]'
                  : 'border border-[#22302B] bg-[#121917] text-[#98A6A2] hover:text-[#F3F6F4]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Section A: Redeemable Aspirational Badges */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#F3F6F4]">
              Redeemable Aspirational Badges
            </h3>
            <p className="text-xs text-[#98A6A2]">
              Motivational identities representing your study goal — NOT verified admission claims.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2E33] px-3 py-1 text-[11px] font-semibold text-[#B4D580]">
            <OrcaCoinIcon size="xs" /> Balance: {account.balance.toLocaleString()}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {redeemable.map((badge) => {
            const owned = account.ownedBadges[badge.id];
            const isEquipped = account.equipped.activeBadgeId === badge.id;
            const canAfford = badge.coinPrice !== null && account.balance >= badge.coinPrice;
            const isBusy = busyBadgeId === badge.id;

            return (
              <div
                key={badge.id}
                className={`flex flex-col justify-between rounded-3xl border p-5 transition-colors ${
                  owned
                    ? 'border-[#B4D580]/60 bg-[#0B2E33]/30'
                    : 'border-[#22302B] bg-[#0D1311] hover:border-[#394F48]'
                }`}
              >
                <div className="flex items-start gap-4">
                  <OrcaBadgeEmblem
                    visualStyle={badge.visualStyle}
                    track={badge.track}
                    owned={Boolean(owned)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#16201D] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#B4D580]">
                        Aspirational
                      </span>
                      {owned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#B4D580] px-2 py-0.5 text-[10px] font-bold text-[#000000]">
                          <CheckCircle2 className="h-3 w-3" /> Owned
                        </span>
                      )}
                    </div>
                    <h4 className="mt-2 text-base font-extrabold text-[#F3F6F4]">
                      {badge.title}
                    </h4>
                    <p className="text-[11px] font-medium text-[#B4D580]">{badge.subtitle}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#98A6A2]">
                      {badge.description}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#1D2824] pt-4">
                  {owned ? (
                    <>
                      <span className="text-[11px] text-[#98A6A2]">
                        Redeemed {new Date(owned.acquiredAt).toLocaleDateString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleEquip('activeBadgeId', badge.id)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                          isEquipped
                            ? 'border border-[#B4D580] bg-[#B4D580]/15 text-[#B4D580]'
                            : 'bg-[#B4D580] text-[#000000]'
                        }`}
                      >
                        {isEquipped ? 'Active Emblem' : 'Display Emblem'}
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-sm font-black tabular-nums text-[#F5D67B]">
                        <OrcaCoinIcon size="sm" />
                        {badge.coinPrice?.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        disabled={!canAfford || isBusy}
                        onClick={() => onRedeemBadge(badge.id)}
                        className={`rounded-xl px-4 py-2 text-xs font-bold transition-opacity ${
                          canAfford && !isBusy
                            ? 'bg-[#B4D580] text-[#000000] hover:opacity-90'
                            : 'cursor-not-allowed bg-[#18221F] text-[#6F807B]'
                        }`}
                      >
                        {isBusy ? 'Redeeming...' : canAfford ? 'Redeem Badge' : 'Need More Coins'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section B: Verified Achievement Badges (Admin Only — Never Purchasable) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[#F5D67B]">
              <ShieldCheck className="h-5 w-5" />
              Verified Achievement Badges (Admin Approval Only)
            </h3>
            <p className="text-xs text-[#98A6A2]">
              Real university admission honors can never be bought with ORCA Coins or unlocked automatically by study hours.
            </p>
          </div>
          <span className="rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-1 text-[11px] font-semibold text-[#F5D67B]">
            Non-Purchasable
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {verifiedOnly.map((badge) => {
            const owned = account.ownedBadges[badge.id];
            const isVerified = owned?.acquisitionType === 'verified';
            const isEquipped = account.equipped.activeBadgeId === badge.id;

            return (
              <div
                key={badge.id}
                className={`flex flex-col justify-between rounded-3xl border p-5 ${
                  isVerified
                    ? 'border-[#D4AF37]/70 bg-[#231D0B]/50'
                    : 'border-[#2B2618] bg-[#0B0B0A]'
                }`}
              >
                <div className="flex items-start gap-4">
                  <OrcaBadgeEmblem
                    visualStyle={badge.visualStyle}
                    track={badge.track}
                    owned={Boolean(isVerified)}
                    verified={Boolean(isVerified)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#F5D67B]">
                        <Lock className="h-2.5 w-2.5" />
                        {isVerified ? 'Admin Verified' : 'Verification Required'}
                      </span>
                    </div>
                    <h4 className="mt-2 text-base font-extrabold text-[#F3F6F4]">
                      {badge.title}
                    </h4>
                    <p className="text-[11px] font-medium text-[#D4AF37]">{badge.subtitle}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#98A6A2]">
                      {badge.description}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#1D1B15] pt-3.5 text-[11px]">
                  {isVerified ? (
                    <>
                      <span className="text-[#F5D67B]">
                        Verified {new Date(owned.acquiredAt).toLocaleDateString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleEquip('activeBadgeId', badge.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                          isEquipped
                            ? 'border border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5D67B]'
                            : 'bg-[#D4AF37] text-[#000000]'
                        }`}
                      >
                        {isEquipped ? 'Active Emblem' : 'Display'}
                      </button>
                    </>
                  ) : (
                    <span className="flex items-center gap-1.5 text-[#8C8A7E]">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
                      Locked — Official Admin approval required
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
