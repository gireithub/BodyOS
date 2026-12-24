import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  Check,
  ChevronDown,
  Cloud,
  CloudOff,
  HardDrive,
  Megaphone,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  Volume2,
  Wind,
  Wrench,
} from 'lucide-react';
import { DEFAULT_DUMBBELL_STEPS_KG } from '../catalog/defaultPlans';
import { GitHubSyncDrawerSection } from '../components/settings/GitHubSyncDrawerSection';
import {
  MaintenanceDrawerSections,
  type DangerConfirmAction,
} from '../components/settings/MaintenanceDrawerSection';
import {
  DumbbellStepsEditor,
  SegmentedControl,
  ToggleSwitch,
} from '../components/ui/FormKit';
import { audioController } from '../core/audioController';
import { usePwaUpdater } from '../pwa/usePwaUpdater';
import { formatVersionLabel } from '../pwa/version';
import { useAppStore } from '../stores/useAppStore';

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function formatSyncTime(ts: number): string {
  if (!ts) return '尚未同步';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  return new Date(ts).toTimeString().slice(0, 5);
}

export function SettingsPage() {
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
  const storagePersisted = useAppStore((s) => s.storagePersisted);
  const storageSupported = useAppStore((s) => s.storageSupported);
  const equipment = useAppStore((s) => s.state?.equipment);
  const metronomeDefault = useAppStore((s) => s.state?.syncedPrefs.metronomeDefault ?? false);
  const githubConfig = useAppStore((s) => s.githubConfig);
  const syncFiles = useAppStore((s) => s.syncFiles);
  const syncing = useAppStore((s) => s.syncing);
  const lastSyncAtMs = useAppStore((s) => s.lastSyncAtMs);
  const syncError = useAppStore((s) => s.syncError);
  const saveGitHubConfig = useAppStore((s) => s.saveGitHubConfig);
  const syncNow = useAppStore((s) => s.syncNow);
  const updateEquipment = useAppStore((s) => s.updateEquipment);
  const registerActionUndo = useAppStore((s) => s.registerActionUndo);

  const currentVersion = usePwaUpdater((s) => s.currentVersion);
  const remoteVersion = usePwaUpdater((s) => s.remoteVersion);
  const updateAvailable = usePwaUpdater((s) => s.updateAvailable);
  const applyingUpdate = usePwaUpdater((s) => s.updating);
  const applyUpdate = usePwaUpdater((s) => s.applyUpdate);

  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<DangerConfirmAction>(null);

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

  const dirtyCount = useMemo(() => syncFiles.filter((f) => f.dirty).length, [syncFiles]);
  const isBound = Boolean(githubConfig?.owner && githubConfig?.repo && githubConfig?.token);
  const isStandalone = useMemo(() => isRunningStandalone(), []);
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

        {/* 3. 器械配置卡 */}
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

      {/* 下半区：单一「高级与数据维护」总折叠抽屉 */}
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
            <GitHubSyncDrawerSection
              onShowToast={showToast}
              onRequestConfirm={setConfirmAction}
            />
            <MaintenanceDrawerSections
              showRetryPersistButton={showRetryPersistButton}
              confirmAction={confirmAction}
              onConfirmActionChange={setConfirmAction}
              onShowToast={showToast}
            />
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
