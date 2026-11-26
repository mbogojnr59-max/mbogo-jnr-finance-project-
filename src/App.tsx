import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Play, Settings } from 'lucide-react';
import { CodeViewport } from './components/CodeViewport';
import { MarketDataLab } from './components/MarketDataLab';
import { ToolsModal } from './components/ToolsModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  AutoThemeMode,
  HistoryEvent,
  HistoryEventType,
  ModalTab,
  SPEED_PRESETS,
  SessionStats,
  SpeedId,
  StudioPreferences,
  TARGET_BUFFER_LENGTH,
  ThemeId,
} from './types/studio';
import {
  computeAstHumanCadence,
  maybeCreateHumanError,
  PendingCorrection,
} from './utils/astRhythm';
import {
  buildHeatmapBuckets,
  buildOfflineHtmlRunner,
  extractBufferSymbols,
  triggerFileDownload,
} from './utils/bufferAnalysis';
import { generateEconomicsCodeBuffer } from './utils/economicsCodeGen';
import { applyThemeToDocument, resolveEffectiveTheme } from './utils/themes';
import { typewriterAudio } from './utils/typewriterAudio';

const STORAGE_KEY = 'mbogo_jnr_studio_v1';
const DEFAULT_SEED = 'mbogo-jnr-econ-2026';

const DEFAULT_PREFS: StudioPreferences = {
  wordWrap: false,
  autoScroll: true,
  humanRhythm: true,
  humanErrorRate: 'natural',
  audioEnabled: false, // Strictly OFF by default on load
  audioVolume: 0.45,
  dockMarketLab: false,
};

const EMPTY_CHARS_BY_SPEED: Record<SpeedId, number> = {
  '1cps': 0,
  '5cpm': 0,
  '10cps': 0,
  '50cps': 0,
  '80cps': 0,
  '100cps': 0,
  '250cps': 0,
};

const DEFAULT_STATS: SessionStats = {
  totalActiveMs: 0,
  longestSessionMs: 0,
  charsBySpeed: { ...EMPTY_CHARS_BY_SPEED },
  dailyChars: {},
  typosCorrected: 0,
};

interface PersistedState {
  seed: string;
  cursorIndex: number;
  themeId: ThemeId;
  autoThemeMode: AutoThemeMode;
  history: HistoryEvent[];
  stats: SessionStats;
  preferences: Omit<StudioPreferences, 'audioEnabled' | 'dockMarketLab'>;
  customOverlay?: string;
}

function loadLocalState(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

interface TypoSimulationState {
  phase: 'typing-wrong' | 'pausing' | 'deleting';
  wrongChars: string;
  typedWrongCount: number;
  pauseBeforeDeleteMs: number;
}

export default function App() {
  const saved = useMemo(() => loadLocalState(), []);
  const isOnline = useOnlineStatus();

  const [seed, setSeed] = useState<string>(saved.seed || DEFAULT_SEED);
  const [customOverlay, setCustomOverlay] = useState<string>(saved.customOverlay || '');
  const [cursorIndex, setCursorIndex] = useState<number>(
    typeof saved.cursorIndex === 'number'
      ? Math.max(0, Math.min(TARGET_BUFFER_LENGTH, saved.cursorIndex))
      : 0
  );

  // Speed strictly defaults to 1 CPS · Standard (1,000 ms) on every initial page load
  const [speedId, setSpeedId] = useState<SpeedId>('1cps');
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [transientWrongText, setTransientWrongText] = useState<string>('');

  const [themeId, setThemeId] = useState<ThemeId>(saved.themeId || 'midnight');
  const [autoThemeMode, setAutoThemeMode] = useState<AutoThemeMode>(saved.autoThemeMode || 'off');
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  const [preferences, setPreferences] = useState<StudioPreferences>({
    ...DEFAULT_PREFS,
    ...(saved.preferences ?? {}),
    audioEnabled: false, // Enforce strictly OFF on initial load
    dockMarketLab: false,
  });

  const [history, setHistory] = useState<HistoryEvent[]>(saved.history || []);
  const [stats, setStats] = useState<SessionStats>(() => ({
    ...DEFAULT_STATS,
    ...(saved.stats ?? {}),
    charsBySpeed: { ...EMPTY_CHARS_BY_SPEED, ...(saved.stats?.charsBySpeed ?? {}) },
  }));

  const [zenMode, setZenMode] = useState<boolean>(false);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalTab, setModalTab] = useState<ModalTab>('settings');
  const [jumpSignal, setJumpSignal] = useState<{ line: number; seq: number } | null>(null);

  // History non-destructive playback mode
  const [isPlaybackActive, setIsPlaybackActive] = useState<boolean>(false);
  const [playbackCursor, setPlaybackCursor] = useState<number>(0);
  const [playbackSpeedCps, setPlaybackSpeedCps] = useState<number>(125);

  // Refs for drift-resistant streaming loop & session timer
  const sessionStartRef = useRef<number | null>(null);
  const recentErrorAtRef = useRef<number>(-999);
  const typoSimRef = useRef<TypoSimulationState | null>(null);
  const timerRef = useRef<number | null>(null);
  const expectedNextAtRef = useRef<number>(0);

  const [injectedSnippets, setInjectedSnippets] = useState<Array<{ atIndex: number; code: string }>>([]);

  // Build deterministic 100,000-character Economics & Finance buffer with any cursor-injected scenarios
  const targetBuffer = useMemo(() => {
    let base = generateEconomicsCodeBuffer(seed, customOverlay);
    if (injectedSnippets.length === 0) return base;
    // Apply injections sequentially in reverse or adjusted offset so each streams right at its injection cursor
    let offsetShift = 0;
    for (const item of injectedSnippets) {
      const idx = Math.max(0, Math.min(base.length, item.atIndex + offsetShift));
      const nextNewline = base.indexOf('\n', idx);
      const splitPoint = nextNewline === -1 ? idx : nextNewline + 1;
      const insertion = item.code.endsWith('\n') ? item.code : `${item.code}\n`;
      base = base.slice(0, splitPoint) + insertion + base.slice(splitPoint);
      offsetShift += insertion.length;
    }
    return base;
  }, [seed, customOverlay, injectedSnippets]);

  const effectiveTheme = useMemo(
    () => resolveEffectiveTheme(themeId, autoThemeMode, systemPrefersDark),
    [themeId, autoThemeMode, systemPrefersDark]
  );

  useEffect(() => {
    applyThemeToDocument(effectiveTheme);
  }, [effectiveTheme]);

  // Listen to OS dark/light preference for Auto-Theme
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Re-check Time of Day theme schedule every minute
  useEffect(() => {
    if (autoThemeMode !== 'schedule') return;
    const id = window.setInterval(() => {
      applyThemeToDocument(resolveEffectiveTheme(themeId, autoThemeMode, systemPrefersDark, new Date()));
    }, 60_000);
    return () => window.clearInterval(id);
  }, [autoThemeMode, themeId, systemPrefersDark]);

  // Hydrate from Express autosave if local storage was empty
  useEffect(() => {
    if (saved.cursorIndex !== undefined) return;
    let cancelled = false;
    fetch('/api/mbogo/autosave')
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (cancelled || !res?.data) return;
        const d = res.data as Partial<PersistedState>;
        if (typeof d.seed === 'string') setSeed(d.seed);
        if (typeof d.customOverlay === 'string') setCustomOverlay(d.customOverlay);
        if (typeof d.cursorIndex === 'number') {
          setCursorIndex(Math.max(0, Math.min(TARGET_BUFFER_LENGTH, d.cursorIndex)));
        }
        if (d.themeId) setThemeId(d.themeId);
        if (d.autoThemeMode) setAutoThemeMode(d.autoThemeMode);
        if (Array.isArray(d.history)) setHistory(d.history);
      })
      .catch(() => {
        // Offline / local fallback works seamlessly
      });
    return () => {
      cancelled = true;
    };
  }, [saved.cursorIndex]);

  // Persist to localStorage immediately on state changes
  useEffect(() => {
    const payload: PersistedState = {
      seed,
      cursorIndex,
      themeId,
      autoThemeMode,
      history: history.slice(0, 150),
      stats,
      preferences: {
        wordWrap: preferences.wordWrap,
        autoScroll: preferences.autoScroll,
        humanRhythm: preferences.humanRhythm,
        humanErrorRate: preferences.humanErrorRate,
        audioVolume: preferences.audioVolume,
      },
      customOverlay,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [seed, cursorIndex, themeId, autoThemeMode, history, stats, preferences, customOverlay]);

  // Periodic Express autosave every 15 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!navigator.onLine) return;
      void fetch('/api/mbogo/autosave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seed,
          cursorIndex,
          speedId,
          themeId,
          autoThemeMode,
          history: history.slice(0, 150),
          stats,
          preferences,
          customOverlay,
        }),
      }).catch(() => {});
    }, 15_000);
    return () => window.clearInterval(id);
  }, [seed, cursorIndex, speedId, themeId, autoThemeMode, history, stats, preferences, customOverlay]);

  const currentSpeed = useMemo(
    () => SPEED_PRESETS.find((s) => s.id === speedId) ?? SPEED_PRESETS[0],
    [speedId]
  );

  const appendHistory = useCallback(
    (type: HistoryEventType, idx: number, note: string) => {
      const lineNumber = targetBuffer.slice(0, idx).split('\n').length;
      const ev: HistoryEvent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        timestamp: new Date().toISOString(),
        cursorIndex: idx,
        lineNumber,
        speedId,
        note,
      };
      setHistory((prev) => [ev, ...prev].slice(0, 150));
    },
    [targetBuffer, speedId]
  );

  const toggleStreaming = useCallback(() => {
    if (isPlaybackActive) {
      setIsPlaybackActive(false);
      return;
    }
    setIsStreaming((prev) => {
      const next = !prev;
      if (next) {
        if (cursorIndex >= targetBuffer.length) {
          setCursorIndex(0);
        }
        sessionStartRef.current = performance.now();
        appendHistory('STARTED', cursorIndex, `Streaming at ${currentSpeed.label}`);
      } else {
        if (sessionStartRef.current !== null) {
          const elapsed = Math.max(0, performance.now() - sessionStartRef.current);
          sessionStartRef.current = null;
          setStats((s) => ({
            ...s,
            totalActiveMs: s.totalActiveMs + elapsed,
            longestSessionMs: Math.max(s.longestSessionMs, elapsed),
          }));
        }
        typoSimRef.current = null;
        setTransientWrongText('');
        setIsThinking(false);
        appendHistory('PAUSED', cursorIndex, 'Paused stream');
      }
      return next;
    });
  }, [isPlaybackActive, cursorIndex, targetBuffer.length, appendHistory, currentSpeed.label]);

  // Drift-resistant streaming loop with AST-aware human rhythm + humanized error simulation
  useEffect(() => {
    if (!isStreaming || isPlaybackActive) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    expectedNextAtRef.current = performance.now();

    const step = () => {
      const sim = typoSimRef.current;

      // Phase 1: Currently typing or backspacing a human mistake
      if (sim) {
        if (sim.phase === 'typing-wrong') {
          const nextCount = sim.typedWrongCount + 1;
          const wrongSlice = sim.wrongChars.slice(0, nextCount);
          setTransientWrongText(wrongSlice);
          if (preferences.audioEnabled) {
            typewriterAudio.playKeystroke('char', preferences.audioVolume);
          }

          if (nextCount >= sim.wrongChars.length) {
            sim.phase = 'pausing';
            sim.typedWrongCount = nextCount;
            setIsThinking(true);
            expectedNextAtRef.current = performance.now() + sim.pauseBeforeDeleteMs;
            timerRef.current = window.setTimeout(step, sim.pauseBeforeDeleteMs);
          } else {
            sim.typedWrongCount = nextCount;
            const charDelay = Math.max(45, Math.round(currentSpeed.intervalMs * 0.65));
            expectedNextAtRef.current += charDelay;
            timerRef.current = window.setTimeout(step, Math.max(2, expectedNextAtRef.current - performance.now()));
          }
          return;
        }

        if (sim.phase === 'pausing') {
          sim.phase = 'deleting';
          setIsThinking(false);
          const delDelay = 85;
          expectedNextAtRef.current = performance.now() + delDelay;
          timerRef.current = window.setTimeout(step, delDelay);
          return;
        }

        if (sim.phase === 'deleting') {
          const remaining = sim.typedWrongCount - 1;
          if (preferences.audioEnabled) {
            typewriterAudio.playKeystroke('backspace', preferences.audioVolume);
          }
          if (remaining <= 0) {
            typoSimRef.current = null;
            setTransientWrongText('');
            setStats((s) => ({ ...s, typosCorrected: s.typosCorrected + 1 }));
            const recoverDelay = Math.max(55, Math.round(currentSpeed.intervalMs * 0.45));
            expectedNextAtRef.current = performance.now() + recoverDelay;
            timerRef.current = window.setTimeout(step, recoverDelay);
          } else {
            sim.typedWrongCount = remaining;
            setTransientWrongText(sim.wrongChars.slice(0, remaining));
            const bsDelay = 75;
            expectedNextAtRef.current += bsDelay;
            timerRef.current = window.setTimeout(step, Math.max(2, expectedNextAtRef.current - performance.now()));
          }
          return;
        }
      }

      // Phase 2: Normal forward character streaming (with batching for Turbo/Rapid speeds)
      setCursorIndex((prev) => {
        if (prev >= targetBuffer.length) {
          setIsStreaming(false);
          setIsThinking(false);
          appendHistory('COMPLETED', prev, 'Reached 100,000-character milestone');
          return prev;
        }

        // Check if a realistic human typo/formula-slip occurs at this character
        const pendingErr: PendingCorrection | null = maybeCreateHumanError(
          targetBuffer,
          prev,
          currentSpeed.intervalMs,
          preferences.humanRhythm,
          preferences.humanErrorRate,
          recentErrorAtRef.current
        );

        if (pendingErr) {
          recentErrorAtRef.current = prev;
          typoSimRef.current = {
            phase: 'typing-wrong',
            wrongChars: pendingErr.wrongChars,
            typedWrongCount: 1,
            pauseBeforeDeleteMs: pendingErr.pauseBeforeDeleteMs,
          };
          setTransientWrongText(pendingErr.wrongChars.slice(0, 1));
          if (preferences.audioEnabled) {
            typewriterAudio.playKeystroke('char', preferences.audioVolume);
          }
          const delay = Math.max(55, Math.round(currentSpeed.intervalMs * 0.72));
          expectedNextAtRef.current = performance.now() + delay;
          timerRef.current = window.setTimeout(step, delay);
          return prev;
        }

        // For very high CPS (>= 100 CPS), advance 1-2 chars per tick to defeat browser 4ms timer clamp cleanly
        const batchStep =
          currentSpeed.cps >= 250
            ? Math.min(3, targetBuffer.length - prev)
            : currentSpeed.cps >= 100
              ? Math.min(2, targetBuffer.length - prev)
              : 1;

        const nextIdx = prev + batchStep;
        const ch = targetBuffer[prev];

        if (preferences.audioEnabled) {
          const soundKind = ch === '\n' ? 'enter' : ch === ' ' ? 'space' : 'char';
          typewriterAudio.playKeystroke(soundKind, preferences.audioVolume);
        }

        // Update stats
        const today = new Date().toISOString().slice(0, 10);
        setStats((s) => ({
          ...s,
          charsBySpeed: {
            ...s.charsBySpeed,
            [speedId]: (s.charsBySpeed[speedId] ?? 0) + batchStep,
          },
          dailyChars: {
            ...s.dailyChars,
            [today]: (s.dailyChars[today] ?? 0) + batchStep,
          },
        }));

        // Compute AST-aware cadence for the next character
        const cadence = computeAstHumanCadence(
          targetBuffer,
          nextIdx,
          currentSpeed.intervalMs * batchStep,
          preferences.humanRhythm
        );
        setIsThinking(cadence.isThinking);

        expectedNextAtRef.current += cadence.delayMs;
        const now = performance.now();
        // Prevent runaway catch-up if tab was backgrounded
        if (now - expectedNextAtRef.current > 1500) {
          expectedNextAtRef.current = now;
        }
        const waitMs = Math.max(1, expectedNextAtRef.current - now);
        timerRef.current = window.setTimeout(step, waitMs);

        return nextIdx;
      });
    };

    const initialWait = currentSpeed.intervalMs;
    expectedNextAtRef.current = performance.now() + initialWait;
    timerRef.current = window.setTimeout(step, initialWait);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [
    isStreaming,
    isPlaybackActive,
    currentSpeed,
    speedId,
    targetBuffer,
    preferences.humanRhythm,
    preferences.humanErrorRate,
    preferences.audioEnabled,
    preferences.audioVolume,
    appendHistory,
  ]);

  // History Playback loop (non-destructive)
  useEffect(() => {
    if (!isPlaybackActive) return;
    const intervalMs = Math.max(4, Math.round(1000 / playbackSpeedCps));
    const stepChars = playbackSpeedCps >= 250 ? 4 : playbackSpeedCps >= 100 ? 2 : 1;
    const id = window.setInterval(() => {
      setPlaybackCursor((prev) => {
        if (prev >= targetBuffer.length) {
          setIsPlaybackActive(false);
          return prev;
        }
        return Math.min(targetBuffer.length, prev + stepChars);
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaybackActive, playbackSpeedCps, targetBuffer.length]);

  const activeCursor = isPlaybackActive ? playbackCursor : cursorIndex;
  const displayedCode = useMemo(() => {
    const cleanSlice = targetBuffer.slice(0, activeCursor);
    return !isPlaybackActive && transientWrongText ? cleanSlice + transientWrongText : cleanSlice;
  }, [targetBuffer, activeCursor, isPlaybackActive, transientWrongText]);

  const progressPct = Math.min(100, (activeCursor / Math.max(1, targetBuffer.length)) * 100);

  const heatmapBuckets = useMemo(
    () => buildHeatmapBuckets(targetBuffer, activeCursor, 96),
    [targetBuffer, activeCursor]
  );

  const symbols = useMemo(() => extractBufferSymbols(targetBuffer), [targetBuffer]);

  const handleJumpToLine = useCallback((line: number) => {
    setJumpSignal((prev) => ({ line, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleExportTxt = useCallback(() => {
    triggerFileDownload(
      `mbogo-jnr-${seed}.txt`,
      targetBuffer.slice(0, activeCursor),
      'text/plain;charset=utf-8'
    );
  }, [seed, targetBuffer, activeCursor]);

  const handleExportJs = useCallback(() => {
    triggerFileDownload(
      `mbogo-jnr-${seed}.js`,
      targetBuffer.slice(0, activeCursor),
      'application/javascript;charset=utf-8'
    );
  }, [seed, targetBuffer, activeCursor]);

  const handleExportHtml = useCallback(() => {
    triggerFileDownload(
      `mbogo-jnr-${seed}-offline.html`,
      buildOfflineHtmlRunner(targetBuffer.slice(0, activeCursor), seed),
      'text/html;charset=utf-8'
    );
  }, [seed, targetBuffer, activeCursor]);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleStreamInjectedCode = useCallback(
    (code: string, note: string) => {
      const insertAt = cursorIndex;
      const nextNl = targetBuffer.indexOf('\n', insertAt);
      const jumpCursor = nextNl === -1 ? insertAt : nextNl + 1;
      setInjectedSnippets((prev) => [...prev, { atIndex: insertAt, code }]);
      setCursorIndex(jumpCursor);
      appendHistory('AI_GENERATED', jumpCursor, note);
      setIsStreaming(true);
    },
    [cursorIndex, targetBuffer, appendHistory]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (modalOpen) {
          setModalOpen(false);
          return;
        }
        if (zenMode) {
          setZenMode(false);
          return;
        }
      }

      if (isTypingField) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key;
      const lower = key.toLowerCase();

      if (key === ' ') {
        e.preventDefault();
        toggleStreaming();
        return;
      }

      if (key >= '1' && key <= '7') {
        const preset = SPEED_PRESETS[Number(key) - 1];
        if (preset) setSpeedId(preset.id);
        return;
      }

      if (lower === 'b') {
        setSpeedId((prev) => (prev === '50cps' ? '1cps' : '50cps'));
        return;
      }
      if (lower === 'z') {
        setZenMode((v) => !v);
        return;
      }
      if (lower === 'f') {
        handleToggleFullscreen();
        return;
      }
      if (lower === 'w') {
        setPreferences((p) => ({ ...p, wordWrap: !p.wordWrap }));
        return;
      }
      if (lower === 's') {
        setPreferences((p) => ({ ...p, autoScroll: !p.autoScroll }));
        return;
      }
      if (lower === 'p') {
        setPreferences((p) => ({ ...p, humanRhythm: !p.humanRhythm }));
        return;
      }
      if (lower === 'm') {
        setPreferences((p) => ({ ...p, audioEnabled: !p.audioEnabled }));
        return;
      }
      if (key === '[') {
        setPreferences((p) => ({ ...p, audioVolume: Math.max(0, Number((p.audioVolume - 0.1).toFixed(2))) }));
        return;
      }
      if (key === ']') {
        setPreferences((p) => ({ ...p, audioVolume: Math.min(1, Number((p.audioVolume + 0.1).toFixed(2))) }));
        return;
      }
      if (key === ',' || key === '?') {
        e.preventDefault();
        setModalTab('settings');
        setModalOpen(true);
        return;
      }
      if (lower === 'v') {
        setModalTab('market');
        setModalOpen(true);
        return;
      }
      if (lower === 'n') {
        setModalTab('scenarios');
        setModalOpen(true);
        return;
      }
      if (lower === 't') {
        setModalTab('themes');
        setModalOpen(true);
        return;
      }
      if (lower === 'h' || lower === 'c') {
        setModalTab('history');
        setModalOpen(true);
        return;
      }
      if (lower === 'i') {
        setModalTab('stats');
        setModalOpen(true);
        return;
      }
      if (lower === 'a') {
        setModalTab('ai');
        setModalOpen(true);
        return;
      }
      if (lower === 'g') {
        setModalTab('seed');
        setModalOpen(true);
        return;
      }
      if (lower === 'e') {
        handleExportTxt();
        return;
      }
      if (lower === 'j') {
        handleExportJs();
        return;
      }
      if (lower === 'o') {
        handleExportHtml();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    modalOpen,
    zenMode,
    toggleStreaming,
    handleToggleFullscreen,
    handleExportTxt,
    handleExportJs,
    handleExportHtml,
  ]);

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: effectiveTheme.bg, color: effectiveTheme.text }}
    >
      {/* Top 3px Stream Progress Bar (hidden in Zen Mode) */}
      {!zenMode && (
        <div
          role="progressbar"
          aria-label="Code stream progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressPct)}
          className="h-[3px] w-full shrink-0 relative overflow-hidden"
          style={{ backgroundColor: effectiveTheme.border }}
        >
          <div
            className={`h-full relative transition-[width] duration-200 ease-out ${
              isStreaming ? 'animate-stream-bar' : ''
            }`}
            style={{
              width: `${progressPct}%`,
              backgroundColor: effectiveTheme.accent,
              boxShadow: isStreaming ? `0 0 10px ${effectiveTheme.accent}` : 'none',
            }}
          >
            {isStreaming && progressPct > 0 && (
              <span
                className="absolute right-0 top-0 bottom-0 w-4 animate-stream-bar-tip"
                style={{
                  backgroundColor: effectiveTheme.accentSecondary,
                  boxShadow: `0 0 12px ${effectiveTheme.accentSecondary}`,
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* Minimal Single-Row Header (hidden in Zen Mode) */}
      {!zenMode && (
        <header
          className="h-12 px-4 sm:px-6 flex items-center justify-between gap-4 border-b shrink-0"
          style={{
            backgroundColor: effectiveTheme.surface,
            borderColor: effectiveTheme.border,
          }}
        >
          {/* Left: Brand + Offline Indicator when offline */}
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display font-semibold text-base tracking-tight whitespace-nowrap shrink-0">
              Mbogo Jnr
            </span>
            {!isOnline && (
              <span
                className="text-xs font-medium whitespace-nowrap shrink-0"
                style={{ color: effectiveTheme.accentSecondary }}
              >
                Offline Mode
              </span>
            )}
          </div>

          {/* Right: Start/Resume (only when paused), Zen Mode (Z), Settings Gear */}
          <div className="flex items-center gap-2.5 shrink-0">
            {!isStreaming && !isPlaybackActive && (
              <button
                type="button"
                onClick={toggleStreaming}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: effectiveTheme.accent,
                  color: '#04120E',
                }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {cursorIndex > 0 ? 'Resume' : 'Start'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setZenMode(true)}
              title="Zen Mode (Z)"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 transition-colors hover:opacity-85"
              style={{
                borderColor: effectiveTheme.border,
                color: effectiveTheme.text,
              }}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Zen Mode
            </button>

            <button
              type="button"
              onClick={() => {
                setModalTab('settings');
                setModalOpen(true);
              }}
              aria-label="Open Settings and Tools (, or ?)"
              title="Settings & Tools (, or ?)"
              className="p-2 rounded-md border shrink-0 transition-colors hover:opacity-85"
              style={{
                borderColor: effectiveTheme.border,
                color: effectiveTheme.text,
              }}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      {/* Zen Mode Subtle Hover-Only Exit Pill */}
      {zenMode && (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="fixed top-4 right-5 z-40 px-3 py-1.5 rounded-full border text-xs font-medium opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity duration-200"
          style={{
            backgroundColor: effectiveTheme.surfaceElevated,
            borderColor: effectiveTheme.border,
            color: effectiveTheme.text,
          }}
        >
          Exit Zen (Esc)
        </button>
      )}

      {/* Main Content Area: Pure Code Viewport (or Docked Split View with Market Data Lab) */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          <CodeViewport
            displayedCode={displayedCode}
            targetBuffer={targetBuffer}
            cursorIndex={activeCursor}
            wordWrap={preferences.wordWrap}
            autoScroll={preferences.autoScroll}
            isThinking={isThinking}
            isStreaming={isStreaming || isPlaybackActive}
            hasTransientError={transientWrongText.length > 0}
            theme={effectiveTheme}
            heatmapBuckets={heatmapBuckets}
            jumpToLineSignal={jumpSignal}
            onJumpToLine={handleJumpToLine}
          />
        </div>

        {preferences.dockMarketLab && !zenMode && (
          <section
            aria-label="Docked Economics and Finance Market Data Lab"
            className="w-full lg:w-[48%] h-[45vh] lg:h-full border-t lg:border-t-0 lg:border-l flex flex-col min-h-0"
            style={{
              backgroundColor: effectiveTheme.bg,
              borderColor: effectiveTheme.border,
            }}
          >
            <MarketDataLab
              theme={effectiveTheme}
              codeContextText={displayedCode}
              isDocked={true}
              onToggleDock={() => setPreferences((p) => ({ ...p, dockMarketLab: false }))}
              onStreamScenarioCode={handleStreamInjectedCode}
            />
          </section>
        )}
      </main>

      {/* Tabbed Configuration, Market Data Lab, Themes, Shortcuts, History, Stats, AI & Seed Modal */}
      <ToolsModal
        isOpen={modalOpen}
        activeTab={modalTab}
        onSelectTab={setModalTab}
        onClose={() => setModalOpen(false)}
        theme={effectiveTheme}
        selectedThemeId={themeId}
        autoThemeMode={autoThemeMode}
        onSelectTheme={(id) => setThemeId(id)}
        onSelectAutoTheme={(mode) => setAutoThemeMode(mode)}
        speedId={speedId}
        onSelectSpeed={(id) => setSpeedId(id)}
        preferences={preferences}
        onUpdatePreferences={(patch) => setPreferences((p) => ({ ...p, ...patch }))}
        seed={seed}
        onRegenerateSeed={(newSeed) => {
          setIsStreaming(false);
          setSeed(newSeed);
          setCustomOverlay('');
          setInjectedSnippets([]);
          setCursorIndex(0);
          setTransientWrongText('');
          appendHistory('REGENERATED', 0, `Regenerated buffer with seed "${newSeed}"`);
        }}
        history={history}
        stats={stats}
        cursorIndex={cursorIndex}
        targetBuffer={targetBuffer}
        symbols={symbols}
        onJumpToLine={handleJumpToLine}
        onExportTxt={handleExportTxt}
        onExportJs={handleExportJs}
        onExportHtml={handleExportHtml}
        onStreamInjectedCode={handleStreamInjectedCode}
        isPlaybackActive={isPlaybackActive}
        playbackCursor={playbackCursor}
        playbackSpeedCps={playbackSpeedCps}
        onStartPlayback={(startAt) => {
          setIsStreaming(false);
          setPlaybackCursor(startAt);
          setIsPlaybackActive(true);
          setModalOpen(false);
        }}
        onStopPlayback={(adopt) => {
          if (adopt) {
            setCursorIndex(playbackCursor);
          }
          setIsPlaybackActive(false);
        }}
        onSetPlaybackSpeed={setPlaybackSpeedCps}
        onCreateCheckpoint={() => appendHistory('CHECKPOINT', cursorIndex, 'Manual checkpoint saved')}
      />
    </div>
  );
}
