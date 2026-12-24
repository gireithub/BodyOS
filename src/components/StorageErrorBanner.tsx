import { useState } from 'react';
import { AlertTriangle, Download, X } from 'lucide-react';
import { db } from '../storage/db';
import { useAppStore } from '../stores/useAppStore';
import { toLocalDate } from '../sync/clock';

/**
 * 本地持久化异常告警条：
 * - 当 IndexedDB 出现配额不足（QuotaExceededError）、隐私模式限制或连接断开时显式提示，绝不静默吞错
 * - 同时在 Tab 页与 Runner 训练页顶部可见，并支持一键应急导出备份 JSON
 */
export function StorageErrorBanner() {
  const storageError = useAppStore((s) => s.storageError);
  const clearStorageError = useAppStore((s) => s.clearStorageError);
  const [exporting, setExporting] = useState(false);

  if (!storageError) return null;

  const handleEmergencyExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { exportFullBackup } = await import('../sync/backup');
      const json = await exportFullBackup(db);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bodyos-emergency-${toLocalDate()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('[BodyOS emergency export failed]', err);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="alert"
      className="z-40 shrink-0 border-b border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 pt-[calc(env(safe-area-inset-top,0px)+0.625rem)] pb-2.5 text-xs text-[var(--danger)]"
    >
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="truncate">{storageError}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleEmergencyExport()}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--danger)] px-2.5 py-1 font-bold text-white disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exporting ? '导出中…' : '应急导出'}</span>
          </button>
          <button
            type="button"
            aria-label="关闭存储告警"
            onClick={clearStorageError}
            className="rounded-xl p-1 text-[var(--danger)]/80 hover:text-[var(--danger)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
