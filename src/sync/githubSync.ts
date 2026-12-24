import {
  atomicMergeLogsMonth,
  atomicMergePlans,
  atomicMergeState,
  BodyOSDB,
  getLocalSetting,
  getOrCreateDeviceId,
  listLocalLogMonths,
  loadLogsMonthFile,
  loadPlansFile,
  loadStateFile,
  replaceAllRemoteDataTransaction,
  replaceLogsMonthFromMerged,
  replacePlansFromMerged,
  replaceStateFromMerged,
  setLocalSetting,
} from '../storage/db';
import type { LogsMonthFile, PlansFile, StateFile } from '../types/models';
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
const DEFAULT_GET_TIMEOUT_MS = 15_000;
const DEFAULT_PUT_TIMEOUT_MS = 25_000;

export interface GitHubSyncEngineOptions {
  getTimeoutMs?: number;
  putTimeoutMs?: number;
}

function isRateLimitForbidden(res: Response): boolean {
  if (res.status !== 403) return false;
  const remaining = res.headers?.get?.('x-ratelimit-remaining');
  if (remaining === '0') return true;
  const retryAfter = res.headers?.get?.('retry-after');
  if (retryAfter !== null && retryAfter !== undefined && retryAfter.trim() !== '') {
    return true;
  }
  return false;
}

function classifyAuthOrRateLimit(
  res: Response,
  authMsg: string,
): { status: 'auth_error' | 'error'; error: string } | null {
  if (res.status === 401) {
    return { status: 'auth_error', error: authMsg };
  }
  if (res.status === 403) {
    if (isRateLimitForbidden(res)) {
      return {
        status: 'error',
        error: 'GitHub API 触发频率限制，请稍后重试（本地数据不受影响）。',
      };
    }
    return { status: 'auth_error', error: authMsg };
  }
  return null;
}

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
  private getTimeoutMs: number;
  private putTimeoutMs: number;

  constructor(database: BodyOSDB, fetchImpl?: typeof fetch, options?: GitHubSyncEngineOptions) {
    this.database = database;
    this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
    this.getTimeoutMs = options?.getTimeoutMs ?? DEFAULT_GET_TIMEOUT_MS;
    this.putTimeoutMs = options?.putTimeoutMs ?? DEFAULT_PUT_TIMEOUT_MS;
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
      const pulledSet = new Set<string>();
      const pushedSet = new Set<string>();
      let result = await task();
      for (const p of result.pulledPaths) pulledSet.add(p);
      for (const p of result.pushedPaths) pushedSet.add(p);
      if (drainPendingConfig) {
        while (this.pendingResync && result.ok) {
          this.pendingResync = false;
          const cfg = this.latestConfig ?? drainPendingConfig;
          if (!cfg.enabled || !cfg.owner || !cfg.repo || !cfg.token) break;
          result = await this.runOnce(cfg);
          for (const p of result.pulledPaths) pulledSet.add(p);
          for (const p of result.pushedPaths) pushedSet.add(p);
        }
      }
      return {
        ...result,
        pulledPaths: Array.from(pulledSet),
        pushedPaths: Array.from(pushedSet),
      };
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
      const repoAuthErr = classifyAuthOrRateLimit(
        repoRes,
        'PAT 无效、已过期或缺少该仓库 Contents 读写权限',
      );
      if (repoAuthErr) {
        return {
          ok: false,
          status: repoAuthErr.status,
          message: repoAuthErr.error,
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

      const repoJson = await this.readJsonWithTimeout<{ default_branch?: string }>(repoRes);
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
      const pulledSet = new Set<string>();
      const pushedSet = new Set<string>();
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
        for (const p of lastResult.pulledPaths) pulledSet.add(p);
        for (const p of lastResult.pushedPaths) pushedSet.add(p);
        if (!lastResult.ok) break;
      } while (this.pendingResync);
      return {
        ...lastResult,
        pulledPaths: Array.from(pulledSet),
        pushedPaths: Array.from(pushedSet),
      };
    });
  }

  private async fetchJson(
    url: string,
    token: string,
    init?: RequestInit & { etag?: string; timeoutMs?: number },
  ): Promise<Response> {
    const { etag, headers, timeoutMs, signal: externalSignal, ...rest } = init ?? {};
    const method = (rest.method ?? 'GET').toUpperCase();
    const effectiveTimeoutMs =
      timeoutMs ?? (method === 'PUT' || method === 'POST' ? this.putTimeoutMs : this.getTimeoutMs);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    if (controller && effectiveTimeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, effectiveTimeoutMs);
    }

    const onExternalAbort = () => {
      controller?.abort();
    };
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller?.abort();
      } else {
        externalSignal.addEventListener?.('abort', onExternalAbort, { once: true });
      }
    }

    const doFetch = this.fetchImpl;
    try {
      return await doFetch.call(globalThis, url, {
        ...rest,
        cache: 'no-store',
        signal: controller?.signal ?? externalSignal,
        headers: {
          ...makeHeaders(token, etag),
          ...(headers as Record<string, string> | undefined),
        },
      });
    } catch (err) {
      if (timedOut) {
        throw new Error('GitHub 同步请求超时，请检查网络后重试');
      }
      throw err;
    } finally {
      if (timer !== null) clearTimeout(timer);
      externalSignal?.removeEventListener?.('abort', onExternalAbort);
    }
  }

  private async readJsonWithTimeout<T>(res: Response, timeoutMs?: number): Promise<T> {
    const effectiveTimeoutMs = timeoutMs ?? this.getTimeoutMs;
    if (effectiveTimeoutMs <= 0) {
      return (await res.json()) as T;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race([
        res.json() as Promise<T>,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error('GitHub 同步请求超时，请检查网络后重试'));
          }, effectiveTimeoutMs);
        }),
      ]);
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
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

      const rootAuthErr = classifyAuthOrRateLimit(
        rootRes,
        'GitHub PAT 无效、已过期或权限不足，请在设置页更新（本地打卡不受影响）。',
      );
      if (rootAuthErr) {
        return {
          ok: false,
          status: rootAuthErr.status,
          pulledPaths,
          pushedPaths,
          error: rootAuthErr.error,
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
        const items = await this.readJsonWithTimeout<GitHubDirItem[]>(rootRes);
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

      const logsAuthErr = classifyAuthOrRateLimit(
        logsRes,
        'GitHub PAT 无效、已过期或权限不足，请在设置页更新。',
      );
      if (logsAuthErr) {
        return {
          ok: false,
          status: logsAuthErr.status,
          pulledPaths,
          pushedPaths,
          error: logsAuthErr.error,
        };
      }
      let pendingLogsEtag: string | undefined;
      if (logsRes.status === 200) {
        pendingLogsEtag = logsRes.headers.get('etag') ?? undefined;
        const items = await this.readJsonWithTimeout<GitHubDirItem[]>(logsRes);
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
        if (pushRes.pulled && !pulledPaths.includes(path)) {
          pulledPaths.push(path);
        }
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

    const pullAuthErr = classifyAuthOrRateLimit(res, 'GitHub PAT 鉴权失败');
    if (pullAuthErr) {
      await this.recordSyncFileError(path, pullAuthErr.error);
      return {
        ok: false,
        authError: pullAuthErr.status === 'auth_error',
        error: pullAuthErr.error,
      };
    }
    if (!res.ok) {
      const msg = `拉取 ${path} 失败（HTTP ${res.status}）`;
      await this.recordSyncFileError(path, msg);
      return { ok: false, error: msg };
    }

    const body = await this.readJsonWithTimeout<GitHubFileResponse>(res);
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

  private async fetchRemoteFileSha(
    config: GitHubSyncConfig,
    path: string,
  ): Promise<{ ok: boolean; sha?: string; authError?: boolean; error?: string }> {
    const branch = config.branch || 'main';
    const url = `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${path}?ref=${encodeURIComponent(branch)}`;
    let res: Response;
    try {
      res = await this.fetchJson(url, config.token);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : `探测 ${path} SHA 失败` };
    }
    const authErr = classifyAuthOrRateLimit(res, 'GitHub PAT 鉴权失败');
    if (authErr) {
      return { ok: false, authError: authErr.status === 'auth_error', error: authErr.error };
    }
    if (res.status === 404) {
      return { ok: true, sha: undefined };
    }
    if (!res.ok) {
      return { ok: false, error: `探测 ${path} SHA 失败（HTTP ${res.status}）` };
    }
    const body = await this.readJsonWithTimeout<{ sha?: string }>(res);
    return { ok: true, sha: body.sha };
  }

  private async pushFileWithRetry(
    config: GitHubSyncConfig,
    path: string,
    knownRemoteCanonical?: string,
    options?: { overwriteRemote?: boolean },
  ): Promise<{ pushed: boolean; pulled?: boolean; authError?: boolean; error?: string }> {
    const branch = config.branch || 'main';
    const deviceId = await getOrCreateDeviceId(this.database);
    const url = `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${path}`;
    const overwriteRemote = options?.overwriteRemote ?? false;

    let remoteCanonical = knownRemoteCanonical;
    let pulled = false;

    for (let attempt = 1; attempt <= MAX_409_RETRIES; attempt++) {
      // 在快照读取前先锁定当前 localRevision，防 PUT 期间产生的新编辑被误清 dirty
      const localMetaBefore = await this.database.syncFiles.get(path);
      const startRevision = localMetaBefore?.localRevision ?? 0;
      const localCanonical = await this.readLocalCanonical(path);

      if (!overwriteRemote && remoteCanonical && localCanonical === remoteCanonical) {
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
        return { pushed: false, pulled };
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
        const resBody = await this.readJsonWithTimeout<{ content?: { sha?: string } }>(
          putRes,
          this.putTimeoutMs,
        );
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
        return { pushed: true, pulled };
      }

      const putAuthErr = classifyAuthOrRateLimit(putRes, 'GitHub PAT 鉴权失败，已暂停同步');
      if (putAuthErr) {
        return {
          pushed: false,
          pulled,
          authError: putAuthErr.status === 'auth_error',
          error: putAuthErr.error,
        };
      }

      if (putRes.status === 409 || (putRes.status === 422 && !localMetaBefore?.sha)) {
        if (overwriteRemote) {
          // 强制覆盖模式遇 409/422 时仅刷新远端最新 sha，严禁拉回远端内容污染本地
          const shaRes = await this.fetchRemoteFileSha(config, path);
          if (shaRes.authError) {
            return { pushed: false, pulled, authError: true, error: shaRes.error };
          }
          if (!shaRes.ok) {
            return { pushed: false, pulled, error: shaRes.error };
          }
          await this.database.transaction('rw', this.database.syncFiles, async () => {
            const latest = await this.database.syncFiles.get(path);
            await this.database.syncFiles.put({
              ...latest,
              path,
              sha: shaRes.sha,
              dirty: true,
              localRevision: latest?.localRevision ?? startRevision,
            });
          });
          continue;
        }
        const pull = await this.pullAndMergeFile(config, path);
        if (pull.authError) {
          return { pushed: false, pulled, authError: true, error: pull.error };
        }
        if (!pull.ok) {
          return { pushed: false, pulled, error: pull.error };
        }
        pulled = true;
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
      return { pushed: false, pulled, error: errMsg };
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
    return { pushed: false, pulled, error: '409 冲突重试耗尽' };
  }

  /**
   * 首次初始化新建空仓库（纳入 Single-Flight 互斥锁，防与 syncNow 竞态）。
   */
  async initializeRemoteRepo(config: GitHubSyncConfig): Promise<SyncRunResult> {
    this.latestConfig = config;
    return this.runExclusive(async () => {
      const months = await listLocalLogMonths(this.database);
      const paths = ['state.json', 'plans.json', ...months.map((m) => `logs/${m}.json`)];
      const pulledPaths: string[] = [];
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
          if (res.pulled && !pulledPaths.includes(path)) {
            pulledPaths.push(path);
          }
          if (res.authError) {
            return {
              ok: false,
              status: 'auth_error',
              pulledPaths,
              pushedPaths,
              error: res.error,
            };
          }
          if (res.error) {
            return {
              ok: false,
              status: 'error',
              pulledPaths,
              pushedPaths,
              error: res.error,
            };
          }
          if (res.pushed) pushedPaths.push(path);
        }

        return { ok: true, status: 'synced', pulledPaths, pushedPaths };
      } catch (err) {
        return {
          ok: false,
          status: 'error',
          pulledPaths,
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
        const rootAuthErr = classifyAuthOrRateLimit(rootRes, 'PAT 鉴权失败');
        if (rootAuthErr) {
          return {
            ok: false,
            status: rootAuthErr.status,
            pulledPaths: [],
            pushedPaths,
            error: rootAuthErr.error,
          };
        }
        if (rootRes.status === 200) {
          for (const item of await this.readJsonWithTimeout<GitHubDirItem[]>(rootRes)) {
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
        const logsAuthErr = classifyAuthOrRateLimit(logsRes, 'PAT 鉴权失败');
        if (logsAuthErr) {
          return {
            ok: false,
            status: logsAuthErr.status,
            pulledPaths: [],
            pushedPaths,
            error: logsAuthErr.error,
          };
        }
        if (logsRes.status === 200) {
          for (const item of await this.readJsonWithTimeout<GitHubDirItem[]>(logsRes)) {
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
          const res = await this.pushFileWithRetry(config, path, undefined, {
            overwriteRemote: true,
          });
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
   * 先完整下载并校验所有远端文件，全部通过后再通过单 Dexie 事务原子落盘，杜绝中途断网留下半覆盖状态。
   */
  async forcePullAll(config: GitHubSyncConfig): Promise<SyncRunResult> {
    this.latestConfig = config;
    return this.runExclusive(async () => {
      const branch = config.branch || 'main';
      const baseContents = `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents`;
      const pulledPaths: string[] = [];

      try {
        const remotePaths: string[] = [];
        const remoteMonths = new Set<string>();

        const rootRes = await this.fetchJson(
          `${baseContents}?ref=${encodeURIComponent(branch)}`,
          config.token,
        );
        const rootAuthErr = classifyAuthOrRateLimit(rootRes, 'PAT 鉴权失败');
        if (rootAuthErr) {
          return {
            ok: false,
            status: rootAuthErr.status,
            pulledPaths,
            pushedPaths: [],
            error: rootAuthErr.error,
          };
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
        for (const item of await this.readJsonWithTimeout<GitHubDirItem[]>(rootRes)) {
          if (item.type === 'file' && (item.path === 'state.json' || item.path === 'plans.json')) {
            remotePaths.push(item.path);
          }
        }

        const logsRes = await this.fetchJson(
          `${baseContents}/logs?ref=${encodeURIComponent(branch)}`,
          config.token,
        );
        const logsAuthErr = classifyAuthOrRateLimit(logsRes, 'PAT 鉴权失败');
        if (logsAuthErr) {
          return {
            ok: false,
            status: logsAuthErr.status,
            pulledPaths,
            pushedPaths: [],
            error: logsAuthErr.error,
          };
        }
        if (logsRes.status === 200) {
          for (const item of await this.readJsonWithTimeout<GitHubDirItem[]>(logsRes)) {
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

        if (remotePaths.length === 0) {
          return {
            ok: false,
            status: 'empty_repo',
            pulledPaths: [],
            pushedPaths: [],
            error: '远端仓库不包含 BodyOS 数据文件，已取消覆盖',
          };
        }

        // 先全量下载并校验所有远端文件到内存，失败则零修改本地库
        let stagedState: { data: StateFile; sha?: string } | undefined;
        let stagedPlans: { data: PlansFile; sha?: string } | undefined;
        const stagedLogMonths: Array<{ file: LogsMonthFile; sha?: string }> = [];
        const clockPayloads: unknown[] = [];

        for (const path of remotePaths) {
          const url = `${baseContents}/${path}?ref=${encodeURIComponent(branch)}`;
          const res = await this.fetchJson(url, config.token);
          const fileAuthErr = classifyAuthOrRateLimit(res, 'GitHub PAT 鉴权失败');
          if (fileAuthErr) {
            return {
              ok: false,
              status: fileAuthErr.status,
              pulledPaths: [],
              pushedPaths: [],
              error: fileAuthErr.error,
            };
          }
          if (!res.ok) {
            return {
              ok: false,
              status: 'error',
              pulledPaths: [],
              pushedPaths: [],
              error: `拉取 ${path} 失败（HTTP ${res.status}）`,
            };
          }
          const body = await this.readJsonWithTimeout<GitHubFileResponse>(res);
          const parsed = JSON.parse(base64ToUtf8(body.content)) as unknown;

          if (path === 'state.json') {
            const remote = migrateState(parsed);
            stagedState = { data: remote, sha: body.sha };
            clockPayloads.push(remote);
          } else if (path === 'plans.json') {
            const remote = migratePlans(parsed);
            stagedPlans = { data: remote, sha: body.sha };
            clockPayloads.push(remote);
          } else {
            const remote = migrateLogsMonth(parsed);
            stagedLogMonths.push({ file: remote, sha: body.sha });
            clockPayloads.push(remote);
          }
          pulledPaths.push(path);
        }

        const localMonths = await listLocalLogMonths(this.database);
        const removeMonths = localMonths.filter((m) => !remoteMonths.has(m));
        const syncedAt = new Date().toISOString();

        for (const payload of clockPayloads) {
          await advanceObservedClock(this.database, payload);
        }

        await replaceAllRemoteDataTransaction(this.database, {
          state: stagedState,
          plans: stagedPlans,
          logMonths: stagedLogMonths,
          removeMonths,
          syncedAt,
        });

        return { ok: true, status: 'synced', pulledPaths, pushedPaths: [] };
      } catch (err) {
        return {
          ok: false,
          status: 'error',
          pulledPaths: [],
          pushedPaths: [],
          error: err instanceof Error ? err.message : '强制拉取失败',
        };
      }
    }, config);
  }
}
