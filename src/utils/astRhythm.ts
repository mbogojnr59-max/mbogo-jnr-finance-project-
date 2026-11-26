import type { HumanErrorRate } from '../types/studio';

export interface CadenceDecision {
  delayMs: number;
  isThinking: boolean;
}

export interface PendingCorrection {
  wrongChars: string;
  pauseBeforeDeleteMs: number;
  deleteSteps: number;
  reason: 'typo' | 'formula-slip';
}

const ADJACENT_KEY_MAP: Record<string, string> = {
  a: 's', s: 'd', d: 'f', f: 'g', e: 'r', r: 't', t: 'y', i: 'o', o: 'p',
  n: 'm', m: 'n', c: 'v', l: 'k', u: 'i', p: 'o', g: 'h', h: 'j',
};

const PEDAGOGICAL_SLIPS: Array<{ match: string; wrong: string }> = [
  { match: 'realGdpGrowth', wrong: 'nominalGdp' },
  { match: 'primaryBalance', wrong: 'totalDeficit' },
  { match: 'cashConversionCycle', wrong: 'workingCapDays' },
  { match: 'greeniumBps', wrong: 'carbonYield' },
  { match: 'terminalGrowth', wrong: 'perpetualRate' },
  { match: 'afterTaxDebt', wrong: 'preTaxKd' },
  { match: 'fisherRealRate', wrong: 'nominalYield' },
];

export function computeAstHumanCadence(
  buffer: string,
  index: number,
  baseIntervalMs: number,
  humanRhythm: boolean
): CadenceDecision {
  if (!humanRhythm || index <= 0 || index >= buffer.length) {
    return { delayMs: baseIntervalMs, isThinking: false };
  }

  const ch = buffer[index];
  const prev = buffer[index - 1];
  const next = buffer[index + 1] ?? '';

  // At high speed presets (>= 50 CPS), scale pauses down proportionally so high-speed streaming stays responsive
  const isFastPreset = baseIntervalMs <= 25;
  let multiplier = 1.0;
  let isThinking = false;

  // Deterministic pseudo-jitter based on character index for organic rhythm
  const hash = ((index * 2654435761) >>> 0) % 100;
  const jitter = 0.78 + (hash / 100) * 0.44; // 0.78x to 1.22x

  if (ch === '\n') {
    // Pause slightly longer at blank lines or closing blocks
    if (prev === '\n') {
      multiplier = isFastPreset ? 2.4 : 3.2;
      isThinking = true;
    } else if (prev === '}' || prev === ';') {
      multiplier = isFastPreset ? 1.8 : 2.3;
      isThinking = !isFastPreset;
    } else {
      multiplier = isFastPreset ? 1.5 : 1.9;
    }
  } else if (ch === '{' || ch === '}') {
    multiplier = isFastPreset ? 1.4 : 1.85;
    isThinking = !isFastPreset && ch === '{';
  } else if (ch === ';') {
    multiplier = isFastPreset ? 1.25 : 1.55;
  } else if ((ch === '/' && next === '/') || (ch === '#' && prev === '\n') || (ch === '-' && next === '-')) {
    // Thinking pause before authoring an economic formula comment
    multiplier = isFastPreset ? 1.6 : 2.4;
    isThinking = true;
  } else if ('=+-*/<>'.includes(ch)) {
    multiplier = isFastPreset ? 1.1 : 1.28;
  } else if (/[a-zA-Z0-9_]/.test(ch) && /[a-zA-Z0-9_]/.test(prev)) {
    // Smooth burst flow inside identifiers
    multiplier = 0.84;
  }

  const rawDelay = Math.max(2, Math.round(baseIntervalMs * multiplier * jitter));
  if (rawDelay >= 450 && multiplier >= 1.8) {
    isThinking = true;
  }

  return {
    delayMs: rawDelay,
    isThinking,
  };
}

export function maybeCreateHumanError(
  buffer: string,
  index: number,
  baseIntervalMs: number,
  humanRhythm: boolean,
  errorRate: HumanErrorRate,
  recentErrorAt: number
): PendingCorrection | null {
  if (!humanRhythm || errorRate === 'off') return null;
  // Don't inject noisy typos during ultra-fast Turbo/Rapid presets where backspacing blurs
  if (baseIntervalMs < 40) return null;
  // Minimum cooldown of 22 characters between self-corrections
  if (index - recentErrorAt < 22) return null;
  if (index < 4 || index >= buffer.length - 12) return null;

  const ch = buffer[index];
  const prev = buffer[index - 1];

  // Check for pedagogical variable/concept slip at identifier start
  if (!/[A-Za-z]/.test(prev) && /[A-Za-z]/.test(ch)) {
    for (const slip of PEDAGOGICAL_SLIPS) {
      if (buffer.startsWith(slip.match, index)) {
        const triggerRoll = ((index * 1103515245 + 12345) >>> 16) % 100;
        const threshold = errorRate === 'natural' ? 42 : 20;
        if (triggerRoll < threshold) {
          const partialWrong = slip.wrong.slice(0, Math.min(6, slip.wrong.length));
          return {
            wrongChars: partialWrong,
            pauseBeforeDeleteMs: Math.min(650, Math.max(220, Math.round(baseIntervalMs * 0.52))),
            deleteSteps: partialWrong.length,
            reason: 'formula-slip',
          };
        }
      }
    }
  }

  // Standard adjacent-key typo inside identifiers (not comments/whitespace)
  if (!/[a-z]/.test(ch) || !/[a-z]/.test(prev)) return null;
  const adjacent = ADJACENT_KEY_MAP[ch];
  if (!adjacent) return null;

  const roll = ((index * 1664525 + 1013904223) >>> 20) % 100;
  const pct = errorRate === 'natural' ? 6 : 3;
  if (roll >= pct) return null;

  // Type 1-2 wrong characters (adjacent key + maybe next char) before noticing and correcting
  const extraChar = /[a-z]/.test(buffer[index + 1] ?? '') && roll % 2 === 0 ? buffer[index + 1] : '';
  const wrongChars = adjacent + extraChar;

  return {
    wrongChars,
    pauseBeforeDeleteMs: Math.min(520, Math.max(180, Math.round(baseIntervalMs * 0.42))),
    deleteSteps: wrongChars.length,
    reason: 'typo',
  };
}
