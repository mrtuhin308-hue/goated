import {
  DEFAULT_ORCA_USER_ID,
  EXCLUSIVE_BADGE_MAP,
  MYSTERY_BOX_POOL,
  MYSTERY_BOX_TOTAL_WEIGHT,
  STORE_REWARD_MAP,
  WIFEY_ROUTINE_COIN_REWARDS,
  getAchievementCoinReward,
} from '../constants/orcaEconomy';
import { WIFEY_ROUTINE_MAP } from '../constants/wifeyRoutines';
import {
  OrcaCoinAccountState,
  OrcaCoinTransaction,
  OrcaEconomyState,
  OrcaEquippedCosmetics,
  OrcaMysteryBoxDraw,
  OrcaOwnedItem,
} from '../types/study';
import { AchievementItem } from '../utils/analytics';
import { loadOrcaEconomyState, mutateOrcaEconomyAtomic } from './storage';

const DAY_MS = 24 * 60 * 60 * 1000;

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export function createInitialEquipped(): OrcaEquippedCosmetics {
  return {
    themeId: null,
    wallpaperId: null,
    profileFrameId: null,
    titleId: null,
    widgetStyleId: null,
    environmentId: null,
    activeBadgeId: null,
  };
}

export function createEmptyAccount(
  userId: string = DEFAULT_ORCA_USER_ID,
  nowIso: string = new Date().toISOString()
): OrcaCoinAccountState {
  return {
    userId,
    balance: 0,
    totalEarned: 0,
    totalSpent: 0,
    transactions: [],
    claimedRoutineRewardKeys: {},
    claimedAchievementRewardKeys: {},
    ownedItems: {},
    ownedBadges: {},
    verificationHistory: [],
    mysteryBoxHistory: [],
    equipped: createInitialEquipped(),
    updatedAt: nowIso,
  };
}

function normalizeAccount(
  raw: Partial<OrcaCoinAccountState> | undefined,
  userId: string
): OrcaCoinAccountState {
  const base = createEmptyAccount(userId);
  if (!raw) return base;
  const transactions = Array.isArray(raw.transactions) ? raw.transactions : [];
  // Recompute sanitized non-negative balance invariants defensively
  const balance = Math.max(0, Math.floor(Number(raw.balance) || 0));
  const totalEarned = Math.max(0, Math.floor(Number(raw.totalEarned) || 0));
  const totalSpent = Math.max(0, Math.floor(Number(raw.totalSpent) || 0));

  return {
    ...base,
    ...raw,
    userId,
    balance,
    totalEarned,
    totalSpent,
    transactions,
    claimedRoutineRewardKeys:
      raw.claimedRoutineRewardKeys && typeof raw.claimedRoutineRewardKeys === 'object'
        ? raw.claimedRoutineRewardKeys
        : {},
    claimedAchievementRewardKeys:
      raw.claimedAchievementRewardKeys && typeof raw.claimedAchievementRewardKeys === 'object'
        ? raw.claimedAchievementRewardKeys
        : {},
    ownedItems: raw.ownedItems && typeof raw.ownedItems === 'object' ? raw.ownedItems : {},
    ownedBadges: raw.ownedBadges && typeof raw.ownedBadges === 'object' ? raw.ownedBadges : {},
    verificationHistory: Array.isArray(raw.verificationHistory) ? raw.verificationHistory : [],
    mysteryBoxHistory: Array.isArray(raw.mysteryBoxHistory) ? raw.mysteryBoxHistory : [],
    equipped: {
      ...createInitialEquipped(),
      ...(raw.equipped || {}),
    },
  };
}

export function getAccountFromState(
  state: OrcaEconomyState,
  userId?: string
): OrcaCoinAccountState {
  const resolvedId = (userId || state.activeUserId || DEFAULT_ORCA_USER_ID).trim() || DEFAULT_ORCA_USER_ID;
  return normalizeAccount(state.accounts[resolvedId], resolvedId);
}

export async function loadActiveOrcaAccount(userId?: string): Promise<OrcaCoinAccountState> {
  const state = await loadOrcaEconomyState();
  return getAccountFromState(state, userId);
}

export function isOwnedItemActive(
  owned: OrcaOwnedItem | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!owned) return false;
  if (!owned.expiresAt) return true;
  const exp = Date.parse(owned.expiresAt);
  if (!Number.isFinite(exp)) return true;
  return exp > nowMs;
}

export function getRoutineRewardKey(userId: string, routineId: string, localDateKey: string): string {
  return `wifey:${userId}:${routineId}:${localDateKey}`;
}

export function getAchievementRewardKey(userId: string, achievementId: string): string {
  return `achievement:${userId}:${achievementId}`;
}

export interface EconomyOpResult<T = undefined> {
  ok: boolean;
  error?: string;
  alreadyClaimed?: boolean;
  account: OrcaCoinAccountState;
  data?: T;
}

/**
 * Awards ORCA Coins for a genuine daily completion of a WIFEY Study Routine.
 * Enforces:
 * 1. Routine exists in the official 17 WIFEY routines catalog.
 * 2. Actual active studiedSeconds >= routine.durationSeconds.
 * 3. Unique key: wifey:${userId}:${routineId}:${localDateKey} (repeatable across different days, never twice same day).
 */
export async function awardWifeyRoutineReward(params: {
  userId?: string;
  routineId: string;
  localDateKey: string;
  studiedSeconds: number;
}): Promise<EconomyOpResult<{ awardedCoins: number; routineTitle: string }>> {
  const routine = WIFEY_ROUTINE_MAP[params.routineId];
  const rewardCfg = WIFEY_ROUTINE_COIN_REWARDS[params.routineId];
  if (!routine || !rewardCfg) {
    const account = await loadActiveOrcaAccount(params.userId);
    return { ok: false, error: 'Unknown WIFEY routine.', account };
  }

  // Strict completion validation against the actual required routine duration
  if (Math.floor(params.studiedSeconds) < routine.durationSeconds) {
    const account = await loadActiveOrcaAccount(params.userId);
    return {
      ok: false,
      error: 'Required active study duration has not been completed yet.',
      account,
    };
  }

  return mutateOrcaEconomyAtomic<EconomyOpResult<{ awardedCoins: number; routineTitle: string }>>((current) => {
    const userId = (params.userId || current.activeUserId || DEFAULT_ORCA_USER_ID).trim() || DEFAULT_ORCA_USER_ID;
    const account = getAccountFromState(current, userId);
    const rewardKey = getRoutineRewardKey(userId, routine.id, params.localDateKey);

    // Duplicate prevention: check both key map and ledger
    if (
      account.claimedRoutineRewardKeys[rewardKey] ||
      account.transactions.some((tx) => tx.rewardKey === rewardKey)
    ) {
      return {
        nextState: current,
        changed: false,
        result: { ok: false, alreadyClaimed: true, account },
      };
    }

    const amount = Math.max(0, Math.floor(rewardCfg.coins));
    if (amount <= 0) {
      return {
        nextState: current,
        changed: false,
        result: { ok: false, error: 'No coin reward configured for this routine.', account },
      };
    }

    const nowIso = new Date().toISOString();
    const nextBalance = account.balance + amount;
    const tx: OrcaCoinTransaction = {
      id: makeId('ORC'),
      userId,
      type: 'earned',
      source: 'wifey_routine',
      rewardKey,
      label: `WIFEY Completed: ${routine.title}`,
      detail: `${routine.durationLabel} (${rewardCfg.difficulty}) · ${params.localDateKey}`,
      amount,
      balanceAfter: nextBalance,
      createdAt: nowIso,
    };

    const nextAccount: OrcaCoinAccountState = {
      ...account,
      balance: nextBalance,
      totalEarned: account.totalEarned + amount,
      transactions: [tx, ...account.transactions],
      claimedRoutineRewardKeys: {
        ...account.claimedRoutineRewardKeys,
        [rewardKey]: nowIso,
      },
      updatedAt: nowIso,
    };

    return {
      changed: true,
      nextState: {
        ...current,
        accounts: { ...current.accounts, [userId]: nextAccount },
        updatedAt: nowIso,
      },
      result: {
        ok: true,
        account: nextAccount,
        data: { awardedCoins: amount, routineTitle: routine.title },
      },
    };
  });
}

/**
 * Awards one-time ORCA Coin rewards for genuinely unlocked achievements.
 * Never duplicates across page refreshes, logouts, or re-opens.
 */
export async function syncAchievementCoinRewards(params: {
  userId?: string;
  achievements: AchievementItem[];
}): Promise<{
  account: OrcaCoinAccountState;
  newlyAwarded: Array<{ achievementId: string; title: string; coins: number }>;
}> {
  return mutateOrcaEconomyAtomic((current) => {
    const userId = (params.userId || current.activeUserId || DEFAULT_ORCA_USER_ID).trim() || DEFAULT_ORCA_USER_ID;
    const account = getAccountFromState(current, userId);

    const existingTxKeys = new Set(
      account.transactions.map((tx) => tx.rewardKey).filter((k): k is string => Boolean(k))
    );

    const newlyAwarded: Array<{ achievementId: string; title: string; coins: number }> = [];
    const newTransactions: OrcaCoinTransaction[] = [];
    const nextClaimed = { ...account.claimedAchievementRewardKeys };
    let runningBalance = account.balance;
    let addedEarned = 0;
    const nowIso = new Date().toISOString();

    for (const ach of params.achievements) {
      if (!ach.unlocked) continue;
      const rewardKey = getAchievementRewardKey(userId, ach.id);
      if (nextClaimed[rewardKey] || existingTxKeys.has(rewardKey)) continue;

      const coins = Math.max(0, Math.floor(getAchievementCoinReward(ach.id, ach.badgeTier)));
      if (coins <= 0) continue;

      runningBalance += coins;
      addedEarned += coins;
      nextClaimed[rewardKey] = nowIso;
      existingTxKeys.add(rewardKey);

      newTransactions.push({
        id: makeId('ORC'),
        userId,
        type: 'earned',
        source: 'achievement_unlock',
        rewardKey,
        label: `Achievement Unlocked: ${ach.title}`,
        detail: `${ach.badgeTier.toUpperCase()} tier milestone`,
        amount: coins,
        balanceAfter: runningBalance,
        createdAt: nowIso,
      });

      newlyAwarded.push({ achievementId: ach.id, title: ach.title, coins });
    }

    if (newTransactions.length === 0) {
      return {
        nextState: current,
        changed: false,
        result: { account, newlyAwarded: [] },
      };
    }

    const nextAccount: OrcaCoinAccountState = {
      ...account,
      balance: runningBalance,
      totalEarned: account.totalEarned + addedEarned,
      transactions: [...newTransactions.reverse(), ...account.transactions],
      claimedAchievementRewardKeys: nextClaimed,
      updatedAt: nowIso,
    };

    return {
      changed: true,
      nextState: {
        ...current,
        accounts: { ...current.accounts, [userId]: nextAccount },
        updatedAt: nowIso,
      },
      result: { account: nextAccount, newlyAwarded },
    };
  });
}

function drawMysteryPoolEntry() {
  let roll = Math.random() * MYSTERY_BOX_TOTAL_WEIGHT;
  for (const entry of MYSTERY_BOX_POOL) {
    roll -= entry.weight;
    if (roll <= 0) return entry;
  }
  return MYSTERY_BOX_POOL[0];
}

/**
 * Purchases an eligible Rewards Store item atomically.
 * Validates balance, blocks permanent duplicate ownership, supports temporary durations,
 * and handles virtual-Coin-only Mystery Reward Box draws.
 */
export async function purchaseStoreReward(params: {
  userId?: string;
  itemId: string;
}): Promise<EconomyOpResult<{ itemName: string; mysteryDraw?: OrcaMysteryBoxDraw }>> {
  const item = STORE_REWARD_MAP[params.itemId];
  if (!item || item.adminManagedPlaceholder) {
    const account = await loadActiveOrcaAccount(params.userId);
    return {
      ok: false,
      error: item?.adminManagedPlaceholder
        ? 'Admin-managed vouchers are not currently configured.'
        : 'Reward item not found.',
      account,
    };
  }

  return mutateOrcaEconomyAtomic<EconomyOpResult<{ itemName: string; mysteryDraw?: OrcaMysteryBoxDraw }>>((current) => {
    const userId = (params.userId || current.activeUserId || DEFAULT_ORCA_USER_ID).trim() || DEFAULT_ORCA_USER_ID;
    const account = getAccountFromState(current, userId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const price = Math.max(0, Math.floor(item.price));

    const existingOwned = account.ownedItems[item.id];
    const currentlyOwnedActive = isOwnedItemActive(existingOwned, nowMs);

    if (!item.repeatable && currentlyOwnedActive) {
      return {
        nextState: current,
        changed: false,
        result: { ok: false, error: 'You already own this permanent reward.', account },
      };
    }

    if (account.balance < price) {
      return {
        nextState: current,
        changed: false,
        result: {
          ok: false,
          error: `Insufficient ORCA Coins. Need ${price} coins, current balance is ${account.balance}.`,
          account,
        },
      };
    }

    let nextBalance = account.balance - price;
    let nextEarned = account.totalEarned;
    const nextTransactions: OrcaCoinTransaction[] = [];

    const purchaseTx: OrcaCoinTransaction = {
      id: makeId('ORC'),
      userId,
      type: 'spent',
      source: item.isMysteryBox ? 'mystery_box' : 'store_purchase',
      label: item.isMysteryBox ? `Opened ${item.name}` : `Purchased: ${item.name}`,
      detail: item.durationDays
        ? `Temporary unlock (${item.durationDays} days)`
        : item.isMysteryBox
          ? 'Random predefined cosmetic pool (virtual Coins only)'
          : 'Permanent unlock',
      amount: price,
      balanceAfter: nextBalance,
      createdAt: nowIso,
    };
    nextTransactions.push(purchaseTx);

    const nextOwnedItems = { ...account.ownedItems };
    let nextMysteryHistory = account.mysteryBoxHistory;
    let mysteryDraw: OrcaMysteryBoxDraw | undefined;

    if (item.isMysteryBox) {
      const won = drawMysteryPoolEntry();
      const wonDef = STORE_REWARD_MAP[won.rewardId];
      const alreadyHasWon = isOwnedItemActive(nextOwnedItems[won.rewardId], nowMs);
      let duplicateBonusCoins = 0;

      if (alreadyHasWon) {
        duplicateBonusCoins = won.duplicateBonusCoins;
        nextBalance += duplicateBonusCoins;
        nextEarned += duplicateBonusCoins;
        nextTransactions.unshift({
          id: makeId('ORC'),
          userId,
          type: 'earned',
          source: 'mystery_box',
          label: `Mystery Box Duplicate Bonus`,
          detail: `Already owned "${wonDef?.name || won.rewardId}"`,
          amount: duplicateBonusCoins,
          balanceAfter: nextBalance,
          createdAt: nowIso,
        });
      } else if (wonDef) {
        nextOwnedItems[won.rewardId] = {
          itemId: won.rewardId,
          purchasedAt: nowIso,
          expiresAt: wonDef.durationDays ? new Date(nowMs + wonDef.durationDays * DAY_MS).toISOString() : null,
          source: 'mystery_box',
          purchaseCount: 1,
        };
      }

      mysteryDraw = {
        id: makeId('BOX'),
        boxItemId: item.id,
        wonRewardId: won.rewardId,
        wonRewardName: wonDef?.name || won.rewardId,
        wonRarity: won.rarity,
        duplicateBonusCoins,
        openedAt: nowIso,
      };
      nextMysteryHistory = [mysteryDraw, ...account.mysteryBoxHistory];
    } else {
      // Extend temporary duration from max(now, currentExpiry) if still active
      const baseMs =
        item.durationDays && existingOwned?.expiresAt && Date.parse(existingOwned.expiresAt) > nowMs
          ? Date.parse(existingOwned.expiresAt)
          : nowMs;

      nextOwnedItems[item.id] = {
        itemId: item.id,
        purchasedAt: nowIso,
        expiresAt: item.durationDays ? new Date(baseMs + item.durationDays * DAY_MS).toISOString() : null,
        source: 'store',
        purchaseCount: (existingOwned?.purchaseCount || 0) + 1,
      };
    }

    const nextAccount: OrcaCoinAccountState = {
      ...account,
      balance: nextBalance,
      totalEarned: nextEarned,
      totalSpent: account.totalSpent + price,
      transactions: [...nextTransactions, ...account.transactions],
      ownedItems: nextOwnedItems,
      mysteryBoxHistory: nextMysteryHistory,
      updatedAt: nowIso,
    };

    return {
      changed: true,
      nextState: {
        ...current,
        accounts: { ...current.accounts, [userId]: nextAccount },
        updatedAt: nowIso,
      },
      result: {
        ok: true,
        account: nextAccount,
        data: { itemName: item.name, mysteryDraw },
      },
    };
  });
}

/**
 * Redeems an aspirational badge using ORCA Coins.
 * Strictly BLOCKS any badge marked acquisition === 'verified' (requires Admin approval).
 */
export async function redeemAspirationalBadge(params: {
  userId?: string;
  badgeId: string;
}): Promise<EconomyOpResult<{ badgeTitle: string }>> {
  const badge = EXCLUSIVE_BADGE_MAP[params.badgeId];
  if (!badge) {
    const account = await loadActiveOrcaAccount(params.userId);
    return { ok: false, error: 'Badge not found.', account };
  }

  if (badge.acquisition !== 'redeemable' || badge.coinPrice === null) {
    const account = await loadActiveOrcaAccount(params.userId);
    return {
      ok: false,
      error: 'Verified achievement badges cannot be purchased with Coins. Official Admin verification is required.',
      account,
    };
  }

  return mutateOrcaEconomyAtomic<EconomyOpResult<{ badgeTitle: string }>>((current) => {
    const userId = (params.userId || current.activeUserId || DEFAULT_ORCA_USER_ID).trim() || DEFAULT_ORCA_USER_ID;
    const account = getAccountFromState(current, userId);

    if (account.ownedBadges[badge.id]) {
      return {
        nextState: current,
        changed: false,
        result: { ok: false, error: 'You already own this aspirational badge.', account },
      };
    }

    const price = Math.max(0, Math.floor(badge.coinPrice!));
    if (account.balance < price) {
      return {
        nextState: current,
        changed: false,
        result: {
          ok: false,
          error: `Insufficient ORCA Coins. Need ${price} coins, current balance is ${account.balance}.`,
          account,
        },
      };
    }

    const nowIso = new Date().toISOString();
    const nextBalance = account.balance - price;
    const tx: OrcaCoinTransaction = {
      id: makeId('ORC'),
      userId,
      type: 'spent',
      source: 'badge_redemption',
      rewardKey: `badge:${userId}:${badge.id}`,
      label: `Badge Redeemed: ${badge.title}`,
      detail: 'Aspirational badge (permanent ownership)',
      amount: price,
      balanceAfter: nextBalance,
      createdAt: nowIso,
    };

    const nextAccount: OrcaCoinAccountState = {
      ...account,
      balance: nextBalance,
      totalSpent: account.totalSpent + price,
      transactions: [tx, ...account.transactions],
      ownedBadges: {
        ...account.ownedBadges,
        [badge.id]: {
          badgeId: badge.id,
          acquisitionType: 'redeemed',
          acquiredAt: nowIso,
        },
      },
      updatedAt: nowIso,
    };

    return {
      changed: true,
      nextState: {
        ...current,
        accounts: { ...current.accounts, [userId]: nextAccount },
        updatedAt: nowIso,
      },
      result: { ok: true, account: nextAccount, data: { badgeTitle: badge.title } },
    };
  });
}

/**
 * Equips or unequips an owned cosmetic reward item or owned badge.
 */
export async function toggleEquipCosmetic(params: {
  userId?: string;
  slot: keyof OrcaEquippedCosmetics;
  itemId: string;
}): Promise<EconomyOpResult> {
  return mutateOrcaEconomyAtomic<EconomyOpResult>((current) => {
    const userId = (params.userId || current.activeUserId || DEFAULT_ORCA_USER_ID).trim() || DEFAULT_ORCA_USER_ID;
    const account = getAccountFromState(current, userId);

    if (params.slot === 'activeBadgeId') {
      if (!account.ownedBadges[params.itemId]) {
        return {
          nextState: current,
          changed: false,
          result: { ok: false, error: 'You do not own this badge yet.', account },
        };
      }
    } else {
      if (!isOwnedItemActive(account.ownedItems[params.itemId])) {
        return {
          nextState: current,
          changed: false,
          result: { ok: false, error: 'This cosmetic item is not currently active or owned.', account },
        };
      }
    }

    const nextValue = account.equipped[params.slot] === params.itemId ? null : params.itemId;
    const nowIso = new Date().toISOString();
    const nextAccount: OrcaCoinAccountState = {
      ...account,
      equipped: {
        ...account.equipped,
        [params.slot]: nextValue,
      },
      updatedAt: nowIso,
    };

    return {
      changed: true,
      nextState: {
        ...current,
        accounts: { ...current.accounts, [userId]: nextAccount },
        updatedAt: nowIso,
      },
      result: { ok: true, account: nextAccount },
    };
  });
}
