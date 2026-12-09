import {
  BodyOSDB,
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
import type { LogsMonthFileV3, PlansFileV3, StateFileV3 } from '../types/models';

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
  let maxSeen = await getLocalSetting<string>(database, 'maxSeenClock');
  for (const iso of collectClockStrings(payload)) {
    maxSeen = observeHlc(iso, maxSeen);
  }
  if (maxSeen) {
    await setLocalSetting(database, 'maxSeenClock', maxSeen);
  }
}

export class GitHubSyncEngine {
  private running = false;
  private pendingResync = false;
  private activePromise: Promise<SyncRunResult> | null = null;
  private fetchImpl: typeof fetch;
  private database: BodyOSDB;

  constructor(database: BodyOSDB, fetchImpl?: typeof fetch) {
    this.database = database;
    this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  /**
   * Single-Flight 互斥锁：并发同步请求合并为至多 1 次补发。
   */
  async syncNow(config: GitHubSyncConfig): Promise<SyncRunResult> {
    if (!config.enabled || !config.owner || !config.repo || !config.token) {
      return { ok: true, status: 'disabled', pulledPaths: [], pushedPaths: [] };
    }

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

    this.running = true;
    this.activePromise = (async () => {
      let lastResult: SyncRunResult = {
        ok: true,
        status: 'synced',
        pulledPaths: [],
        pushedPaths: [],
      };
      do {
        this.pendingResync = false;
        lastResult = await this.runOnce(config);
        if (!lastResult.ok) break;
      } while (this.pendingResync);
      return lastResult;
    })().finally(() => {
      this.running = false;
      this.activePromise = null;
    });

    return this.activePromise;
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
      // 1. 探测根目录
      const rootDirMeta = await this.database.syncDirs.get('');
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
        // 区分「新建空仓」与「仓库/权限缺失」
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
      if (rootRes.status === 200) {
        const etag = rootRes.headers.get('etag') ?? undefined;
        if (etag) await this.database.syncDirs.put({ path: '', etag });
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
      const logsDirMeta = await this.database.syncDirs.get('logs');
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
      if (logsRes.status === 200) {
        const etag = logsRes.headers.get('etag') ?? undefined;
        if (etag) await this.database.syncDirs.put({ path: 'logs', etag });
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

      // 3. 拉取 sha 变化的文件并 CRDT 合并
      const remoteCanonicalByPath = new Map<string, string>();

      for (const [path, remoteSha] of remoteShas.entries()) {
        const localMeta = await this.database.syncFiles.get(path);
        if (localMeta?.sha === remoteSha) continue;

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
        }
      }

      // 4. 收集所有 dirty 文件并严格串行 PUT（严禁 Promise.all）
      const allSyncMetas = await this.database.syncFiles.toArray();
      const dirtyPaths = allSyncMetas
        .filter((m) => m.dirty)
        .map((m) => m.path)
        .sort();

      // 若远端缺少 state.json 或 plans.json，也纳入推送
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
        }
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

  private async pullAndMergeFile(
    config: GitHubSyncConfig,
    path: string,
  ): Promise<{ ok: boolean; authError?: boolean; error?: string; remoteCanonical?: string }> {
    const branch = config.branch || 'main';
    const url = `${API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${path}?ref=${encodeURIComponent(branch)}`;
    const res = await this.fetchJson(url, config.token);

    if (res.status === 401 || res.status === 403) {
      return { ok: false, authError: true, error: 'GitHub PAT 鉴权失败' };
    }
    if (!res.ok) {
      return { ok: false, error: `拉取 ${path} 失败（HTTP ${res.status}）` };
    }

    const body = (await res.json()) as GitHubFileResponse;
    const rawText = base64ToUtf8(body.content);

    try {
      const parsed = JSON.parse(rawText) as unknown;
      let mergedCanonical: string;
      let remoteCanonical: string;

      if (path === 'state.json') {
        const remote = migrateState(parsed);
        remoteCanonical = canonicalizeJson(remote);
        await advanceObservedClock(this.database, remote);
        const local = await loadStateFile(this.database);
        const merged: StateFileV3 = mergeStateFiles(local, remote);
        await replaceStateFromMerged(this.database, merged);
        mergedCanonical = canonicalizeJson(merged);
      } else if (path === 'plans.json') {
        const remote = migratePlans(parsed);
        remoteCanonical = canonicalizeJson(remote);
        await advanceObservedClock(this.database, remote);
        const local = await loadPlansFile(this.database);
        const merged: PlansFileV3 = mergePlansFiles(local, remote);
        await replacePlansFromMerged(this.database, merged);
        mergedCanonical = canonicalizeJson(merged);
      } else {
        const remote = migrateLogsMonth(parsed);
        remoteCanonical = canonicalizeJson(remote);
        await advanceObservedClock(this.database, remote);
        const local = await loadLogsMonthFile(this.database, remote.month);
        const merged: LogsMonthFileV3 = mergeLogsMonthFiles(local, remote);
        await replaceLogsMonthFromMerged(this.database, merged);
        mergedCanonical = canonicalizeJson(merged);
      }

      const identicalToRemote = mergedCanonical === remoteCanonical;
      await this.database.syncFiles.put({
        path,
        sha: body.sha,
        dirty: !identicalToRemote,
        lastSyncedAt: new Date().toISOString(),
      });

      return { ok: true, remoteCanonical };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '远端数据校验失败';
      const existing = await this.database.syncFiles.get(path);
      await this.database.syncFiles.put({
        ...existing,
        path,
        dirty: existing?.dirty ?? false,
        lastError: msg,
      });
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
      const localCanonical = await this.readLocalCanonical(path);
      const localMeta = await this.database.syncFiles.get(path);

      // 若与远端规范化字节完全一致，跳过空提交
      if (remoteCanonical && localCanonical === remoteCanonical) {
        await this.database.syncFiles.put({
          ...localMeta,
          path,
          dirty: false,
          lastSyncedAt: new Date().toISOString(),
          lastError: undefined,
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
          ...(localMeta?.sha ? { sha: localMeta.sha } : {}),
        }),
      });

      if (putRes.status === 200 || putRes.status === 201) {
        const resBody = (await putRes.json()) as { content?: { sha?: string } };
        await this.database.syncFiles.put({
          path,
          sha: resBody.content?.sha ?? localMeta?.sha,
          dirty: false,
          lastSyncedAt: new Date().toISOString(),
          lastError: undefined,
        });
        return { pushed: true };
      }

      if (putRes.status === 401 || putRes.status === 403) {
        return { pushed: false, authError: true, error: 'GitHub PAT 鉴权失败，已暂停同步' };
      }

      if (putRes.status === 409) {
        // 拉取最新版本合并后重试（<= 3 次）
        const pull = await this.pullAndMergeFile(config, path);
        if (pull.authError) {
          return { pushed: false, authError: true, error: pull.error };
        }
        remoteCanonical = pull.remoteCanonical;
        continue;
      }

      const errMsg = `推送 ${path} 失败（HTTP ${putRes.status}）`;
      await this.database.syncFiles.put({
        ...localMeta,
        path,
        dirty: true,
        lastError: errMsg,
      });
      return { pushed: false, error: errMsg };
    }

    const existing = await this.database.syncFiles.get(path);
    await this.database.syncFiles.put({
      ...existing,
      path,
      dirty: true,
      lastError: `推送 ${path} 多次 409 冲突，保留待下次重试`,
    });
    return { pushed: false, error: '409 冲突重试耗尽' };
  }

  /**
   * 首次初始化新建空仓库：按顺序创建 state.json、plans.json 以及已有月度日志。
   */
  async initializeRemoteRepo(config: GitHubSyncConfig): Promise<SyncRunResult> {
    const months = await listLocalLogMonths(this.database);
    const paths = ['state.json', 'plans.json', ...months.map((m) => `logs/${m}.json`)];
    const pushedPaths: string[] = [];

    try {
      for (const path of paths) {
        const existing = await this.database.syncFiles.get(path);
        await this.database.syncFiles.put({ ...existing, path, dirty: true });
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
  }
}
