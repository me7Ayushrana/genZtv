// Server-side Vercel Function for generating editable study flashcards.
// API keys MUST live only in server environment variables (never VITE_*).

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

interface GeneratedCard {
  front: string;
  back: string;
  hint?: string;
}

const MAX_CONTENT_CHARS = 20000;
const MIN_CONTENT_CHARS = 20;
const MIN_CARDS = 3;
const MAX_CARDS = 20;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX_REQUESTS = 20;

// Best-effort in-memory sliding window limiter (per serverless instance).
// For multi-region strict quotas in production, pair with Redis/KV.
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

const sanitizeCards = (raw: unknown, maxCount: number): GeneratedCard[] => {
  if (!Array.isArray(raw)) return [];
  const cards: GeneratedCard[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const front = typeof obj.front === 'string' ? obj.front.trim().slice(0, 400) : '';
    const back = typeof obj.back === 'string' ? obj.back.trim().slice(0, 800) : '';
    const hint = typeof obj.hint === 'string' ? obj.hint.trim().slice(0, 200) : '';
    if (front && back) {
      cards.push(hint ? { front, back, hint } : { front, back });
    }
    if (cards.length >= maxCount) break;
  }
  return cards;
};

const extractJsonObject = (text: string): unknown => {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned);
};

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
      error: 'Hourly AI generation limit reached (20 requests/hour). Please try again later.',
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

  const { content, count, consent, sourceTitle } = body as Record<string, unknown>;

  if (consent !== true) {
    res.status(400).json({ error: 'Explicit user consent is required before sending content to AI.' });
    return;
  }

  if (typeof content !== 'string') {
    res.status(400).json({ error: 'Content must be text.' });
    return;
  }

  const trimmed = content.trim();
  if (trimmed.length < MIN_CONTENT_CHARS) {
    res.status(400).json({ error: `Provide at least ${MIN_CONTENT_CHARS} characters of study material.` });
    return;
  }
  if (trimmed.length > MAX_CONTENT_CHARS) {
    res.status(400).json({
      error: `Content exceeds the ${MAX_CONTENT_CHARS.toLocaleString()} character limit per request.`,
    });
    return;
  }

  const targetCount = Math.min(
    MAX_CARDS,
    Math.max(MIN_CARDS, typeof count === 'number' && Number.isFinite(count) ? Math.floor(count) : 8)
  );
  const safeTitle = typeof sourceTitle === 'string' ? sourceTitle.slice(0, 80) : 'Study material';

  const geminiKey = process.env.GEMINI_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;

  if (!geminiKey && !openAiKey) {
    res.status(503).json({
      error:
        'AI flashcard generation is not configured on this server yet. Add GEMINI_API_KEY (or OPENAI_API_KEY) as a server environment variable.',
    });
    return;
  }

  const prompt = [
    `You are a study assistant. Create exactly ${targetCount} concise, high-yield flashcards from the material titled "${safeTitle}".`,
    'Rules:',
    '- Each card must have a clear question/prompt in "front" and a direct accurate answer in "back".',
    '- Optional brief "hint" when helpful.',
    '- Base cards strictly on the provided material; do not invent facts.',
    '- Return ONLY valid JSON in this exact shape: {"cards":[{"front":"...","back":"...","hint":"..."}]}',
    '',
    'STUDY MATERIAL:',
    trimmed,
  ].join('\n');

  try {
    let rawText = '';

    if (geminiKey) {
      const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
      const upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.3,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!upstream.ok) {
        res.status(502).json({ error: `AI provider returned an error (${upstream.status}).` });
        return;
      }

      const data = (await upstream.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else if (openAiKey) {
      const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
      const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (!upstream.ok) {
        res.status(502).json({ error: `AI provider returned an error (${upstream.status}).` });
        return;
      }

      const data = (await upstream.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = data.choices?.[0]?.message?.content || '';
    }

    const parsed = extractJsonObject(rawText) as { cards?: unknown };
    const cards = sanitizeCards(parsed?.cards, targetCount);

    if (cards.length === 0) {
      res.status(502).json({ error: 'AI did not return valid flashcards. Try again or shorten the text.' });
      return;
    }

    res.status(200).json({ cards });
  } catch {
    res.status(502).json({ error: 'Failed to generate flashcards from AI provider.' });
  }
}
