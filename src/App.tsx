import { useEffect } from 'react';
import { BottomNav } from './components/BottomNav';
import { OnboardingModal } from './components/OnboardingModal';
import { PwaBanners } from './components/PwaBanners';
import { HistoryPage } from './pages/HistoryPage';
import { PlansPage } from './pages/PlansPage';
import { RehabRunner } from './pages/RehabRunner';
import { SessionRunner } from './pages/SessionRunner';
import { SettingsPage } from './pages/SettingsPage';
import { SettlementPage } from './pages/SettlementPage';
import { TodayPage } from './pages/TodayPage';
import { isTabRoute, useHashRoute } from './router';
import { usePwaUpdater } from './pwa/usePwaUpdater';
import { useAppStore } from './stores/useAppStore';

const FOREGROUND_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export function App() {
  const [route, navigate] = useHashRoute();
  const { ready, init, syncNow } = useAppStore();

  useEffect(() => {
    void init();
    usePwaUpdater.getState().init();
  }, [init]);

  // 自动同步与静默版本检测：online 或切回前台距上次检查 > 5 分钟
  useEffect(() => {
    const maybeSilentUpdateCheck = () => {
      const pwa = usePwaUpdater.getState();
      if (Date.now() - pwa.lastCheckedAtMs > FOREGROUND_CHECK_INTERVAL_MS) {
        void pwa.checkForUpdates({ silent: true });
      }
    };
    const onOnline = () => {
      const s = useAppStore.getState();
      if (s.githubConfig?.enabled && s.syncFiles.some((f) => f.dirty)) {
        void syncNow();
      }
      maybeSilentUpdateCheck();
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const s = useAppStore.getState();
      if (s.githubConfig?.enabled) {
        const elapsed = Date.now() - s.lastSyncAtMs;
        if (elapsed > FOREGROUND_CHECK_INTERVAL_MS) {
          void syncNow();
        }
      }
      maybeSilentUpdateCheck();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [syncNow]);

  const showTabChrome = isTabRoute(route);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--bg-page)] text-[var(--text-primary)]">
      <div
        aria-hidden="true"
        className="status-bar-frost pointer-events-none absolute inset-x-0 top-0 z-40"
      />
      <main
        className={
          showTabChrome
            ? 'pt-safe flex-1 overflow-y-auto overscroll-y-contain'
            : 'flex-1 overflow-hidden'
        }
      >
        {showTabChrome && <PwaBanners />}
        {!ready ? (
          <div className="flex h-full items-center justify-center text-sm text-[var(--text-secondary)]">
            正在加载本地数据…
          </div>
        ) : route === 'runner/workout' ? (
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
      </main>
      {showTabChrome && <BottomNav current={route} onChange={navigate} />}
      {ready && showTabChrome && <OnboardingModal />}
    </div>
  );
}

export default App;
