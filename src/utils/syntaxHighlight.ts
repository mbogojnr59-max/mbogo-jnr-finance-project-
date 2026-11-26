import type { CodeLanguage, StudioTheme } from '../types/studio';

export type TokenType =
  | 'plain'
  | 'keyword'
  | 'type'
  | 'string'
  | 'number'
  | 'comment'
  | 'fn'
  | 'operator'
  | 'punctuation';

export interface CodeToken {
  text: string;
  type: TokenType;
}

const KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'of', 'in',
  'export', 'import', 'from', 'type', 'interface', 'class', 'extends', 'implements', 'new',
  'try', 'catch', 'throw', 'finally', 'async', 'await', 'switch', 'case', 'default', 'break',
  'continue', 'readonly', 'private', 'public', 'protected', 'static',
  // Python
  'def', 'elif', 'except', 'raise', 'with', 'as', 'lambda', 'yield', 'pass', 'True', 'False', 'None',
  'and', 'or', 'not', 'is', 'dataclass',
  // Go
  'package', 'func', 'struct', 'range', 'defer', 'go', 'chan', 'select', 'map', 'make', 'nil',
  // Rust
  'fn', 'pub', 'mut', 'impl', 'trait', 'enum', 'match', 'use', 'mod', 'loop', 'Some', 'Ok', 'Err', 'self',
  // SQL
  'SELECT', 'FROM', 'WHERE', 'GROUP', 'BY', 'ORDER', 'HAVING', 'WITH', 'AS', 'JOIN', 'LEFT', 'INNER',
  'ON', 'OVER', 'PARTITION', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'CREATE', 'TABLE', 'VIEW',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'SUM', 'AVG', 'COUNT', 'ROUND', 'COALESCE', 'DESC', 'ASC',
]);

const TYPES = new Set([
  'number', 'string', 'boolean', 'void', 'unknown', 'never', 'Record', 'Array', 'Promise', 'Map', 'Set',
  'int', 'float', 'bool', 'str', 'list', 'dict', 'tuple', 'Optional', 'List', 'Dict', 'float64', 'int64',
  'error', 'f64', 'f32', 'usize', 'u64', 'i64', 'Vec', 'Result', 'Option', 'String',
  'NUMERIC', 'DECIMAL', 'INTEGER', 'VARCHAR', 'DATE', 'TIMESTAMP', 'BOOLEAN', 'SERIAL', 'PRIMARY', 'KEY',
  'DebtScenario', 'MacroRegime', 'WorkingCapitalCycle', 'ValuationResult', 'GreenBondProfile',
  'PaymentLedgerEntry', 'FiscalBalanceSheet', 'InflationVector', 'RiskMetrics', 'CapexProject',
]);

export function inferLineLanguage(line: string, prevLanguage: CodeLanguage = 'TypeScript'): CodeLanguage {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('--') || /^(SELECT|WITH|CREATE\s+TABLE|CREATE\s+VIEW|INSERT\s+INTO)\b/i.test(trimmed)) {
    return 'SQL';
  }
  if (trimmed.startsWith('#') || /^(def |class [A-Z]\w*\(|from \w+ import |import numpy|@dataclass)/.test(trimmed)) {
    return 'Python';
  }
  if (/^(package |func |type \w+ struct\b|var \w+ =|\w+\s*:=)/.test(trimmed)) {
    return 'Go';
  }
  if (/^(pub fn |fn |pub struct |struct |impl |use std::|let mut )/.test(trimmed)) {
    return 'Rust';
  }
  if (/^(export |interface |type [A-Z]\w* =|const \w+: |function \w+\(.*\): )/.test(trimmed)) {
    return 'TypeScript';
  }
  if (/^(const |let |function |module\.exports)/.test(trimmed)) {
    return 'JavaScript';
  }
  return prevLanguage;
}

export function tokenizeCodeLine(line: string, language: CodeLanguage): CodeToken[] {
  const tokens: CodeToken[] = [];
  let i = 0;
  const n = line.length;

  const pushToken = (text: string, type: TokenType) => {
    if (!text) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      prev.text += text;
    } else {
      tokens.push({ text, type });
    }
  };

  while (i < n) {
    const ch = line[i];
    const two = line.slice(i, i + 2);

    // Comments
    if (
      two === '//' ||
      (ch === '#' && (language === 'Python' || line.trimStart().startsWith('#'))) ||
      (two === '--' && (language === 'SQL' || line.trimStart().startsWith('--')))
    ) {
      pushToken(line.slice(i), 'comment');
      break;
    }

    // Strings
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < n) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      pushToken(line.slice(i, j), 'string');
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z_]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9._eE+-]/.test(line[j])) {
        if ((line[j] === '+' || line[j] === '-') && line[j - 1] !== 'e' && line[j - 1] !== 'E') {
          break;
        }
        j++;
      }
      pushToken(line.slice(i, j), 'number');
      i = j;
      continue;
    }

    // Identifiers / keywords / types / function calls
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(line[j])) {
        j++;
      }
      const word = line.slice(i, j);
      const nextNonSpace = line.slice(j).trimStart()[0];
      if (KEYWORDS.has(word) || (language === 'SQL' && KEYWORDS.has(word.toUpperCase()))) {
        pushToken(word, 'keyword');
      } else if (TYPES.has(word) || (/^[A-Z][A-Za-z0-9_]*$/.test(word) && word.length > 1)) {
        pushToken(word, 'type');
      } else if (nextNonSpace === '(') {
        pushToken(word, 'fn');
      } else {
        pushToken(word, 'plain');
      }
      i = j;
      continue;
    }

    // Operators
    if ('=+-*/<>!&|%^~?:'.includes(ch)) {
      let j = i + 1;
      while (j < n && '=+-*/<>!&|%^~?:'.includes(line[j]) && j - i < 3) {
        j++;
      }
      pushToken(line.slice(i, j), 'operator');
      i = j;
      continue;
    }

    // Punctuation
    if ('{}[]().,;@'.includes(ch)) {
      pushToken(ch, 'punctuation');
      i++;
      continue;
    }

    // Whitespace or other
    let j = i + 1;
    while (
      j < n &&
      !/[A-Za-z0-9_"'`{}[\]().,;@=+\-*/<>!&|%^~?:#]/.test(line[j])
    ) {
      j++;
    }
    pushToken(line.slice(i, j), 'plain');
    i = j;
  }

  return tokens;
}

export function tokenColor(type: TokenType, theme: StudioTheme): string {
  switch (type) {
    case 'keyword':
      return theme.syntax.keyword;
    case 'type':
      return theme.syntax.type;
    case 'string':
      return theme.syntax.string;
    case 'number':
      return theme.syntax.number;
    case 'comment':
      return theme.syntax.comment;
    case 'fn':
      return theme.syntax.fn;
    case 'operator':
      return theme.syntax.operator;
    case 'punctuation':
      return theme.syntax.punctuation;
    default:
      return theme.text;
  }
}
