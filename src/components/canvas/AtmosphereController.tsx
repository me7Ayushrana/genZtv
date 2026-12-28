import React, { useState, useRef, useEffect } from 'react';
import { useWorkspaceStore } from '../../store/useWorkspace';
import {
  Music,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Image as ImageIcon,
  Video,
  SlidersHorizontal,
  X,
  Check,
  Upload,
  Sun,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { saveFileBlob, deleteFileBlob } from '../../utils/db';
import { resolveImageUrl, getYoutubeId } from '../../utils/urlHelper';

const DIRECT_VIDEO_EXT = /\.(mp4|webm|ogg|ogv|mov|m4v)(\?.*)?(#.*)?$/i;

const DEFAULT_BG = {
  type: 'color' as const,
  imageUrl: '',
  videoId: '',
  videoVolume: 0,
  musicId: '',
  musicVolume: 50,
  musicPlaying: false,
  bgBrightness: 40,
};

interface AtmosphereControllerProps {
  isOpen: boolean;
  anchor: 'navbar' | 'fab';
  hideFab?: boolean;
  onToggleFromFab: () => void;
  onClose: () => void;
}

export const AtmosphereController: React.FC<AtmosphereControllerProps> = ({
  isOpen,
  anchor,
  hideFab = false,
  onToggleFromFab,
  onClose,
}) => {
  const { workspaces, activeWorkspaceId, updateBgSettings } = useWorkspaceStore();
  const activeWS = workspaces.find((w) => w.id === activeWorkspaceId);
  const bgSettings = activeWS?.bgSettings || DEFAULT_BG;

  const [imgInput, setImgInput] = useState(bgSettings.imageUrl || '');
  const [videoInput, setVideoInput] = useState(bgSettings.videoId || '');
  const [musicInput, setMusicInput] = useState(bgSettings.musicId || '');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [dragActiveImage, setDragActiveImage] = useState(false);
  const [dragActiveVideo, setDragActiveVideo] = useState(false);
  const [showHint, setShowHint] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('genztv-atmosphere-hint-seen') !== '1';
    } catch {
      return false;
    }
  });

  const dismissHint = () => {
    setShowHint(false);
    try {
      window.localStorage.setItem('genztv-atmosphere-hint-seen', '1');
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (isOpen && showHint) {
      dismissHint();
    }
  }, [isOpen, showHint]);

  const imageFileRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const statusTimerRef = useRef<number | null>(null);

  // Sync draft inputs whenever workspace or persisted values change
  useEffect(() => {
    setImgInput(bgSettings.imageUrl || '');
    setVideoInput(bgSettings.videoId || '');
    setMusicInput(bgSettings.musicId || '');
    setStatusMsg(null);
  }, [activeWorkspaceId, bgSettings.imageUrl, bgSettings.videoId, bgSettings.musicId]);

  // Dismiss on click outside (ignoring navbar/fab triggers) and Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('[data-atmosphere-trigger="true"]')) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  if (!activeWS) return null;

  const flashStatus = (kind: 'ok' | 'err', text: string) => {
    setStatusMsg({ kind, text });
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), 2800);
  };

  const uploadImageDirect = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      flashStatus('err', 'Select a valid image file (PNG, JPG, WebP, GIF).');
      return;
    }
    try {
      const storageKey = `bg-image-${activeWorkspaceId}`;
      await saveFileBlob(storageKey, file);
      const localUrl = `local-file:${storageKey}`;
      setImgInput(localUrl);
      updateBgSettings({ type: 'image', imageUrl: localUrl });
      flashStatus('ok', 'Background image updated.');
    } catch {
      flashStatus('err', 'Could not save image in browser storage.');
    }
  };

  const uploadVideoDirect = async (file: File) => {
    if (!file.type.startsWith('video/')) {
      flashStatus('err', 'Select a valid video file (MP4, WebM, MOV).');
      return;
    }
    try {
      const storageKey = `bg-video-${activeWorkspaceId}`;
      await saveFileBlob(storageKey, file);
      const localUrl = `local-file:${storageKey}`;
      setVideoInput(localUrl);
      updateBgSettings({ type: 'video', videoId: localUrl });
      flashStatus('ok', 'Background video updated.');
    } catch {
      flashStatus('err', 'Could not save video in browser storage.');
    }
  };

  const clearImage = async () => {
    if (bgSettings.imageUrl?.startsWith('local-file:')) {
      const key = bgSettings.imageUrl.substring('local-file:'.length);
      deleteFileBlob(key).catch(() => {});
    }
    setImgInput('');
    updateBgSettings({ imageUrl: '' });
    flashStatus('ok', 'Background image cleared.');
  };

  const clearVideo = async () => {
    if (bgSettings.videoId?.startsWith('local-file:')) {
      const key = bgSettings.videoId.substring('local-file:'.length);
      deleteFileBlob(key).catch(() => {});
    }
    setVideoInput('');
    updateBgSettings({ videoId: '' });
    flashStatus('ok', 'Background video cleared.');
  };

  const clearMusic = () => {
    setMusicInput('');
    updateBgSettings({ musicId: '', musicPlaying: false });
    flashStatus('ok', 'Ambient audio cleared.');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await uploadImageDirect(file);
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await uploadVideoDirect(file);
  };

  const handlePasteImage = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.includes('image')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await uploadImageDirect(file);
          return;
        }
      }
    }
  };

  const handlePasteVideo = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.includes('video')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await uploadVideoDirect(file);
          return;
        }
      }
    }
  };

  const handleSaveSettings = () => {
    const nextImg = resolveImageUrl(imgInput.trim());
    const nextVideo = videoInput.trim();
    const nextMusic = musicInput.trim();

    if (
      bgSettings.type === 'video' &&
      nextVideo &&
      !nextVideo.startsWith('local-file:') &&
      !( /^https?:\/\//i.test(nextVideo) && DIRECT_VIDEO_EXT.test(nextVideo) ) &&
      !getYoutubeId(nextVideo)
    ) {
      flashStatus('err', 'Enter a valid YouTube URL/ID or direct MP4/WebM link.');
      return;
    }

    if (nextMusic && !getYoutubeId(nextMusic)) {
      flashStatus('err', 'Enter a valid YouTube URL or 11-character video ID for audio.');
      return;
    }

    const musicChanged = nextMusic !== (bgSettings.musicId || '');
    const updates: Partial<typeof DEFAULT_BG> = {
      imageUrl: nextImg,
      videoId: nextVideo,
      musicId: nextMusic,
    };

    // Start playback automatically when user saves a brand-new ambient audio URL
    if (nextMusic && musicChanged) {
      updates.musicPlaying = true;
    } else if (!nextMusic) {
      updates.musicPlaying = false;
    }

    updateBgSettings(updates);
    setImgInput(nextImg);
    flashStatus('ok', nextMusic && musicChanged ? 'Saved and started ambient audio.' : 'Atmosphere settings saved.');
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveSettings();
    }
  };

  const toggleMusicPlay = () => {
    updateBgSettings({ musicPlaying: !bgSettings.musicPlaying });
  };

  const handleMusicVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateBgSettings({ musicVolume: parseInt(e.target.value, 10) });
  };

  const handleVideoVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateBgSettings({ videoVolume: parseInt(e.target.value, 10) });
  };

  const handleTypeChange = (type: 'color' | 'image' | 'video') => {
    updateBgSettings({ type });
  };

  const isLocalImage = imgInput.startsWith('local-file:');
  const isLocalVideo = videoInput.startsWith('local-file:');
  const videoVolume = bgSettings.videoVolume ?? 0;

  return (
    <>
      {/* Floating Compact Bottom-Right Pill (hidden in OS fullscreen to avoid overlap) */}
      {!hideFab && (
        <div className="fixed bottom-6 right-6 z-40 font-sans flex flex-col items-end gap-2.5">
          {/* Subtle one-time callout explaining what Atmosphere lets users customize */}
          {showHint && !isOpen && (
            <div
              role="status"
              aria-live="polite"
              className="atmosphere-hint-float relative w-64 glass-panel bg-aether-surface/95 border border-aether-primary/35 rounded-xl p-3.5 shadow-2xl text-left"
            >
              <button
                type="button"
                onClick={dismissHint}
                aria-label="Dismiss tip"
                className="absolute top-2 right-2 p-1 rounded text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-aether-text pr-5">
                <Sparkles className="w-3.5 h-3.5 text-aether-primary flex-shrink-0" aria-hidden="true" />
                <span>Customize your scene</span>
              </div>
              <p className="text-[11px] text-aether-muted leading-relaxed mt-1">
                Change the background video, wallpaper, brightness, or add ambient music anytime.
              </p>
              <div className="flex items-center gap-2 mt-2.5">
                <button
                  type="button"
                  data-atmosphere-trigger="true"
                  onClick={() => {
                    dismissHint();
                    onToggleFromFab();
                  }}
                  className="px-2.5 py-1 rounded-md bg-aether-primary hover:bg-aether-primary-hover text-white text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                >
                  Customize
                </button>
                <button
                  type="button"
                  onClick={dismissHint}
                  className="px-2 py-1 rounded-md text-[11px] text-aether-muted hover:text-aether-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                >
                  Got it
                </button>
              </div>
              {/* Downward pointer arrow toward the Atmosphere pill */}
              <span
                aria-hidden="true"
                className="absolute -bottom-1.5 right-10 w-3 h-3 rotate-45 bg-aether-surface border-r border-b border-aether-primary/35"
              />
            </div>
          )}

          <div
            className={`flex items-center gap-1.5 glass-panel rounded-full p-1 shadow-lg transition-all select-none border ${
              isOpen && anchor === 'fab'
                ? 'border-aether-primary/60'
                : 'atmosphere-pill-glow border-aether-primary/35 hover:border-aether-primary/70'
            }`}
          >
            {bgSettings.musicId && (
              <button
                type="button"
                onClick={toggleMusicPlay}
                className={`p-2 rounded-full flex items-center justify-center transition-colors ${
                  bgSettings.musicPlaying
                    ? 'bg-aether-primary text-white shadow-sm'
                    : 'bg-aether-text/[0.06] text-aether-text hover:bg-aether-text/[0.12]'
                }`}
                title={bgSettings.musicPlaying ? 'Pause Ambient Audio' : 'Play Ambient Audio'}
              >
                {bgSettings.musicPlaying ? (
                  <Pause className="w-3 h-3 fill-current" />
                ) : (
                  <Play className="w-3 h-3 fill-current ml-0.5" />
                )}
              </button>
            )}

            {bgSettings.musicPlaying && bgSettings.musicId && (
              <div className="flex items-end gap-0.5 h-3.5 px-1 w-5">
                {[1, 2, 3].map((bar) => (
                  <div
                    key={bar}
                    style={{
                      animation: `soundwave ${0.4 + bar * 0.15}s ease-in-out infinite alternate`,
                    }}
                    className="w-[2.5px] bg-aether-primary rounded-t-full"
                  />
                ))}
              </div>
            )}

            <button
              type="button"
              data-atmosphere-trigger="true"
              onClick={() => {
                if (showHint) dismissHint();
                onToggleFromFab();
              }}
              className={`px-3.5 py-1.5 text-[11px] font-medium tracking-wide rounded-full flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                isOpen && anchor === 'fab'
                  ? 'bg-aether-text text-aether-bg'
                  : 'text-aether-text hover:bg-aether-text/[0.08]'
              }`}
              title="Customize background video, image, brightness, and ambient audio"
            >
              {isOpen && anchor === 'fab' ? (
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <SlidersHorizontal className="w-3.5 h-3.5 text-aether-primary" aria-hidden="true" />
              )}
              <span>Atmosphere</span>
              {!(isOpen && anchor === 'fab') && (
                <span className="hidden sm:inline text-[10px] text-aether-muted border-l border-aether-border/60 pl-2">
                  Customize
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Single Shared Atmosphere Settings Panel */}
      {isOpen && (
        <div
          ref={panelRef}
          className={`fixed right-5 z-[90] w-[320px] max-w-[calc(100vw-2.5rem)] max-h-[calc(100vh-5.5rem)] overflow-y-auto scrollbar-thin ui-panel font-sans glass-panel border border-aether-border/70 rounded-2xl p-4 shadow-2xl flex flex-col gap-4 text-xs ${
            anchor === 'navbar' ? 'top-16' : 'bottom-18'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-aether-border/40">
            <div>
              <h3 className="text-[13px] font-semibold text-aether-text leading-none">
                Atmosphere
              </h3>
              <p className="text-[11px] text-aether-muted mt-1">
                Background scene and ambient audio
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06] transition-colors"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Background Type Segmented Control */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-semibold text-aether-muted uppercase tracking-[0.1em]">
              Background
            </span>
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-aether-bg/55 border border-aether-border/50">
              {[
                { type: 'color' as const, label: 'Solid', icon: SlidersHorizontal },
                { type: 'image' as const, label: 'Image', icon: ImageIcon },
                { type: 'video' as const, label: 'Video', icon: Video },
              ].map((item) => {
                const Icon = item.icon;
                const isSelected = bgSettings.type === item.type;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => handleTypeChange(item.type)}
                    className={`py-1.5 px-2 rounded-md flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors ${
                      isSelected
                        ? 'bg-aether-text/[0.12] text-aether-text shadow-xs'
                        : 'text-aether-muted hover:text-aether-text'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Image Source */}
          {bgSettings.type === 'image' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActiveImage(true);
              }}
              onDragLeave={() => setDragActiveImage(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setDragActiveImage(false);
                const file = e.dataTransfer.files?.[0];
                if (file) await uploadImageDirect(file);
              }}
              className={`space-y-1.5 rounded-lg p-2 -mx-2 border transition-colors ${
                dragActiveImage
                  ? 'border-dashed border-aether-text/40 bg-aether-text/[0.04]'
                  : 'border-transparent'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-aether-muted uppercase tracking-[0.1em]">
                  Image Source
                </span>
                {imgInput && (
                  <button
                    type="button"
                    onClick={clearImage}
                    className="inline-flex items-center gap-1 text-[10px] text-aether-muted hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" /> Clear
                  </button>
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="Image URL or drop file..."
                  value={isLocalImage ? 'Local image uploaded' : imgInput}
                  readOnly={isLocalImage}
                  onChange={(e) => setImgInput(resolveImageUrl(e.target.value))}
                  onPaste={handlePasteImage}
                  onKeyDown={handleInputKeyDown}
                  className="flex-1 min-w-0 bg-aether-bg/55 border border-aether-border/50 rounded-md px-2.5 py-1.5 text-xs text-aether-text placeholder-aether-muted/60 focus:outline-none focus:border-aether-text/40"
                />
                <button
                  type="button"
                  onClick={() => imageFileRef.current?.click()}
                  className="px-2.5 py-1.5 bg-aether-text/[0.07] hover:bg-aether-text/[0.12] border border-aether-border/50 rounded-md text-[11px] font-medium text-aether-text flex items-center gap-1 transition-colors flex-shrink-0"
                  title="Upload image"
                >
                  <Upload className="w-3 h-3" />
                </button>
                <input
                  ref={imageFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </div>
            </div>
          )}

          {/* Video Source + Sound */}
          {bgSettings.type === 'video' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActiveVideo(true);
              }}
              onDragLeave={() => setDragActiveVideo(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setDragActiveVideo(false);
                const file = e.dataTransfer.files?.[0];
                if (file) await uploadVideoDirect(file);
              }}
              className={`space-y-2.5 rounded-lg p-2 -mx-2 border transition-colors ${
                dragActiveVideo
                  ? 'border-dashed border-aether-text/40 bg-aether-text/[0.04]'
                  : 'border-transparent'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-aether-muted uppercase tracking-[0.1em]">
                    Video Source
                  </span>
                  {videoInput && (
                    <button
                      type="button"
                      onClick={clearVideo}
                      className="inline-flex items-center gap-1 text-[10px] text-aether-muted hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" /> Clear
                    </button>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="YouTube, MP4/WebM URL, or drop file..."
                    value={isLocalVideo ? 'Local video uploaded' : videoInput}
                    readOnly={isLocalVideo}
                    onChange={(e) => setVideoInput(e.target.value)}
                    onPaste={handlePasteVideo}
                    onKeyDown={handleInputKeyDown}
                    className="flex-1 min-w-0 bg-aether-bg/55 border border-aether-border/50 rounded-md px-2.5 py-1.5 text-xs text-aether-text placeholder-aether-muted/60 focus:outline-none focus:border-aether-text/40"
                  />
                  <button
                    type="button"
                    onClick={() => videoFileRef.current?.click()}
                    className="px-2.5 py-1.5 bg-aether-text/[0.07] hover:bg-aether-text/[0.12] border border-aether-border/50 rounded-md text-[11px] font-medium text-aether-text flex items-center gap-1 transition-colors flex-shrink-0"
                    title="Upload local video"
                  >
                    <Upload className="w-3 h-3" />
                  </button>
                  <input
                    ref={videoFileRef}
                    type="file"
                    accept="video/*"
                    onChange={handleVideoUpload}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Video Sound Slider */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateBgSettings({ videoVolume: videoVolume > 0 ? 0 : 50 })}
                  className="text-aether-muted hover:text-aether-text transition-colors"
                  title={videoVolume > 0 ? 'Mute video' : 'Unmute video'}
                >
                  {videoVolume > 0 ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                </button>
                <span className="text-[10px] text-aether-muted w-11">Sound</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={videoVolume}
                  onChange={handleVideoVolumeChange}
                  className="flex-1 h-1 bg-aether-text/15 accent-aether-primary cursor-pointer rounded-lg appearance-none"
                />
                <span className="font-mono text-[10px] text-aether-muted tabular-nums w-8 text-right">
                  {videoVolume}%
                </span>
              </div>
            </div>
          )}

          {/* Background Brightness */}
          {(bgSettings.type === 'image' || bgSettings.type === 'video') && (
            <div className="space-y-1.5 pt-3 border-t border-aether-border/40">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-aether-muted uppercase tracking-[0.1em] flex items-center gap-1.5">
                  <Sun className="w-3 h-3" /> Brightness
                </span>
                <span className="font-mono text-[10px] text-aether-muted tabular-nums">
                  {bgSettings.bgBrightness ?? 40}%
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="100"
                value={bgSettings.bgBrightness ?? 40}
                onChange={(e) => updateBgSettings({ bgBrightness: parseInt(e.target.value, 10) })}
                className="w-full h-1 bg-aether-text/15 accent-aether-primary cursor-pointer rounded-lg appearance-none"
              />
            </div>
          )}

          {/* Ambient Audio (YouTube) */}
          <div className="space-y-2 pt-3 border-t border-aether-border/40">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-aether-muted uppercase tracking-[0.1em] flex items-center gap-1.5">
                <Music className="w-3 h-3" /> Ambient Audio
              </span>
              {musicInput && (
                <button
                  type="button"
                  onClick={clearMusic}
                  className="inline-flex items-center gap-1 text-[10px] text-aether-muted hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              )}
            </div>

            <input
              type="text"
              placeholder="YouTube music or live stream URL..."
              value={musicInput}
              onChange={(e) => setMusicInput(e.target.value)}
              onKeyDown={handleInputKeyDown}
              className="w-full bg-aether-bg/55 border border-aether-border/50 rounded-md px-2.5 py-1.5 text-xs text-aether-text placeholder-aether-muted/60 focus:outline-none focus:border-aether-text/40"
            />

            {bgSettings.musicId && (
              <div className="flex items-center gap-2.5 bg-aether-bg/45 px-2.5 py-2 rounded-lg border border-aether-border/40">
                <button
                  type="button"
                  onClick={toggleMusicPlay}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors flex-shrink-0 ${
                    bgSettings.musicPlaying
                      ? 'bg-aether-primary text-white'
                      : 'bg-aether-text/[0.08] text-aether-text hover:bg-aether-text/[0.14]'
                  }`}
                >
                  {bgSettings.musicPlaying ? (
                    <>
                      <Pause className="w-3 h-3 fill-current" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" /> Play
                    </>
                  )}
                </button>
                <div className="flex-1 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-aether-muted flex-shrink-0" />
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={bgSettings.musicVolume}
                    onChange={handleMusicVolumeChange}
                    className="w-full h-1 bg-aether-text/15 accent-aether-primary cursor-pointer rounded-lg appearance-none"
                  />
                  <span className="font-mono text-[10px] text-aether-muted tabular-nums w-7 text-right">
                    {bgSettings.musicVolume}%
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Inline feedback */}
          {statusMsg && (
            <div
              className={`px-2.5 py-1.5 rounded-md text-[11px] border ${
                statusMsg.kind === 'err'
                  ? 'bg-red-500/10 border-red-500/30 text-red-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {/* Save Button */}
          <button
            type="button"
            onClick={handleSaveSettings}
            className="w-full py-2 bg-aether-primary hover:bg-aether-primary-hover text-white text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" /> Apply Settings
          </button>
        </div>
      )}
    </>
  );
};
