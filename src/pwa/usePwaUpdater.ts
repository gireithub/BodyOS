import { create } from 'zustand';
import { resetAppShellForUpdate } from '../storage/cacheStorage';
import {
  fetchRemoteVersionManifestResult,
  getCurrentAppVersion,
  isRemoteVersionNewer,
  type AppVersionManifest,
} from './version';

export type PwaUpdateStatus = 'idle' | 'up-to-date' | 'available' | 'offline' | 'error';

export interface PwaCheckResult {
  status: PwaUpdateStatus;
  remoteVersion: AppVersionManifest | null;
  message?: string;
}

interface SwWorkerLike {
  state: string;
  postMessage: (msg: unknown) => void;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface SwRegistrationLike {
  waiting?: SwWorkerLike | null;
  installing?: SwWorkerLike | null;
  update?: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface SwContainerLike {
  controller?: unknown;
  getRegistration?: () => Promise<SwRegistrationLike | undefined>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface PwaUpdaterDeps {
  fetchImpl: typeof fetch;
  getRegistration: () => Promise<SwRegistrationLike | undefined>;
  getSwContainer: () => SwContainerLike | undefined;
  clearCaches: () => Promise<number>;
  reloadPage: () => void;
  isOnline: () => boolean;
  swInstallWaitMs: number;
  swFallbackTimeoutMs: number;
}

function createDefaultDeps(): PwaUpdaterDeps {
  return {
    fetchImpl: (...args) => fetch(...args),
    getRegistration: async () => {
      if (swRegistration) return swRegistration;
      if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
      try {
        return (await navigator.serviceWorker.getRegistration()) as SwRegistrationLike | undefined;
      } catch {
        return undefined;
      }
    },
    getSwContainer: () =>
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? (navigator.serviceWorker as unknown as SwContainerLike)
        : undefined,
    clearCaches: resetAppShellForUpdate,
    reloadPage: () => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    },
    isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
    swInstallWaitMs: 4000,
    swFallbackTimeoutMs: 3500,
  };
}

let deps: PwaUpdaterDeps = createDefaultDeps();
let initialized = false;
let swRegistration: SwRegistrationLike | null = null;
let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null;

function waitForInstallingWorker(
  worker: SwWorkerLike,
  timeoutMs: number,
): Promise<void> {
  if (worker.state === 'installed' || worker.state === 'activated' || worker.state === 'redundant') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.removeEventListener?.('statechange', onStateChange);
      resolve();
    };
    const onStateChange = () => {
      if (
        worker.state === 'installed' ||
        worker.state === 'activated' ||
        worker.state === 'redundant'
      ) {
        done();
      }
    };
    const timer = setTimeout(done, timeoutMs);
    worker.addEventListener('statechange', onStateChange);
  });
}

function attachRegistrationListeners(reg: SwRegistrationLike): void {
  const markWaiting = () => {
    const state = usePwaUpdater.getState();
    const updateKey = state.remoteVersion?.buildId || 'sw-waiting';
    usePwaUpdater.setState({
      swWaiting: true,
      updateAvailable: true,
      status: 'available',
      bannerDismissed: state.dismissedKey === updateKey ? state.bannerDismissed : false,
      lastMessage: null,
    });
  };

  if (reg.waiting) {
    markWaiting();
  }

  reg.addEventListener?.('updatefound', () => {
    const installing = reg.installing;
    if (!installing) return;
    installing.addEventListener('statechange', () => {
      const container = deps.getSwContainer();
      if (installing.state === 'installed' && container?.controller) {
        markWaiting();
      }
    });
  });
}

export interface PwaUpdaterState {
  currentVersion: AppVersionManifest;
  remoteVersion: AppVersionManifest | null;
  swWaiting: boolean;
  updateAvailable: boolean;
  bannerDismissed: boolean;
  dismissedKey: string | null;
  checking: boolean;
  updating: boolean;
  status: PwaUpdateStatus;
  lastCheckedAtMs: number;
  lastMessage: string | null;

  init: () => void;
  checkForUpdates: (opts?: { silent?: boolean }) => Promise<PwaCheckResult>;
  applyUpdate: () => Promise<boolean>;
  dismissBanner: () => void;
}

let checkInFlight: Promise<PwaCheckResult> | null = null;

export const usePwaUpdater = create<PwaUpdaterState>((set, get) => ({
  currentVersion: getCurrentAppVersion(),
  remoteVersion: null,
  swWaiting: false,
  updateAvailable: false,
  bannerDismissed: false,
  dismissedKey: null,
  checking: false,
  updating: false,
  status: 'idle',
  lastCheckedAtMs: 0,
  lastMessage: null,

  init: () => {
    if (initialized) return;
    initialized = true;
    if (typeof window === 'undefined') return;

    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        updateSwFn = registerSW({
          immediate: true,
          onNeedRefresh() {
            const state = get();
            const updateKey = state.remoteVersion?.buildId || 'sw-waiting';
            set({
              swWaiting: true,
              updateAvailable: true,
              status: 'available',
              bannerDismissed: state.dismissedKey === updateKey ? state.bannerDismissed : false,
              lastMessage: null,
            });
          },
          onRegisteredSW(_swUrl, registration) {
            if (registration) {
              swRegistration = registration as unknown as SwRegistrationLike;
              attachRegistrationListeners(swRegistration);
            }
            void get().checkForUpdates({ silent: true });
          },
          onRegisterError() {
            void get().checkForUpdates({ silent: true });
          },
        });
      })
      .catch(() => {
        // Fallback when virtual:pwa-register is unavailable (e.g., dev/test without SW)
        void get().checkForUpdates({ silent: true });
      });
  },

  checkForUpdates: async ({ silent = false } = {}) => {
    if (!deps.isOnline()) {
      const msg = '当前处于离线状态，联网后可检查更新';
      if (!silent) {
        set({ status: 'offline', lastMessage: msg });
      }
      return { status: 'offline', remoteVersion: get().remoteVersion, message: msg };
    }

    if (checkInFlight) {
      return checkInFlight;
    }

    set({ checking: true, lastCheckedAtMs: Date.now(), ...(!silent ? { lastMessage: null } : {}) });

    const run = (async (): Promise<PwaCheckResult> => {
      try {
        const [reg, manifestResult] = await Promise.all([
          (async () => {
            const registration = await deps.getRegistration();
            if (registration) {
              swRegistration = registration;
              try {
                await registration.update?.();
              } catch {
                // Ignore transient SW update fetch errors; version.json still checks availability
              }
              if (registration.installing) {
                await waitForInstallingWorker(registration.installing, deps.swInstallWaitMs);
              }
            }
            return registration;
          })(),
          fetchRemoteVersionManifestResult(deps.fetchImpl),
        ]);

        const currentVersion = get().currentVersion;
        const remoteVersion = manifestResult.ok ? manifestResult.manifest : null;
        const hasSwWaiting = Boolean(reg?.waiting) || get().swWaiting;
        const hasRemoteNewer = isRemoteVersionNewer(currentVersion, remoteVersion);
        const hasUpdate = hasSwWaiting || hasRemoteNewer;

        if (hasUpdate) {
          const effectiveRemote = remoteVersion ?? get().remoteVersion;
          const updateKey = effectiveRemote?.buildId || 'sw-waiting';
          const shouldKeepDismissed =
            silent && get().dismissedKey === updateKey && get().bannerDismissed;

          set({
            swWaiting: hasSwWaiting,
            remoteVersion: effectiveRemote,
            updateAvailable: true,
            status: 'available',
            bannerDismissed: shouldKeepDismissed,
            lastMessage: null,
          });
          return { status: 'available', remoteVersion: effectiveRemote };
        }

        // 远端版本清单拉取失败时，不得误报「已是最新」，也不得抹掉此前已发现的更新提示
        if (!manifestResult.ok) {
          if (get().updateAvailable) {
            return { status: 'available', remoteVersion: get().remoteVersion };
          }
          if (!silent) {
            set({ status: 'error', lastMessage: manifestResult.error });
          }
          return {
            status: 'error',
            remoteVersion: get().remoteVersion,
            message: manifestResult.error,
          };
        }

        set({
          swWaiting: false,
          remoteVersion,
          updateAvailable: false,
          status: 'up-to-date',
          bannerDismissed: false,
          dismissedKey: null,
          lastMessage: null,
        });
        return { status: 'up-to-date', remoteVersion };
      } catch (err) {
        const message = err instanceof Error ? err.message : '检查更新失败，请稍后重试';
        if (!silent && !get().updateAvailable) {
          set({ status: 'error', lastMessage: message });
        }
        return { status: 'error', remoteVersion: get().remoteVersion, message };
      } finally {
        checkInFlight = null;
        set({ checking: false });
      }
    })();

    checkInFlight = run;
    return run;
  },

  applyUpdate: async () => {
    if (get().updating) return false;
    if (!deps.isOnline()) {
      set({ status: 'offline', lastMessage: '当前处于离线状态，请联网后再更新' });
      return false;
    }

    set({ updating: true, lastMessage: null });

    let reloaded = false;
    const triggerReload = () => {
      if (reloaded) return;
      reloaded = true;
      deps.reloadPage();
    };

    const fallbackClearAndReload = async () => {
      if (reloaded) return;
      try {
        await deps.clearCaches();
      } finally {
        triggerReload();
      }
    };

    try {
      let reg = await deps.getRegistration();
      if (reg) {
        swRegistration = reg;
      }

      if (!reg?.waiting && !get().swWaiting && reg?.update) {
        try {
          await reg.update();
          if (reg.installing) {
            await waitForInstallingWorker(reg.installing, deps.swInstallWaitMs);
          }
          reg = (await deps.getRegistration()) ?? reg;
        } catch {
          // Proceed to fallback below if SW update fails
        }
      }

      const hasWaiting = Boolean(reg?.waiting) || (get().swWaiting && Boolean(updateSwFn));
      if (hasWaiting) {
        const container = deps.getSwContainer();
        let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

        const detachWaitingHooks = () => {
          if (fallbackTimer !== null) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          container?.removeEventListener?.('controllerchange', onControllerChange);
        };

        const onControllerChange = () => {
          detachWaitingHooks();
          triggerReload();
        };

        container?.addEventListener?.('controllerchange', onControllerChange);

        fallbackTimer = setTimeout(() => {
          detachWaitingHooks();
          void fallbackClearAndReload();
        }, deps.swFallbackTimeoutMs);

        try {
          if (updateSwFn) {
            await updateSwFn(false);
          } else {
            reg?.waiting?.postMessage({ type: 'SKIP_WAITING' });
          }
        } catch {
          detachWaitingHooks();
          await fallbackClearAndReload();
        }
        return true;
      }

      // No waiting SW ready (e.g. version.json detected newer version while SW is absent/stuck)
      await fallbackClearAndReload();
      return true;
    } catch {
      await fallbackClearAndReload();
      return true;
    }
  },

  dismissBanner: () => {
    const key = get().remoteVersion?.buildId || 'sw-waiting';
    set({ bannerDismissed: true, dismissedKey: key });
  },
}));

export function __setPwaUpdaterDepsForTest(
  overrides: Partial<PwaUpdaterDeps> & {
    updateSwFn?: ((reloadPage?: boolean) => Promise<void>) | null;
    currentVersion?: AppVersionManifest;
  },
): void {
  const { updateSwFn: customUpdateSwFn, currentVersion, ...rest } = overrides;
  deps = { ...deps, ...rest };
  if (customUpdateSwFn !== undefined) {
    updateSwFn = customUpdateSwFn;
  }
  if (currentVersion) {
    usePwaUpdater.setState({ currentVersion });
  }
}

export function __resetPwaUpdaterForTest(): void {
  deps = createDefaultDeps();
  initialized = false;
  swRegistration = null;
  updateSwFn = null;
  usePwaUpdater.setState({
    currentVersion: getCurrentAppVersion(),
    remoteVersion: null,
    swWaiting: false,
    updateAvailable: false,
    bannerDismissed: false,
    dismissedKey: null,
    checking: false,
    updating: false,
    status: 'idle',
    lastCheckedAtMs: 0,
    lastMessage: null,
  });
}
