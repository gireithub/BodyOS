import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpCircle,
  Check,
  ChevronDown,
  ClipboardPaste,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  Megaphone,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Unlink,
  Upload,
  Volume2,
  Wind,
  Wrench,
} from 'lucide-react';
import { DEFAULT_DUMBBELL_STEPS_KG } from '../catalog/defaultPlans';
import { audioController } from '../core/audioController';
import {
  DumbbellStepsEditor,
  SegmentedControl,
  ToggleSwitch,
} from '../components/ui/FormKit';
import { usePwaUpdater } from '../pwa/usePwaUpdater';
import { formatVersionLabel } from '../pwa/version';
import {
  clearExerciseImageCache,
  clearOfflineResourceCaches,
  db,
  getOfflineCacheBreakdown,
} from '../storage/db';
import {
  decodeGitHubConfigString,
  encodeGitHubConfigString,
} from '../storage/githubCredentials';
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

function formatSyncTime(ts: number): string {
  if (!ts) return '尚未同步';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  return new Date(ts).toTimeString().slice(0, 5);
}

export function SettingsPage() {
  // 精准原子 selector，杜绝全局状态变动引发的无效重绘
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const soundEnabled = useAppStore((s) => s.soundEnabled);
  const setSoundEnabled = useAppStore((s) => s.setSoundEnabled);
  const voiceCueEnabled = useAppStore((s) => s.voiceCueEnabled);
  const setVoiceCueEnabled = useAppStore((s) => s.setVoiceCueEnabled);
  const visualFlashEnabled = useAppStore((s) => s.visualFlashEnabled);
  const setVisualFlashEnabled = useAppStore((s) => s.setVisualFlashEnabled);
  const stretchBreathAudio = useAppStore((s) => s.stretchBreathAudio);
  const setStretchBreathAudio = useAppStore((s) => s.setStretchBreathAudio);
  const setMetronomeDefault = useAppStore((s) => s.setMetronomeDefault);
  const deviceId = useAppStore((s) => s.deviceId);
  const storagePersisted = useAppStore((s) => s.storagePersisted);
  const storageSupported = useAppStore((s) => s.storageSupported);
  const equipment = useAppStore((s) => s.state?.equipment);
  const metronomeDefault = useAppStore((s) => s.state?.syncedPrefs.metronomeDefault ?? false);
  const githubConfig = useAppStore((s) => s.githubConfig);
  const githubConfigSource = useAppStore((s) => s.githubConfigSource);
  const syncFiles = useAppStore((s) => s.syncFiles);
  const syncing = useAppStore((s) => s.syncing);
  const lastSyncAtMs = useAppStore((s) => s.lastSyncAtMs);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const syncError = useAppStore((s) => s.syncError);
  const saveGitHubConfig = useAppStore((s) => s.saveGitHubConfig);
  const clearGitHubConfig = useAppStore((s) => s.clearGitHubConfig);
  const testGitHubConnection = useAppStore((s) => s.testGitHubConnection);
  const syncNow = useAppStore((s) => s.syncNow);
  const initRemoteRepo = useAppStore((s) => s.initRemoteRepo);
  const forcePushRemote = useAppStore((s) => s.forcePushRemote);
  const forcePullRemote = useAppStore((s) => s.forcePullRemote);
  const updateEquipment = useAppStore((s) => s.updateEquipment);
  const registerActionUndo = useAppStore((s) => s.registerActionUndo);
  const reloadData = useAppStore((s) => s.reloadData);
  const scheduleDebouncedSync = useAppStore((s) => s.scheduleDebouncedSync);
  const retryStoragePersistence = useAppStore((s) => s.retryStoragePersistence);
  const resetLocalData = useAppStore((s) => s.resetLocalData);

  const currentVersion = usePwaUpdater((s) => s.currentVersion);
  const remoteVersion = usePwaUpdater((s) => s.remoteVersion);
  const updateAvailable = usePwaUpdater((s) => s.updateAvailable);
  const checkingUpdate = usePwaUpdater((s) => s.checking);
  const applyingUpdate = usePwaUpdater((s) => s.updating);
  const updateStatus = usePwaUpdater((s) => s.status);
  const lastCheckedAtMs = usePwaUpdater((s) => s.lastCheckedAtMs);
  const updateMessage = usePwaUpdater((s) => s.lastMessage);
  const checkForUpdates = usePwaUpdater((s) => s.checkForUpdates);
  const applyUpdate = usePwaUpdater((s) => s.applyUpdate);

  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 下半区「高级与数据维护」单一总折叠开关（默认完全收起）
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // GitHub 表单状态（彻底移除个人账号硬编码）
  const [owner, setOwner] = useState(githubConfig?.owner ?? '');
  const [repo, setRepo] = useState(githubConfig?.repo ?? '');
  const [branch, setBranch] = useState(githubConfig?.branch ?? 'main');
  const [token, setToken] = useState(githubConfig?.token ?? '');
  const [showToken, setShowToken] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connFeedback, setConnFeedback] = useState<{ ok: boolean; text: string; emptyRepo?: boolean } | null>(null);
  const [pasteBoxOpen, setPasteBoxOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  // 存储诊断 & 危险操作二次确认
  const [diagLoading, setDiagLoading] = useState(false);
  const [retryingPersist, setRetryingPersist] = useState(false);
  const [clearingImageCache, setClearingImageCache] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    null | 'rebuild_cache' | 'reset_local' | 'force_push' | 'force_pull' | 'clear_github'
  >(null);
  const [busyAction, setBusyAction] = useState(false);
  const [storageDiag, setStorageDiag] = useState<{
    personalBytes?: number;
    exerciseImageBytes?: number;
    exerciseImageEntries?: number;
    appShellBytes?: number;
    appShellEntries?: number;
    cacheSupported?: boolean;
  }>({});

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (githubConfig) {
      setOwner(githubConfig.owner);
      setRepo(githubConfig.repo);
      setBranch(githubConfig.branch);
      setToken(githubConfig.token);
    } else {
      setOwner('');
      setRepo('');
      setBranch('main');
      setToken('');
    }
  }, [githubConfig]);

  const refreshStorageDiag = useCallback(async () => {
    setDiagLoading(true);
    try {
      const [backupJson, cacheBreakdown] = await Promise.all([
        exportFullBackup(db),
        getOfflineCacheBreakdown(),
      ]);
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
    if (advancedOpen) {
      void refreshStorageDiag();
    }
  }, [advancedOpen, refreshStorageDiag]);

  const dirtyCount = syncFiles.filter((f) => f.dirty).length;
  const isBound = Boolean(githubConfig?.owner && githubConfig?.repo && githubConfig?.token);

  const handleToggleAutoSync = async (enabled: boolean) => {
    if (!githubConfig) {
      setAdvancedOpen(true);
      showToast('请先在下方「高级与数据维护」填写私有仓配置');
      return;
    }
    await saveGitHubConfig({ ...githubConfig, enabled });
    showToast(enabled ? '已开启云同步' : '已暂停云同步');
    if (enabled) void syncNow();
  };

  const handleTestAndSaveGithub = async (override?: {
    owner: string;
    repo: string;
    branch: string;
    token: string;
  }) => {
    const rawBranch = (override ? override.branch : branch).trim();
    const cfg = {
      owner: (override ? override.owner : owner).trim(),
      repo: (override ? override.repo : repo).trim(),
      branch: rawBranch || 'main',
      token: (override ? override.token : token).trim(),
      enabled: githubConfig?.enabled ?? true,
    };
    if (!cfg.owner || !cfg.repo || !cfg.token) {
      setConnFeedback({ ok: false, text: '请填写完整的 GitHub 用户名、私有仓名与 PAT' });
      return;
    }
    setTestingConn(true);
    setConnFeedback(null);
    try {
      const res = await testGitHubConnection(cfg);
      if (res.ok) {
        const finalBranch = rawBranch || res.defaultBranch || 'main';
        const finalCfg = {
          ...cfg,
          branch: finalBranch,
          enabled: true,
        };
        setOwner(finalCfg.owner);
        setRepo(finalCfg.repo);
        setBranch(finalBranch);
        setToken(finalCfg.token);
        await saveGitHubConfig(finalCfg);
        setConnFeedback({
          ok: true,
          text: res.message,
          emptyRepo: res.status === 'empty_repo',
        });
        showToast('连接测试通过并已保存配置');
        if (res.status === 'connected') {
          void syncNow();
        }
      } else {
        setConnFeedback({ ok: false, text: res.message });
      }
    } finally {
      setTestingConn(false);
    }
  };

  const handleCopyConfigString = async () => {
    try {
      const encoded = encodeGitHubConfigString({
        owner: owner.trim(),
        repo: repo.trim(),
        branch: branch.trim() || 'main',
        token: token.trim(),
      });
      await navigator.clipboard.writeText(encoded);
      showToast('已复制配置串（含 PAT，仅限本人设备粘贴）');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '复制失败，请手动检查剪贴板权限');
    }
  };

  const handleApplyPastedConfig = async () => {
    try {
      const decoded = decodeGitHubConfigString(pasteText);
      setOwner(decoded.owner);
      setRepo(decoded.repo);
      setBranch(decoded.branch);
      setToken(decoded.token);
      setPasteBoxOpen(false);
      setPasteText('');
      await handleTestAndSaveGithub(decoded);
    } catch (err) {
      setConnFeedback({
        ok: false,
        text: err instanceof Error ? err.message : '配置串解析失败',
      });
    }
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
      scheduleDebouncedSync();
      showToast(`导入合并成功（含 ${monthsMerged} 个月份日志）`);
    } catch (err) {
      showToast(err instanceof Error ? `导入失败：${err.message}` : '导入失败');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleEquipmentChange = async (
    patch: Partial<{
      dumbbellStepsKg: number[];
      hasPullupBar: boolean;
      hasPushupBars: boolean;
      hasResistanceBand: boolean;
    }>,
    undoLabel: string,
  ) => {
    const latestState = useAppStore.getState().state;
    const latestEq = latestState?.equipment;
    if (!latestEq) return;
    const prevSnapshot = {
      dumbbellStepsKg: [...latestEq.dumbbellStepsKg],
      hasPullupBar: latestEq.hasPullupBar,
      hasPushupBars: latestEq.hasPushupBars,
      hasResistanceBand: latestEq.hasResistanceBand,
    };
    const next = { ...prevSnapshot, ...patch };
    const bandChanged = prevSnapshot.hasResistanceBand !== next.hasResistanceBand;
    const prevRehabBandSnap: Record<string, boolean> = {};
    if (bandChanged && latestState?.rehabStates) {
      for (const [modId, rs] of Object.entries(latestState.rehabStates)) {
        prevRehabBandSnap[modId] = rs.useResistanceBand;
      }
    }
    await updateEquipment(next);
    registerActionUndo(undoLabel, async () => {
      await updateEquipment(prevSnapshot);
      if (bandChanged) {
        const updateRehabState = useAppStore.getState().updateRehabState;
        for (const [modId, prevBand] of Object.entries(prevRehabBandSnap)) {
          await updateRehabState(modId, { useResistanceBand: prevBand });
        }
      }
    });
  };

  const isStandalone = isRunningStandalone();
  const cloudProtected = Boolean(githubConfig?.enabled && isBound);
  const showRetryPersistButton =
    storageSupported && !storagePersisted && !(isStandalone && cloudProtected);

  const persistSummary = storagePersisted
    ? '系统持久化'
    : cloudProtected
      ? '云同步兜底'
      : isStandalone
        ? '主屏运行'
        : '仅本机';

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pt-2 pb-6">
      <header className="flex items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black tracking-tight">设置</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            常用开关即时生效 · 低频维护收纳在底部
          </p>
        </div>
        <span className="font-mono text-[11px] font-semibold text-[var(--text-muted)]">
          {formatVersionLabel(currentVersion)}
        </span>
      </header>

      {/* 发现新版本时在顶部自动浮出 1 行快捷更新条 */}
      {updateAvailable && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-[var(--accent)]">
            <ArrowUpCircle className="h-4 w-4 shrink-0" />
            <span>发现新版本 {remoteVersion?.version ? `v${remoteVersion.version}` : ''}</span>
          </div>
          <button
            type="button"
            disabled={applyingUpdate}
            onClick={() => void applyUpdate()}
            className="tap-scale shrink-0 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-black text-[var(--accent-fg)] disabled:opacity-50"
          >
            {applyingUpdate ? '更新中…' : '立即更新'}
          </button>
        </div>
      )}

      {/* ══════════════════ 上半区：高频常显区 ══════════════════ */}
      {/* 1. 顶部 1 行云同步状态快捷条 */}
      <section className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-3xl px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
              syncError
                ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                : cloudProtected
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            {cloudProtected ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold">云同步</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  syncError
                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                    : dirtyCount > 0
                      ? 'bg-[var(--rehab-soft)] text-[var(--rehab)]'
                      : cloudProtected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {syncError
                  ? '异常'
                  : !isBound
                    ? '未绑定'
                    : !githubConfig?.enabled
                      ? '已暂停'
                      : dirtyCount > 0
                        ? `待同步 ${dirtyCount}`
                        : `已同步 · ${formatSyncTime(lastSyncAtMs)}`}
              </span>
            </div>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              {syncError
                ? syncError
                : isBound
                  ? `${githubConfig?.owner}/${githubConfig?.repo}`
                  : '点下方「高级与数据维护」绑定 GitHub 私有仓'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {isBound ? (
            <>
              <ToggleSwitch
                checked={Boolean(githubConfig?.enabled)}
                onChange={(v) => void handleToggleAutoSync(v)}
                label="开启自动云同步"
              />
              <button
                type="button"
                disabled={syncing || !githubConfig?.enabled}
                onClick={async () => {
                  const res = await syncNow();
                  if (res.ok) {
                    showToast(
                      `同步完成（拉取 ${res.pulledPaths.length} / 推送 ${res.pushedPaths.length}）`,
                    );
                  } else if (res.error) {
                    showToast(res.error);
                  }
                }}
                className="tap-scale inline-flex h-10 items-center gap-1.5 rounded-2xl bg-[var(--accent)] px-3.5 text-xs font-black text-[var(--accent-fg)] disabled:opacity-45"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? '同步中' : '立即同步'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setAdvancedOpen(true)}
              className="tap-scale rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)]"
            >
              去绑定
            </button>
          )}
        </div>
      </section>

      {/* 桌面宽屏双栏：左=视觉与运动开关卡，右=器械配置卡 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        {/* 2. 视觉与运动高频开关卡 */}
        <section className="surface-card divide-y divide-[var(--border-subtle)] rounded-3xl px-4">
          <div className="flex items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </div>
              <div>
                <div className="text-sm font-bold">界面主题</div>
                <div className="text-[11px] text-[var(--text-secondary)]">默认深色高对比运动风</div>
              </div>
            </div>
            <SegmentedControl
              size="sm"
              value={theme}
              options={[
                { value: 'dark', label: '深色' },
                { value: 'light', label: '浅色' },
              ]}
              onChange={(v) => void setTheme(v)}
            />
          </div>

          <div className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--timer-soft)] text-[var(--timer)]">
                <Volume2 className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-bold">计时提示音</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  与音乐自然混音，不打断播客/音乐
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={soundEnabled}
              onChange={(v) => void setSoundEnabled(v)}
              label="计时提示音"
            />
          </div>

          <div className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Megaphone className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold">关键节点英语语音提示</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  Start / Switch side / Three more / Five seconds / Target reached / Done / Rest over（离线音频，iPhone 稳定发声）
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  audioController.unlock();
                  audioController.playVoiceCue('start');
                }}
                className="tap-scale rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)]"
              >
                试听
              </button>
              <ToggleSwitch
                checked={voiceCueEnabled}
                onChange={(v) => void setVoiceCueEnabled(v)}
                label="关键节点英语语音提示"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--rehab-soft)] text-[var(--rehab)]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-bold">静音视觉闪屏兜底</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  组休结束/换边时柔和闪屏，防 iOS 静音错过
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={visualFlashEnabled}
              onChange={(v) => void setVisualFlashEnabled(v)}
              label="静音视觉闪屏兜底"
            />
          </div>

          <div className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Activity className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-bold">节拍器默认开启</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  组休期间自动暂停，不打扰休息
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={metronomeDefault}
              onChange={(v) => void setMetronomeDefault(v)}
              label="节拍器默认开启"
            />
          </div>

          <div className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--timer-soft)] text-[var(--timer)]">
                <Wind className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-bold">拉伸 4-6 呼吸提示音</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  静态拉伸与减压呼吸时轻柔提示吸呼切换
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={stretchBreathAudio}
              onChange={(v) => void setStretchBreathAudio(v)}
              label="拉伸呼吸提示音"
            />
          </div>
        </section>

        {/* 3. 器械配置卡（哑铃档位生成器 + 器械开关） */}
        {equipment && (
          <section className="surface-card space-y-4 rounded-3xl p-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Wrench className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold">器械配置</h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  所有修改即时自动保存，并同步至计划与陪练
                </p>
              </div>
            </div>

            <DumbbellStepsEditor
              steps={equipment.dumbbellStepsKg ?? DEFAULT_DUMBBELL_STEPS_KG}
              onChange={(nextSteps) =>
                void handleEquipmentChange(
                  { dumbbellStepsKg: nextSteps },
                  `已更新哑铃档位（共 ${nextSteps.length} 档）`,
                )
              }
            />

            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-1">
              {(
                [
                  { key: 'hasPullupBar', label: '单杠', desc: '引体向上与悬垂热身' },
                  { key: 'hasPushupBars', label: '俯卧撑支架', desc: '深度赤字俯卧撑与护腕支撑' },
                  { key: 'hasResistanceBand', label: '弹力带', desc: '脚踝康复抗阻外翻/内翻增强项' },
                ] as const
              ).map(({ key, label, desc }) => (
                <div key={key} className="flex items-center justify-between gap-2 py-3">
                  <div>
                    <div className="text-sm font-bold">{label}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">{desc}</div>
                  </div>
                  <ToggleSwitch
                    checked={equipment[key]}
                    onChange={(nextVal) =>
                      void handleEquipmentChange(
                        { [key]: nextVal },
                        `已${nextVal ? '启用' : '关闭'}「${label}」`,
                      )
                    }
                    label={label}
                  />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* ══════════════════ 下半区：单一「高级与数据维护」总折叠抽屉 ══════════════════ */}
      <section className="surface-card overflow-hidden rounded-3xl">
        <button
          type="button"
          onClick={() => {
            setAdvancedOpen((v) => !v);
            setConfirmAction(null);
          }}
          aria-expanded={advancedOpen}
          className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
              <HardDrive className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold">高级与数据维护</div>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                GitHub 私有仓配置 · JSON 导入导出 · 存储诊断 · 缓存修复与重置
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)] sm:inline-block">
              {persistSummary}
            </span>
            <ChevronDown
              className={`h-5 w-5 text-[var(--text-secondary)] transition-transform duration-200 ${
                advancedOpen ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {advancedOpen && (
          <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] p-4 lg:grid-cols-2">
            {/* 分区 1：GitHub 私有仓配置与同步明细 */}
            <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold">
                  <Cloud className="h-4 w-4 text-[var(--accent)]" />
                  <span>GitHub 私有数据仓</span>
                </h3>
                <span className="text-[10px] text-[var(--text-muted)]">PAT 仅存本机，不同步</span>
              </div>

              {(githubConfigSource === 'legacy_v3' || githubConfigSource === 'dev_env') && (
                <div className="rounded-xl bg-[var(--accent-soft)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent)]">
                  {githubConfigSource === 'legacy_v3'
                    ? '已从旧版数据库自动继承同步配置，无需重新输入'
                    : '已从本地 .env.local 自动预填（仅本地开发生效，绝不打包上线）'}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="GitHub 用户名"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="text"
                  placeholder="私有仓名 (如 bodyos-data)"
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="text"
                  placeholder="分支 (main)"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  placeholder="Fine-grained PAT (github_pat_...)"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] pr-10 pl-3 font-mono text-xs outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? '隐藏 PAT' : '显示 PAT'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--text-muted)]"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {connFeedback && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                    connFeedback.ok
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                  }`}
                >
                  {connFeedback.text}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={testingConn}
                  onClick={() => void handleTestAndSaveGithub()}
                  className="tap-scale inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-black text-[var(--accent-fg)] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${testingConn ? 'animate-spin' : ''}`} />
                  <span>{testingConn ? '检测中…' : '测试连接并保存'}</span>
                </button>

                {owner.trim() && repo.trim() && token.trim() && (
                  <button
                    type="button"
                    onClick={() => void handleCopyConfigString()}
                    className="tap-scale inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>复制配置串</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPasteBoxOpen((v) => !v)}
                  className="tap-scale inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>{pasteBoxOpen ? '收起粘贴框' : '粘贴导入配置'}</span>
                </button>

                {(connFeedback?.emptyRepo || syncStatus === 'empty_repo' || (isBound && syncFiles.length === 0)) && (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={async () => {
                      const res = await initRemoteRepo();
                      if (res.ok) showToast(`仓库初始化完成（写入 ${res.pushedPaths.length} 个文件）`);
                      else if (res.error) showToast(res.error);
                    }}
                    className="tap-scale inline-flex h-10 items-center rounded-xl border border-[var(--accent)]/50 px-3.5 text-xs font-bold text-[var(--accent)]"
                  >
                    一键初始化空仓库
                  </button>
                )}
              </div>

              {pasteBoxOpen && (
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                  <textarea
                    rows={2}
                    placeholder="粘贴从其他设备复制的 bodyos-sync:v1:... 配置串"
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 font-mono text-[11px] outline-none focus:border-[var(--accent)]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[var(--text-muted)]">
                      解析后自动填入并测试连接保存
                    </span>
                    <button
                      type="button"
                      disabled={testingConn || !pasteText.trim()}
                      onClick={() => void handleApplyPastedConfig()}
                      className="tap-scale rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-black text-[var(--accent-fg)] disabled:opacity-45"
                    >
                      解析并测试保存
                    </button>
                  </div>
                </div>
              )}

              {syncFiles.length > 0 && (
                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                    文件同步状态（共 {syncFiles.length} 个分片）
                  </div>
                  <ul className="max-h-36 space-y-1 overflow-y-auto font-mono text-[11px]">
                    {syncFiles.map((f) => (
                      <li
                        key={f.path}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-card)] px-2.5 py-1.5"
                      >
                        <span className="truncate">{f.path}</span>
                        <span className="shrink-0 text-[var(--text-secondary)]">
                          {f.lastError ? (
                            <span className="font-bold text-[var(--danger)]">错误</span>
                          ) : f.dirty ? (
                            <span className="font-bold text-[var(--rehab)]">待同步</span>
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

              {isBound && (
                <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setConfirmAction('force_pull')}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    强制以远端为准
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('force_push')}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    强制推送本地覆盖远端
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('clear_github')}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 py-1.5 font-bold text-[var(--danger)]"
                  >
                    <Unlink className="h-3 w-3" />
                    <span>解绑配置</span>
                  </button>
                </div>
              )}
            </div>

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
                  className="tap-scale inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-strong)] px-4 text-xs font-bold"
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
                <h3 className="font-extrabold text-sm">版本更新与存储诊断</h3>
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
                    if (res.status === 'available') showToast('发现新版本，请点击顶部立即更新');
                    else if (res.status === 'up-to-date') showToast('当前已是最新版本');
                    else showToast(res.message ?? '检查更新失败');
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
                          showToast('已复制 deviceId');
                        } catch {
                          showToast('复制失败');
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
                      showToast(`已清理 ${deletedEntries} 张图库缓存`);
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
                        showToast(res.persisted ? '已授予持久化保护' : '系统未授予，建议开启云同步');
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

            {/* 分区 4：故障修复与数据重置（二次确认保护） */}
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
                  onClick={() => setConfirmAction('rebuild_cache')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 font-bold"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>重建离线缓存并重载</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('reset_local')}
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
                            showToast('本地数据已清空并重新初始化');
                          } else if (confirmAction === 'force_pull') {
                            const res = await forcePullRemote();
                            showToast(res.ok ? `已拉取覆盖 ${res.pulledPaths.length} 个文件` : (res.error ?? '拉取失败'));
                          } else if (confirmAction === 'force_push') {
                            const res = await forcePushRemote();
                            showToast(res.ok ? `已推送覆盖 ${res.pushedPaths.length} 个文件` : (res.error ?? '推送失败'));
                          } else if (confirmAction === 'clear_github') {
                            await clearGitHubConfig();
                            setConnFeedback(null);
                            showToast('已解绑本机 GitHub 同步配置');
                          }
                        } finally {
                          setBusyAction(false);
                          setConfirmAction(null);
                        }
                      }}
                      className="rounded-xl bg-[var(--danger)] px-3.5 py-1.5 font-black text-white disabled:opacity-50"
                    >
                      {busyAction ? '执行中…' : '确认执行'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="rounded-xl bg-[var(--bg-card)] px-3.5 py-1.5 font-bold text-[var(--text-primary)]"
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

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom,0px)-12px,6px)+4rem)] z-40 flex justify-center px-4"
        >
          <div className="pointer-events-auto inline-flex max-w-md items-center gap-1.5 rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-card)]/95 px-4 py-2.5 text-xs font-bold shadow-2xl backdrop-blur-xl">
            <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            <span>{toast}</span>
          </div>
        </div>
      )}
    </div>
  );
}
