import {
  atomicMergeLogsMonth,
  atomicMergePlans,
  atomicMergeState,
  BodyOSDB,
  deleteLocalLogMonth,
  getLocalSetting,
  getOrCreateDeviceId,
  listLocalLogMonths,
  loadLogsMonthFile,
  loadPlansFile,
  loadStateFile,
  replaceLogsMonthFromMerged,
  replacePlansFromMerged,
  replaceStateFromMerged,
  setLocalSetting,
} from '../storage/db';
import { observeHlc } from './clock';
import {
  mergeLogsMonthFiles,
  mergePlansFiles,
  mergeStateFiles,
} from './merge';
import { migrateLogsMonth, migratePlans, migrateState } from './schemas';
import { base64ToUtf8, canonicalizeJson, utf8ToBase64 } from './serialize';

export interface GitHubSyncConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  enabled: boolean;
}

export interface SyncRunResult {
  ok: boolean;
  status: 'synced' | 'disabled' | 'auth_error' | 'empty_repo' | 'repo_missing' | 'error';
  pulledPaths: string[];
  pushedPaths: string[];
  error?: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  status: 'connected' | 'empty_repo' | 'auth_error' | 'repo_missing' | 'error';
  message: string;
  defaultBranch?: string;
}

interface GitHubDirItem {
  name: string;
  path: string;
  sha: string;
  type: 'file' | 'dir';
}

interface GitHubFileResponse {
  path: string;
  sha: string;
  content: string;
  encoding: string;
}

const API_BASE = 'https://api.github.com';
const MAX_409_RETRIES = 3;

function formatCommitTime(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function makeHeaders(token: string, etag?: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    Authorization: `Bearer ${token}`,
    ...(etag ? { 'If-None-Match': etag } : {}),
  };
}

function collectClockStrings(obj: unknown, out: string[] = []): string[] {
  if (!obj || typeof obj !== 'object') return out;
  if (Array.isArray(obj)) {
    for (const item of obj) collectClockStrings(item, out);
    return out;
  }
  const rec = obj as Record<string, unknown>;
  if (typeof rec.updatedAt === 'string') out.push(rec.updatedAt);
  if (typeof rec.deletedAt === 'string') out.push(rec.deletedAt);
  for (const val of Object.values(rec)) {
    if (val && typeof val === 'object') collectClockStrings(val, out);
  }
  return out;
}

async function advanceObservedClock(database: BodyOSDB, payload: unknown): Promise<void> {
  const clocks = collectClockStrings(payload);
  if (clocks.length === 0) return;
  await database.transaction('rw', database.localSettings, async () => {
    let maxSeen = await getLocalSetting<string>(database, 'maxSeenClock');
    for (const iso of clocks) {
      maxSeen = observeHlc(iso, maxSeen);
    }
    if (maxSeen) {
      await setLocalSetting(database, 'maxSeenClock', maxSeen);
    }
  });
}

export class GitHubSyncEngine {
  private running = false;
  private pendingResync = false;
  private latestConfig: GitHubSyncConfig | null = null;
  private activePromise: Promise<SyncRunResult> | null = null;
  private fetchImpl: typeof fetch;
  private database: BodyOSDB;

  constructor(database: BodyOSDB, fetchImpl?: typeof fetch) {
    this.database = database;
    this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  /**
   * 统一互斥执行器：确保 syncNow / initializeRemoteRepo / forcePush / forcePull / reset 永不并发竞态。
   */
  async runExclusive(
    task: () => Promise<SyncRunResult>,
    drainPendingConfig?: GitHubSyncConfig,
  ): Promise<SyncRunResult> {
    while (this.activePromise) {
      await this.activePromise.catch(() => undefined);
    }
    this.running = true;
    const promise = (async () => {
      let result = await task();
      if (drainPendingConfig) {
        while (this.pendingResync && result.ok) {
          this.pendingResync = false;
          const cfg = this.latestConfig ?? drainPendingConfig;
          if (!cfg.enabled || !cfg.owner || !cfg.repo || !cfg.token) break;
          result = await this.runOnce(cfg);
        }
      }
      return result;
    })().finally(() => {
      this.running = false;
      this.activePromise = null;
    });
    this.activePromise = promise;
    return promise;
  }

  /**
   * 轻量连接测试（供设置页「测试连接并保存」一键校验）。
   */
  async testConnection(config: GitHubSyncConfig): Promise<ConnectionTestResult> {
    const owner = config.owner.trim();
    const repo = config.repo.trim();
    const branch = config.branch.trim() || 'main';
    const token = config.token.trim();

    if (!owner || !repo || !token) {
      return { ok: false, status: 'error', message: '请完整填写用户名、仓库名和 PAT' };
    }

    try {
      const repoRes = await this.fetchJson(
        `${API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
        token,
      );
      if (repoRes.status === 401 || repoRes.status === 403) {
        return {
          ok: false,
          status: 'auth_error',
          message: 'PAT 无效、已过期或缺少该仓库 Contents 读写权限',
        };
      }
      if (repoRes.status === 404) {
        return {
          ok: false,
          status: 'repo_missing',
          message: '未找到仓库或无访问权限，请确认用户名与私有仓名拼写',
        };
      }
      if (!repoRes.ok) {
        return { ok: false, status: 'error', message: `仓库检测失败（HTTP ${repoRes.status}）` };
      }

      const repoJson = (await repoRes.json()) as { default_branch?: string };
      const contentsRes = await this.fetchJson(
        `${API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents?ref=${encodeURIComponent(branch)}`,
        token,
      );
      if (contentsRes.status === 404) {
        return {
          ok: true,
          status: 'empty_repo',
          message: '连接成功！检测到仓库为空，可点击「一键初始化仓库」写入初始数据',
          defaultBranch: repoJson.default_branch,
        };
      }
      if (contentsRes.status === 200) {
        return {
          ok: true,
          status: 'connected',
          message: '连接测试通过，仓库读写正常',
          defaultBranch: repoJson.default_branch,
        };
      }
      return {
        ok: false,
        status: 'error',
        message: `分支 ${branch} 探测失败（HTTP ${contentsRes.status}）`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'error',
        message: err instanceof Error ? err.message : '网络不可达，请检查网络连接',
      };
    }
  }

  /**
   * Single-Flight 互斥锁：并发同步请求合并为至多 1 次补发。
   */
  async syncNow(config: GitHubSyncConfig): Promise<SyncRunResult> {
    if (!config.enabled || !config.owner || !config.repo || !config.token) {
      return { ok: true, status: 'disabled', pulledPaths: [], pushedPaths: [] };
    }

    this.latestConfig = config;
    if (this.running) {
      this.pendingResync = true;
      return (
        this.activePromise ?? {
          ok: true,
          status: 'synced',
          pulledPaths: [],
          pushedPaths: [],
        }
      );
    }

    return this.runExclusive(async () => {
      let lastResult: SyncRunResult = {
        ok: true,
        status: 'synced',
        pulledPaths: [],
        pushedPaths: [],
      };
      do {
        this.pendingResync = false;
        const activeConfig = this.latestConfig ?? config;
        lastResult = await this.runOnce(activeConfig);
        if (!lastResult.ok) break;
      } while (this.pendingResync);
      return lastResult;
    });
  }

  private async fetchJson(
    url: string,
    token: string,
    init?: RequestInit & { etag?: string },
  ): Promise<Response> {
    const { etag, headers, ...rest } = init ?? {};
    const doFetch = this.fetchImpl;
    return doFetch.call(globalThis, url, {
      ...rest,
      cache: 'no-store',
      headers: {
        ...makeHeaders(token, etag),
        ...(headers as Record<string, string> | undefined),
      },
    });
  }

  private async runOnce(config: GitHubSyncConfig): Promise<SyncRunResult> {
    const pulledPaths: string[] = [];
    const pushedPaths: string[] = [];
    const branch = config.branch || 'main';
    const baseContents = `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents`;

    try {
      // 检查是否有此前拉取/校验失败的粘性错误文件：若有则跳过 ETag，强制全量探测以自愈
      const existingSyncMetas = await this.database.syncFiles.toArray();
      const hasRootStickyError = existingSyncMetas.some(
        (m) => (m.path === 'state.json' || m.path === 'plans.json') && Boolean(m.lastError),
      );
      const hasLogsStickyError = existingSyncMetas.some(
        (m) => m.path.startsWith('logs/') && Boolean(m.lastError),
      );

      // 1. 探测根目录
      const rootDirMeta = hasRootStickyError ? undefined : await this.database.syncDirs.get('');
      const rootRes = await this.fetchJson(
        `${baseContents}?ref=${encodeURIComponent(branch)}`,
        config.token,
        { etag: rootDirMeta?.etag },
      );

      if (rootRes.status === 401 || rootRes.status === 403) {
        return {
          ok: false,
          status: 'auth_error',
          pulledPaths,
          pushedPaths,
          error: 'GitHub PAT 无效、已过期或权限不足，请在设置页更新（本地打卡不受影响）。',
        };
      }

      if (rootRes.status === 404) {
        const repoRes = await this.fetchJson(
          `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`,
          config.token,
        );
        if (repoRes.status === 200) {
          return {
            ok: false,
            status: 'empty_repo',
            pulledPaths,
            pushedPaths,
            error: '检测到私有仓库为空或目标分支尚未创建，可点击「一键初始化仓库」。',
          };
        }
        return {
          ok: false,
          status: 'repo_missing',
          pulledPaths,
          pushedPaths,
          error: '未找到指定仓库或无访问权限，请检查 owner / repo / PAT。',
        };
      }

      const remoteShas = new Map<string, string>();
      let pendingRootEtag: string | undefined;
      if (rootRes.status === 200) {
        pendingRootEtag = rootRes.headers.get('etag') ?? undefined;
        const items = (await rootRes.json()) as GitHubDirItem[];
        for (const item of items) {
          if (item.type === 'file' && (item.path === 'state.json' || item.path === 'plans.json')) {
            remoteShas.set(item.path, item.sha);
          }
        }
      } else if (rootRes.status !== 304) {
        return {
          ok: false,
          status: 'error',
          pulledPaths,
          pushedPaths,
          error: `根目录探测失败（HTTP ${rootRes.status}）`,
        };
      }

      // 2. 探测 logs/ 目录（404 视作尚无日志的正常空态）
      const logsDirMeta = hasLogsStickyError ? undefined : await this.database.syncDirs.get('logs');
      const logsRes = await this.fetchJson(
        `${baseContents}/logs?ref=${encodeURIComponent(branch)}`,
        config.token,
        { etag: logsDirMeta?.etag },
      );

      if (logsRes.status === 401 || logsRes.status === 403) {
        return {
          ok: false,
          status: 'auth_error',
          pulledPaths,
          pushedPaths,
          error: 'GitHub PAT 无效、已过期或权限不足，请在设置页更新。',
        };
      }
      let pendingLogsEtag: string | undefined;
      if (logsRes.status === 200) {
        pendingLogsEtag = logsRes.headers.get('etag') ?? undefined;
        const items = (await logsRes.json()) as GitHubDirItem[];
        for (const item of items) {
          if (item.type === 'file' && /^logs\/\d{4}-\d{2}\.json$/.test(item.path)) {
            remoteShas.set(item.path, item.sha);
          }
        }
      } else if (logsRes.status !== 304 && logsRes.status !== 404) {
        return {
          ok: false,
          status: 'error',
          pulledPaths,
          pushedPaths,
          error: `logs/ 目录探测失败（HTTP ${logsRes.status}）`,
        };
      }

      // 3. 拉取 sha 变化或带错误的文件并原子 CRDT 合并
      const remoteCanonicalByPath = new Map<string, string>();
      const fileErrors: string[] = [];
      let rootPullFailed = false;
      let logsPullFailed = false;

      for (const [path, remoteSha] of remoteShas.entries()) {
        const localMeta = await this.database.syncFiles.get(path);
        if (localMeta?.sha === remoteSha && !localMeta.lastError) continue;

        const pullRes = await this.pullAndMergeFile(config, path);
        if (pullRes.authError) {
          return {
            ok: false,
            status: 'auth_error',
            pulledPaths,
            pushedPaths,
            error: pullRes.error,
          };
        }
        if (pullRes.ok) {
          pulledPaths.push(path);
          if (pullRes.remoteCanonical) {
            remoteCanonicalByPath.set(path, pullRes.remoteCanonical);
          }
        } else if (pullRes.error) {
          fileErrors.push(pullRes.error);
          if (path.startsWith('logs/')) logsPullFailed = true;
          else rootPullFailed = true;
        }
      }

      // 仅在对应目录下全部文件拉取合并无错误后，才持久化 ETag，避免下次返回 304 永久漏拉
      if (pendingRootEtag && !rootPullFailed) {
        await this.database.syncDirs.put({ path: '', etag: pendingRootEtag });
      }
      if (pendingLogsEtag && !logsPullFailed) {
        await this.database.syncDirs.put({ path: 'logs', etag: pendingLogsEtag });
      }

      // 4. 收集所有 dirty 文件并严格串行 PUT（严禁 Promise.all）
      const allSyncMetas = await this.database.syncFiles.toArray();
      const dirtyPaths = allSyncMetas
        .filter((m) => m.dirty)
        .map((m) => m.path)
        .sort();

      if (rootRes.status === 200) {
        for (const required of ['state.json', 'plans.json']) {
          if (!remoteShas.has(required) && !dirtyPaths.includes(required)) {
            dirtyPaths.push(required);
          }
        }
        dirtyPaths.sort();
      }

      for (const path of dirtyPaths) {
        const pushRes = await this.pushFileWithRetry(
          config,
          path,
          remoteCanonicalByPath.get(path),
        );
        if (pushRes.authError) {
          return {
            ok: false,
            status: 'auth_error',
            pulledPaths,
            pushedPaths,
            error: pushRes.error,
          };
        }
        if (pushRes.pushed) {
          pushedPaths.push(path);
        } else if (pushRes.error) {
          fileErrors.push(pushRes.error);
        }
      }

      if (fileErrors.length > 0) {
        return {
          ok: false,
          status: 'error',
          pulledPaths,
          pushedPaths,
          error: fileErrors.join('；'),
        };
      }

      return { ok: true, status: 'synced', pulledPaths, pushedPaths };
    } catch (err) {
      return {
        ok: false,
        status: 'error',
        pulledPaths,
        pushedPaths,
        error: err instanceof Error ? err.message : '网络同步失败',
      };
    }
  }

  private async readLocalCanonical(path: string): Promise<string> {
    if (path === 'state.json') {
      return canonicalizeJson(await loadStateFile(this.database));
    }
    if (path === 'plans.json') {
      return canonicalizeJson(await loadPlansFile(this.database));
    }
    const match = /^logs\/(\d{4}-\d{2})\.json$/.exec(path);
    if (match) {
      return canonicalizeJson(await loadLogsMonthFile(this.database, match[1]));
    }
    throw new Error(`未知同步文件路径: ${path}`);
  }

  private async recordSyncFileError(path: string, errorMsg: string): Promise<void> {
    await this.database.transaction('rw', this.database.syncFiles, async () => {
      const existing = await this.database.syncFiles.get(path);
      await this.database.syncFiles.put({
        ...existing,
        path,
        dirty: existing?.dirty ?? false,
        lastError: errorMsg,
      });
    });
  }

  private async pullAndMergeFile(
    config: GitHubSyncConfig,
    path: string,
    overwriteLocal = false,
  ): Promise<{ ok: boolean; authError?: boolean; error?: string; remoteCanonical?: string }> {
    const branch = config.branch || 'main';
    const url = `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${path}?ref=${encodeURIComponent(branch)}`;
    let res: Response;
    try {
      res = await this.fetchJson(url, config.token);
    } catch (err) {
      const msg = err instanceof Error ? err.message : `拉取 ${path} 网络异常`;
      await this.recordSyncFileError(path, msg);
      return { ok: false, error: msg };
    }

    if (res.status === 401 || res.status === 403) {
      const msg = 'GitHub PAT 鉴权失败';
      await this.recordSyncFileError(path, msg);
      return { ok: false, authError: true, error: msg };
    }
    if (!res.ok) {
      const msg = `拉取 ${path} 失败（HTTP ${res.status}）`;
      await this.recordSyncFileError(path, msg);
      return { ok: false, error: msg };
    }

    const body = (await res.json()) as GitHubFileResponse;
    const rawText = base64ToUtf8(body.content);
    const syncedAt = new Date().toISOString();

    try {
      const parsed = JSON.parse(rawText) as unknown;
      let remoteCanonical: string;

      if (path === 'state.json') {
        const remote = migrateState(parsed);
        remoteCanonical = canonicalizeJson(remote);
        await advanceObservedClock(this.database, remote);
        if (overwriteLocal) {
          await replaceStateFromMerged(this.database, remote, { sha: body.sha, syncedAt });
        } else {
          await atomicMergeState(this.database, remote, mergeStateFiles, {
            sha: body.sha,
            syncedAt,
          });
        }
      } else if (path === 'plans.json') {
        const remote = migratePlans(parsed);
        remoteCanonical = canonicalizeJson(remote);
        await advanceObservedClock(this.database, remote);
        if (overwriteLocal) {
          await replacePlansFromMerged(this.database, remote, { sha: body.sha, syncedAt });
        } else {
          await atomicMergePlans(this.database, remote, mergePlansFiles, {
            sha: body.sha,
            syncedAt,
          });
        }
      } else {
        const remote = migrateLogsMonth(parsed);
        remoteCanonical = canonicalizeJson(remote);
        await advanceObservedClock(this.database, remote);
        if (overwriteLocal) {
          await replaceLogsMonthFromMerged(this.database, remote, { sha: body.sha, syncedAt });
        } else {
          await atomicMergeLogsMonth(this.database, remote, mergeLogsMonthFiles, {
            sha: body.sha,
            syncedAt,
          });
        }
      }

      return { ok: true, remoteCanonical };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '远端数据校验失败';
      await this.recordSyncFileError(path, msg);
      return { ok: false, error: msg };
    }
  }

  private async pushFileWithRetry(
    config: GitHubSyncConfig,
    path: string,
    knownRemoteCanonical?: string,
  ): Promise<{ pushed: boolean; authError?: boolean; error?: string }> {
    const branch = config.branch || 'main';
    const deviceId = await getOrCreateDeviceId(this.database);
    const url = `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${path}`;

    let remoteCanonical = knownRemoteCanonical;

    for (let attempt = 1; attempt <= MAX_409_RETRIES; attempt++) {
      // 在快照读取前先锁定当前 localRevision，防 PUT 期间产生的新编辑被误清 dirty
      const localMetaBefore = await this.database.syncFiles.get(path);
      const startRevision = localMetaBefore?.localRevision ?? 0;
      const localCanonical = await this.readLocalCanonical(path);

      if (remoteCanonical && localCanonical === remoteCanonical) {
        await this.database.transaction('rw', this.database.syncFiles, async () => {
          const latest = await this.database.syncFiles.get(path);
          const latestRev = latest?.localRevision ?? 0;
          const stillClean = latestRev === startRevision;
          await this.database.syncFiles.put({
            ...latest,
            path,
            dirty: !stillClean,
            localRevision: latestRev,
            syncedRevision: stillClean ? startRevision : latest?.syncedRevision,
            lastSyncedAt: new Date().toISOString(),
            lastError: undefined,
          });
          if (!stillClean) this.pendingResync = true;
        });
        return { pushed: false };
      }

      const putRes = await this.fetchJson(url, config.token, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `sync(${path}): ${deviceId} · ${formatCommitTime()}`,
          content: utf8ToBase64(localCanonical),
          branch,
          ...(localMetaBefore?.sha ? { sha: localMetaBefore.sha } : {}),
        }),
      });

      if (putRes.status === 200 || putRes.status === 201) {
        const resBody = (await putRes.json()) as { content?: { sha?: string } };
        const newSha = resBody.content?.sha ?? localMetaBefore?.sha;
        await this.database.transaction('rw', this.database.syncFiles, async () => {
          const latest = await this.database.syncFiles.get(path);
          const latestRev = latest?.localRevision ?? 0;
          const hadInFlightEdit = latestRev > startRevision;
          await this.database.syncFiles.put({
            ...latest,
            path,
            sha: newSha,
            dirty: hadInFlightEdit,
            localRevision: latestRev,
            syncedRevision: startRevision,
            lastSyncedAt: new Date().toISOString(),
            lastError: undefined,
          });
          if (hadInFlightEdit) {
            this.pendingResync = true;
          }
        });
        return { pushed: true };
      }

      if (putRes.status === 401 || putRes.status === 403) {
        return { pushed: false, authError: true, error: 'GitHub PAT 鉴权失败，已暂停同步' };
      }

      if (putRes.status === 409 || (putRes.status === 422 && !localMetaBefore?.sha)) {
        const pull = await this.pullAndMergeFile(config, path);
        if (pull.authError) {
          return { pushed: false, authError: true, error: pull.error };
        }
        if (!pull.ok) {
          return { pushed: false, error: pull.error };
        }
        remoteCanonical = pull.remoteCanonical;
        continue;
      }

      const errMsg = `推送 ${path} 失败（HTTP ${putRes.status}）`;
      await this.database.transaction('rw', this.database.syncFiles, async () => {
        const latest = await this.database.syncFiles.get(path);
        await this.database.syncFiles.put({
          ...latest,
          path,
          dirty: true,
          lastError: errMsg,
        });
      });
      return { pushed: false, error: errMsg };
    }

    await this.database.transaction('rw', this.database.syncFiles, async () => {
      const latest = await this.database.syncFiles.get(path);
      await this.database.syncFiles.put({
        ...latest,
        path,
        dirty: true,
        lastError: `推送 ${path} 多次 409 冲突，保留待下次重试`,
      });
    });
    return { pushed: false, error: '409 冲突重试耗尽' };
  }

  /**
   * 首次初始化新建空仓库（纳入 Single-Flight 互斥锁，防与 syncNow 竞态）。
   */
  async initializeRemoteRepo(config: GitHubSyncConfig): Promise<SyncRunResult> {
    this.latestConfig = config;
    return this.runExclusive(async () => {
      const months = await listLocalLogMonths(this.database);
      const paths = ['state.json', 'plans.json', ...months.map((m) => `logs/${m}.json`)];
      const pushedPaths: string[] = [];

      try {
        for (const path of paths) {
          const existing = await this.database.syncFiles.get(path);
          await this.database.syncFiles.put({
            ...existing,
            path,
            dirty: true,
            localRevision: (existing?.localRevision ?? 0) + 1,
          });
          const res = await this.pushFileWithRetry(config, path);
          if (res.authError) {
            return {
              ok: false,
              status: 'auth_error',
              pulledPaths: [],
              pushedPaths,
              error: res.error,
            };
          }
          if (res.error) {
            return {
              ok: false,
              status: 'error',
              pulledPaths: [],
              pushedPaths,
              error: res.error,
            };
          }
          if (res.pushed) pushedPaths.push(path);
        }

        return { ok: true, status: 'synced', pulledPaths: [], pushedPaths };
      } catch (err) {
        return {
          ok: false,
          status: 'error',
          pulledPaths: [],
          pushedPaths,
          error: err instanceof Error ? err.message : '初始化仓库失败',
        };
      }
    }, config);
  }

  /**
   * 排障工具：强制推送本地所有文件覆盖远端（先探最新 sha 再推送）。
   */
  async forcePushAll(config: GitHubSyncConfig): Promise<SyncRunResult> {
    this.latestConfig = config;
    return this.runExclusive(async () => {
      const branch = config.branch || 'main';
      const baseContents = `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents`;
      const pushedPaths: string[] = [];

      try {
        const remoteShas = new Map<string, string>();
        const rootRes = await this.fetchJson(
          `${baseContents}?ref=${encodeURIComponent(branch)}`,
          config.token,
        );
        if (rootRes.status === 401 || rootRes.status === 403) {
          return { ok: false, status: 'auth_error', pulledPaths: [], pushedPaths, error: 'PAT 鉴权失败' };
        }
        if (rootRes.status === 200) {
          for (const item of (await rootRes.json()) as GitHubDirItem[]) {
            if (item.type === 'file') remoteShas.set(item.path, item.sha);
          }
        } else if (rootRes.status !== 404) {
          return {
            ok: false,
            status: 'error',
            pulledPaths: [],
            pushedPaths,
            error: `根目录探测失败（HTTP ${rootRes.status}）`,
          };
        }
        const logsRes = await this.fetchJson(
          `${baseContents}/logs?ref=${encodeURIComponent(branch)}`,
          config.token,
        );
        if (logsRes.status === 401 || logsRes.status === 403) {
          return { ok: false, status: 'auth_error', pulledPaths: [], pushedPaths, error: 'PAT 鉴权失败' };
        }
        if (logsRes.status === 200) {
          for (const item of (await logsRes.json()) as GitHubDirItem[]) {
            if (item.type === 'file') remoteShas.set(item.path, item.sha);
          }
        } else if (logsRes.status !== 404) {
          return {
            ok: false,
            status: 'error',
            pulledPaths: [],
            pushedPaths,
            error: `logs/ 目录探测失败（HTTP ${logsRes.status}）`,
          };
        }

        const months = await listLocalLogMonths(this.database);
        const paths = ['state.json', 'plans.json', ...months.map((m) => `logs/${m}.json`)];

        for (const path of paths) {
          const existing = await this.database.syncFiles.get(path);
          await this.database.syncFiles.put({
            ...existing,
            path,
            sha: remoteShas.get(path) ?? existing?.sha,
            dirty: true,
            localRevision: (existing?.localRevision ?? 0) + 1,
          });
          const res = await this.pushFileWithRetry(config, path);
          if (res.authError) {
            return { ok: false, status: 'auth_error', pulledPaths: [], pushedPaths, error: res.error };
          }
          if (res.error) {
            return { ok: false, status: 'error', pulledPaths: [], pushedPaths, error: res.error };
          }
          if (res.pushed) pushedPaths.push(path);
        }

        return { ok: true, status: 'synced', pulledPaths: [], pushedPaths };
      } catch (err) {
        return {
          ok: false,
          status: 'error',
          pulledPaths: [],
          pushedPaths,
          error: err instanceof Error ? err.message : '强制推送失败',
        };
      }
    }, config);
  }

  /**
   * 排障工具：强制以远端为准全量拉取覆盖本地。
   */
  async forcePullAll(config: GitHubSyncConfig): Promise<SyncRunResult> {
    this.latestConfig = config;
    return this.runExclusive(async () => {
      const branch = config.branch || 'main';
      const baseContents = `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents`;
      const pulledPaths: string[] = [];

      try {
        await this.database.syncDirs.clear();
        const remotePaths: string[] = [];
        const remoteMonths = new Set<string>();

        const rootRes = await this.fetchJson(
          `${baseContents}?ref=${encodeURIComponent(branch)}`,
          config.token,
        );
        if (rootRes.status === 401 || rootRes.status === 403) {
          return { ok: false, status: 'auth_error', pulledPaths, pushedPaths: [], error: 'PAT 鉴权失败' };
        }
        if (rootRes.status === 404) {
          return { ok: false, status: 'empty_repo', pulledPaths, pushedPaths: [], error: '远端仓库为空' };
        }
        if (rootRes.status !== 200) {
          return {
            ok: false,
            status: 'error',
            pulledPaths,
            pushedPaths: [],
            error: `根目录探测失败（HTTP ${rootRes.status}）`,
          };
        }
        for (const item of (await rootRes.json()) as GitHubDirItem[]) {
          if (item.type === 'file' && (item.path === 'state.json' || item.path === 'plans.json')) {
            remotePaths.push(item.path);
          }
        }

        const logsRes = await this.fetchJson(
          `${baseContents}/logs?ref=${encodeURIComponent(branch)}`,
          config.token,
        );
        if (logsRes.status === 401 || logsRes.status === 403) {
          return { ok: false, status: 'auth_error', pulledPaths, pushedPaths: [], error: 'PAT 鉴权失败' };
        }
        if (logsRes.status === 200) {
          for (const item of (await logsRes.json()) as GitHubDirItem[]) {
            const match = /^logs\/(\d{4}-\d{2})\.json$/.exec(item.path);
            if (item.type === 'file' && match) {
              remotePaths.push(item.path);
              remoteMonths.add(match[1]);
            }
          }
        } else if (logsRes.status !== 404) {
          return {
            ok: false,
            status: 'error',
            pulledPaths,
            pushedPaths: [],
            error: `logs/ 目录探测失败（HTTP ${logsRes.status}）`,
          };
        }

        for (const path of remotePaths) {
          const pullRes = await this.pullAndMergeFile(config, path, true);
          if (pullRes.authError) {
            return { ok: false, status: 'auth_error', pulledPaths, pushedPaths: [], error: pullRes.error };
          }
          if (!pullRes.ok) {
            return { ok: false, status: 'error', pulledPaths, pushedPaths: [], error: pullRes.error };
          }
          pulledPaths.push(path);
        }

        // 删除本地多余月份（远端不存在的 logs/YYYY-MM.json），防止下次同步又被推回远端
        const localMonths = await listLocalLogMonths(this.database);
        for (const m of localMonths) {
          if (!remoteMonths.has(m)) {
            await deleteLocalLogMonth(this.database, m);
          }
        }

        return { ok: true, status: 'synced', pulledPaths, pushedPaths: [] };
      } catch (err) {
        return {
          ok: false,
          status: 'error',
          pulledPaths,
          pushedPaths: [],
          error: err instanceof Error ? err.message : '强制拉取失败',
        };
      }
    }, config);
  }
}
