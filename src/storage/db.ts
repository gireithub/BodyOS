import Dexie, { type Table } from 'dexie';
import { createDefaultPlans, createDefaultState, TEMPLATE_VERSION } from '../catalog/defaultPlans';
import { generateDeviceId, isSeedUnit, nextHlc, toMonthKey } from '../sync/clock';
import { compareTemplateVersion } from '../sync/merge';
import { canonicalizeJson } from '../sync/serialize';
import {
  CURRENT_SCHEMA_VERSION,
  type ActiveSessionDraft,
  type CycleSettlement,
  type DailyCheckInLog,
  type ISO,
  type LocalSettingRow,
  type LogsMonthFile,
  type PlansFile,
  type QueueEvent,
  type RehabLog,
  type StateFile,
  type SyncDirMeta,
  type SyncFileMeta,
  type Unit,
  type WorkoutLog,
} from '../types/models';

export interface UnitRow {
  key: string;
  value: Unit & Record<string, unknown>;
}

export interface StoredWorkout extends WorkoutLog {
  month: string;
}

export interface StoredRehabLog extends RehabLog {
  month: string;
}

export interface StoredCheckIn extends DailyCheckInLog {
  month: string;
}

export interface StoredQueueEvent extends QueueEvent {
  month: string;
}

export interface StoredSettlement extends CycleSettlement {
  month: string;
}

export class BodyOSDB extends Dexie {
  workouts!: Table<StoredWorkout, string>;
  rehabLogs!: Table<StoredRehabLog, string>;
  checkIns!: Table<StoredCheckIn, string>;
  queueEvents!: Table<StoredQueueEvent, string>;
  settlements!: Table<StoredSettlement, string>;
  stateUnits!: Table<UnitRow, string>;
  planUnits!: Table<UnitRow, string>;
  syncFiles!: Table<SyncFileMeta, string>;
  syncDirs!: Table<SyncDirMeta, string>;
  localSettings!: Table<LocalSettingRow, string>;
  activeSessions!: Table<ActiveSessionDraft, string>;

  constructor(name = 'BodyOSDB_v4') {
    super(name);
    this.version(1).stores({
      workouts: 'id, date, month, updatedAt',
      rehabLogs: 'id, date, month, updatedAt',
      checkIns: 'id, date, month, updatedAt',
      queueEvents: 'id, date, month, updatedAt',
      settlements: 'id, date, month, updatedAt',
      stateUnits: 'key',
      planUnits: 'key',
      syncFiles: 'path',
      syncDirs: 'path',
      localSettings: 'key',
      activeSessions: 'slot',
    });

    this.on('versionchange', () => {
      // 其他标签页升级 schema 时释放连接，同时保留 disableAutoOpen: false 允许后续事务自动重连
      this.close({ disableAutoOpen: false });
    });
    this.on('blocked', () => {
      // 静默捕获阻塞事件，防止未处理异常中断应用
    });
  }
}

export const db = new BodyOSDB();

let cachedDefaultState: StateFile | null = null;
let cachedDefaultPlans: PlansFile | null = null;

function getDefaultStateTemplate(): StateFile {
  if (!cachedDefaultState) {
    cachedDefaultState = createDefaultState();
  }
  return cachedDefaultState;
}

function getDefaultPlansTemplate(): PlansFile {
  if (!cachedDefaultPlans) {
    cachedDefaultPlans = createDefaultPlans();
  }
  return cachedDefaultPlans;
}

export function flattenStateToUnits(state: StateFile): UnitRow[] {
  const rows: UnitRow[] = [
    { key: 'profile', value: state.profile as unknown as Unit & Record<string, unknown> },
    { key: 'equipment', value: state.equipment as unknown as Unit & Record<string, unknown> },
    { key: 'syncedPrefs', value: state.syncedPrefs as unknown as Unit & Record<string, unknown> },
  ];
  for (const [id, val] of Object.entries(state.exerciseResistance)) {
    rows.push({
      key: `exerciseResistance:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(state.rehabStates)) {
    rows.push({
      key: `rehabStates:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(state.exerciseVideos ?? {})) {
    rows.push({
      key: `exerciseVideos:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  return rows;
}

export function flattenPlansToUnits(plans: PlansFile): UnitRow[] {
  const rows: UnitRow[] = [
    { key: 'cycle', value: plans.cycle as unknown as Unit & Record<string, unknown> },
    { key: 'tierRules', value: plans.tierRules as unknown as Unit & Record<string, unknown> },
  ];
  for (const [id, val] of Object.entries(plans.sessions)) {
    rows.push({
      key: `sessions:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(plans.flows)) {
    rows.push({
      key: `flows:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(plans.rehabModules)) {
    rows.push({
      key: `rehabModules:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(plans.customExercises)) {
    rows.push({
      key: `customExercises:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  return rows;
}

export async function getLocalSetting<T>(
  database: BodyOSDB,
  key: string,
): Promise<T | undefined> {
  const row = await database.localSettings.get(key);
  return row ? (row.value as T) : undefined;
}

export async function setLocalSetting<T>(
  database: BodyOSDB,
  key: string,
  value: T,
): Promise<void> {
  await database.localSettings.put({ key, value });
}

export async function getOrCreateDeviceId(database: BodyOSDB = db): Promise<string> {
  const existing = await getLocalSetting<string>(database, 'deviceId');
  if (existing) return existing;
  const created = generateDeviceId();
  await setLocalSetting(database, 'deviceId', created);
  return created;
}

/**
 * 必须在已包含 localSettings 的 Dexie rw 事务内调用，保证并发写入时 HLC 严格单调递增。
 */
async function stampNextClockInTx(
  database: BodyOSDB,
  nowMs?: number,
): Promise<{ updatedAt: string; updatedBy: string }> {
  const [deviceRow, maxSeenRow] = await Promise.all([
    database.localSettings.get('deviceId'),
    database.localSettings.get('maxSeenClock'),
  ]);
  let deviceId = deviceRow?.value as string | undefined;
  if (!deviceId) {
    deviceId = generateDeviceId();
    await database.localSettings.put({ key: 'deviceId', value: deviceId });
  }
  const maxSeen = maxSeenRow?.value as string | undefined;
  const updatedAt = nextHlc(nowMs, maxSeen);
  await database.localSettings.put({ key: 'maxSeenClock', value: updatedAt });
  return { updatedAt, updatedBy: deviceId };
}

export async function stampNextClock(
  database: BodyOSDB = db,
  nowMs?: number,
): Promise<{ updatedAt: string; updatedBy: string }> {
  return database.transaction('rw', database.localSettings, async () =>
    stampNextClockInTx(database, nowMs),
  );
}

/**
 * 标记文件为 dirty 并原子递增 localRevision，用于防止 PUT in-flight 期间的新编辑被误清 dirty。
 */
export async function markSyncFileDirty(
  database: BodyOSDB,
  path: string,
): Promise<SyncFileMeta> {
  return database.transaction('rw', database.syncFiles, async () => {
    const existing = await database.syncFiles.get(path);
    const nextRev = (existing?.localRevision ?? 0) + 1;
    const nextMeta: SyncFileMeta = {
      ...existing,
      path,
      dirty: true,
      localRevision: nextRev,
    };
    await database.syncFiles.put(nextMeta);
    return nextMeta;
  });
}

/**
 * 首次初始化：写入零纪元种子单元（1970-01-01T00:00:00.000Z / seed），
 * 绝不推进 maxSeenClock，也绝不标记 syncFiles dirty，防止新设备绑定时覆盖云端数据。
 */
export async function ensureSeeded(database: BodyOSDB = db): Promise<void> {
  await getOrCreateDeviceId(database);
  const [stateCount, planCount] = await Promise.all([
    database.stateUnits.count(),
    database.planUnits.count(),
  ]);

  if (stateCount === 0) {
    const defaultState = createDefaultState();
    await database.stateUnits.bulkPut(flattenStateToUnits(defaultState));
  } else {
    const existingRows = await database.stateUnits.toArray();
    const existingMap = new Map(existingRows.map((row) => [row.key, row]));
    const defaultUnits = flattenStateToUnits(createDefaultState());
    const toRefresh = defaultUnits.filter((unit) => {
      const existing = existingMap.get(unit.key);
      return !existing || isSeedUnit(existing.value);
    });
    if (toRefresh.length > 0) {
      await database.stateUnits.bulkPut(toRefresh);
    }
  }

  if (planCount === 0) {
    const defaultPlans = createDefaultPlans();
    await database.planUnits.bulkPut(flattenPlansToUnits(defaultPlans));
    await setLocalSetting(database, 'templateVersion', TEMPLATE_VERSION);
  } else {
    const existingRows = await database.planUnits.toArray();
    const existingMap = new Map(existingRows.map((row) => [row.key, row]));
    const defaultPlans = createDefaultPlans();
    const defaultUnits = flattenPlansToUnits(defaultPlans);
    const toRefresh = defaultUnits.filter((unit) => {
      const existing = existingMap.get(unit.key);
      return !existing || isSeedUnit(existing.value);
    });
    if (toRefresh.length > 0) {
      await database.planUnits.bulkPut(toRefresh);
    }
    const storedVersion = await getLocalSetting<string>(database, 'templateVersion');
    if (!storedVersion || compareTemplateVersion(storedVersion, TEMPLATE_VERSION) < 0) {
      await setLocalSetting(database, 'templateVersion', TEMPLATE_VERSION);
    }
  }
}

function hydrateStateFromRows(rows: UnitRow[]): StateFile {
  const base = getDefaultStateTemplate();
  const exerciseResistance: StateFile['exerciseResistance'] = { ...base.exerciseResistance };
  const rehabStates: StateFile['rehabStates'] = { ...base.rehabStates };
  const exerciseVideos: NonNullable<StateFile['exerciseVideos']> = {
    ...(base.exerciseVideos ?? {}),
  };
  let profile = base.profile;
  let equipment = base.equipment;
  let syncedPrefs = base.syncedPrefs;

  for (const row of rows) {
    if (row.key === 'profile') {
      profile = row.value as unknown as StateFile['profile'];
    } else if (row.key === 'equipment') {
      equipment = row.value as unknown as StateFile['equipment'];
    } else if (row.key === 'syncedPrefs') {
      syncedPrefs = row.value as unknown as StateFile['syncedPrefs'];
    } else if (row.key.startsWith('exerciseResistance:')) {
      const id = row.key.slice('exerciseResistance:'.length);
      exerciseResistance[id] = row.value as unknown as StateFile['exerciseResistance'][string];
    } else if (row.key.startsWith('rehabStates:')) {
      const id = row.key.slice('rehabStates:'.length);
      rehabStates[id] = row.value as unknown as StateFile['rehabStates'][string];
    } else if (row.key.startsWith('exerciseVideos:')) {
      const id = row.key.slice('exerciseVideos:'.length);
      exerciseVideos[id] = row.value as unknown as NonNullable<
        StateFile['exerciseVideos']
      >[string];
    }
  }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile,
    equipment,
    exerciseResistance,
    rehabStates,
    syncedPrefs,
    exerciseVideos,
  };
}

export async function loadStateFile(database: BodyOSDB = db): Promise<StateFile> {
  const rows = await database.stateUnits.toArray();
  return hydrateStateFromRows(rows);
}

function hydratePlansFromRows(rows: UnitRow[], templateVersion: string): PlansFile {
  const base = getDefaultPlansTemplate();
  const sessions: PlansFile['sessions'] = {};
  const flows: PlansFile['flows'] = {};
  const rehabModules: PlansFile['rehabModules'] = {};
  const customExercises: PlansFile['customExercises'] = {};
  let cycle = base.cycle;
  let tierRules = base.tierRules;

  for (const row of rows) {
    if (row.key === 'cycle') {
      cycle = row.value as unknown as PlansFile['cycle'];
    } else if (row.key === 'tierRules') {
      tierRules = row.value as unknown as PlansFile['tierRules'];
    } else if (row.key.startsWith('sessions:')) {
      const id = row.key.slice('sessions:'.length);
      sessions[id] = row.value as unknown as PlansFile['sessions'][string];
    } else if (row.key.startsWith('flows:')) {
      const id = row.key.slice('flows:'.length);
      flows[id] = row.value as unknown as PlansFile['flows'][string];
    } else if (row.key.startsWith('rehabModules:')) {
      const id = row.key.slice('rehabModules:'.length);
      rehabModules[id] = row.value as unknown as PlansFile['rehabModules'][string];
    } else if (row.key.startsWith('customExercises:')) {
      const id = row.key.slice('customExercises:'.length);
      customExercises[id] = row.value as unknown as PlansFile['customExercises'][string];
    }
  }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    templateVersion,
    cycle,
    sessions: Object.keys(sessions).length > 0 ? sessions : base.sessions,
    flows: Object.keys(flows).length > 0 ? flows : base.flows,
    rehabModules: Object.keys(rehabModules).length > 0 ? rehabModules : base.rehabModules,
    tierRules,
    customExercises,
  };
}

export async function loadPlansFile(database: BodyOSDB = db): Promise<PlansFile> {
  const [rows, storedVer] = await Promise.all([
    database.planUnits.toArray(),
    getLocalSetting<string>(database, 'templateVersion'),
  ]);
  return hydratePlansFromRows(rows, storedVer ?? TEMPLATE_VERSION);
}

export async function putStateUnit<T extends object>(
  database: BodyOSDB,
  key: string,
  payload: T,
  nowMs?: number,
): Promise<T & Unit> {
  return database.transaction(
    'rw',
    database.localSettings,
    database.stateUnits,
    database.syncFiles,
    async () => {
      const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
      const unit: T & Unit = { ...payload, updatedAt, updatedBy };
      await database.stateUnits.put({
        key,
        value: unit as unknown as Unit & Record<string, unknown>,
      });
      await markSyncFileDirty(database, 'state.json');
      return unit;
    },
  );
}

export async function tombstoneStateUnit<T extends object>(
  database: BodyOSDB,
  key: string,
  payload: T,
  nowMs?: number,
): Promise<T & Unit> {
  return database.transaction(
    'rw',
    database.localSettings,
    database.stateUnits,
    database.syncFiles,
    async () => {
      const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
      const unit: T & Unit = { ...payload, updatedAt, updatedBy, deletedAt: updatedAt };
      await database.stateUnits.put({
        key,
        value: unit as unknown as Unit & Record<string, unknown>,
      });
      await markSyncFileDirty(database, 'state.json');
      return unit;
    },
  );
}

export async function putStateUnitsBatch(
  database: BodyOSDB,
  entries: Array<{ key: string; payload: object }>,
  nowMs?: number,
): Promise<Map<string, Unit & Record<string, unknown>>> {
  if (entries.length === 0) return new Map();
  return database.transaction(
    'rw',
    database.localSettings,
    database.stateUnits,
    database.syncFiles,
    async () => {
      const written = new Map<string, Unit & Record<string, unknown>>();
      const rows: UnitRow[] = [];
      for (const entry of entries) {
        const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
        const unit = {
          ...(entry.payload as Record<string, unknown>),
          updatedAt,
          updatedBy,
        } as Unit & Record<string, unknown>;
        rows.push({ key: entry.key, value: unit });
        written.set(entry.key, unit);
      }
      await database.stateUnits.bulkPut(rows);
      await markSyncFileDirty(database, 'state.json');
      return written;
    },
  );
}

/**
 * 原子提交周期结算：在单个 Dexie rw 事务内同时写入结算记录与所有动作负重档位变更，
 * 杜绝中途失败造成结算日志已落盘但部分动作未晋升的半提交状态。
 */
export async function commitCycleSettlementTransaction(
  database: BodyOSDB,
  settlement: Omit<CycleSettlement, 'id' | 'updatedAt' | 'updatedBy'>,
  resistanceUpdates: Array<{ exerciseId: string; payload: object }>,
  nowMs?: number,
): Promise<{
  record: StoredSettlement;
  writtenUnits: Map<string, Unit & Record<string, unknown>>;
}> {
  const month = toMonthKey(settlement.date);
  const id = `settlement-cycle-${settlement.cycle}`;
  return database.transaction(
    'rw',
    [database.localSettings, database.settlements, database.stateUnits, database.syncFiles],
    async () => {
      const settlementClock = await stampNextClockInTx(database, nowMs);
      const record: StoredSettlement = {
        ...settlement,
        id,
        month,
        updatedAt: settlementClock.updatedAt,
        updatedBy: settlementClock.updatedBy,
      };
      await database.settlements.put(record);
      await markSyncFileDirty(database, `logs/${month}.json`);

      const writtenUnits = new Map<string, Unit & Record<string, unknown>>();
      if (resistanceUpdates.length > 0) {
        const rows: UnitRow[] = [];
        for (const item of resistanceUpdates) {
          const clock = await stampNextClockInTx(database, nowMs);
          const unit = {
            ...(item.payload as Record<string, unknown>),
            updatedAt: clock.updatedAt,
            updatedBy: clock.updatedBy,
          } as Unit & Record<string, unknown>;
          const key = `exerciseResistance:${item.exerciseId}`;
          rows.push({ key, value: unit });
          writtenUnits.set(item.exerciseId, unit);
        }
        await database.stateUnits.bulkPut(rows);
        await markSyncFileDirty(database, 'state.json');
      }

      return { record, writtenUnits };
    },
  );
}

/**
 * 原子提交首次引导配置（profile + equipment + 初始动作负重 + onboardingDone）。
 */
export async function commitOnboardingTransaction(
  database: BodyOSDB,
  entries: Array<{ key: string; payload: object }>,
  nowMs?: number,
): Promise<Map<string, Unit & Record<string, unknown>>> {
  return database.transaction(
    'rw',
    [database.localSettings, database.stateUnits, database.syncFiles],
    async () => {
      const written = new Map<string, Unit & Record<string, unknown>>();
      const rows: UnitRow[] = [];
      for (const entry of entries) {
        const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
        const unit = {
          ...(entry.payload as Record<string, unknown>),
          updatedAt,
          updatedBy,
        } as Unit & Record<string, unknown>;
        rows.push({ key: entry.key, value: unit });
        written.set(entry.key, unit);
      }
      if (rows.length > 0) {
        await database.stateUnits.bulkPut(rows);
        await markSyncFileDirty(database, 'state.json');
      }
      await database.localSettings.put({ key: 'onboardingDone', value: true });
      return written;
    },
  );
}

export async function putPlanUnit<T extends object>(
  database: BodyOSDB,
  key: string,
  payload: T,
  nowMs?: number,
): Promise<T & Unit> {
  return database.transaction(
    'rw',
    database.localSettings,
    database.planUnits,
    database.syncFiles,
    async () => {
      const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
      const unit: T & Unit = { ...payload, updatedAt, updatedBy };
      await database.planUnits.put({
        key,
        value: unit as unknown as Unit & Record<string, unknown>,
      });
      await markSyncFileDirty(database, 'plans.json');
      return unit;
    },
  );
}

export async function saveWorkoutLog(
  database: BodyOSDB,
  log: Omit<WorkoutLog, 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredWorkout> {
  const month = toMonthKey(log.date);
  return database.transaction(
    'rw',
    database.localSettings,
    database.workouts,
    database.syncFiles,
    async () => {
      const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
      const record: StoredWorkout = { ...log, month, updatedAt, updatedBy };
      await database.workouts.put(record);
      await markSyncFileDirty(database, `logs/${month}.json`);
      return record;
    },
  );
}

export async function softDeleteWorkoutLog(
  database: BodyOSDB,
  id: string,
  nowMs?: number,
): Promise<StoredWorkout | null> {
  return database.transaction(
    'rw',
    database.localSettings,
    database.workouts,
    database.syncFiles,
    async () => {
      const existing = await database.workouts.get(id);
      if (!existing) return null;
      const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
      const next: StoredWorkout = {
        ...existing,
        updatedAt,
        updatedBy,
        deletedAt: updatedAt,
      };
      await database.workouts.put(next);
      await markSyncFileDirty(database, `logs/${existing.month}.json`);
      return next;
    },
  );
}

export async function saveQueueEvent(
  database: BodyOSDB,
  event: Omit<QueueEvent, 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredQueueEvent> {
  const month = toMonthKey(event.date);
  return database.transaction(
    'rw',
    database.localSettings,
    database.queueEvents,
    database.syncFiles,
    async () => {
      const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
      const record: StoredQueueEvent = { ...event, month, updatedAt, updatedBy };
      await database.queueEvents.put(record);
      await markSyncFileDirty(database, `logs/${month}.json`);
      return record;
    },
  );
}

export async function saveCycleSettlement(
  database: BodyOSDB,
  settlement: Omit<CycleSettlement, 'id' | 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredSettlement> {
  const month = toMonthKey(settlement.date);
  const id = `settlement-cycle-${settlement.cycle}`;
  return database.transaction(
    'rw',
    database.localSettings,
    database.settlements,
    database.syncFiles,
    async () => {
      const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
      const record: StoredSettlement = { ...settlement, id, month, updatedAt, updatedBy };
      await database.settlements.put(record);
      await markSyncFileDirty(database, `logs/${month}.json`);
      return record;
    },
  );
}

export async function saveRehabLog(
  database: BodyOSDB,
  log: Omit<RehabLog, 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredRehabLog> {
  const month = toMonthKey(log.date);
  return database.transaction(
    'rw',
    database.localSettings,
    database.rehabLogs,
    database.syncFiles,
    async () => {
      const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
      const record: StoredRehabLog = { ...log, month, updatedAt, updatedBy };
      await database.rehabLogs.put(record);
      await markSyncFileDirty(database, `logs/${month}.json`);
      return record;
    },
  );
}

export async function saveDailyCheckInSegment(
  database: BodyOSDB,
  date: string,
  segment: 'morning' | 'evening',
  data:
    | Omit<NonNullable<DailyCheckInLog['morning']>, 'updatedAt' | 'updatedBy'>
    | Omit<NonNullable<DailyCheckInLog['evening']>, 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredCheckIn> {
  const id = `checkin-${date}`;
  const month = toMonthKey(date);
  return database.transaction(
    'rw',
    database.localSettings,
    database.checkIns,
    database.syncFiles,
    async () => {
      const { updatedAt, updatedBy } = await stampNextClockInTx(database, nowMs);
      const existing = await database.checkIns.get(id);
      const nextRecord: StoredCheckIn = {
        id,
        date,
        month,
        updatedAt,
        updatedBy,
        ...(existing?.morning ? { morning: existing.morning } : {}),
        ...(existing?.evening ? { evening: existing.evening } : {}),
        ...(segment === 'morning'
          ? {
              morning: {
                ...(data as Omit<NonNullable<DailyCheckInLog['morning']>, 'updatedAt' | 'updatedBy'>),
                updatedAt,
                updatedBy,
              },
            }
          : {
              evening: {
                ...(data as Omit<NonNullable<DailyCheckInLog['evening']>, 'updatedAt' | 'updatedBy'>),
                updatedAt,
                updatedBy,
              },
            }),
      };
      await database.checkIns.put(nextRecord);
      await markSyncFileDirty(database, `logs/${month}.json`);
      return nextRecord;
    },
  );
}

export async function saveActiveSessionDraft(
  database: BodyOSDB,
  draft: ActiveSessionDraft,
): Promise<void> {
  await database.activeSessions.put(draft);
}

export async function deleteActiveSessionDraft(
  database: BodyOSDB,
  slot: string,
): Promise<void> {
  await database.activeSessions.delete(slot);
}

export async function pruneExpiredDrafts(
  database: BodyOSDB = db,
  nowMs: number = Date.now(),
): Promise<string[]> {
  const all = await database.activeSessions.toArray();
  const expiredSlots: string[] = [];
  for (const draft of all) {
    const exp = Date.parse(draft.expiresAt);
    if (!Number.isFinite(exp) || exp <= nowMs) {
      expiredSlots.push(draft.slot);
    }
  }
  if (expiredSlots.length > 0) {
    await database.activeSessions.bulkDelete(expiredSlots);
  }
  return expiredSlots;
}

export async function loadLogsMonthFile(
  database: BodyOSDB,
  month: string,
): Promise<LogsMonthFile> {
  const [workouts, rehab, checkIns, queueEvents, settlements] = await Promise.all([
    database.workouts.where('month').equals(month).toArray(),
    database.rehabLogs.where('month').equals(month).toArray(),
    database.checkIns.where('month').equals(month).toArray(),
    database.queueEvents.where('month').equals(month).toArray(),
    database.settlements.where('month').equals(month).toArray(),
  ]);

  const stripMonth = <T extends { month: string }>(arr: T[]): Omit<T, 'month'>[] =>
    arr.map(({ month: _m, ...rest }) => rest);

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    month,
    workouts: stripMonth(workouts),
    rehab: stripMonth(rehab),
    checkIns: stripMonth(checkIns),
    queueEvents: stripMonth(queueEvents),
    settlements: stripMonth(settlements),
  };
}

export async function listLocalLogMonths(database: BodyOSDB): Promise<string[]> {
  const [w, r, c, q, s] = await Promise.all([
    database.workouts.orderBy('month').uniqueKeys(),
    database.rehabLogs.orderBy('month').uniqueKeys(),
    database.checkIns.orderBy('month').uniqueKeys(),
    database.queueEvents.orderBy('month').uniqueKeys(),
    database.settlements.orderBy('month').uniqueKeys(),
  ]);
  const months = new Set<string>();
  for (const key of [...w, ...r, ...c, ...q, ...s]) {
    if (typeof key === 'string' && key) months.add(key);
  }
  return Array.from(months).sort();
}

/**
 * 原子全量覆盖本地数据（供 forcePullAll 在全量远端拉取校验通过后单事务提交，杜绝半覆盖状态）。
 */
export async function replaceAllRemoteDataTransaction(
  database: BodyOSDB,
  payload: {
    state?: { data: StateFile; sha?: string };
    plans?: { data: PlansFile; sha?: string };
    logMonths: Array<{ file: LogsMonthFile; sha?: string }>;
    removeMonths: string[];
    syncedAt: ISO;
  },
): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.stateUnits,
      database.planUnits,
      database.workouts,
      database.rehabLogs,
      database.checkIns,
      database.queueEvents,
      database.settlements,
      database.localSettings,
      database.syncFiles,
      database.syncDirs,
    ],
    async () => {
      await database.syncDirs.clear();

      if (payload.state) {
        await database.stateUnits.clear();
        await database.stateUnits.bulkPut(flattenStateToUnits(payload.state.data));
        await database.syncFiles.put({
          path: 'state.json',
          sha: payload.state.sha,
          dirty: false,
          localRevision: 0,
          syncedRevision: 0,
          lastSyncedAt: payload.syncedAt,
          lastError: undefined,
        });
      }

      if (payload.plans) {
        await database.planUnits.clear();
        await database.planUnits.bulkPut(flattenPlansToUnits(payload.plans.data));
        await database.localSettings.put({
          key: 'templateVersion',
          value: payload.plans.data.templateVersion,
        });
        await database.syncFiles.put({
          path: 'plans.json',
          sha: payload.plans.sha,
          dirty: false,
          localRevision: 0,
          syncedRevision: 0,
          lastSyncedAt: payload.syncedAt,
          lastError: undefined,
        });
      }

      for (const item of payload.logMonths) {
        const m = item.file.month;
        await Promise.all([
          database.workouts.where('month').equals(m).delete(),
          database.rehabLogs.where('month').equals(m).delete(),
          database.checkIns.where('month').equals(m).delete(),
          database.queueEvents.where('month').equals(m).delete(),
          database.settlements.where('month').equals(m).delete(),
        ]);
        if (item.file.workouts.length > 0) {
          await database.workouts.bulkPut(item.file.workouts.map((x) => ({ ...x, month: m })));
        }
        if (item.file.rehab.length > 0) {
          await database.rehabLogs.bulkPut(item.file.rehab.map((x) => ({ ...x, month: m })));
        }
        if (item.file.checkIns.length > 0) {
          await database.checkIns.bulkPut(item.file.checkIns.map((x) => ({ ...x, month: m })));
        }
        if (item.file.queueEvents.length > 0) {
          await database.queueEvents.bulkPut(item.file.queueEvents.map((x) => ({ ...x, month: m })));
        }
        if (item.file.settlements.length > 0) {
          await database.settlements.bulkPut(item.file.settlements.map((x) => ({ ...x, month: m })));
        }
        await database.syncFiles.put({
          path: `logs/${m}.json`,
          sha: item.sha,
          dirty: false,
          localRevision: 0,
          syncedRevision: 0,
          lastSyncedAt: payload.syncedAt,
          lastError: undefined,
        });
      }

      for (const m of payload.removeMonths) {
        await Promise.all([
          database.workouts.where('month').equals(m).delete(),
          database.rehabLogs.where('month').equals(m).delete(),
          database.checkIns.where('month').equals(m).delete(),
          database.queueEvents.where('month').equals(m).delete(),
          database.settlements.where('month').equals(m).delete(),
          database.syncFiles.delete(`logs/${m}.json`),
        ]);
      }
    },
  );
}

export async function replaceStateFromMerged(
  database: BodyOSDB,
  state: StateFile,
  syncMeta?: { sha?: string; syncedAt: ISO },
): Promise<void> {
  const rows = flattenStateToUnits(state);
  await database.transaction('rw', database.stateUnits, database.syncFiles, async () => {
    await database.stateUnits.clear();
    await database.stateUnits.bulkPut(rows);
    if (syncMeta) {
      await database.syncFiles.put({
        path: 'state.json',
        sha: syncMeta.sha,
        dirty: false,
        localRevision: 0,
        syncedRevision: 0,
        lastSyncedAt: syncMeta.syncedAt,
        lastError: undefined,
      });
    }
  });
}

export async function replacePlansFromMerged(
  database: BodyOSDB,
  plans: PlansFile,
  syncMeta?: { sha?: string; syncedAt: ISO },
): Promise<void> {
  const rows = flattenPlansToUnits(plans);
  await database.transaction(
    'rw',
    database.planUnits,
    database.localSettings,
    database.syncFiles,
    async () => {
      await database.planUnits.clear();
      await database.planUnits.bulkPut(rows);
      await database.localSettings.put({ key: 'templateVersion', value: plans.templateVersion });
      if (syncMeta) {
        await database.syncFiles.put({
          path: 'plans.json',
          sha: syncMeta.sha,
          dirty: false,
          localRevision: 0,
          syncedRevision: 0,
          lastSyncedAt: syncMeta.syncedAt,
          lastError: undefined,
        });
      }
    },
  );
}

/**
 * 原子提交计划编辑：在单个 Dexie rw 事务内读取最新 planUnits、执行变换并按单元 diff 盖戳、
 * 写回并标记 plans.json dirty，彻底消除并发后台同步被旧快照覆盖的竞态。
 */
export async function commitPlansTransaction(
  database: BodyOSDB,
  buildNext: (
    current: PlansFile,
    clock: { updatedAt: ISO; updatedBy: string },
  ) => { nextPlans: PlansFile; changed: boolean },
): Promise<{ plans: PlansFile; changed: boolean }> {
  return database.transaction(
    'rw',
    database.planUnits,
    database.localSettings,
    database.syncFiles,
    async () => {
      const [rows, verRow] = await Promise.all([
        database.planUnits.toArray(),
        database.localSettings.get('templateVersion'),
      ]);
      const current = hydratePlansFromRows(rows, (verRow?.value as string) ?? TEMPLATE_VERSION);
      const clock = await stampNextClockInTx(database);
      const { nextPlans, changed } = buildNext(current, clock);
      if (!changed) {
        return { plans: current, changed: false };
      }
      await database.planUnits.clear();
      await database.planUnits.bulkPut(flattenPlansToUnits(nextPlans));
      await database.localSettings.put({
        key: 'templateVersion',
        value: nextPlans.templateVersion,
      });
      const existing = await database.syncFiles.get('plans.json');
      await database.syncFiles.put({
        ...existing,
        path: 'plans.json',
        dirty: true,
        localRevision: (existing?.localRevision ?? 0) + 1,
      });
      return { plans: nextPlans, changed: true };
    },
  );
}

export async function replaceLogsMonthFromMerged(
  database: BodyOSDB,
  file: LogsMonthFile,
  syncMeta?: { sha?: string; syncedAt: ISO },
): Promise<void> {
  const m = file.month;
  await database.transaction(
    'rw',
    [
      database.workouts,
      database.rehabLogs,
      database.checkIns,
      database.queueEvents,
      database.settlements,
      database.syncFiles,
    ],
    async () => {
      await Promise.all([
        database.workouts.where('month').equals(m).delete(),
        database.rehabLogs.where('month').equals(m).delete(),
        database.checkIns.where('month').equals(m).delete(),
        database.queueEvents.where('month').equals(m).delete(),
        database.settlements.where('month').equals(m).delete(),
      ]);
      if (file.workouts.length > 0) {
        await database.workouts.bulkPut(file.workouts.map((x) => ({ ...x, month: m })));
      }
      if (file.rehab.length > 0) {
        await database.rehabLogs.bulkPut(file.rehab.map((x) => ({ ...x, month: m })));
      }
      if (file.checkIns.length > 0) {
        await database.checkIns.bulkPut(file.checkIns.map((x) => ({ ...x, month: m })));
      }
      if (file.queueEvents.length > 0) {
        await database.queueEvents.bulkPut(file.queueEvents.map((x) => ({ ...x, month: m })));
      }
      if (file.settlements.length > 0) {
        await database.settlements.bulkPut(file.settlements.map((x) => ({ ...x, month: m })));
      }
      if (syncMeta) {
        await database.syncFiles.put({
          path: `logs/${m}.json`,
          sha: syncMeta.sha,
          dirty: false,
          localRevision: 0,
          syncedRevision: 0,
          lastSyncedAt: syncMeta.syncedAt,
          lastError: undefined,
        });
      }
    },
  );
}

export async function deleteLocalLogMonth(database: BodyOSDB, month: string): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.workouts,
      database.rehabLogs,
      database.checkIns,
      database.queueEvents,
      database.settlements,
      database.syncFiles,
    ],
    async () => {
      await Promise.all([
        database.workouts.where('month').equals(month).delete(),
        database.rehabLogs.where('month').equals(month).delete(),
        database.checkIns.where('month').equals(month).delete(),
        database.queueEvents.where('month').equals(month).delete(),
        database.settlements.where('month').equals(month).delete(),
        database.syncFiles.delete(`logs/${month}.json`),
      ]);
    },
  );
}

/**
 * 原子 Pull-Merge-Commit（state.json）：在单个 Dexie rw 事务内读取最新本地状态、CRDT 合并并写回，
 * 杜绝异步网络拉取期间并发本地写入被 clear+bulkPut 覆盖。
 */
export async function atomicMergeState(
  database: BodyOSDB,
  remote: StateFile,
  mergeFn: (local: StateFile, remote: StateFile) => StateFile,
  metaUpdate?: { sha?: string; syncedAt?: string },
): Promise<{ merged: StateFile; identicalToRemote: boolean }> {
  const remoteCanonical = canonicalizeJson(remote);
  return database.transaction('rw', database.stateUnits, database.syncFiles, async () => {
    const local = hydrateStateFromRows(await database.stateUnits.toArray());
    const merged = mergeFn(local, remote);
    const mergedCanonical = canonicalizeJson(merged);
    const identicalToRemote = mergedCanonical === remoteCanonical;

    await database.stateUnits.clear();
    await database.stateUnits.bulkPut(flattenStateToUnits(merged));

    if (metaUpdate) {
      const prev = await database.syncFiles.get('state.json');
      const rev = prev?.localRevision ?? 0;
      await database.syncFiles.put({
        ...prev,
        path: 'state.json',
        sha: metaUpdate.sha ?? prev?.sha,
        dirty: !identicalToRemote,
        localRevision: rev,
        syncedRevision: identicalToRemote ? rev : prev?.syncedRevision,
        lastSyncedAt: metaUpdate.syncedAt ?? new Date().toISOString(),
        lastError: undefined,
      });
    }
    return { merged, identicalToRemote };
  });
}

export async function atomicMergePlans(
  database: BodyOSDB,
  remote: PlansFile,
  mergeFn: (local: PlansFile, remote: PlansFile) => PlansFile,
  metaUpdate?: { sha?: string; syncedAt?: string },
): Promise<{ merged: PlansFile; identicalToRemote: boolean }> {
  const remoteCanonical = canonicalizeJson(remote);
  return database.transaction(
    'rw',
    database.planUnits,
    database.localSettings,
    database.syncFiles,
    async () => {
      const [rows, verRow] = await Promise.all([
        database.planUnits.toArray(),
        database.localSettings.get('templateVersion'),
      ]);
      const local = hydratePlansFromRows(rows, (verRow?.value as string) ?? TEMPLATE_VERSION);
      const merged = mergeFn(local, remote);
      const mergedCanonical = canonicalizeJson(merged);
      const identicalToRemote = mergedCanonical === remoteCanonical;

      await database.planUnits.clear();
      await database.planUnits.bulkPut(flattenPlansToUnits(merged));
      await database.localSettings.put({ key: 'templateVersion', value: merged.templateVersion });

      if (metaUpdate) {
        const prev = await database.syncFiles.get('plans.json');
        const rev = prev?.localRevision ?? 0;
        await database.syncFiles.put({
          ...prev,
          path: 'plans.json',
          sha: metaUpdate.sha ?? prev?.sha,
          dirty: !identicalToRemote,
          localRevision: rev,
          syncedRevision: identicalToRemote ? rev : prev?.syncedRevision,
          lastSyncedAt: metaUpdate.syncedAt ?? new Date().toISOString(),
          lastError: undefined,
        });
      }
      return { merged, identicalToRemote };
    },
  );
}

export async function atomicMergeLogsMonth(
  database: BodyOSDB,
  remote: LogsMonthFile,
  mergeFn: (local: LogsMonthFile, remote: LogsMonthFile) => LogsMonthFile,
  metaUpdate?: { sha?: string; syncedAt?: string },
): Promise<{ merged: LogsMonthFile; identicalToRemote: boolean }> {
  const m = remote.month;
  const path = `logs/${m}.json`;
  const remoteCanonical = canonicalizeJson(remote);
  return database.transaction(
    'rw',
    [
      database.workouts,
      database.rehabLogs,
      database.checkIns,
      database.queueEvents,
      database.settlements,
      database.syncFiles,
    ],
    async () => {
      const local = await loadLogsMonthFile(database, m);
      // 跨月确定性 ID 冲突防护：若远端 settlement-cycle-N 在本地其他月份已存在，按主键值并入参与 CRDT 合并
      if (remote.settlements.length > 0) {
        const localIds = new Set(local.settlements.map((s) => s.id));
        const crossMonthIds = remote.settlements
          .map((s) => s.id)
          .filter((id) => !localIds.has(id));
        if (crossMonthIds.length > 0) {
          const crossExisting = (await database.settlements.bulkGet(crossMonthIds)).filter(
            (row): row is CycleSettlement & { month: string } => Boolean(row),
          );
          for (const row of crossExisting) {
            const { month: _m, ...clean } = row;
            local.settlements.push(clean);
          }
        }
      }
      const merged = mergeFn(local, remote);
      const mergedCanonical = canonicalizeJson(merged);
      const identicalToRemote = mergedCanonical === remoteCanonical;

      if (merged.workouts.length > 0) {
        await database.workouts.bulkPut(merged.workouts.map((x) => ({ ...x, month: m })));
      }
      if (merged.rehab.length > 0) {
        await database.rehabLogs.bulkPut(merged.rehab.map((x) => ({ ...x, month: m })));
      }
      if (merged.checkIns.length > 0) {
        await database.checkIns.bulkPut(merged.checkIns.map((x) => ({ ...x, month: m })));
      }
      if (merged.queueEvents.length > 0) {
        await database.queueEvents.bulkPut(merged.queueEvents.map((x) => ({ ...x, month: m })));
      }
      if (merged.settlements.length > 0) {
        await database.settlements.bulkPut(
          merged.settlements.map((x) => ({ ...x, month: toMonthKey(x.date) || m })),
        );
      }

      if (metaUpdate) {
        const prev = await database.syncFiles.get(path);
        const rev = prev?.localRevision ?? 0;
        await database.syncFiles.put({
          ...prev,
          path,
          sha: metaUpdate.sha ?? prev?.sha,
          dirty: !identicalToRemote,
          localRevision: rev,
          syncedRevision: identicalToRemote ? rev : prev?.syncedRevision,
          lastSyncedAt: metaUpdate.syncedAt ?? new Date().toISOString(),
          lastError: undefined,
        });
      }
      return { merged, identicalToRemote };
    },
  );
}

/**
 * 清空本地数据并重新以干净 Schema v4 默认种子初始化（默认保留本机主题、声音偏好与可选 GitHub 绑定）。
 */
export async function resetAllLocalData(
  database: BodyOSDB = db,
  options?: { keepGithubConfig?: boolean },
): Promise<void> {
  const keepGithub = options?.keepGithubConfig ?? true;
  const savedGithub = keepGithub ? await getLocalSetting(database, 'githubConfig') : undefined;
  const savedTheme = await getLocalSetting(database, 'theme');
  const savedSound = await getLocalSetting(database, 'soundEnabled');
  const savedVoice = await getLocalSetting(database, 'voiceCueEnabled');
  const savedFlash = await getLocalSetting(database, 'visualFlashEnabled');
  const savedBreath = await getLocalSetting(database, 'stretchBreathAudio');

  await database.transaction(
    'rw',
    [
      database.workouts,
      database.rehabLogs,
      database.checkIns,
      database.queueEvents,
      database.settlements,
      database.stateUnits,
      database.planUnits,
      database.syncFiles,
      database.syncDirs,
      database.localSettings,
      database.activeSessions,
    ],
    async () => {
      await Promise.all([
        database.workouts.clear(),
        database.rehabLogs.clear(),
        database.checkIns.clear(),
        database.queueEvents.clear(),
        database.settlements.clear(),
        database.stateUnits.clear(),
        database.planUnits.clear(),
        database.syncFiles.clear(),
        database.syncDirs.clear(),
        database.localSettings.clear(),
        database.activeSessions.clear(),
      ]);
    },
  );

  await ensureSeeded(database);
  if (savedGithub !== undefined) await setLocalSetting(database, 'githubConfig', savedGithub);
  if (savedTheme !== undefined) await setLocalSetting(database, 'theme', savedTheme);
  if (savedSound !== undefined) await setLocalSetting(database, 'soundEnabled', savedSound);
  if (savedVoice !== undefined) await setLocalSetting(database, 'voiceCueEnabled', savedVoice);
  if (savedFlash !== undefined) await setLocalSetting(database, 'visualFlashEnabled', savedFlash);
  if (savedBreath !== undefined) await setLocalSetting(database, 'stretchBreathAudio', savedBreath);
  await setLocalSetting(database, 'onboardingDone', true);
}

// ───────── 存储持久化与 Cache Storage 精确统计（已拆至 cacheStorage.ts，保持兼容重导出） ─────────
export {
  clearAppShellCaches,
  clearExerciseImageCache,
  clearOfflineResourceCaches,
  EXERCISE_IMAGE_CACHE_NAME,
  getOfflineCacheBreakdown,
  isExerciseImageUrl,
  pruneLegacyJpgExerciseCache,
  requestStoragePersistence,
  resetAppShellForUpdate,
  type CacheBucketStat,
  type OfflineCacheBreakdown,
} from './cacheStorage';
