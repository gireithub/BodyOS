import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useAppStore } from '../stores/useAppStore';

function isNonStandaloneIosSafari(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export function PwaBanners() {
  const activeSessions = useAppStore((s) => s.activeSessions);
  const [dismissedIosHint, setDismissedIosHint] = useState(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  const hasActiveDraft = activeSessions.length > 0;
  const showIosBanner = !dismissedIosHint && isNonStandaloneIosSafari();

  if (!showIosBanner && !needRefresh) return null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-2 px-4 pt-2">
      {showIosBanner && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          <span>建议点击分享 →「添加到主屏幕」，获得全屏常亮并防 Safari 7 天清理本地数据。</span>
          <button
            type="button"
            onClick={() => setDismissedIosHint(true)}
            className="shrink-0 rounded-lg px-2 py-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            知道了
          </button>
        </div>
      )}

      {needRefresh && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-3 py-2 text-xs">
          <span>
            {hasActiveDraft
              ? '发现新版本（当前有未完成训练草稿，结束后再更新）'
              : '发现新版本可用，点击立即更新'}
          </span>
          <div className="flex shrink-0 gap-1.5">
            {!hasActiveDraft && (
              <button
                type="button"
                onClick={() => void updateServiceWorker(true)}
                className="rounded-lg bg-[var(--accent)] px-2.5 py-1 font-semibold text-[var(--accent-fg)]"
              >
                更新
              </button>
            )}
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              className="rounded-lg px-2 py-1 text-[var(--text-secondary)]"
            >
              稍后
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
