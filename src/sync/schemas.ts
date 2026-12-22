import { z } from 'zod';
import {
  CURRENT_SCHEMA_VERSION,
  type LogsMonthFile,
  type PlansFile,
  type StateFile,
} from '../types/models';

const isoSchema = z.string().min(10);
const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const resistanceTierSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const loadModeSchema = z.enum(['pair', 'single', 'bodyweight']);
const repUnitSchema = z.enum(['total', 'alternating', 'per-side']);

const unitSchema = z.object({
  updatedAt: isoSchema,
  updatedBy: z.string().min(1),
  deletedAt: isoSchema.optional(),
});

const syncRecordSchema = unitSchema.extend({
  id: z.string().min(1),
  date: localDateSchema,
});

const sessionRefSchema = z.object({
  cycle: z.number().int().positive(),
  week: z.number().int().positive(),
  day: z.string().min(1),
});

const exerciseMediaSchema = z.object({
  src: z.string().min(1),
  layout: z.enum(['two-panel', 'single-closeup']),
  source: z.literal('anatomy-illustrated'),
  phaseLabels: z.tuple([z.string(), z.string()]).optional(),
  thumbFocus: z.enum(['left', 'right', 'center']).optional(),
});

const tierOverrideSchema = z.object({
  name: z.string().min(1).optional(),
  enName: z.string().min(1).optional(),
  repUnit: repUnitSchema.optional(),
  loadMode: loadModeSchema.optional(),
  allowWeight: z.boolean().optional(),
  technique: z.enum(['1.5-rep', 'peak-hold-2s', 'bottom-pause-2s']).optional(),
  cues: z.tuple([z.string(), z.string(), z.string()]).optional(),
  media: exerciseMediaSchema.optional(),
  videoQuery: z.string().min(1).optional(),
});

export const ExerciseDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  enName: z.string().min(1).optional(),
  videoQuery: z.string().min(1).optional(),
  kind: z.enum(['dumbbell', 'bodyweight', 'mobility', 'stretch', 'rehab']),
  loadMode: loadModeSchema,
  measure: z.enum(['reps', 'time']),
  repUnit: repUnitSchema.optional(),
  perSide: z.boolean().optional(),
  holdSecPerRep: z.number().positive().optional(),
  toFailure: z.boolean().optional(),
  tempoStart: z.enum(['eccentric', 'concentric']).optional(),
  maxTier: resistanceTierSchema.optional(),
  tierOverrides: z.record(tierOverrideSchema).optional(),
  cues: z.tuple([z.string(), z.string(), z.string()]),
  targetTags: z.array(z.string()),
  media: exerciseMediaSchema.optional(),
});

const prescriptionSchema = z.object({
  sets: z.number().int().positive(),
  reps: z.number().int().positive().optional(),
  durationSec: z.number().int().positive().optional(),
  tempo: z.string().optional(),
  restSec: z.number().int().nonnegative(),
});

const sessionTemplateSchema = unitSchema.extend({
  id: z.string().min(1),
  name: z.string().min(1),
  focus: z.enum(['upper', 'lower']),
  warmupFlowId: z.string().min(1),
  stretchFlowId: z.string().min(1),
  countsTowardRehabIds: z.array(z.string().min(1)).optional(),
  exercises: z.array(
    z.object({
      exerciseId: z.string().min(1),
      weeks: z.record(prescriptionSchema),
    }),
  ),
});

const flowTemplateSchema = unitSchema.extend({
  id: z.string().min(1),
  name: z.string().min(1).optional(),
  kind: z.enum(['warmup', 'stretch', 'acute']),
  items: z.array(
    z.object({
      exerciseId: z.string().min(1),
      sets: z.number().int().positive().optional(),
      reps: z.number().int().positive().optional(),
      durationSec: z.number().int().positive().optional(),
      weightRatioOf: z
        .object({
          exerciseId: z.string().min(1),
          ratio: z.number().positive().max(2),
        })
        .optional(),
    }),
  ),
  prependFlowIds: z.array(z.string().min(1)).optional(),
  prependSkippableIfRehabDoneId: z.string().min(1).optional(),
});

const rehabItemSchema = z.object({
  id: z.string().min(1),
  exerciseId: z.string().min(1),
  sets: z.number().int().positive(),
  reps: z.number().int().positive().optional(),
  durationSec: z.number().int().positive().optional(),
  restSec: z.number().int().nonnegative().optional(),
  side: z.enum(['affected', 'other', 'both']).optional(),
  bandCondition: z.enum(['always', 'without-band', 'with-band']).optional(),
});

const rehabModuleSchema = unitSchema.extend({
  id: z.string().min(1),
  name: z.string().min(1),
  sided: z.boolean().optional(),
  schedule: z.discriminatedUnion('type', [
    z.object({ type: z.literal('daily') }),
    z.object({ type: z.literal('weekly'), target: z.number().int().positive() }),
  ]),
  quickItems: z.array(rehabItemSchema).optional(),
  minimalItems: z.array(rehabItemSchema).optional(),
  stages: z.array(
    z.object({
      stage: z.number().int().positive(),
      title: z.string().min(1),
      summary: z.string(),
      items: z.array(rehabItemSchema),
      protectiveItems: z.array(z.string().min(1)).optional(),
      criteria: z.array(
        z.object({
          id: z.string().min(1),
          label: z.string().min(1),
          type: z.enum(['boolean', 'number']),
          threshold: z.number().optional(),
        }),
      ),
      upgradeRule: z
        .object({
          windowDays: z.number().int().positive(),
          requiredPassDays: z.number().int().positive(),
          minCheckInDays: z.number().int().nonnegative(),
          maxPainNextDay: z.number().min(0).max(10),
        })
        .optional(),
    }),
  ),
});

export const PlansFileV4Schema = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  templateVersion: z.string().min(1),
  cycle: unitSchema.extend({
    weeks: z.number().int().positive(),
    days: z.array(z.string().min(1)).min(1),
    peakWeeks: z.array(z.number().int().positive()),
    deloadSessions: z.array(
      z.object({
        week: z.number().int().positive(),
        day: z.string().min(1),
      }),
    ),
  }),
  sessions: z.record(sessionTemplateSchema),
  flows: z.record(flowTemplateSchema),
  rehabModules: z.record(rehabModuleSchema),
  tierRules: unitSchema.extend({
    tempo: z.object({
      1: z.string(),
      2: z.string(),
      3: z.string(),
      4: z.string(),
    }),
    restCapSec: z.record(z.number().int().positive()),
    passRate: z.number().min(0).max(1),
  }),
  customExercises: z.record(ExerciseDefSchema.and(unitSchema)),
});

export const StateFileV4Schema = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  profile: unitSchema.extend({
    heightCm: z.number().positive().optional(),
    bodyWeightKg: z.number().positive().optional(),
  }),
  equipment: unitSchema.extend({
    dumbbellStepsKg: z.array(z.number().positive()).min(1),
    hasPullupBar: z.boolean(),
    hasPushupBars: z.boolean(),
    hasResistanceBand: z.boolean(),
  }),
  exerciseResistance: z.record(
    unitSchema.extend({
      weightKg: z.number().positive().optional(),
      tier: resistanceTierSchema,
      repBonus: z.number().int().nonnegative(),
    }),
  ),
  rehabStates: z.record(
    unitSchema.extend({
      enabled: z.boolean(),
      stage: z.number().int().positive(),
      useResistanceBand: z.boolean(),
      affectedSide: z.enum(['right', 'left']).optional(),
      snoozedUntil: localDateSchema.optional(),
    }),
  ),
  syncedPrefs: unitSchema.extend({
    metronomeDefault: z.boolean(),
    weekStartsOn: z.literal(1),
  }),
  exerciseVideos: z
    .record(
      unitSchema.extend({
        url: z.string().optional(),
        startSec: z.number().int().nonnegative().optional(),
        note: z.string().optional(),
      }),
    )
    .optional()
    .default({}),
});

const workoutLogSchema = syncRecordSchema.extend({
  session: sessionRefSchema,
  advancesQueue: z.boolean(),
  isAdHoc: z.boolean().optional(),
  queueAt: isoSchema.optional(),
  outcome: z.enum(['completed', 'incomplete']),
  startedAt: isoSchema,
  endedAt: isoSchema,
  warmupDone: z.boolean(),
  stretchDone: z.boolean(),
  exercises: z.array(
    z.object({
      exerciseId: z.string().min(1),
      tier: resistanceTierSchema,
      variantName: z.string().optional(),
      loadMode: loadModeSchema,
      repUnit: repUnitSchema,
      measure: z.enum(['reps', 'time']).optional(),
      deload: z.boolean(),
      sets: z.array(
        z.object({
          targetWeightKg: z.number().nonnegative().optional(),
          actualWeightKg: z.number().nonnegative().optional(),
          targetReps: z.number().int().nonnegative(),
          actualReps: z.number().int().nonnegative(),
          tempo: z.string(),
          technique: z.string().optional(),
          restSec: z.number().int().nonnegative(),
          completed: z.boolean(),
        }),
      ),
    }),
  ),
  note: z.string().optional(),
});

const rehabLogSchema = syncRecordSchema.extend({
  moduleId: z.string().min(1),
  mode: z.enum([
    'daily',
    'protective',
    'minimal',
    'core_strength',
    'core_quick',
    'acute_relief',
  ]),
  stage: z.number().int().positive().optional(),
  usedResistanceBand: z.boolean().optional(),
  completedItemIds: z.array(z.string()),
  itemSets: z.record(z.number().int().min(0)).optional(),
  assessment: z.record(z.union([z.boolean(), z.number()])).optional(),
  note: z.string().optional(),
});

const dailyCheckInSchema = syncRecordSchema.extend({
  morning: unitSchema
    .extend({
      stiffness: z.enum(['better', 'same', 'worse']),
    })
    .optional(),
  evening: unitSchema
    .extend({
      anklePain: z.number().min(0).max(10),
      sharpPain: z.boolean(),
      walkingLoad: z.enum(['low', 'medium', 'high', 'long']),
      backComfort: z.enum(['good', 'tight', 'sore']).optional(),
      drivingMinutes: z.number().nonnegative().optional(),
      bodyWeightKg: z.number().positive().optional(),
      note: z.string().optional(),
    })
    .optional(),
});

const queueEventSchema = syncRecordSchema.extend({
  type: z.literal('jump'),
  target: sessionRefSchema,
});

const settlementSchema = syncRecordSchema.extend({
  cycle: z.number().int().positive(),
  decisions: z.array(
    z.object({
      exerciseId: z.string().min(1),
      passRate: z.number().min(0).max(1),
      peakOk: z.boolean(),
      manuallyAdjusted: z.boolean().optional(),
      from: z.object({
        tier: resistanceTierSchema,
        weightKg: z.number().positive().optional(),
        repBonus: z.number().int().nonnegative(),
      }),
      to: z.object({
        tier: resistanceTierSchema,
        weightKg: z.number().positive().optional(),
        repBonus: z.number().int().nonnegative(),
      }),
      overridden: z.boolean(),
    }),
  ),
});

export const LogsMonthFileV4Schema = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  workouts: z.array(workoutLogSchema),
  rehab: z.array(rehabLogSchema),
  checkIns: z.array(dailyCheckInSchema),
  queueEvents: z.array(queueEventSchema),
  settlements: z.array(settlementSchema),
});

// ───────── 可扩展 Schema 迁移管线（供 v4 -> v5+ 平滑演进） ─────────
type MigrationStep = (doc: Record<string, unknown>) => Record<string, unknown>;

const PLANS_MIGRATIONS: Record<number, MigrationStep> = {};
const STATE_MIGRATIONS: Record<number, MigrationStep> = {};
const LOGS_MIGRATIONS: Record<number, MigrationStep> = {};

function runMigrationChain(
  raw: unknown,
  label: string,
  steps: Record<number, MigrationStep>,
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${label} 必须是有效的 JSON 对象`);
  }
  let current: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  const version = current.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new Error(`${label} 缺少有效的 schemaVersion 字段`);
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `${label} 的 schemaVersion (${version}) 高于当前应用支持的版本 (${CURRENT_SCHEMA_VERSION})，请先更新应用`,
    );
  }
  let v = version;
  while (v < CURRENT_SCHEMA_VERSION) {
    const step = steps[v];
    if (!step) {
      throw new Error(
        `${label} 的 schemaVersion (${v}) 已过时，当前仅支持 v${CURRENT_SCHEMA_VERSION}，请在设置页重新初始化`,
      );
    }
    current = step(current);
    v = typeof current.schemaVersion === 'number' ? current.schemaVersion : v + 1;
  }
  return current;
}

export function formatZodError(err: z.ZodError): string {
  return err.issues
    .map((i) => `${i.path.length ? i.path.join('.') : '<root>'}: ${i.message}`)
    .join('; ');
}

export function migratePlans(raw: unknown): PlansFile {
  const upgraded = runMigrationChain(raw, 'plans.json', PLANS_MIGRATIONS);
  const res = PlansFileV4Schema.safeParse(upgraded);
  if (!res.success) {
    throw new Error(`plans.json 校验失败: ${formatZodError(res.error)}`);
  }
  return res.data as unknown as PlansFile;
}

export function migrateState(raw: unknown): StateFile {
  const upgraded = runMigrationChain(raw, 'state.json', STATE_MIGRATIONS);
  const res = StateFileV4Schema.safeParse(upgraded);
  if (!res.success) {
    throw new Error(`state.json 校验失败: ${formatZodError(res.error)}`);
  }
  return res.data as unknown as StateFile;
}

export function migrateLogsMonth(raw: unknown): LogsMonthFile {
  const upgraded = runMigrationChain(raw, 'logs 月份文件', LOGS_MIGRATIONS);
  const res = LogsMonthFileV4Schema.safeParse(upgraded);
  if (!res.success) {
    throw new Error(`logs 月份文件校验失败: ${formatZodError(res.error)}`);
  }
  return res.data as unknown as LogsMonthFile;
}
