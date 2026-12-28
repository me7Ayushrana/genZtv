// Server-side code execution proxy (Vercel Serverless Function & Vite middleware).
// NEVER executes user code directly on our server.
// API keys MUST live only in server environment variables (never VITE_*).
//
// Priority:
//   1. Judge0 (when JUDGE0_API_KEY or JUDGE0_API_URL is configured)
//   2. Wandbox public compiler API (no key required, fallback when Judge0 is unset)

interface IncomingRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface OutgoingResponse {
  status: (code: number) => OutgoingResponse;
  setHeader: (name: string, value: string) => void;
  json: (payload: unknown) => void;
}

const LANGUAGE_TO_JUDGE0_ID: Record<string, number> = {
  c: 50,          // C (GCC 9.2.0)
  cpp: 54,        // C++ (GCC 9.2.0)
  java: 62,       // Java (OpenJDK 13.0.1)
  python: 71,     // Python (3.8.1)
  javascript: 63, // JavaScript (Node.js 12.14.0)
  typescript: 74, // TypeScript (3.7.4)
  csharp: 51,     // C# (Mono 6.6.0.161)
  go: 60,         // Go (1.13.5)
  rust: 73,       // Rust (1.40.0)
  php: 68,        // PHP (7.4.1)
  ruby: 72,       // Ruby (2.7.0)
  bash: 46,       // Bash (5.0.0)
  sql: 82,        // SQL (SQLite 3.27.2)
  r: 80,          // R (4.0.0)
  lua: 64,        // Lua (5.3.5)
  perl: 85,       // Perl (5.28.1)
  swift: 83,      // Swift (5.2.3)
  scala: 81,      // Scala (2.13.2)
  haskell: 61,    // Haskell (GHC 8.8.1)
  elixir: 57,     // Elixir (1.9.4)
  ocaml: 65,      // OCaml (4.09.0)
};

// Verified stable compiler identifiers on https://wandbox.org/api/list.json
const LANGUAGE_TO_WANDBOX: Record<string, string> = {
  c: 'gcc-13.2.0-c',
  cpp: 'gcc-13.2.0',
  java: 'openjdk-jdk-22+36',
  python: 'cpython-3.12.16',
  javascript: 'nodejs-20.17.0',
  typescript: 'typescript-5.6.2',
  csharp: 'mono-6.12.0.199',
  go: 'go-1.22.8',
  rust: 'rust-1.85.1',
  php: 'php-8.3.12',
  ruby: 'ruby-3.3.11',
  bash: 'bash',
  sql: 'sqlite-3.46.1',
  r: 'r-4.4.1',
  lua: 'lua-5.4.7',
  perl: 'perl-5.42.0',
  swift: 'swift-6.0.1',
  scala: 'scala-3.5.1',
  haskell: 'ghc-9.10.1',
  elixir: 'elixir-1.17.3',
  julia: 'julia-1.10.5',
  zig: 'zig-0.17.1',
  ocaml: 'ocaml-5.2.0',
};

const ALL_SUPPORTED = new Set([
  ...Object.keys(LANGUAGE_TO_JUDGE0_ID),
  ...Object.keys(LANGUAGE_TO_WANDBOX),
]);

const MAX_SOURCE_CHARS = 64_000;
const MAX_STDIN_CHARS = 16_000;
const MAX_OUTPUT_CHARS = 16_000;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX_REQUESTS = 40;
const CPU_TIME_LIMIT_SEC = 5;
const WALL_TIME_LIMIT_SEC = 10;
const MEMORY_LIMIT_KB = 128_000; // 128 MB
const UPSTREAM_TIMEOUT_MS = 25_000;

// Best-effort in-memory sliding window limiter (per serverless instance).
const ipHits = new Map<string, number[]>();

const getClientIp = (req: IncomingRequest): string => {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  if (Array.isArray(fwd) && fwd[0]) return fwd[0].split(',')[0].trim();
  return 'unknown';
};

const isRateLimited = (ip: string): boolean => {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const recent = (ipHits.get(ip) || []).filter((ts) => ts > cutoff);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return false;
};

const decodeBase64Utf8 = (input: unknown): string => {
  if (typeof input !== 'string' || !input) return '';
  try {
    return Buffer.from(input, 'base64').toString('utf-8');
  } catch {
    return '';
  }
};

const encodeBase64Utf8 = (input: string): string => Buffer.from(input, 'utf-8').toString('base64');

const truncateText = (value: string): { text: string; truncated: boolean } => {
  if (value.length <= MAX_OUTPUT_CHARS) {
    return { text: value, truncated: false };
  }
  return {
    text: `${value.slice(0, MAX_OUTPUT_CHARS)}\n\n[Output truncated at ${MAX_OUTPUT_CHARS.toLocaleString()} characters]`,
    truncated: true,
  };
};

async function runViaJudge0(
  language: string,
  sourceCode: string,
  stdin: string,
  res: OutgoingResponse
): Promise<boolean> {
  const apiKey = process.env.JUDGE0_API_KEY;
  const customUrl = process.env.JUDGE0_API_URL;
  const authToken = process.env.JUDGE0_AUTH_TOKEN;

  if (!apiKey && !customUrl) return false;

  const languageId = LANGUAGE_TO_JUDGE0_ID[language];
  if (!languageId) return false;

  const baseUrl = (customUrl || 'https://judge0-ce.p.rapidapi.com').replace(/\/+$/, '');
  const submitUrl = `${baseUrl}/submissions?base64_encoded=true&wait=true`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (apiKey) {
    headers['X-RapidAPI-Key'] = apiKey;
    try {
      headers['X-RapidAPI-Host'] = process.env.JUDGE0_API_HOST || new URL(baseUrl).host;
    } catch {
      headers['X-RapidAPI-Host'] = 'judge0-ce.p.rapidapi.com';
    }
  }
  if (authToken) {
    headers['X-Auth-Token'] = authToken;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstream = await fetch(submitUrl, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        language_id: languageId,
        source_code: encodeBase64Utf8(sourceCode),
        stdin: encodeBase64Utf8(stdin),
        cpu_time_limit: CPU_TIME_LIMIT_SEC,
        wall_time_limit: WALL_TIME_LIMIT_SEC,
        memory_limit: MEMORY_LIMIT_KB,
        max_file_size: 1024,
      }),
    });

    if (!upstream.ok) {
      res.status(upstream.status === 429 ? 429 : 502).json({
        error:
          upstream.status === 429
            ? 'Judge0 rate limit reached. Wait a moment and try again.'
            : `Judge0 execution service returned an error (${upstream.status}).`,
      });
      return true;
    }

    const result = (await upstream.json()) as {
      stdout?: string | null;
      stderr?: string | null;
      compile_output?: string | null;
      message?: string | null;
      time?: string | null;
      memory?: number | null;
      status?: { id?: number; description?: string };
    };

    const out = truncateText(decodeBase64Utf8(result.stdout));
    const err = truncateText(decodeBase64Utf8(result.stderr) || decodeBase64Utf8(result.message));
    const comp = truncateText(decodeBase64Utf8(result.compile_output));

    res.status(200).json({
      engine: 'judge0',
      status: result.status?.description || 'Completed',
      statusId: result.status?.id ?? 0,
      stdout: out.text,
      stderr: err.text,
      compileOutput: comp.text,
      time: result.time ? `${result.time}s` : null,
      memory: typeof result.memory === 'number' ? `${Math.round(result.memory)} KB` : null,
      truncated: out.truncated || err.truncated || comp.truncated,
    });
    return true;
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 502).json({
      error: isAbort
        ? 'Execution timed out waiting for Judge0.'
        : 'Failed to reach Judge0 execution service.',
    });
    return true;
  } finally {
    clearTimeout(timeout);
  }
}

async function runViaWandbox(
  language: string,
  sourceCode: string,
  stdin: string,
  res: OutgoingResponse
): Promise<void> {
  const compiler = LANGUAGE_TO_WANDBOX[language];
  if (!compiler) {
    res.status(400).json({ error: `Language "${language}" is not supported by the fallback compiler.` });
    return;
  }

  // Wandbox saves Java files as prog.java — strip "public" from `public class Main`
  // so javac compiles cleanly without requiring filename == public class name.
  const preparedCode =
    language === 'java'
      ? sourceCode.replace(/\bpublic\s+class\s+([A-Za-z_]\w*)/, 'class $1')
      : sourceCode;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    const upstream = await fetch('https://wandbox.org/api/compile.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        compiler,
        code: preparedCode,
        stdin,
      }),
    });

    if (!upstream.ok) {
      res.status(upstream.status === 429 ? 429 : 502).json({
        error:
          upstream.status === 429
            ? 'Compiler rate limit reached. Wait a moment and try again.'
            : `Wandbox compiler service returned an error (${upstream.status}).`,
      });
      return;
    }

    const result = (await upstream.json()) as {
      status?: string;
      signal?: string;
      program_output?: string;
      program_error?: string;
      compiler_output?: string;
      compiler_error?: string;
    };

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
    const out = truncateText(result.program_output || '');
    const err = truncateText(result.program_error || '');
    const comp = truncateText(result.compiler_error || result.compiler_output || '');

    const exitCode = Number(result.status ?? 0);
    const isOk = !result.signal && exitCode === 0 && !result.compiler_error;
    const statusLabel = result.signal
      ? `Terminated (${result.signal})`
      : result.compiler_error
      ? 'Compilation Error'
      : exitCode === 0
      ? 'Accepted'
      : `Exit Code ${exitCode}`;

    res.status(200).json({
      engine: 'wandbox',
      status: statusLabel,
      statusId: isOk ? 3 : result.compiler_error ? 6 : 11,
      stdout: out.text,
      stderr: err.text,
      compileOutput: comp.text,
      time: `${elapsedSec}s`,
      memory: null,
      truncated: out.truncated || err.truncated || comp.truncated,
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 502).json({
      error: isAbort
        ? `Compilation timed out after ${Math.round(UPSTREAM_TIMEOUT_MS / 1000)}s.`
        : 'Failed to reach remote compiler service.',
    });
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req: IncomingRequest, res: OutgoingResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const clientIp = getClientIp(req);
  if (isRateLimited(clientIp)) {
    res.status(429).json({
      error: `Hourly code run limit reached (${RATE_LIMIT_MAX_REQUESTS} runs/hour). Please try again later.`,
    });
    return;
  }

  const body =
    typeof req.body === 'string'
      ? (() => {
          try {
            return JSON.parse(req.body);
          } catch {
            return null;
          }
        })()
      : req.body;

  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  const { language, sourceCode, stdin } = body as Record<string, unknown>;

  if (typeof language !== 'string' || !ALL_SUPPORTED.has(language)) {
    res.status(400).json({
      error: `Unsupported language "${String(language)}".`,
    });
    return;
  }

  if (typeof sourceCode !== 'string' || sourceCode.trim().length === 0) {
    res.status(400).json({ error: 'Source code cannot be empty.' });
    return;
  }

  if (sourceCode.length > MAX_SOURCE_CHARS) {
    res.status(400).json({
      error: `Source code exceeds the ${MAX_SOURCE_CHARS.toLocaleString()} character limit.`,
    });
    return;
  }

  const safeStdin = typeof stdin === 'string' ? stdin : '';
  if (safeStdin.length > MAX_STDIN_CHARS) {
    res.status(400).json({
      error: `Input exceeds the ${MAX_STDIN_CHARS.toLocaleString()} character limit.`,
    });
    return;
  }

  // Prefer configured Judge0 (with server-only keys/limits); fall back to Wandbox.
  const handledByJudge0 = await runViaJudge0(language, sourceCode, safeStdin, res);
  if (handledByJudge0) return;

  await runViaWandbox(language, sourceCode, safeStdin, res);
}
