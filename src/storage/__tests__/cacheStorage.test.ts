import { describe, expect, it, vi } from 'vitest';
import {
  clearAppShellCaches,
  clearExerciseImageCache,
  EXERCISE_IMAGE_CACHE_NAME,
  getOfflineCacheBreakdown,
  pruneLegacyJpgExerciseCache,
  resetAppShellForUpdate,
} from '../cacheStorage';

function createFakeCacheStorage(initial: Record<string, Record<string, number>>): {
  storage: CacheStorage;
  buckets: Map<string, Map<string, number>>;
} {
  const buckets = new Map<string, Map<string, number>>();
  for (const [bucketName, entries] of Object.entries(initial)) {
    buckets.set(bucketName, new Map(Object.entries(entries)));
  }

  const storage = {
    async keys() {
      return [...buckets.keys()];
    },
    async open(name: string) {
      let map = buckets.get(name);
      if (!map) {
        map = new Map();
        buckets.set(name, map);
      }
      return {
        async keys() {
          return [...map!.keys()].map((url) => ({ url }) as Request);
        },
        async match(req: Request | string) {
          const url = typeof req === 'string' ? req : req.url;
          const bytes = map!.get(url);
          if (bytes === undefined) return undefined;
          return new Response(new Uint8Array(bytes), {
            headers: { 'content-length': String(bytes) },
          });
        },
        async delete(req: Request | string) {
          const url = typeof req === 'string' ? req : req.url;
          return map!.delete(url);
        },
      } as unknown as Cache;
    },
    async delete(name: string) {
      return buckets.delete(name);
    },
  } as unknown as CacheStorage;

  return { storage, buckets };
}

describe('storage/cacheStorage', () => {
  it('measures appShell vs exerciseImages buckets accurately in parallel', async () => {
    const { storage } = createFakeCacheStorage({
      'workbox-precache-v2': {
        'https://example.com/index.html': 1500,
        'https://example.com/assets/index.js': 110_000,
      },
      [EXERCISE_IMAGE_CACHE_NAME]: {
        'https://example.com/exercises/anatomy/chinup.webp?v=3': 12_000,
        'https://example.com/exercises/anatomy/bird-dog.webp?v=3': 10_500,
      },
    });

    const stats = await getOfflineCacheBreakdown(storage);
    expect(stats.supported).toBe(true);
    expect(stats.appShell).toEqual({ bytes: 111_500, entries: 2 });
    expect(stats.exerciseImages).toEqual({ bytes: 22_500, entries: 2 });
  });

  it('clearAppShellCaches removes app shell caches while strictly preserving offline exercise images', async () => {
    const { storage, buckets } = createFakeCacheStorage({
      'workbox-precache-v2': { 'https://example.com/index.html': 1000 },
      'workbox-runtime': { 'https://example.com/manifest.webmanifest': 400 },
      [EXERCISE_IMAGE_CACHE_NAME]: {
        'https://example.com/exercises/anatomy/chinup.webp': 12_000,
      },
    });

    const deleted = await clearAppShellCaches(storage);
    expect(deleted).toBe(2);
    expect(buckets.has('workbox-precache-v2')).toBe(false);
    expect(buckets.has('workbox-runtime')).toBe(false);
    expect(buckets.has(EXERCISE_IMAGE_CACHE_NAME)).toBe(true);
    expect(buckets.get(EXERCISE_IMAGE_CACHE_NAME)?.size).toBe(1);
  });

  it('clearExerciseImageCache removes exercise image cache without touching app shell', async () => {
    const { storage, buckets } = createFakeCacheStorage({
      'workbox-precache-v2': { 'https://example.com/index.html': 1000 },
      [EXERCISE_IMAGE_CACHE_NAME]: {
        'https://example.com/exercises/anatomy/chinup.webp': 12_000,
      },
    });

    const res = await clearExerciseImageCache(storage);
    expect(res.deletedEntries).toBe(1);
    expect(buckets.has(EXERCISE_IMAGE_CACHE_NAME)).toBe(false);
    expect(buckets.has('workbox-precache-v2')).toBe(true);
  });

  it('pruneLegacyJpgExerciseCache deletes legacy .jpg entries while preserving .webp assets', async () => {
    const { storage, buckets } = createFakeCacheStorage({
      [EXERCISE_IMAGE_CACHE_NAME]: {
        'https://example.com/exercises/anatomy/chinup.jpg?v=2': 18_000,
        'https://example.com/exercises/anatomy/chinup.webp?v=3': 12_000,
        'https://example.com/exercises/anatomy/bird-dog.jpeg': 15_000,
      },
    });

    const deleted = await pruneLegacyJpgExerciseCache(storage);
    expect(deleted).toBe(2);
    const remaining = [...(buckets.get(EXERCISE_IMAGE_CACHE_NAME)?.keys() ?? [])];
    expect(remaining).toEqual(['https://example.com/exercises/anatomy/chinup.webp?v=3']);
  });

  it('resetAppShellForUpdate clears app shell caches and unregisters SWs while preserving exercise images', async () => {
    const { storage, buckets } = createFakeCacheStorage({
      'workbox-precache-v2': { 'https://example.com/index.html': 1000 },
      [EXERCISE_IMAGE_CACHE_NAME]: {
        'https://example.com/exercises/anatomy/chinup.webp': 12_000,
      },
    });
    const unregisterMock = vi.fn(async () => true);
    const fakeSw = {
      getRegistrations: async () => [{ unregister: unregisterMock } as unknown as ServiceWorkerRegistration],
    };

    const deleted = await resetAppShellForUpdate(storage, fakeSw);
    expect(deleted).toBe(1);
    expect(unregisterMock).toHaveBeenCalledTimes(1);
    expect(buckets.has('workbox-precache-v2')).toBe(false);
    expect(buckets.has(EXERCISE_IMAGE_CACHE_NAME)).toBe(true);
  });
});
