import { lazy, Suspense, useEffect, useRef } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PwaBanners } from './components/PwaBanners';
import { StorageErrorBanner } from './components/StorageErrorBanner';
import { ActionUndoBanner } from './components/ActionUndoBanner';
import { isTabRoute, useHashRoute } from './router';
import { usePwaUpdater } from './pwa/usePwaUpdater';
import { useAppStore } from './stores/useAppStore';

// 全量按路由代码分割，显著压缩首屏 JS 体积
const TodayPage = lazy(() => import('./pages/TodayPage').then((m) => ({ default: m.TodayPage })));
const PlansPage = lazy(() => import('./pages/PlansPage').then((m) => ({ default: m.PlansPage })));
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const SessionRunner = lazy(() =>
  import('./pages/SessionRunner').then((m) => ({ default: m.SessionRunner })),
);
const RehabRunner = lazy(() =>
  import('./pages/RehabRunner').then((m) => ({ default: m.RehabRunner })),
);
const SettlementPage = lazy(() =>
  import('./pages/SettlementPage').then((m) => ({ default: m.SettlementPage })),
);
const OnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal })),
);

const FOREGROUND_CHECK_INTERVAL_MS = 5 * 60 * 1000;

function PageLoader() {
  return (
    <div className="flex h-full min-h-[200px] items-center justify-center">
      <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2.5 text-xs font-bold text-[var(--text-secondary)]">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--accent)]" />
        <span>正在加载页面…</span>
      </div>
    </div>
  );
}

export function App() {
  const [route, navigate] = useHashRoute();
  const ready = useAppStore((s) => s.ready);
  const initError = useAppStore((s) => s.initError);
  const onboardingDone = useAppStore((s) => s.onboardingDone);
  const plansEditorDirty = useAppStore((s) => s.plansEditorDirty);
  const hasStorageError = useAppStore((s) => Boolean(s.storageError));
  const init = useAppStore((s) => s.init);
  const syncNow = useAppStore((s) => s.syncNow);

  const showTabChrome = isTabRoute(route);
  const isRunnerRoute =
    route === 'runner/workout' || route === 'runner/rehab' || route === 'runner/acute';

  const suspendBackgroundRef = useRef(false);
  suspendBackgroundRef.current = isRunnerRoute || plansEditorDirty;
  const deferredSyncRef = useRef(false);
  const deferredUpdateCheckRef = useRef(false);

  useEffect(() => {
    void init();
    usePwaUpdater.getState().init();
  }, [init]);

  // 退出训练页或结束计划编辑后，立即补发此前挂起的后台同步与静默更新检测
  useEffect(() => {
    if (isRunnerRoute || plansEditorDirty) return;
    if (deferredSyncRef.current) {
      deferredSyncRef.current = false;
      const s = useAppStore.getState();
      if (s.githubConfig?.enabled && !s.syncing) {
        void syncNow();
      }
    }
    if (deferredUpdateCheckRef.current) {
      deferredUpdateCheckRef.current = false;
      const pwa = usePwaUpdater.getState();
      if (Date.now() - pwa.lastCheckedAtMs > FOREGROUND_CHECK_INTERVAL_MS) {
        void pwa.checkForUpdates({ silent: true });
      }
    }
  }, [isRunnerRoute, plansEditorDirty, syncNow]);

  // 自动同步、静默版本检测与切后台/关闭前草稿强制落盘
  useEffect(() => {
    const maybeSilentUpdateCheck = () => {
      const pwa = usePwaUpdater.getState();
      if (Date.now() - pwa.lastCheckedAtMs <= FOREGROUND_CHECK_INTERVAL_MS) return;
      if (suspendBackgroundRef.current) {
        deferredUpdateCheckRef.current = true;
        return;
      }
      void pwa.checkForUpdates({ silent: true });
    };

    const onOnline = () => {
      const s = useAppStore.getState();
      if (s.githubConfig?.enabled && !s.syncing && s.syncFiles.some((f) => f.dirty)) {
        if (suspendBackgroundRef.current) {
          deferredSyncRef.current = true;
        } else {
          void syncNow();
        }
      }
      maybeSilentUpdateCheck();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void useAppStore.getState().flushPendingDraftWrites();
        return;
      }
      if (document.visibilityState !== 'visible') return;
      const s = useAppStore.getState();
      if (s.githubConfig?.enabled && !s.syncing) {
        const elapsed = Date.now() - s.lastSyncAtMs;
        if (elapsed > FOREGROUND_CHECK_INTERVAL_MS) {
          if (suspendBackgroundRef.current) {
            deferredSyncRef.current = true;
          } else {
            void syncNow();
          }
        }
      }
      maybeSilentUpdateCheck();
    };

    const onPageHide = () => {
      void useAppStore.getState().flushPendingDraftWrites();
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [syncNow]);

  return (
    <ErrorBoundary scope="app">
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--bg-page)] text-[var(--text-primary)]">
        <StorageErrorBanner />
        <main
          className={
            showTabChrome
              ? `${hasStorageError ? '' : 'pt-safe '}flex-1 overflow-y-auto overscroll-y-contain`
              : 'flex-1 overflow-hidden'
          }
        >
          {showTabChrome && <PwaBanners />}
          {initError ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="surface-card w-full max-w-sm space-y-4 rounded-3xl p-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--danger-soft)] text-[var(--danger)]">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-base font-black">本地存储初始化失败</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{initError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void init()}
                  className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] px-5 text-xs font-black text-[var(--accent-fg)]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>重试加载</span>
                </button>
              </div>
            </div>
          ) : !ready ? (
            <PageLoader />
          ) : (
            <ErrorBoundary scope="route" key={route}>
              <Suspense fallback={<PageLoader />}>
                {route === 'runner/workout' ? (
                  <SessionRunner />
                ) : route === 'runner/rehab' ? (
                  <RehabRunner />
                ) : route === 'runner/acute' ? (
                  <RehabRunner acute />
                ) : route === 'settlement' ? (
                  <SettlementPage />
                ) : route === 'today' ? (
                  <TodayPage />
                ) : route === 'plans' ? (
                  <PlansPage />
                ) : route === 'history' ? (
                  <HistoryPage />
                ) : (
                  <SettingsPage />
                )}
              </Suspense>
            </ErrorBoundary>
          )}
        </main>

        {showTabChrome && <BottomNav current={route} onChange={navigate} />}
        {showTabChrome && <ActionUndoBanner />}
        {ready && showTabChrome && !onboardingDone && (
          <Suspense fallback={null}>
            <OnboardingModal />
          </Suspense>
        )}
      </div>
    </ErrorBoundary>
  );
}

export default App;
