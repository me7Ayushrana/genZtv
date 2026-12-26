/**
 * URL Utilities for AetherDeck
 */

/**
 * Extracts a YouTube Video ID from any standard YouTube URL.
 */
export const getYoutubeId = (url: string): string | null => {
  if (!url) return null;

  // If it's already an 11-character bare video ID, return it directly
  if (/^[a-zA-Z0-9_-]{11}$/.test(url.trim())) return url.trim();

  // Standard video URL: youtube.com/watch?v=VIDEO_ID
  // Mobile/shortened video URL: youtu.be/VIDEO_ID
  // Embed URL: youtube.com/embed/VIDEO_ID
  // Shorts / Live URL: youtube.com/shorts/VIDEO_ID, youtube.com/live/VIDEO_ID

  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/|live\/)([^#\&\?]*).*/;
  const match = url.match(regExp);

  return (match && match[2].length === 11) ? match[2] : null;
};

/**
 * Validates if a URL is a valid web URL.
 */
export const isValidUrl = (urlString: string): boolean => {
  try {
    const url = new URL(urlString);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (_) {
    return false;
  }
};

/**
 * Attempts to extract a hostname for clean UI representation.
 */
export const getDomainName = (urlString: string): string => {
  try {
    const url = new URL(urlString);
    return url.hostname.replace('www.', '');
  } catch (_) {
    return urlString;
  }
};

/**
 * Formats seconds into MM:SS or HH:MM:SS format.
 */
export const formatTime = (seconds: number): string => {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  
  const pad = (num: number) => String(num).padStart(2, '0');
  
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
};

/**
 * Detects if a URL is a Google Image Search result link and extracts the actual direct imgurl.
 * Otherwise, returns the original URL string.
 */
export const resolveImageUrl = (url: string): string => {
  if (!url) return url;
  
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.hostname.includes('google.') && parsedUrl.pathname.includes('/imgres')) {
      const imgUrlParam = parsedUrl.searchParams.get('imgurl');
      if (imgUrlParam) {
        return decodeURIComponent(imgUrlParam);
      }
    }
  } catch (_) {
    // Return original url if parsing fails
  }
  
  return url;
};

/**
 * Normalizes a user-entered website URL and converts known watch/share links
 * (YouTube, Vimeo, Loom) into their official iframe-friendly embed URLs.
 * Returns null if the input is not a valid http/https URL.
 */
export const normalizeWebsiteUrl = (raw: string): string | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject non-http(s) schemes such as javascript:, data:, file:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  let target = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  if (!isValidUrl(target)) {
    return null;
  }

  // Must look like a hostname with a dot, localhost, or IPv4 address
  try {
    const parsed = new URL(target);
    const host = parsed.hostname;
    const looksValidHost =
      host === 'localhost' ||
      host.includes('.') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
    if (!looksValidHost) return null;

    // Convert YouTube watch/shorts/youtu.be links to official embed URL
    if (/(^|\.)youtube\.com$/i.test(host) || /(^|\.)youtu\.be$/i.test(host)) {
      if (!parsed.pathname.startsWith('/embed/')) {
        const ytId = getYoutubeId(target);
        if (ytId) {
          return `https://www.youtube.com/embed/${ytId}`;
        }
      }
    }

    // Convert Vimeo video links to player embed URL
    if (/(^|\.)vimeo\.com$/i.test(host) && !host.startsWith('player.')) {
      const match = parsed.pathname.match(/^\/(\d+)/);
      if (match) {
        return `https://player.vimeo.com/video/${match[1]}`;
      }
    }

    // Convert Loom share links to embed URL
    if (/(^|\.)loom\.com$/i.test(host) && parsed.pathname.startsWith('/share/')) {
      const id = parsed.pathname.split('/share/')[1]?.split(/[?/]/)[0];
      if (id) {
        return `https://www.loom.com/embed/${id}`;
      }
    }

    // Convert CodePen /pen/ links to official /embed/ URL
    if (/(^|\.)codepen\.io$/i.test(host) && /\/pen\//.test(parsed.pathname)) {
      return `https://codepen.io${parsed.pathname.replace('/pen/', '/embed/')}${parsed.search}`;
    }

    // Convert Spotify links to official /embed/ URL
    if (/^open\.spotify\.com$/i.test(host) && !parsed.pathname.startsWith('/embed/')) {
      const match = parsed.pathname.match(/^\/(track|album|playlist|episode|show)\/([^/?#]+)/);
      if (match) {
        return `https://open.spotify.com/embed/${match[1]}/${match[2]}`;
      }
    }

    return parsed.toString();
  } catch {
    return null;
  }
};

const KNOWN_EMBED_BLOCKED_DOMAINS = [
  'github.com',
  'gist.github.com',
  'gitlab.com',
  'bitbucket.org',
  'google.com',
  'mail.google.com',
  'drive.google.com',
  'docs.google.com',
  'chatgpt.com',
  'chat.openai.com',
  'claude.ai',
  'gemini.google.com',
  'perplexity.ai',
  'notion.so',
  'twitter.com',
  'x.com',
  'instagram.com',
  'facebook.com',
  'linkedin.com',
  'reddit.com',
  'discord.com',
  'slack.com',
  'netflix.com',
  'amazon.com',
  'amazon.in',
  'stackoverflow.com',
  'leetcode.com',
  'medium.com',
  'whatsapp.com',
  'web.whatsapp.com',
  'telegram.org',
  'web.telegram.org',
];

/**
 * Returns true if the URL's host is known to send X-Frame-Options or
 * Content-Security-Policy frame-ancestors headers blocking iframe embeds.
 */
export const isKnownEmbedBlockedUrl = (urlString: string): boolean => {
  try {
    const parsed = new URL(urlString);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    // Official embed/player paths are intentionally embeddable
    if (
      parsed.pathname.startsWith('/embed') ||
      host.startsWith('player.')
    ) {
      return false;
    }
    return KNOWN_EMBED_BLOCKED_DOMAINS.some(
      (blocked) => host === blocked || host.endsWith(`.${blocked}`)
    );
  } catch {
    return false;
  }
};
