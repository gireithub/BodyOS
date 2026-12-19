import { describe, expect, it } from 'vitest';
import { createDefaultPlans, createDefaultState } from '../../catalog/defaultPlans';
import {
  diffAndStampPlans,
  mergeDailyCheckIn,
  mergeLogsMonthFiles,
  mergePlansFiles,
  mergeStateFiles,
} from '../merge';
import { canonicalizeJson } from '../serialize';
import { migrateState } from '../schemas';
import type { DailyCheckInLog, LogsMonthFile } from '../../types/models';

describe('sync/merge (CRDT properties & seed-epoch guard)', () => {
  it('epoch-zero fresh device seed NEVER overwrites existing device customized state/plans', () => {
    const macFreshState = createDefaultState(); // updatedAt = 1970-01-01T00:00:00.000Z / seed
    const iphoneState = createDefaultState();
    iphoneState.exerciseResistance['weighted-pullup'] = {
      weightKg: 7.5,
      tier: 2,
      repBonus: 0,
      updatedAt: '2026-12-08T10:00:00.000Z',
      updatedBy: 'dev-iphone',
    };

    const mergedAB = mergeStateFiles(macFreshState, iphoneState);
    const mergedBA = mergeStateFiles(iphoneState, macFreshState);

    expect(mergedAB.exerciseResistance['weighted-pullup'].weightKg).toBe(7.5);
    expect(mergedAB.exerciseResistance['weighted-pullup'].tier).toBe(2);
    // Commutativity & Idempotency
    expect(canonicalizeJson(mergedAB)).toBe(canonicalizeJson(mergedBA));
    expect(canonicalizeJson(mergeStateFiles(mergedAB, mergedAB))).toBe(canonicalizeJson(mergedAB));
  });

  it('merges morning (iPhone) and evening (Mac) check-in segments without clobbering', () => {
    const phoneCheckIn: DailyCheckInLog = {
      id: 'checkin-2026-12-09',
      date: '2026-12-09',
      updatedAt: '2026-12-09T08:00:00.000Z',
      updatedBy: 'dev-iphone',
      morning: {
        stiffness: 'better',
        updatedAt: '2026-12-09T08:00:00.000Z',
        updatedBy: 'dev-iphone',
      },
    };
    const macCheckIn: DailyCheckInLog = {
      id: 'checkin-2026-12-09',
      date: '2026-12-09',
      updatedAt: '2026-12-09T21:00:00.000Z',
      updatedBy: 'dev-mac',
      evening: {
        anklePain: 1,
        sharpPain: false,
        walkingLoad: 'long',
        updatedAt: '2026-12-09T21:00:00.000Z',
        updatedBy: 'dev-mac',
      },
    };

    const ab = mergeDailyCheckIn(phoneCheckIn, macCheckIn);
    const ba = mergeDailyCheckIn(macCheckIn, phoneCheckIn);

    expect(ab.morning?.stiffness).toBe('better');
    expect(ab.evening?.walkingLoad).toBe('long');
    expect(canonicalizeJson(ab)).toBe(canonicalizeJson(ba));
  });

  it('satisfies commutativity, associativity, and idempotency for monthly log shards', () => {
    const a: LogsMonthFile = {
      schemaVersion: 4,
      month: '2026-12',
      workouts: [],
      rehab: [
        {
          id: 'r-1',
          date: '2026-12-09',
          updatedAt: '2026-12-09T10:00:00.000Z',
          updatedBy: 'dev-a',
          moduleId: 'right-ankle',
          mode: 'daily',
          stage: 1,
          completedItemIds: ['s1-short-foot'],
        },
      ],
      checkIns: [],
      queueEvents: [],
      settlements: [],
    };
    const b: LogsMonthFile = {
      ...a,
      rehab: [
        {
          ...a.rehab[0],
          updatedAt: '2026-12-09T11:00:00.000Z',
          updatedBy: 'dev-b',
          deletedAt: '2026-12-09T11:00:00.000Z',
        },
      ],
    };
    const c: LogsMonthFile = {
      ...a,
      rehab: [
        {
          id: 'r-2',
          date: '2026-12-10',
          updatedAt: '2026-12-10T10:00:00.000Z',
          updatedBy: 'dev-c',
          moduleId: 'core-back',
          mode: 'core_quick',
          completedItemIds: [],
        },
      ],
    };

    const leftAssoc = mergeLogsMonthFiles(mergeLogsMonthFiles(a, b), c);
    const rightAssoc = mergeLogsMonthFiles(a, mergeLogsMonthFiles(b, c));
    expect(canonicalizeJson(leftAssoc)).toBe(canonicalizeJson(rightAssoc));
    expect(leftAssoc.rehab.find((r) => r.id === 'r-1')?.deletedAt).toBe(
      '2026-12-09T11:00:00.000Z',
    );
  });

  it('diffAndStampPlans stamps ONLY modified units and tombstones removed units', () => {
    const prev = createDefaultPlans();
    const edited = structuredClone(prev);
    edited.sessions.D1.name = '推（自定义名称）';
    delete edited.sessions.D5;

    const { plans: stamped, changedKeys } = diffAndStampPlans(
      prev,
      edited,
      '2026-12-09T15:00:00.000Z',
      'dev-mac',
    );

    expect(changedKeys).toContain('sessions:D1');
    expect(changedKeys).toContain('sessions:D5');
    expect(changedKeys).not.toContain('sessions:D2');
    expect(stamped.sessions.D1.updatedAt).toBe('2026-12-09T15:00:00.000Z');
    expect(stamped.sessions.D2.updatedAt).toBe(prev.sessions.D2.updatedAt);
    expect(stamped.sessions.D5.deletedAt).toBe('2026-12-09T15:00:00.000Z');

    // Merge with another device that still has old D5 → tombstone wins
    const merged = mergePlansFiles(prev, stamped);
    expect(merged.sessions.D5.deletedAt).toBe('2026-12-09T15:00:00.000Z');
  });

  it('mergePlansFiles prefers higher templateVersion seed over older seed while user edits always win', () => {
    const v6 = createDefaultPlans();
    const v5 = structuredClone(v6);
    v5.templateVersion = '2026.12.v5';
    v5.flows['acute-driving'].items = [
      { exerciseId: 'acute-mckenzie-extension', sets: 1, reps: 10 },
      { exerciseId: 'acute-hip-flexor-stretch', durationSec: 35 },
      { exerciseId: 'acute-cat-cow', sets: 1, reps: 10 },
      { exerciseId: 'acute-90-90-breathing', durationSec: 75 },
    ];

    // 交换律：无论顺序如何，v6 种子都胜过 v5 种子
    const ab = mergePlansFiles(v6, v5);
    const ba = mergePlansFiles(v5, v6);
    expect(ab.templateVersion).toBe(v6.templateVersion);
    expect(ab.flows['acute-driving'].items.length).toBe(5);
    expect(ba.flows['acute-driving'].items.length).toBe(5);
    expect(canonicalizeJson(ab)).toBe(canonicalizeJson(ba));

    // 用户真实编辑过的旧版 flow 永远胜过新版默认种子
    const userEditedV5 = structuredClone(v5);
    userEditedV5.flows['acute-driving'].updatedAt = '2026-12-10T08:00:00.000Z';
    userEditedV5.flows['acute-driving'].updatedBy = 'dev-phone';
    const mergedWithUserEdit = mergePlansFiles(v6, userEditedV5);
    expect(mergedWithUserEdit.flows['acute-driving'].items.length).toBe(4);
    expect(mergedWithUserEdit.flows['acute-driving'].updatedBy).toBe('dev-phone');
  });

  it('migrates legacy state.json without exerciseVideos and merges per-exercise video overrides with tombstones', () => {
    const legacyRaw = structuredClone(createDefaultState()) as unknown as Record<string, unknown>;
    delete legacyRaw.exerciseVideos;
    const migrated = migrateState(legacyRaw);
    expect(migrated.exerciseVideos).toEqual({});

    const phoneState = createDefaultState();
    phoneState.exerciseVideos = {
      'decline-deficit-pushup': {
        url: 'https://youtu.be/abcDEF12345?t=30',
        startSec: 30,
        updatedAt: '2026-12-09T10:00:00.000Z',
        updatedBy: 'dev-iphone',
      },
      'bulgarian-split-squat': {
        url: 'https://www.bilibili.com/video/BV1xx411c7mD',
        updatedAt: '2026-12-09T10:05:00.000Z',
        updatedBy: 'dev-iphone',
      },
    };

    const macState = createDefaultState();
    macState.exerciseVideos = {
      'decline-deficit-pushup': {
        url: 'https://youtu.be/abcDEF12345?t=30',
        startSec: 30,
        deletedAt: '2026-12-09T12:00:00.000Z',
        updatedAt: '2026-12-09T12:00:00.000Z',
        updatedBy: 'dev-mac',
      },
      'wu-open-book': {
        url: 'https://www.xiaohongshu.com/explore/999999',
        updatedAt: '2026-12-09T11:00:00.000Z',
        updatedBy: 'dev-mac',
      },
      'kneeling-db-ohp': {
        note: '纯文字攻略：核心绷紧，不挺腰',
        updatedAt: '2026-12-09T11:30:00.000Z',
        updatedBy: 'dev-mac',
      },
    };

    const mergedAB = mergeStateFiles(phoneState, macState);
    const mergedBA = mergeStateFiles(macState, phoneState);

    expect(canonicalizeJson(mergedAB)).toBe(canonicalizeJson(mergedBA));
    expect(mergedAB.exerciseVideos?.['decline-deficit-pushup']?.deletedAt).toBe(
      '2026-12-09T12:00:00.000Z',
    );
    expect(mergedAB.exerciseVideos?.['bulgarian-split-squat']?.url).toBe(
      'https://www.bilibili.com/video/BV1xx411c7mD',
    );
    expect(mergedAB.exerciseVideos?.['wu-open-book']?.url).toBe(
      'https://www.xiaohongshu.com/explore/999999',
    );
    expect(mergedAB.exerciseVideos?.['kneeling-db-ohp']?.url).toBeUndefined();
    expect(mergedAB.exerciseVideos?.['kneeling-db-ohp']?.note).toBe(
      '纯文字攻略：核心绷紧，不挺腰',
    );
    expect(migrateState(mergedAB).exerciseVideos?.['kneeling-db-ohp']?.note).toBe(
      '纯文字攻略：核心绷紧，不挺腰',
    );
  });

  it('diffAndStampPlans preserves explicit deletedAt tombstones instead of resurrecting deleted units', () => {
    const base = createDefaultPlans();
    const next = structuredClone(base);
    next.flows['warmup-d5'] = {
      ...next.flows['warmup-d5'],
      deletedAt: '2026-12-10T10:00:00.000Z',
    };
    const { plans: stamped } = diffAndStampPlans(
      base,
      next,
      '2026-12-10T12:00:00.000Z',
      'dev-mac',
    );
    expect(stamped.flows['warmup-d5'].deletedAt).toBe('2026-12-10T10:00:00.000Z');
  });
});
