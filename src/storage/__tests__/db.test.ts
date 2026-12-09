import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BodyOSDB, ensureSeeded, getLocalSetting, loadPlansFile, loadStateFile, putStateUnit } from '../db';
import { isSeedUnit } from '../../sync/clock';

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
});
