export const EXERCISE_IMAGE_CACHE_NAME = 'bodyos-exercise-images';

const EXERCISE_IMAGE_PATH_RE = /(?:^|\/)exercises\/.+\.(?:jpg|jpeg|png|webp)$/i;

export function isExerciseImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url, 'http://localhost');
    return EXERCISE_IMAGE_PATH_RE.test(parsed.pathname);
  } catch {
    return EXERCISE_IMAGE_PATH_RE.test(url.split('?')[0] ?? url);
  }
}

export interface CacheBucketStat {
  bytes: number;
  entries: number;
}

export interface OfflineCacheBreakdown {
  supported: boolean;
  exerciseImages: CacheBucketStat;
  appShell: CacheBucketStat;
}

export async function requestStoragePersistence(): Promise<{
  supported: boolean;
  persisted: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return { supported: false, persisted: false };
  }
  try {
    const already = await navigator.storage.persisted();
    if (already) return { supported: true, persisted: true };
    const granted = await navigator.storage.persist();
    return { supported: true, persisted: granted };
  } catch {
    return { supported: true, persisted: false };
  }
}

async function measureResponseBytes(response: Response): Promise<number> {
  const header = response.headers?.get('content-length');
  if (header !== null && header !== undefined && header.trim() !== '') {
    const parsed = Number.parseInt(header, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  try {
    const blob = await response.clone().blob();
    return Number.isFinite(blob.size) && blob.size >= 0 ? blob.size : 0;
  } catch {
    return 0;
  }
}

function resolveCacheStorage(cacheStorage?: CacheStorage): CacheStorage | undefined {
  if (cacheStorage) return cacheStorage;
  if (typeof window !== 'undefined' && 'caches' in window) {
    return window.caches;
  }
  return undefined;
}

export async function getOfflineCacheBreakdown(
  cacheStorage?: CacheStorage,
): Promise<OfflineCacheBreakdown> {
  const cachesApi = resolveCacheStorage(cacheStorage);
  if (!cachesApi) {
    return {
      supported: false,
      exerciseImages: { bytes: 0, entries: 0 },
      appShell: { bytes: 0, entries: 0 },
    };
  }
  const exerciseImages: CacheBucketStat = { bytes: 0, entries: 0 };
  const appShell: CacheBucketStat = { bytes: 0, entries: 0 };
  try {
    const names = await cachesApi.keys();
    await Promise.all(
      names.map(async (name) => {
        const cache = await cachesApi.open(name);
        const requests = await cache.keys();
        const stats = await Promise.all(
          requests.map(async (req) => {
            const resp = await cache.match(req);
            const bytes = resp ? await measureResponseBytes(resp) : 0;
            const isImg = name === EXERCISE_IMAGE_CACHE_NAME || isExerciseImageUrl(req.url);
            return { bytes, isImg };
          }),
        );
        for (const item of stats) {
          if (item.isImg) {
            exerciseImages.bytes += item.bytes;
            exerciseImages.entries += 1;
          } else {
            appShell.bytes += item.bytes;
            appShell.entries += 1;
          }
        }
      }),
    );
    return { supported: true, exerciseImages, appShell };
  } catch {
    return { supported: false, exerciseImages, appShell };
  }
}

export async function clearExerciseImageCache(
  cacheStorage?: CacheStorage,
): Promise<{ deletedEntries: number }> {
  const cachesApi = resolveCacheStorage(cacheStorage);
  if (!cachesApi) return { deletedEntries: 0 };

  let deletedEntries = 0;
  try {
    const names = await cachesApi.keys();
    for (const name of names) {
      if (name === EXERCISE_IMAGE_CACHE_NAME) {
        const cache = await cachesApi.open(name);
        const keys = await cache.keys();
        deletedEntries += keys.length;
        await cachesApi.delete(name);
        continue;
      }
      const cache = await cachesApi.open(name);
      const keys = await cache.keys();
      const results = await Promise.all(
        keys.map(async (req) => {
          if (!isExerciseImageUrl(req.url)) return false;
          return cache.delete(req);
        }),
      );
      deletedEntries += results.filter(Boolean).length;
    }
  } catch {
    // ignore cache clear errors
  }
  return { deletedEntries };
}

const LEGACY_EXERCISE_JPG_PATH_RE = /(?:^|\/)exercises\/.+\.jpe?g$/i;

function isLegacyExerciseJpgUrl(url: string): boolean {
  try {
    const parsed = new URL(url, 'http://localhost');
    return LEGACY_EXERCISE_JPG_PATH_RE.test(parsed.pathname);
  } catch {
    return LEGACY_EXERCISE_JPG_PATH_RE.test(url.split('?')[0] ?? url);
  }
}

/**
 * 静默清理离线图片缓存桶中残留的旧版 .jpg/.jpeg 解剖图条目，完整保留新版 .webp 资产。
 */
export async function pruneLegacyJpgExerciseCache(cacheStorage?: CacheStorage): Promise<number> {
  const cachesApi = resolveCacheStorage(cacheStorage);
  if (!cachesApi) return 0;
  try {
    const names = await cachesApi.keys();
    if (!names.includes(EXERCISE_IMAGE_CACHE_NAME)) return 0;
    const cache = await cachesApi.open(EXERCISE_IMAGE_CACHE_NAME);
    const keys = await cache.keys();
    const results = await Promise.all(
      keys.map(async (req) => {
        if (!isLegacyExerciseJpgUrl(req.url)) return false;
        return cache.delete(req);
      }),
    );
    return results.filter(Boolean).length;
  } catch {
    return 0;
  }
}

/**
 * 仅清理 App Shell / Workbox precache 缓存桶，完整保留离线解剖图缓存（bodyos-exercise-images）。
 * 用于 PWA 更新回退路径，避免弱网环境下误清 ~7 MB 离线动作图解。
 */
export async function clearAppShellCaches(cacheStorage?: CacheStorage): Promise<number> {
  const cachesApi = resolveCacheStorage(cacheStorage);
  if (!cachesApi) return 0;
  try {
    const names = await cachesApi.keys();
    const targets = names.filter((name) => name !== EXERCISE_IMAGE_CACHE_NAME);
    const results = await Promise.all(targets.map((name) => cachesApi.delete(name)));
    return results.filter(Boolean).length;
  } catch {
    return 0;
  }
}

/**
 * PWA 更新兜底重置：清理 App Shell 缓存桶并注销卡死的 Service Worker，
 * 因 CacheStorage 按源隔离，注销 SW 不会删除已缓存的 bodyos-exercise-images。
 */
export async function resetAppShellForUpdate(
  cacheStorage?: CacheStorage,
  swContainer?: Pick<ServiceWorkerContainer, 'getRegistrations'>,
): Promise<number> {
  const deletedBuckets = await clearAppShellCaches(cacheStorage);
  const sw =
    swContainer ??
    (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? navigator.serviceWorker
      : undefined);
  if (sw?.getRegistrations) {
    try {
      const regs = await sw.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    } catch {
      // ignore sw unregister errors
    }
  }
  return deletedBuckets;
}

export async function clearOfflineResourceCaches(): Promise<number> {
  let deletedBuckets = 0;
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const names = await window.caches.keys();
      const results = await Promise.all(names.map((name) => window.caches.delete(name)));
      deletedBuckets = results.filter(Boolean).length;
    } catch {
      // ignore cache clear errors
    }
  }
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    } catch {
      // ignore sw unregister errors
    }
  }
  return deletedBuckets;
}
