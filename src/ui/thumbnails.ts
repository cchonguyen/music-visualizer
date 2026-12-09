// Preset thumbnails (Slice 21.6). A small JPEG of the canvas is captured THUMB_DELAY_MS after a preset becomes the
// one on screen, and kept in localStorage under a size cap. The pixel read happens only in the one frame that a
// capture is due. Normal playback frames only check a flag (captureIfDue) and never read pixels.
// The pure parts (store, cap, capture timing) take injected storage, timers and encoder, so they run under Vitest's
// node environment.

export const THUMB_WIDTH = 596;
export const THUMB_HEIGHT = 216;
export const THUMB_DELAY_MS = 3000;
export const THUMB_QUALITY = 0.8;
/** Largest single thumbnail (its data URL, in characters). A 596x216 JPEG is well below this. */
export const THUMB_MAX_BYTES = 80_000;
/** Everything the thumbnail store may hold together. Oldest thumbnails are dropped first. */
export const THUMB_MAX_TOTAL_BYTES = 2_000_000;
export const THUMB_STORAGE_KEY = 'mv.preset-thumbnails.v3';
export const THUMB_DATA_PREFIX = 'data:image/jpeg;base64,';
/** Minimum active audio level (max of loudness/energy) before capturing a preset thumbnail. */
export const THUMB_MIN_AUDIO_LEVEL = 0.12;
/** Minimum mean perceived luminance (0..255) of the 596x216 thumbnail required to accept a capture. */
export const THUMB_MIN_LUMA = 12;
/** Cooldown before retrying after an audio-active frame was still too dark. */
export const THUMB_RETRY_DELAY_MS = 1000;
const THUMB_MAX_RETRIES = 5;

type ThumbnailCapturedListener = (id: string, url: string) => void;
const thumbnailListeners = new Set<ThumbnailCapturedListener>();

/** Subscribes to live thumbnail captures. Returns an unsubscribe function. */
export function subscribeThumbnailCaptured(fn: ThumbnailCapturedListener): () => void {
  thumbnailListeners.add(fn);
  return () => {
    thumbnailListeners.delete(fn);
  };
}

function notifyThumbnailCaptured(id: string, url: string): void {
  for (const fn of [...thumbnailListeners]) {
    fn(id, url);
  }
}

/** Computes mean perceived luminance (0..255) across an RGBA pixel buffer. Returns 0 when empty. */
export function computeImageMeanLuma(data: Uint8ClampedArray): number {
  const pixelCount = Math.floor(data.length / 4);
  if (pixelCount === 0) return 0;
  let sum = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    sum += 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
  }
  return sum / pixelCount;
}

interface StoredThumb {
  id: string;
  url: string;
}

type ThumbStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface ThumbnailStore {
  get(id: string): string | undefined;
  /** Stores a thumbnail. Returns false (and stores nothing) when it is over the size cap or storage refuses it. */
  put(id: string, dataUrl: string): boolean;
  remove(id: string): void;
  totalBytes(): number;
}

function isStoredThumb(v: unknown): v is StoredThumb {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.id === 'string' && typeof o.url === 'string' && o.url.startsWith(THUMB_DATA_PREFIX);
}

/**
 * A thumbnail store over a Storage object. The list is kept oldest first, so eviction is a shift. A corrupt or
 * missing entry reads as empty, so the browser falls back to the placeholder instead of failing.
 */
export function createThumbnailStore(
  storage: ThumbStorage,
  opts: { key?: string; maxBytes?: number; maxTotalBytes?: number } = {},
): ThumbnailStore {
  const key = opts.key ?? THUMB_STORAGE_KEY;
  const maxBytes = opts.maxBytes ?? THUMB_MAX_BYTES;
  const maxTotal = opts.maxTotalBytes ?? THUMB_MAX_TOTAL_BYTES;

  const read = (): StoredThumb[] => {
    try {
      const raw = storage.getItem(key);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isStoredThumb) : [];
    } catch {
      return [];
    }
  };
  const sizeOf = (items: StoredThumb[]): number => items.reduce((sum, i) => sum + i.url.length, 0);
  const write = (items: StoredThumb[]): boolean => {
    try {
      storage.setItem(key, JSON.stringify(items));
      return true;
    } catch {
      return false;
    }
  };

  return {
    get(id) {
      return read().find((i) => i.id === id)?.url;
    },
    put(id, dataUrl) {
      if (!dataUrl.startsWith(THUMB_DATA_PREFIX) || dataUrl.length > maxBytes) return false;
      const items = read().filter((i) => i.id !== id);
      items.push({ id, url: dataUrl });
      while (items.length > 1 && sizeOf(items) > maxTotal) items.shift();
      return write(items);
    },
    remove(id) {
      write(read().filter((i) => i.id !== id));
    },
    totalBytes() {
      return sizeOf(read());
    },
  };
}

/** The app's store, or null where there is no localStorage (tests, private modes that throw). */
export function defaultThumbnailStore(): ThumbnailStore | null {
  try {
    const storage = (globalThis as { localStorage?: ThumbStorage }).localStorage;
    return storage ? createThumbnailStore(storage) : null;
  } catch {
    return null;
  }
}

/** Thumbnail for a preset id, or undefined when none exists. The browser shows a placeholder for undefined. */
export function thumbnailFor(id: string): string | undefined {
  return defaultThumbnailStore()?.get(id);
}

/** Placeholder text for a preset with no thumbnail: up to two initials of its name. */
export function thumbnailFallbackLabel(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return words
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
}

/** Draws the source at THUMB_WIDTH x THUMB_HEIGHT and returns a JPEG data URL, or null if no 2D context. */
export function encodeCanvasThumbnail(
  source: CanvasImageSource,
  opts?: { skipLumaCheck?: boolean },
): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = THUMB_WIDTH;
  canvas.height = THUMB_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const srcW = Number((source as { width?: unknown }).width) || 0;
  const srcH = Number((source as { height?: unknown }).height) || 0;
  if (srcW > 0 && srcH > 0) {
    const targetAspect = THUMB_WIDTH / THUMB_HEIGHT;
    const srcAspect = srcW / srcH;
    const cropW = srcAspect > targetAspect ? srcH * targetAspect : srcW;
    const cropH = srcAspect > targetAspect ? srcH : srcW / targetAspect;
    ctx.drawImage(source, (srcW - cropW) / 2, (srcH - cropH) / 2, cropW, cropH, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
  } else {
    ctx.drawImage(source, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
  }
  if (!opts?.skipLumaCheck && typeof ctx.getImageData === 'function') {
    try {
      const { data } = ctx.getImageData(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
      if (computeImageMeanLuma(data) < THUMB_MIN_LUMA) return null;
    } catch {
      // Ignore getImageData errors on restricted contexts and fall back to encoding.
    }
  }
  const url = canvas.toDataURL('image/jpeg', THUMB_QUALITY);
  return url.startsWith(THUMB_DATA_PREFIX) ? url : null;
}

export type ThumbnailEncoder = (source: CanvasImageSource, opts?: { skipLumaCheck?: boolean }) => string | null;

export interface ThumbnailCaptureOptions {
  store: ThumbnailStore;
  delayMs?: number;
  encode?: ThumbnailEncoder;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/**
 * Schedules one capture per activation. arm(id) starts the timer for the preset now on screen and drops any
 * earlier one. When the timer fires, the next captureIfDue() call (made once per frame by the compositor) reads
 * the canvas. Until then captureIfDue() only checks a flag and reads no pixels.
 */
export class ThumbnailCapture {
  private timer: unknown = null;
  private armedId: string | null = null;
  private dueId: string | null = null;
  private forceCapture = false;
  private retries = 0;
  private readonly delayMs: number;
  private readonly encode: ThumbnailEncoder;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;

  constructor(private readonly opts: ThumbnailCaptureOptions) {
    this.delayMs = opts.delayMs ?? THUMB_DELAY_MS;
    this.encode = opts.encode ?? encodeCanvasThumbnail;
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  }

  /** Called when preset `id` becomes the one on screen. Re-arming the same id keeps the running timer. */
  arm(id: string): void {
    if (id === this.armedId) return;
    this.cancel();
    this.armedId = id;
    const handle: unknown = this.setTimer(() => {
      // A timer that was cancelled or replaced must not mark its preset due.
      if (this.timer !== handle) return;
      this.timer = null;
      this.dueId = id;
    }, this.delayMs);
    this.timer = handle;
  }

  /** Immediately queues a forced capture for `id` on the next rendered frame, bypassing audio/luma checks. */
  captureNow(id: string): void {
    this.cancel();
    this.armedId = id;
    this.dueId = id;
    this.forceCapture = true;
    this.retries = 0;
  }

  /** Drops any pending or due capture. */
  cancel(): void {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    this.armedId = null;
    this.dueId = null;
    this.forceCapture = false;
    this.retries = 0;
  }

  isDue(): boolean {
    return this.dueId !== null;
  }

  /**
   * Per-frame hook. Returns immediately unless a capture is due and audio is active (or forced). Then reads
   * `source` once, rejects dark frames with a retry cooldown (unless forced), stores thumbnails, and notifies subscribers.
   */
  captureIfDue(source: CanvasImageSource, audioLevel = 1): boolean {
    const id = this.dueId;
    if (id === null) return false;
    const force = this.forceCapture;
    if (!force && !(audioLevel >= THUMB_MIN_AUDIO_LEVEL)) return false;
    this.forceCapture = false;

    const url = force ? this.encode(source, { skipLumaCheck: true }) : this.encode(source);
    if (url === null) {
      this.dueId = null;
      if (this.retries < THUMB_MAX_RETRIES) {
        this.retries++;
        const handle: unknown = this.setTimer(() => {
          if (this.timer !== handle) return;
          this.timer = null;
          this.dueId = id;
        }, THUMB_RETRY_DELAY_MS);
        this.timer = handle;
      } else {
        this.armedId = null;
        this.timer = null;
      }
      return false;
    }

    this.dueId = null;
    this.armedId = null;
    this.timer = null;
    this.retries = 0;
    if (!this.opts.store.put(id, url)) return false;
    notifyThumbnailCaptured(id, url);
    return true;
  }
}

let activeCapture: ThumbnailCapture | null = null;

/** Sets the active ThumbnailCapture instance used by `requestThumbnailRecapture`. */
export function setActiveThumbnailCapture(capture: ThumbnailCapture | null): void {
  activeCapture = capture;
}

/** Queues an immediate thumbnail recapture for `id` on the active capture instance. */
export function requestThumbnailRecapture(id: string): boolean {
  if (!activeCapture) return false;
  activeCapture.captureNow(id);
  return true;
}

/** A capture wired to the app's localStorage store, or null where there is none. */
export function defaultThumbnailCapture(): ThumbnailCapture | null {
  const store = defaultThumbnailStore();
  activeCapture = store ? new ThumbnailCapture({ store }) : null;
  return activeCapture;
}
