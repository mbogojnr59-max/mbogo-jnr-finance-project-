export type CodeLanguage = 'TypeScript' | 'Python' | 'JavaScript' | 'Go' | 'Rust' | 'SQL';

export type EconomicsDomainId =
  | 'public_debt_inflation'
  | 'risk_working_capital'
  | 'fintech_inclusion'
  | 'sustainable_transition'
  | 'corporate_valuation';

export type SpeedId = '1cps' | '5cpm' | '10cps' | '50cps' | '80cps' | '100cps' | '250cps';

export interface SpeedPreset {
  id: SpeedId;
  key: string;
  label: string;
  shortLabel: string;
  cps: number;
  intervalMs: number;
}

export const SPEED_PRESETS: SpeedPreset[] = [
  { id: '1cps', key: '1', label: '1 CPS · Standard', shortLabel: '1 CPS', cps: 1, intervalMs: 1000 },
  { id: '5cpm', key: '2', label: '5 CPM · Ambient', shortLabel: '5 CPM', cps: 5 / 60, intervalMs: 12000 },
  { id: '10cps', key: '3', label: '10 CPS · Fast', shortLabel: '10 CPS', cps: 10, intervalMs: 100 },
  { id: '50cps', key: '4', label: '50 CPS · Test Boost', shortLabel: '50 CPS', cps: 50, intervalMs: 20 },
  { id: '80cps', key: '5', label: '80 CPS · Surge', shortLabel: '80 CPS', cps: 80, intervalMs: 12.5 },
  { id: '100cps', key: '6', label: '100 CPS · Rapid', shortLabel: '100 CPS', cps: 100, intervalMs: 10 },
  { id: '250cps', key: '7', label: '250 CPS · Turbo', shortLabel: '250 CPS', cps: 250, intervalMs: 4 },
];

export type ThemeId = 'midnight' | 'solarized' | 'gruvbox' | 'tokyo' | 'deepsea' | 'daylight';
export type AutoThemeMode = 'off' | 'system' | 'schedule';
export type HumanErrorRate = 'off' | 'subtle' | 'natural';

export interface StudioTheme {
  id: ThemeId;
  name: string;
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentSecondary: string;
  gutter: string;
  activeLine: string;
  syntax: {
    keyword: string;
    type: string;
    string: string;
    number: string;
    comment: string;
    fn: string;
    operator: string;
    punctuation: string;
  };
}

export type HistoryEventType =
  | 'STARTED'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CHECKPOINT'
  | 'REGENERATED'
  | 'AI_GENERATED';

export interface HistoryEvent {
  id: string;
  type: HistoryEventType;
  timestamp: string;
  cursorIndex: number;
  lineNumber: number;
  speedId: SpeedId;
  note: string;
}

export interface SessionStats {
  totalActiveMs: number;
  longestSessionMs: number;
  charsBySpeed: Record<SpeedId, number>;
  dailyChars: Record<string, number>; // YYYY-MM-DD -> chars streamed
  typosCorrected: number;
}

export interface StudioPreferences {
  wordWrap: boolean;
  autoScroll: boolean;
  humanRhythm: boolean;
  humanErrorRate: HumanErrorRate;
  audioEnabled: boolean;
  audioVolume: number; // 0..1
  dockMarketLab: boolean;
}

export type ModalTab =
  | 'market'
  | 'scenarios'
  | 'settings'
  | 'themes'
  | 'shortcuts'
  | 'history'
  | 'stats'
  | 'ai'
  | 'seed';

export interface HeatmapBucket {
  index: number;
  startChar: number;
  endChar: number;
  startLine: number;
  endLine: number;
  symbolCount: number;
  complexity: number; // 0..1
  streamedRatio: number; // 0..1
  hasCursor: boolean;
  domainLabel: string;
}

export interface CodeSymbol {
  name: string;
  kind: 'function' | 'class' | 'interface' | 'struct' | 'table' | 'const';
  line: number;
  charIndex: number;
  language: CodeLanguage;
}

export interface ShortcutItem {
  keys: string[];
  action: string;
  category: 'Playback' | 'Viewport' | 'Audio & Rhythm' | 'Tools & Export';
  description: string;
}

export const KEYBOARD_SHORTCUTS: ShortcutItem[] = [
  { keys: ['Space'], action: 'Start / Pause / Resume', category: 'Playback', description: 'Toggle code streaming without modal clutter.' },
  { keys: ['1', '–', '7'], action: 'Select Speed Preset', category: 'Playback', description: 'Switch between 1 CPS Standard up to 250 CPS Turbo.' },
  { keys: ['B'], action: 'Toggle Boost (1 ↔ 50 CPS)', category: 'Playback', description: 'Quickly toggle between 1 CPS and 50 CPS Test Boost.' },
  { keys: ['Z'], action: 'Zen Mode', category: 'Viewport', description: 'Hide header and progress bar for 100% pure code focus.' },
  { keys: ['F'], action: 'Fullscreen Focus', category: 'Viewport', description: 'Enter or exit browser fullscreen mode.' },
  { keys: ['W'], action: 'Word Wrap', category: 'Viewport', description: 'Toggle soft line wrapping inside the virtualized editor.' },
  { keys: ['S'], action: 'Auto-Scroll', category: 'Viewport', description: 'Automatically follow the active cursor line on line advances.' },
  { keys: ['P'], action: 'AST Human Rhythm', category: 'Audio & Rhythm', description: 'Toggle AST-aware micro-pauses and thinking caret cadence.' },
  { keys: ['M'], action: 'Typewriter Audio', category: 'Audio & Rhythm', description: 'Toggle synthesized mechanical keystroke clicks.' },
  { keys: ['['], action: 'Decrease Audio Volume', category: 'Audio & Rhythm', description: 'Lower mechanical typewriter volume by 10%.' },
  { keys: [']'], action: 'Increase Audio Volume', category: 'Audio & Rhythm', description: 'Raise mechanical typewriter volume by 10%.' },
  { keys: [',', '?'], action: 'Open Settings & Tools', category: 'Tools & Export', description: 'Open the tabbed configuration, Market Lab, and AI studio.' },
  { keys: ['V'], action: 'Market Data Lab', category: 'Tools & Export', description: 'Open real-time economics & finance data visualization tools.' },
  { keys: ['N'], action: 'Economics Scenarios', category: 'Tools & Export', description: 'Quickly inject boilerplate code for debt, inflation, or capital budgeting.' },
  { keys: ['T'], action: 'Themes', category: 'Tools & Export', description: 'Open theme presets and auto-theme schedule.' },
  { keys: ['H', 'C'], action: 'History & Playback', category: 'Tools & Export', description: 'Browse checkpoints and replay typing history.' },
  { keys: ['I'], action: 'Session Stats', category: 'Tools & Export', description: 'View active time, CPM, speed breakdown, and AI insights.' },
  { keys: ['A'], action: 'AI Studio', category: 'Tools & Export', description: 'Generate economics code, inspect symbols, or ask AI.' },
  { keys: ['G'], action: 'Regenerate Seed', category: 'Tools & Export', description: 'Generate a fresh deterministic 100,000-character codebase.' },
  { keys: ['E'], action: 'Export .txt', category: 'Tools & Export', description: 'Download streamed code as a plain text file.' },
  { keys: ['J'], action: 'Export .js', category: 'Tools & Export', description: 'Download streamed code as a JavaScript module.' },
  { keys: ['O'], action: 'Export Offline Runner (.html)', category: 'Tools & Export', description: 'Download a self-contained offline HTML code runner.' },
  { keys: ['Esc'], action: 'Exit Zen / Close Modal', category: 'Viewport', description: 'Return from Zen Mode or dismiss the open dialog.' },
];

export const TARGET_BUFFER_LENGTH = 100_000;
