import React, { useEffect, useRef, useState } from 'react';
import { useWorkspaceStore } from '../../store/useWorkspace';
import { getYoutubeId } from '../../utils/urlHelper';
import { getFileBlob } from '../../utils/db';

const DIRECT_VIDEO_EXT = /\.(mp4|webm|ogg|ogv|mov|m4v)(\?.*)?(#.*)?$/i;

let ytApiPromise: Promise<void> | null = null;

function ensureYTAPI(): Promise<void> {
  if ((window as any).YT && (window as any).YT.Player) {
    return Promise.resolve();
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    let tag = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!tag) {
      tag = document.createElement('script');
      (tag as HTMLScriptElement).src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);
    }

    const interval = window.setInterval(() => {
      if ((window as any).YT && (window as any).YT.Player) {
        window.clearInterval(interval);
        resolve();
      }
    }, 100);
  });

  return ytApiPromise;
}

export const BackgroundAtmosphere: React.FC = () => {
  const { workspaces, activeWorkspaceId } = useWorkspaceStore();
  const activeWS = workspaces.find((w) => w.id === activeWorkspaceId);

  const bgSettings = activeWS?.bgSettings || {
    type: 'video' as const,
    imageUrl: '',
    videoId: '9vntypeV5QU',
    videoVolume: 0,
    musicId: '',
    musicVolume: 50,
    musicPlaying: false,
    playArea: 'stage' as const,
    bgBrightness: 40,
  };

  const videoPlayerRef = useRef<any>(null);
  const musicPlayerRef = useRef<any>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoHostRef = useRef<HTMLDivElement | null>(null);
  const musicHostRef = useRef<HTMLDivElement | null>(null);

  const rawVideoInput = bgSettings.videoId?.trim() || '';
  const isLocalVideo = rawVideoInput.startsWith('local-file:');
  const isDirectVideoUrl =
    !isLocalVideo && /^https?:\/\//i.test(rawVideoInput) && DIRECT_VIDEO_EXT.test(rawVideoInput);
  const videoId =
    !isLocalVideo && !isDirectVideoUrl && rawVideoInput ? getYoutubeId(rawVideoInput) || '' : '';

  const musicId = bgSettings.musicId ? getYoutubeId(bgSettings.musicId) || '' : '';
  const musicPlaying = bgSettings.musicPlaying ?? false;
  const musicVolume = bgSettings.musicVolume ?? 50;
  const videoVolume = bgSettings.videoVolume ?? 0;

  // Map 5–100 range to CSS brightness 0.05–1.0 (default 40 → 0.4)
  const bgBrightness = bgSettings.bgBrightness ?? 40;
  const brightnessValue = Math.max(0.05, Math.min(1, bgBrightness / 100));

  // Refs prevent stale closures inside YouTube player event callbacks
  const musicPlayingRef = useRef<boolean>(musicPlaying);
  const musicVolumeRef = useRef<number>(musicVolume);
  const videoVolumeRef = useRef<number>(videoVolume);
  const hasUserGestureRef = useRef<boolean>(false);

  useEffect(() => {
    musicPlayingRef.current = musicPlaying;
  }, [musicPlaying]);

  useEffect(() => {
    musicVolumeRef.current = musicVolume;
  }, [musicVolume]);

  useEffect(() => {
    videoVolumeRef.current = videoVolume;
  }, [videoVolume]);

  // Track first genuine user gesture so optional unmute never blocks autoplay
  useEffect(() => {
    const unlock = () => {
      hasUserGestureRef.current = true;
      const vp = videoPlayerRef.current;
      if (vp) {
        try {
          if (videoVolumeRef.current > 0) {
            if (typeof vp.unMute === 'function') vp.unMute();
            if (typeof vp.setVolume === 'function') vp.setVolume(videoVolumeRef.current);
          }
          if (typeof vp.getPlayerState === 'function' && vp.getPlayerState() !== 1) {
            if (typeof vp.playVideo === 'function') vp.playVideo();
          }
        } catch {
          // Ignore if player not ready
        }
      }
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const [localImageUrl, setLocalImageUrl] = useState<string>('');
  const [localVideoUrl, setLocalVideoUrl] = useState<string>('');
  const [isYtVideoPlaying, setIsYtVideoPlaying] = useState<boolean>(false);

  // Reset fade-in flag whenever video source changes
  useEffect(() => {
    setIsYtVideoPlaying(false);
  }, [videoId, bgSettings.type, activeWorkspaceId]);

  // Load local background blobs from IndexedDB with safe cancellation & URL revocation
  useEffect(() => {
    let cancelled = false;
    let activeImageUrl = '';
    let activeVideoUrl = '';

    const loadLocalFiles = async () => {
      if (bgSettings.type === 'image' && bgSettings.imageUrl?.startsWith('local-file:')) {
        const key = bgSettings.imageUrl.substring('local-file:'.length);
        const blob = await getFileBlob(key);
        if (!cancelled && blob) {
          activeImageUrl = URL.createObjectURL(blob);
          setLocalImageUrl(activeImageUrl);
        } else if (!cancelled) {
          setLocalImageUrl('');
        }
      } else if (!cancelled) {
        setLocalImageUrl('');
      }

      if (bgSettings.type === 'video' && isLocalVideo) {
        const key = rawVideoInput.substring('local-file:'.length);
        const blob = await getFileBlob(key);
        if (!cancelled && blob) {
          activeVideoUrl = URL.createObjectURL(blob);
          setLocalVideoUrl(activeVideoUrl);
        } else if (!cancelled) {
          setLocalVideoUrl('');
        }
      } else if (!cancelled) {
        setLocalVideoUrl('');
      }
    };

    loadLocalFiles();

    return () => {
      cancelled = true;
      if (activeImageUrl) URL.revokeObjectURL(activeImageUrl);
      if (activeVideoUrl) URL.revokeObjectURL(activeVideoUrl);
    };
  }, [bgSettings.imageUrl, bgSettings.type, isLocalVideo, rawVideoInput, activeWorkspaceId]);

  // Initialize YouTube background VIDEO via explicit iframe (guarantees allow="autoplay",
  // youtube-nocookie.com for Brave/Chrome privacy shields, and smooth fade-in only once PLAYING)
  useEffect(() => {
    if (!videoId || bgSettings.type !== 'video' || isLocalVideo || isDirectVideoUrl) return;
    const host = videoHostRef.current;
    if (!host) return;

    let destroyed = false;
    let player: any = null;
    let retryTimer: number | null = null;
    let revealTimer: number | null = null;
    let loopWatcher: number | null = null;
    let retryCount = 0;

    // Intentionally omit `playlist` so YouTube never renders Previous/Next playlist buttons.
    // Looping is handled smoothly in JS right before the video ends.
    const params = new URLSearchParams({
      autoplay: '1',
      mute: '1',
      controls: '0',
      rel: '0',
      modestbranding: '1',
      iv_load_policy: '3',
      cc_load_policy: '0',
      fs: '0',
      disablekb: '1',
      playsinline: '1',
      enablejsapi: '1',
      origin: window.location.origin,
    });

    host.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.id = 'atmosphere-video-iframe';
    iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
    iframe.title = 'Background Atmosphere';
    iframe.setAttribute('allow', 'autoplay; encrypted-media; accelerometer; gyroscope');
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.setAttribute('tabindex', '-1');
    iframe.setAttribute('frameborder', '0');
    iframe.className = 'w-full h-full pointer-events-none';
    host.appendChild(iframe);

    const forceMutedPlay = (target: any) => {
      if (!target || destroyed) return;
      try {
        // Always start muted so browsers never pause autoplay and show the red play button
        if (typeof target.mute === 'function') target.mute();
        if (typeof target.playVideo === 'function') target.playVideo();
      } catch {
        // Ignore if not ready
      }
    };

    const revealWhenReady = () => {
      if (revealTimer) window.clearTimeout(revealTimer);
      // Wait briefly after PLAYING starts so YouTube's fade-out of its center overlay finishes invisibly
      revealTimer = window.setTimeout(() => {
        if (!destroyed) setIsYtVideoPlaying(true);
      }, 450);
    };

    const schedulePlayRetry = (target: any) => {
      if (destroyed || retryCount >= 8) return;
      if (retryTimer) window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => {
        if (destroyed) return;
        retryCount += 1;
        try {
          const state = typeof target.getPlayerState === 'function' ? target.getPlayerState() : -1;
          if (state === 1) {
            revealWhenReady();
            return;
          }
          if (state !== 3) {
            forceMutedPlay(target);
          }
          schedulePlayRetry(target);
        } catch {
          schedulePlayRetry(target);
        }
      }, 600);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && player && !destroyed) {
        try {
          const state = typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1;
          if (state !== 1 && state !== 3) {
            forceMutedPlay(player);
          }
        } catch {
          // Ignore
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    const init = async () => {
      await ensureYTAPI();
      if (destroyed || !iframe.isConnected) return;

      try {
        player = new (window as any).YT.Player(iframe, {
          events: {
            onReady: (e: any) => {
              if (destroyed) return;
              forceMutedPlay(e.target);
              schedulePlayRetry(e.target);
              if (hasUserGestureRef.current && videoVolumeRef.current > 0) {
                try {
                  e.target.unMute();
                  e.target.setVolume(videoVolumeRef.current);
                } catch {
                  // Stay muted if browser blocks
                }
              }
            },
            onStateChange: (e: any) => {
              if (destroyed) return;
              const YTState = (window as any).YT.PlayerState;
              if (e.data === YTState.PLAYING) {
                retryCount = 0;
                if (retryTimer) {
                  window.clearTimeout(retryTimer);
                  retryTimer = null;
                }
                revealWhenReady();
              } else if (e.data === YTState.ENDED) {
                setIsYtVideoPlaying(false);
                try {
                  e.target.seekTo(0, true);
                } catch {
                  // Fallback to replay
                }
                forceMutedPlay(e.target);
              } else if (
                e.data === YTState.PAUSED ||
                e.data === YTState.CUED ||
                e.data === YTState.UNSTARTED
              ) {
                if (revealTimer) {
                  window.clearTimeout(revealTimer);
                  revealTimer = null;
                }
                setIsYtVideoPlaying(false);
                schedulePlayRetry(e.target);
              }
            },
            onError: () => {
              if (revealTimer) {
                window.clearTimeout(revealTimer);
                revealTimer = null;
              }
              setIsYtVideoPlaying(false);
            },
          },
        });
        videoPlayerRef.current = player;

        // Proactively seek back to 0 right before the video ends so YouTube never shows its end-screen or controls
        loopWatcher = window.setInterval(() => {
          if (destroyed || !player) return;
          try {
            if (typeof player.getPlayerState === 'function' && player.getPlayerState() !== 1) return;
            const duration = typeof player.getDuration === 'function' ? player.getDuration() : 0;
            const current = typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
            if (duration > 2 && duration - current <= 0.45) {
              player.seekTo(0, true);
            }
          } catch {
            // Ignore transient player state errors
          }
        }, 250);
      } catch (err) {
        console.error('Error attaching bg video player:', err);
      }
    };

    init();

    return () => {
      destroyed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (retryTimer) window.clearTimeout(retryTimer);
      if (revealTimer) window.clearTimeout(revealTimer);
      if (loopWatcher) window.clearInterval(loopWatcher);
      try {
        if (player && typeof player.destroy === 'function') player.destroy();
      } catch {
        // Ignore teardown errors
      }
      if (videoPlayerRef.current === player) videoPlayerRef.current = null;
      host.innerHTML = '';
    };
  }, [videoId, bgSettings.type, isLocalVideo, isDirectVideoUrl, activeWorkspaceId]);

  // Sync YouTube background video volume / mute (only unmute once user has interacted)
  useEffect(() => {
    const player = videoPlayerRef.current;
    if (!player) return;
    try {
      if (videoVolume > 0 && hasUserGestureRef.current) {
        if (typeof player.unMute === 'function') player.unMute();
        if (typeof player.setVolume === 'function') player.setVolume(videoVolume);
      } else if (typeof player.mute === 'function') {
        player.mute();
      }
    } catch {
      // Player not ready yet
    }
  }, [videoVolume]);

  // Sync direct / local HTML5 background video volume / mute
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    el.muted = videoVolume <= 0 || !hasUserGestureRef.current;
    el.volume = Math.max(0, Math.min(1, videoVolume / 100));
  }, [videoVolume, localVideoUrl, rawVideoInput, bgSettings.type]);

  // Initialize YouTube ambient MUSIC player via explicit off-screen iframe
  useEffect(() => {
    const host = musicHostRef.current;
    if (!musicId || !host) return;

    let destroyed = false;
    let player: any = null;

    const params = new URLSearchParams({
      autoplay: musicPlayingRef.current ? '1' : '0',
      controls: '0',
      rel: '0',
      modestbranding: '1',
      iv_load_policy: '3',
      disablekb: '1',
      playsinline: '1',
      loop: '1',
      playlist: musicId,
      enablejsapi: '1',
      origin: window.location.origin,
    });

    host.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.id = 'atmosphere-music-iframe';
    iframe.width = '200';
    iframe.height = '200';
    iframe.src = `https://www.youtube-nocookie.com/embed/${musicId}?${params.toString()}`;
    iframe.title = 'Ambient Audio';
    iframe.setAttribute('allow', 'autoplay; encrypted-media');
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.setAttribute('tabindex', '-1');
    iframe.setAttribute('frameborder', '0');
    host.appendChild(iframe);

    const init = async () => {
      await ensureYTAPI();
      if (destroyed || !iframe.isConnected) return;

      try {
        player = new (window as any).YT.Player(iframe, {
          events: {
            onReady: (e: any) => {
              if (destroyed) return;
              e.target.setVolume(musicVolumeRef.current);
              if (musicPlayingRef.current) {
                if (typeof e.target.unMute === 'function') e.target.unMute();
                e.target.playVideo();
              } else {
                e.target.pauseVideo();
              }
            },
            onStateChange: (e: any) => {
              if (destroyed) return;
              if (e.data === (window as any).YT.PlayerState.ENDED && musicPlayingRef.current) {
                e.target.playVideo();
              }
            },
            onError: () => {
              // Ignore embed-disabled audio error silently
            },
          },
        });
        musicPlayerRef.current = player;
      } catch (err) {
        console.error('Error attaching bg music player:', err);
      }
    };

    init();

    return () => {
      destroyed = true;
      try {
        if (player && typeof player.destroy === 'function') player.destroy();
      } catch {
        // Ignore teardown errors
      }
      if (musicPlayerRef.current === player) musicPlayerRef.current = null;
      host.innerHTML = '';
    };
  }, [musicId, activeWorkspaceId]);

  // Synchronize ambient music playing / paused state
  useEffect(() => {
    const player = musicPlayerRef.current;
    if (!player) return;
    try {
      const state = typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1;
      if (musicPlaying) {
        if (typeof player.unMute === 'function') player.unMute();
        if (typeof player.setVolume === 'function') player.setVolume(musicVolumeRef.current);
        if (state !== 1 && state !== 3 && typeof player.playVideo === 'function') {
          player.playVideo();
        }
      } else if (typeof player.pauseVideo === 'function') {
        player.pauseVideo();
      }
    } catch {
      // Player not fully initialized yet
    }
  }, [musicPlaying]);

  // Synchronize ambient music volume state
  useEffect(() => {
    const player = musicPlayerRef.current;
    if (player && typeof player.setVolume === 'function') {
      try {
        player.setVolume(musicVolume);
      } catch {
        // Player not ready yet
      }
    }
  }, [musicVolume]);

  const resolvedImageSrc =
    bgSettings.type === 'image'
      ? bgSettings.imageUrl?.startsWith('local-file:')
        ? localImageUrl
        : bgSettings.imageUrl
      : '';

  const html5VideoSrc =
    bgSettings.type === 'video'
      ? isLocalVideo
        ? localVideoUrl
        : isDirectVideoUrl
          ? rawVideoInput
          : ''
      : '';

  return (
    <div className="fixed inset-0 w-full h-full pointer-events-none select-none overflow-hidden z-0 bg-aether-bg">
      {/* 1. Image Background Mode */}
      {bgSettings.type === 'image' && resolvedImageSrc && (
        <div
          className="absolute inset-0 bg-cover bg-center w-full h-full scale-[1.01]"
          style={{
            backgroundImage: `url("${resolvedImageSrc.replace(/"/g, '\\"')}")`,
            filter: `brightness(${brightnessValue})`,
            transition: 'filter 0.3s ease, transform 0.7s ease',
          }}
        />
      )}

      {/* 2. Looping Video Mode (Local blob / direct MP4 / YouTube cropped & hidden until PLAYING) */}
      {bgSettings.type === 'video' &&
        (isLocalVideo || isDirectVideoUrl ? (
          html5VideoSrc && (
            <video
              ref={localVideoRef}
              key={html5VideoSrc}
              src={html5VideoSrc}
              autoPlay
              loop
              muted={videoVolume <= 0}
              playsInline
              className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none scale-[1.03]"
              style={{ filter: `brightness(${brightnessValue})`, transition: 'filter 0.3s ease' }}
            />
          )
        ) : (
          videoId && (
            <div
              className={`absolute inset-0 w-full h-full overflow-hidden origin-center pointer-events-none scale-[1.06] transition-opacity duration-700 ${
                isYtVideoPlaying ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ filter: `brightness(${brightnessValue})` }}
            >
              <div ref={videoHostRef} className="w-full h-full pointer-events-none" />
            </div>
          )
        ))}

      {/* Off-screen (non-display:none) YouTube ambient music mount */}
      <div
        ref={musicHostRef}
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 w-[200px] h-[200px] opacity-0 pointer-events-none"
      />
    </div>
  );
};
