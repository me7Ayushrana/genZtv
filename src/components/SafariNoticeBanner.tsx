import React, { useState } from 'react';
import { AlertTriangle, X, ExternalLink } from 'lucide-react';
import { isSafariBrowser, RECOMMENDED_BROWSERS } from '../utils/browserHelper';

const DISMISS_KEY = 'genztv-safari-banner-dismissed';

export const SafariNoticeBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === 'true';
    } catch {
      return false;
    }
  });

  if (dismissed || !isSafariBrowser()) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, 'true');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="w-full bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-[11px] text-amber-100 flex flex-wrap items-center justify-between gap-2 z-[60] flex-shrink-0 select-none">
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
        <span className="leading-snug">
          <strong>Safari has limited compatibility</strong> (no Chrome extensions or Save-As picker). For the best genZtv experience, switch to{' '}
          {RECOMMENDED_BROWSERS.map((b, i) => (
            <React.Fragment key={b.name}>
              <a
                href={b.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-300 hover:text-white inline-flex items-center gap-0.5"
              >
                {b.name}
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
              {i < RECOMMENDED_BROWSERS.length - 1 ? (i === RECOMMENDED_BROWSERS.length - 2 ? ', or ' : ', ') : '.'}
            </React.Fragment>
          ))}
        </span>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="p-1 rounded hover:bg-white/10 text-amber-200 hover:text-white transition-colors flex-shrink-0"
        title="Dismiss for this session"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
