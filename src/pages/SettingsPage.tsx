import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  HardDrive,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  Volume2,
  Wrench,
} from 'lucide-react';
import { DEFAULT_DUMBBELL_STEPS_KG } from '../catalog/defaultPlans';
import { usePwaUpdater } from '../pwa/usePwaUpdater';
import { formatVersionLabel } from '../pwa/version';
import {
  clearOfflineResourceCaches,
  db,
  getOfflineCacheEntryCount,
  getStorageEstimate,
} from '../storage/db';
import { useAppStore } from '../stores/useAppStore';
import { exportFullBackup, importBackupMerge } from '../sync/backup';
import { toLocalDate } from '../sync/clock';

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsPage() {
  const {
    theme,
    setTheme,
    soundEnabled,
    setSoundEnabled,
    setMetronomeDefault,
    deviceId,
    storagePersisted,
    storageSupported,
    state,
    githubConfig,
    syncFiles,
    syncing,
    syncStatus,
    syncError,
    saveGitHubConfig,
    syncNow,
    initRemoteRepo,
    updateEquipment,
    reloadData,
    retryStoragePersistence,
  } = useAppStore();

  const {
    currentVersion,
    remoteVersion,
    updateAvailable,
    checking: checkingUpdate,
    updating: applyingUpdate,
    status: updateStatus,
    lastCheckedAtMs,
    lastMessage: updateMessage,
    checkForUpdates,
    applyUpdate,
  } = usePwaUpdater();

  const [toast, setToast] = useState('');
  const [diagOpen, setDiagOpen] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [retryingPersist, setRetryingPersist] = useState(false);
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [storageDiag, setStorageDiag] = useState<{
    totalBytes?: number;
    personalBytes?: number;
    offlineCacheBytes?: number;
    cacheEntries?: number;
  }>({});

  // GitHub 表单状态
  const [owner, setOwner] = useState(githubConfig?.owner ?? 'gireithub');
  const [repo, setRepo] = useState(githubConfig?.repo ?? 'bodyos-data');
  const [branch, setBranch] = useState(githubConfig?.branch ?? 'main');
  const [token, setToken] = useState(githubConfig?.token ?? '');
  const [syncEnabled, setSyncEnabled] = useState(githubConfig?.enabled ?? true);

  // 器械表单状态
  const [stepsInput, setStepsInput] = useState(
    (state?.equipment.dumbbellStepsKg ?? DEFAULT_DUMBBELL_STEPS_KG).join(', '),
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshStorageDiag = useCallback(async () => {
    setDiagLoading(true);
    try {
      const [est, backupJson, cacheEntries] = await Promise.all([
        getStorageEstimate(),
        exportFullBackup(db),
        getOfflineCacheEntryCount(),
      ]);
      const personalBytes = new TextEncoder().encode(backupJson).length;
      const totalBytes = est.usageBytes;
      const offlineCacheBytes =
        totalBytes !== undefined ? Math.max(0, totalBytes - personalBytes) : undefined;
      setStorageDiag({
        totalBytes,
        personalBytes,
        offlineCacheBytes,
        cacheEntries,
      });
    } finally {
      setDiagLoading(false);
    }
  }, []);

  useEffect(() => {
    if (diagOpen) {
      void refreshStorageDiag();
    }
  }, [diagOpen, refreshStorageDiag]);

  useEffect(() => {
    if (githubConfig) {
      setOwner(githubConfig.owner);
      setRepo(githubConfig.repo);
      setBranch(githubConfig.branch);
      setToken(githubConfig.token);
      setSyncEnabled(githubConfig.enabled);
    }
  }, [githubConfig]);

  useEffect(() => {
    if (state?.equipment.dumbbellStepsKg) {
      setStepsInput(state.equipment.dumbbellStepsKg.join(', '));
    }
  }, [state?.equipment.updatedAt]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2500);
  };

  const handleSaveGithub = async () => {
    if (!owner.trim() || !repo.trim() || !token.trim()) {
      showToast('请填写完整的 owner、repo 与 Fine-grained PAT');
      return;
    }
    await saveGitHubConfig({
      owner: owner.trim(),
      repo: repo.trim(),
      branch: branch.trim() || 'main',
      token: token.trim(),
      enabled: syncEnabled,
    });
    showToast('已保存私有仓配置（仅存本机）');
  };

  const handleExportBackup = async () => {
    const json = await exportFullBackup(db);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bodyos-backup-${toLocalDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出全量 JSON 备份（不含 PAT）');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { monthsMerged } = await importBackupMerge(db, text);
      await reloadData();
      showToast(`导入合并成功（含 ${monthsMerged} 个月份日志）`);
    } catch (err) {
      showToast(err instanceof Error ? `导入失败：${err.message}` : '导入失败');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveSteps = async () => {
    if (!state) return;
    const parsed = Array.from(
      new Set(
        stepsInput
          .split(/[,，\s]+/)
          .map((s) => Number.parseFloat(s.trim()))
          .filter((n) => Number.isFinite(n) && n > 0),
      ),
    ).sort((a, b) => a - b);
    if (parsed.length === 0) {
      showToast('请输入有效的哑铃重量档位');
      return;
    }
    await updateEquipment({
      ...state.equipment,
      dumbbellStepsKg: parsed,
    });
    showToast('哑铃档位已更新');
  };

  const metronomeDefault = state?.syncedPrefs.metronomeDefault ?? false;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-4">
      <header className="flex items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">设置</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            离线优先 · GitHub 私有仓 CRDT 多端同步
          </p>
        </div>
        {toast && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/15 px-3 py-1 text-xs font-bold text-[var(--accent)]">
            <Check className="h-3.5 w-3.5" />
            {toast}
          </span>
        )}
      </header>

      {/* GitHub 私有数据仓同步 */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <h2 className="font-bold">GitHub 私有数据仓同步</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                PAT 仅存本机 IndexedDB，建议仅授权单一私有仓 Contents: Read & Write
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSyncEnabled((v) => !v)}
            className={`rounded-xl px-2.5 py-1 text-xs font-bold ${
              syncEnabled
                ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {syncEnabled ? '已启用' : '已暂停'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
          <input
            type="text"
            placeholder="GitHub 用户名 (gireithub)"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
          <input
            type="text"
            placeholder="私有仓名 (bodyos-data)"
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
          <input
            type="text"
            placeholder="分支 (main)"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
        </div>

        <input
          type="password"
          placeholder="Fine-grained PAT (github_pat_...)"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
        />

        {syncError && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {syncError}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSaveGithub()}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3.5 py-2 text-xs font-bold"
          >
            保存配置
          </button>
          <button
            type="button"
            disabled={syncing || !githubConfig}
            onClick={async () => {
              const res = await syncNow();
              if (res.ok) {
                showToast(
                  `同步完成（拉取 ${res.pulledPaths.length} / 推送 ${res.pushedPaths.length}）`,
                );
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-extrabold text-[var(--accent-fg)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? '同步中…' : '立即同步'}</span>
          </button>
          {(syncStatus === 'empty_repo' || syncFiles.length === 0) && githubConfig && (
            <button
              type="button"
              disabled={syncing}
              onClick={async () => {
                const res = await initRemoteRepo();
                if (res.ok) showToast(`仓库初始化完成（写入 ${res.pushedPaths.length} 个文件）`);
              }}
              className="rounded-xl border border-[var(--accent)]/50 px-3.5 py-2 text-xs font-bold text-[var(--accent)]"
            >
              一键初始化空仓库
            </button>
          )}
        </div>

        {syncFiles.length > 0 && (
          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="mb-1.5 text-[11px] font-bold text-[var(--text-secondary)]">
              文件同步状态
            </div>
            <ul className="space-y-1 font-mono text-[11px]">
              {syncFiles.map((f) => (
                <li
                  key={f.path}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-page)] px-2.5 py-1.5"
                >
                  <span className="truncate">{f.path}</span>
                  <span className="shrink-0 text-[var(--text-secondary)]">
                    {f.dirty ? (
                      <span className="font-bold text-amber-300">待同步</span>
                    ) : (
                      <span className="text-[var(--accent)]">已同步</span>
                    )}
                    {f.sha ? ` · ${f.sha.slice(0, 7)}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 本地全量 JSON 备份 */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <h2 className="font-bold">本地 JSON 全量备份（CRDT 合并导入）</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          导出文件不含 PAT 或本机设置；导入走 CRDT 合并，不会覆盖更新的本地记录。
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-card-elevated)] px-3.5 py-2 text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>导出全量 JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--text-secondary)]"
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
      </section>

      {/* 主题、提示音与节拍器 */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {theme === 'dark' ? (
              <Moon className="h-5 w-5 text-[var(--accent)]" />
            ) : (
              <Sun className="h-5 w-5 text-[var(--accent)]" />
            )}
            <div>
              <h2 className="font-bold">界面主题</h2>
              <p className="text-xs text-[var(--text-secondary)]">默认深色高对比运动风</p>
            </div>
          </div>
          <div className="flex rounded-xl border border-[var(--border-subtle)] p-1 text-xs">
            <button
              type="button"
              onClick={() => void setTheme('dark')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                theme === 'dark'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              深色
            </button>
            <button
              type="button"
              onClick={() => void setTheme('light')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                theme === 'light'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              浅色
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <h2 className="font-bold">计时提示音</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                打勾、组休结束与换边提示音（仅本机）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void setSoundEnabled(!soundEnabled)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
              soundEnabled
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {soundEnabled ? '已开启' : '已静音'}
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <h2 className="font-bold">节拍器默认开启</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                主训动作默认关闭，可随时在卡片内切换
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void setMetronomeDefault(!metronomeDefault)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
              metronomeDefault
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {metronomeDefault ? '默认开' : '默认关'}
          </button>
        </div>
      </section>

      {/* 器械编辑 */}
      {state && (
        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="font-bold">器械配置</h2>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={stepsInput}
              onChange={(e) => setStepsInput(e.target.value)}
              placeholder="7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11"
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() => void handleSaveSteps()}
              className="rounded-xl bg-[var(--bg-card-elevated)] px-3.5 py-2 text-xs font-bold"
            >
              保存档位
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            {(
              [
                { key: 'hasPullupBar', label: '单杠' },
                { key: 'hasPushupBars', label: '俯卧撑支架' },
                { key: 'hasResistanceBand', label: '弹力带' },
              ] as const
            ).map(({ key, label }) => {
              const on = state.equipment[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    void updateEquipment({
                      ...state.equipment,
                      [key]: !on,
                    })
                  }
                  className={`rounded-xl border py-2 font-bold ${
                    on
                      ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {label} {on ? '✓' : ''}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 本机存储与设备诊断（默认折叠） */}
      {(() => {
        const isStandalone = isRunningStandalone();
        const cloudProtected = Boolean(githubConfig?.enabled);

        const persistBadge = storagePersisted
          ? {
              label: '系统已授予持久化',
              tone: 'bg-[var(--accent)]/15 text-[var(--accent)]',
              note: '浏览器已开启持久化存储保护，不会因磁盘压力主动清理本机数据。',
            }
          : isStandalone && cloudProtected
            ? {
                label: '主屏运行 · 云同步兜底',
                tone: 'bg-[var(--accent)]/15 text-[var(--accent)]',
                note: 'iOS 常静默返回未授予，但主屏幕独立运行不受 Safari 7 天清理限制，且训练与康复数据已同步至 GitHub 私有仓，无需担心丢失。',
              }
            : cloudProtected
              ? {
                  label: '已由云同步兜底',
                  tone: 'bg-[var(--accent)]/15 text-[var(--accent)]',
                  note: '浏览器未授予本地持久化 API，但数据已同步至 GitHub 私有仓，换机或清缓存后可随时拉回。',
                }
              : isStandalone
                ? {
                    label: '主屏运行（未授予 API）',
                    tone: 'bg-amber-500/15 text-amber-300',
                    note: '已添加到主屏幕不受 7 天清理限制；建议在上方开启 GitHub 私有仓同步实现双保险。',
                  }
                : !storageSupported
                  ? {
                      label: '浏览器不支持',
                      tone: 'bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]',
                      note: '当前浏览器不支持持久化存储 API，建议开启 GitHub 私有仓同步保护数据。',
                    }
                  : {
                      label: '未授予（仅本机暂存）',
                      tone: 'bg-amber-500/15 text-amber-300',
                      note: '建议添加到主屏幕并开启 GitHub 私有仓同步，避免浏览器长期未访问后清理本机数据。',
                    };

        return (
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
            <button
              type="button"
              onClick={() => {
                setDiagOpen((v) => !v);
                setConfirmClearCache(false);
              }}
              aria-expanded={diagOpen}
              className="flex w-full items-center justify-between gap-2 p-4 text-left"
            >
              <div className="flex min-w-0 items-center gap-2">
                <HardDrive className="h-5 w-5 shrink-0 text-[var(--accent)]" />
                <span className="truncate font-bold">本地存储与设备诊断</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {updateAvailable && (
                  <span className="rounded-full bg-[var(--accent)]/15 px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent)]">
                    有新版本
                  </span>
                )}
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${persistBadge.tone}`}>
                  {persistBadge.label}
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[var(--text-secondary)] transition-transform ${
                    diagOpen ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {diagOpen && (
              <div className="space-y-3 border-t border-[var(--border-subtle)] px-4 pt-3 pb-4 text-xs">
                {/* 应用版本与手动更新 */}
                <div className="rounded-xl bg-[var(--bg-page)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">应用版本与更新</span>
                    <div className="flex items-center gap-1.5 font-mono text-[11px]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {formatVersionLabel(currentVersion)}
                      </span>
                      {updateAvailable && remoteVersion?.version && (
                        <span className="rounded-full bg-[var(--accent)]/15 px-2 py-0.5 font-bold text-[var(--accent)]">
                          → v{remoteVersion.version}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                    {updateAvailable
                      ? `发现新版本${remoteVersion?.version ? ` v${remoteVersion.version}` : ''}。进行中草稿与本地数据均已保存在 IndexedDB，更新重载不会丢失进度。`
                      : updateStatus === 'up-to-date'
                        ? `当前已是最新版本${
                            lastCheckedAtMs
                              ? `（${new Date(lastCheckedAtMs).toTimeString().slice(0, 5)} 检查）`
                              : ''
                          }。`
                        : updateStatus === 'offline'
                          ? '当前处于离线状态，联网后可检查更新。'
                          : updateStatus === 'error'
                            ? updateMessage || '检查更新失败，请稍后重试。'
                            : '联网状态下可手动检查是否有新版本部署上线。'}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {updateAvailable && (
                      <button
                        type="button"
                        disabled={applyingUpdate || checkingUpdate}
                        onClick={() => void applyUpdate()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 font-extrabold text-[var(--accent-fg)] disabled:opacity-60"
                      >
                        <ArrowUpCircle className="h-3.5 w-3.5" />
                        <span>
                          {applyingUpdate
                            ? '更新中…'
                            : `立即更新${remoteVersion?.version ? `（v${remoteVersion.version}）` : ''}`}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={checkingUpdate || applyingUpdate}
                      onClick={async () => {
                        const res = await checkForUpdates({ silent: false });
                        if (res.status === 'available') {
                          showToast(
                            `发现新版本${res.remoteVersion?.version ? ` v${res.remoteVersion.version}` : ''}，点击立即更新`,
                          );
                        } else if (res.status === 'up-to-date') {
                          showToast(`当前已是最新版本 v${currentVersion.version}`);
                        } else if (res.status === 'offline') {
                          showToast('当前处于离线状态，请联网后再检查');
                        } else {
                          showToast(res.message ?? '检查更新失败，请稍后重试');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 font-bold text-[var(--text-primary)] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                      <span>{checkingUpdate ? '检查中…' : '检查更新'}</span>
                    </button>
                  </div>
                </div>

                {/* 数据持久化保护说明 */}
                <div className="rounded-xl bg-[var(--bg-page)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">数据持久化保护</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${persistBadge.tone}`}>
                      {persistBadge.label}
                    </span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                    {persistBadge.note}
                  </p>
                </div>

                {/* 本机设备标识 */}
                <div className="rounded-xl bg-[var(--bg-page)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">本机 deviceId</span>
                    <div className="flex items-center gap-1.5">
                      <code className="font-mono text-[11px] text-[var(--text-primary)]">
                        {deviceId || '—'}
                      </code>
                      {deviceId && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(deviceId);
                              showToast('已复制 deviceId');
                            } catch {
                              showToast('复制失败，请手动长按复制');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Copy className="h-3 w-3" />
                          <span>复制</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    用于多端 CRDT 合并决胜与 Git 提交来源标注（仅本机随机生成）。
                  </p>
                </div>

                {/* 本地空间明细 */}
                <div className="rounded-xl bg-[var(--bg-page)] p-3">
                  <div className="mb-2 font-semibold text-[var(--text-primary)]">本地空间明细</div>
                  <dl className="space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--text-secondary)]">个人训练与配置数据（IndexedDB）</dt>
                      <dd className="font-mono font-semibold text-[var(--text-primary)]">
                        {diagLoading && storageDiag.personalBytes === undefined
                          ? '计算中…'
                          : storageDiag.personalBytes !== undefined
                            ? `约 ${formatBytes(storageDiag.personalBytes)}`
                            : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--text-secondary)]">离线动作图库与页面缓存（PWA）</dt>
                      <dd className="font-mono font-semibold text-[var(--text-primary)]">
                        {diagLoading && storageDiag.offlineCacheBytes === undefined
                          ? '计算中…'
                          : storageDiag.offlineCacheBytes !== undefined
                            ? `约 ${formatBytes(storageDiag.offlineCacheBytes)}${
                                storageDiag.cacheEntries !== undefined
                                  ? `（${storageDiag.cacheEntries} 项）`
                                  : ''
                              }`
                            : storageDiag.cacheEntries !== undefined
                              ? `${storageDiag.cacheEntries} 项缓存`
                              : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 border-t border-[var(--border-subtle)] pt-1.5">
                      <dt className="text-[var(--text-secondary)]">浏览器总占用估算</dt>
                      <dd className="font-mono font-bold text-[var(--text-primary)]">
                        {diagLoading && storageDiag.totalBytes === undefined
                          ? '计算中…'
                          : storageDiag.totalBytes !== undefined
                            ? formatBytes(storageDiag.totalBytes)
                            : '浏览器未提供'}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* 小工具按钮区 */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={retryingPersist || !storageSupported}
                    onClick={async () => {
                      setRetryingPersist(true);
                      try {
                        const res = await retryStoragePersistence();
                        if (res.persisted) {
                          showToast('已授予系统持久化存储保护');
                        } else {
                          showToast('系统仍未授予（iOS/Safari 常静默忽略，主屏与云同步已兜底）');
                        }
                      } finally {
                        setRetryingPersist(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 font-bold disabled:opacity-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>{retryingPersist ? '申请中…' : '重新申请持久化'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={diagLoading}
                    onClick={async () => {
                      await refreshStorageDiag();
                      showToast('已刷新存储统计');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-2 font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${diagLoading ? 'animate-spin' : ''}`} />
                    <span>刷新统计</span>
                  </button>

                  {!confirmClearCache ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                          showToast('当前处于离线状态，请联网后再清理离线缓存');
                          return;
                        }
                        setConfirmClearCache(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/35 px-3 py-2 font-bold text-red-300 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>清理离线资源缓存并重载</span>
                    </button>
                  ) : (
                    <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2">
                      <span className="text-[11px] text-red-200">
                        仅清理动作图库与页面缓存并重新拉取，绝不删除本地训练记录、进行中草稿与 PAT。
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={clearingCache}
                          onClick={async () => {
                            setClearingCache(true);
                            try {
                              await clearOfflineResourceCaches();
                              window.location.reload();
                            } finally {
                              setClearingCache(false);
                            }
                          }}
                          className="rounded-lg bg-red-500 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50"
                        >
                          {clearingCache ? '清理中…' : '确认清理并重载'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearCache(false)}
                          className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
}
