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
import { useAppStore } from './stores/useAppStore';

export function App() {
  const [route, navigate] = useHashRoute();
  const { ready, init, syncNow } = useAppStore();

  useEffect(() => {
    void init();
  }, [init]);

  // 自动同步触发器：online 且有 dirty 文件；切回前台距上次同步 > 5 分钟
  useEffect(() => {
    const onOnline = () => {
      const s = useAppStore.getState();
      if (s.githubConfig?.enabled && s.syncFiles.some((f) => f.dirty)) {
        void syncNow();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const s = useAppStore.getState();
      if (!s.githubConfig?.enabled) return;
      const elapsed = Date.now() - s.lastSyncAtMs;
      if (elapsed > 5 * 60 * 1000) {
        void syncNow();
      }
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
