import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  HelpCircle,
  Lock,
  Moon,
  Orbit,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  computeFlourishProgress,
  FLOURISH_CONFIG,
} from '../../constants/flourish';
import {
  computeUniverseProgress,
  formatDiscoveryRemaining,
  generatePlanet,
  ProceduralPlanet,
} from '../../constants/universe';
import { useStudy } from '../../context/StudyContext';
import {
  FlourishEnvironmentId,
  FlourishEnvironmentMode,
  FlourishFoliageId,
  FlourishSeasonId,
  FlourishState,
} from '../../types/study';
import { formatDurationCompact } from '../../utils/time';
import {
  CameraControlApi,
  LivingUniverse3D,
  PlanetBirthAnimation,
} from './LivingUniverse3D';

interface FlourishTreeProps {
  flourishState: FlourishState;
  elapsedSessionSeconds: number;
  liveExtraFocusSeconds?: number;
  targetSessionSeconds: number;
  isRunning: boolean;
  isPaused: boolean;
  mode: 'focus' | 'break';
  onSelectCosmetics: (patch: {
    selectedEnvironment?: FlourishEnvironmentId;
    selectedEnvironmentMode?: FlourishEnvironmentMode;
    selectedFoliage?: FlourishFoliageId;
    selectedSeason?: FlourishSeasonId;
  }) => Promise<void>;
}

const SEEN_PLANET_COUNT_KEY = 'lumora_seen_planet_count_v2';
const DISCOVERY_TOAST_MS = 6500;

function readSeenPlanetCount(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SEEN_PLANET_COUNT_KEY);
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  } catch {
    return null;
  }
}

function writeSeenPlanetCount(count: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEEN_PLANET_COUNT_KEY, String(Math.max(0, Math.floor(count))));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function formatHoursCompact(hours: number): string {
  if (hours >= 100) return `${Math.floor(hours).toLocaleString()}h`;
  if (hours >= 10) return `${hours.toFixed(1)}h`;
  return `${hours.toFixed(2)}h`;
}

const ENVIRONMENT_MODES: Array<{
  id: FlourishEnvironmentMode;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'morning', label: 'Morning', Icon: Sunrise },
  { id: 'day', label: 'Day', Icon: Sun },
  { id: 'night', label: 'Night', Icon: Moon },
];

interface DiscoveryToastState {
  eventId: string;
  planetNumber: number;
  name: string;
  categoryLabel: string;
}

export const FlourishTree: React.FC<FlourishTreeProps> = ({
  flourishState,
  elapsedSessionSeconds,
  liveExtraFocusSeconds = 0,
  targetSessionSeconds,
  isRunning,
  isPaused,
  mode,
  onSelectCosmetics,
}) => {
  const [panelMode, setPanelMode] = useState<'none' | 'customize' | 'guide'>('none');
  const [hudExpanded, setHudExpanded] = useState(true);
  const [focusedPlanet, setFocusedPlanet] = useState<ProceduralPlanet | null>(null);
  const [discoveryToast, setDiscoveryToast] = useState<DiscoveryToastState | null>(null);
  const [birthEvent, setBirthEvent] = useState<PlanetBirthAnimation | null>(null);
  const cameraApiRef = useRef<CameraControlApi | null>(null);
  const { rainCelebration, dismissRainCelebration } = useStudy();

  // Only valid focus time contributes toward cumulative study totals; breaks & paused time do not count.
  const effectiveLiveSeconds = mode === 'focus' ? Math.max(0, liveExtraFocusSeconds) : 0;

  const summary = useMemo(
    () => computeFlourishProgress(flourishState, effectiveLiveSeconds),
    [flourishState, effectiveLiveSeconds]
  );
  const inf = summary.infinite;

  const universe = useMemo(
    () => computeUniverseProgress(summary.cumulativeValidSeconds),
    [summary.cumulativeValidSeconds]
  );

  // Duplicate-free planet birth tracking: silently backfill on initial load/migration
  // so refreshing never replays discovery animations for previously unlocked planets.
  const lastSeenCountRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const currentCount = universe.totalPlanetsUnlocked;
    if (lastSeenCountRef.current === null) {
      const persistedSeen = readSeenPlanetCount() ?? 0;
      const persistedDbCount = flourishState.totalPlanetsUnlocked ?? 0;
      const baseline = Math.max(currentCount, persistedSeen, persistedDbCount);
      lastSeenCountRef.current = baseline;
      writeSeenPlanetCount(baseline);
      return;
    }

    if (currentCount <= lastSeenCountRef.current) return;

    // A brand-new planet (or planets) just unlocked live!
    const newest = generatePlanet(currentCount);
    lastSeenCountRef.current = currentCount;
    writeSeenPlanetCount(currentCount);

    const eventId = `planet_birth_${currentCount}_${Date.now()}`;
    setBirthEvent({
      eventId,
      planetNumber: currentCount,
      triggeredAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    });
    setDiscoveryToast({
      eventId,
      planetNumber: currentCount,
      name: newest.name,
      categoryLabel: newest.categoryLabel,
    });

    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setDiscoveryToast((prev) => (prev?.eventId === eventId ? null : prev));
    }, DISCOVERY_TOAST_MS);
  }, [universe.totalPlanetsUnlocked, flourishState.totalPlanetsUnlocked]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const season = flourishState.selectedSeason || 'spring';
  const activeMode: FlourishEnvironmentMode =
    flourishState.selectedEnvironmentMode === 'day' ||
    flourishState.selectedEnvironmentMode === 'morning' ||
    flourishState.selectedEnvironmentMode === 'night'
      ? flourishState.selectedEnvironmentMode
      : 'night';

  const milestoneRemainingLabel =
    inf.hoursToNextMilestone >= 1
      ? `${inf.hoursToNextMilestone >= 10 ? Math.ceil(inf.hoursToNextMilestone).toLocaleString() : inf.hoursToNextMilestone.toFixed(1)}h more to ${inf.nextMilestone.title}`
      : `${Math.max(1, Math.ceil(inf.hoursToNextMilestone * 60))}m more to ${inf.nextMilestone.title}`;

  const modeLabel = `${activeMode[0].toUpperCase()}${activeMode.slice(1)}`;
  const sessionRatioPct = Math.min(
    100,
    Math.round((elapsedSessionSeconds / Math.max(1, targetSessionSeconds)) * 100)
  );

  // Pick a compact, meaningful slice of unlocked worlds to browse (no fixed 8 limit!)
  const browsePlanets = useMemo(() => {
    const total = universe.unlockedPlanets.length;
    if (total === 0) return [];
    if (total <= 12) return universe.unlockedPlanets;
    // Show first 4 iconic + most recent 8 worlds
    return [
      ...universe.unlockedPlanets.slice(0, 4),
      ...universe.unlockedPlanets.slice(Math.max(4, total - 8)),
    ];
  }, [universe.unlockedPlanets]);

  const planetPlural = universe.totalPlanetsUnlocked === 1 ? 'Planet' : 'Planets';

  return (
    <div className="w-full flex flex-col space-y-4">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#22C55E]">
            <Orbit className="w-3.5 h-3.5" />
            FLOURISH · Level {inf.ecosystemLevel}
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-[#F1F5F9] mt-0.5">
            {universe.currentStage.name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
            {universe.totalPlanetsUnlocked.toLocaleString()} {planetPlural} Orbiting · Unlimited Expansion
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPanelMode((m) => (m === 'customize' ? 'none' : 'customize'))}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
              panelMode === 'customize'
                ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                : 'border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]'
            }`}
            title="Customize FLOURISH cosmic lighting"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Customize
          </button>
          <button
            type="button"
            onClick={() => setPanelMode((m) => (m === 'guide' ? 'none' : 'guide'))}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
              panelMode === 'guide'
                ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                : 'border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8] hover:border-[#22C55E]'
            }`}
            title="View infinite planet discovery rules"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Guide
          </button>
        </div>
      </div>

      {/* Main 3D Infinite Living Solar Universe Viewport */}
      <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-[#1E3148] bg-[#030612]">
        {/* Top-Right Manual Environment Mode Switcher (solid rgba surface, no backdrop-blur over WebGL) */}
        <div
          className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-0.5 rounded-lg bg-[#080E1A]/90 border border-white/15 p-0.5"
          role="group"
          aria-label="FLOURISH environment mode"
        >
          {ENVIRONMENT_MODES.map(({ id, label, Icon }) => {
            const active = activeMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => void onSelectCosmetics({ selectedEnvironmentMode: id })}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#22C55E] text-[#052E16]'
                    : 'text-slate-200/85 hover:text-white hover:bg-white/10'
                }`}
                aria-pressed={active}
                title={`Switch universe lighting to ${label} mode`}
              >
                <Icon className="w-3 h-3" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Minimal Top-Left Planet Discovery Toast OR Focused Planet Badge OR Starlight Shower Badge */}
        {discoveryToast ? (
          <div
            className="absolute top-2.5 left-2.5 z-20 max-w-[66%] rounded-lg bg-[#071022]/95 border border-amber-300/50 px-2.5 py-1.5 text-left shadow-lg"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-300">
                  <Sparkles className="w-2.5 h-2.5 shrink-0" />
                  <span>New Planet Discovered</span>
                </div>
                <p className="text-[11px] font-semibold text-slate-100 leading-snug mt-0.5 truncate">
                  {discoveryToast.name.toUpperCase()} — Planet #{discoveryToast.planetNumber.toLocaleString()}
                </p>
                <p className="text-[10px] text-sky-200/80 truncate">{discoveryToast.categoryLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setDiscoveryToast(null)}
                className="text-slate-400 hover:text-white shrink-0 mt-0.5"
                aria-label="Dismiss planet discovery notification"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        ) : focusedPlanet ? (
          <div className="absolute top-2.5 left-2.5 z-10 max-w-[46%] rounded-lg bg-[#071022]/92 border border-sky-400/40 px-2 py-1 text-left">
            <div className="flex items-start justify-between gap-1.5">
              <div className="min-w-0">
                <div className="text-[9px] font-bold uppercase tracking-wider text-sky-300 truncate">
                  #{focusedPlanet.planetNumber.toLocaleString()} · {focusedPlanet.categoryLabel}
                </div>
                <p className="text-[11px] font-semibold text-white truncate">{focusedPlanet.name}</p>
                <p className="text-[9px] text-slate-300 truncate">
                  {focusedPlanet.unlockHours.toLocaleString()}h · {focusedPlanet.orbitZoneLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFocusedPlanet(null);
                  cameraApiRef.current?.resetOverview();
                }}
                className="text-slate-300 hover:text-white p-0.5 shrink-0"
                title="Return to central Sun overview"
                aria-label="Return to Sun overview"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        ) : rainCelebration ? (
          <div className="absolute top-2.5 left-2.5 z-10 max-w-[60%] inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D33]/92 border border-sky-400/40 px-2.5 py-1 text-[10px] font-medium text-sky-100">
            <Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span className="truncate">Starlight Shower · {rainCelebration.chapterTitle}</span>
          </div>
        ) : null}

        {/* 3D WebGL Viewport Container */}
        <div className="relative w-full h-[320px] sm:h-[360px]">
          <LivingUniverse3D
            universe={universe}
            environmentMode={activeMode}
            foliageId={flourishState.selectedFoliage}
            seasonId={season}
            rainEvent={rainCelebration}
            birthEvent={birthEvent}
            focusedPlanetNumber={focusedPlanet?.planetNumber ?? null}
            onSelectPlanet={setFocusedPlanet}
            onRainFinished={dismissRainCelebration}
            cameraApiRef={cameraApiRef}
          />

          {/* Compact Collapsible Bottom Camera Dock (no backdrop-blur over WebGL!) */}
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
            <button
              type="button"
              onClick={() => setHudExpanded((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-t-md bg-[#080E1A]/90 border border-b-0 border-white/15 text-[9px] font-semibold uppercase tracking-wider text-slate-300 hover:text-white"
              aria-label={hudExpanded ? 'Hide camera controls' : 'Show camera controls'}
            >
              {hudExpanded ? <ChevronDown className="w-2.5 h-2.5" /> : <ChevronUp className="w-2.5 h-2.5" />}
              <span>{hudExpanded ? 'Controls' : 'Camera'}</span>
            </button>
            {hudExpanded && (
              <div className="inline-flex items-center gap-1 rounded-lg bg-[#080E1A]/92 border border-white/15 px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => cameraApiRef.current?.zoomIn()}
                  className="p-1 rounded hover:bg-white/10 text-slate-200 hover:text-white"
                  title="Zoom in"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => cameraApiRef.current?.zoomOut()}
                  className="p-1 rounded hover:bg-white/10 text-slate-200 hover:text-white"
                  title="Zoom out"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => cameraApiRef.current?.resetOverview()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-white/10 text-[10px] font-medium text-slate-200 hover:text-white"
                  title="Reset view to central Sun overview"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Overview</span>
                </button>
                {universe.totalPlanetsUnlocked > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      cameraApiRef.current?.focusPlanet(
                        Math.min(universe.totalPlanetsUnlocked, 36)
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-white/10 text-[10px] font-medium text-sky-300 hover:text-sky-200"
                    title="Focus latest orbiting world"
                  >
                    <Crosshair className="w-3 h-3" />
                    <span>Latest</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Status Caption Bar */}
        <div className="px-3.5 py-2.5 bg-[#080D14] border-t border-[#1E3148] flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
          <span className="truncate">
            {rainCelebration
              ? `Starlight shower celebrating "${rainCelebration.chapterTitle}"`
              : mode === 'break'
                ? `Recovery rest · Universe orbiting continuously · ${modeLabel}`
                : isPaused
                  ? `Timer paused · Orbits continue live · ${modeLabel}`
                  : isRunning
                    ? `Studying live · +${formatDurationCompact(elapsedSessionSeconds)} focus (${sessionRatioPct}%)`
                    : `Drag to orbit · Scroll to zoom · Click any planet to inspect`}
          </span>
          <span className="font-mono-tabular font-semibold text-[#22C55E] shrink-0">
            {summary.growthPoints.toLocaleString()} pts
          </span>
        </div>
      </div>

      {/* YOUR UNIVERSE — Dynamic Unlimited Planet Counter & Progress */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-[#F1F5F9]">
            <Compass className="w-3.5 h-3.5 text-[#22C55E]" />
            Your Universe
          </span>
          <span className="font-mono-tabular text-[11px] font-bold uppercase tracking-wide text-[#22C55E]">
            {universe.totalPlanetsUnlocked.toLocaleString()} {planetPlural.toUpperCase()} DISCOVERED
          </span>
        </div>

        {/* Next Planet Progress Bar (Remainder toward next 3-hour world ONLY — never capped!) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-medium text-slate-700 dark:text-[#F1F5F9] truncate">
              Next Discovery: Planet #{universe.nextPlanetNumber.toLocaleString()} —{' '}
              {universe.nextPlanet.name}
            </span>
            <span className="font-mono-tabular text-[11px] font-semibold text-amber-500 dark:text-amber-300 shrink-0">
              {universe.nextPlanetProgressPct.toFixed(1)}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#101B2A] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#22C55E] via-sky-400 to-indigo-400 transition-all duration-500"
              style={{ width: `${universe.nextPlanetProgressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums gap-2">
            <span>{formatDiscoveryRemaining(universe.remainingSecondsToNext)}</span>
            <span>
              Lifetime: {formatHoursCompact(universe.totalHours)} ({formatDurationCompact(summary.cumulativeValidSeconds)})
            </span>
          </div>
        </div>

        {/* Clickable Discovered Worlds Strip */}
        {browsePlanets.length > 0 && (
          <div className="pt-2 border-t border-slate-200/70 dark:border-[#1E3148] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-[#94A3B8]">
              <span className="uppercase font-semibold tracking-wider">Orbiting Worlds</span>
              <span>Click to focus camera</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {browsePlanets.map((p) => {
                const isFocused = focusedPlanet?.planetNumber === p.planetNumber;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setFocusedPlanet(p);
                      cameraApiRef.current?.focusPlanet(p.planetNumber);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                      isFocused
                        ? 'border-sky-400 bg-sky-500/15 text-sky-300'
                        : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#0C1625] text-slate-700 dark:text-slate-200 hover:border-[#22C55E]/70'
                    }`}
                    title={`#${p.planetNumber} ${p.name} (${p.categoryLabel}) — Unlocked at ${p.unlockHours}h`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: p.primaryColor }}
                    />
                    <span>{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Lifetime Universe Milestone Bar (Unlimited — zero forest/tree labels!) */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="font-medium text-slate-700 dark:text-[#F1F5F9] truncate">
            Cosmic Era · Level {inf.ecosystemLevel}
          </span>
          <span className="font-mono-tabular text-[11px] text-[#22C55E] font-semibold shrink-0">
            {inf.milestoneProgressPct.toFixed(1)}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#101B2A] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#22C55E] transition-all duration-500"
            style={{ width: `${inf.milestoneProgressPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums gap-2">
          <span className="truncate">{milestoneRemainingLabel}</span>
          <span className="shrink-0">1 planet / 3h forever</span>
        </div>
      </div>

      {/* Customize Appearance Drawer (Preserves exact saved cosmetic IDs & unlock rules) */}
      {panelMode === 'customize' && (
        <div className="rounded-xl border border-[#22C55E]/40 bg-slate-50 dark:bg-[#080D14] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-[#F1F5F9]">
              FLOURISH Appearance (Earned via Study)
            </h3>
            <button
              type="button"
              onClick={() => setPanelMode('none')}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
              aria-label="Close customize panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] mb-1.5">
                Lighting Mode (Manual — saved across sessions)
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {ENVIRONMENT_MODES.map(({ id, label, Icon }) => {
                  const active = activeMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => void onSelectCosmetics({ selectedEnvironmentMode: id })}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 font-medium transition-colors ${
                        active
                          ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                          : 'border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E]/60'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] mb-1.5">
                Solar Corona Accent
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {FLOURISH_CONFIG.foliageStyles.map((opt) => {
                  const unlocked = summary.unlockedFoliage.includes(opt.id);
                  const active = flourishState.selectedFoliage === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => void onSelectCosmetics({ selectedFoliage: opt.id })}
                      className={`text-left rounded-lg border px-2.5 py-2 transition-colors ${
                        active
                          ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                          : unlocked
                            ? 'border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E]/60'
                            : 'border-slate-200/70 dark:border-[#1E3148]/60 opacity-50 cursor-not-allowed text-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-medium">
                        <span className="truncate">{opt.label}</span>
                        {active ? (
                          <Check className="w-3 h-3 shrink-0" />
                        ) : !unlocked ? (
                          <Lock className="w-3 h-3 shrink-0" />
                        ) : null}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate">
                        {unlocked ? opt.description : opt.unlockLabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] mb-1.5">
                Atmosphere Tone (Visual tint only — never freezes orbits)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {FLOURISH_CONFIG.seasons.map((opt) => {
                  const unlocked = summary.unlockedSeasons.includes(opt.id);
                  const active = flourishState.selectedSeason === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => void onSelectCosmetics({ selectedSeason: opt.id })}
                      className={`text-left rounded-lg border px-2 py-1.5 transition-colors ${
                        active
                          ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
                          : unlocked
                            ? 'border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9]'
                            : 'border-slate-200/70 dark:border-[#1E3148]/60 opacity-50 cursor-not-allowed text-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-medium text-[11px]">
                        <span>{opt.label}</span>
                        {!unlocked && <Lock className="w-2.5 h-2.5 shrink-0" />}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-[#94A3B8] truncate">
                        {unlocked ? 'Ready' : opt.unlockLabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Infinite Planet Generation & Cosmic Era Guide */}
      {panelMode === 'guide' && (
        <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 dark:text-[#F1F5F9] flex items-center gap-1.5">
              <Orbit className="w-4 h-4 text-[#22C55E]" />
              Infinite Solar Universe Rules
            </h3>
            <button
              type="button"
              onClick={() => setPanelMode('none')}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-[#F1F5F9]"
              aria-label="Close FLOURISH guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-600 dark:text-[#94A3B8] leading-relaxed">
            Every <strong>3 hours (10,800s)</strong> of valid completed Focus Study time generates
            one brand-new planet orbiting your central Sun — with <strong>no maximum limit</strong>.
            The first eight discoveries are our familiar Solar System (Mercury through Neptune),
            followed indefinitely by uniquely named procedural exoplanets across multiple orbital
            zones. Break time, paused time, and sub-minute sessions never count.
          </p>
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {FLOURISH_CONFIG.forestMilestones.map((m) => {
              const reached = inf.totalHours >= m.minHours;
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                    reached
                      ? 'border-[#22C55E]/40 bg-[#22C55E]/5 text-slate-900 dark:text-[#F1F5F9]'
                      : 'border-slate-200 dark:border-[#1E3148] text-slate-500 dark:text-[#94A3B8]'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-semibold">{m.title}</span>
                    <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      {' '}
                      · {m.subtitle}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-[11px] font-semibold text-[#22C55E] shrink-0">
                    {m.minHours === 0 ? 'Start' : `${m.minHours.toLocaleString()}h`}
                  </span>
                </div>
              );
            })}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-[#22C55E]/40 px-2.5 py-1.5 text-slate-600 dark:text-[#94A3B8]">
              <span>Cosmic Horizon · 2,500h / 5,000h / 10,000h+</span>
              <span className="font-mono-tabular text-[11px] font-semibold text-[#22C55E] shrink-0">
                Unlimited
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
