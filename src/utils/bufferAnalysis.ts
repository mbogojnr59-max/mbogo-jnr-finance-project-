import type { CodeLanguage, CodeSymbol, HeatmapBucket } from '../types/studio';
import { inferLineLanguage } from './syntaxHighlight';

const SYMBOL_REGEXES: Array<{ regex: RegExp; kind: CodeSymbol['kind'] }> = [
  { regex: /^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_]\w*)/, kind: 'function' },
  { regex: /^\s*(?:export\s+)?class\s+([A-Za-z_]\w*)/, kind: 'class' },
  { regex: /^\s*(?:export\s+)?interface\s+([A-Za-z_]\w*)/, kind: 'interface' },
  { regex: /^\s*(?:pub\s+)?(?:fn|def|func)\s+([A-Za-z_]\w*)/, kind: 'function' },
  { regex: /^\s*(?:pub\s+)?struct\s+([A-Za-z_]\w*)/, kind: 'struct' },
  { regex: /^\s*type\s+([A-Z]\w*)\s+struct\b/, kind: 'struct' },
  { regex: /^\s*CREATE\s+(?:TABLE|VIEW)\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_]\w*)/i, kind: 'table' },
];

const DOMAIN_HINTS: Array<{ keywords: RegExp; label: string }> = [
  { keywords: /debt|deficit|inflation|cpi|taylor|fiscal|sovereign|bond_yield/i, label: 'Public Debt & Inflation' },
  { keywords: /working_capital|ccc|dio|dso|dpo|var|expected_shortfall|altman|liquidity/i, label: 'Risk & Working Capital' },
  { keywords: /fintech|payment|inclusion|mobile_money|remittance|ussd|merchant|credit_score/i, label: 'FinTech & Inclusion' },
  { keywords: /green|carbon|esg|transition|solar|lcoe|abatement|stranded/i, label: 'Sustainable Finance' },
  { keywords: /wacc|dcf|npv|irr|capex|valuation|fcff|terminal|roic/i, label: 'Valuation & Budgeting' },
];

function detectDomainLabel(slice: string): string {
  for (const hint of DOMAIN_HINTS) {
    if (hint.keywords.test(slice)) return hint.label;
  }
  return 'Economics & Finance Core';
}

export function extractBufferSymbols(buffer: string): CodeSymbol[] {
  const lines = buffer.split('\n');
  const symbols: CodeSymbol[] = [];
  let charOffset = 0;
  let lang: CodeLanguage = 'TypeScript';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    lang = inferLineLanguage(line, lang);
    for (const entry of SYMBOL_REGEXES) {
      const m = entry.regex.exec(line);
      if (m && m[1]) {
        symbols.push({
          name: m[1],
          kind: entry.kind,
          line: i + 1,
          charIndex: charOffset,
          language: lang,
        });
        break;
      }
    }
    charOffset += line.length + 1;
  }
  return symbols;
}

export function buildHeatmapBuckets(
  buffer: string,
  cursorIndex: number,
  bucketCount = 96
): HeatmapBucket[] {
  const totalLen = Math.max(1, buffer.length);
  const lines = buffer.split('\n');
  const lineStartChars: number[] = new Array(lines.length);
  let pos = 0;
  for (let i = 0; i < lines.length; i++) {
    lineStartChars[i] = pos;
    pos += lines[i].length + 1;
  }

  const findLineForChar = (charIdx: number): number => {
    let lo = 0;
    let hi = lineStartChars.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lineStartChars[mid] <= charIdx) {
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return Math.max(1, hi + 1);
  };

  const buckets: HeatmapBucket[] = [];
  let maxComplexityRaw = 1;

  const rawComplexities: number[] = [];
  for (let b = 0; b < bucketCount; b++) {
    const startChar = Math.floor((b / bucketCount) * totalLen);
    const endChar = Math.min(totalLen, Math.floor(((b + 1) / bucketCount) * totalLen));
    const slice = buffer.slice(startChar, endChar);

    const symbolMatches =
      slice.match(/\b(function|class|interface|def|func|fn|struct|import|export|CREATE|SELECT)\b/g)?.length ?? 0;
    const braceMatches = slice.match(/[{}()[\]]/g)?.length ?? 0;
    const score = symbolMatches * 4 + braceMatches * 0.5;
    if (score > maxComplexityRaw) maxComplexityRaw = score;
    rawComplexities.push(score);

    const startLine = findLineForChar(startChar);
    const endLine = findLineForChar(Math.max(startChar, endChar - 1));
    const span = Math.max(1, endChar - startChar);
    const streamedChars = Math.max(0, Math.min(span, cursorIndex - startChar));

    buckets.push({
      index: b,
      startChar,
      endChar,
      startLine,
      endLine,
      symbolCount: symbolMatches,
      complexity: 0,
      streamedRatio: streamedChars / span,
      hasCursor: cursorIndex >= startChar && cursorIndex <= endChar,
      domainLabel: detectDomainLabel(slice),
    });
  }

  for (let b = 0; b < bucketCount; b++) {
    buckets[b].complexity = Math.min(1, rawComplexities[b] / maxComplexityRaw);
  }

  return buckets;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildOfflineHtmlRunner(code: string, seed: string): string {
  const escapedCode = code
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Mbogo Jnr — Offline Economics & Finance Archive (${seed})</title>
  <style>
    body { margin: 0; background: #0B1120; color: #E2E8F0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    header { padding: 16px 24px; border-bottom: 1px solid #1E293B; display: flex; justify-content: space-between; align-items: center; font-family: system-ui, sans-serif; }
    h1 { margin: 0; font-size: 16px; font-weight: 600; }
    span { font-size: 12px; color: #94A3B8; }
    pre { margin: 0; padding: 24px; overflow-x: auto; font-size: 13px; line-height: 1.6; tab-size: 2; }
  </style>
</head>
<body>
  <header>
    <h1>Mbogo Jnr — Economics & Finance Code Export</h1>
    <span>Seed: ${seed} · ${code.length.toLocaleString()} chars</span>
  </header>
  <pre><code>${escapedCode}</code></pre>
</body>
</html>`;
}
