import Dexie from 'dexie';
import type { GitHubSyncConfig } from '../sync/githubSync';
import { base64ToUtf8, utf8ToBase64 } from '../sync/serialize';
import { BodyOSDB, getLocalSetting, setLocalSetting } from './db';

export type GitHubConfigSource = 'db' | 'durable' | 'legacy_v3' | 'dev_env' | 'none';

export const CREDENTIAL_STORAGE_KEY = 'bodyos.githubConfig.v1';
export const CREDENTIAL_CLEARED_KEY = 'bodyos.githubConfig.cleared.v1';
export const LEGACY_V3_DB_NAME = 'BodyOSDB_v3';
export const SYNC_CONFIG_PREFIX = 'bodyos-sync:v1:';

function getDefaultStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Private browsing or restricted storage access
  }
  return null;
}

export function normalizeGitHubConfig(raw: unknown): GitHubSyncConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const owner = typeof rec.owner === 'string' ? rec.owner.trim() : '';
  const repo = typeof rec.repo === 'string' ? rec.repo.trim() : '';
  const token = typeof rec.token === 'string' ? rec.token.trim() : '';
  const rawBranch = typeof rec.branch === 'string' ? rec.branch.trim() : '';
  const branch = rawBranch || 'main';
  const enabled = typeof rec.enabled === 'boolean' ? rec.enabled : true;

  if (!owner || !repo || !token) return null;
  return { owner, repo, branch, token, enabled };
}

export function readDurableGitHubConfig(
  storage: Storage | null = getDefaultStorage(),
): GitHubSyncConfig | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CREDENTIAL_STORAGE_KEY);
    if (!raw) return null;
    return normalizeGitHubConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeDurableGitHubConfig(
  config: GitHubSyncConfig,
  storage: Storage | null = getDefaultStorage(),
): void {
  if (!storage) return;
  const normalized = normalizeGitHubConfig(config);
  if (!normalized) return;
  try {
    storage.setItem(CREDENTIAL_STORAGE_KEY, JSON.stringify(normalized));
    storage.removeItem(CREDENTIAL_CLEARED_KEY);
  } catch {
    // Ignore quota or restricted storage errors
  }
}

export function clearDurableGitHubConfig(
  storage: Storage | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(CREDENTIAL_STORAGE_KEY);
    storage.setItem(CREDENTIAL_CLEARED_KEY, '1');
  } catch {
    // Ignore restricted storage errors
  }
}

export function isDurableConfigExplicitlyCleared(
  storage: Storage | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(CREDENTIAL_CLEARED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * 只读检查旧版 BodyOSDB_v3 中是否存在已保存的 githubConfig。
 * 严格先用 Dexie.exists 判定，绝不会无意中创建空的 BodyOSDB_v3。
 */
export async function readLegacyV3GitHubConfig(): Promise<GitHubSyncConfig | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const exists = await Dexie.exists(LEGACY_V3_DB_NAME);
    if (!exists) return null;
  } catch {
    return null;
  }

  return new Promise<GitHubSyncConfig | null>((resolve) => {
    let settled = false;
    const finish = (val: GitHubSyncConfig | null) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    try {
      const req = indexedDB.open(LEGACY_V3_DB_NAME);
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
      req.onsuccess = () => {
        const idb = req.result;
        try {
          if (!idb.objectStoreNames.contains('localSettings')) {
            idb.close();
            finish(null);
            return;
          }
          const tx = idb.transaction('localSettings', 'readonly');
          const store = tx.objectStore('localSettings');
          const getReq = store.get('githubConfig');
          getReq.onerror = () => {
            idb.close();
            finish(null);
          };
          getReq.onsuccess = () => {
            const row = getReq.result as { key?: string; value?: unknown } | undefined;
            idb.close();
            finish(normalizeGitHubConfig(row?.value));
          };
        } catch {
          try {
            idb.close();
          } catch {
            // ignore close error
          }
          finish(null);
        }
      };
    } catch {
      finish(null);
    }
  });
}

export interface ResolveGitHubConfigOptions {
  storage?: Storage | null;
  devConfig?: GitHubSyncConfig | null;
  readLegacyV3?: () => Promise<GitHubSyncConfig | null>;
}

/**
 * 启动时按优先级解析 GitHub 同步配置：
 * 1. 当前业务库 localSettings（并自动补写独立持久层）
 * 2. 独立持久层 localStorage（业务库重置或升级大版本后自动恢复）
 * 3. 若用户显式解绑过，则不再自动回填旧库或 .env.local
 * 4. 旧版 BodyOSDB_v3 只读一次性继承
 * 5. 本地开发 .env.local（仅 vite serve 注入，生产构建为 null）
 */
export async function resolveInitialGitHubConfig(
  database: BodyOSDB,
  options?: ResolveGitHubConfigOptions,
): Promise<{ config: GitHubSyncConfig | null; source: GitHubConfigSource }> {
  const storage = options && 'storage' in options ? options.storage ?? null : getDefaultStorage();

  const dbConfig = normalizeGitHubConfig(
    await getLocalSetting<GitHubSyncConfig>(database, 'githubConfig'),
  );
  if (dbConfig) {
    const durable = readDurableGitHubConfig(storage);
    if (
      !durable ||
      durable.owner !== dbConfig.owner ||
      durable.repo !== dbConfig.repo ||
      durable.branch !== dbConfig.branch ||
      durable.token !== dbConfig.token ||
      durable.enabled !== dbConfig.enabled
    ) {
      writeDurableGitHubConfig(dbConfig, storage);
    }
    return { config: dbConfig, source: 'db' };
  }

  const durableConfig = readDurableGitHubConfig(storage);
  if (durableConfig) {
    await setLocalSetting(database, 'githubConfig', durableConfig);
    return { config: durableConfig, source: 'durable' };
  }

  if (isDurableConfigExplicitlyCleared(storage)) {
    return { config: null, source: 'none' };
  }
  const dbExplicitlyCleared = await getLocalSetting<boolean>(database, 'github:explicitlyCleared');
  if (dbExplicitlyCleared) {
    return { config: null, source: 'none' };
  }

  const readLegacy = options?.readLegacyV3 ?? readLegacyV3GitHubConfig;
  const legacyConfig = normalizeGitHubConfig(await readLegacy());
  if (legacyConfig) {
    writeDurableGitHubConfig(legacyConfig, storage);
    await setLocalSetting(database, 'githubConfig', legacyConfig);
    return { config: legacyConfig, source: 'legacy_v3' };
  }

  const rawDevConfig =
    options && 'devConfig' in options
      ? options.devConfig
      : typeof __DEV_GITHUB_CONFIG__ !== 'undefined'
        ? __DEV_GITHUB_CONFIG__
        : null;
  const devConfig = normalizeGitHubConfig(rawDevConfig);
  if (devConfig) {
    writeDurableGitHubConfig(devConfig, storage);
    await setLocalSetting(database, 'githubConfig', devConfig);
    return { config: devConfig, source: 'dev_env' };
  }

  return { config: null, source: 'none' };
}

/**
 * 将同步配置编码为单行字符串，方便在本人设备（如 Mac -> iPhone）间一键粘贴导入。
 */
export function encodeGitHubConfigString(
  config: Pick<GitHubSyncConfig, 'owner' | 'repo' | 'branch' | 'token'>,
): string {
  const normalized = normalizeGitHubConfig({ ...config, enabled: true });
  if (!normalized) {
    throw new Error('请先填写完整的 GitHub 用户名、私有仓名与 PAT');
  }
  const payload = JSON.stringify({
    owner: normalized.owner,
    repo: normalized.repo,
    branch: normalized.branch,
    token: normalized.token,
  });
  return `${SYNC_CONFIG_PREFIX}${utf8ToBase64(payload)}`;
}

/**
 * 解析单行配置串（支持 bodyos-sync:v1:<base64> 或原始 JSON 对象）。
 */
export function decodeGitHubConfigString(
  raw: string,
): Omit<GitHubSyncConfig, 'enabled'> {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('请先粘贴配置串');
  }

  let jsonText = trimmed;
  if (trimmed.startsWith(SYNC_CONFIG_PREFIX)) {
    const b64 = trimmed.slice(SYNC_CONFIG_PREFIX.length).trim();
    if (!b64) {
      throw new Error('配置串内容为空，请重新复制');
    }
    try {
      jsonText = base64ToUtf8(b64);
    } catch {
      throw new Error('配置串解码失败，请确认完整复制了整行内容');
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('配置串格式无效，仅支持 bodyos-sync:v1:... 或标准 JSON');
  }

  const normalized = normalizeGitHubConfig(parsed);
  if (!normalized) {
    throw new Error('配置串缺少必要的 owner、repo 或 token 字段');
  }

  return {
    owner: normalized.owner,
    repo: normalized.repo,
    branch: normalized.branch,
    token: normalized.token,
  };
}
