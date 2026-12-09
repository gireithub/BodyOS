import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  BodyOSDB,
  ensureSeeded,
  pruneExpiredDrafts,
  saveActiveSessionDraft,
  saveCycleSettlement,
  saveQueueEvent,
} from '../db';

describe('Phase 2 Dexie storage helpers', () => {
  it('writes queueEvent and deterministic settlement ID and marks month shard dirty', async () => {
    const testDb = new BodyOSDB(`BodyOS_p2_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    await saveQueueEvent(
      testDb,
      {
        id: 'jump-1',
        date: '2026-12-09',
        type: 'jump',
        target: { cycle: 1, week: 2, day: 'D3' },
      },
      Date.parse('2026-12-09T10:00:00.000Z'),
    );

    const settled = await saveCycleSettlement(
      testDb,
      {
        date: '2026-12-30',
        cycle: 1,
        decisions: [],
      },
      Date.parse('2026-12-30T10:00:00.000Z'),
    );

    expect(settled.id).toBe('settlement-cycle-1');
    const syncMeta = await testDb.syncFiles.get('logs/2026-12.json');
    expect(syncMeta?.dirty).toBe(true);

    await testDb.delete();
  });

  it('prunes expired drafts while keeping unexpired slots intact', async () => {
    const testDb = new BodyOSDB(`BodyOS_p2_${Math.random().toString(36).slice(2)}`);
    await ensureSeeded(testDb);

    const now = Date.parse('2026-12-09T20:00:00.000Z');
    await saveActiveSessionDraft(testDb, {
      slot: 'workout',
      kind: 'workout',
      startedAt: '2026-12-09T06:00:00.000Z',
      updatedAt: '2026-12-09T06:10:00.000Z',
      expiresAt: '2026-12-09T18:00:00.000Z', // expired
      payload: {},
    });
    await saveActiveSessionDraft(testDb, {
      slot: 'rehab:right-ankle',
      kind: 'rehab',
      startedAt: '2026-12-09T19:00:00.000Z',
      updatedAt: '2026-12-09T19:05:00.000Z',
      expiresAt: '2026-12-10T07:00:00.000Z', // valid
      payload: {},
    });

    const pruned = await pruneExpiredDrafts(testDb, now);
    expect(pruned).toEqual(['workout']);
    const remaining = await testDb.activeSessions.toArray();
    expect(remaining.map((r) => r.slot)).toEqual(['rehab:right-ankle']);

    await testDb.delete();
  });
});
