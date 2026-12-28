import type { Tile } from '../types';

export interface VideoController {
  tileId: string;
  title: string;
  getCurrentTime: () => number;
  seekTo: (seconds: number, autoPlay?: boolean) => void;
}

const controllers = new Map<string, VideoController>();
let lastActiveVideoTileId: string | null = null;

export const registerVideoController = (controller: VideoController): (() => void) => {
  controllers.set(controller.tileId, controller);
  if (!lastActiveVideoTileId) {
    lastActiveVideoTileId = controller.tileId;
  }
  return () => {
    controllers.delete(controller.tileId);
    if (lastActiveVideoTileId === controller.tileId) {
      const next = controllers.keys().next();
      lastActiveVideoTileId = next.done ? null : next.value;
    }
  };
};

export const markVideoActive = (tileId: string): void => {
  if (controllers.has(tileId)) {
    lastActiveVideoTileId = tileId;
  }
};

export const formatTimestampLabel = (rawSeconds: number): string => {
  const total = Math.max(0, Math.floor(Number.isFinite(rawSeconds) ? rawSeconds : 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
};

export interface VideoSnapshot {
  tileId: string;
  title: string;
  seconds: number;
}

export const getActiveVideoSnapshot = (workspaceTiles: Tile[]): VideoSnapshot | null => {
  const videoTiles = workspaceTiles.filter((t) => t.type === 'video' || t.type === 'local_video');
  if (videoTiles.length === 0) return null;

  // Prefer the most recently interacted video tile in THIS workspace
  const preferredTile =
    (lastActiveVideoTileId && videoTiles.find((t) => t.id === lastActiveVideoTileId)) ||
    videoTiles.find((t) => controllers.has(t.id)) ||
    videoTiles[0];

  const ctrl = controllers.get(preferredTile.id);
  const liveSeconds = ctrl ? ctrl.getCurrentTime() : (preferredTile.settings.currentTime ?? 0);
  return {
    tileId: preferredTile.id,
    title: ctrl?.title || preferredTile.title,
    seconds: Math.max(0, Math.floor(Number.isFinite(liveSeconds) ? liveSeconds : 0)),
  };
};

export interface FocusTileEventDetail {
  tileId: string;
  workspaceId?: string;
  fileId?: string;
}

export const dispatchFocusTile = (detail: FocusTileEventDetail): void => {
  window.dispatchEvent(new CustomEvent<FocusTileEventDetail>('genztv:focus-tile', { detail }));
};

export const seekVideoTile = (
  preferredTileId: string | null,
  seconds: number,
  workspaceTiles: Tile[]
): { ok: boolean; title?: string } => {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const videoTiles = workspaceTiles.filter((t) => t.type === 'video' || t.type === 'local_video');
  if (videoTiles.length === 0) {
    return { ok: false };
  }

  const targetTile =
    (preferredTileId && videoTiles.find((t) => t.id === preferredTileId)) ||
    (lastActiveVideoTileId && videoTiles.find((t) => t.id === lastActiveVideoTileId)) ||
    videoTiles[0];

  dispatchFocusTile({ tileId: targetTile.id });

  const ctrl = controllers.get(targetTile.id);
  if (ctrl) {
    ctrl.seekTo(safeSeconds, true);
    lastActiveVideoTileId = targetTile.id;
    return { ok: true, title: ctrl.title || targetTile.title };
  }

  return { ok: false, title: targetTile.title };
};
