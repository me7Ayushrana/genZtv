import React, { useState, useRef, useEffect } from 'react';
import type { Tile } from '../../types';
import { useWorkspaceStore } from '../../store/useWorkspace';
import { saveFileBlob, getFileBlob, deleteFileBlob } from '../../utils/db';
import { registerVideoController, markVideoActive } from '../../utils/videoSync';
import { Film, Upload, RefreshCw } from 'lucide-react';

interface LocalVideoPlayerProps {
  tile: Tile;
}

export const LocalVideoPlayer: React.FC<LocalVideoPlayerProps> = ({ tile }) => {
  const { updateTile, updateTileSettings } = useWorkspaceStore();
  const [isLoaded, setIsLoaded] = useState(!!tile.contentUrl);
  const [videoSrc, setVideoSrc] = useState<string>(
    tile.contentUrl && !tile.contentUrl.startsWith('local-file:') ? tile.contentUrl : ''
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  const hasRestoredPosRef = useRef(false);

  // Load persisted video blob from active profile's IndexedDB
  useEffect(() => {
    let objectUrl = '';
    let cancelled = false;
    hasRestoredPosRef.current = false;

    const load = async () => {
      if (!tile.contentUrl) {
        setVideoSrc('');
        setIsLoaded(false);
        return;
      }

      if (tile.contentUrl.startsWith('local-file:')) {
        const key = tile.contentUrl.substring('local-file:'.length);
        const blob = await getFileBlob(key);
        if (!cancelled) {
          if (blob) {
            objectUrl = URL.createObjectURL(blob);
            setVideoSrc(objectUrl);
            setIsLoaded(true);
          } else {
            setVideoSrc('');
            setIsLoaded(false);
          }
        }
      } else {
        setVideoSrc(tile.contentUrl);
        setIsLoaded(true);
      }
    };

    load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [tile.id, tile.contentUrl]);

  // Persist playback position regularly, on pause, pagehide, flush event, and unmount
  useEffect(() => {
    if (!isLoaded || !videoSrc) return;

    const savePosition = () => {
      const v = videoRef.current;
      if (!v || isNaN(v.currentTime) || v.currentTime < 0) return;
      if (!hasRestoredPosRef.current && (tile.settings.currentTime ?? 0) > 1) return;
      updateTileSettings(tile.id, { currentTime: Math.floor(v.currentTime) });
    };

    const interval = window.setInterval(() => {
      if (videoRef.current && !videoRef.current.paused) {
        savePosition();
      }
    }, 5000);

    window.addEventListener('pagehide', savePosition);
    window.addEventListener('genztv:flush-save', savePosition);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', savePosition);
      window.removeEventListener('genztv:flush-save', savePosition);
      savePosition();
    };
  }, [isLoaded, videoSrc, tile.id, updateTileSettings]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('video/')) {
      alert("Only video files are supported.");
      return;
    }

    const storageKey = `local-video-${tile.id}`;
    try {
      await saveFileBlob(storageKey, file);
      updateTile(tile.id, { contentUrl: `local-file:${storageKey}`, title: file.name });
      updateTileSettings(tile.id, { currentTime: 0 });
      hasRestoredPosRef.current = false;
      setIsLoaded(true);
    } catch (err) {
      console.error('Failed to persist local video:', err);
      const localUrl = URL.createObjectURL(file);
      updateTile(tile.id, { contentUrl: localUrl, title: file.name });
      updateTileSettings(tile.id, { currentTime: 0 });
      setIsLoaded(true);
    }
  };

  const resetPlayer = async () => {
    if (videoRef.current) {
      videoRef.current.pause();
    }
    if (tile.contentUrl?.startsWith('local-file:')) {
      await deleteFileBlob(tile.contentUrl.substring('local-file:'.length));
    }
    updateTile(tile.id, { contentUrl: '' });
    updateTileSettings(tile.id, { currentTime: 0 });
    setVideoSrc('');
    setIsLoaded(false);
  };

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    const savedTime = tile.settings.currentTime ?? 0;
    if (v && !hasRestoredPosRef.current && savedTime > 1 && savedTime < (v.duration || Infinity)) {
      v.currentTime = savedTime;
      hasRestoredPosRef.current = true;
    }
  };

  const handlePause = () => {
    const v = videoRef.current;
    if (v && !isNaN(v.currentTime) && v.currentTime >= 0) {
      updateTileSettings(tile.id, { currentTime: Math.floor(v.currentTime) });
    }
  };

  // Register live local video controller for timestamped notes
  useEffect(() => {
    if (!isLoaded) return;
    return registerVideoController({
      tileId: tile.id,
      title: tile.title,
      getCurrentTime: () => {
        const v = videoRef.current;
        if (v && !isNaN(v.currentTime) && v.currentTime >= 0) return v.currentTime;
        return tile.settings.currentTime ?? 0;
      },
      seekTo: (seconds, autoPlay = true) => {
        const v = videoRef.current;
        const target = Math.max(0, seconds);
        if (v) {
          v.currentTime = target;
          if (autoPlay) v.play().catch(() => {});
          markVideoActive(tile.id);
        } else {
          updateTileSettings(tile.id, { currentTime: Math.floor(target) });
        }
      },
    });
  }, [isLoaded, tile.id, tile.title, tile.settings.currentTime, updateTileSettings]);

  if (!isLoaded) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-aether-surface/40">
        <Film className="w-8 h-8 text-aether-primary mb-3 stroke-1" />
        
        <div className="w-full max-w-xs flex flex-col gap-3">
          <label className="w-full flex flex-col items-center justify-center border border-dashed border-aether-border/40 hover:border-aether-primary/80 rounded-lg p-6 cursor-pointer hover:bg-white/5 transition-colors">
            <Upload className="w-6 h-6 text-aether-muted mb-2 animate-bounce" />
            <span className="text-xs text-aether-text font-medium text-center">Upload Local Video</span>
            <span className="text-[10px] text-aether-muted mt-1 text-center">Supports MP4, WebM, OGV</span>
            <input 
              type="file" 
              accept="video/*" 
              onChange={handleFileUpload} 
              className="hidden" 
            />
          </label>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-aether-surface relative group/video">
      {/* Control bar */}
      <div className="px-3 py-1.5 bg-black/30 border-b border-aether-border/10 flex items-center justify-between text-[10px] text-aether-muted z-10">
        <span className="truncate max-w-[200px]">{tile.title}</span>
        <button
          onClick={resetPlayer}
          className="flex items-center gap-1 hover:text-aether-primary transition-colors py-0.5 px-1 rounded hover:bg-white/5"
          title="Change Video"
        >
          <RefreshCw className="w-3 h-3" /> Replace
        </button>
      </div>

      {/* Video element */}
      <div className="flex-1 min-h-0 relative bg-black flex items-center justify-center">
        <video
          ref={videoRef}
          src={videoSrc}
          controls
          onLoadedMetadata={handleLoadedMetadata}
          onPause={handlePause}
          className="w-full h-full object-contain"
        />
      </div>
    </div>
  );
};
