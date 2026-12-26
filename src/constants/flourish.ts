import {
  FlourishEnvironmentId,
  FlourishFoliageId,
  FlourishSeasonId,
  FlourishStageId,
  FlourishState,
  PomodoroRecord,
  StudySession,
} from '../types/study';
import { reconcilePersistedPlanets } from './universe';

export interface FlourishStageDefinition {
  stageNumber: 1 | 2 | 3 | 4 | 5;
  id: FlourishStageId;
  name: string;
  subtitle: string;
  minMinutes: number;
  minPoints: number;
  description: string;
  botanicalFeature: string;
}

export interface ForestMilestoneDefinition {
  id: string;
  title: string;
  subtitle: string;
  minHours: number;
  minMinutes: number;
  minPoints: number;
  description: string;
  isDynamic?: boolean;
}

export interface FlourishCosmeticOption<T extends string> {
  id: T;
  label: string;
  description: string;
  unlockPoints: number;
  unlockLabel: string;
}

export const SAPLING_INTERVAL_SECONDS = 3 * 3600; // 10,800 seconds (3 hours) per new sapling

export const FLOURISH_CONFIG = {
  minValidSessionSeconds: 60,
  growthPointsPerMinute: 1,
  recommendedContinuousMinutesBeforeBreak: 90,
  stages: [
    {
      stageNumber: 1,
      id: 'seedling',
      name: 'Solar Ignition',
      subtitle: 'Central Star Awakening',
      minMinutes: 0,
      minPoints: 0,
      description:
        'A luminous central star anchors your living universe. Every 3 valid focus hours generate a brand-new orbiting planet.',
      botanicalFeature: 'Golden-white photosphere and radiant solar corona',
    },
    {
      stageNumber: 2,
      id: 'young_growth',
      name: 'Early Orbit',
      subtitle: 'First Planets Forming',
      minMinutes: 120,
      minPoints: 120,
      description:
        'Your study momentum fuels planetary formation as inner orbits begin taking shape around the Sun.',
      botanicalFeature: 'Inner orbital rings and atmospheric glow',
    },
    {
      stageNumber: 3,
      id: 'flourishing_development',
      name: 'Solar System Rising',
      subtitle: 'Expanding Planetary Orbits',
      minMinutes: 360,
      minPoints: 360,
      description:
        'Sustained deep focus brings multiple worlds into continuous revolution with distinct atmospheres and speeds.',
      botanicalFeature: 'Multi-planet orbital harmony and sunlit terminators',
    },
    {
      stageNumber: 4,
      id: 'mature_tree',
      name: 'Radiant Horizon',
      subtitle: 'Deepening Cosmic System',
      minMinutes: 840,
      minPoints: 840,
      description:
        'Fourteen hours of verified focus build a vivid, dimensional solar system stretching steadily outward.',
      botanicalFeature: 'Gas giants, dust belts, and glowing orbital rims',
    },
    {
      stageNumber: 5,
      id: 'grand_flourish',
      name: 'Infinite Universe',
      subtitle: 'Unbounded Planetary Expansion',
      minMinutes: 1800,
      minPoints: 1800,
      description:
        'Thirty hours of verified study mastery — and your living universe continues generating new worlds forever without limit.',
      botanicalFeature: 'Endless exoplanet frontier orbiting the central Sun',
    },
  ] as FlourishStageDefinition[],
  forestMilestones: [
    {
      id: 'first_tree',
      title: 'Solar Ignition',
      subtitle: 'Central Sun Awakened',
      minHours: 0,
      minMinutes: 0,
      minPoints: 0,
      description: 'Every focused second powers your living solar universe.',
    },
    {
      id: 'growing_tree',
      title: 'Early Orbit',
      subtitle: 'Momentum Building',
      minHours: 2,
      minMinutes: 120,
      minPoints: 120,
      description: 'Two hours of verified focus prepare your very first orbiting world.',
    },
    {
      id: 'flourishing_canopy',
      title: 'Twin Worlds',
      subtitle: 'Expanding Inner Orbits',
      minHours: 6,
      minMinutes: 360,
      minPoints: 360,
      description: 'Six hours place two distinct planets into continuous orbit around your Sun.',
    },
    {
      id: 'mature_tree',
      title: 'Radiant System',
      subtitle: 'Multi-World Harmony',
      minHours: 14,
      minMinutes: 840,
      minPoints: 840,
      description: 'Fourteen hours expand your solar system across diverse rocky and oceanic worlds.',
    },
    {
      id: 'expanding_forest',
      title: 'Exoplanet Frontier',
      subtitle: 'Beyond the First Eight Worlds',
      minHours: 30,
      minMinutes: 1800,
      minPoints: 1800,
      description: 'Ten planets orbit your Sun as procedural exoplanets keep emerging indefinitely.',
    },
    {
      id: 'thriving_forest',
      title: 'Expanding Universe',
      subtitle: 'Dozens of Orbiting Worlds',
      minHours: 100,
      minMinutes: 6000,
      minPoints: 6000,
      description: 'One hundred hours of cumulative study illuminate a vast multi-zone solar system.',
    },
    {
      id: 'ancient_forest',
      title: 'Deep Orbital Cosmos',
      subtitle: 'Hundreds of Living Planets',
      minHours: 500,
      minMinutes: 30000,
      minPoints: 30000,
      description: 'Five hundred hours sustain a sweeping cosmic expanse orbiting one central star.',
    },
    {
      id: 'legendary_ecosystem',
      title: 'Legendary Universe',
      subtitle: 'Timeless Infinite Cosmos',
      minHours: 1000,
      minMinutes: 60000,
      minPoints: 60000,
      description: 'One thousand hours achieved — and new planets keep generating every 3 hours forever.',
    },
  ] as ForestMilestoneDefinition[],
  environments: [
    {
      id: 'forest_clearing',
      label: 'Deep Void',
      description: 'Crisp midnight cosmos highlighting every glowing orbit.',
      unlockPoints: 0,
      unlockLabel: 'Available from start',
    },
    {
      id: 'botanical_dawn',
      label: 'Stellar Dawn',
      description: 'Warm rose-gold cosmic dust along the far horizon.',
      unlockPoints: 120,
      unlockLabel: 'Unlocks at 2h study',
    },
    {
      id: 'mountain_mist',
      label: 'Nebula Haze',
      description: 'Layered sapphire and violet deep-space glow.',
      unlockPoints: 360,
      unlockLabel: 'Unlocks at 6h study',
    },
    {
      id: 'night_conservatory',
      label: 'Observatory Night',
      description: 'High-contrast deep-space view with bright starlight.',
      unlockPoints: 840,
      unlockLabel: 'Unlocks at 14h study',
    },
  ] as FlourishCosmeticOption<FlourishEnvironmentId>[],
  foliageStyles: [
    {
      id: 'emerald_canopy',
      label: 'Solar Gold',
      description: 'Natural golden-white corona and clear deep-space tones.',
      unlockPoints: 0,
      unlockLabel: 'Available from start',
    },
    {
      id: 'spring_blossom',
      label: 'Rose Nebula',
      description: 'Delicate rose-gold solar corona accent.',
      unlockPoints: 120,
      unlockLabel: 'Unlocks at 2h study',
    },
    {
      id: 'autumn_amber',
      label: 'Amber Flare',
      description: 'Rich molten amber radiance surrounding the central Sun.',
      unlockPoints: 360,
      unlockLabel: 'Unlocks at 6h study',
    },
    {
      id: 'moonlit_jade',
      label: 'Starlight Cyan',
      description: 'Cool electric-cyan atmospheric solar halo.',
      unlockPoints: 1800,
      unlockLabel: 'Unlocks at 30h study',
    },
  ] as FlourishCosmeticOption<FlourishFoliageId>[],
  seasons: [
    {
      id: 'spring',
      label: 'Aurora',
      description: 'Balanced starlight and crisp planetary contrast.',
      unlockPoints: 0,
      unlockLabel: 'Available from start',
    },
    {
      id: 'summer',
      label: 'Solstice',
      description: 'Warm golden radiance across the inner orbits.',
      unlockPoints: 240,
      unlockLabel: 'Unlocks at 4h study',
    },
    {
      id: 'autumn',
      label: 'Amber',
      description: 'Copper-tinted cosmic dust glow.',
      unlockPoints: 600,
      unlockLabel: 'Unlocks at 10h study',
    },
    {
      id: 'winter',
      label: 'Glacial',
      description: 'Crisp blue-silver deep-space clarity.',
      unlockPoints: 1200,
      unlockLabel: 'Unlocks at 20h study',
    },
  ] as FlourishCosmeticOption<FlourishSeasonId>[],
};

function createDynamicHorizonMilestone(hours: number): ForestMilestoneDefinition {
  const safeHours = Math.max(1000, Math.floor(hours));
  return {
    id: `eternal_sanctuary_${safeHours}h`,
    title: `Cosmic Horizon · ${safeHours.toLocaleString()}h`,
    subtitle: 'Infinite Planetary Expansion',
    minHours: safeHours,
    minMinutes: safeHours * 60,
    minPoints: safeHours * 60,
    description: `Over ${safeHours.toLocaleString()} lifetime hours of deep focus — new worlds keep joining your universe without limit.`,
    isDynamic: true,
  };
}

export function getForestMilestoneForHours(totalHours: number): {
  current: ForestMilestoneDefinition;
  next: ForestMilestoneDefinition;
} {
  const safeHours = Math.max(0, totalHours);
  let current = FLOURISH_CONFIG.forestMilestones[0];
  let nextIdx = 1;

  for (let i = 0; i < FLOURISH_CONFIG.forestMilestones.length; i++) {
    const m = FLOURISH_CONFIG.forestMilestones[i];
    if (safeHours >= m.minHours) {
      current = m;
      nextIdx = i + 1;
    }
  }

  if (nextIdx < FLOURISH_CONFIG.forestMilestones.length) {
    return {
      current,
      next: FLOURISH_CONFIG.forestMilestones[nextIdx],
    };
  }

  // Beyond 1,000h: infinite dynamically scaled sanctuary milestones (2,500h, 5,000h, 10,000h, 15,000h, ...)
  if (safeHours < 2500) {
    return {
      current,
      next: createDynamicHorizonMilestone(2500),
    };
  }
  if (safeHours < 5000) {
    return {
      current: createDynamicHorizonMilestone(2500),
      next: createDynamicHorizonMilestone(5000),
    };
  }
  const step = 5000;
  const currentBucket = Math.floor(safeHours / step) * step;
  return {
    current: createDynamicHorizonMilestone(currentBucket),
    next: createDynamicHorizonMilestone(currentBucket + step),
  };
}

export interface InfiniteFlourishMetrics {
  totalValidSeconds: number;
  totalHours: number;
  /** Smooth 0→1 curve capturing rapid visible early/mid growth (1s → 100h) */
  coreMaturity: number;
  /** Unbounded logarithmic richness factor: 0 at 0h, ~1.55 at 35h, 2.0 at 100h, 3.0 at 1000h, 4.0 at 10000h+ */
  macroRichness: number;
  /** Unbounded Ecosystem Level (never capped) */
  ecosystemLevel: number;
  /** Continuous scale of primary tree height (bounded cleanly inside SVG viewBox) */
  primaryHeightScale: number;
  /** Continuous trunk width in SVG px */
  trunkBaseWidth: number;
  /** Continuous canopy expansion factor */
  canopyScale: number;
  /** Continuous lateral limb extension (0→1+) */
  branchExpansion: number;
  /** Continuous leaf density factor (0→1) */
  leafDensity: number;
  /** Continuous blossom/sanctuary accent visibility (0→1) */
  blossomIntensity: number;
  /** Continuous forest expansion factor (0→1 for 0h → 1000h+, plus deepForestFactor beyond) */
  forestExpansion: number;
  /** Unbounded deeper ecosystem factor beyond 30h (keeps enriching at 100h, 500h, 1000h, 5000h, 10000h+) */
  deepForestFactor: number;
  /** Bounded visible companion tree slot count (max 14 SVG groups for smooth 60fps performance) */
  companionTreeCount: number;
  /** Bounded shrub/bush cluster count (max 12 SVG groups) */
  bushCount: number;
  /** Bounded wildflower/fern count (max 16 SVG accents) */
  floraCount: number;
  /** Ambient canopy glow/aura intensity (0→1, grows subtly with deepForestFactor) */
  auraIntensity: number;
  /** Current & next Forest Milestone (always has a next milestone — unlimited!) */
  currentMilestone: ForestMilestoneDefinition;
  nextMilestone: ForestMilestoneDefinition;
  /** Continuous 0–100 progress percentage toward the next Forest Milestone */
  milestoneProgressPct: number;
  /** Remaining hours to the next milestone */
  hoursToNextMilestone: number;
  /** Total cumulative saplings earned (1 new sapling every 3 valid focus hours, unlimited) */
  earnedSaplingCount: number;
  /** Remainder valid seconds carried forward toward the next 3-hour sapling (0..10799) */
  saplingProgressSeconds: number;
  /** Valid seconds remaining until the next sapling grows */
  saplingRemainingSeconds: number;
  /** Progress percentage (0–100) toward the next sapling */
  saplingProgressPct: number;
}

/**
 * Computes continuous, unbounded botanical growth metrics from cumulative valid
 * study seconds. Every single second visibly adjusts proportions smoothly — zero
 * discrete stage caps or hard resets.
 */
export function computeInfiniteFlourishMetrics(totalValidSeconds: number): InfiniteFlourishMetrics {
  const safeSeconds = Math.max(0, totalValidSeconds);
  const totalHours = safeSeconds / 3600;

  // Smooth continuous maturity curve that produces unmistakable visual change
  // from seconds/minutes up through 100+ hours
  const earlyCurve = 1 - Math.exp(-totalHours / 16);
  const microBoost = 1 - Math.exp(-safeSeconds / 2400); // noticeable movement in first 40 minutes
  const coreMaturity = Math.min(1, earlyCurve * 0.88 + microBoost * 0.12);

  // Unbounded logarithmic richness factor that keeps rising at 100h, 500h, 1000h, 5000h, 10000h+
  const macroRichness = Math.log10(1 + totalHours);

  // Unbounded Ecosystem Level: matches Stages 1-5 up to 30h, then grows indefinitely
  let ecosystemLevel = 1;
  if (totalHours >= 30) {
    ecosystemLevel = 5 + Math.floor(Math.sqrt((totalHours - 30) / 8));
  } else if (totalHours >= 14) {
    ecosystemLevel = 4;
  } else if (totalHours >= 6) {
    ecosystemLevel = 3;
  } else if (totalHours >= 2) {
    ecosystemLevel = 2;
  } else {
    ecosystemLevel = 1;
  }

  // Smooth continuous primary tree geometry (stays elegantly framed inside viewBox="0 0 380 290")
  const primaryHeightScale = Math.min(1.06, 0.34 + 0.56 * coreMaturity + 0.032 * macroRichness);
  const trunkBaseWidth = Math.min(44, 4.5 + 24 * coreMaturity + 3.6 * macroRichness);
  const canopyScale = Math.min(1.18, 0.28 + 0.68 * coreMaturity + 0.052 * macroRichness);
  const branchExpansion = Math.min(1.15, 0.08 + 0.92 * earlyCurve + 0.035 * macroRichness);
  const leafDensity = Math.min(1, 0.2 + 0.62 * coreMaturity + 0.05 * macroRichness);

  // Blossoms softly emerge past ~12h and enrich endlessly into ancient/legendary tiers
  const blossomIntensity =
    totalHours <= 10
      ? Math.max(0, (totalHours - 4) / 24)
      : Math.min(1, 0.25 + (macroRichness - 1) * 0.28);

  // Forest expansion around the primary tree (starts subtle after ~1h, expands strongly after 15h–1000h+)
  const forestExpansion =
    totalHours <= 0.5
      ? 0
      : Math.min(1, Math.log10(1 + (totalHours - 0.5) / 14) / Math.log10(1 + 999.5 / 14));

  // Unbounded extra richness beyond 30h (keeps evolving at 100h, 500h, 1000h, 5000h, 10000h)
  const deepForestFactor = totalHours <= 30 ? 0 : Math.log10(1 + (totalHours - 30) / 70);

  // Bounded DOM counts for rock-solid performance even at 10,000+ hours
  const companionTreeCount =
    totalHours < 3
      ? 0
      : Math.min(14, Math.floor(1 + forestExpansion * 13));
  const bushCount =
    totalHours < 1.5
      ? 0
      : Math.min(12, Math.floor(1 + forestExpansion * 11));
  const floraCount =
    totalHours < 0.2
      ? 0
      : Math.min(16, Math.floor(1 + Math.min(1, macroRichness / 3.2) * 15));

  const auraIntensity = Math.min(0.65, 0.14 + 0.18 * coreMaturity + 0.09 * deepForestFactor);

  const { current: currentMilestone, next: nextMilestone } = getForestMilestoneForHours(totalHours);
  const spanHours = Math.max(0.001, nextMilestone.minHours - currentMilestone.minHours);
  const gainedHours = Math.max(0, totalHours - currentMilestone.minHours);
  const milestoneProgressPct = Math.min(
    100,
    Math.max(0, Math.round((gainedHours / spanHours) * 1000) / 10)
  );
  const hoursToNextMilestone = Math.max(0, nextMilestone.minHours - totalHours);

  // Every 3 hours (10,800s) of valid lifetime focus time generates 1 permanent sapling.
  // Remainder seconds carry forward forever with no cap or reset.
  const earnedSaplingCount = Math.floor(safeSeconds / SAPLING_INTERVAL_SECONDS);
  const saplingProgressSeconds = safeSeconds % SAPLING_INTERVAL_SECONDS;
  const saplingRemainingSeconds = SAPLING_INTERVAL_SECONDS - saplingProgressSeconds;
  const saplingProgressPct = Math.min(
    100,
    Math.max(0, Math.round((saplingProgressSeconds / SAPLING_INTERVAL_SECONDS) * 1000) / 10)
  );

  return {
    totalValidSeconds: safeSeconds,
    totalHours,
    coreMaturity,
    macroRichness,
    ecosystemLevel,
    primaryHeightScale,
    trunkBaseWidth,
    canopyScale,
    branchExpansion,
    leafDensity,
    blossomIntensity,
    forestExpansion,
    deepForestFactor,
    companionTreeCount,
    bushCount,
    floraCount,
    auraIntensity,
    currentMilestone,
    nextMilestone,
    milestoneProgressPct,
    hoursToNextMilestone,
    earnedSaplingCount,
    saplingProgressSeconds,
    saplingRemainingSeconds,
    saplingProgressPct,
  };
}

export function createInitialFlourishState(nowIso: string = new Date().toISOString()): FlourishState {
  return {
    id: 'flourish_state',
    cumulativeValidSeconds: 0,
    growthPoints: 0,
    currentStage: 'seedling',
    highestStageReached: 1,
    selectedEnvironment: 'forest_clearing',
    selectedEnvironmentMode: 'night',
    selectedFoliage: 'emerald_canopy',
    selectedSeason: 'spring',
    saplingCount: 0,
    celebratedChapterIds: [],
    discoveredCosmicIds: ['sun'],
    awardedSessionSeconds: {},
    stageUnlockDates: {
      seedling: nowIso,
    },
    achievedForestMilestones: {
      first_tree: nowIso,
    },
    updatedAt: nowIso,
  };
}

export function getStageForPoints(points: number): FlourishStageDefinition {
  let matched = FLOURISH_CONFIG.stages[0];
  for (const stage of FLOURISH_CONFIG.stages) {
    if (points >= stage.minPoints) {
      matched = stage;
    }
  }
  return matched;
}

export function getUnlockedCosmetics(points: number): {
  environments: FlourishEnvironmentId[];
  foliageStyles: FlourishFoliageId[];
  seasons: FlourishSeasonId[];
} {
  return {
    environments: FLOURISH_CONFIG.environments
      .filter((e) => points >= e.unlockPoints)
      .map((e) => e.id),
    foliageStyles: FLOURISH_CONFIG.foliageStyles
      .filter((f) => points >= f.unlockPoints)
      .map((f) => f.id),
    seasons: FLOURISH_CONFIG.seasons
      .filter((s) => points >= s.unlockPoints)
      .map((s) => s.id),
  };
}

export interface FlourishProgressSummary {
  stage: FlourishStageDefinition;
  nextStage: FlourishStageDefinition | null;
  growthPoints: number;
  cumulativeValidSeconds: number;
  progressToNextPct: number;
  pointsNeededForNext: number;
  minutesNeededForNext: number;
  unlockedEnvironments: FlourishEnvironmentId[];
  unlockedFoliage: FlourishFoliageId[];
  unlockedSeasons: FlourishSeasonId[];
  infinite: InfiniteFlourishMetrics;
}

export function computeFlourishProgress(
  state: FlourishState,
  liveExtraValidSeconds = 0
): FlourishProgressSummary {
  const effectiveValidSeconds =
    Math.max(0, state.cumulativeValidSeconds || 0) + Math.max(0, liveExtraValidSeconds);
  const effectivePoints = Math.max(
    state.growthPoints || 0,
    Math.floor(effectiveValidSeconds / 60) * FLOURISH_CONFIG.growthPointsPerMinute
  );

  const stage = getStageForPoints(effectivePoints);
  const nextIndex = FLOURISH_CONFIG.stages.findIndex((s) => s.id === stage.id) + 1;
  const nextStage =
    nextIndex < FLOURISH_CONFIG.stages.length ? FLOURISH_CONFIG.stages[nextIndex] : null;

  const infinite = computeInfiniteFlourishMetrics(effectiveValidSeconds);

  let progressToNextPct = infinite.milestoneProgressPct;
  let pointsNeededForNext = Math.max(
    0,
    infinite.nextMilestone.minPoints - effectivePoints
  );
  let minutesNeededForNext = Math.max(
    0,
    infinite.nextMilestone.minMinutes - Math.floor(effectiveValidSeconds / 60)
  );

  if (nextStage) {
    const span = Math.max(1, nextStage.minPoints - stage.minPoints);
    const gained = Math.max(0, effectivePoints - stage.minPoints);
    progressToNextPct = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));
    pointsNeededForNext = Math.max(0, nextStage.minPoints - effectivePoints);
    minutesNeededForNext = Math.max(
      0,
      nextStage.minMinutes - Math.floor(effectiveValidSeconds / 60)
    );
  }

  const unlocked = getUnlockedCosmetics(effectivePoints);

  return {
    stage,
    nextStage,
    growthPoints: effectivePoints,
    cumulativeValidSeconds: effectiveValidSeconds,
    progressToNextPct,
    pointsNeededForNext,
    minutesNeededForNext,
    unlockedEnvironments: unlocked.environments,
    unlockedFoliage: unlocked.foliageStyles,
    unlockedSeasons: unlocked.seasons,
    infinite,
  };
}

/**
 * Deterministically reconciles persisted FLOURISH state against all stored valid
 * study sessions (`durationSeconds >= minValidSessionSeconds`) and optionally
 * orphaned focus Pomodoro records without ever double-counting duplicates or
 * regressing lifetime growth. Break sessions, paused time, and sub-minute
 * sessions are excluded.
 */
export function reconcileFlourishWithSessions(
  current: FlourishState | null | undefined,
  sessions: StudySession[],
  nowIso: string = new Date().toISOString(),
  pomodoroRecords?: PomodoroRecord[]
): {
  nextState: FlourishState;
  changed: boolean;
  newlyUnlockedStage: FlourishStageDefinition | null;
  newlyUnlockedMilestone: ForestMilestoneDefinition | null;
} {
  const base = current
    ? {
        ...createInitialFlourishState(nowIso),
        ...current,
        awardedSessionSeconds: { ...(current.awardedSessionSeconds || {}) },
        stageUnlockDates: { ...(current.stageUnlockDates || { seedling: nowIso }) },
        achievedForestMilestones: {
          ...(current.achievedForestMilestones || { first_tree: nowIso }),
        },
      }
    : createInitialFlourishState(nowIso);

  const awardedMap: Record<string, number> = { ...base.awardedSessionSeconds };
  let changed = !current;
  let totalValidSeconds = 0;

  // 1. Deduplicate StudySessions strictly by id
  const sessionMap = new Map<string, StudySession>();
  for (const s of sessions) {
    if (!s || !s.id) continue;
    const prev = sessionMap.get(s.id);
    if (!prev || (s.durationSeconds || 0) > (prev.durationSeconds || 0)) {
      sessionMap.set(s.id, s);
    }
  }

  for (const s of sessionMap.values()) {
    const dur = Math.max(0, Math.floor(s.durationSeconds || 0));
    if (dur < FLOURISH_CONFIG.minValidSessionSeconds) continue;
    const prevCredited = awardedMap[s.id] || 0;
    if (dur > prevCredited) {
      awardedMap[s.id] = dur;
      changed = true;
    }
  }

  // 2. Include any historical focus PomodoroRecords that have no matching StudySession
  // (never counts breaks; never double-counts `pomrec_<sessionId>` against `<sessionId>`).
  if (pomodoroRecords && pomodoroRecords.length > 0) {
    for (const p of pomodoroRecords) {
      if (!p || !p.id || p.mode !== 'focus') continue;
      const canonicalId = p.id.startsWith('pomrec_') ? p.id.slice('pomrec_'.length) : p.id;
      if (sessionMap.has(canonicalId) || sessionMap.has(p.id)) continue;
      const dur = Math.max(0, Math.floor(p.durationSeconds || 0));
      if (dur < FLOURISH_CONFIG.minValidSessionSeconds) continue;
      const prevCredited = awardedMap[canonicalId] || 0;
      if (dur > prevCredited) {
        awardedMap[canonicalId] = dur;
        changed = true;
      }
    }
  }

  for (const creditedSec of Object.values(awardedMap)) {
    if (creditedSec >= FLOURISH_CONFIG.minValidSessionSeconds) {
      totalValidSeconds += creditedSec;
    }
  }

  // Never regress cumulative time if state already held a higher verified total
  const finalValidSeconds = Math.max(base.cumulativeValidSeconds || 0, totalValidSeconds);
  const nextPoints =
    Math.floor(finalValidSeconds / 60) * FLOURISH_CONFIG.growthPointsPerMinute;
  const totalHours = finalValidSeconds / 3600;
  const resolvedStage = getStageForPoints(nextPoints);
  const prevStageNumber = base.highestStageReached || 1;
  const nextHighest = Math.max(prevStageNumber, resolvedStage.stageNumber) as 1 | 2 | 3 | 4 | 5;

  let newlyUnlockedStage: FlourishStageDefinition | null = null;
  const nextStageUnlockDates = { ...base.stageUnlockDates };
  for (const stageDef of FLOURISH_CONFIG.stages) {
    if (nextPoints >= stageDef.minPoints && !nextStageUnlockDates[stageDef.id]) {
      nextStageUnlockDates[stageDef.id] = nowIso;
    }
  }

  if (resolvedStage.stageNumber > prevStageNumber) {
    newlyUnlockedStage = resolvedStage;
    changed = true;
  }

  // Track Forest Milestones (including post-1000h dynamic sanctuary milestones)
  const nextMilestones = { ...(base.achievedForestMilestones || {}) };
  let newlyUnlockedMilestone: ForestMilestoneDefinition | null = null;
  for (const m of FLOURISH_CONFIG.forestMilestones) {
    if (totalHours >= m.minHours && !nextMilestones[m.id]) {
      nextMilestones[m.id] = nowIso;
      changed = true;
      if (m.minHours > 0) {
        newlyUnlockedMilestone = m;
      }
    }
  }
  const { current: dynamicCurrent } = getForestMilestoneForHours(totalHours);
  if (dynamicCurrent.isDynamic && !nextMilestones[dynamicCurrent.id]) {
    nextMilestones[dynamicCurrent.id] = nowIso;
    changed = true;
    newlyUnlockedMilestone = dynamicCurrent;
  }

  if (
    finalValidSeconds !== base.cumulativeValidSeconds ||
    nextPoints !== base.growthPoints ||
    resolvedStage.id !== base.currentStage ||
    nextHighest !== base.highestStageReached
  ) {
    changed = true;
  }

  const unlocked = getUnlockedCosmetics(nextPoints);
  const safeEnv = unlocked.environments.includes(base.selectedEnvironment)
    ? base.selectedEnvironment
    : 'forest_clearing';
  const safeFoliage = unlocked.foliageStyles.includes(base.selectedFoliage)
    ? base.selectedFoliage
    : 'emerald_canopy';
  const safeSeason = unlocked.seasons.includes(base.selectedSeason)
    ? base.selectedSeason
    : 'spring';

  const derivedSaplings = Math.floor(finalValidSeconds / SAPLING_INTERVAL_SECONDS);
  const nextSaplingCount = Math.max(base.saplingCount || 0, derivedSaplings);
  const safeEnvironmentMode =
    base.selectedEnvironmentMode === 'day' ||
    base.selectedEnvironmentMode === 'morning' ||
    base.selectedEnvironmentMode === 'night'
      ? base.selectedEnvironmentMode
      : 'night';
  const safeCelebratedIds = Array.isArray(base.celebratedChapterIds)
    ? Array.from(new Set(base.celebratedChapterIds.filter((id): id is string => typeof id === 'string')))
    : [];

  if (nextSaplingCount !== (base.saplingCount || 0)) {
    changed = true;
  }

  const reconciledPlanets = reconcilePersistedPlanets(
    base.discoveredPlanets,
    nextSaplingCount,
    nowIso
  );
  if (reconciledPlanets.changed || base.totalPlanetsUnlocked !== nextSaplingCount) {
    changed = true;
  }

  const nextState: FlourishState = {
    ...base,
    id: 'flourish_state',
    cumulativeValidSeconds: finalValidSeconds,
    growthPoints: nextPoints,
    currentStage: resolvedStage.id,
    highestStageReached: nextHighest,
    selectedEnvironment: safeEnv,
    selectedEnvironmentMode: safeEnvironmentMode,
    selectedFoliage: safeFoliage,
    selectedSeason: safeSeason,
    saplingCount: nextSaplingCount,
    celebratedChapterIds: safeCelebratedIds,
    discoveredCosmicIds: Array.isArray(base.discoveredCosmicIds)
      ? Array.from(new Set(base.discoveredCosmicIds.filter((id): id is string => typeof id === 'string')))
      : undefined,
    discoveredPlanets: reconciledPlanets.records,
    totalPlanetsUnlocked: nextSaplingCount,
    awardedSessionSeconds: awardedMap,
    stageUnlockDates: nextStageUnlockDates,
    achievedForestMilestones: nextMilestones,
    updatedAt: changed ? nowIso : base.updatedAt,
  };

  return { nextState, changed, newlyUnlockedStage, newlyUnlockedMilestone };
}
