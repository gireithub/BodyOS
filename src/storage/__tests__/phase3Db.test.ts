import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  BodyOSDB,
  ensureSeeded,
  saveDailyCheckInSegment,
  saveRehabLog,
} from '../db';

describe('Phase 3 Dexie storage helpers', () => {
  it('saves morning and evening check-in segments independently without overwriting the other', async () => {
    const testDb = new BodyOSDB(`BodyOS_p3_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const morningSaved = await saveDailyCheckInSegment(
      testDb,
      '2026-12-09',
      'morning',
      { stiffness: 'better' },
      Date.parse('2026-12-09T08:00:00.000Z'),
    );
    const eveningSaved = await saveDailyCheckInSegment(
      testDb,
      '2026-12-09',
      'evening',
      { anklePain: 2, sharpPain: false, walkingLoad: 'high', backComfort: 'good' },
      Date.parse('2026-12-09T21:00:00.000Z'),
    );

    expect(eveningSaved.id).toBe('checkin-2026-12-09');
    expect(eveningSaved.morning?.stiffness).toBe('better');
    expect(eveningSaved.morning?.updatedAt).toBe(morningSaved.morning?.updatedAt);
    expect(eveningSaved.evening?.anklePain).toBe(2);
    expect(eveningSaved.evening?.updatedAt).not.toBe(morningSaved.morning?.updatedAt);

    const meta = await testDb.syncFiles.get('logs/2026-12.json');
    expect(meta?.dirty).toBe(true);

    await testDb.delete();
  });

  it('persists rehab log with month shard and marks sync file dirty', async () => {
    const testDb = new BodyOSDB(`BodyOS_p3_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const saved = await saveRehabLog(
      testDb,
      {
        id: 'rehab-1',
        date: '2026-12-09',
        moduleId: 'right-ankle',
        mode: 'minimal',
        stage: 1,
        completedItemIds: ['min-short-foot', 'min-sls'],
      },
      Date.parse('2026-12-09T22:00:00.000Z'),
    );

    expect(saved.month).toBe('2026-12');
    const meta = await testDb.syncFiles.get('logs/2026-12.json');
    expect(meta?.dirty).toBe(true);

    await testDb.delete();
  });
});
