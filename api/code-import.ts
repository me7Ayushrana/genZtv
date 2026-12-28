// Server-side code link importer (Vercel Serverless Function & Vite middleware).
// Safely fetches public code share links (GitHub Gist, GitHub blob, Wandbox permlink,
// Pastebin, OnlineGDB, or direct raw code URLs) with strict SSRF protection.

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

interface ImportedFile {
  name: string;
  content: string;
}

const MAX_RESPONSE_BYTES = 512 * 1024; // 512 KB per fetch
const MAX_GIST_FILES = 25;
const FETCH_TIMEOUT_MS = 10_000;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const MAX_REDIRECTS = 2;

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

const isPrivateOrLocalHost = (hostname: string): boolean => {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  // IPv4 private/link-local/loopback/metadata checks
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }
  // Basic IPv6 private/link-local checks
  if (host.includes(':')) {
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:') || host.startsWith('::ffff:')) {
      return true;
    }
  }
  return false;
};

const validatePublicUrl = (raw: string): URL | null => {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    if (isPrivateOrLocalHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
};

const sanitizeFilename = (raw: string, fallback = 'imported.txt'): string => {
  const base = raw.split('/').pop()?.split('?')[0]?.split('#')[0]?.trim() || '';
  const cleaned = base.replace(/[\\/:*?"<>|\0]/g, '_');
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback;
  return cleaned.slice(0, 120);
};

const decodeHtmlEntities = (str: string): string =>
  str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&amp;/g, '&');

const safeFetch = async (
  initialUrl: string,
  headers: Record<string, string> = {}
): Promise<{ text: string; contentType: string; finalUrl: string }> => {
  let current = validatePublicUrl(initialUrl);
  if (!current) throw new Error('Invalid or restricted URL.');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'genZtv-CodeImporter/1.0',
          ...headers,
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) throw new Error('Redirect missing target URL.');
        const nextUrl = validatePublicUrl(new URL(location, current).toString());
        if (!nextUrl) throw new Error('Blocked unsafe redirect target.');
        current = nextUrl;
        continue;
      }

      if (!res.ok) {
        throw new Error(`Remote server returned HTTP ${res.status}.`);
      }

      const contentLength = Number(res.headers.get('content-length') || 0);
      if (contentLength > MAX_RESPONSE_BYTES) {
        throw new Error('Remote file is too large (max 512 KB).');
      }

      const buf = await res.arrayBuffer();
      if (buf.byteLength > MAX_RESPONSE_BYTES) {
        throw new Error('Remote file is too large (max 512 KB).');
      }

      return {
        text: new TextDecoder('utf-8').decode(buf),
        contentType: (res.headers.get('content-type') || '').toLowerCase(),
        finalUrl: current.toString(),
      };
    }
    throw new Error('Too many redirects.');
  } finally {
    clearTimeout(timeout);
  }
};

const compilerToExtension = (compiler: string): string => {
  const c = (compiler || '').toLowerCase();
  if (c.includes('python') || c.includes('pypy')) return 'main.py';
  if (c.includes('typescript')) return 'main.ts';
  if (c.includes('node') || c.includes('js')) return 'main.js';
  if (c.endsWith('-c') || c.includes('gcc-head-c')) return 'main.c';
  if (c.includes('gcc') || c.includes('clang')) return 'main.cpp';
  if (c.includes('openjdk') || c.includes('java')) return 'Main.java';
  if (c.includes('rust')) return 'main.rs';
  if (c.includes('go-')) return 'main.go';
  if (c.includes('mono') || c.includes('dotnet')) return 'Program.cs';
  if (c.includes('php')) return 'main.php';
  if (c.includes('ruby')) return 'main.rb';
  if (c.includes('sqlite')) return 'query.sql';
  if (c.includes('bash')) return 'script.sh';
  if (c.includes('swift')) return 'main.swift';
  if (c.includes('scala')) return 'main.scala';
  if (c.includes('ghc')) return 'main.hs';
  if (c.includes('lua')) return 'main.lua';
  if (c.includes('perl')) return 'main.pl';
  if (c.includes('r-')) return 'main.r';
  if (c.includes('elixir')) return 'main.exs';
  if (c.includes('julia')) return 'main.jl';
  if (c.includes('zig')) return 'main.zig';
  if (c.includes('ocaml')) return 'main.ml';
  return 'imported.txt';
};

const getOnlineGdbId = (parsed: URL): string | null => {
  if (!/(^|\.)onlinegdb\.com$/i.test(parsed.hostname)) return null;
  const segs = parsed.pathname.split('/').filter(Boolean);
  if (
    (segs[0] === 'embed' ||
      segs[0] === 'fork' ||
      segs[0] === 'edit' ||
      segs[0] === 'view' ||
      segs[0] === 'share' ||
      segs[0] === 'code') &&
    segs[1] &&
    /^[A-Za-z0-9_-]+$/.test(segs[1])
  ) {
    return segs[1];
  }
  const reserved = new Set([
    'login', 'register', 'about', 'faq', 'classroom', 'blog', 'terms', 'privacy',
    'online_c_compiler', 'online_c++_compiler', 'online_java_compiler',
    'online_python_compiler', 'online_html_compiler',
  ]);
  if (segs.length === 1 && /^[A-Za-z0-9_-]{4,40}$/.test(segs[0]) && !reserved.has(segs[0].toLowerCase())) {
    return segs[0];
  }
  return null;
};

const onlineGdbLangToFilename = (langRaw: string, code: string): string => {
  const l = langRaw.toLowerCase().trim();
  if (l === 'c++' || l.startsWith('c++') || l === 'cpp') return 'main.cpp';
  if (l === 'c' || l.startsWith('c ')) return 'main.c';
  if (l.includes('python')) return 'main.py';
  if (l.includes('java') && !l.includes('javascript')) return 'Main.java';
  if (l.includes('javascript') || l.includes('node')) return 'main.js';
  if (l.includes('typescript')) return 'main.ts';
  if (l.includes('c#') || l.includes('csharp')) return 'Program.cs';
  if (l === 'go' || l.includes('golang')) return 'main.go';
  if (l.includes('rust')) return 'main.rs';
  if (l.includes('php')) return 'main.php';
  if (l.includes('ruby')) return 'main.rb';
  if (l.includes('swift')) return 'main.swift';
  if (l.includes('kotlin')) return 'Main.kt';
  if (l.includes('scala')) return 'main.scala';
  if (l.includes('haskell')) return 'main.hs';
  if (l.includes('bash') || l.includes('shell')) return 'script.sh';
  if (l.includes('sql')) return 'query.sql';
  if (l === 'r') return 'main.r';
  if (l.includes('perl')) return 'main.pl';
  if (l.includes('lua')) return 'main.lua';
  if (l.includes('html')) return 'index.html';

  if (/^\s*#include\s*<iostream>|std::cout|using\s+namespace\s+std/m.test(code)) return 'main.cpp';
  if (/^\s*#include\s*<stdio\.h>|printf\s*\(/m.test(code)) return 'main.c';
  if (/\bpublic\s+static\s+void\s+main\s*\(/m.test(code)) return 'Main.java';
  if (/^\s*def\s+\w+|^\s*import\s+\w+|print\s*\(/m.test(code) && !/console\.log/.test(code)) return 'main.py';
  if (/console\.log\s*\(/m.test(code)) return 'main.js';
  if (/package\s+main\b/m.test(code)) return 'main.go';
  if (/fn\s+main\s*\(\s*\)/m.test(code)) return 'main.rs';
  return 'onlinegdb.txt';
};

const extractOnlineGdbCode = (html: string): { name: string; content: string } | null => {
  const divEditorMatch = html.match(/<div[^>]*id=["']editor["'][^>]*>([\s\S]*?)<\/div>/i);
  const textareaMatch = html.match(/<textarea[^>]*id=["'](?:editor|code)["'][^>]*>([\s\S]*?)<\/textarea>/i);
  const preMatch = html.match(/<pre[^>]*class=["'][^"']*code[^"']*["'][^>]*>([\s\S]*?)<\/pre>/i);
  const rawCode = divEditorMatch?.[1] || textareaMatch?.[1] || preMatch?.[1] || '';

  if (!rawCode.trim()) return null;

  const decoded = decodeHtmlEntities(rawCode).trimEnd();
  if (!decoded.trim()) return null;

  const langAttr =
    html.match(/<data[^>]*id=["'][^"']*snippet["'][^>]*lang=["']([^"']+)["']/i)?.[1] ||
    html.match(/<option[^>]*selected[^>]*value=["']([^"']+)["']/i)?.[1] ||
    html.match(/\blanguage:\s*([a-z0-9+#-]+)/i)?.[1] ||
    '';

  return {
    name: onlineGdbLangToFilename(langAttr, decoded),
    content: decoded,
  };
};

export default async function handler(req: IncomingRequest, res: OutgoingResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  if (isRateLimited(getClientIp(req))) {
    res.status(429).json({
      error: `Hourly import limit reached (${RATE_LIMIT_MAX_REQUESTS} imports/hour). Please try again later.`,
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

  const rawUrl = typeof body === 'object' && body !== null ? String((body as Record<string, unknown>).url || '').trim() : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Paste a code link to import.' });
    return;
  }

  const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const parsed = validatePublicUrl(normalized);
  if (!parsed) {
    res.status(400).json({ error: 'Only public http/https code URLs are supported.' });
    return;
  }

  try {
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

    // 1. GitHub Gist -> import all files via official Gist API
    if (host === 'gist.github.com') {
      const segs = parsed.pathname.split('/').filter(Boolean);
      const gistId = segs[segs.length - 1];
      if (!gistId || !/^[a-f0-9]+$/i.test(gistId)) {
        res.status(400).json({ error: 'Could not detect a valid GitHub Gist ID in that link.' });
        return;
      }
      const { text } = await safeFetch(`https://api.github.com/gists/${gistId}`, {
        Accept: 'application/vnd.github+json',
      });
      const json = JSON.parse(text) as { files?: Record<string, { filename?: string; content?: string; truncated?: boolean; raw_url?: string }> };
      const files: ImportedFile[] = [];
      for (const entry of Object.values(json.files || {}).slice(0, MAX_GIST_FILES)) {
        if (typeof entry.content === 'string') {
          files.push({
            name: sanitizeFilename(entry.filename || 'gist.txt'),
            content: entry.content,
          });
        }
      }
      if (files.length === 0) {
        res.status(422).json({ error: 'No readable text files found in that Gist.' });
        return;
      }
      res.status(200).json({ source: 'gist', files });
      return;
    }

    // 2. GitHub Blob -> raw.githubusercontent.com
    if (host === 'github.com') {
      const segs = parsed.pathname.split('/').filter(Boolean);
      if (segs.length >= 5 && segs[2] === 'blob') {
        const rawTarget = `https://raw.githubusercontent.com/${segs[0]}/${segs[1]}/${segs.slice(3).join('/')}`;
        const { text } = await safeFetch(rawTarget);
        res.status(200).json({
          source: 'github',
          files: [{ name: sanitizeFilename(segs[segs.length - 1]), content: text }],
        });
        return;
      }
      res.status(400).json({ error: 'Paste a direct GitHub file link (github.com/user/repo/blob/...) or a Gist link.' });
      return;
    }

    // 3. Wandbox permlink -> official JSON API
    if (host === 'wandbox.org' && parsed.pathname.startsWith('/permlink/')) {
      const id = parsed.pathname.split('/').filter(Boolean)[1];
      if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) {
        res.status(400).json({ error: 'Invalid Wandbox permlink.' });
        return;
      }
      const { text } = await safeFetch(`https://wandbox.org/api/permlink/${id}`);
      const json = JSON.parse(text) as { parameter?: { compiler?: string; code?: string } };
      const code = json.parameter?.code;
      if (typeof code !== 'string') {
        res.status(422).json({ error: 'No source code found in that Wandbox link.' });
        return;
      }
      res.status(200).json({
        source: 'wandbox',
        files: [{ name: compilerToExtension(json.parameter?.compiler || ''), content: code }],
      });
      return;
    }

    // 4. Pastebin -> /raw/ID
    if (host === 'pastebin.com') {
      const segs = parsed.pathname.split('/').filter(Boolean);
      const id = segs[0] === 'raw' ? segs[1] : segs[0];
      if (!id || !/^[A-Za-z0-9]+$/.test(id)) {
        res.status(400).json({ error: 'Invalid Pastebin link.' });
        return;
      }
      const { text } = await safeFetch(`https://pastebin.com/raw/${id}`);
      res.status(200).json({
        source: 'pastebin',
        files: [{ name: `paste-${id}.txt`, content: text }],
      });
      return;
    }

    // 5. OnlineGDB -> try extracting source code, or offer direct Embed Instead
    const gdbId = getOnlineGdbId(parsed);
    if (gdbId) {
      const embedUrl = `https://www.onlinegdb.com/embed/${gdbId}`;
      try {
        const { text } = await safeFetch(`https://www.onlinegdb.com/embed/${gdbId}`);
        const extracted = extractOnlineGdbCode(text);
        if (extracted) {
          res.status(200).json({
            source: 'onlinegdb',
            embedUrl,
            files: [extracted],
          });
          return;
        }
      } catch {
        // Fall through to honest Embed Instead offer
      }
      res.status(422).json({
        error:
          'OnlineGDB loads this snippet dynamically, so its raw source code cannot be copied automatically. Click "Embed Instead" to open it live inside this tile.',
        canEmbed: true,
        embedUrl,
      });
      return;
    }

    // 6. Generic direct raw code/text URL
    const { text, contentType, finalUrl } = await safeFetch(parsed.toString());
    if (contentType.includes('text/html') && /^\s*<!doctype\s+html|^\s*<html/i.test(text)) {
      res.status(422).json({
        error:
          'That link returned a full webpage instead of raw code. Use a raw file URL (GitHub blob, Gist, Pastebin, Wandbox permlink) or paste/upload the file directly.',
      });
      return;
    }

    const finalParsed = new URL(finalUrl);
    const filename = sanitizeFilename(finalParsed.pathname, 'imported.txt');
    res.status(200).json({
      source: 'url',
      files: [{ name: filename, content: text }],
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 502).json({
      error: isAbort
        ? 'Timed out fetching that code link.'
        : err instanceof Error
        ? err.message
        : 'Failed to import code from link.',
    });
  }
}
