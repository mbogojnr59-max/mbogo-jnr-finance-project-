import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const AUTOSAVE_FILE = path.resolve(DATA_DIR, 'autosave.json');
const MAX_AUTOSAVE_BYTES = 512 * 1024; // 512 KB cap
const MODEL_NAME = 'gemini-4-hydrogen';

interface AutosavePayload {
  seed: string;
  cursorIndex: number;
  speedId: string;
  themeId: string;
  autoThemeMode: string;
  history: unknown[];
  stats: Record<string, unknown>;
  preferences: Record<string, unknown>;
  customOverlay?: string;
  updatedAt: string;
}

let inMemoryAutosave: AutosavePayload | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadAutosaveFromDisk(): AutosavePayload | null {
  try {
    if (!AUTOSAVE_FILE.startsWith(DATA_DIR + path.sep)) return null;
    if (fs.existsSync(AUTOSAVE_FILE)) {
      const raw = fs.readFileSync(AUTOSAVE_FILE, 'utf-8');
      return JSON.parse(raw) as AutosavePayload;
    }
  } catch {
    // Fallback cleanly to in-memory state
  }
  return null;
}

function saveAutosaveToDisk(payload: AutosavePayload): void {
  try {
    ensureDataDir();
    if (!AUTOSAVE_FILE.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(AUTOSAVE_FILE, JSON.stringify(payload), 'utf-8');
  } catch {
    // Keep in-memory state even if disk write is unavailable
  }
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeLanguage(lang: unknown): string {
  const allowed = ['TypeScript', 'Python', 'JavaScript', 'Go', 'Rust', 'SQL'];
  if (typeof lang === 'string' && allowed.includes(lang)) {
    return lang;
  }
  return 'TypeScript';
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```[a-zA-Z0-9_-]*\n([\s\S]*?)```$/.exec(trimmed);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trimEnd() + '\n';
  }
  return trimmed + '\n';
}

function handleGeminiError(res: express.Response, err: unknown, fallbackContext: string): void {
  const message = err instanceof Error ? err.message : String(err);
  const status =
    message.includes('PERMISSION_DENIED') || message.includes('403')
      ? 403
      : message.includes('API_KEY_INVALID') || message.includes('400')
        ? 400
        : message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
          ? 429
          : 500;
  res.status(status).json({
    error: `${fallbackContext}: ${message}`,
  });
}

async function startServer(): Promise<void> {
  inMemoryAutosave = loadAutosaveFromDisk();

  const app = express();
  app.use(express.json({ limit: '512kb' }));

  const handleGetAutosave = (_req: express.Request, res: express.Response): void => {
    res.json({ ok: true, data: inMemoryAutosave });
  };

  const handlePostAutosave = (req: express.Request, res: express.Response): void => {
    try {
      const body = req.body as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid autosave payload.' });
        return;
      }
      const serialized = JSON.stringify(body);
      if (Buffer.byteLength(serialized, 'utf-8') > MAX_AUTOSAVE_BYTES) {
        res.status(413).json({ error: 'Autosave payload exceeds maximum allowed size.' });
        return;
      }
      const payload: AutosavePayload = {
        seed: typeof body.seed === 'string' ? body.seed.slice(0, 128) : 'mbogo-jnr-econ-2026',
        cursorIndex:
          typeof body.cursorIndex === 'number' && Number.isFinite(body.cursorIndex)
            ? Math.max(0, Math.min(100000, Math.floor(body.cursorIndex)))
            : 0,
        speedId: typeof body.speedId === 'string' ? body.speedId.slice(0, 32) : '1cps',
        themeId: typeof body.themeId === 'string' ? body.themeId.slice(0, 32) : 'midnight',
        autoThemeMode: typeof body.autoThemeMode === 'string' ? body.autoThemeMode.slice(0, 24) : 'off',
        history: Array.isArray(body.history) ? body.history.slice(0, 200) : [],
        stats: typeof body.stats === 'object' && body.stats !== null ? (body.stats as Record<string, unknown>) : {},
        preferences:
          typeof body.preferences === 'object' && body.preferences !== null
            ? (body.preferences as Record<string, unknown>)
            : {},
        customOverlay: typeof body.customOverlay === 'string' ? body.customOverlay.slice(0, 20000) : undefined,
        updatedAt: new Date().toISOString(),
      };
      inMemoryAutosave = payload;
      saveAutosaveToDisk(payload);
      res.json({ ok: true, updatedAt: payload.updatedAt });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to persist autosave.' });
    }
  };

  const handleAiGenerate = async (req: express.Request, res: express.Response): Promise<void> => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { prompt?: unknown; language?: unknown; domain?: unknown };
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    const language = sanitizeLanguage(body?.language);
    const domain =
      typeof body?.domain === 'string' && body.domain.trim()
        ? body.domain.trim().slice(0, 140)
        : 'Macroeconomics, Public Debt & Financial Valuation';

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Generate clean, idiomatic, executable ${language} code for an economics and finance student research studio.\nDomain focus: ${domain}\nTask: ${prompt}\n\nOutput ONLY valid ${language} code with concise quantitative comments and formulas. Do not include markdown fences or explanatory prose outside code comments.`,
        config: {
          systemInstruction:
            'You are a senior quantitative economist and financial software engineer for Mbogo Jnr. Write rigorous, realistic, executable code strictly focused on economics and finance (public debt, fiscal deficits, inflation, financial risk, working capital, fintech/financial inclusion, sustainable finance/energy transition, corporate valuation/capital budgeting). Never emit markdown code fences.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const code = stripCodeFences(response.text ?? '');
      if (!code.trim()) {
        res.status(502).json({ error: 'AI returned an empty code response.' });
        return;
      }
      res.json({ ok: true, code, language });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to generate economics code');
    }
  };

  const handleAiCompress = async (req: express.Request, res: express.Response): Promise<void> => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { snippet?: unknown; language?: unknown };
    const snippet = typeof body?.snippet === 'string' ? body.snippet.trim().slice(0, 12000) : '';
    if (!snippet) {
      res.status(400).json({ error: 'Code snippet is required for compression.' });
      return;
    }
    const language = sanitizeLanguage(body?.language);

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Refactor and compress the following ${language} economics/finance code segment into clean, compact DRY code while preserving mathematical accuracy and readability:\n\n${snippet}`,
        config: {
          systemInstruction:
            'You are a quantitative code architect. Return ONLY the refactored DRY code with no markdown fences and no surrounding prose.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const compressed = stripCodeFences(response.text ?? '');
      res.json({ ok: true, code: compressed });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to compress code stream');
    }
  };

  const handleAiAnalyze = async (req: express.Request, res: express.Response): Promise<void> => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { question?: unknown; bufferExcerpt?: unknown };
    const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 1500) : '';
    const bufferExcerpt =
      typeof body?.bufferExcerpt === 'string' ? body.bufferExcerpt.slice(-14000) : '';
    if (!question) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Active code buffer excerpt:\n${bufferExcerpt}\n\nStudent/Researcher Question: ${question}`,
        config: {
          systemInstruction:
            'You are an economics, corporate finance, and quantitative programming mentor in Mbogo Jnr. Answer questions clearly with direct reference to the formulas, variables, and code patterns in the active buffer.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ ok: true, answer: (response.text ?? '').trim() });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to analyze code buffer');
    }
  };

  const handleAiInsights = async (req: express.Request, res: express.Response): Promise<void> => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { stats?: unknown; progressPct?: unknown; activeDomain?: unknown };
    const statsSummary = JSON.stringify(body?.stats ?? {}).slice(0, 4000);
    const progressPct =
      typeof body?.progressPct === 'number' && Number.isFinite(body.progressPct)
        ? body.progressPct.toFixed(1)
        : '0.0';
    const activeDomain =
      typeof body?.activeDomain === 'string' ? body.activeDomain.slice(0, 120) : 'Macroeconomics & Finance';

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Provide concise, practical coding-flow and research insights for an economics & finance student using Mbogo Jnr.\nStream completion: ${progressPct}%\nCurrent domain: ${activeDomain}\nTelemetry: ${statsSummary}\n\nGive 3 actionable bullet points covering study rhythm, quantitative modeling depth, and next economic scenario to test.`,
        config: {
          systemInstruction:
            'You are an academic research coach specializing in computational economics and finance. Keep insights concise, grounded in the provided metrics, and free of filler.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ ok: true, insights: (response.text ?? '').trim() });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to generate coding-flow insights');
    }
  };

  // Primary Mbogo Jnr routes + Dexter compatibility aliases
  for (const prefix of ['/api/mbogo', '/api/dexter']) {
    app.get(`${prefix}/autosave`, handleGetAutosave);
    app.post(`${prefix}/autosave`, handlePostAutosave);
    app.post(`${prefix}/ai/generate`, handleAiGenerate);
    app.post(`${prefix}/ai/compress`, handleAiCompress);
    app.post(`${prefix}/ai/analyze`, handleAiAnalyze);
    app.post(`${prefix}/ai/insights`, handleAiInsights);
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'mbogo-jnr' });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mbogo Jnr server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mbogo Jnr server:', err);
  process.exit(1);
});
