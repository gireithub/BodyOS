import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetPwaUpdaterForTest,
  __setPwaUpdaterDepsForTest,
  usePwaUpdater,
} from '../usePwaUpdater';
import {
  formatVersionLabel,
  isRemoteVersionNewer,
  parseVersionManifest,
  type AppVersionManifest,
} from '../version';

const CURRENT_V: AppVersionManifest = {
  version: '0.1.3',
  commit: 'aa5115f',
  buildTime: '2026-12-09T10:00:00.000Z',
  buildId: '0.1.3+aa5115f',
};

function makeJsonResponse(payload: unknown, ok = true): Response {
  return {
    ok,
    json: async () => payload,
  } as unknown as Response;
}

describe('PWA version helpers', () => {
  it('parses valid manifests and rejects invalid inputs', () => {
    expect(parseVersionManifest(null)).toBeNull();
    expect(parseVersionManifest({})).toBeNull();
    expect(
      parseVersionManifest({ version: '0.1.4', commit: 'bb22334', buildTime: '2026-12-09T11:00:00Z' }),
    ).toEqual({
      version: '0.1.4',
      commit: 'bb22334',
      buildTime: '2026-12-09T11:00:00Z',
      buildId: '0.1.4+bb22334',
    });
  });

  it('detects newer version or commit via buildId', () => {
    expect(isRemoteVersionNewer(CURRENT_V, CURRENT_V)).toBe(false);
    expect(
      isRemoteVersionNewer(CURRENT_V, {
        ...CURRENT_V,
        version: '0.1.4',
        buildId: '0.1.4+cc99887',
      }),
    ).toBe(true);
    expect(
      isRemoteVersionNewer(CURRENT_V, {
        ...CURRENT_V,
        commit: 'dd11223',
        buildId: '0.1.3+dd11223',
      }),
    ).toBe(true);
    expect(isRemoteVersionNewer(CURRENT_V, null)).toBe(false);
  });

  it('formats version labels cleanly', () => {
    expect(formatVersionLabel({ version: '0.1.3', commit: 'aa5115f' })).toBe('v0.1.3 (aa5115f)');
    expect(formatVersionLabel({ version: '0.1.3', commit: '' })).toBe('v0.1.3');
  });
});

describe('usePwaUpdater store', () => {
  beforeEach(() => {
    __resetPwaUpdaterForTest();
  });

  afterEach(() => {
    __resetPwaUpdaterForTest();
    vi.useRealTimers();
  });

  it('detects update via remote version.json even when no SW is waiting', async () => {
    const remote: AppVersionManifest = {
      version: '0.1.4',
      commit: 'ff99001',
      buildTime: '2026-12-09T12:00:00.000Z',
      buildId: '0.1.4+ff99001',
    };
    __setPwaUpdaterDepsForTest({
      currentVersion: CURRENT_V,
      isOnline: () => true,
      getRegistration: async () => undefined,
      fetchImpl: vi.fn(async () => makeJsonResponse(remote)),
    });

    const res = await usePwaUpdater.getState().checkForUpdates({ silent: false });
    expect(res.status).toBe('available');
    expect(usePwaUpdater.getState().updateAvailable).toBe(true);
    expect(usePwaUpdater.getState().remoteVersion).toEqual(remote);
    expect(usePwaUpdater.getState().bannerDismissed).toBe(false);
  });

  it('detects waiting SW even when version.json fetch fails', async () => {
    const updateMock = vi.fn(async () => {});
    __setPwaUpdaterDepsForTest({
      currentVersion: CURRENT_V,
      isOnline: () => true,
      getRegistration: async () => ({
        waiting: { state: 'installed', postMessage: vi.fn(), addEventListener: vi.fn() },
        update: updateMock,
      }),
      fetchImpl: vi.fn(async () => makeJsonResponse(null, false)),
    });

    const res = await usePwaUpdater.getState().checkForUpdates({ silent: false });
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe('available');
    expect(usePwaUpdater.getState().swWaiting).toBe(true);
    expect(usePwaUpdater.getState().updateAvailable).toBe(true);
  });

  it('reports up-to-date when remote version matches and no SW is waiting', async () => {
    __setPwaUpdaterDepsForTest({
      currentVersion: CURRENT_V,
      isOnline: () => true,
      getRegistration: async () => ({ waiting: null, update: async () => {} }),
      fetchImpl: vi.fn(async () => makeJsonResponse(CURRENT_V)),
    });

    const res = await usePwaUpdater.getState().checkForUpdates({ silent: false });
    expect(res.status).toBe('up-to-date');
    expect(usePwaUpdater.getState().updateAvailable).toBe(false);
  });

  it('reports offline when navigator is offline', async () => {
    __setPwaUpdaterDepsForTest({
      currentVersion: CURRENT_V,
      isOnline: () => false,
    });

    const res = await usePwaUpdater.getState().checkForUpdates({ silent: false });
    expect(res.status).toBe('offline');
    expect(usePwaUpdater.getState().status).toBe('offline');
  });

  it('respects bannerDismissed on silent checks for same buildId, but re-shows on manual check or newer buildId', async () => {
    const remoteV4: AppVersionManifest = {
      version: '0.1.4',
      commit: '1111111',
      buildTime: '2026-12-09T12:00:00.000Z',
      buildId: '0.1.4+1111111',
    };
    const remoteV5: AppVersionManifest = {
      version: '0.1.5',
      commit: '2222222',
      buildTime: '2026-12-09T13:00:00.000Z',
      buildId: '0.1.5+2222222',
    };
    let currentRemote = remoteV4;

    __setPwaUpdaterDepsForTest({
      currentVersion: CURRENT_V,
      isOnline: () => true,
      getRegistration: async () => undefined,
      fetchImpl: vi.fn(async () => makeJsonResponse(currentRemote)),
    });

    await usePwaUpdater.getState().checkForUpdates({ silent: true });
    expect(usePwaUpdater.getState().bannerDismissed).toBe(false);

    usePwaUpdater.getState().dismissBanner();
    expect(usePwaUpdater.getState().bannerDismissed).toBe(true);

    // Silent check for same buildId keeps banner dismissed
    await usePwaUpdater.getState().checkForUpdates({ silent: true });
    expect(usePwaUpdater.getState().bannerDismissed).toBe(true);

    // Manual check re-shows banner
    await usePwaUpdater.getState().checkForUpdates({ silent: false });
    expect(usePwaUpdater.getState().bannerDismissed).toBe(false);

    // Dismiss again, then a newer buildId arrives -> silent check re-shows banner
    usePwaUpdater.getState().dismissBanner();
    currentRemote = remoteV5;
    await usePwaUpdater.getState().checkForUpdates({ silent: true });
    expect(usePwaUpdater.getState().bannerDismissed).toBe(false);
    expect(usePwaUpdater.getState().remoteVersion).toEqual(remoteV5);
  });

  it('activates waiting SW and reloads on controllerchange without clearing caches', async () => {
    const listeners = new Map<string, Set<() => void>>();
    const clearCaches = vi.fn(async () => 1);
    const reloadPage = vi.fn();
    const updateSwFn = vi.fn(async () => {
      // Simulate controllerchange firing shortly after SKIP_WAITING
      for (const fn of listeners.get('controllerchange') ?? []) fn();
    });

    __setPwaUpdaterDepsForTest({
      currentVersion: CURRENT_V,
      isOnline: () => true,
      getRegistration: async () => ({
        waiting: { state: 'installed', postMessage: vi.fn(), addEventListener: vi.fn() },
      }),
      getSwContainer: () => ({
        addEventListener: (type, fn) => {
          if (!listeners.has(type)) listeners.set(type, new Set());
          listeners.get(type)!.add(fn);
        },
        removeEventListener: (type, fn) => {
          listeners.get(type)?.delete(fn);
        },
      }),
      updateSwFn,
      clearCaches,
      reloadPage,
    });

    const ok = await usePwaUpdater.getState().applyUpdate();
    expect(ok).toBe(true);
    expect(updateSwFn).toHaveBeenCalledWith(false);
    expect(reloadPage).toHaveBeenCalledTimes(1);
    expect(clearCaches).not.toHaveBeenCalled();
  });

  it('does not report up-to-date or clear updateAvailable when version.json fetch fails', async () => {
    const newer: AppVersionManifest = {
      version: '1.0.9',
      commit: 'fff9999',
      buildTime: '2026-12-19T00:00:00.000Z',
      buildId: '1.0.9+fff9999',
    };
    let shouldFail = false;
    __setPwaUpdaterDepsForTest({
      currentVersion: CURRENT_V,
      isOnline: () => true,
      getRegistration: async () => undefined,
      fetchImpl: (async () => {
        if (shouldFail) throw new Error('network down');
        return new Response(JSON.stringify(newer), { status: 200 });
      }) as typeof fetch,
    });

    // First check detects update
    const r1 = await usePwaUpdater.getState().checkForUpdates({ silent: true });
    expect(r1.status).toBe('available');
    expect(usePwaUpdater.getState().updateAvailable).toBe(true);

    // Subsequent network failure must NOT overwrite updateAvailable with up-to-date
    shouldFail = true;
    const r2 = await usePwaUpdater.getState().checkForUpdates({ silent: true });
    expect(r2.status).toBe('available');
    expect(usePwaUpdater.getState().updateAvailable).toBe(true);
  });

  it('falls back to clearing caches and reloading when SW is stuck without controllerchange', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const clearCaches = vi.fn(async () => 2);
    const reloadPage = vi.fn();
    const postMessage = vi.fn();

    __setPwaUpdaterDepsForTest({
      currentVersion: CURRENT_V,
      isOnline: () => true,
      swFallbackTimeoutMs: 3500,
      getRegistration: async () => ({
        waiting: { state: 'installed', postMessage, addEventListener: vi.fn() },
      }),
      getSwContainer: () => ({
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
      clearCaches,
      reloadPage,
    });

    await usePwaUpdater.getState().applyUpdate();
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(clearCaches).not.toHaveBeenCalled();
    expect(reloadPage).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(3500);
    expect(clearCaches).toHaveBeenCalledTimes(1);
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it('falls back immediately to clearing caches and reloading when no waiting SW exists', async () => {
    const clearCaches = vi.fn(async () => 1);
    const reloadPage = vi.fn();

    __setPwaUpdaterDepsForTest({
      currentVersion: CURRENT_V,
      isOnline: () => true,
      getRegistration: async () => ({ waiting: null, update: async () => {} }),
      clearCaches,
      reloadPage,
    });

    const ok = await usePwaUpdater.getState().applyUpdate();
    expect(ok).toBe(true);
    expect(clearCaches).toHaveBeenCalledTimes(1);
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });
});
