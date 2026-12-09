import { describe, it, expect, vi } from 'vitest';
import {
  THUMB_DATA_PREFIX,
  THUMB_DELAY_MS,
  THUMB_MAX_BYTES,
  THUMB_MAX_TOTAL_BYTES,
  THUMB_MIN_AUDIO_LEVEL,
  THUMB_MIN_LUMA,
  THUMB_RETRY_DELAY_MS,
  THUMB_STORAGE_KEY,
  ThumbnailCapture,
  computeImageMeanLuma,
  createThumbnailStore,
  requestThumbnailRecapture,
  setActiveThumbnailCapture,
  subscribeThumbnailCaptured,
  thumbnailFallbackLabel,
} from './thumbnails';

/** In-memory Storage stand-in. `refuse` makes setItem throw like a full quota. */
function fakeStorage(opts: { refuse?: boolean } = {}) {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (opts.refuse) throw new Error('QuotaExceededError');
      data.set(k, v);
    },
  };
}

const img = (size: number, fill = 'A') => THUMB_DATA_PREFIX + fill.repeat(Math.max(0, size - THUMB_DATA_PREFIX.length));

describe('thumbnail size cap', () => {
  it('refuses a thumbnail over the per-image cap and stores nothing', () => {
    const storage = fakeStorage();
    const store = createThumbnailStore(storage);
    expect(store.put('big', img(THUMB_MAX_BYTES + 1))).toBe(false);
    expect(store.get('big')).toBeUndefined();
    expect(storage.data.has(THUMB_STORAGE_KEY)).toBe(false);
  });

  it('accepts a thumbnail exactly at the per-image cap', () => {
    const store = createThumbnailStore(fakeStorage());
    expect(store.put('edge', img(THUMB_MAX_BYTES))).toBe(true);
  });

  it('refuses anything that is not a JPEG data URL', () => {
    const store = createThumbnailStore(fakeStorage());
    expect(store.put('png', 'data:image/png;base64,AAAA')).toBe(false);
    expect(store.put('plain', 'hello')).toBe(false);
  });

  it('evicts the oldest thumbnails so the total stays under the store cap', () => {
    const store = createThumbnailStore(fakeStorage(), { maxBytes: 10_000, maxTotalBytes: 25_000 });
    for (let i = 0; i < 10; i++) expect(store.put(`p${i}`, img(9_000))).toBe(true);
    expect(store.totalBytes()).toBeLessThanOrEqual(25_000);
    // Newest kept, oldest gone.
    expect(store.get('p9')).toBeDefined();
    expect(store.get('p0')).toBeUndefined();
  });

  it('keeps the default total cap', () => {
    const store = createThumbnailStore(fakeStorage());
    for (let i = 0; i < 60; i++) store.put(`p${i}`, img(THUMB_MAX_BYTES));
    expect(store.totalBytes()).toBeLessThanOrEqual(THUMB_MAX_TOTAL_BYTES);
    expect(store.get('p59')).toBeDefined();
  });

  it('re-putting an id replaces it rather than adding a second copy', () => {
    const store = createThumbnailStore(fakeStorage());
    store.put('a', img(100, 'X'));
    store.put('a', img(200, 'Y'));
    expect(store.get('a')).toBe(img(200, 'Y'));
    expect(store.totalBytes()).toBe(200);
  });

  it('returns false when storage refuses the write (quota)', () => {
    const store = createThumbnailStore(fakeStorage({ refuse: true }));
    expect(store.put('a', img(500))).toBe(false);
  });
});

describe('thumbnail storage round trip', () => {
  it('reads back what was stored, through a new store on the same storage', () => {
    const storage = fakeStorage();
    const url = img(400, 'Q');
    expect(createThumbnailStore(storage).put('preset-1', url)).toBe(true);
    expect(createThumbnailStore(storage).get('preset-1')).toBe(url);
  });

  it('remove drops only the named thumbnail', () => {
    const store = createThumbnailStore(fakeStorage());
    store.put('a', img(100));
    store.put('b', img(100));
    store.remove('a');
    expect(store.get('a')).toBeUndefined();
    expect(store.get('b')).toBeDefined();
  });
});

describe('thumbnail fallback', () => {
  it('returns undefined when no thumbnail exists', () => {
    expect(createThumbnailStore(fakeStorage()).get('nothing')).toBeUndefined();
  });

  it('treats corrupt stored JSON as empty and still accepts new thumbnails', () => {
    const storage = fakeStorage();
    storage.data.set(THUMB_STORAGE_KEY, '{not json');
    const store = createThumbnailStore(storage);
    expect(store.get('a')).toBeUndefined();
    expect(store.put('a', img(100))).toBe(true);
    expect(store.get('a')).toBeDefined();
  });

  it('ignores stored entries with the wrong shape', () => {
    const storage = fakeStorage();
    storage.data.set(THUMB_STORAGE_KEY, JSON.stringify([{ id: 'x', url: 'javascript:alert(1)' }, 42, null]));
    expect(createThumbnailStore(storage).totalBytes()).toBe(0);
  });

  it('labels a preset with up to two initials when it has no thumbnail', () => {
    expect(thumbnailFallbackLabel('Aurora Drift')).toBe('AD');
    expect(thumbnailFallbackLabel('pulse')).toBe('P');
    expect(thumbnailFallbackLabel('  three word name ')).toBe('TW');
    expect(thumbnailFallbackLabel('   ')).toBe('?');
  });
});

describe('ThumbnailCapture scheduling', () => {
  function harness(encode: (src: unknown) => string | null = () => img(300)) {
    const storage = fakeStorage();
    const store = createThumbnailStore(storage);
    const timers: Array<{ fn: () => void; ms: number; cleared: boolean }> = [];
    const capture = new ThumbnailCapture({
      store,
      encode: encode as never,
      setTimer: (fn, ms) => {
        const t = { fn, ms, cleared: false };
        timers.push(t);
        return t;
      },
      clearTimer: (h) => {
        (h as { cleared: boolean }).cleared = true;
      },
    });
    return { capture, store, timers };
  }

  it('does not read pixels while nothing is due (normal playback frames)', () => {
    let reads = 0;
    const { capture } = harness(() => {
      reads++;
      return img(300);
    });
    capture.arm('p1');
    for (let frame = 0; frame < 100; frame++) expect(capture.captureIfDue({} as never)).toBe(false);
    expect(reads).toBe(0);
  });

  it('schedules a capture after the delay and stores it once', () => {
    let reads = 0;
    const { capture, store, timers } = harness(() => {
      reads++;
      return img(300, 'Z');
    });
    capture.arm('p1');
    expect(timers).toHaveLength(1);
    expect(timers[0]!.ms).toBe(THUMB_DELAY_MS);
    timers[0]!.fn();
    expect(capture.isDue()).toBe(true);
    expect(reads).toBe(0);
    expect(capture.captureIfDue({} as never)).toBe(true);
    expect(reads).toBe(1);
    expect(store.get('p1')).toBe(img(300, 'Z'));
    expect(capture.captureIfDue({} as never)).toBe(false);
    expect(reads).toBe(1);
  });

  it('re-arming a different preset cancels the earlier timer', () => {
    const { capture, store, timers } = harness();
    capture.arm('p1');
    capture.arm('p2');
    expect((timers[0] as unknown as { cleared: boolean }).cleared).toBe(true);
    timers[0]!.fn(); // a cancelled timer firing late must not capture p1
    timers[1]!.fn();
    capture.captureIfDue({} as never);
    expect(store.get('p1')).toBeUndefined();
    expect(store.get('p2')).toBeDefined();
  });

  it('re-arming the same preset keeps the running timer', () => {
    const { capture, timers } = harness();
    capture.arm('p1');
    capture.arm('p1');
    expect(timers).toHaveLength(1);
  });

  it('a failed encode stores nothing and reports false', () => {
    const { capture, store, timers } = harness(() => null);
    capture.arm('p1');
    timers[0]!.fn();
    expect(capture.captureIfDue({} as never)).toBe(false);
    expect(store.get('p1')).toBeUndefined();
  });

  it('cancel drops a due capture', () => {
    const { capture, timers } = harness();
    capture.arm('p1');
    timers[0]!.fn();
    capture.cancel();
    expect(capture.isDue()).toBe(false);
    expect(capture.captureIfDue({} as never)).toBe(false);
  });

  it('skips silent frames while staying due and captures once audio is active', () => {
    let reads = 0;
    const { capture, store, timers } = harness(() => {
      reads++;
      return img(300, 'A');
    });
    capture.arm('p1');
    timers[0]!.fn();
    expect(capture.isDue()).toBe(true);

    // Silent / near-silent frames must not read pixels and must keep the capture pending.
    expect(capture.captureIfDue({} as never, 0)).toBe(false);
    expect(capture.captureIfDue({} as never, THUMB_MIN_AUDIO_LEVEL - 0.01)).toBe(false);
    expect(reads).toBe(0);
    expect(capture.isDue()).toBe(true);
    expect(store.get('p1')).toBeUndefined();

    // Once audio meets the threshold, capture proceeds.
    expect(capture.captureIfDue({} as never, THUMB_MIN_AUDIO_LEVEL)).toBe(true);
    expect(reads).toBe(1);
    expect(capture.isDue()).toBe(false);
    expect(store.get('p1')).toBe(img(300, 'A'));
  });

  it('schedules a retry after THUMB_RETRY_DELAY_MS when encode returns null for a dark frame and succeeds on bright frame', () => {
    let dark = true;
    let reads = 0;
    const { capture, store, timers } = harness(() => {
      reads++;
      return dark ? null : img(320, 'B');
    });

    capture.arm('p1');
    timers[0]!.fn();

    // First audio-active frame is too dark -> rejected, schedules retry timer, no consecutive-frame reads.
    expect(capture.captureIfDue({} as never, 0.5)).toBe(false);
    expect(reads).toBe(1);
    expect(capture.isDue()).toBe(false);
    expect(store.get('p1')).toBeUndefined();
    expect(timers).toHaveLength(2);
    expect(timers[1]!.ms).toBe(THUMB_RETRY_DELAY_MS);

    // Consecutive frames before retry fires do not read pixels.
    expect(capture.captureIfDue({} as never, 0.8)).toBe(false);
    expect(reads).toBe(1);

    // Retry fires with a bright frame -> succeeds.
    dark = false;
    timers[1]!.fn();
    expect(capture.isDue()).toBe(true);
    expect(capture.captureIfDue({} as never, 0.6)).toBe(true);
    expect(reads).toBe(2);
    expect(store.get('p1')).toBe(img(320, 'B'));
  });

  it('caps dark-frame retries per activation so pitch-black presets do not loop forever', () => {
    const { capture, timers } = harness(() => null);
    capture.arm('p1');
    timers[0]!.fn();

    for (let i = 0; i < 10; i++) {
      capture.captureIfDue({} as never, 0.9);
      const last = timers[timers.length - 1]!;
      if (i < 5) last.fn();
    }
    // 1 initial arm timer + 5 retry timers = 6 total timers.
    expect(timers).toHaveLength(6);
    expect(capture.isDue()).toBe(false);
  });

  it('notifies subscribeThumbnailCaptured listeners when a thumbnail is stored and stops after unsubscribe', () => {
    const { capture, timers } = harness(() => img(250, 'S'));
    const listener = vi.fn();
    const unsubscribe = subscribeThumbnailCaptured(listener);

    try {
      capture.arm('p1');
      timers[0]!.fn();
      expect(capture.captureIfDue({} as never, 0.4)).toBe(true);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith('p1', img(250, 'S'));

      unsubscribe();
      capture.arm('p2');
      timers[1]!.fn();
      expect(capture.captureIfDue({} as never, 0.4)).toBe(true);
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });

  it('captureNow(id) marks due immediately, bypasses silent audioLevel = 0 and luma check, stores thumbnail, and notifies subscribers', () => {
    const encodeSpy = vi.fn((_src: unknown, opts?: { skipLumaCheck?: boolean }) =>
      opts?.skipLumaCheck ? img(260, 'F') : null,
    );
    const { capture, store, timers } = harness(encodeSpy);
    const listener = vi.fn();
    const unsubscribe = subscribeThumbnailCaptured(listener);

    try {
      capture.arm('other');
      capture.captureNow('p1');
      expect((timers[0] as unknown as { cleared: boolean }).cleared).toBe(true);
      expect(capture.isDue()).toBe(true);

      expect(capture.captureIfDue({} as never, 0)).toBe(true);
      expect(encodeSpy).toHaveBeenCalledTimes(1);
      expect(encodeSpy).toHaveBeenCalledWith(expect.anything(), { skipLumaCheck: true });
      expect(store.get('p1')).toBe(img(260, 'F'));
      expect(capture.isDue()).toBe(false);
      expect(listener).toHaveBeenCalledWith('p1', img(260, 'F'));
    } finally {
      unsubscribe();
    }
  });

  it('requestThumbnailRecapture(id) queues capture on active instance and returns false when none is active', () => {
    setActiveThumbnailCapture(null);
    expect(requestThumbnailRecapture('p1')).toBe(false);

    const { capture, store } = harness(() => img(280, 'R'));
    setActiveThumbnailCapture(capture);
    try {
      expect(requestThumbnailRecapture('p1')).toBe(true);
      expect(capture.isDue()).toBe(true);
      expect(capture.captureIfDue({} as never, 0)).toBe(true);
      expect(store.get('p1')).toBe(img(280, 'R'));
    } finally {
      setActiveThumbnailCapture(null);
    }
  });
});

describe('computeImageMeanLuma', () => {
  const rgbaBuffer = (pixels: number, r: number, g: number, b: number, a = 255) => {
    const buf = new Uint8ClampedArray(pixels * 4);
    for (let i = 0; i < buf.length; i += 4) {
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = a;
    }
    return buf;
  };

  it('returns 0 for empty or black RGBA buffers and expected luma for mid-gray and bright buffers', () => {
    expect(computeImageMeanLuma(new Uint8ClampedArray(0))).toBe(0);
    expect(computeImageMeanLuma(rgbaBuffer(16, 0, 0, 0))).toBe(0);

    const midGray = computeImageMeanLuma(rgbaBuffer(16, 128, 128, 128));
    expect(midGray).toBeCloseTo(128, 3);
    expect(midGray).toBeGreaterThan(THUMB_MIN_LUMA);

    const bright = computeImageMeanLuma(rgbaBuffer(16, 255, 255, 255));
    expect(bright).toBeCloseTo(255, 3);
  });
});
