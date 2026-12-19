/**
 * 检测当前是否运行在移动设备（iOS / iPadOS / Android）上。
 * iPadOS 桌面模式下 UA 为 Macintosh，需配合 maxTouchPoints > 1 识别。
 */
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
  return false;
}

/**
 * 复制文本到剪贴板：优先使用 Clipboard API，失败时降级到临时 textarea + execCommand。
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 降级处理
  }

  if (typeof document === 'undefined') return false;
  let textarea: HTMLTextAreaElement | null = null;
  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

/**
 * 安全读取剪贴板文本（若浏览器不支持或权限被拒，静默返回 null）。
 */
export async function readTextFromClipboard(): Promise<string | null> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
    return null;
  }
  try {
    const text = await navigator.clipboard.readText();
    return text.trim() ? text : null;
  } catch {
    return null;
  }
}

/**
 * 在 iOS standalone PWA / 移动浏览器中安全拉起自定义 URL Scheme（如 xhsdiscover://）。
 * 注意：绝不使用 window.open(..., '_blank')，避免 iOS PWA 弹出无效地址空白页。
 * 若在 timeoutMs 内页面未进入后台，则回调 onFallback 展示网页/口令兜底提示。
 */
export function launchExternalAppScheme(
  schemeUrl: string,
  onFallback: () => void,
  timeoutMs = 1200,
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let finished = false;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (finished) return;
    finished = true;
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('pagehide', cleanup);
  };

  const handleVisibility = () => {
    if (document.hidden || document.visibilityState === 'hidden') {
      cleanup();
    }
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('pagehide', cleanup);

  timerId = setTimeout(() => {
    if (finished) return;
    cleanup();
    if (!document.hidden) {
      onFallback();
    }
  }, timeoutMs);

  window.location.href = schemeUrl;

  return cleanup;
}
