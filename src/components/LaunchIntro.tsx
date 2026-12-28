import React, { useEffect, useRef, useState } from 'react';

interface LaunchIntroProps {
  onComplete: () => void;
}

const MAX_TOTAL_MS = 4000;      // Hard cap: never spend more than 4s total
const START_TIMEOUT_MS = 1600;  // Skip quickly if bad internet prevents playback start
const FADE_OUT_MS = 280;

export const LaunchIntro: React.FC<LaunchIntroProps> = ({ onComplete }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [fading, setFading] = useState(false);
  const finishedRef = useRef(false);
  const startedPlayingRef = useRef(false);
  const startTimerRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (startTimerRef.current) window.clearTimeout(startTimerRef.current);
    if (maxTimerRef.current) window.clearTimeout(maxTimerRef.current);
    setFading(true);
    fadeTimerRef.current = window.setTimeout(() => {
      onComplete();
    }, FADE_OUT_MS);
  };

  useEffect(() => {
    // Immediately skip when offline or when user prefers reduced motion
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reducedMotion || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      onComplete();
      return;
    }

    // Hard 4-second cap from mount regardless of network/buffering
    maxTimerRef.current = window.setTimeout(() => {
      finish();
    }, MAX_TOTAL_MS);

    // If the video has not started playing promptly (slow/bad connection), skip right away
    startTimerRef.current = window.setTimeout(() => {
      if (!startedPlayingRef.current) {
        finish();
      }
    }, START_TIMEOUT_MS);

    const video = videoRef.current;
    if (video) {
      video.muted = true;
      const p = video.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Autoplay blocked — skip cleanly instead of freezing
          finish();
        });
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (startTimerRef.current) window.clearTimeout(startTimerRef.current);
      if (maxTimerRef.current) window.clearTimeout(maxTimerRef.current);
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePlaying = () => {
    startedPlayingRef.current = true;
    if (startTimerRef.current) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
  };

  return (
    <div
      role="dialog"
      aria-label="genZtv launch intro"
      className={`fixed inset-0 z-[9999] bg-[#060609] flex items-center justify-center overflow-hidden transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        src="/intro-launch.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onPlaying={handlePlaying}
        onCanPlay={handlePlaying}
        onEnded={finish}
        onError={finish}
        onAbort={finish}
        className="w-full h-full object-cover"
      />

      {/* Subtle brand mark & Skip control */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 to-transparent" />
      <button
        type="button"
        onClick={finish}
        className="fixed bottom-6 right-6 px-3.5 py-1.5 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-[11px] font-medium text-white/90 backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
      >
        Skip
      </button>
    </div>
  );
};
