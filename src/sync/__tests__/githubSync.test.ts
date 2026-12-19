import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDefaultPlans, createDefaultState } from '../../catalog/defaultPlans';
import {
  BodyOSDB,
  ensureSeeded,
  loadStateFile,
  putStateUnit,
  saveRehabLog,
  setLocalSetting,
} from '../../storage/db';
import { exportFullBackup, importBackupMerge } from '../backup';
import { GitHubSyncEngine, type GitHubSyncConfig } from '../githubSync';
import { canonicalizeJson, utf8ToBase64 } from '../serialize';

const CONFIG: GitHubSyncConfig = {
  owner: 'tester',
  repo: 'bodyos-data',
  branch: 'main',
  token: 'test-token-value',
  enabled: true,
};

function jsonRes(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(status === 304 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('sync/githubSync & backup', () => {
  it('treats logs/ 404 as normal empty state and root 404 + /repos 200 as empty_repo', async () => {
    const testDb = new BodyOSDB(`BodyOS_gh_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const emptyRepoFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/contents?')) return jsonRes(404, { message: 'This repository is empty.' });
      if (url.endsWith('/repos/tester/bodyos-data')) return jsonRes(200, { id: 1 });
      return jsonRes(404, {});
    };

    const engine = new GitHubSyncEngine(testDb, emptyRepoFetch);
    const res = await engine.syncNow(CONFIG);
    expect(res.ok).toBe(false);
    expect(res.status).toBe('empty_repo');

    await testDb.delete();
  });

  it('invokes fetchImpl with globalThis as receiver so Safari Window.fetch does not throw', async () => {
    const testDb = new BodyOSDB(`BodyOS_gh_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const strictWindowFetch: typeof fetch = async function (this: unknown, input) {
      if (this !== globalThis) {
        throw new TypeError('Can only call Window.fetch on instances of Window');
      }
      const url = String(input);
      if (url.includes('/contents?')) return jsonRes(404, { message: 'This repository is empty.' });
      if (url.endsWith('/repos/tester/bodyos-data')) return jsonRes(200, { id: 1 });
      return jsonRes(404, {});
    };

    const engine = new GitHubSyncEngine(testDb, strictWindowFetch);
    const res = await engine.syncNow(CONFIG);
    expect(res.status).toBe('empty_repo');

    await testDb.delete();
  });

  it('performs sequential PUTs, handles 409 conflict retry with CRDT merge, and handles 401 auth error', async () => {
    const testDb = new BodyOSDB(`BodyOS_gh_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    await putStateUnit(
      testDb,
      'exerciseResistance:weighted-pullup',
      { weightKg: 7.5, tier: 2, repBonus: 0 },
      Date.parse('2026-12-09T12:00:00.000Z'),
    );
    await saveRehabLog(
      testDb,
      {
        id: 'rehab-sync-1',
        date: '2026-12-09',
        moduleId: 'right-ankle',
        mode: 'daily',
        stage: 1,
        completedItemIds: ['s1-short-foot'],
      },
      Date.parse('2026-12-09T12:05:00.000Z'),
    );

    const putOrder: string[] = [];
    let statePutCalls = 0;

    // 远端 state.json 有另一台设备对侧平举的改动，首次 PUT 返回 409 触发拉取合并重试
    const remoteState = createDefaultState();
    remoteState.exerciseResistance['db-lateral-raise'] = {
      weightKg: 10,
      tier: 1,
      repBonus: 0,
      updatedAt: '2026-12-09T11:30:00.000Z',
      updatedBy: 'dev-remote',
    };

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (method === 'GET' && url.includes('/contents?')) {
        return jsonRes(
          200,
          [
            { name: 'state.json', path: 'state.json', sha: 'sha-state-0', type: 'file' },
            { name: 'plans.json', path: 'plans.json', sha: 'sha-plans-0', type: 'file' },
          ],
          { etag: '"etag-root-1"' },
        );
      }
      if (method === 'GET' && url.includes('/contents/logs?')) {
        return jsonRes(404, { message: 'Not Found' }); // 正常空态
      }
      if (method === 'GET' && url.includes('/contents/state.json')) {
        return jsonRes(200, {
          path: 'state.json',
          sha: statePutCalls === 0 ? 'sha-state-0' : 'sha-state-1',
          content: utf8ToBase64(canonicalizeJson(remoteState)),
          encoding: 'base64',
        });
      }
      if (method === 'GET' && url.includes('/contents/plans.json')) {
        const localPlans = await testDb.planUnits.toArray();
        expect(localPlans.length).toBeGreaterThan(0);
        return jsonRes(200, {
          path: 'plans.json',
          sha: 'sha-plans-0',
          content: utf8ToBase64(canonicalizeJson(createDefaultPlans())),
          encoding: 'base64',
        });
      }
      if (method === 'PUT') {
        const pathMatch = /\/contents\/(.+)$/.exec(url);
        const path = pathMatch?.[1] ?? url;
        putOrder.push(path);
        if (path === 'state.json') {
          statePutCalls += 1;
          if (statePutCalls === 1) {
            return jsonRes(409, { message: 'sha mismatch' });
          }
        }
        return jsonRes(200, { content: { sha: `sha-new-${putOrder.length}` } });
      }
      return jsonRes(404, {});
    };

    const engine = new GitHubSyncEngine(testDb, mockFetch);
    const res = await engine.syncNow(CONFIG);
    expect(res.ok).toBe(true);
    expect(res.pushedPaths).toContain('state.json');
    expect(res.pushedPaths).toContain('logs/2026-12.json');
    // 串行推送且 409 重试后两者改动均保留
    const mergedState = await loadStateFile(testDb);
    expect(mergedState.exerciseResistance['weighted-pullup'].weightKg).toBe(7.5);
    expect(mergedState.exerciseResistance['db-lateral-raise'].weightKg).toBe(10);

    // 验证 401 鉴权失败暂停同步
    const authFailEngine = new GitHubSyncEngine(testDb, async () => jsonRes(401, {}));
    const authRes = await authFailEngine.syncNow(CONFIG);
    expect(authRes.ok).toBe(false);
    expect(authRes.status).toBe('auth_error');

    await testDb.delete();
  });

  it('exports full backup without PAT and imports via CRDT merge without overwriting newer local edits', async () => {
    const dbA = new BodyOSDB(`BodyOS_bkA_${Math.random().toString(36).slice(2)}`);
    const dbB = new BodyOSDB(`BodyOS_bkB_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(dbA);
    await ensureSeeded(dbB);

    await setLocalSetting(dbA, 'githubConfig', CONFIG);
    await putStateUnit(
      dbA,
      'exerciseResistance:weighted-pullup',
      { weightKg: 7.5, tier: 2, repBonus: 0 },
      Date.parse('2026-12-09T10:00:00.000Z'),
    );

    const exported = await exportFullBackup(dbA);
    expect(exported).not.toContain('test-token-value');
    expect(exported).not.toContain('githubConfig');

    // dbB 有更新的侧平举改动，导入 dbA 备份后两侧改动应共存
    await putStateUnit(
      dbB,
      'exerciseResistance:db-lateral-raise',
      { weightKg: 10, tier: 1, repBonus: 0 },
      Date.parse('2026-12-09T11:00:00.000Z'),
    );

    await importBackupMerge(dbB, exported);
    const mergedB = await loadStateFile(dbB);
    expect(mergedB.exerciseResistance['weighted-pullup'].weightKg).toBe(7.5);
    expect(mergedB.exerciseResistance['db-lateral-raise'].weightKg).toBe(10);
    const stateMetaB = await dbB.syncFiles.get('state.json');
    expect(stateMetaB?.dirty).toBe(true);

    await dbA.delete();
    await dbB.delete();
  });

  it('preserves dirty flag and auto-resyncs when a local edit happens while PUT is in flight', async () => {
    const testDb = new BodyOSDB(`BodyOS_inflight_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);
    await putStateUnit(
      testDb,
      'exerciseResistance:weighted-pullup',
      { weightKg: 7.5, tier: 1, repBonus: 0 },
      Date.parse('2026-12-09T10:00:00.000Z'),
    );

    let statePutCount = 0;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url.includes('/contents?')) {
        return jsonRes(200, [
          { name: 'state.json', path: 'state.json', sha: 'sha-state-init', type: 'file' },
          { name: 'plans.json', path: 'plans.json', sha: 'sha-plans-init', type: 'file' },
        ]);
      }
      if (method === 'GET' && url.includes('/contents/logs?')) {
        return jsonRes(404, {});
      }
      if (method === 'GET' && url.includes('/contents/state.json')) {
        return jsonRes(200, {
          path: 'state.json',
          sha: 'sha-state-init',
          content: utf8ToBase64(canonicalizeJson(createDefaultState())),
          encoding: 'base64',
        });
      }
      if (method === 'GET' && url.includes('/contents/plans.json')) {
        return jsonRes(200, {
          path: 'plans.json',
          sha: 'sha-plans-init',
          content: utf8ToBase64(canonicalizeJson(createDefaultPlans())),
          encoding: 'base64',
        });
      }
      if (method === 'PUT' && url.includes('/contents/state.json')) {
        statePutCount += 1;
        if (statePutCount === 1) {
          // 模拟首次 PUT 正在网络传输期间，用户立刻在本地改了第 2 个动作
          await putStateUnit(
            testDb,
            'exerciseResistance:db-lateral-raise',
            { weightKg: 10, tier: 2, repBonus: 0 },
            Date.parse('2026-12-09T10:01:00.000Z'),
          );
        }
        return jsonRes(200, { content: { sha: `sha-state-after-${statePutCount}` } });
      }
      return jsonRes(200, { content: { sha: 'sha-other' } });
    };

    const engine = new GitHubSyncEngine(testDb, mockFetch);
    const res = await engine.syncNow(CONFIG);
    expect(res.ok).toBe(true);
    // 第一次 PUT 期间的新编辑不能被误清 dirty，必须自动补推第二次 PUT
    expect(statePutCount).toBe(2);
    const meta = await testDb.syncFiles.get('state.json');
    expect(meta?.dirty).toBe(false);

    await testDb.delete();
  });

  it('testConnection distinguishes connected, empty_repo, and auth_error', async () => {
    const testDb = new BodyOSDB(`BodyOS_conn_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const okEngine = new GitHubSyncEngine(testDb, async (input) => {
      const url = String(input);
      if (url.includes('/contents?')) return jsonRes(200, []);
      return jsonRes(200, { default_branch: 'main' });
    });
    expect((await okEngine.testConnection(CONFIG)).status).toBe('connected');

    const emptyEngine = new GitHubSyncEngine(testDb, async (input) => {
      const url = String(input);
      if (url.includes('/contents?')) return jsonRes(404, {});
      return jsonRes(200, { default_branch: 'main' });
    });
    expect((await emptyEngine.testConnection(CONFIG)).status).toBe('empty_repo');

    const authEngine = new GitHubSyncEngine(testDb, async () => jsonRes(401, {}));
    expect((await authEngine.testConnection(CONFIG)).status).toBe('auth_error');

    await testDb.delete();
  });

  it('does not persist directory ETag when a file pull fails and records lastError for self-healing', async () => {
    const testDb = new BodyOSDB(`BodyOS_etag_fail_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    let failStatePull = true;
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/contents?ref=')) {
        return new Response(
          JSON.stringify([{ name: 'state.json', path: 'state.json', sha: 'sha-s1', type: 'file' }]),
          { status: 200, headers: { 'Content-Type': 'application/json', etag: '"etag-root-1"' } },
        );
      }
      if (url.includes('/contents/logs?ref=')) {
        return jsonRes(404, {});
      }
      if (url.includes('/contents/state.json')) {
        if (failStatePull) {
          return jsonRes(500, { message: 'boom' });
        }
        const remoteState = createDefaultState();
        remoteState.profile = {
          bodyWeightKg: 72,
          updatedAt: '2026-12-18T10:00:00.000Z',
          updatedBy: 'dev-remote',
        };
        return jsonRes(200, {
          path: 'state.json',
          sha: 'sha-s1',
          content: utf8ToBase64(canonicalizeJson(remoteState)),
          encoding: 'base64',
        });
      }
      return jsonRes(200, { content: { sha: 'sha-ok' } });
    };

    const engine = new GitHubSyncEngine(testDb, mockFetch);
    const res1 = await engine.syncNow(CONFIG);
    expect(res1.ok).toBe(false);
    // Root ETag must NOT have been persisted since state.json pull failed
    expect(await testDb.syncDirs.get('')).toBeUndefined();
    expect((await testDb.syncFiles.get('state.json'))?.lastError).toBeTruthy();

    // Next sync after recovery pulls cleanly and persists ETag
    failStatePull = false;
    const res2 = await engine.syncNow(CONFIG);
    expect(res2.ok).toBe(true);
    expect(res2.pulledPaths).toContain('state.json');
    expect((await testDb.syncDirs.get(''))?.etag).toBe('"etag-root-1"');

    await testDb.delete();
  });
});
