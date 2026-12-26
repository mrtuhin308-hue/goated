import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  SkipForward,
  X,
} from 'lucide-react';
import { ActivePomodoroState } from '../../types/study';
import { formatHmsMs } from '../../utils/time';

export type PiPDisplayMode = 'compact' | 'expanded';

export interface PiPPreferences {
  mode: PiPDisplayMode;
  opacity: number; // 0.5 to 1.0
  x: number | null;
  y: number | null;
}

const PIP_PREFS_STORAGE_KEY = 'shikor-pip-prefs';

const PIP_DIMENSIONS: Record<PiPDisplayMode, { width: number; height: number }> = {
  compact: { width: 420, height: 162 },
  expanded: { width: 520, height: 264 },
};

interface DocumentPictureInPictureAPI {
  requestWindow: (options?: {
    width?: number;
    height?: number;
    disallowReturnToOpener?: boolean;
    preferInitialWindowPlacement?: boolean;
  }) => Promise<Window>;
  window?: Window | null;
}

function getDocumentPiPApi(): DocumentPictureInPictureAPI | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as Window & { documentPictureInPicture?: DocumentPictureInPictureAPI })
    .documentPictureInPicture;
  if (candidate && typeof candidate.requestWindow === 'function') {
    return candidate;
  }
  return null;
}

export function isDocumentPiPSupported(): boolean {
  return getDocumentPiPApi() !== null;
}

export function getPomodoroTargetSeconds(
  activePomodoro: ActivePomodoroState | null,
  fallbackFocusMinutes = 50,
  fallbackBreakMinutes = 10
): number {
  const mode = activePomodoro?.mode ?? 'focus';
  const focusMins = activePomodoro?.focusDurationMinutes ?? fallbackFocusMinutes;
  const breakMins = activePomodoro?.isLongBreak
    ? activePomodoro.longBreakDurationMinutes ?? Math.min(30, (activePomodoro.breakDurationMinutes ?? fallbackBreakMinutes) * 2)
    : activePomodoro?.breakDurationMinutes ?? fallbackBreakMinutes;
  return Math.max(1, (mode === 'focus' ? focusMins : breakMins) * 60);
}

/**
 * Single source of truth deadline-based remaining-millisecond computation.
 * Uses authoritative `runStartedAtMs` + `accumulatedBeforeRunSeconds` so main
 * view and PiP window never drift or rely on accumulated interval ticks.
 */
export function computePomodoroElapsedMs(
  activePomodoro: ActivePomodoroState | null,
  atEpochMs: number
): number {
  if (!activePomodoro) return 0;
  const baseMs = Math.max(0, (activePomodoro.accumulatedBeforeRunSeconds || 0) * 1000);
  if (activePomodoro.status === 'running' && activePomodoro.runStartedAtMs) {
    return baseMs + Math.max(0, atEpochMs - activePomodoro.runStartedAtMs);
  }
  return baseMs;
}

export function computePomodoroRemainingMs(
  activePomodoro: ActivePomodoroState | null,
  targetSeconds: number,
  atEpochMs: number
): number {
  const targetMs = Math.max(1000, targetSeconds * 1000);
  const elapsedMs = computePomodoroElapsedMs(activePomodoro, atEpochMs);
  return Math.max(0, targetMs - elapsedMs);
}

function loadPiPPreferences(): PiPPreferences {
  const defaults: PiPPreferences = {
    mode: 'compact',
    opacity: 1,
    x: null,
    y: null,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(PIP_PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PiPPreferences>;
    const mode: PiPDisplayMode = parsed.mode === 'expanded' ? 'expanded' : 'compact';
    const rawOpacity = typeof parsed.opacity === 'number' && Number.isFinite(parsed.opacity)
      ? parsed.opacity
      : 1;
    const opacity = Math.min(1, Math.max(0.5, rawOpacity));
    const x = typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? Math.round(parsed.x) : null;
    const y = typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? Math.round(parsed.y) : null;
    return { mode, opacity, x, y };
  } catch {
    return defaults;
  }
}

function savePiPPreferences(prefs: PiPPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PIP_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

function cloneParentStylesIntoPiP(pipWin: Window, theme: 'dark' | 'light'): void {
  const pipDoc = pipWin.document;
  pipDoc.documentElement.className = theme === 'dark' ? 'dark' : '';
  pipDoc.documentElement.style.height = '100%';
  pipDoc.body.style.margin = '0';
  pipDoc.body.style.padding = '0';
  pipDoc.body.style.height = '100%';
  pipDoc.body.style.overflow = 'hidden';
  pipDoc.body.style.backgroundColor = theme === 'dark' ? '#080D14' : '#F8FAFC';
  pipDoc.body.style.color = theme === 'dark' ? '#F1F5F9' : '#0F172A';
  pipDoc.title = 'ORCA — Focus Timer';

  // Copy stylesheets safely (handles cross-origin Google Fonts without throwing)
  for (const styleSheet of Array.from(document.styleSheets)) {
    try {
      const rules = Array.from(styleSheet.cssRules);
      const styleEl = pipDoc.createElement('style');
      styleEl.textContent = rules.map((r) => r.cssText).join('\n');
      pipDoc.head.appendChild(styleEl);
    } catch {
      if (styleSheet.href) {
        const linkEl = pipDoc.createElement('link');
        linkEl.rel = 'stylesheet';
        linkEl.href = styleSheet.href;
        pipDoc.head.appendChild(linkEl);
      }
    }
  }

  // Ensure fonts and clean base sizing inside PiP window
  const helperStyle = pipDoc.createElement('style');
  helperStyle.textContent = `
    html, body, #pip-root {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      box-sizing: border-box;
      font-family: 'Plus Jakarta Sans', 'Noto Sans Bengali', -apple-system, BlinkMacSystemFont, sans-serif;
    }
    *, *::before, *::after { box-sizing: border-box; }
    .shikor-pip-range {
      -webkit-appearance: none;
      appearance: none;
      height: 4px;
      border-radius: 9999px;
      background: rgba(148, 163, 184, 0.3);
      outline: none;
    }
    .shikor-pip-range::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 12px;
      height: 12px;
      border-radius: 9999px;
      background: #22C55E;
      cursor: pointer;
    }
  `;
  pipDoc.head.appendChild(helperStyle);
}

export interface UseFocusTimerPiPReturn {
  pipWindow: Window | null;
  pipOpen: boolean;
  pipSupported: boolean;
  pipError: string | null;
  pipPrefs: PiPPreferences;
  openPiP: () => Promise<boolean>;
  closePiP: () => void;
  togglePiP: () => Promise<void>;
  setPiPMode: (mode: PiPDisplayMode) => void;
  setPiPOpacity: (opacity: number) => void;
  clearPiPError: () => void;
}

export function useFocusTimerPiP(theme: 'dark' | 'light'): UseFocusTimerPiPReturn {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pipError, setPipError] = useState<string | null>(null);
  const [pipPrefs, setPipPrefs] = useState<PiPPreferences>(() => loadPiPPreferences());
  const pipSupported = isDocumentPiPSupported();

  const pipWindowRef = useRef<Window | null>(null);
  const pipPrefsRef = useRef(pipPrefs);
  pipPrefsRef.current = pipPrefs;

  const captureWindowPosition = useCallback((win: Window | null) => {
    if (!win || win.closed) return;
    try {
      const nextX = win.screenX;
      const nextY = win.screenY;
      if (Number.isFinite(nextX) && Number.isFinite(nextY)) {
        const updated: PiPPreferences = {
          ...pipPrefsRef.current,
          x: Math.round(nextX),
          y: Math.round(nextY),
        };
        pipPrefsRef.current = updated;
        setPipPrefs(updated);
        savePiPPreferences(updated);
      }
    } catch {
      // Browser may restrict screenX/screenY access on PiP window
    }
  }, []);

  // Keep PiP theme class in sync if main app toggles light/dark
  useEffect(() => {
    const win = pipWindowRef.current;
    if (!win || win.closed) return;
    try {
      win.document.documentElement.classList.toggle('dark', theme === 'dark');
      win.document.body.style.backgroundColor = theme === 'dark' ? '#080D14' : '#F8FAFC';
      win.document.body.style.color = theme === 'dark' ? '#F1F5F9' : '#0F172A';
    } catch {
      // ignore closed window error
    }
  }, [theme]);

  // Periodically snapshot position while PiP is open (low overhead)
  useEffect(() => {
    if (!pipWindow) return;
    const id = window.setInterval(() => {
      captureWindowPosition(pipWindowRef.current);
    }, 1500);
    return () => window.clearInterval(id);
  }, [pipWindow, captureWindowPosition]);

  // Close PiP window cleanly only when the opener page is actually unloaded
  useEffect(() => {
    const handleUnload = () => {
      captureWindowPosition(pipWindowRef.current);
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [captureWindowPosition]);

  const closePiP = useCallback(() => {
    const win = pipWindowRef.current;
    if (win && !win.closed) {
      captureWindowPosition(win);
      try {
        win.close();
      } catch {
        // ignore
      }
    }
    pipWindowRef.current = null;
    setPipWindow(null);
  }, [captureWindowPosition]);

  const openPiP = useCallback(async (): Promise<boolean> => {
    setPipError(null);
    const api = getDocumentPiPApi();
    if (!api) {
      setPipError(
        'Document Picture-in-Picture is not supported in this browser. Please use Google Chrome or Edge on desktop.'
      );
      return false;
    }

    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      try {
        pipWindowRef.current.focus();
      } catch {
        // ignore
      }
      return true;
    }

    const prefs = pipPrefsRef.current;
    const dims = PIP_DIMENSIONS[prefs.mode];

    try {
      const win = await api.requestWindow({
        width: dims.width,
        height: dims.height,
        disallowReturnToOpener: false,
      });

      cloneParentStylesIntoPiP(win, theme);

      const container = win.document.createElement('div');
      container.id = 'pip-root';
      win.document.body.innerHTML = '';
      win.document.body.appendChild(container);

      // Best-effort restore of previous position (may be restricted by Chrome)
      if (prefs.x !== null && prefs.y !== null) {
        try {
          const maxX = Math.max(0, (window.screen?.availWidth || 1920) - dims.width);
          const maxY = Math.max(0, (window.screen?.availHeight || 1080) - dims.height);
          const safeX = Math.min(Math.max(0, prefs.x), maxX);
          const safeY = Math.min(Math.max(0, prefs.y), maxY);
          if (typeof win.moveTo === 'function') {
            win.moveTo(safeX, safeY);
          }
        } catch {
          // Browser restricted PiP repositioning — safely ignore
        }
      }

      const handlePageHide = () => {
        captureWindowPosition(win);
        if (pipWindowRef.current === win) {
          pipWindowRef.current = null;
          setPipWindow(null);
        }
      };

      win.addEventListener('pagehide', handlePageHide, { once: true });

      pipWindowRef.current = win;
      setPipWindow(win);
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not open floating Picture-in-Picture window.';
      setPipError(msg);
      return false;
    }
  }, [captureWindowPosition, theme]);

  const togglePiP = useCallback(async () => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      closePiP();
    } else {
      await openPiP();
    }
  }, [closePiP, openPiP]);

  const setPiPMode = useCallback((mode: PiPDisplayMode) => {
    const next: PiPPreferences = { ...pipPrefsRef.current, mode };
    pipPrefsRef.current = next;
    setPipPrefs(next);
    savePiPPreferences(next);

    const win = pipWindowRef.current;
    if (win && !win.closed) {
      const dims = PIP_DIMENSIONS[mode];
      try {
        if (typeof win.resizeTo === 'function') {
          win.resizeTo(dims.width, dims.height);
        }
      } catch {
        // Browser may restrict programmatic resize in some contexts
      }
    }
  }, []);

  const setPiPOpacity = useCallback((opacity: number) => {
    const clamped = Math.min(1, Math.max(0.5, Number(opacity.toFixed(2))));
    const next: PiPPreferences = { ...pipPrefsRef.current, opacity: clamped };
    pipPrefsRef.current = next;
    setPipPrefs(next);
    savePiPPreferences(next);
  }, []);

  const clearPiPError = useCallback(() => setPipError(null), []);

  return {
    pipWindow,
    pipOpen: Boolean(pipWindow && !pipWindow.closed),
    pipSupported,
    pipError,
    pipPrefs,
    openPiP,
    closePiP,
    togglePiP,
    setPiPMode,
    setPiPOpacity,
    clearPiPError,
  };
}

interface FocusTimerPiPPortalProps {
  pipWindow: Window;
  activePomodoro: ActivePomodoroState | null;
  targetSeconds: number;
  linkedLabel: string | null;
  todayCycles: number;
  dailyCycleTarget: number;
  theme: 'dark' | 'light';
  mode: PiPDisplayMode;
  opacity: number;
  onStart: () => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onSkipBreak: () => Promise<void>;
  onClosePiP: () => void;
  onChangeMode: (mode: PiPDisplayMode) => void;
  onChangeOpacity: (opacity: number) => void;
}

// Elongated circular (pill/stadium) SVG path circumference approximation
// Using a clean rounded rectangle path gives the recognizable elongated circular timer silhouette.
const RING_PATH_COMPACT =
  'M 52 10 L 76 10 A 42 42 0 0 1 76 94 L 52 94 A 42 42 0 0 1 52 10 Z';
const RING_LEN_COMPACT = 2 * 24 + 2 * Math.PI * 42; // ~311.89

const RING_PATH_EXPANDED =
  'M 62 12 L 98 12 A 50 50 0 0 1 98 112 L 62 112 A 50 50 0 0 1 62 12 Z';
const RING_LEN_EXPANDED = 2 * 36 + 2 * Math.PI * 50; // ~386.16

export const FocusTimerPiPPortal: React.FC<FocusTimerPiPPortalProps> = ({
  pipWindow,
  activePomodoro,
  targetSeconds,
  linkedLabel,
  todayCycles,
  dailyCycleTarget,
  theme,
  mode,
  opacity,
  onStart,
  onPause,
  onResume,
  onSkipBreak,
  onClosePiP,
  onChangeMode,
  onChangeOpacity,
}) => {
  const digitalTextRef = useRef<HTMLDivElement | null>(null);
  const progressPathRef = useRef<SVGPathElement | null>(null);
  const pctLabelRef = useRef<SVGTextElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const timerMode = activePomodoro?.mode ?? 'focus';
  const isLongBreak = Boolean(timerMode === 'break' && activePomodoro?.isLongBreak);
  const status = activePomodoro?.status ?? 'idle';
  const isExpanded = mode === 'expanded';

  const ringLen = isExpanded ? RING_LEN_EXPANDED : RING_LEN_COMPACT;
  const ringPath = isExpanded ? RING_PATH_EXPANDED : RING_PATH_COMPACT;
  const accentColor =
    status === 'paused'
      ? '#F59E0B'
      : timerMode === 'focus'
        ? '#22C55E'
        : '#38BDF8';

  const statusText =
    status === 'idle'
      ? 'Ready to Focus'
      : status === 'paused'
        ? timerMode === 'focus'
          ? 'Focus Paused'
          : 'Break Paused'
        : timerMode === 'focus'
          ? 'Deep Focus'
          : isLongBreak
            ? 'Long Break'
            : 'Short Break';

  // High-resolution rAF loop synced directly to the single authoritative deadline.
  // Updates DOM refs directly so millisecond precision stays buttery smooth with zero React re-renders.
  useEffect(() => {
    const targetMs = Math.max(1000, targetSeconds * 1000);
    let anchorEpochMs = Date.now();
    let anchorPerfMs = performance.now();

    const paintAt = (epochMs: number) => {
      const remainingMs = computePomodoroRemainingMs(activePomodoro, targetSeconds, epochMs);
      const elapsedMs = targetMs - remainingMs;
      const ratio = Math.min(1, Math.max(0, elapsedMs / targetMs));

      if (digitalTextRef.current) {
        digitalTextRef.current.textContent = formatHmsMs(remainingMs);
      }
      if (progressPathRef.current) {
        const offset = ringLen * (1 - ratio);
        progressPathRef.current.style.strokeDashoffset = `${offset}`;
      }
      if (pctLabelRef.current) {
        pctLabelRef.current.textContent = `${Math.round(ratio * 100)}%`;
      }
      if (progressBarRef.current) {
        progressBarRef.current.style.width = `${(ratio * 100).toFixed(2)}%`;
      }
    };

    paintAt(anchorEpochMs);

    if (status !== 'running') {
      return;
    }

    let rafId = 0;
    let cancelled = false;
    const rafHost =
      pipWindow && !pipWindow.closed && typeof pipWindow.requestAnimationFrame === 'function'
        ? pipWindow
        : window;

    const tick = () => {
      if (cancelled) return;
      const estimatedEpoch = anchorEpochMs + (performance.now() - anchorPerfMs);
      const wallEpoch = Date.now();
      // Re-anchor smoothly if system clock jumped or CPU slept
      if (Math.abs(wallEpoch - estimatedEpoch) > 250) {
        anchorEpochMs = wallEpoch;
        anchorPerfMs = performance.now();
        paintAt(wallEpoch);
      } else {
        paintAt(estimatedEpoch);
      }
      rafId = rafHost.requestAnimationFrame(tick);
    };

    rafId = rafHost.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      try {
        rafHost.cancelAnimationFrame(rafId);
      } catch {
        // ignore if PiP window closed
      }
    };
  }, [activePomodoro, pipWindow, ringLen, status, targetSeconds]);

  const containerEl = pipWindow?.document?.getElementById('pip-root');
  if (!containerEl) return null;

  const isDark = theme === 'dark';
  const surfaceBg = isDark ? '#080D14' : '#F8FAFC';
  const cardBg = isDark ? '#142337' : '#FFFFFF';
  const borderCol = isDark ? '#1E3148' : '#E2E8F0';
  const textPrimary = isDark ? '#F1F5F9' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';
  const trackColor = isDark ? '#101B2A' : '#E2E8F0';

  const initialRemainingMs = computePomodoroRemainingMs(activePomodoro, targetSeconds, Date.now());
  const initialRatio = Math.min(1, Math.max(0, 1 - initialRemainingMs / Math.max(1000, targetSeconds * 1000)));

  return createPortal(
    <div
      style={{
        opacity,
        backgroundColor: surfaceBg,
        color: textPrimary,
        width: '100%',
        height: '100%',
        padding: isExpanded ? '12px' : '8px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        transition: 'opacity 120ms ease',
      }}
    >
      <div
        style={{
          backgroundColor: cardBg,
          border: `1px solid ${borderCol}`,
          borderRadius: '12px',
          padding: isExpanded ? '14px 16px' : '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: isExpanded ? '12px' : '8px',
          flex: 1,
          minHeight: 0,
        }}
      >
        {/* Top bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <PictureInPicture2 style={{ width: 13, height: 13, color: accentColor, flexShrink: 0 }} />
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: accentColor,
                whiteSpace: 'nowrap',
              }}
            >
              {statusText}
            </span>
            {isExpanded && (
              <span style={{ fontSize: '10px', color: textMuted, whiteSpace: 'nowrap' }}>
                · {todayCycles}/{dailyCycleTarget} cycles
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => onChangeMode(isExpanded ? 'compact' : 'expanded')}
              title={isExpanded ? 'Switch to Compact mode' : 'Switch to Expanded mode'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 7px',
                borderRadius: '6px',
                fontSize: '10px',
                fontWeight: 600,
                border: `1px solid ${borderCol}`,
                backgroundColor: 'transparent',
                color: textMuted,
                cursor: 'pointer',
              }}
            >
              {isExpanded ? (
                <Minimize2 style={{ width: 11, height: 11 }} />
              ) : (
                <Maximize2 style={{ width: 11, height: 11 }} />
              )}
              {isExpanded ? 'Compact' : 'Expand'}
            </button>
            <button
              type="button"
              onClick={onClosePiP}
              title="Close PiP window (timer keeps running)"
              aria-label="Close Picture-in-Picture"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '24px',
                height: '24px',
                borderRadius: '6px',
                border: `1px solid ${borderCol}`,
                backgroundColor: 'transparent',
                color: textMuted,
                cursor: 'pointer',
              }}
            >
              <X style={{ width: 12, height: 12 }} />
            </button>
          </div>
        </div>

        {/* Main 2-Section Layout: Left Visual Timer Ring | Right Digital Countdown & Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isExpanded ? '18px' : '12px',
            flex: 1,
            minHeight: 0,
          }}
        >
          {/* LEFT SECTION: Elongated Circular Progress Timer */}
          <div
            style={{
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg
              viewBox={isExpanded ? '0 0 160 124' : '0 0 128 104'}
              width={isExpanded ? 156 : 112}
              height={isExpanded ? 120 : 90}
              role="img"
              aria-label={`${statusText} progress`}
            >
              <path
                d={ringPath}
                fill={isDark ? '#0B1622' : '#F1F5F9'}
                stroke={trackColor}
                strokeWidth={isExpanded ? 8 : 7}
              />
              <path
                ref={progressPathRef}
                d={ringPath}
                fill="none"
                stroke={accentColor}
                strokeWidth={isExpanded ? 8 : 7}
                strokeLinecap="round"
                strokeDasharray={ringLen}
                strokeDashoffset={ringLen * (1 - initialRatio)}
              />
              <text
                ref={pctLabelRef}
                x={isExpanded ? 80 : 64}
                y={isExpanded ? 59 : 49}
                textAnchor="middle"
                fill={textPrimary}
                fontSize={isExpanded ? 24 : 20}
                fontWeight="700"
                fontFamily="'JetBrains Mono', ui-monospace, monospace"
              >
                {`${Math.round(initialRatio * 100)}%`}
              </text>
              <text
                x={isExpanded ? 80 : 64}
                y={isExpanded ? 78 : 66}
                textAnchor="middle"
                fill={textMuted}
                fontSize={isExpanded ? 10 : 9}
                fontWeight="600"
                letterSpacing="0.06em"
              >
                {timerMode === 'focus' ? 'FOCUS' : isLongBreak ? 'LONG BREAK' : 'BREAK'}
              </text>
            </svg>
          </div>

          {/* RIGHT SECTION: High-Resolution Digital Countdown HH:MM:SS.mmm & Controls */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: isExpanded ? '10px' : '7px',
            }}
          >
            <div>
              <div
                ref={digitalTextRef}
                data-testid="pip-countdown"
                style={{
                  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: isExpanded ? '30px' : '22px',
                  fontWeight: 700,
                  lineHeight: 1.1,
                  letterSpacing: '-0.02em',
                  color: textPrimary,
                  whiteSpace: 'nowrap',
                }}
              >
                {formatHmsMs(initialRemainingMs)}
              </div>
              <div
                style={{
                  marginTop: '3px',
                  fontSize: '10px',
                  color: textMuted,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={linkedLabel || 'General Focus Session'}
              >
                {linkedLabel || (timerMode === 'focus' ? 'General Focus Session' : 'Recovery Break')}
              </div>
            </div>

            {isExpanded && (
              <div
                style={{
                  height: '5px',
                  width: '100%',
                  borderRadius: '9999px',
                  backgroundColor: trackColor,
                  overflow: 'hidden',
                }}
              >
                <div
                  ref={progressBarRef}
                  style={{
                    height: '100%',
                    width: `${(initialRatio * 100).toFixed(2)}%`,
                    borderRadius: '9999px',
                    backgroundColor: accentColor,
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {status === 'idle' && (
                <button
                  type="button"
                  onClick={() => void onStart()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: isExpanded ? '7px 14px' : '5px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#22C55E',
                    color: '#080D14',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Play style={{ width: 12, height: 12 }} />
                  Start
                </button>
              )}

              {status === 'running' && (
                <button
                  type="button"
                  onClick={() => void onPause()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: isExpanded ? '7px 14px' : '5px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#F59E0B',
                    color: '#080D14',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Pause style={{ width: 12, height: 12 }} />
                  Pause
                </button>
              )}

              {status === 'paused' && (
                <button
                  type="button"
                  onClick={() => void onResume()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: isExpanded ? '7px 14px' : '5px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#22C55E',
                    color: '#080D14',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Play style={{ width: 12, height: 12 }} />
                  Resume
                </button>
              )}

              {timerMode === 'break' && status !== 'idle' && (
                <button
                  type="button"
                  onClick={() => void onSkipBreak()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: isExpanded ? '7px 11px' : '5px 8px',
                    borderRadius: '8px',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    backgroundColor: 'rgba(56, 189, 248, 0.12)',
                    color: '#38BDF8',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <SkipForward style={{ width: 11, height: 11 }} />
                  Skip
                </button>
              )}

              {/* Subtle Opacity Slider (50% - 100%) */}
              <div
                style={{
                  marginLeft: 'auto',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '10px',
                  color: textMuted,
                }}
                title="Floating window content opacity (50%–100%)"
              >
                <span>{Math.round(opacity * 100)}%</span>
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={1}
                  value={Math.round(opacity * 100)}
                  onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
                  className="shikor-pip-range"
                  aria-label="PiP opacity"
                  style={{ width: isExpanded ? '66px' : '46px' }}
                />
              </div>
            </div>
          </div>
        </div>

        {isExpanded && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '8px',
              borderTop: `1px solid ${borderCol}`,
              fontSize: '10px',
              color: textMuted,
            }}
          >
            <span>Closing PiP keeps your focus session running</span>
            <span style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>
              {Math.round(targetSeconds / 60)}m cycle
            </span>
          </div>
        )}
      </div>
    </div>,
    containerEl
  );
};
