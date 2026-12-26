export const isSafariBrowser = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  // Safari UA contains "Safari" without Chrome/Chromium/Edge/Brave/Opera/Firefox tokens
  const isChromiumOrOther =
    /chrome|chromium|crios|edg|edgios|opr|opera|firefox|fxios|brave/i.test(ua);
  return !isChromiumOrOther && /safari/i.test(ua);
};

export const isChromiumBrowser = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /chrome|chromium|crios|edg|opr|brave/i.test(ua) || Boolean((navigator as unknown as { brave?: unknown }).brave);
};

export const getExtensionsPageUrl = (): string => {
  if (typeof navigator === 'undefined') return 'chrome://extensions';
  const ua = navigator.userAgent;
  if (/Edg\//i.test(ua)) return 'edge://extensions';
  if ((navigator as unknown as { brave?: unknown }).brave || /Brave/i.test(ua)) {
    return 'brave://extensions';
  }
  return 'chrome://extensions';
};

export const RECOMMENDED_BROWSERS = [
  { name: 'Chrome', url: 'https://www.google.com/chrome/' },
  { name: 'Brave', url: 'https://brave.com/download/' },
  { name: 'Edge', url: 'https://www.microsoft.com/edge' },
  { name: 'Arc', url: 'https://arc.net/' },
] as const;
