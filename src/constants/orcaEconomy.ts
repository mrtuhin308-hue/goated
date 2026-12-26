import { OrcaRewardCategory } from '../types/study';

/** User-provided official ORCA Coin artwork */
export const ORCA_COIN_IMAGE_PATH =
  '/assets/aistudio/Gemini_Generated_Image_e83516526ab8d584_4b644cf1.png';

/** Default isolated profile key in local-first IndexedDB storage */
export const DEFAULT_ORCA_USER_ID = 'local_student';

export type RoutineDifficultyTier = 'easy' | 'medium' | 'hard' | 'extreme';

export interface RoutineRewardConfig {
  routineId: string;
  difficulty: RoutineDifficultyTier;
  coins: number;
}

/**
 * Configurable daily coin rewards for all 17 existing WIFEY Study Routines.
 * Tiered strictly by actual study duration & intensity without altering WIFEY definitions.
 */
export const WIFEY_ROUTINE_COIN_REWARDS: Record<string, RoutineRewardConfig> = {
  // Easy (< 6 hours)
  pomodoro_25_5: { routineId: 'pomodoro_25_5', difficulty: 'easy', coins: 25 }, // 3h 20m
  recovery_day_summer: { routineId: 'recovery_day_summer', difficulty: 'easy', coins: 35 }, // 4h 50m
  rule_52_17: { routineId: 'rule_52_17', difficulty: 'easy', coins: 40 }, // 5h 12m
  ultradian_3x90: { routineId: 'ultradian_3x90', difficulty: 'easy', coins: 40 }, // 5h 15m

  // Medium (7h - 10h 55m)
  college_coaching_day_summer: {
    routineId: 'college_coaching_day_summer',
    difficulty: 'medium',
    coins: 55,
  }, // 7h 10m
  deep_work_90_20: { routineId: 'deep_work_90_20', difficulty: 'medium', coins: 65 }, // 8h
  exam_day_summer: { routineId: 'exam_day_summer', difficulty: 'medium', coins: 80 }, // 10h 15m
  early_bird_summer: { routineId: 'early_bird_summer', difficulty: 'medium', coins: 85 }, // 10h 30m
  ramadan: { routineId: 'ramadan', difficulty: 'medium', coins: 90 }, // 10h 45m
  standard_summer: { routineId: 'standard_summer', difficulty: 'medium', coins: 90 }, // 10h 55m

  // Hard (11h - 13h 40m)
  exam_cram_summer: { routineId: 'exam_cram_summer', difficulty: 'hard', coins: 100 }, // 11h 10m
  night_owl_summer: { routineId: 'night_owl_summer', difficulty: 'hard', coins: 105 }, // 11h 25m
  revision_sprint_summer: {
    routineId: 'revision_sprint_summer',
    difficulty: 'hard',
    coins: 120,
  }, // 12h 30m
  model_test_day_summer: {
    routineId: 'model_test_day_summer',
    difficulty: 'hard',
    coins: 125,
  }, // 12h 50m
  weekend_deep_dive_summer: {
    routineId: 'weekend_deep_dive_summer',
    difficulty: 'hard',
    coins: 135,
  }, // 13h 40m

  // Extreme (16h+)
  hard_mode_16h_summer: { routineId: 'hard_mode_16h_summer', difficulty: 'extreme', coins: 170 }, // 16h 10m
  beast_mode_18h_summer: {
    routineId: 'beast_mode_18h_summer',
    difficulty: 'extreme',
    coins: 200,
  }, // 18h
};

/**
 * Configurable one-time coin rewards for all 31 existing achievements.
 * Values scale by difficulty and milestone importance.
 */
export const ACHIEVEMENT_COIN_REWARDS: Record<string, number> = {
  // Study Milestones
  first_session: 20,
  first_hour: 30,
  five_hours: 50,
  ten_hours: 75,
  fourteen_hours: 100,
  twentyfive_hours: 140,
  fifty_hours: 220,
  hundred_hours: 350,

  // Consistency
  three_day_streak: 35,
  seven_day_streak: 70,
  fourteen_day_streak: 130,
  thirty_day_streak: 250,

  // Revision
  first_revision: 25,
  ten_revisions: 75,
  thirty_revisions: 150,

  // Flashcards
  flashcard_starter: 25,
  flashcard_weekly_sprint: 60,
  flashcard_deck_mastery: 120,

  // Academic Progress
  first_chapter: 40,
  five_chapters: 140,
  twenty_topics: 85,
  knowledge_vault: 35,
  active_recall_habit: 60,
  mistake_transformer: 65,

  // FLOURISH Growth
  flourish_stage_2: 35,
  flourish_stage_3: 75,
  flourish_stage_4: 135,
  flourish_stage_5: 240,

  // Personal Improvement
  weekly_step_up: 65,
  personal_best_week: 110,
  balanced_study_rhythm: 140,
};

export function getAchievementCoinReward(
  achievementId: string,
  badgeTier: 'bronze' | 'silver' | 'gold' | 'emerald'
): number {
  const configured = ACHIEVEMENT_COIN_REWARDS[achievementId];
  if (typeof configured === 'number' && configured >= 0) return configured;
  switch (badgeTier) {
    case 'emerald':
      return 140;
    case 'gold':
      return 95;
    case 'silver':
      return 50;
    case 'bronze':
    default:
      return 25;
  }
}

// ============================================================
// EXCLUSIVE BADGES & TITLES
// Clearly separated between Redeemable Aspirational Badges (Coins)
// and Verified Achievement Badges (Admin Approval Only — NEVER purchasable)
// ============================================================
export type ExclusiveBadgeTrack = 'engineering' | 'medical' | 'university';
export type ExclusiveBadgeVisualStyle =
  | 'gold_black_crest'
  | 'silver_teal_shield'
  | 'emerald_sage_laurel'
  | 'imperial_gold_crown';

export interface ExclusiveBadgeDef {
  id: string;
  title: string;
  subtitle: string;
  track: ExclusiveBadgeTrack;
  acquisition: 'redeemable' | 'verified';
  /** Coin price for redeemable aspirational badges. Always null for verified badges. */
  coinPrice: number | null;
  visualStyle: ExclusiveBadgeVisualStyle;
  description: string;
  requirementText: string;
}

export const EXCLUSIVE_BADGES: ExclusiveBadgeDef[] = [
  // --- Redeemable Aspirational Badges (Purchasable with ORCA Coins) ---
  {
    id: 'badge_next_buetian',
    title: 'Next BUETian',
    subtitle: 'Engineering Aspirant Identity',
    track: 'engineering',
    acquisition: 'redeemable',
    coinPrice: 450,
    visualStyle: 'silver_teal_shield',
    description: 'An aspirational badge representing focused preparation toward BUET admission.',
    requirementText: 'Redeemable with 450 ORCA Coins (aspirational only — not an admission claim).',
  },
  {
    id: 'badge_next_iutian',
    title: 'Next IUTian',
    subtitle: 'Engineering Aspirant Identity',
    track: 'engineering',
    acquisition: 'redeemable',
    coinPrice: 380,
    visualStyle: 'silver_teal_shield',
    description: 'Marks your dedication to preparing for the IUT engineering admission exam.',
    requirementText: 'Redeemable with 380 ORCA Coins (aspirational only).',
  },
  {
    id: 'badge_next_mistian',
    title: 'Next MISTian',
    subtitle: 'Engineering Aspirant Identity',
    track: 'engineering',
    acquisition: 'redeemable',
    coinPrice: 380,
    visualStyle: 'silver_teal_shield',
    description: 'Represents disciplined written-exam preparation toward MIST Engineering.',
    requirementText: 'Redeemable with 380 ORCA Coins (aspirational only).',
  },
  {
    id: 'badge_next_engineer',
    title: 'Next Engineer',
    subtitle: 'Core STEM Aspiration',
    track: 'engineering',
    acquisition: 'redeemable',
    coinPrice: 280,
    visualStyle: 'emerald_sage_laurel',
    description: 'A motivational emblem for HSC Science students pursuing engineering excellence.',
    requirementText: 'Redeemable with 280 ORCA Coins (aspirational only).',
  },
  {
    id: 'badge_next_medicalian',
    title: 'Next Medicalian',
    subtitle: 'Medical Aspirant Identity',
    track: 'medical',
    acquisition: 'redeemable',
    coinPrice: 450,
    visualStyle: 'silver_teal_shield',
    description: 'An aspirational badge honoring daily discipline on the Medical & Dental track.',
    requirementText: 'Redeemable with 450 ORCA Coins (aspirational only — not an admission claim).',
  },
  {
    id: 'badge_next_varsitian',
    title: 'Next Varsitian',
    subtitle: 'University Aspirant Identity',
    track: 'university',
    acquisition: 'redeemable',
    coinPrice: 320,
    visualStyle: 'emerald_sage_laurel',
    description: 'Symbolizes consistent preparation for DU, RU, CU, JU, SUST, and GST admission.',
    requirementText: 'Redeemable with 320 ORCA Coins (aspirational only).',
  },

  // --- Verified Achievement Badges (Admin Approval ONLY — NEVER purchasable) ---
  {
    id: 'badge_verified_buetian',
    title: 'BUETian',
    subtitle: 'Verified Admission Honor',
    track: 'engineering',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'gold_black_crest',
    description: 'Reserved exclusively for students with verified BUET admission.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_buet_rank_1',
    title: 'BUET Rank 1',
    subtitle: 'Verified National Honor',
    track: 'engineering',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'imperial_gold_crown',
    description: 'Prestigious emblem reserved for verified Rank 1 BUET admission result.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_iutian',
    title: 'IUTian',
    subtitle: 'Verified Admission Honor',
    track: 'engineering',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'gold_black_crest',
    description: 'Reserved for students with verified IUT admission.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_mistian',
    title: 'MISTian',
    subtitle: 'Verified Admission Honor',
    track: 'engineering',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'gold_black_crest',
    description: 'Reserved for students with verified MIST admission.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_engineering_champion',
    title: 'Engineering Champion',
    subtitle: 'Verified Top Achievement',
    track: 'engineering',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'imperial_gold_crown',
    description: 'Honors top verified performance across national engineering admission exams.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_medicalian',
    title: 'Medicalian',
    subtitle: 'Verified Admission Honor',
    track: 'medical',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'gold_black_crest',
    description: 'Reserved exclusively for students with verified Medical & Dental admission.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_medical_champion',
    title: 'Medical Admission Champion',
    subtitle: 'Verified Top Achievement',
    track: 'medical',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'imperial_gold_crown',
    description: 'Awarded for verified standout merit in Medical & Dental admission.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_medical_topper',
    title: 'Medical Topper',
    subtitle: 'Verified National Honor',
    track: 'medical',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'imperial_gold_crown',
    description: 'Reserved for verified top-merit Medical admission achievers.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_admission_champion',
    title: 'Admission Champion',
    subtitle: 'Verified Admission Honor',
    track: 'university',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'gold_black_crest',
    description: 'Awarded for verified excellence across public university admission tests.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_admission_topper',
    title: 'Admission Topper',
    subtitle: 'Verified Merit Honor',
    track: 'university',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'imperial_gold_crown',
    description: 'Reserved for verified top-rank holders in public university admission.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_national_rank',
    title: 'National Rank Holder',
    subtitle: 'Verified National Honor',
    track: 'university',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'imperial_gold_crown',
    description: 'Honors students with verified national-level competitive exam rankings.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_university_rank_1',
    title: 'University Rank 1',
    subtitle: 'Verified Top Achievement',
    track: 'university',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'imperial_gold_crown',
    description: 'Reserved strictly for verified first-place university admission rank holders.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
  {
    id: 'badge_verified_academic_legend',
    title: 'Academic Legend',
    subtitle: 'Highest Verified Honor',
    track: 'university',
    acquisition: 'verified',
    coinPrice: null,
    visualStyle: 'imperial_gold_crown',
    description: 'The pinnacle verified recognition awarded only by authorized administrators.',
    requirementText: 'Requires official Admin verification. Cannot be purchased with Coins.',
  },
];

export const EXCLUSIVE_BADGE_MAP: Record<string, ExclusiveBadgeDef> = EXCLUSIVE_BADGES.reduce(
  (acc, badge) => {
    acc[badge.id] = badge;
    return acc;
  },
  {} as Record<string, ExclusiveBadgeDef>
);

// ============================================================
// REWARDS STORE CATALOG & MYSTERY BOX POOLS
// ============================================================
export interface StoreRewardDef {
  id: string;
  name: string;
  category: OrcaRewardCategory;
  description: string;
  price: number;
  repeatable: boolean;
  /** Temporary validity in days. Null means permanent ownership. */
  durationDays: number | null;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  accentColor: string;
  equipSlot?: 'themeId' | 'wallpaperId' | 'profileFrameId' | 'titleId' | 'widgetStyleId' | 'environmentId';
  isMysteryBox?: boolean;
  /** Only displayed inside store catalog as honest unconfigured future slot */
  adminManagedPlaceholder?: boolean;
}

export interface MysteryBoxPoolEntry {
  rewardId: string;
  weight: number; // relative probability weight
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  duplicateBonusCoins: number;
}

export const STORE_CATEGORY_META: Array<{
  id: OrcaRewardCategory | 'all';
  label: string;
}> = [
  { id: 'all', label: 'All Rewards' },
  { id: 'theme', label: 'Premium Themes' },
  { id: 'wallpaper', label: 'Wallpapers' },
  { id: 'profile', label: 'Profile Customization' },
  { id: 'widget', label: 'Special Widgets' },
  { id: 'environment', label: 'Study Environments' },
  { id: 'mystery_box', label: 'Mystery Box' },
  { id: 'admin_voucher', label: 'Admin Vouchers' },
];

export const STORE_REWARDS: StoreRewardDef[] = [
  // 1. Premium Themes
  {
    id: 'theme_abyss_teal',
    name: 'Abyssal Teal Accent',
    category: 'theme',
    description: 'Deep Teal (#0B2E33) elevated highlights paired with crisp Soft Sage accents.',
    price: 220,
    repeatable: false,
    durationDays: null,
    rarity: 'rare',
    accentColor: '#0B2E33',
    equipSlot: 'themeId',
  },
  {
    id: 'theme_obsidian_gold',
    name: 'Obsidian & Sovereign Gold',
    category: 'theme',
    description: 'Deep matte black styling accented with prestige ORCA Coin gold highlights.',
    price: 420,
    repeatable: false,
    durationDays: null,
    rarity: 'epic',
    accentColor: '#D4AF37',
    equipSlot: 'themeId',
  },

  // 2. Exclusive Wallpapers
  {
    id: 'wall_midnight_ocean',
    name: 'Midnight Orca Trench',
    category: 'wallpaper',
    description: 'Minimal dark oceanic depth backdrop crafted for calm late-night sessions.',
    price: 160,
    repeatable: false,
    durationDays: null,
    rarity: 'common',
    accentColor: '#0B2E33',
    equipSlot: 'wallpaperId',
  },
  {
    id: 'wall_sage_horizon',
    name: 'Sage Dawn Horizon',
    category: 'wallpaper',
    description: 'Clean geometric dusk-to-dawn study canvas with subtle sage glow.',
    price: 240,
    repeatable: false,
    durationDays: null,
    rarity: 'rare',
    accentColor: '#B4D580',
    equipSlot: 'wallpaperId',
  },

  // 3. Profile Customization
  {
    id: 'frame_sage_laurel',
    name: 'Sage Laurel Frame',
    category: 'profile',
    description: 'Woven laurel ring around your ORCA scholar avatar inside Achievements.',
    price: 150,
    repeatable: false,
    durationDays: null,
    rarity: 'common',
    accentColor: '#B4D580',
    equipSlot: 'profileFrameId',
  },
  {
    id: 'frame_sovereign_gold',
    name: 'Sovereign Coin Frame',
    category: 'profile',
    description: 'Engraved gold crest frame inspired by the official ORCA Currency medallion.',
    price: 360,
    repeatable: false,
    durationDays: null,
    rarity: 'epic',
    accentColor: '#D4AF37',
    equipSlot: 'profileFrameId',
  },
  {
    id: 'title_relentless_scholar',
    name: 'Title: Relentless Scholar',
    category: 'profile',
    description: 'Displays "Relentless Scholar" beneath your profile header in Achievements.',
    price: 180,
    repeatable: false,
    durationDays: null,
    rarity: 'rare',
    accentColor: '#B4D580',
    equipSlot: 'titleId',
  },
  {
    id: 'title_deep_work_architect',
    name: 'Title: Deep Work Architect',
    category: 'profile',
    description: 'Prestige title celebrating structured, distraction-free study mastery.',
    price: 300,
    repeatable: false,
    durationDays: null,
    rarity: 'epic',
    accentColor: '#D4AF37',
    equipSlot: 'titleId',
  },

  // 4. Special Widgets
  {
    id: 'widget_chrono_gold',
    name: 'Chrono Ring Progress Display',
    category: 'widget',
    description: 'Unlocks an optional radial coin-progress accent style on your Wallet panel.',
    price: 200,
    repeatable: false,
    durationDays: null,
    rarity: 'rare',
    accentColor: '#B4D580',
    equipSlot: 'widgetStyleId',
  },
  {
    id: 'widget_minimal_monolith',
    name: 'Monolith Clock Preset',
    category: 'widget',
    description: '7-day cosmetic preview style for compact high-contrast digital readouts.',
    price: 90,
    repeatable: true,
    durationDays: 7,
    rarity: 'common',
    accentColor: '#0B2E33',
    equipSlot: 'widgetStyleId',
  },

  // 5. Exclusive Study Environments
  {
    id: 'env_quiet_observatory',
    name: 'Quiet Observatory Atmosphere',
    category: 'environment',
    description: 'Cosmetic twilight mood preset tuned for calm reading and revision blocks.',
    price: 260,
    repeatable: false,
    durationDays: null,
    rarity: 'rare',
    accentColor: '#0B2E33',
    equipSlot: 'environmentId',
  },
  {
    id: 'env_gold_vault',
    name: 'Golden Study Sanctum (14d)',
    category: 'environment',
    description: 'Temporary 14-day prestige gold ambient glow unlocked with earned ORCA Coins.',
    price: 120,
    repeatable: true,
    durationDays: 14,
    rarity: 'epic',
    accentColor: '#D4AF37',
    equipSlot: 'environmentId',
  },

  // 6. Mystery Reward Box (Virtual Coins only — zero real money)
  {
    id: 'mystery_box_cosmetic',
    name: 'ORCA Cosmetic Mystery Box',
    category: 'mystery_box',
    description:
      'Randomly unlocks 1 predefined cosmetic reward from the pool below (or bonus Coins if already owned). Virtual study Coins only — no real money.',
    price: 110,
    repeatable: true,
    durationDays: null,
    rarity: 'epic',
    accentColor: '#D4AF37',
    isMysteryBox: true,
  },

  // 7. Admin-Managed Future Vouchers (Honest unconfigured slot)
  {
    id: 'admin_voucher_slot',
    name: 'Partner Coupons & Gift Vouchers',
    category: 'admin_voucher',
    description:
      'External discount coupons and vouchers appear here only after an authorized administrator configures them.',
    price: 0,
    repeatable: false,
    durationDays: null,
    rarity: 'legendary',
    accentColor: '#B4D580',
    adminManagedPlaceholder: true,
  },
];

export const STORE_REWARD_MAP: Record<string, StoreRewardDef> = STORE_REWARDS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, StoreRewardDef>
);

export const MYSTERY_BOX_POOL: MysteryBoxPoolEntry[] = [
  { rewardId: 'frame_sage_laurel', weight: 28, rarity: 'common', duplicateBonusCoins: 45 },
  { rewardId: 'wall_midnight_ocean', weight: 25, rarity: 'common', duplicateBonusCoins: 50 },
  { rewardId: 'title_relentless_scholar', weight: 20, rarity: 'rare', duplicateBonusCoins: 65 },
  { rewardId: 'widget_chrono_gold', weight: 14, rarity: 'rare', duplicateBonusCoins: 75 },
  { rewardId: 'theme_abyss_teal', weight: 8, rarity: 'epic', duplicateBonusCoins: 90 },
  { rewardId: 'frame_sovereign_gold', weight: 5, rarity: 'legendary', duplicateBonusCoins: 140 },
];

export const MYSTERY_BOX_TOTAL_WEIGHT = MYSTERY_BOX_POOL.reduce((s, e) => s + e.weight, 0);
