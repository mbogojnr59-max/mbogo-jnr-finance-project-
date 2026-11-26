import type { AutoThemeMode, StudioTheme, ThemeId } from '../types/studio';

export const STUDIO_THEMES: Record<ThemeId, StudioTheme> = {
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    isDark: true,
    bg: '#0B1120',
    surface: '#111827',
    surfaceElevated: '#172235',
    border: '#1E293B',
    text: '#E2E8F0',
    muted: '#94A3B8',
    accent: '#10B981',
    accentSecondary: '#F59E0B',
    gutter: '#080D19',
    activeLine: 'rgba(16, 185, 129, 0.08)',
    syntax: {
      keyword: '#38BDF8',
      type: '#F59E0B',
      string: '#34D399',
      number: '#FB923C',
      comment: '#64748B',
      fn: '#A78BFA',
      operator: '#94A3B8',
      punctuation: '#64748B',
    },
  },
  solarized: {
    id: 'solarized',
    name: 'Solarized Dark',
    isDark: true,
    bg: '#002B36',
    surface: '#073642',
    surfaceElevated: '#0C414F',
    border: '#134957',
    text: '#EEE8D5',
    muted: '#93A1A1',
    accent: '#2AA198',
    accentSecondary: '#B58900',
    gutter: '#00242E',
    activeLine: 'rgba(42, 161, 152, 0.10)',
    syntax: {
      keyword: '#859900',
      type: '#B58900',
      string: '#2AA198',
      number: '#D33682',
      comment: '#657B83',
      fn: '#268BD2',
      operator: '#93A1A1',
      punctuation: '#839496',
    },
  },
  gruvbox: {
    id: 'gruvbox',
    name: 'Gruvbox',
    isDark: true,
    bg: '#1D2021',
    surface: '#282828',
    surfaceElevated: '#32302F',
    border: '#3C3836',
    text: '#EBDBB2',
    muted: '#A89984',
    accent: '#B8BB26',
    accentSecondary: '#FABD2F',
    gutter: '#181A1B',
    activeLine: 'rgba(184, 187, 38, 0.08)',
    syntax: {
      keyword: '#FB4934',
      type: '#FABD2F',
      string: '#B8BB26',
      number: '#D3869B',
      comment: '#928374',
      fn: '#8EC07C',
      operator: '#FE8019',
      punctuation: '#A89984',
    },
  },
  tokyo: {
    id: 'tokyo',
    name: 'Tokyo Night',
    isDark: true,
    bg: '#1A1B26',
    surface: '#222436',
    surfaceElevated: '#292D42',
    border: '#343A55',
    text: '#C0CAF5',
    muted: '#7AA2F7',
    accent: '#73DACA',
    accentSecondary: '#E0AF68',
    gutter: '#15161E',
    activeLine: 'rgba(115, 218, 202, 0.08)',
    syntax: {
      keyword: '#BB9AF7',
      type: '#2AC3DE',
      string: '#9ECE6A',
      number: '#FF9E64',
      comment: '#565F89',
      fn: '#7AA2F7',
      operator: '#89DDFF',
      punctuation: '#787C99',
    },
  },
  deepsea: {
    id: 'deepsea',
    name: 'Deep Sea',
    isDark: true,
    bg: '#061826',
    surface: '#0B2336',
    surfaceElevated: '#102E46',
    border: '#183C59',
    text: '#E0F2FE',
    muted: '#7DD3FC',
    accent: '#22D3EE',
    accentSecondary: '#FBBF24',
    gutter: '#04121D',
    activeLine: 'rgba(34, 211, 238, 0.08)',
    syntax: {
      keyword: '#38BDF8',
      type: '#FBBF24',
      string: '#2DD4BF',
      number: '#F472B6',
      comment: '#5B82A3',
      fn: '#818CF8',
      operator: '#7DD3FC',
      punctuation: '#6489A6',
    },
  },
  daylight: {
    id: 'daylight',
    name: 'Daylight',
    isDark: false,
    bg: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceElevated: '#F1F5F9',
    border: '#E2E8F0',
    text: '#0F172A',
    muted: '#475569',
    accent: '#059669',
    accentSecondary: '#D97706',
    gutter: '#F1F5F9',
    activeLine: 'rgba(5, 150, 105, 0.07)',
    syntax: {
      keyword: '#0369A1',
      type: '#B45309',
      string: '#047857',
      number: '#C2410C',
      comment: '#64748B',
      fn: '#6D28D9',
      operator: '#475569',
      punctuation: '#64748B',
    },
  },
};

export const THEME_LIST: StudioTheme[] = Object.values(STUDIO_THEMES);

export function resolveEffectiveTheme(
  selectedThemeId: ThemeId,
  autoMode: AutoThemeMode,
  systemPrefersDark: boolean,
  now: Date = new Date()
): StudioTheme {
  if (autoMode === 'system') {
    if (systemPrefersDark) {
      return selectedThemeId === 'daylight' ? STUDIO_THEMES.midnight : STUDIO_THEMES[selectedThemeId];
    }
    return STUDIO_THEMES.daylight;
  }
  if (autoMode === 'schedule') {
    const hour = now.getHours();
    const isDaytime = hour >= 7 && hour < 19;
    if (isDaytime) {
      return STUDIO_THEMES.daylight;
    }
    return selectedThemeId === 'daylight' ? STUDIO_THEMES.midnight : STUDIO_THEMES[selectedThemeId];
  }
  return STUDIO_THEMES[selectedThemeId] ?? STUDIO_THEMES.midnight;
}

export function applyThemeToDocument(theme: StudioTheme): void {
  const root = document.documentElement;
  if (theme.isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.style.setProperty('--studio-bg', theme.bg);
  root.style.setProperty('--studio-surface', theme.surface);
  root.style.setProperty('--studio-surface-elevated', theme.surfaceElevated);
  root.style.setProperty('--studio-border', theme.border);
  root.style.setProperty('--studio-text', theme.text);
  root.style.setProperty('--studio-muted', theme.muted);
  root.style.setProperty('--studio-accent', theme.accent);
  root.style.setProperty('--studio-accent-secondary', theme.accentSecondary);
  root.style.setProperty('--studio-gutter', theme.gutter);
  root.style.setProperty('--studio-active-line', theme.activeLine);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.bg);
  }
}
