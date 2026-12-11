import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { GitHubSyncConfig } from '../../sync/githubSync';
import { BodyOSDB, getLocalSetting, setLocalSetting } from '../db';
import {
  clearDurableGitHubConfig,
  decodeGitHubConfigString,
  encodeGitHubConfigString,
  isDurableConfigExplicitlyCleared,
  readDurableGitHubConfig,
  resolveInitialGitHubConfig,
  SYNC_CONFIG_PREFIX,
  writeDurableGitHubConfig,
} from '../githubCredentials';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

const createdDbs: BodyOSDB[] = [];

function makeTestDb(suffix: string): BodyOSDB {
  const database = new BodyOSDB(`BodyOSDB_cred_test_${suffix}_${Date.now()}_${Math.random()}`);
  createdDbs.push(database);
  return database;
}

afterEach(async () => {
  while (createdDbs.length > 0) {
    const database = createdDbs.pop();
    if (database) {
      await database.delete();
    }
  }
});

const SAMPLE_CFG: GitHubSyncConfig = {
  owner: 'alice',
  repo: 'bodyos-data',
  branch: 'main',
  token: 'test-token-123456',
  enabled: true,
};

describe('githubCredentials', () => {
  it('encodes and decodes sync config string round-trip and supports raw JSON', () => {
    const encoded = encodeGitHubConfigString(SAMPLE_CFG);
    expect(encoded.startsWith(SYNC_CONFIG_PREFIX)).toBe(true);

    const decoded = decodeGitHubConfigString(encoded);
    expect(decoded).toEqual({
      owner: 'alice',
      repo: 'bodyos-data',
      branch: 'main',
      token: 'test-token-123456',
    });

    const fromRawJson = decodeGitHubConfigString(
      JSON.stringify({ owner: 'bob', repo: 'my-data', token: 'tok-999' }),
    );
    expect(fromRawJson).toEqual({
      owner: 'bob',
      repo: 'my-data',
      branch: 'main',
      token: 'tok-999',
    });
  });

  it('rejects invalid or incomplete config strings', () => {
    expect(() => decodeGitHubConfigString('')).toThrow();
    expect(() => decodeGitHubConfigString(`${SYNC_CONFIG_PREFIX}%%%not-base64%%%`)).toThrow();
    expect(() => decodeGitHubConfigString(JSON.stringify({ owner: 'alice' }))).toThrow();
  });

  it('prefers db config and heals missing durable storage copy', async () => {
    const database = makeTestDb('db_wins');
    const storage = createMemoryStorage();
    await setLocalSetting(database, 'githubConfig', SAMPLE_CFG);

    const resolved = await resolveInitialGitHubConfig(database, {
      storage,
      devConfig: { ...SAMPLE_CFG, owner: 'dev-owner' },
      readLegacyV3: async () => ({ ...SAMPLE_CFG, owner: 'legacy-owner' }),
    });

    expect(resolved.source).toBe('db');
    expect(resolved.config?.owner).toBe('alice');
    expect(readDurableGitHubConfig(storage)?.owner).toBe('alice');
  });

  it('recovers from durable storage after simulated DB wipe/upgrade', async () => {
    const storage = createMemoryStorage();
    writeDurableGitHubConfig(SAMPLE_CFG, storage);

    const freshDb = makeTestDb('fresh_after_wipe');
    const resolved = await resolveInitialGitHubConfig(freshDb, {
      storage,
      devConfig: { ...SAMPLE_CFG, owner: 'dev-owner' },
      readLegacyV3: async () => ({ ...SAMPLE_CFG, owner: 'legacy-owner' }),
    });

    expect(resolved.source).toBe('durable');
    expect(resolved.config).toEqual(SAMPLE_CFG);
    expect(await getLocalSetting<GitHubSyncConfig>(freshDb, 'githubConfig')).toEqual(SAMPLE_CFG);
  });

  it('inherits once from legacy BodyOSDB_v3 when both db and durable storage are empty', async () => {
    const database = makeTestDb('legacy_v3');
    const storage = createMemoryStorage();
    const legacyCfg: GitHubSyncConfig = {
      owner: 'legacy-user',
      repo: 'legacy-repo',
      branch: 'main',
      token: 'legacy-token-abc',
      enabled: true,
    };

    const resolved = await resolveInitialGitHubConfig(database, {
      storage,
      devConfig: { ...SAMPLE_CFG, owner: 'dev-owner' },
      readLegacyV3: async () => legacyCfg,
    });

    expect(resolved.source).toBe('legacy_v3');
    expect(resolved.config).toEqual(legacyCfg);
    expect(readDurableGitHubConfig(storage)).toEqual(legacyCfg);
    expect(await getLocalSetting<GitHubSyncConfig>(database, 'githubConfig')).toEqual(legacyCfg);
  });

  it('falls back to dev_env when db, durable storage, and legacy_v3 are all empty', async () => {
    const database = makeTestDb('dev_env');
    const storage = createMemoryStorage();
    const devCfg: GitHubSyncConfig = {
      owner: 'dev-user',
      repo: 'dev-repo',
      branch: 'main',
      token: 'dev-token-xyz',
      enabled: true,
    };

    const resolved = await resolveInitialGitHubConfig(database, {
      storage,
      devConfig: devCfg,
      readLegacyV3: async () => null,
    });

    expect(resolved.source).toBe('dev_env');
    expect(resolved.config).toEqual(devCfg);
    expect(readDurableGitHubConfig(storage)).toEqual(devCfg);
  });

  it('does not resurrect legacy_v3 or dev_env after explicit clear until re-saved', async () => {
    const database = makeTestDb('cleared');
    const storage = createMemoryStorage();
    clearDurableGitHubConfig(storage);
    expect(isDurableConfigExplicitlyCleared(storage)).toBe(true);

    const resolved = await resolveInitialGitHubConfig(database, {
      storage,
      devConfig: SAMPLE_CFG,
      readLegacyV3: async () => SAMPLE_CFG,
    });

    expect(resolved).toEqual({ config: null, source: 'none' });

    writeDurableGitHubConfig(SAMPLE_CFG, storage);
    expect(isDurableConfigExplicitlyCleared(storage)).toBe(false);
    const afterResave = await resolveInitialGitHubConfig(database, {
      storage,
      devConfig: null,
      readLegacyV3: async () => null,
    });
    expect(afterResave.source).toBe('durable');
    expect(afterResave.config).toEqual(SAMPLE_CFG);
  });
});
