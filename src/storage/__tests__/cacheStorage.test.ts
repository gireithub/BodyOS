import { describe, expect, it } from 'vitest';
import {
  clearExerciseImageCache,
  EXERCISE_IMAGE_CACHE_NAME,
  getOfflineCacheBreakdown,
  isExerciseImageUrl,
} from '../db';

class MemoryCache {
  private entries = new Map<string, { request: Request; response: Response }>();

  putEntry(url: string, response: Response): void {
    const request = new Request(url);
    this.entries.set(request.url, { request, response });
  }

  async keys(): Promise<readonly Request[]> {
    return Array.from(this.entries.values(), (entry) => entry.request);
  }

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    const key = typeof request === 'string' ? request : request instanceof URL ? request.href : request.url;
    return this.entries.get(key)?.response;
  }

  async delete(request: RequestInfo | URL): Promise<boolean> {
    const key = typeof request === 'string' ? request : request instanceof URL ? request.href : request.url;
    return this.entries.delete(key);
  }
}

class MemoryCacheStorage {
  private buckets = new Map<string, MemoryCache>();

  seed(name: string, entries: Array<{ url: string; response: Response }>): void {
    const cache = this.buckets.get(name) ?? new MemoryCache();
    for (const item of entries) {
      cache.putEntry(item.url, item.response);
    }
    this.buckets.set(name, cache);
  }

  async keys(): Promise<string[]> {
    return Array.from(this.buckets.keys());
  }

  async open(name: string): Promise<Cache> {
    let cache = this.buckets.get(name);
    if (!cache) {
      cache = new MemoryCache();
      this.buckets.set(name, cache);
    }
    return cache as unknown as Cache;
  }

  async delete(name: string): Promise<boolean> {
    return this.buckets.delete(name);
  }
}

describe('offline cache breakdown & exercise image clearing', () => {
  it('matches exercise image URLs across root and subpath bases', () => {
    expect(isExerciseImageUrl('https://example.com/BodyOS/exercises/fedb-Pushups/0.jpg')).toBe(true);
    expect(isExerciseImageUrl('https://example.com/exercises/fedb-Chin-Up/1.webp?v=1')).toBe(true);
    expect(isExerciseImageUrl('https://example.com/BodyOS/assets/index-abc.js')).toBe(false);
    expect(isExerciseImageUrl('https://example.com/BodyOS/pwa-512x512.png')).toBe(false);
  });

  it('measures exerciseImages and appShell deterministically without drift across repeated calls', async () => {
    const storage = new MemoryCacheStorage();
    storage.seed('workbox-precache-v2', [
      {
        url: 'https://example.com/BodyOS/index.html',
        response: new Response('<html>hello</html>', {
          headers: { 'content-length': '18' },
        }),
      },
      {
        url: 'https://example.com/BodyOS/assets/app.js',
        // No content-length header -> falls back to blob().size
        response: new Response('console.log("bodyos");'),
      },
    ]);
    storage.seed(EXERCISE_IMAGE_CACHE_NAME, [
      {
        url: 'https://example.com/BodyOS/exercises/fedb-Pushups/0.jpg',
        response: new Response('a'.repeat(1200), {
          headers: { 'content-length': '1200' },
        }),
      },
      {
        url: 'https://example.com/BodyOS/exercises/fedb-Pushups/1.jpg',
        response: new Response('b'.repeat(800)),
      },
    ]);

    const first = await getOfflineCacheBreakdown(storage as unknown as CacheStorage);
    const second = await getOfflineCacheBreakdown(storage as unknown as CacheStorage);

    expect(first).toEqual({
      supported: true,
      exerciseImages: { bytes: 2000, entries: 2 },
      appShell: { bytes: 18 + 'console.log("bodyos");'.length, entries: 2 },
    });
    expect(second).toEqual(first);
  });

  it('clears both runtime exercise cache and legacy precached exercise images while keeping appShell intact', async () => {
    const storage = new MemoryCacheStorage();
    storage.seed('workbox-precache-v2', [
      {
        url: 'https://example.com/BodyOS/index.html',
        response: new Response('<html></html>', { headers: { 'content-length': '13' } }),
      },
      {
        url: 'https://example.com/BodyOS/exercises/fedb-Pullups/0.jpg',
        response: new Response('x'.repeat(500), { headers: { 'content-length': '500' } }),
      },
    ]);
    storage.seed(EXERCISE_IMAGE_CACHE_NAME, [
      {
        url: 'https://example.com/BodyOS/exercises/fedb-Pushups/0.jpg',
        response: new Response('y'.repeat(1000), { headers: { 'content-length': '1000' } }),
      },
    ]);

    const before = await getOfflineCacheBreakdown(storage as unknown as CacheStorage);
    expect(before.exerciseImages).toEqual({ bytes: 1500, entries: 2 });
    expect(before.appShell).toEqual({ bytes: 13, entries: 1 });

    const cleared = await clearExerciseImageCache(storage as unknown as CacheStorage);
    expect(cleared.deletedEntries).toBe(2);

    const after = await getOfflineCacheBreakdown(storage as unknown as CacheStorage);
    expect(after.exerciseImages).toEqual({ bytes: 0, entries: 0 });
    expect(after.appShell).toEqual({ bytes: 13, entries: 1 });
  });
});
