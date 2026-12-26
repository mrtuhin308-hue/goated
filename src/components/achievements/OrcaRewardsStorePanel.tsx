import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Gift,
  Layers,
  Lock,
  Palette,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Wallpaper,
  X,
} from 'lucide-react';
import {
  MYSTERY_BOX_POOL,
  MYSTERY_BOX_TOTAL_WEIGHT,
  STORE_CATEGORY_META,
  STORE_REWARDS,
  STORE_REWARD_MAP,
  StoreRewardDef,
} from '../../constants/orcaEconomy';
import {
  OrcaCoinAccountState,
  OrcaEquippedCosmetics,
  OrcaMysteryBoxDraw,
  OrcaRewardCategory,
} from '../../types/study';
import { isOwnedItemActive } from '../../services/orcaEconomy';
import { OrcaCoinIcon } from './OrcaBadgeArtwork';

interface OrcaRewardsStorePanelProps {
  account: OrcaCoinAccountState;
  busyItemId: string | null;
  lastMysteryDraw: OrcaMysteryBoxDraw | null;
  onDismissMysteryDraw: () => void;
  onPurchase: (itemId: string) => void;
  onToggleEquip: (slot: keyof OrcaEquippedCosmetics, itemId: string) => void;
}

const RARITY_STYLES: Record<StoreRewardDef['rarity'], string> = {
  common: 'bg-[#17231F] text-[#B4D580]',
  rare: 'bg-[#0B2E33] text-[#9ED6E0]',
  epic: 'bg-[#2C240E] text-[#F5D67B]',
  legendary: 'bg-[#D4AF37]/25 text-[#FFE89C]',
};

function getCategoryIcon(category: OrcaRewardCategory) {
  switch (category) {
    case 'theme':
      return Palette;
    case 'wallpaper':
      return Wallpaper;
    case 'profile':
      return UserCheck;
    case 'widget':
      return Layers;
    case 'environment':
      return Sparkles;
    case 'mystery_box':
      return Gift;
    case 'admin_voucher':
    default:
      return Lock;
  }
}

export const OrcaRewardsStorePanel: React.FC<OrcaRewardsStorePanelProps> = ({
  account,
  busyItemId,
  lastMysteryDraw,
  onDismissMysteryDraw,
  onPurchase,
  onToggleEquip,
}) => {
  const [category, setCategory] = useState<OrcaRewardCategory | 'all'>('all');
  const [showOdds, setShowOdds] = useState(false);

  const nowMs = Date.now();
  const filtered = useMemo(
    () =>
      category === 'all'
        ? STORE_REWARDS
        : STORE_REWARDS.filter((item) => item.category === category),
    [category]
  );

  return (
    <div className="space-y-6">
      {/* Store Header + Live Balance */}
      <div className="flex flex-col gap-4 rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="text-lg font-bold text-[#F3F6F4]">ORCA Rewards Store</h2>
          <p className="mt-1 text-xs text-[#98A6A2]">
            Redeem earned ORCA Coins for cosmetic themes, wallpapers, frames, titles, widgets, study environments, and virtual Mystery Boxes.
          </p>
        </div>
        <div className="inline-flex shrink-0 items-center gap-2.5 self-start rounded-2xl border border-[#D4AF37]/40 bg-[#000000] px-4 py-2.5 sm:self-auto">
          <OrcaCoinIcon size="md" />
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#98A6A2]">
              Available Balance
            </div>
            <div className="text-lg font-extrabold tabular-nums text-[#F5D67B]">
              {account.balance.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#22302B] bg-[#0D1311] p-1.5">
        {STORE_CATEGORY_META.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              category === cat.id
                ? 'bg-[#B4D580] text-[#000000]'
                : 'text-[#98A6A2] hover:bg-[#141D1A] hover:text-[#F3F6F4]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Mystery Box Odds Reveal Card when viewing all or mystery_box */}
      {(category === 'all' || category === 'mystery_box') && (
        <div className="rounded-3xl border border-[#D4AF37]/35 bg-[#0B1210] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Gift className="h-5 w-5 text-[#F5D67B]" />
              <div>
                <h3 className="text-sm font-bold text-[#F3F6F4]">
                  Virtual Mystery Box Transparency
                </h3>
                <p className="text-xs text-[#98A6A2]">
                  Contains one randomly drawn predefined cosmetic reward (virtual Coins only, zero real-money purchase). Duplicate rewards convert into bonus Coins.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowOdds((v) => !v)}
              className="rounded-xl border border-[#2A3B36] bg-[#121917] px-3 py-1.5 text-xs font-semibold text-[#F5D67B] hover:border-[#D4AF37]"
            >
              {showOdds ? 'Hide Pool Odds' : 'View Pool Odds'}
            </button>
          </div>
          {showOdds && (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {MYSTERY_BOX_POOL.map((entry) => {
                const def = STORE_REWARD_MAP[entry.rewardId];
                const chancePct = ((entry.weight / MYSTERY_BOX_TOTAL_WEIGHT) * 100).toFixed(1);
                return (
                  <div
                    key={entry.rewardId}
                    className="flex items-center justify-between rounded-xl border border-[#22302B] bg-[#0D1311] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#F3F6F4]">
                        {def?.name || entry.rewardId}
                      </p>
                      <p className="text-[10px] text-[#8C9C97]">
                        Dup. bonus: +{entry.duplicateBonusCoins} Coins
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-[#B4D580]">
                      {chancePct}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Store Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((item) => {
          const Icon = getCategoryIcon(item.category);
          const owned = account.ownedItems[item.id];
          const isActiveOwned = isOwnedItemActive(owned, nowMs);
          const isExpired = Boolean(owned && !isActiveOwned);
          const canAfford = account.balance >= item.price;
          const isEquipped =
            item.equipSlot && account.equipped[item.equipSlot] === item.id;
          const isBusy = busyItemId === item.id;

          return (
            <div
              key={item.id}
              className={`flex flex-col justify-between rounded-3xl border p-5 transition-colors ${
                isActiveOwned
                  ? 'border-[#B4D580]/55 bg-[#0B2E33]/25'
                  : 'border-[#22302B] bg-[#0D1311] hover:border-[#344A43]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#2A3B36]"
                    style={{ backgroundColor: `${item.accentColor}22` }}
                  >
                    {item.isMysteryBox ? (
                      <OrcaCoinIcon size="md" />
                    ) : (
                      <Icon className="h-5 w-5" style={{ color: item.accentColor === '#0B2E33' ? '#B4D580' : item.accentColor }} />
                    )}
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${RARITY_STYLES[item.rarity]}`}
                    >
                      {item.rarity}
                    </span>
                    {isActiveOwned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#B4D580] px-2 py-0.5 text-[10px] font-bold text-[#000000]">
                        <CheckCircle2 className="h-3 w-3" /> Owned
                      </span>
                    )}
                    {isExpired && (
                      <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-300">
                        Expired
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="mt-4 text-base font-bold text-[#F3F6F4]">{item.name}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#98A6A2]">
                  {item.description}
                </p>

                <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#8C9C97]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {item.adminManagedPlaceholder
                      ? 'Admin-configured only'
                      : item.durationDays
                        ? `Valid for ${item.durationDays} days`
                        : item.isMysteryBox
                          ? 'Repeatable random draw'
                          : 'Permanent unlock'}
                  </span>
                </div>

                {owned?.expiresAt && (
                  <p
                    className={`mt-2 text-[11px] font-medium ${
                      isActiveOwned ? 'text-[#B4D580]' : 'text-red-300'
                    }`}
                  >
                    {isActiveOwned ? 'Expires: ' : 'Expired on: '}
                    {new Date(owned.expiresAt).toLocaleDateString()}
                  </p>
                )}
              </div>

              <div className="mt-5 space-y-2.5 border-t border-[#1D2824] pt-4">
                {item.adminManagedPlaceholder ? (
                  <div className="flex items-center gap-2 rounded-2xl border border-[#22302B] bg-[#080C0B] px-3 py-2.5 text-[11px] text-[#8C9C97]">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-[#B4D580]" />
                    <span>No vouchers currently published by an administrator.</span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-sm font-black tabular-nums text-[#F5D67B]">
                        <OrcaCoinIcon size="sm" />
                        {item.price.toLocaleString()} Coins
                      </span>
                      {!canAfford && (!isActiveOwned || item.repeatable) && (
                        <span className="text-[11px] font-semibold text-red-300">
                          Need {(item.price - account.balance).toLocaleString()} more
                        </span>
                      )}
                    </div>

                    <div className="flex gap-2">
                      {item.equipSlot && isActiveOwned && (
                        <button
                          type="button"
                          onClick={() => onToggleEquip(item.equipSlot!, item.id)}
                          className={`flex-1 rounded-2xl px-3 py-2.5 text-xs font-bold transition-colors ${
                            isEquipped
                              ? 'border border-[#B4D580] bg-[#B4D580]/15 text-[#B4D580]'
                              : 'bg-[#0B2E33] text-[#F3F6F4] hover:bg-[#114249]'
                          }`}
                        >
                          {isEquipped ? 'Equipped' : 'Equip'}
                        </button>
                      )}

                      {(!isActiveOwned || item.repeatable) && (
                        <button
                          type="button"
                          disabled={!canAfford || isBusy}
                          onClick={() => onPurchase(item.id)}
                          className={`flex-1 rounded-2xl px-3 py-2.5 text-xs font-bold transition-opacity ${
                            canAfford && !isBusy
                              ? 'bg-[#B4D580] text-[#000000] hover:opacity-90'
                              : 'cursor-not-allowed bg-[#18221F] text-[#6F807B]'
                          }`}
                        >
                          {isBusy
                            ? 'Processing...'
                            : item.isMysteryBox
                              ? 'Open Mystery Box'
                              : isActiveOwned && item.repeatable
                                ? `Extend (+${item.durationDays}d)`
                                : 'Redeem Now'}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Mystery Box Result Reveal Modal */}
      {lastMysteryDraw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="relative w-full max-w-md rounded-3xl border border-[#D4AF37]/60 bg-[#0D1311] p-6 text-center shadow-2xl">
            <button
              type="button"
              onClick={onDismissMysteryDraw}
              aria-label="Close reveal"
              className="absolute right-4 top-4 rounded-xl p-1.5 text-[#98A6A2] hover:bg-[#1A2421] hover:text-[#F3F6F4]"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#000000] ring-2 ring-[#D4AF37]">
              <OrcaCoinIcon size="lg" />
            </div>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-widest text-[#F5D67B]">
              Mystery Box Opened · {lastMysteryDraw.wonRarity.toUpperCase()}
            </p>
            <h3 className="mt-1 text-xl font-extrabold text-[#F3F6F4]">
              {lastMysteryDraw.wonRewardName}
            </h3>
            {lastMysteryDraw.duplicateBonusCoins > 0 ? (
              <p className="mt-2 text-sm text-[#B4D580]">
                Already owned! Converted into{' '}
                <span className="font-bold">+{lastMysteryDraw.duplicateBonusCoins} ORCA Coins</span>.
              </p>
            ) : (
              <p className="mt-2 text-sm text-[#B4D580]">
                Permanently unlocked in your Rewards Store inventory!
              </p>
            )}
            <button
              type="button"
              onClick={onDismissMysteryDraw}
              className="mt-6 w-full rounded-2xl bg-[#B4D580] px-4 py-2.5 text-sm font-bold text-[#000000]"
            >
              Awesome
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
