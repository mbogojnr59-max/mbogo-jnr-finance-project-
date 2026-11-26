import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  Clock,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileText,
  Globe,
  History,
  Keyboard,
  Layers,
  Palette,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  AutoThemeMode,
  CodeLanguage,
  CodeSymbol,
  HistoryEvent,
  HumanErrorRate,
  KEYBOARD_SHORTCUTS,
  ModalTab,
  SPEED_PRESETS,
  SessionStats,
  SpeedId,
  StudioPreferences,
  StudioTheme,
  ThemeId,
} from '../types/studio';
import { THEME_LIST } from '../utils/themes';
import { triggerFileDownload } from '../utils/bufferAnalysis';
import { ECONOMICS_SCENARIOS, ScenarioCategory } from '../utils/economicsScenarios';
import { MarketDataLab } from './MarketDataLab';
import { PWAInstallButton } from './PWAInstallButton';

interface ToolsModalProps {
  isOpen: boolean;
  activeTab: ModalTab;
  onSelectTab: (tab: ModalTab) => void;
  onClose: () => void;
  theme: StudioTheme;
  selectedThemeId: ThemeId;
  autoThemeMode: AutoThemeMode;
  onSelectTheme: (id: ThemeId) => void;
  onSelectAutoTheme: (mode: AutoThemeMode) => void;
  speedId: SpeedId;
  onSelectSpeed: (id: SpeedId) => void;
  preferences: StudioPreferences;
  onUpdatePreferences: (patch: Partial<StudioPreferences>) => void;
  seed: string;
  onRegenerateSeed: (newSeed: string) => void;
  history: HistoryEvent[];
  stats: SessionStats;
  cursorIndex: number;
  targetBuffer: string;
  symbols: CodeSymbol[];
  onJumpToLine: (line: number) => void;
  onExportTxt: () => void;
  onExportJs: () => void;
  onExportHtml: () => void;
  onStreamInjectedCode: (code: string, note: string) => void;
  // Playback controls
  isPlaybackActive: boolean;
  playbackCursor: number;
  playbackSpeedCps: number;
  onStartPlayback: (startAtCursor: number) => void;
  onStopPlayback: (adoptPosition: boolean) => void;
  onSetPlaybackSpeed: (cps: number) => void;
  onCreateCheckpoint: () => void;
}

const BOT_CURRICULUM_PROMPT = `Mbogo Jnr 365-Day Quantitative Economics & Finance Engineering Curriculum (Start Date: 2026-11-22)
Objective: Build 1,000 progressive computational economics & finance modules across 365 days (~2.74 modules/day) covering:
1. Public Debt, Fiscal Deficits & Global Inflation (IMF DSA r-g models, Taylor Rule estimators, CPI nowcasting)
2. Financial Risk & Working Capital Management (Cash Conversion Cycle simulators, Monte Carlo VaR & Expected Shortfall, liquidity stress tests)
3. FinTech, Digital Payments & Financial Inclusion (RTGS/mobile-money settlement ledgers, fee elasticity curves, alternative-data credit scoring)
4. Sustainable Finance & Energy Transition (Green bond greenium pricing, carbon shadow price abatement curves, LCOE crossover models)
5. Corporate Valuation & Capital Budgeting (Multi-stage FCFF DCF, WACC tax-shield sensitivity, Newton-Raphson IRR & CapEx real options)
Languages: TypeScript, Python, JavaScript, Go, Rust, SQL. Enforce strict numeric precision, edge-case validation, and real-time market visualization hooks.`;

const LANGUAGES: CodeLanguage[] = ['TypeScript', 'Python', 'JavaScript', 'Go', 'Rust', 'SQL'];

export const ToolsModal: React.FC<ToolsModalProps> = ({
  isOpen,
  activeTab,
  onSelectTab,
  onClose,
  theme,
  selectedThemeId,
  autoThemeMode,
  onSelectTheme,
  onSelectAutoTheme,
  speedId,
  onSelectSpeed,
  preferences,
  onUpdatePreferences,
  seed,
  onRegenerateSeed,
  history,
  stats,
  cursorIndex,
  targetBuffer,
  symbols,
  onJumpToLine,
  onExportTxt,
  onExportJs,
  onExportHtml,
  onStreamInjectedCode,
  isPlaybackActive,
  playbackCursor,
  playbackSpeedCps,
  onStartPlayback,
  onStopPlayback,
  onSetPlaybackSpeed,
  onCreateCheckpoint,
}) => {
  const [shortcutQuery, setShortcutQuery] = useState('');
  const [seedInput, setSeedInput] = useState(seed);
  const [symbolFilter, setSymbolFilter] = useState('');
  const [scenarioFilter, setScenarioFilter] = useState<'All' | ScenarioCategory>('All');
  const [expandedScenarioId, setExpandedScenarioId] = useState<string | null>('debt-snowball-ts');
  const [copiedScenarioId, setCopiedScenarioId] = useState<string | null>(null);

  // AI Studio local states
  const [aiGenPrompt, setAiGenPrompt] = useState(
    'Build a sovereign debt sustainability calculator modeling r-g snowball risk and primary deficit consolidation.'
  );
  const [aiGenLang, setAiGenLang] = useState<CodeLanguage>('TypeScript');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiInsights, setAiInsights] = useState<string | null>(null);
  const [aiCompressed, setAiCompressed] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const filteredShortcuts = useMemo(() => {
    const q = shortcutQuery.trim().toLowerCase();
    if (!q) return KEYBOARD_SHORTCUTS;
    return KEYBOARD_SHORTCUTS.filter(
      (s) =>
        s.action.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.keys.join(' ').toLowerCase().includes(q)
    );
  }, [shortcutQuery]);

  const filteredSymbols = useMemo(() => {
    const q = symbolFilter.trim().toLowerCase();
    const streamedSymbols = symbols.filter((s) => s.charIndex <= cursorIndex + 100);
    if (!q) return streamedSymbols.slice(0, 120);
    return streamedSymbols.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 120);
  }, [symbols, symbolFilter, cursorIndex]);

  // 28-day activity calendar ending today (2026-11-26 or current date)
  const calendarDays = useMemo(() => {
    const days: Array<{ date: string; chars: number }> = [];
    const now = new Date();
    for (let offset = 27; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const iso = d.toISOString().slice(0, 10);
      days.push({ date: iso, chars: stats.dailyChars[iso] ?? 0 });
    }
    return days;
  }, [stats.dailyChars]);

  if (!isOpen) return null;

  const tabs: Array<{ id: ModalTab; label: string; icon: React.ReactNode }> = [
    { id: 'market', label: 'Market Lab', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'scenarios', label: 'Economics Scenarios', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-3.5 h-3.5" /> },
    { id: 'themes', label: 'Themes', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'shortcuts', label: 'Shortcuts', icon: <Keyboard className="w-3.5 h-3.5" /> },
    { id: 'history', label: 'History', icon: <History className="w-3.5 h-3.5" /> },
    { id: 'stats', label: 'Stats', icon: <Clock className="w-3.5 h-3.5" /> },
    { id: 'ai', label: 'AI Studio', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'seed', label: 'Seed', icon: <RefreshCw className="w-3.5 h-3.5" /> },
  ];

  const handleDownloadShortcutsMd = () => {
    const lines = [
      '# Mbogo Jnr — Keyboard Shortcuts',
      '',
      '| Keys | Action | Category | Description |',
      '| --- | --- | --- | --- |',
      ...KEYBOARD_SHORTCUTS.map(
        (s) => `| \`${s.keys.join(' ')}\` | ${s.action} | ${s.category} | ${s.description} |`
      ),
    ];
    triggerFileDownload('mbogo-jnr-shortcuts.md', lines.join('\n'), 'text/markdown');
  };

  const callAiEndpoint = async (
    kind: 'generate' | 'compress' | 'analyze' | 'insights',
    endpoint: string,
    payload: Record<string, unknown>,
    onSuccess: (data: Record<string, unknown>) => void
  ) => {
    setAiLoading(kind);
    setAiError(null);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'AI request failed');
      }
      onSuccess(data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI endpoint');
    } finally {
      setAiLoading(null);
    }
  };

  const totalHoursMins = () => {
    const totalSec = Math.floor(stats.totalActiveMs / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}m ${secs}s`;
  };

  const avgCpm =
    stats.totalActiveMs > 1000
      ? Math.round((cursorIndex / (stats.totalActiveMs / 60000)) || 0)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Mbogo Jnr Studio Tools"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-5xl h-[88vh] max-h-[820px] rounded-xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: theme.bg,
          borderColor: theme.border,
          color: theme.text,
        }}
      >
        {/* Modal Header & Tab Navigation */}
        <div
          className="flex items-center justify-between gap-3 px-4 py-3 border-b"
          style={{ backgroundColor: theme.surface, borderColor: theme.border }}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                  style={{
                    backgroundColor: isActive ? theme.accent : 'transparent',
                    color: isActive ? '#04120E' : theme.muted,
                  }}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md border shrink-0 transition-colors hover:opacity-80"
            style={{ borderColor: theme.border, color: theme.muted }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-hidden">
          {activeTab === 'market' && (
            <MarketDataLab
              theme={theme}
              codeContextText={targetBuffer.slice(0, cursorIndex)}
              isDocked={preferences.dockMarketLab}
              onToggleDock={() => {
                onUpdatePreferences({ dockMarketLab: !preferences.dockMarketLab });
                if (!preferences.dockMarketLab) {
                  onClose();
                }
              }}
              onStreamScenarioCode={(code, label) => {
                onStreamInjectedCode(code, label);
                onClose();
              }}
            />
          )}

          {activeTab === 'scenarios' && (
            <div className="h-full flex flex-col p-5 space-y-4 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold font-display">
                    Economics Scenarios Boilerplate Injector
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: theme.muted }}>
                    Select a validated model for public debt, inflation forecasting, or capital budgeting to stream immediately at the active cursor.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      'All',
                      'Public Debt Modeling',
                      'Inflation Forecasting',
                      'Capital Budgeting',
                    ] as const
                  ).map((cat) => {
                    const active = scenarioFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setScenarioFilter(cat)}
                        className="px-3 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                        style={{
                          borderColor: active ? theme.accent : theme.border,
                          backgroundColor: active ? theme.activeLine : theme.surface,
                          color: active ? theme.accent : theme.muted,
                        }}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto studio-scroll grid grid-cols-1 lg:grid-cols-2 gap-3.5 content-start">
                {ECONOMICS_SCENARIOS.filter(
                  (s) => scenarioFilter === 'All' || s.category === scenarioFilter
                ).map((scenario) => {
                  const isExpanded = expandedScenarioId === scenario.id;
                  const isCopied = copiedScenarioId === scenario.id;
                  return (
                    <div
                      key={scenario.id}
                      className="rounded-lg border p-4 flex flex-col justify-between gap-3"
                      style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs" style={{ color: theme.muted }}>
                          <span>
                            {scenario.category} · {scenario.language}
                          </span>
                          <span className="font-mono-code text-[11px]">{scenario.formula}</span>
                        </div>
                        <div className="text-sm font-semibold">{scenario.title}</div>
                        <p className="text-xs leading-relaxed" style={{ color: theme.muted }}>
                          {scenario.description}
                        </p>
                      </div>

                      {isExpanded && (
                        <pre
                          className="max-h-44 overflow-auto p-3 rounded border text-[11px] font-mono-code studio-scroll"
                          style={{ backgroundColor: theme.bg, borderColor: theme.border }}
                        >
                          {scenario.code}
                        </pre>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedScenarioId(isExpanded ? null : scenario.id)
                            }
                            className="px-2.5 py-1.5 rounded border text-xs font-medium whitespace-nowrap shrink-0"
                            style={{ borderColor: theme.border, color: theme.text }}
                          >
                            {isExpanded ? 'Hide Code' : 'Preview Code'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(scenario.code);
                              setCopiedScenarioId(scenario.id);
                              setTimeout(() => setCopiedScenarioId(null), 1600);
                            }}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded border text-xs font-medium whitespace-nowrap shrink-0"
                            style={{ borderColor: theme.border, color: theme.text }}
                          >
                            <Copy className="w-3.5 h-3.5" />
                            {isCopied ? 'Copied' : 'Copy'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onStreamInjectedCode(`\n${scenario.code}\n`, scenario.title);
                            onClose();
                          }}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0"
                          style={{ backgroundColor: theme.accent, color: '#04120E' }}
                        >
                          <Send className="w-3.5 h-3.5" />
                          Inject &amp; Stream
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="h-full overflow-y-auto p-5 space-y-6 studio-scroll">
              {/* Speed Presets */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold font-display">Streaming Speed (Keys 1–7, Toggle B)</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {SPEED_PRESETS.map((preset) => {
                    const active = speedId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectSpeed(preset.id)}
                        className="flex items-center justify-between px-3 py-2.5 rounded-lg border text-xs font-medium text-left transition-colors"
                        style={{
                          borderColor: active ? theme.accent : theme.border,
                          backgroundColor: active ? theme.activeLine : theme.surface,
                          color: active ? theme.accent : theme.text,
                        }}
                      >
                        <span className="truncate">{preset.label}</span>
                        <span className="font-mono-code opacity-70 ml-2">{preset.key}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Editor & Humanization Controls */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border p-4 space-y-3.5" style={{ borderColor: theme.border, backgroundColor: theme.surface }}>
                  <h4 className="text-sm font-semibold">Viewport & Humanized Cadence</h4>

                  <label className="flex items-center justify-between text-xs cursor-pointer">
                    <span>Word Wrap (W)</span>
                    <input
                      type="checkbox"
                      checked={preferences.wordWrap}
                      onChange={(e) => onUpdatePreferences({ wordWrap: e.target.checked })}
                      className="accent-emerald-500 h-4 w-4"
                    />
                  </label>

                  <label className="flex items-center justify-between text-xs cursor-pointer">
                    <span>Automatic Next-Line Auto-Scroll (S)</span>
                    <input
                      type="checkbox"
                      checked={preferences.autoScroll}
                      onChange={(e) => onUpdatePreferences({ autoScroll: e.target.checked })}
                      className="accent-emerald-500 h-4 w-4"
                    />
                  </label>

                  <label className="flex items-center justify-between text-xs cursor-pointer">
                    <span>AST-Aware Human Rhythm & Thinking Pauses (P)</span>
                    <input
                      type="checkbox"
                      checked={preferences.humanRhythm}
                      onChange={(e) => onUpdatePreferences({ humanRhythm: e.target.checked })}
                      className="accent-emerald-500 h-4 w-4"
                    />
                  </label>

                  <div className="pt-1 space-y-1.5">
                    <div className="text-xs" style={{ color: theme.muted }}>
                      Humanized Coding Errors & Self-Correction
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['off', 'subtle', 'natural'] as HumanErrorRate[]).map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => onUpdatePreferences({ humanErrorRate: rate })}
                          className="py-1.5 px-2 rounded border text-xs font-medium capitalize"
                          style={{
                            borderColor: preferences.humanErrorRate === rate ? theme.accent : theme.border,
                            backgroundColor: preferences.humanErrorRate === rate ? theme.activeLine : theme.bg,
                            color: preferences.humanErrorRate === rate ? theme.accent : theme.text,
                          }}
                        >
                          {rate}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Audio & App Install */}
                <div className="rounded-lg border p-4 space-y-4" style={{ borderColor: theme.border, backgroundColor: theme.surface }}>
                  <h4 className="text-sm font-semibold">Mechanical Typewriter Audio & PWA</h4>

                  <label className="flex items-center justify-between text-xs cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Volume2 className="w-4 h-4" />
                      Synthesized Typewriter Audio (M)
                    </span>
                    <input
                      type="checkbox"
                      checked={preferences.audioEnabled}
                      onChange={(e) => onUpdatePreferences({ audioEnabled: e.target.checked })}
                      className="accent-emerald-500 h-4 w-4"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span style={{ color: theme.muted }}>Keystroke Volume ([ / ])</span>
                      <span className="tabular-nums font-mono-code">
                        {Math.round(preferences.audioVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={preferences.audioVolume}
                      onChange={(e) => onUpdatePreferences({ audioVolume: parseFloat(e.target.value) })}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </label>

                  <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: theme.border }}>
                    <span className="text-xs" style={{ color: theme.muted }}>Standalone Offline App</span>
                    <PWAInstallButton theme={theme} />
                  </div>
                </div>
              </section>

              {/* Exports */}
              <section className="space-y-3">
                <h4 className="text-sm font-semibold">Export Streamed Codebase</h4>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onExportTxt}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium hover:opacity-85"
                    style={{ borderColor: theme.border, backgroundColor: theme.surface }}
                  >
                    <FileText className="w-4 h-4" /> Export .txt (E)
                  </button>
                  <button
                    type="button"
                    onClick={onExportJs}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium hover:opacity-85"
                    style={{ borderColor: theme.border, backgroundColor: theme.surface }}
                  >
                    <FileCode2 className="w-4 h-4" /> Export .js (J)
                  </button>
                  <button
                    type="button"
                    onClick={onExportHtml}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium hover:opacity-85"
                    style={{ borderColor: theme.border, backgroundColor: theme.surface }}
                  >
                    <Globe className="w-4 h-4" /> Export Offline HTML Runner (O)
                  </button>
                </div>
              </section>
            </div>
          )}

          {activeTab === 'themes' && (
            <div className="h-full overflow-y-auto p-5 space-y-6 studio-scroll">
              <section className="space-y-3">
                <h3 className="text-sm font-semibold font-display">Built-in Studio Themes</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {THEME_LIST.map((t) => {
                    const active = selectedThemeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTheme(t.id)}
                        className="p-4 rounded-lg border text-left transition-all"
                        style={{
                          backgroundColor: t.bg,
                          borderColor: active ? t.accent : t.border,
                          color: t.text,
                          boxShadow: active ? `0 0 0 1px ${t.accent}` : undefined,
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold">{t.name}</span>
                          {active && <Check className="w-4 h-4" style={{ color: t.accent }} />}
                        </div>
                        <div className="mt-2 font-mono-code text-xs flex items-center gap-2">
                          <span style={{ color: t.syntax.keyword }}>const</span>
                          <span style={{ color: t.syntax.fn }}>debtRatio</span>
                          <span style={{ color: t.syntax.operator }}>=</span>
                          <span style={{ color: t.syntax.number }}>68.4</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-3">
                <h4 className="text-sm font-semibold">Auto-Theme Schedule</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {([
                    ['off', 'Manual Selection'],
                    ['system', 'System Light / Dark Sync'],
                    ['schedule', 'Time of Day (07:00–19:00 Daylight)'],
                  ] as Array<[AutoThemeMode, string]>).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onSelectAutoTheme(mode)}
                      className="px-3.5 py-2.5 rounded-lg border text-xs font-medium text-left"
                      style={{
                        borderColor: autoThemeMode === mode ? theme.accent : theme.border,
                        backgroundColor: autoThemeMode === mode ? theme.activeLine : theme.surface,
                        color: autoThemeMode === mode ? theme.accent : theme.text,
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'shortcuts' && (
            <div className="h-full flex flex-col p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: theme.muted }} />
                  <input
                    type="text"
                    value={shortcutQuery}
                    onChange={(e) => setShortcutQuery(e.target.value)}
                    placeholder="Filter keyboard shortcuts..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border text-xs focus:outline-none"
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleDownloadShortcutsMd}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0"
                  style={{ borderColor: theme.border, backgroundColor: theme.surface }}
                >
                  <Download className="w-3.5 h-3.5" /> Download Markdown Cheat Sheet
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto studio-scroll divide-y" style={{ borderColor: theme.border }}>
                {filteredShortcuts.map((item) => (
                  <div key={item.action} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-semibold">{item.action}</div>
                      <div className="text-xs mt-0.5" style={{ color: theme.muted }}>
                        {item.category} · {item.description}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <kbd
                          key={idx}
                          className="px-2 py-1 rounded border text-[11px] font-mono-code"
                          style={{
                            backgroundColor: theme.surface,
                            borderColor: theme.border,
                            color: theme.accent,
                          }}
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="h-full flex flex-col p-5 space-y-4">
              <div
                className="rounded-lg border p-4 flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: theme.surface, borderColor: theme.border }}
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold">Non-Destructive History Playback</div>
                  <div className="text-xs tabular-nums" style={{ color: theme.muted }}>
                    {isPlaybackActive
                      ? `Replaying at ${playbackSpeedCps} CPS · Position ${playbackCursor.toLocaleString()} chars`
                      : `Current canonical cursor: ${cursorIndex.toLocaleString()} chars`}
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <label className="flex items-center gap-2 text-xs">
                    <span style={{ color: theme.muted }}>Replay CPS:</span>
                    <input
                      type="range"
                      min={25}
                      max={500}
                      step={25}
                      value={playbackSpeedCps}
                      onChange={(e) => onSetPlaybackSpeed(Number(e.target.value))}
                      className="w-24 accent-emerald-500"
                    />
                    <span className="font-mono-code tabular-nums w-12">{playbackSpeedCps}</span>
                  </label>
                  {!isPlaybackActive ? (
                    <>
                      <button
                        type="button"
                        onClick={onCreateCheckpoint}
                        className="px-3 py-1.5 rounded-md border text-xs font-medium"
                        style={{ borderColor: theme.border }}
                      >
                        Save Checkpoint
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartPlayback(0)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold"
                        style={{ backgroundColor: theme.accent, color: '#04120E' }}
                      >
                        <Play className="w-3.5 h-3.5" /> Replay from Start
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onStopPlayback(true)}
                        className="px-3 py-1.5 rounded-md text-xs font-semibold"
                        style={{ backgroundColor: theme.accent, color: '#04120E' }}
                      >
                        Adopt Position
                      </button>
                      <button
                        type="button"
                        onClick={() => onStopPlayback(false)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium"
                        style={{ borderColor: theme.border }}
                      >
                        <Square className="w-3.5 h-3.5" /> Exit Playback
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto studio-scroll space-y-2">
                {history.length === 0 ? (
                  <div className="text-xs py-8 text-center" style={{ color: theme.muted }}>
                    No timeline events recorded yet. Press Space to begin streaming.
                  </div>
                ) : (
                  history.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-4 p-3 rounded-lg border text-xs"
                      style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold">
                          {ev.type} <span style={{ color: theme.muted }} className="font-normal">· {ev.note}</span>
                        </div>
                        <div className="tabular-nums" style={{ color: theme.muted }}>
                          {new Date(ev.timestamp).toLocaleString()} · Line {ev.lineNumber} · {ev.cursorIndex.toLocaleString()} chars · {ev.speedId}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartPlayback(ev.cursorIndex)}
                        className="px-2.5 py-1.5 rounded border text-xs font-medium shrink-0"
                        style={{ borderColor: theme.border, color: theme.accent }}
                      >
                        Replay Here
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'stats' && (
            <div className="h-full overflow-y-auto p-5 space-y-5 studio-scroll">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  ['Active Session Time', totalHoursMins()],
                  ['Active Average CPM', `${avgCpm.toLocaleString()} CPM`],
                  ['Longest Session', `${Math.floor(stats.longestSessionMs / 60000)}m ${Math.floor((stats.longestSessionMs % 60000) / 1000)}s`],
                  ['Human Self-Corrections', `${stats.typosCorrected.toLocaleString()}`],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="p-3.5 rounded-lg border"
                    style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                  >
                    <div className="text-xs" style={{ color: theme.muted }}>{label}</div>
                    <div className="text-lg font-semibold font-mono-code tabular-nums mt-1">{val}</div>
                  </div>
                ))}
              </div>

              {/* Per-speed breakdown */}
              <div className="rounded-lg border p-4 space-y-3" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div className="text-sm font-semibold">Characters Streamed by Speed Preset</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
                  {SPEED_PRESETS.map((preset) => (
                    <div key={preset.id} className="p-2.5 rounded border" style={{ borderColor: theme.border, backgroundColor: theme.bg }}>
                      <div style={{ color: theme.muted }}>{preset.label}</div>
                      <div className="font-mono-code font-semibold mt-1">
                        {(stats.charsBySpeed[preset.id] ?? 0).toLocaleString()} chars
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 28-Day Activity Streak Calendar */}
              <div className="rounded-lg border p-4 space-y-3" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-sm font-semibold">28-Day Economics Research Streak</span>
                  <span style={{ color: theme.muted }}>Last 4 weeks</span>
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {calendarDays.map((day) => {
                    const intensity =
                      day.chars === 0
                        ? 0.12
                        : day.chars < 500
                          ? 0.35
                          : day.chars < 3000
                            ? 0.65
                            : 1;
                    return (
                      <div
                        key={day.date}
                        title={`${day.date}: ${day.chars.toLocaleString()} chars`}
                        className="h-8 rounded border flex items-center justify-center text-[10px] font-mono-code tabular-nums"
                        style={{
                          borderColor: theme.border,
                          backgroundColor: day.chars > 0 ? theme.accent : theme.bg,
                          opacity: day.chars > 0 ? intensity : 1,
                          color: day.chars > 1000 ? '#04120E' : theme.muted,
                        }}
                      >
                        {day.date.slice(8)}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Gemini AI Insights */}
              <div className="rounded-lg border p-4 space-y-3" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold">AI Coding-Flow & Research Insights</div>
                    <div className="text-xs" style={{ color: theme.muted }}>Server-side Gemini analysis of your study cadence</div>
                  </div>
                  <button
                    type="button"
                    disabled={aiLoading === 'insights'}
                    onClick={() =>
                      void callAiEndpoint(
                        'insights',
                        '/api/mbogo/ai/insights',
                        {
                          stats,
                          progressPct: (cursorIndex / Math.max(1, targetBuffer.length)) * 100,
                          activeDomain: 'Economics, Public Debt, Risk & Valuation',
                        },
                        (data) => setAiInsights(String(data.insights ?? ''))
                      )
                    }
                    className="px-3.5 py-1.5 rounded-md text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: theme.accent, color: '#04120E' }}
                  >
                    {aiLoading === 'insights' ? 'Analyzing...' : 'Generate Insights'}
                  </button>
                </div>
                {aiError && activeTab === 'stats' && (
                  <div className="text-xs text-rose-400">{aiError}</div>
                )}
                {aiInsights && (
                  <div className="text-xs leading-relaxed whitespace-pre-wrap p-3 rounded border" style={{ borderColor: theme.border, backgroundColor: theme.bg }}>
                    {aiInsights}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="h-full overflow-y-auto p-5 space-y-5 studio-scroll">
              {aiError && (
                <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">
                  {aiError}
                </div>
              )}

              {/* Generate Code */}
              <section className="rounded-lg border p-4 space-y-3" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Code2 className="w-4 h-4" style={{ color: theme.accent }} />
                    Generate Economics & Finance Code
                  </div>
                  <select
                    value={aiGenLang}
                    onChange={(e) => setAiGenLang(e.target.value as CodeLanguage)}
                    className="px-2.5 py-1 rounded border text-xs"
                    style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }}
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={aiGenPrompt}
                  onChange={(e) => setAiGenPrompt(e.target.value)}
                  className="w-full p-2.5 rounded-lg border text-xs focus:outline-none"
                  style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }}
                  placeholder="Describe the economic or financial model to generate and stream..."
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={aiLoading === 'generate'}
                    onClick={() =>
                      void callAiEndpoint(
                        'generate',
                        '/api/mbogo/ai/generate',
                        { prompt: aiGenPrompt, language: aiGenLang },
                        (data) => {
                          onStreamInjectedCode(`\n${String(data.code ?? '')}\n`, `AI ${aiGenLang}`);
                          onClose();
                        }
                      )
                    }
                    className="px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: theme.accent, color: '#04120E' }}
                  >
                    {aiLoading === 'generate' ? 'Synthesizing...' : 'Generate & Stream at Cursor'}
                  </button>
                </div>
              </section>

              {/* Analyze Buffer (Symbol Navigator) & Compress Stream */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="rounded-lg border p-4 space-y-3" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold">Analyze Buffer Symbols</div>
                    <input
                      type="text"
                      value={symbolFilter}
                      onChange={(e) => setSymbolFilter(e.target.value)}
                      placeholder="Search symbols..."
                      className="px-2.5 py-1 rounded border text-xs w-40"
                      style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }}
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto studio-scroll space-y-1">
                    {filteredSymbols.map((sym) => (
                      <button
                        key={`${sym.name}-${sym.line}`}
                        type="button"
                        onClick={() => {
                          onJumpToLine(sym.line);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs hover:opacity-80 text-left"
                        style={{ backgroundColor: theme.bg }}
                      >
                        <span className="font-mono-code truncate">
                          <span style={{ color: theme.syntax.keyword }}>{sym.kind}</span> {sym.name}
                        </span>
                        <span className="tabular-nums shrink-0 ml-2" style={{ color: theme.muted }}>
                          L{sym.line} · {sym.language}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="rounded-lg border p-4 space-y-3" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold">Compress Stream (DRY Refactor)</div>
                    <button
                      type="button"
                      disabled={aiLoading === 'compress'}
                      onClick={() => {
                        const excerpt = targetBuffer.slice(Math.max(0, cursorIndex - 2800), cursorIndex);
                        void callAiEndpoint(
                          'compress',
                          '/api/mbogo/ai/compress',
                          { snippet: excerpt || targetBuffer.slice(0, 2800), language: aiGenLang },
                          (data) => setAiCompressed(String(data.code ?? ''))
                        );
                      }}
                      className="px-3 py-1.5 rounded text-xs font-semibold disabled:opacity-50"
                      style={{ backgroundColor: theme.accentSecondary, color: '#111827' }}
                    >
                      {aiLoading === 'compress' ? 'Refining...' : 'Compress Latest Segment'}
                    </button>
                  </div>
                  {aiCompressed ? (
                    <div className="space-y-2">
                      <pre className="max-h-36 overflow-auto p-2.5 rounded border text-[11px] font-mono-code studio-scroll" style={{ backgroundColor: theme.bg, borderColor: theme.border }}>
                        {aiCompressed}
                      </pre>
                      <button
                        type="button"
                        onClick={() => {
                          onStreamInjectedCode(`\n${aiCompressed}\n`, 'AI DRY Refactor');
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded text-xs font-semibold"
                        style={{ backgroundColor: theme.accent, color: '#04120E' }}
                      >
                        Stream Refactored Code
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs" style={{ color: theme.muted }}>
                      Refactors the most recent active buffer segment into compact DRY functions while preserving economic equations.
                    </p>
                  )}
                </section>
              </div>

              {/* Ask AI */}
              <section className="rounded-lg border p-4 space-y-3" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div className="text-sm font-semibold">Ask AI (Grounded in Active Code Buffer)</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiQuestion}
                    onChange={(e) => setAiQuestion(e.target.value)}
                    placeholder="Ask about the debt equation, WACC sensitivity, VaR, or code architecture..."
                    className="flex-1 px-3 py-2 rounded-lg border text-xs focus:outline-none"
                    style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }}
                  />
                  <button
                    type="button"
                    disabled={aiLoading === 'analyze' || !aiQuestion.trim()}
                    onClick={() =>
                      void callAiEndpoint(
                        'analyze',
                        '/api/mbogo/ai/analyze',
                        {
                          question: aiQuestion,
                          bufferExcerpt: targetBuffer.slice(Math.max(0, cursorIndex - 6000), cursorIndex + 1000),
                        },
                        (data) => setAiAnswer(String(data.answer ?? ''))
                      )
                    }
                    className="px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: theme.accent, color: '#04120E' }}
                  >
                    {aiLoading === 'analyze' ? 'Thinking...' : 'Ask AI'}
                  </button>
                </div>
                {aiAnswer && (
                  <div className="p-3 rounded-lg border text-xs leading-relaxed whitespace-pre-wrap" style={{ backgroundColor: theme.bg, borderColor: theme.border }}>
                    {aiAnswer}
                  </div>
                )}
              </section>

              {/* Bot Prompt */}
              <section className="rounded-lg border p-4 space-y-3" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Bot className="w-4 h-4" style={{ color: theme.accentSecondary }} />
                    365-Day / 1,000-Project Economics Curriculum Bot Prompt
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(BOT_CURRICULUM_PROMPT);
                        setCopiedPrompt(true);
                        setTimeout(() => setCopiedPrompt(false), 1800);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded border text-xs"
                      style={{ borderColor: theme.border }}
                    >
                      <Copy className="w-3.5 h-3.5" /> {copiedPrompt ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiGenPrompt(BOT_CURRICULUM_PROMPT)}
                      className="px-2.5 py-1 rounded text-xs font-medium"
                      style={{ backgroundColor: theme.accent, color: '#04120E' }}
                    >
                      Inject into Generator
                    </button>
                  </div>
                </div>
                <pre className="p-3 rounded border text-[11px] font-mono-code whitespace-pre-wrap" style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.muted }}>
                  {BOT_CURRICULUM_PROMPT}
                </pre>
              </section>
            </div>
          )}

          {activeTab === 'seed' && (
            <div className="h-full overflow-y-auto p-5 space-y-4 studio-scroll">
              <div className="rounded-lg border p-5 space-y-4 max-w-xl" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div>
                  <h3 className="text-sm font-semibold font-display">Deterministic 100,000-Character Seed</h3>
                  <p className="text-xs mt-1" style={{ color: theme.muted }}>
                    Every seed generates a deterministic FNV-1a multi-language Economics & Finance codebase (TypeScript, Python, JavaScript, Go, Rust, SQL) starting with the 5 foundational programming pillars.
                  </p>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={seedInput}
                    onChange={(e) => setSeedInput(e.target.value)}
                    placeholder="Enter text or numeric seed..."
                    className="flex-1 px-3 py-2 rounded-lg border text-xs font-mono-code focus:outline-none"
                    style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const randomSeed = `mbogo-econ-${Math.floor(100000 + Math.random() * 900000)}`;
                      setSeedInput(randomSeed);
                    }}
                    className="px-3 py-2 rounded-lg border text-xs font-medium"
                    style={{ borderColor: theme.border }}
                  >
                    Randomize
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onRegenerateSeed(seedInput.trim() || 'mbogo-jnr-econ-2026');
                    onClose();
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold"
                  style={{ backgroundColor: theme.accent, color: '#04120E' }}
                >
                  Regenerate 100,000-Char Codebase
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
