import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  atomicMergeLogsMonth,
  BodyOSDB,
  ensureSeeded,
  getLocalSetting,
  loadPlansFile,
  loadStateFile,
  putStateUnit,
  saveCycleSettlement,
  setLocalSetting,
  tombstoneStateUnit,
} from '../db';
import { TEMPLATE_VERSION } from '../../catalog/defaultPlans';
import { isSeedUnit, makeSeedUnit } from '../../sync/clock';
import { mergeLogsMonthFiles } from '../../sync/merge';
import { CURRENT_SCHEMA_VERSION } from '../../types/models';

describe('Dexie storage & seed-epoch guard', () => {
  it('seeds default units with epoch-zero timestamp without advancing clock or marking dirty', async () => {
    const testDb = new BodyOSDB(`BodyOS_test_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const state = await loadStateFile(testDb);
    const plans = await loadPlansFile(testDb);
    const maxSeen = await getLocalSetting<string>(testDb, 'maxSeenClock');
    const syncFiles = await testDb.syncFiles.toArray();

    expect(isSeedUnit(state.equipment)).toBe(true);
    expect(isSeedUnit(plans.cycle)).toBe(true);
    expect(maxSeen).toBeUndefined();
    expect(syncFiles.length).toBe(0);

    await testDb.delete();
  });

  it('marks state.json dirty and advances maxSeenClock on real user edit', async () => {
    const testDb = new BodyOSDB(`BodyOS_test_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const updated = await putStateUnit(
      testDb,
      'equipment',
      {
        dumbbellStepsKg: [7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11],
        hasPullupBar: true,
        hasPushupBars: true,
        hasResistanceBand: true,
      },
      1_796_800_000_000,
    );

    const maxSeen = await getLocalSetting<string>(testDb, 'maxSeenClock');
    const meta = await testDb.syncFiles.get('state.json');

    expect(isSeedUnit(updated)).toBe(false);
    expect(maxSeen).toBe(updated.updatedAt);
    expect(meta?.dirty).toBe(true);

    await testDb.delete();
  });

  it('persists and tombstones exerciseVideos overrides in stateUnits roundtrip', async () => {
    const testDb = new BodyOSDB(`BodyOS_test_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    await putStateUnit(
      testDb,
      'exerciseVideos:decline-deficit-pushup',
      {
        url: 'https://youtu.be/abcDEF12345?t=15',
        startSec: 15,
        note: '支架深度',
      },
      1_796_800_000_000,
    );

    const loaded1 = await loadStateFile(testDb);
    expect(loaded1.exerciseVideos?.['decline-deficit-pushup']?.url).toBe(
      'https://youtu.be/abcDEF12345?t=15',
    );
    expect(loaded1.exerciseVideos?.['decline-deficit-pushup']?.deletedAt).toBeUndefined();

    const tombstoned = await tombstoneStateUnit(
      testDb,
      'exerciseVideos:decline-deficit-pushup',
      {
        url: 'https://youtu.be/abcDEF12345?t=15',
        startSec: 15,
      },
      1_796_800_060_000,
    );

    const loaded2 = await loadStateFile(testDb);
    expect(loaded2.exerciseVideos?.['decline-deficit-pushup']?.deletedAt).toBe(
      tombstoned.updatedAt,
    );

    // 验证纯笔记（无 url）的个人攻略也能正常持久化和读取
    await putStateUnit(
      testDb,
      'exerciseVideos:kneeling-db-ohp',
      {
        note: '手肘微内收，呼气上推',
      },
      1_796_800_120_000,
    );
    const loaded3 = await loadStateFile(testDb);
    expect(loaded3.exerciseVideos?.['kneeling-db-ohp']?.url).toBeUndefined();
    expect(loaded3.exerciseVideos?.['kneeling-db-ohp']?.note).toBe('手肘微内收，呼气上推');

    await testDb.delete();
  });

  it('refreshes unmodified seed planUnits on ensureSeeded while preserving user-edited units', async () => {
    const testDb = new BodyOSDB(`BodyOS_test_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    // 模拟旧版 2026.12.v5 种子急救流 + 用户手动改过的 D1 课表
    const oldAcuteSeed = makeSeedUnit({
      id: 'acute-driving',
      kind: 'acute' as const,
      items: [
        { exerciseId: 'acute-mckenzie-extension', sets: 1, reps: 10 },
        { exerciseId: 'acute-hip-flexor-stretch', durationSec: 35 },
        { exerciseId: 'acute-cat-cow', sets: 1, reps: 10 },
        { exerciseId: 'acute-90-90-breathing', durationSec: 75 },
      ],
    });
    const d1Row = await testDb.planUnits.get('sessions:D1');
    expect(d1Row).toBeDefined();
    const customizedD1 = {
      ...d1Row!.value,
      name: '推（用户自定义）',
      updatedAt: '2026-12-10T10:00:00.000Z',
      updatedBy: 'dev-user',
    };

    await testDb.planUnits.bulkPut([
      {
        key: 'flows:acute-driving',
        value: oldAcuteSeed as unknown as typeof d1Row extends { value: infer V } ? V : never,
      },
      { key: 'sessions:D1', value: customizedD1 },
    ]);
    await setLocalSetting(testDb, 'templateVersion', '2026.12.v5');

    // 重新启动 ensureSeeded：未改过的种子自动刷新，用户改过的保持不变，且不污染同步时钟
    await ensureSeeded(testDb);

    const plans = await loadPlansFile(testDb);
    expect(plans.templateVersion).toBe(TEMPLATE_VERSION);
    expect(plans.flows['acute-driving'].items.map((i) => i.exerciseId)).toEqual([
      'acute-mckenzie-extension',
      'acute-hip-flexor-stretch',
      'acute-standing-cat-cow',
      'acute-standing-figure-4',
      'acute-supported-traction-breathing',
    ]);
    expect(isSeedUnit(plans.flows['acute-driving'])).toBe(true);
    expect(plans.sessions.D1.name).toBe('推（用户自定义）');
    expect(isSeedUnit(plans.sessions.D1)).toBe(false);
    expect(await getLocalSetting<string>(testDb, 'maxSeenClock')).toBeUndefined();
    expect((await testDb.syncFiles.toArray()).length).toBe(0);

    await testDb.delete();
  });

  it('keeps auto-open enabled when versionchange closes the connection', async () => {
    const testDb = new BodyOSDB(`BodyOS_vc_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    // Simulate Dexie versionchange event firing from another tab
    testDb.on.versionchange.fire({} as IDBVersionChangeEvent);

    // Subsequent transactions must auto-reopen cleanly instead of throwing DatabaseClosedError
    const state = await loadStateFile(testDb);
    expect(state.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);

    await testDb.delete();
  });

  it('preserves winning local settlement month on cross-month settlement-cycle-N merge', async () => {
    const testDb = new BodyOSDB(`BodyOS_cross_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    // Local has newer settlement in 2026-03
    await saveCycleSettlement(
      testDb,
      { date: '2026-03-31', cycle: 1, decisions: [] },
      Date.parse('2026-04-02T10:00:00.000Z'),
    );

    // Remote has older settlement for same cycle 1 in 2026-04
    await atomicMergeLogsMonth(
      testDb,
      {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        month: '2026-04',
        workouts: [],
        rehab: [],
        checkIns: [],
        queueEvents: [],
        settlements: [
          {
            id: 'settlement-cycle-1',
            date: '2026-04-01',
            cycle: 1,
            decisions: [],
            updatedAt: '2026-04-01T08:00:00.000Z',
            updatedBy: 'dev-remote',
          },
        ],
      },
      mergeLogsMonthFiles,
      { sha: 'sha-04', syncedAt: '2026-04-02T12:00:00.000Z' },
    );

    const stored = await testDb.settlements.get('settlement-cycle-1');
    expect(stored?.date).toBe('2026-03-31');
    expect(stored?.month).toBe('2026-03');

    await testDb.delete();
  });
});
