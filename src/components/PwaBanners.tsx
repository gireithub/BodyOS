import { useMemo, useState } from 'react';
import { usePwaUpdater } from '../pwa/usePwaUpdater';
import { useAppStore } from '../stores/useAppStore';

const IOS_HINT_DISMISSED_KEY = 'bodyos:dismissedIosInstallHint';

function readDismissedIosHint(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(IOS_HINT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function persistDismissedIosHint(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(IOS_HINT_DISMISSED_KEY, '1');
    }
  } catch {
    // Ignore storage errors
  }
}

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
  const updateAvailable = usePwaUpdater((s) => s.updateAvailable);
  const remoteVersion = usePwaUpdater((s) => s.remoteVersion);
  const updating = usePwaUpdater((s) => s.updating);
  const bannerDismissed = usePwaUpdater((s) => s.bannerDismissed);
  const applyUpdate = usePwaUpdater((s) => s.applyUpdate);
  const dismissBanner = usePwaUpdater((s) => s.dismissBanner);
  const [dismissedIosHint, setDismissedIosHint] = useState<boolean>(() => readDismissedIosHint());

  const nonStandaloneIos = useMemo(() => isNonStandaloneIosSafari(), []);
  const hasActiveDraft = activeSessions.length > 0;
  const showIosBanner = !dismissedIosHint && nonStandaloneIos;
  const showUpdateBanner = updateAvailable && !bannerDismissed;

  if (!showIosBanner && !showUpdateBanner) return null;

  const versionTag = remoteVersion?.version ? ` v${remoteVersion.version}` : '';

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 pt-2">
      {showIosBanner && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--rehab)]/35 bg-[var(--rehab-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--rehab)]">
          <span>建议点击分享 →「添加到主屏幕」，获得全屏常亮并防 Safari 7 天清理本地数据。</span>
          <button
            type="button"
            onClick={() => {
              persistDismissedIosHint();
              setDismissedIosHint(true);
            }}
            className="shrink-0 rounded-xl px-2.5 py-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            知道了
          </button>
        </div>
      )}

      {showUpdateBanner && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs font-semibold">
          <span>
            {hasActiveDraft
              ? `发现新版本${versionTag}（进行中草稿已本地保存，更新后可继续）`
              : `发现新版本${versionTag}可用，点击立即更新`}
          </span>
          <div className="flex shrink-0 gap-1.5">
            <button
              type="button"
              disabled={updating}
              onClick={() => void applyUpdate()}
              className="rounded-xl bg-[var(--accent)] px-3 py-1 font-black text-[var(--accent-fg)] disabled:opacity-60"
            >
              {updating ? '更新中…' : '更新'}
            </button>
            <button
              type="button"
              disabled={updating}
              onClick={dismissBanner}
              className="rounded-xl px-2.5 py-1 text-[var(--text-secondary)] disabled:opacity-50"
            >
              稍后
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
