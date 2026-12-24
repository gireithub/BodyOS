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

  it('aborts hung fetchJson on timeout and releases runExclusive lock so subsequent sync succeeds', async () => {
    const testDb = new BodyOSDB(`BodyOS_timeout_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    let callCount = 0;
    const mockFetch: typeof fetch = async (_input, init) => {
      callCount += 1;
      if (callCount === 1) {
        return await new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }
      return jsonRes(200, []);
    };

    const engine = new GitHubSyncEngine(testDb, mockFetch, {
      getTimeoutMs: 40,
      putTimeoutMs: 40,
    });
    const res1 = await engine.syncNow(CONFIG);
    expect(res1.ok).toBe(false);
    expect(res1.status).toBe('error');
    expect(res1.error).toContain('超时');

    // Lock must be released: second call succeeds cleanly
    const res2 = await engine.testConnection(CONFIG);
    expect(res2.ok).toBe(true);
    expect(res2.status).toBe('connected');

    await testDb.delete();
  });

  it('classifies HTTP 403 rate limit as transient error instead of auth_error', async () => {
    const testDb = new BodyOSDB(`BodyOS_rl_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const rateLimitEngine = new GitHubSyncEngine(testDb, async () =>
      jsonRes(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0' }),
    );
    const res = await rateLimitEngine.syncNow(CONFIG);
    expect(res.ok).toBe(false);
    expect(res.status).toBe('error');

    const realForbiddenEngine = new GitHubSyncEngine(testDb, async () =>
      jsonRes(403, { message: 'Resource not accessible by personal access token' }),
    );
    const resAuth = await realForbiddenEngine.syncNow(CONFIG);
    expect(resAuth.ok).toBe(false);
    expect(resAuth.status).toBe('auth_error');

    await testDb.delete();
  });

  it('forcePushAll overwrites remote on 409 without merging remote edits back into local DB', async () => {
    const testDb = new BodyOSDB(`BodyOS_fpush_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    await putStateUnit(
      testDb,
      'exerciseResistance:weighted-pullup',
      { weightKg: 12.5, tier: 3, repBonus: 0 },
      Date.parse('2026-12-10T10:00:00.000Z'),
    );

    const remoteStateWithNewerEdit = createDefaultState();
    remoteStateWithNewerEdit.exerciseResistance['weighted-pullup'] = {
      weightKg: 99,
      tier: 4,
      repBonus: 5,
      updatedAt: '2026-12-20T10:00:00.000Z',
      updatedBy: 'dev-remote',
    };

    let statePutAttempts = 0;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url.includes('/contents?')) {
        return jsonRes(200, [
          { name: 'state.json', path: 'state.json', sha: 'sha-old', type: 'file' },
          { name: 'plans.json', path: 'plans.json', sha: 'sha-plans-old', type: 'file' },
        ]);
      }
      if (method === 'GET' && url.includes('/contents/logs?')) {
        return jsonRes(404, {});
      }
      if (method === 'GET' && url.includes('/contents/state.json')) {
        return jsonRes(200, {
          path: 'state.json',
          sha: 'sha-refreshed',
          content: utf8ToBase64(canonicalizeJson(remoteStateWithNewerEdit)),
          encoding: 'base64',
        });
      }
      if (method === 'PUT' && url.includes('/contents/state.json')) {
        statePutAttempts += 1;
        if (statePutAttempts === 1) {
          return jsonRes(409, { message: 'sha mismatch' });
        }
        return jsonRes(200, { content: { sha: 'sha-forced-final' } });
      }
      return jsonRes(200, { content: { sha: 'sha-ok' } });
    };

    const engine = new GitHubSyncEngine(testDb, mockFetch);
    const res = await engine.forcePushAll(CONFIG);
    expect(res.ok).toBe(true);
    expect(statePutAttempts).toBe(2);

    // Local DB must NOT have been overwritten by the newer remote 99kg entry
    const localAfter = await loadStateFile(testDb);
    expect(localAfter.exerciseResistance['weighted-pullup'].weightKg).toBe(12.5);

    await testDb.delete();
  });

  it('forcePullAll stages remote files first and leaves local DB untouched if a mid-pull fetch fails', async () => {
    const testDb = new BodyOSDB(`BodyOS_fpull_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    await putStateUnit(
      testDb,
      'exerciseResistance:weighted-pullup',
      { weightKg: 15, tier: 2, repBonus: 1 },
      Date.parse('2026-12-10T10:00:00.000Z'),
    );

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/contents?')) {
        return jsonRes(200, [
          { name: 'plans.json', path: 'plans.json', sha: 'sha-p1', type: 'file' },
          { name: 'state.json', path: 'state.json', sha: 'sha-s1', type: 'file' },
        ]);
      }
      if (url.includes('/contents/logs?')) {
        return jsonRes(404, {});
      }
      if (url.includes('/contents/plans.json')) {
        return jsonRes(200, {
          path: 'plans.json',
          sha: 'sha-p1',
          content: utf8ToBase64(canonicalizeJson(createDefaultPlans())),
          encoding: 'base64',
        });
      }
      if (url.includes('/contents/state.json')) {
        return jsonRes(500, { message: 'network dropped midway' });
      }
      return jsonRes(404, {});
    };

    const engine = new GitHubSyncEngine(testDb, mockFetch);
    const res = await engine.forcePullAll(CONFIG);
    expect(res.ok).toBe(false);

    // Local state must remain completely intact!
    const localAfter = await loadStateFile(testDb);
    expect(localAfter.exerciseResistance['weighted-pullup'].weightKg).toBe(15);

    await testDb.delete();
  });

  it('includes 409-merged path in pulledPaths and accumulates pulledPaths across pendingResync passes', async () => {
    const testDb = new BodyOSDB(`BodyOS_409pull_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    await putStateUnit(
      testDb,
      'exerciseResistance:weighted-pullup',
      { weightKg: 10, tier: 1, repBonus: 0 },
      Date.parse('2026-12-10T10:00:00.000Z'),
    );
    await testDb.syncDirs.put({ path: '', etag: '"etag-root"' });
    await testDb.syncFiles.put({ path: 'state.json', sha: 'sha-stale', dirty: true, localRevision: 1 });

    const remoteState = createDefaultState();
    remoteState.exerciseResistance['db-lateral-raise'] = {
      weightKg: 7.5,
      tier: 2,
      repBonus: 1,
      updatedAt: '2026-12-12T10:00:00.000Z',
      updatedBy: 'dev-remote',
    };

    let putAttempts = 0;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url.includes('/contents?')) {
        return jsonRes(304, null);
      }
      if (method === 'GET' && url.includes('/contents/logs?')) {
        return jsonRes(404, {});
      }
      if (method === 'GET' && url.includes('/contents/state.json')) {
        return jsonRes(200, {
          path: 'state.json',
          sha: 'sha-remote-2',
          content: utf8ToBase64(canonicalizeJson(remoteState)),
          encoding: 'base64',
        });
      }
      if (method === 'PUT' && url.includes('/contents/state.json')) {
        putAttempts += 1;
        if (putAttempts === 1) {
          return jsonRes(409, { message: 'conflict' });
        }
        if (putAttempts === 2) {
          // Simulate an in-flight local edit during PUT to trigger pendingResync Pass 2
          await putStateUnit(
            testDb,
            'exerciseResistance:chinup',
            { weightKg: 5, tier: 2, repBonus: 0 },
            Date.parse('2026-12-13T10:00:00.000Z'),
          );
          return jsonRes(200, { content: { sha: 'sha-remote-3' } });
        }
        return jsonRes(200, { content: { sha: 'sha-remote-4' } });
      }
      return jsonRes(404, {});
    };

    const engine = new GitHubSyncEngine(testDb, mockFetch);
    const res = await engine.syncNow(CONFIG);
    expect(res.ok).toBe(true);
    expect(putAttempts).toBe(3);
    // Must retain 'state.json' in pulledPaths even after Pass 2 (pendingResync) returns 304!
    expect(res.pulledPaths).toContain('state.json');
    expect(res.pushedPaths).toContain('state.json');

    await testDb.delete();
  });

  it('forcePullAll aborts safely on a repo with only README.md without deleting local logs', async () => {
    const testDb = new BodyOSDB(`BodyOS_readme_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);
    await testDb.workouts.put({
      id: 'w-keep-1',
      date: '2026-12-10',
      month: '2026-12',
      session: { cycle: 1, week: 1, day: 'D1' },
      startedAt: '2026-12-10T09:00:00.000Z',
      endedAt: '2026-12-10T10:00:00.000Z',
      outcome: 'completed',
      advancesQueue: true,
      warmupDone: true,
      stretchDone: true,
      exercises: [],
      updatedAt: '2026-12-10T10:00:00.000Z',
      updatedBy: 'dev-local',
    });

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/contents?')) {
        return jsonRes(200, [
          { name: 'README.md', path: 'README.md', sha: 'sha-readme', type: 'file' },
        ]);
      }
      if (url.includes('/contents/logs?')) {
        return jsonRes(404, {});
      }
      return jsonRes(404, {});
    };

    const engine = new GitHubSyncEngine(testDb, mockFetch);
    const res = await engine.forcePullAll(CONFIG);
    expect(res.ok).toBe(false);
    expect(res.status).toBe('empty_repo');

    // Local workout log must NOT have been wiped
    expect(await testDb.workouts.get('w-keep-1')).toBeDefined();

    await testDb.delete();
  });

  it('times out cleanly when HTTP response headers arrive but res.json() stalls', async () => {
    const testDb = new BodyOSDB(`BodyOS_body_to_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const mockFetch: typeof fetch = async () =>
      ({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: () => new Promise(() => {}),
      }) as unknown as Response;

    const engine = new GitHubSyncEngine(testDb, mockFetch, { getTimeoutMs: 40, putTimeoutMs: 40 });
    const res = await engine.syncNow(CONFIG);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('超时');

    await testDb.delete();
  });
});
