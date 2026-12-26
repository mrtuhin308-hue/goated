import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Flame,
  History,
  Layers,
  RotateCw,
  Shield,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  TreeDeciduous,
  Wallet,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import {
  AchievementCategory,
  OrcaCoinAccountState,
  OrcaEquippedCosmetics,
  OrcaMysteryBoxDraw,
} from '../../types/study';
import {
  EXCLUSIVE_BADGE_MAP,
  STORE_REWARD_MAP,
  getAchievementCoinReward,
} from '../../constants/orcaEconomy';
import {
  createEmptyAccount,
  loadActiveOrcaAccount,
  purchaseStoreReward,
  redeemAspirationalBadge,
  syncAchievementCoinRewards,
  toggleEquipCosmetic,
} from '../../services/orcaEconomy';
import {
  computeAchievements,
  computeMissionsAndChallenges,
  computePersonalRecordsAndJourney,
  computeStreakStats,
} from '../../utils/analytics';
import {
  formatDateKeyReadable,
  formatDurationCompact,
  formatHoursDecimal,
  formatIsoShort,
} from '../../utils/time';
import { OrcaBadgeEmblem, OrcaCoinIcon } from './OrcaBadgeArtwork';
import { OrcaCoinWalletPanel } from './OrcaCoinWalletPanel';
import { OrcaRewardsStorePanel } from './OrcaRewardsStorePanel';
import { OrcaBadgesGalleryPanel } from './OrcaBadgesGalleryPanel';
import { OrcaCoinHistoryPanel } from './OrcaCoinHistoryPanel';

type MainTab = 'achievements' | 'wallet' | 'store' | 'badges' | 'history';
type AchSubTab = 'gallery' | 'missions' | 'records';

const CATEGORY_TABS: { id: AchievementCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All Categories' },
  { id: 'study_milestones', label: 'Study Milestones' },
  { id: 'consistency', label: 'Consistency' },
  { id: 'revision', label: 'Revisions' },
  { id: 'flashcard', label: 'Flashcards' },
  { id: 'academic_progress', label: 'Academic Progress' },
  { id: 'flourish_growth', label: 'FLOURISH Growth' },
  { id: 'personal_improvement', label: 'Personal Growth' },
];

function getTierStyles(tier: 'bronze' | 'silver' | 'gold' | 'emerald', unlocked: boolean) {
  if (!unlocked) {
    return {
      border: 'border-[#22302B]',
      iconBg: 'bg-[#141D1A] text-[#6F807B]',
      badge: 'text-[#8C9C97]',
      bar: 'bg-[#364A43]',
    };
  }
  switch (tier) {
    case 'emerald':
      return {
        border: 'border-[#B4D580]/55 bg-[#0B2E33]/25',
        iconBg: 'bg-[#B4D580]/15 text-[#B4D580]',
        badge: 'text-[#B4D580]',
        bar: 'bg-[#B4D580]',
      };
    case 'gold':
      return {
        border: 'border-[#D4AF37]/50 bg-[#2A220C]/25',
        iconBg: 'bg-[#D4AF37]/15 text-[#F5D67B]',
        badge: 'text-[#F5D67B]',
        bar: 'bg-[#D4AF37]',
      };
    case 'silver':
      return {
        border: 'border-[#8AB5BC]/45 bg-[#0B2E33]/20',
        iconBg: 'bg-[#0B2E33] text-[#CFE8ED]',
        badge: 'text-[#CFE8ED]',
        bar: 'bg-[#8AB5BC]',
      };
    case 'bronze':
    default:
      return {
        border: 'border-amber-500/35 bg-amber-500/[0.04]',
        iconBg: 'bg-amber-500/15 text-amber-300',
        badge: 'text-amber-300',
        bar: 'bg-amber-400',
      };
  }
}

export const AchievementsView: React.FC = () => {
  const {
    chapters,
    topics,
    problems,
    formulas,
    questions,
    notes,
    sessions,
    pomodoroRecords,
    revisions,
    recallSessions,
    mistakes,
    flashcardReviews,
    flourishState,
    achievementUnlocks,
    personalRecords,
    missionState,
    updateMissionState,
    addToast,
    todayKey,
  } = useStudy();

  const [mainTab, setMainTab] = useState<MainTab>('achievements');
  const [subTab, setSubTab] = useState<AchSubTab>('gallery');
  const [category, setCategory] = useState<AchievementCategory | 'all'>('all');
  const [showMissionPrefs, setShowMissionPrefs] = useState(false);

  const [account, setAccount] = useState<OrcaCoinAccountState>(() => createEmptyAccount());
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [busyBadgeId, setBusyBadgeId] = useState<string | null>(null);
  const [lastMysteryDraw, setLastMysteryDraw] = useState<OrcaMysteryBoxDraw | null>(null);

  const streak = useMemo(
    () => computeStreakStats(sessions, topics, revisions, pomodoroRecords, todayKey),
    [pomodoroRecords, revisions, sessions, todayKey, topics]
  );

  const achievements = useMemo(
    () =>
      computeAchievements({
        chapters,
        topics,
        problems,
        formulas,
        questions,
        notes,
        sessions,
        pomodoroRecords,
        revisions,
        recallSessions,
        mistakes,
        flashcardReviews,
        flourishState,
        achievementUnlocks,
        streak,
        todayKey,
      }),
    [
      achievementUnlocks,
      chapters,
      flashcardReviews,
      flourishState,
      formulas,
      mistakes,
      notes,
      pomodoroRecords,
      problems,
      questions,
      recallSessions,
      revisions,
      sessions,
      streak,
      todayKey,
      topics,
    ]
  );

  // Load account and sync one-time Coin rewards for genuinely unlocked achievements
  useEffect(() => {
    let active = true;
    loadActiveOrcaAccount()
      .then((loaded) => {
        if (active) setAccount(loaded);
      })
      .catch(() => {
        // leave empty account view safely on read error
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    syncAchievementCoinRewards({ achievements })
      .then(({ account: updated, newlyAwarded }) => {
        if (!active) return;
        setAccount(updated);
        if (newlyAwarded.length > 0) {
          const totalCoins = newlyAwarded.reduce((sum, x) => sum + x.coins, 0);
          addToast({
            title: `+${totalCoins} ORCA Coins earned`,
            description:
              newlyAwarded.length === 1
                ? `Unlocked: ${newlyAwarded[0].title}`
                : `Awarded for ${newlyAwarded.length} unlocked achievement${newlyAwarded.length > 1 ? 's' : ''}`,
            tone: 'success',
          });
        }
      })
      .catch(() => {
        // silent failure without claiming reward
      });
    return () => {
      active = false;
    };
  }, [achievements, addToast]);

  const missions = useMemo(
    () =>
      computeMissionsAndChallenges({
        missionState,
        sessions,
        topics,
        revisions,
        flashcardReviews,
        pomodoroRecords,
        todayKey,
      }),
    [flashcardReviews, missionState, pomodoroRecords, revisions, sessions, todayKey, topics]
  );

  const recordsAndJourney = useMemo(
    () =>
      computePersonalRecordsAndJourney({
        sessions,
        flourishState,
        achievementUnlocks,
        personalRecords,
        flashcardReviews,
        todayKey,
      }),
    [
      achievementUnlocks,
      flashcardReviews,
      flourishState,
      personalRecords,
      sessions,
      todayKey,
    ]
  );

  const filtered = useMemo(() => {
    if (category === 'all') return achievements;
    return achievements.filter((a) => a.category === category);
  }, [achievements, category]);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const totalStudySeconds = sessions.reduce((s, x) => s + x.durationSeconds, 0);

  const handlePurchaseItem = async (itemId: string) => {
    setBusyItemId(itemId);
    try {
      const res = await purchaseStoreReward({ itemId });
      setAccount(res.account);
      if (!res.ok) {
        addToast({ title: res.error || 'Purchase could not be completed.', tone: 'error' });
        return;
      }
      if (res.data?.mysteryDraw) {
        setLastMysteryDraw(res.data.mysteryDraw);
      } else {
        addToast({
          title: `Unlocked: ${res.data?.itemName || 'Reward'}`,
          tone: 'success',
        });
      }
    } catch (err) {
      addToast({
        title: err instanceof Error ? err.message : 'Purchase failed safely (no Coins deducted).',
        tone: 'error',
      });
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRedeemBadge = async (badgeId: string) => {
    setBusyBadgeId(badgeId);
    try {
      const res = await redeemAspirationalBadge({ badgeId });
      setAccount(res.account);
      if (!res.ok) {
        addToast({ title: res.error || 'Badge redemption failed.', tone: 'error' });
        return;
      }
      addToast({
        title: `Badge Owned: ${res.data?.badgeTitle || 'Badge'}`,
        description: 'Added permanently to your Exclusive Badges gallery.',
        tone: 'success',
      });
    } catch (err) {
      addToast({
        title: err instanceof Error ? err.message : 'Redemption failed safely (no Coins deducted).',
        tone: 'error',
      });
    } finally {
      setBusyBadgeId(null);
    }
  };

  const handleToggleEquip = async (slot: keyof OrcaEquippedCosmetics, itemId: string) => {
    const res = await toggleEquipCosmetic({ slot, itemId });
    setAccount(res.account);
    if (!res.ok) {
      addToast({ title: res.error || 'Could not update cosmetic.', tone: 'error' });
    }
  };

  const getCategoryIcon = (cat: AchievementCategory) => {
    switch (cat) {
      case 'study_milestones':
        return Clock;
      case 'consistency':
        return Flame;
      case 'revision':
        return RotateCw;
      case 'flashcard':
        return Layers;
      case 'academic_progress':
        return BookOpen;
      case 'flourish_growth':
        return TreeDeciduous;
      case 'personal_improvement':
      default:
        return TrendingUp;
    }
  };

  const equippedBadgeDef = account.equipped.activeBadgeId
    ? EXCLUSIVE_BADGE_MAP[account.equipped.activeBadgeId]
    : null;
  const equippedTitleDef = account.equipped.titleId
    ? STORE_REWARD_MAP[account.equipped.titleId]
    : null;
  const hasGoldFrame = account.equipped.profileFrameId === 'frame_sovereign_gold';
  const hasSageFrame = account.equipped.profileFrameId === 'frame_sage_laurel';

  return (
    <div className="space-y-6 pb-8">
      {/* Header with Live Coin Balance & Equipped Cosmetic Preview */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-4">
          {equippedBadgeDef && (
            <div
              className={`hidden sm:flex rounded-full p-1 ${
                hasGoldFrame
                  ? 'ring-2 ring-[#D4AF37]'
                  : hasSageFrame
                    ? 'ring-2 ring-[#B4D580]'
                    : ''
              }`}
            >
              <OrcaBadgeEmblem
                visualStyle={equippedBadgeDef.visualStyle}
                track={equippedBadgeDef.track}
                owned
                verified={
                  account.ownedBadges[equippedBadgeDef.id]?.acquisitionType === 'verified'
                }
                size="md"
              />
            </div>
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B4D580]">
              ORCA Recognition &amp; Rewards
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F6F4] sm:text-3xl">
              Achievements
            </h1>
            <p className="mt-1 text-sm text-[#98A6A2]">
              {equippedTitleDef
                ? `${equippedTitleDef.name.replace('Title: ', '')} · `
                : ''}
              Verified milestones, ORCA Coins, Rewards Store, Exclusive Badges, and Coin History.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMainTab('wallet')}
          className={`inline-flex shrink-0 items-center gap-2.5 self-start rounded-2xl border bg-[#0D1311] px-4 py-2.5 transition-colors hover:border-[#D4AF37] lg:self-auto ${
            hasGoldFrame ? 'border-[#D4AF37]' : 'border-[#2A3B36]'
          }`}
        >
          <OrcaCoinIcon size="md" />
          <div className="text-left">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#98A6A2]">
              ORCA Coins
            </div>
            <div className="text-base font-black leading-none tabular-nums text-[#F5D67B]">
              {account.balance.toLocaleString()}
            </div>
          </div>
        </button>
      </div>

      {/* Primary Internal Tabs (Everything stays INSIDE Achievements) */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#22302B] bg-[#0D1311] p-1.5">
        {(
          [
            { id: 'achievements', label: 'Achievements', icon: Award },
            { id: 'wallet', label: 'ORCA Coins', icon: Wallet },
            { id: 'store', label: 'Rewards Store', icon: ShoppingBag },
            { id: 'badges', label: 'Exclusive Badges', icon: Shield },
            { id: 'history', label: 'Coin History', icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mainTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMainTab(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#B4D580] text-[#000000]'
                  : 'text-[#A9B7B2] hover:bg-[#141D1A] hover:text-[#F3F6F4]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: EXISTING ACHIEVEMENTS (Gallery, Missions, Records & Journey) */}
      {mainTab === 'achievements' && (
        <div className="space-y-6">
          {/* Top Summary Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
              <span className="text-xs text-[#98A6A2]">Current Streak</span>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#B4D580]">
                {streak.currentStreak} days
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[#6F807B]">
                Longest: {streak.longestStreak} days
              </p>
            </div>
            <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
              <span className="text-xs text-[#98A6A2]">Total Active Days</span>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#F3F6F4]">
                {streak.totalActiveDays}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[#6F807B]">
                {formatHoursDecimal(totalStudySeconds)}h documented
              </p>
            </div>
            <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
              <span className="text-xs text-[#98A6A2]">FLOURISH Stage</span>
              <p className="mt-1.5 truncate text-lg font-bold text-[#B4D580]">
                {recordsAndJourney.flourishSummary.stage.name}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[#6F807B]">
                Stage {recordsAndJourney.flourishSummary.stage.stageNumber} of 5 ·{' '}
                {recordsAndJourney.flourishSummary.growthPoints} pts
              </p>
            </div>
            <div className="rounded-3xl border border-[#22302B] bg-[#0B2E33]/55 p-5">
              <span className="text-xs text-[#B4D580]">Achievements Earned</span>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#F3F6F4]">
                {unlockedCount} / {achievements.length}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[#98A6A2]">
                {Math.round((unlockedCount / Math.max(1, achievements.length)) * 100)}% completed
              </p>
            </div>
          </div>

          {/* Sub-navigation for existing Gallery / Missions / Records & Journey */}
          <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-[#22302B] bg-[#0D1311] p-1">
            {(
              [
                {
                  id: 'gallery',
                  label: `Gallery (${unlockedCount}/${achievements.length})`,
                  icon: Award,
                },
                {
                  id: 'missions',
                  label: `Missions (${missions.dailyCompletedCount + missions.weeklyCompletedCount}/6)`,
                  icon: Target,
                },
                { id: 'records', label: 'Records & Journey', icon: Trophy },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                    subTab === t.id
                      ? 'bg-[#0B2E33] text-[#B4D580]'
                      : 'text-[#98A6A2] hover:text-[#F3F6F4]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* SUBTAB: GALLERY */}
          {subTab === 'gallery' && (
            <div className="space-y-4">
              <div className="flex max-w-full flex-wrap items-center gap-1.5 overflow-x-auto rounded-2xl border border-[#22302B] bg-[#0D1311] p-1.5">
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                      category === cat.id
                        ? 'bg-[#B4D580] font-bold text-[#000000]'
                        : 'text-[#98A6A2] hover:text-[#F3F6F4]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((item) => {
                  const Icon = getCategoryIcon(item.category);
                  const styles = getTierStyles(item.badgeTier, item.unlocked);
                  const coinReward = getAchievementCoinReward(item.id, item.badgeTier);
                  const coinKey = `achievement:${account.userId}:${item.id}`;
                  const coinAwarded = Boolean(account.claimedAchievementRewardKeys[coinKey]);

                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col justify-between gap-4 rounded-3xl border p-5 transition-colors ${
                        item.unlocked
                          ? `${styles.border} bg-[#0D1311]`
                          : 'border-[#22302B] bg-[#090D0C] opacity-85'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className={`rounded-2xl p-2.5 ${styles.iconBg}`}>
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="text-right">
                            <span className={`block text-xs font-bold tabular-nums ${styles.badge}`}>
                              {item.unlocked ? 'Unlocked' : 'Locked'}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider text-[#6F807B]">
                              {item.badgeTier}
                            </span>
                          </div>
                        </div>
                        <h2 className="mt-4 text-sm font-bold text-[#F3F6F4]">
                          {item.title}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#98A6A2]">
                          {item.description}
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between rounded-xl bg-[#111816] px-3 py-1.5 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold tabular-nums text-[#F5D67B]">
                            <OrcaCoinIcon size="xs" /> +{coinReward} Coins
                          </span>
                          {coinAwarded ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#B4D580]">
                              <CheckCircle2 className="h-3 w-3" /> Credited
                            </span>
                          ) : (
                            <span className="text-[10px] text-[#6F807B]">One-time reward</span>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C2824]">
                            <div
                              className={`h-full rounded-full transition-all ${styles.bar}`}
                              style={{ width: `${item.progressPct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] tabular-nums text-[#98A6A2]">
                            <span>{item.progressPct}%</span>
                            {item.unlocked && item.unlockedAt ? (
                              <span className="text-[#B4D580]">
                                Earned {formatIsoShort(item.unlockedAt)}
                              </span>
                            ) : (
                              <span>{item.progressText}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SUBTAB: MISSIONS */}
          {subTab === 'missions' && (
            <div className="space-y-5">
              <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#F3F6F4]">
                    <ShieldCheck className="h-4 w-4 text-[#B4D580]" />
                    Optional Study Missions &amp; Healthy Pacing
                  </h2>
                  <p className="text-xs text-[#98A6A2]">{missions.healthyPacingNote}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMissionPrefs((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#22302B] px-3 py-1.5 text-xs font-medium text-[#F3F6F4] hover:border-[#B4D580]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Customize Targets
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateMissionState({ enabled: !missionState.enabled })}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      missionState.enabled
                        ? 'border border-[#B4D580]/40 bg-[#B4D580]/15 text-[#B4D580]'
                        : 'bg-[#18221F] text-[#98A6A2]'
                    }`}
                  >
                    {missionState.enabled ? 'Missions Active' : 'Missions Paused'}
                  </button>
                </div>
              </div>

              {showMissionPrefs && (
                <div className="space-y-4 rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
                  <h3 className="text-sm font-semibold text-[#F3F6F4]">
                    Customize Daily &amp; Weekly Mission Targets (Auto-saved)
                  </h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    <div>
                      <label className="mb-1 block text-[11px] text-[#98A6A2]">
                        Daily Focus (min)
                      </label>
                      <input
                        type="number"
                        min={15}
                        max={600}
                        value={missionState.dailyFocusMinutesTarget}
                        onChange={(e) =>
                          void updateMissionState({
                            dailyFocusMinutesTarget: Math.max(15, Number(e.target.value) || 90),
                          })
                        }
                        className="w-full rounded-xl border border-[#22302B] bg-[#080C0B] px-2.5 py-1.5 text-xs tabular-nums text-[#F3F6F4]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#98A6A2]">
                        Daily Topics
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={missionState.dailyTopicsTarget}
                        onChange={(e) =>
                          void updateMissionState({
                            dailyTopicsTarget: Math.max(1, Number(e.target.value) || 2),
                          })
                        }
                        className="w-full rounded-xl border border-[#22302B] bg-[#080C0B] px-2.5 py-1.5 text-xs tabular-nums text-[#F3F6F4]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#98A6A2]">
                        Daily Revisions
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={missionState.dailyRevisionsTarget}
                        onChange={(e) =>
                          void updateMissionState({
                            dailyRevisionsTarget: Math.max(1, Number(e.target.value) || 2),
                          })
                        }
                        className="w-full rounded-xl border border-[#22302B] bg-[#080C0B] px-2.5 py-1.5 text-xs tabular-nums text-[#F3F6F4]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#98A6A2]">
                        Weekly Hours
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={80}
                        value={missionState.weeklyStudyHoursTarget}
                        onChange={(e) =>
                          void updateMissionState({
                            weeklyStudyHoursTarget: Math.max(1, Number(e.target.value) || 12),
                          })
                        }
                        className="w-full rounded-xl border border-[#22302B] bg-[#080C0B] px-2.5 py-1.5 text-xs tabular-nums text-[#F3F6F4]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#98A6A2]">
                        Weekly Flashcards
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={300}
                        value={missionState.weeklyFlashcardTarget}
                        onChange={(e) =>
                          void updateMissionState({
                            weeklyFlashcardTarget: Math.max(5, Number(e.target.value) || 25),
                          })
                        }
                        className="w-full rounded-xl border border-[#22302B] bg-[#080C0B] px-2.5 py-1.5 text-xs tabular-nums text-[#F3F6F4]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#98A6A2]">
                        Weekly Revisions
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={missionState.weeklyRevisionsTarget}
                        onChange={(e) =>
                          void updateMissionState({
                            weeklyRevisionsTarget: Math.max(1, Number(e.target.value) || 10),
                          })
                        }
                        className="w-full rounded-xl border border-[#22302B] bg-[#080C0B] px-2.5 py-1.5 text-xs tabular-nums text-[#F3F6F4]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {!missionState.enabled ? (
                <div className="rounded-3xl border border-dashed border-[#2A3B36] p-10 text-center text-xs text-[#98A6A2]">
                  Missions are currently paused. Re-enable anytime above without losing any study data.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="space-y-4 rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#F3F6F4]">
                        Today&apos;s Daily Missions
                      </h3>
                      <span className="font-mono text-xs font-semibold text-[#B4D580]">
                        {missions.dailyCompletedCount} / {missions.dailyMissions.length} done
                      </span>
                    </div>
                    <div className="space-y-3">
                      {missions.dailyMissions.map((m) => (
                        <div
                          key={m.id}
                          className="space-y-2 rounded-2xl border border-[#1E2B27] bg-[#080C0B] p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#F3F6F4]">
                              <CheckCircle2
                                className={`h-4 w-4 ${m.completed ? 'text-[#B4D580]' : 'text-[#5B6B66]'}`}
                              />
                              {m.title}
                            </span>
                            <span className="font-mono text-[#98A6A2]">
                              {m.current} / {m.target} {m.unit}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C2824]">
                            <div
                              className="h-full rounded-full bg-[#B4D580] transition-all"
                              style={{ width: `${m.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4 rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#F3F6F4]">
                        This Week&apos;s Challenges
                      </h3>
                      <span className="font-mono text-xs font-semibold text-[#F5D67B]">
                        {missions.weeklyCompletedCount} / {missions.weeklyChallenges.length} done
                      </span>
                    </div>
                    <div className="space-y-3">
                      {missions.weeklyChallenges.map((m) => (
                        <div
                          key={m.id}
                          className="space-y-2 rounded-2xl border border-[#1E2B27] bg-[#080C0B] p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#F3F6F4]">
                              <CalendarCheck
                                className={`h-4 w-4 ${m.completed ? 'text-[#B4D580]' : 'text-[#5B6B66]'}`}
                              />
                              {m.title}
                            </span>
                            <span className="font-mono text-[#98A6A2]">
                              {m.current} / {m.target} {m.unit}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C2824]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                m.completed ? 'bg-[#B4D580]' : 'bg-[#D4AF37]'
                              }`}
                              style={{ width: `${m.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUBTAB: RECORDS & JOURNEY */}
          {subTab === 'records' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
                  <span className="text-xs text-[#98A6A2]">Best Study Day</span>
                  <p className="mt-1 text-xl font-bold tabular-nums text-[#B4D580]">
                    {recordsAndJourney.weekComparison.bestDaySeconds > 0
                      ? formatDurationCompact(recordsAndJourney.weekComparison.bestDaySeconds)
                      : 'No data yet'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6F807B]">
                    {recordsAndJourney.weekComparison.bestDayKey
                      ? formatDateKeyReadable(recordsAndJourney.weekComparison.bestDayKey)
                      : 'Complete a session'}
                  </p>
                </div>

                <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
                  <span className="text-xs text-[#98A6A2]">Best Study Week</span>
                  <p className="mt-1 text-xl font-bold tabular-nums text-[#CFE8ED]">
                    {recordsAndJourney.weekComparison.bestWeekSeconds > 0
                      ? formatDurationCompact(recordsAndJourney.weekComparison.bestWeekSeconds)
                      : 'No data yet'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6F807B]">
                    {recordsAndJourney.weekComparison.bestWeekKey
                      ? `Week of ${formatDateKeyReadable(recordsAndJourney.weekComparison.bestWeekKey)}`
                      : 'Weekly total tracked'}
                  </p>
                </div>

                <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
                  <span className="text-xs text-[#98A6A2]">Current vs Prior Week</span>
                  <p className="mt-1 text-xl font-bold tabular-nums text-[#F3F6F4]">
                    {formatDurationCompact(recordsAndJourney.weekComparison.currentWeekSeconds)}
                  </p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-[#6F807B]">
                    Prior week:{' '}
                    {formatDurationCompact(recordsAndJourney.weekComparison.previousWeekSeconds)}
                    {recordsAndJourney.weekComparison.weeklyDeltaPct !== null
                      ? ` (${recordsAndJourney.weekComparison.weeklyDeltaPct >= 0 ? '+' : ''}${recordsAndJourney.weekComparison.weeklyDeltaPct}%)`
                      : ''}
                  </p>
                </div>

                <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
                  <span className="text-xs text-[#98A6A2]">Longest Focus Session</span>
                  <p className="mt-1 text-xl font-bold tabular-nums text-[#F5D67B]">
                    {recordsAndJourney.longestSessionSeconds > 0
                      ? formatDurationCompact(recordsAndJourney.longestSessionSeconds)
                      : 'No data yet'}
                  </p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-[#6F807B]">
                    Weekly flashcards: {recordsAndJourney.weeklyFlashcardRemembered}/
                    {recordsAndJourney.weeklyFlashcardTotal} remembered
                  </p>
                </div>
              </div>

              <div className="space-y-4 rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-bold text-[#F3F6F4]">
                      <Sparkles className="h-4 w-4 text-[#B4D580]" />
                      Chronological Growth Journey
                    </h2>
                    <p className="mt-0.5 text-xs text-[#98A6A2]">
                      Permanent archive of FLOURISH cosmic stage transitions, earned achievements, and personal study records.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#B4D580]">
                    {recordsAndJourney.journey.length} entries
                  </span>
                </div>

                {recordsAndJourney.journey.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#98A6A2]">
                    Complete focus sessions, topics, or revisions to populate your permanent Growth Journey timeline.
                  </p>
                ) : (
                  <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                    {recordsAndJourney.journey.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-start justify-between gap-3 rounded-2xl border border-[#1E2B27] bg-[#080C0B] p-3.5"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div
                            className={`shrink-0 rounded-xl p-1.5 ${
                              entry.kind === 'flourish'
                                ? 'bg-[#B4D580]/15 text-[#B4D580]'
                                : entry.kind === 'record'
                                  ? 'bg-[#0B2E33] text-[#CFE8ED]'
                                  : 'bg-[#D4AF37]/15 text-[#F5D67B]'
                            }`}
                          >
                            {entry.kind === 'flourish' ? (
                              <TreeDeciduous className="h-4 w-4" />
                            ) : entry.kind === 'record' ? (
                              <TrendingUp className="h-4 w-4" />
                            ) : (
                              <Award className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F3F6F4]">{entry.title}</p>
                            <p className="text-[11px] text-[#98A6A2]">{entry.detail}</p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-[#6F807B]">
                          {formatDateKeyReadable(entry.dateKey)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ORCA COINS WALLET */}
      {mainTab === 'wallet' && (
        <OrcaCoinWalletPanel
          account={account}
          onOpenHistory={() => setMainTab('history')}
          onOpenStore={() => setMainTab('store')}
        />
      )}

      {/* TAB 3: REWARDS STORE */}
      {mainTab === 'store' && (
        <OrcaRewardsStorePanel
          account={account}
          busyItemId={busyItemId}
          lastMysteryDraw={lastMysteryDraw}
          onDismissMysteryDraw={() => setLastMysteryDraw(null)}
          onPurchase={handlePurchaseItem}
          onToggleEquip={handleToggleEquip}
        />
      )}

      {/* TAB 4: EXCLUSIVE BADGES */}
      {mainTab === 'badges' && (
        <OrcaBadgesGalleryPanel
          account={account}
          busyBadgeId={busyBadgeId}
          onRedeemBadge={handleRedeemBadge}
          onToggleEquip={handleToggleEquip}
        />
      )}

      {/* TAB 5: COIN HISTORY */}
      {mainTab === 'history' && <OrcaCoinHistoryPanel account={account} />}
    </div>
  );
};
