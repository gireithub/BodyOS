import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Cloud,
  Download,
  HardDrive,
  Moon,
  RefreshCw,
  Sun,
  Upload,
  Volume2,
  Wrench,
} from 'lucide-react';
import { DEFAULT_DUMBBELL_STEPS_KG } from '../catalog/defaultPlans';
import { db, getStorageEstimate } from '../storage/db';
import { useAppStore } from '../stores/useAppStore';
import { exportFullBackup, importBackupMerge } from '../sync/backup';
import { toLocalDate } from '../sync/clock';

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
  } = useAppStore();

  const [usageKb, setUsageKb] = useState<number | null>(null);
  const [toast, setToast] = useState('');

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

  useEffect(() => {
    void getStorageEstimate().then((est) => {
      if (est.usageBytes !== undefined) {
        setUsageKb(Math.round(est.usageBytes / 1024));
      }
    });
  }, []);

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

      {/* 本机存储信息 */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="flex items-center gap-2">
          <HardDrive className="h-5 w-5 text-[var(--accent)]" />
          <h2 className="font-bold">本地存储与设备标识</h2>
        </div>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">本机 deviceId</dt>
            <dd className="font-mono text-xs">{deviceId || '—'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">持久化存储保护</dt>
            <dd className="font-medium">
              {!storageSupported ? '浏览器不支持' : storagePersisted ? '已开启' : '未授予'}
            </dd>
          </div>
          {usageKb !== null && (
            <div className="flex justify-between">
              <dt className="text-[var(--text-secondary)]">本地占用估算</dt>
              <dd className="font-medium">{usageKb} KB</dd>
            </div>
          )}
        </dl>
      </section>
    </div>
  );
}
