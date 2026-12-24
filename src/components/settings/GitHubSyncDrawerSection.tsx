import { useEffect, useState } from 'react';
import {
  ClipboardPaste,
  Cloud,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  Unlink,
} from 'lucide-react';
import {
  decodeGitHubConfigString,
  encodeGitHubConfigString,
} from '../../storage/githubCredentials';
import { useAppStore } from '../../stores/useAppStore';

export interface GitHubSyncDrawerSectionProps {
  onShowToast: (msg: string) => void;
  onRequestConfirm: (action: 'force_push' | 'force_pull' | 'clear_github') => void;
}

export function GitHubSyncDrawerSection({
  onShowToast,
  onRequestConfirm,
}: GitHubSyncDrawerSectionProps) {
  const githubConfig = useAppStore((s) => s.githubConfig);
  const githubConfigSource = useAppStore((s) => s.githubConfigSource);
  const syncFiles = useAppStore((s) => s.syncFiles);
  const syncing = useAppStore((s) => s.syncing);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const saveGitHubConfig = useAppStore((s) => s.saveGitHubConfig);
  const testGitHubConnection = useAppStore((s) => s.testGitHubConnection);
  const syncNow = useAppStore((s) => s.syncNow);
  const initRemoteRepo = useAppStore((s) => s.initRemoteRepo);

  const [owner, setOwner] = useState(githubConfig?.owner ?? '');
  const [repo, setRepo] = useState(githubConfig?.repo ?? '');
  const [branch, setBranch] = useState(githubConfig?.branch ?? 'main');
  const [token, setToken] = useState(githubConfig?.token ?? '');
  const [showToken, setShowToken] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connFeedback, setConnFeedback] = useState<{
    ok: boolean;
    text: string;
    emptyRepo?: boolean;
  } | null>(null);
  const [pasteBoxOpen, setPasteBoxOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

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
      setConnFeedback(null);
    }
  }, [githubConfig]);

  const isBound = Boolean(githubConfig?.owner && githubConfig?.repo && githubConfig?.token);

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
        onShowToast('连接测试通过并已保存配置');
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
      onShowToast('已复制配置串（含 PAT，仅限本人设备粘贴）');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : '复制失败，请手动检查剪贴板权限');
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

  return (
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

        {(connFeedback?.emptyRepo ||
          syncStatus === 'empty_repo' ||
          (isBound && syncFiles.length === 0)) && (
          <button
            type="button"
            disabled={syncing}
            onClick={async () => {
              const res = await initRemoteRepo();
              if (res.ok) onShowToast(`仓库初始化完成（写入 ${res.pushedPaths.length} 个文件）`);
              else if (res.error) onShowToast(res.error);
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
            onClick={() => onRequestConfirm('force_pull')}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            强制以远端为准
          </button>
          <button
            type="button"
            onClick={() => onRequestConfirm('force_push')}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            强制推送本地覆盖远端
          </button>
          <button
            type="button"
            onClick={() => onRequestConfirm('clear_github')}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 py-1.5 font-bold text-[var(--danger)]"
          >
            <Unlink className="h-3 w-3" />
            <span>解绑配置</span>
          </button>
        </div>
      )}
    </div>
  );
}
