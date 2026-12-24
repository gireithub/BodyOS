import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePwaUpdater } from '../../pwa/usePwaUpdater';
import { formatVersionLabel } from '../../pwa/version';
import {
  clearExerciseImageCache,
  clearOfflineResourceCaches,
  getOfflineCacheBreakdown,
} from '../../storage/cacheStorage';
import { db } from '../../storage/db';
import { useAppStore } from '../../stores/useAppStore';
import { toLocalDate } from '../../sync/clock';

export type DangerConfirmAction =
  | null
  | 'rebuild_cache'
  | 'reset_local'
  | 'force_push'
  | 'force_pull'
  | 'clear_github';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface MaintenanceDrawerSectionsProps {
  showRetryPersistButton: boolean;
  confirmAction: DangerConfirmAction;
  onConfirmActionChange: (next: DangerConfirmAction) => void;
  onShowToast: (msg: string) => void;
}

export function MaintenanceDrawerSections({
  showRetryPersistButton,
  confirmAction,
  onConfirmActionChange,
  onShowToast,
}: MaintenanceDrawerSectionsProps) {
  const deviceId = useAppStore((s) => s.deviceId);
  const reloadData = useAppStore((s) => s.reloadData);
  const scheduleDebouncedSync = useAppStore((s) => s.scheduleDebouncedSync);
  const retryStoragePersistence = useAppStore((s) => s.retryStoragePersistence);
  const resetLocalData = useAppStore((s) => s.resetLocalData);
  const forcePushRemote = useAppStore((s) => s.forcePushRemote);
  const forcePullRemote = useAppStore((s) => s.forcePullRemote);
  const clearGitHubConfig = useAppStore((s) => s.clearGitHubConfig);

  const currentVersion = usePwaUpdater((s) => s.currentVersion);
  const remoteVersion = usePwaUpdater((s) => s.remoteVersion);
  const updateAvailable = usePwaUpdater((s) => s.updateAvailable);
  const checkingUpdate = usePwaUpdater((s) => s.checking);
  const applyingUpdate = usePwaUpdater((s) => s.updating);
  const updateStatus = usePwaUpdater((s) => s.status);
  const lastCheckedAtMs = usePwaUpdater((s) => s.lastCheckedAtMs);
  const updateMessage = usePwaUpdater((s) => s.lastMessage);
  const checkForUpdates = usePwaUpdater((s) => s.checkForUpdates);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [retryingPersist, setRetryingPersist] = useState(false);
  const [clearingImageCache, setClearingImageCache] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [storageDiag, setStorageDiag] = useState<{
    personalBytes?: number;
    exerciseImageBytes?: number;
    exerciseImageEntries?: number;
    appShellBytes?: number;
    appShellEntries?: number;
    cacheSupported?: boolean;
  }>({});

  const refreshStorageDiag = useCallback(async () => {
    setDiagLoading(true);
    try {
      const [{ exportFullBackup }, cacheBreakdown] = await Promise.all([
        import('../../sync/backup'),
        getOfflineCacheBreakdown(),
      ]);
      const backupJson = await exportFullBackup(db);
      const personalBytes = new TextEncoder().encode(backupJson).length;
      setStorageDiag({
        personalBytes,
        exerciseImageBytes: cacheBreakdown.exerciseImages.bytes,
        exerciseImageEntries: cacheBreakdown.exerciseImages.entries,
        appShellBytes: cacheBreakdown.appShell.bytes,
        appShellEntries: cacheBreakdown.appShell.entries,
        cacheSupported: cacheBreakdown.supported,
      });
    } finally {
      setDiagLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStorageDiag();
  }, [refreshStorageDiag]);

  const handleExportBackup = async () => {
    const { exportFullBackup } = await import('../../sync/backup');
    const json = await exportFullBackup(db);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bodyos-backup-${toLocalDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast('已导出全量 JSON 备份（不含 PAT）');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { importBackupMerge } = await import('../../sync/backup');
      const { monthsMerged } = await importBackupMerge(db, text);
      await reloadData();
      scheduleDebouncedSync();
      onShowToast(`导入合并成功（含 ${monthsMerged} 个月份日志）`);
    } catch (err) {
      onShowToast(err instanceof Error ? `导入失败：${err.message}` : '导入失败');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <>
      {/* 分区 2：本地 JSON 全量备份 */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
        <h3 className="flex items-center gap-1.5 text-sm font-extrabold">
          <Download className="h-4 w-4 text-[var(--timer)]" />
          <span>本地 JSON 全量备份</span>
        </h3>
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          导出文件包含全部训练日志、康复记录与计划配置（严格不含 PAT 或本机隐私）；导入采用 CRDT 自动合并，不会覆盖更新的本地记录。
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="tap-scale inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>导出全量 JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="tap-scale inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>导入 JSON（合并）</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
        </div>
      </div>

      {/* 分区 3：版本更新与本地存储诊断 */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold">版本更新与存储诊断</h3>
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            {formatVersionLabel(currentVersion)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-card)] p-2.5">
          <span className="text-[var(--text-secondary)]">
            {updateAvailable
              ? `新版本 v${remoteVersion?.version ?? ''} 可用`
              : updateStatus === 'up-to-date'
                ? `已是最新${lastCheckedAtMs ? `（${new Date(lastCheckedAtMs).toTimeString().slice(0, 5)}）` : ''}`
                : updateMessage || '联网可检查新版本'}
          </span>
          <button
            type="button"
            disabled={checkingUpdate || applyingUpdate}
            onClick={async () => {
              const res = await checkForUpdates({ silent: false });
              if (res.status === 'available') onShowToast('发现新版本，请点击顶部立即更新');
              else if (res.status === 'up-to-date') onShowToast('当前已是最新版本');
              else onShowToast(res.message ?? '检查更新失败');
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 font-bold"
          >
            <RefreshCw className={`h-3 w-3 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>检查更新</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-card)] p-2.5">
          <span className="text-[var(--text-secondary)]">本机 deviceId</span>
          <div className="flex items-center gap-1.5">
            <code className="font-mono text-[11px]">{deviceId || '—'}</code>
            {deviceId && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(deviceId);
                    onShowToast('已复制 deviceId');
                  } catch {
                    onShowToast('复制失败');
                  }
                }}
                className="rounded-lg border border-[var(--border-subtle)] p-1 text-[var(--text-secondary)]"
                aria-label="复制 deviceId"
              >
                <Copy className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <dl className="space-y-1.5 rounded-xl bg-[var(--bg-card)] p-3">
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">个人数据（IndexedDB）</dt>
            <dd className="font-mono font-bold">
              {diagLoading && storageDiag.personalBytes === undefined
                ? '计算中…'
                : storageDiag.personalBytes !== undefined
                  ? `约 ${formatBytes(storageDiag.personalBytes)}`
                  : '—'}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">动作图库缓存</dt>
            <dd className="font-mono font-bold">
              {storageDiag.exerciseImageBytes !== undefined
                ? `${formatBytes(storageDiag.exerciseImageBytes)}（${storageDiag.exerciseImageEntries ?? 0} 张）`
                : '—'}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">应用离线壳（PWA）</dt>
            <dd className="font-mono font-bold">
              {storageDiag.appShellBytes !== undefined
                ? `${formatBytes(storageDiag.appShellBytes)}（${storageDiag.appShellEntries ?? 0} 项）`
                : '—'}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={clearingImageCache || (storageDiag.exerciseImageEntries ?? 0) === 0}
            onClick={async () => {
              setClearingImageCache(true);
              try {
                const { deletedEntries } = await clearExerciseImageCache();
                await refreshStorageDiag();
                onShowToast(`已清理 ${deletedEntries} 张图库缓存`);
              } finally {
                setClearingImageCache(false);
              }
            }}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-bold disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>清理图库缓存</span>
          </button>
          <button
            type="button"
            disabled={diagLoading}
            onClick={() => void refreshStorageDiag()}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-bold text-[var(--text-secondary)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${diagLoading ? 'animate-spin' : ''}`} />
            <span>刷新</span>
          </button>
          {showRetryPersistButton && (
            <button
              type="button"
              disabled={retryingPersist}
              onClick={async () => {
                setRetryingPersist(true);
                try {
                  const res = await retryStoragePersistence();
                  onShowToast(res.persisted ? '已授予持久化保护' : '系统未授予，建议开启云同步');
                } finally {
                  setRetryingPersist(false);
                }
              }}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-bold"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>申请持久化</span>
            </button>
          )}
        </div>
      </div>

      {/* 分区 4：故障修复与数据重置 */}
      <div className="space-y-3 rounded-2xl border border-[var(--danger)]/25 bg-[var(--bg-page)] p-4 text-xs">
        <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--danger)]">
          <AlertTriangle className="h-4 w-4" />
          <span>故障修复与数据重置</span>
        </h3>
        <p className="leading-relaxed text-[var(--text-secondary)]">
          重建离线缓存不会删除任何训练记录或 PAT；清空本地数据会将本机恢复为全新 Schema v4 默认起步状态（保留主题与云仓绑定）。
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onConfirmActionChange('rebuild_cache')}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 font-bold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>重建离线缓存并重载</span>
          </button>
          <button
            type="button"
            onClick={() => onConfirmActionChange('reset_local')}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 font-bold text-[var(--danger)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>清空本地数据重新初始化</span>
          </button>
        </div>

        {confirmAction && (
          <div className="space-y-2.5 rounded-2xl border border-[var(--danger)]/45 bg-[var(--danger-soft)] p-3">
            <p className="font-bold text-[var(--danger)]">
              {confirmAction === 'rebuild_cache'
                ? '确认清空离线壳与图库缓存并重新加载应用？'
                : confirmAction === 'reset_local'
                  ? '危险操作：确认清空本机所有训练日志与自定义计划并重新初始化？'
                  : confirmAction === 'force_pull'
                    ? '确认丢弃本地未同步修改，强制以 GitHub 远端数据覆盖本机？'
                    : confirmAction === 'clear_github'
                      ? '确认解绑本机 GitHub 私有仓库配置并清除本地保存的 PAT？（不会删除云端仓库文件）'
                      : '确认以本机当前数据强制覆盖 GitHub 远端文件？'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    if (confirmAction === 'rebuild_cache') {
                      await clearOfflineResourceCaches();
                      window.location.reload();
                    } else if (confirmAction === 'reset_local') {
                      await resetLocalData({ keepGithubConfig: true });
                      onShowToast('本地数据已清空并重新初始化');
                    } else if (confirmAction === 'force_pull') {
                      const res = await forcePullRemote();
                      onShowToast(
                        res.ok
                          ? `已拉取覆盖 ${res.pulledPaths.length} 个文件`
                          : (res.error ?? '拉取失败'),
                      );
                    } else if (confirmAction === 'force_push') {
                      const res = await forcePushRemote();
                      onShowToast(
                        res.ok
                          ? `已推送覆盖 ${res.pushedPaths.length} 个文件`
                          : (res.error ?? '推送失败'),
                      );
                    } else if (confirmAction === 'clear_github') {
                      await clearGitHubConfig();
                      onShowToast('已解绑本机 GitHub 同步配置');
                    }
                  } finally {
                    setBusyAction(false);
                    onConfirmActionChange(null);
                  }
                }}
                className="rounded-xl bg-[var(--danger)] px-3.5 py-1.5 font-black text-white disabled:opacity-50"
              >
                {busyAction ? '执行中…' : '确认执行'}
              </button>
              <button
                type="button"
                onClick={() => onConfirmActionChange(null)}
                className="rounded-xl bg-[var(--bg-card)] px-3.5 py-1.5 font-bold text-[var(--text-primary)]"
              >
                取消
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
