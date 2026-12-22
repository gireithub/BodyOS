import { EXERCISES } from '../catalog/exercises';
import { makeSeedUnit } from '../sync/clock';
import { isValidTempo } from './compose';
import type {
  CycleConfig,
  ExerciseDef,
  FlowItem,
  FlowTemplate,
  PlansFile,
  Prescription,
  RehabCriterion,
  RehabItem,
  RehabModule,
  RehabStage,
  ResistanceTier,
  SessionTemplate,
  TierOverride,
  TierRules,
  Unit,
} from '../types/models';

const DEFAULT_PRESCRIPTION: Prescription = {
  sets: 3,
  reps: 10,
  restSec: 75,
  tempo: '2-0-1',
};

function trimOptional(val: string | undefined): string | undefined {
  if (val === undefined) return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function positiveIntOptional(val: number | undefined): number | undefined {
  if (val === undefined || !Number.isFinite(val)) return undefined;
  const n = Math.trunc(val);
  return n > 0 ? n : undefined;
}

function positiveNumOptional(val: number | undefined): number | undefined {
  if (val === undefined || !Number.isFinite(val) || val <= 0) return undefined;
  return val;
}

function cleanPrescription(presc: Prescription): Prescription {
  const sets = Math.max(1, Math.trunc(Number.isFinite(presc.sets) ? presc.sets : 3));
  const restSec = Math.max(0, Math.trunc(Number.isFinite(presc.restSec) ? presc.restSec : 75));
  const reps = positiveIntOptional(presc.reps);
  const durationSec = positiveIntOptional(presc.durationSec);
  const tempo = trimOptional(presc.tempo);
  return {
    sets,
    ...(reps !== undefined ? { reps } : {}),
    ...(durationSec !== undefined ? { durationSec } : {}),
    ...(tempo !== undefined ? { tempo } : {}),
    restSec,
  };
}

function cleanFlowItem(item: FlowItem): FlowItem {
  const sets = positiveIntOptional(item.sets);
  const reps = positiveIntOptional(item.reps);
  const durationSec = positiveIntOptional(item.durationSec);
  let weightRatioOf: FlowItem['weightRatioOf'];
  if (
    item.weightRatioOf &&
    item.weightRatioOf.exerciseId.trim() &&
    Number.isFinite(item.weightRatioOf.ratio) &&
    item.weightRatioOf.ratio > 0 &&
    item.weightRatioOf.ratio <= 2
  ) {
    weightRatioOf = {
      exerciseId: item.weightRatioOf.exerciseId.trim(),
      ratio: Number(item.weightRatioOf.ratio.toFixed(2)),
    };
  }
  return {
    exerciseId: item.exerciseId.trim(),
    ...(sets !== undefined ? { sets } : {}),
    ...(reps !== undefined ? { reps } : {}),
    ...(durationSec !== undefined ? { durationSec } : {}),
    ...(weightRatioOf ? { weightRatioOf } : {}),
  };
}

function cleanRehabItem(item: RehabItem): RehabItem {
  const sets = Math.max(1, Math.trunc(Number.isFinite(item.sets) ? item.sets : 1));
  const reps = positiveIntOptional(item.reps);
  const durationSec = positiveIntOptional(item.durationSec);
  const restSec =
    item.restSec !== undefined && Number.isFinite(item.restSec) && item.restSec >= 0
      ? Math.trunc(item.restSec)
      : undefined;
  return {
    id: item.id.trim(),
    exerciseId: item.exerciseId.trim(),
    sets,
    ...(reps !== undefined ? { reps } : {}),
    ...(durationSec !== undefined ? { durationSec } : {}),
    ...(restSec !== undefined ? { restSec } : {}),
    ...(item.side ? { side: item.side } : {}),
    ...(item.bandCondition ? { bandCondition: item.bandCondition } : {}),
  };
}

function cleanRehabCriterion(c: RehabCriterion): RehabCriterion {
  const threshold =
    c.type === 'number' && c.threshold !== undefined && Number.isFinite(c.threshold)
      ? c.threshold
      : undefined;
  return {
    id: c.id.trim(),
    label: c.label.trim(),
    type: c.type,
    ...(threshold !== undefined ? { threshold } : {}),
  };
}

function cleanRehabStage(stage: RehabStage, index: number): RehabStage {
  const items = stage.items
    .map(cleanRehabItem)
    .filter((i) => i.id.length > 0 && i.exerciseId.length > 0);
  const validIds = new Set(items.map((i) => i.id));
  const protectiveItems = stage.protectiveItems
    ?.map((id) => id.trim())
    .filter((id) => id.length > 0 && validIds.has(id));
  const criteria = stage.criteria
    .map(cleanRehabCriterion)
    .filter((c) => c.id.length > 0 && c.label.length > 0);
  const upgradeRule = stage.upgradeRule
    ? (() => {
        const rawW = stage.upgradeRule.windowDays;
        const windowDays = Number.isFinite(rawW) ? Math.max(1, Math.trunc(rawW)) : 7;
        const rawPass = stage.upgradeRule.requiredPassDays;
        const requiredPassDays = Number.isFinite(rawPass)
          ? Math.min(windowDays, Math.max(1, Math.trunc(rawPass)))
          : Math.min(windowDays, 5);
        const rawCheck = stage.upgradeRule.minCheckInDays;
        const minCheckInDays = Number.isFinite(rawCheck)
          ? Math.min(windowDays, Math.max(0, Math.trunc(rawCheck)))
          : Math.min(windowDays, 3);
        const rawPain = stage.upgradeRule.maxPainNextDay;
        const maxPainNextDay = Number.isFinite(rawPain)
          ? Math.min(10, Math.max(0, rawPain))
          : 2;
        return { windowDays, requiredPassDays, minCheckInDays, maxPainNextDay };
      })()
    : undefined;

  return {
    stage: index + 1,
    title: stage.title.trim(),
    summary: stage.summary.trim(),
    items,
    ...(protectiveItems && protectiveItems.length > 0 ? { protectiveItems } : {}),
    criteria,
    ...(upgradeRule ? { upgradeRule } : {}),
  };
}

export function listActiveExercises(
  plans: PlansFile,
  kinds?: ExerciseDef['kind'][],
): ExerciseDef[] {
  const custom = Object.values(plans.customExercises).filter((ex) => !ex.deletedAt);
  const combined: ExerciseDef[] = [...EXERCISES, ...custom];
  if (!kinds || kinds.length === 0) return combined;
  const allowed = new Set(kinds);
  return combined.filter((ex) => allowed.has(ex.kind));
}

export function listActiveFlows(
  plans: PlansFile,
  kind?: FlowTemplate['kind'],
): FlowTemplate[] {
  return Object.values(plans.flows).filter(
    (f) => !f.deletedAt && (kind === undefined || f.kind === kind),
  );
}

export function listActiveRehabModules(plans: PlansFile): RehabModule[] {
  return Object.values(plans.rehabModules).filter((m) => !m.deletedAt);
}

export function slugifyId(prefix: string, label: string, existingIds: Set<string>): string {
  const ascii = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const base = ascii ? `${prefix}-${ascii}` : `${prefix}-${Date.now().toString(36)}`;
  if (!existingIds.has(base)) return base;
  let seq = 2;
  while (existingIds.has(`${base}-${seq}`)) {
    seq += 1;
  }
  return `${base}-${seq}`;
}

export function findFlowReferences(plans: PlansFile, flowId: string): string[] {
  const refs: string[] = [];
  for (const session of Object.values(plans.sessions)) {
    if (session.deletedAt) continue;
    if (session.warmupFlowId === flowId) {
      refs.push(`${session.id}（${session.name}）热身流`);
    }
    if (session.stretchFlowId === flowId) {
      refs.push(`${session.id}（${session.name}）拉伸流`);
    }
  }
  for (const flow of Object.values(plans.flows)) {
    if (flow.deletedAt || flow.id === flowId) continue;
    if (flow.prependFlowIds?.includes(flowId)) {
      refs.push(`流程 ${flow.id} 的前置流`);
    }
  }
  return refs;
}

export function findExerciseReferences(plans: PlansFile, exerciseId: string): string[] {
  const refs: string[] = [];
  for (const session of Object.values(plans.sessions)) {
    if (session.deletedAt) continue;
    if (session.exercises.some((ex) => ex.exerciseId === exerciseId)) {
      refs.push(`${session.id}（${session.name}）`);
    }
  }
  for (const flow of Object.values(plans.flows)) {
    if (flow.deletedAt) continue;
    if (
      flow.items.some(
        (item) =>
          item.exerciseId === exerciseId || item.weightRatioOf?.exerciseId === exerciseId,
      )
    ) {
      refs.push(`流程 ${flow.id}`);
    }
  }
  for (const mod of Object.values(plans.rehabModules)) {
    if (mod.deletedAt) continue;
    const inStages = mod.stages.some((st) =>
      st.items.some((item) => item.exerciseId === exerciseId),
    );
    const inQuick = mod.quickItems?.some((item) => item.exerciseId === exerciseId) ?? false;
    const inMinimal = mod.minimalItems?.some((item) => item.exerciseId === exerciseId) ?? false;
    if (inStages || inQuick || inMinimal) {
      refs.push(`康复模块「${mod.name}」`);
    }
  }
  return refs;
}

export function findRehabModuleReferences(plans: PlansFile, moduleId: string): string[] {
  const refs: string[] = [];
  for (const session of Object.values(plans.sessions)) {
    if (session.deletedAt) continue;
    if (session.countsTowardRehabIds?.includes(moduleId)) {
      refs.push(`${session.id}（${session.name}）联动康复`);
    }
  }
  for (const flow of Object.values(plans.flows)) {
    if (flow.deletedAt) continue;
    if (flow.prependSkippableIfRehabDoneId === moduleId) {
      refs.push(`流程 ${flow.id} 的已完成跳过联动`);
    }
  }
  return refs;
}

export function applyCycleAndTierRulesEdit(
  plans: PlansFile,
  nextCycle: Omit<CycleConfig, keyof Unit>,
  nextTierRules: Omit<TierRules, keyof Unit>,
): PlansFile {
  const weeks = Math.trunc(nextCycle.weeks);
  if (!Number.isFinite(weeks) || weeks < 1) {
    throw new Error('周期总周数必须为正整数');
  }
  const rawDays = nextCycle.days.map((d) => d.trim()).filter(Boolean);
  const days = Array.from(new Set(rawDays)).filter((d) => {
    const sess = plans.sessions[d];
    return Boolean(sess && !sess.deletedAt);
  });
  if (days.length === 0) {
    throw new Error('周期至少保留 1 个有效训练日');
  }
  const daySet = new Set(days);

  const peakWeeks = Array.from(
    new Set(
      nextCycle.peakWeeks
        .map((w) => Math.trunc(w))
        .filter((w) => Number.isFinite(w) && w >= 1 && w <= weeks),
    ),
  ).sort((a, b) => a - b);

  const seenDeload = new Set<string>();
  const deloadSessions: Array<{ week: number; day: string }> = [];
  for (const entry of nextCycle.deloadSessions) {
    const w = Math.trunc(entry.week);
    if (w < 1 || w > weeks || !daySet.has(entry.day)) continue;
    const key = `${w}:${entry.day}`;
    if (seenDeload.has(key)) continue;
    seenDeload.add(key);
    deloadSessions.push({ week: w, day: entry.day });
  }
  deloadSessions.sort((a, b) => a.week - b.week || days.indexOf(a.day) - days.indexOf(b.day));

  const nextSessions: PlansFile['sessions'] = {};
  for (const [dayKey, session] of Object.entries(plans.sessions)) {
    if (session.deletedAt) {
      // Preserve existing tombstones untouched
      nextSessions[dayKey] = session;
      continue;
    }
    if (!daySet.has(dayKey)) {
      // Omitted so diffAndStampPlans writes CRDT deletedAt tombstone
      continue;
    }
    if (weeks > plans.cycle.weeks) {
      const expandedExercises = session.exercises.map((exItem) => {
        const existingWeeks = Object.keys(exItem.weeks)
          .map((k) => Number.parseInt(k, 10))
          .filter((n) => Number.isFinite(n) && n >= 1)
          .sort((a, b) => a - b);
        const lastWeek = existingWeeks[existingWeeks.length - 1];
        const fallback = lastWeek !== undefined ? exItem.weeks[lastWeek] : DEFAULT_PRESCRIPTION;
        const nextWeeksMap: Record<number, Prescription> = { ...exItem.weeks };
        for (let w = 1; w <= weeks; w += 1) {
          if (!nextWeeksMap[w]) {
            nextWeeksMap[w] = { ...fallback };
          }
        }
        return { ...exItem, weeks: nextWeeksMap };
      });
      nextSessions[dayKey] = {
        ...session,
        exercises: expandedExercises,
      };
    } else {
      nextSessions[dayKey] = session;
    }
  }

  const restCapSec: Partial<Record<ResistanceTier, number>> = {};
  for (const t of [1, 2, 3, 4] as const) {
    const cleaned = positiveIntOptional(nextTierRules.restCapSec[t]);
    if (cleaned !== undefined) {
      restCapSec[t] = cleaned;
    }
  }

  const passRate = Number.isFinite(nextTierRules.passRate)
    ? Math.min(1, Math.max(0, Number(nextTierRules.passRate.toFixed(4))))
    : plans.tierRules.passRate;

  return {
    ...plans,
    cycle: {
      ...plans.cycle,
      weeks,
      days,
      peakWeeks,
      deloadSessions,
    },
    sessions: nextSessions,
    tierRules: {
      ...plans.tierRules,
      tempo: {
        1: isValidTempo(nextTierRules.tempo[1]) ? nextTierRules.tempo[1].trim() : '2-0-1',
        2: isValidTempo(nextTierRules.tempo[2]) ? nextTierRules.tempo[2].trim() : '3-1-1',
        3: isValidTempo(nextTierRules.tempo[3]) ? nextTierRules.tempo[3].trim() : '4-2-1',
        4: isValidTempo(nextTierRules.tempo[4]) ? nextTierRules.tempo[4].trim() : '2-0-1',
      },
      restCapSec,
      passRate,
    },
  };
}

export function addTrainingDayToPlans(
  plans: PlansFile,
  opts: { dayId?: string; name: string; focus: 'upper' | 'lower' },
): { nextPlans: PlansFile; dayId: string } {
  const name = opts.name.trim();
  if (!name) {
    throw new Error('请输入训练日名称');
  }

  const usedDaySet = new Set([...plans.cycle.days, ...Object.keys(plans.sessions)]);
  const activeDaySet = new Set(plans.cycle.days);
  let dayId = opts.dayId?.trim() ?? '';
  if (!dayId) {
    let idx = plans.cycle.days.length + 1;
    while (usedDaySet.has(`D${idx}`)) {
      idx += 1;
    }
    dayId = `D${idx}`;
  } else if (activeDaySet.has(dayId)) {
    throw new Error(`训练日 ${dayId} 已存在`);
  }

  const activeFlows = listActiveFlows(plans);
  const defaultWarmup =
    activeFlows.find((f) => f.kind === 'warmup')?.id ?? activeFlows[0]?.id ?? 'warmup-default';
  const defaultStretch =
    activeFlows.find((f) => f.kind === 'stretch')?.id ?? activeFlows[0]?.id ?? 'stretch-default';

  const newSession: SessionTemplate = makeSeedUnit({
    id: dayId,
    name,
    focus: opts.focus,
    warmupFlowId: defaultWarmup,
    stretchFlowId: defaultStretch,
    exercises: [],
  });

  return {
    dayId,
    nextPlans: {
      ...plans,
      cycle: {
        ...plans.cycle,
        days: [...plans.cycle.days, dayId],
      },
      sessions: {
        ...plans.sessions,
        [dayId]: newSession,
      },
    },
  };
}

export function deleteTrainingDayFromPlans(plans: PlansFile, dayId: string): PlansFile {
  if (plans.cycle.days.length <= 1) {
    throw new Error('至少需要保留 1 个训练日，无法删除');
  }
  const nextDays = plans.cycle.days.filter((d) => d !== dayId);
  if (nextDays.length === plans.cycle.days.length) {
    return plans;
  }
  const nextSessions: PlansFile['sessions'] = {};
  for (const [k, v] of Object.entries(plans.sessions)) {
    if (k === dayId) continue;
    nextSessions[k] = v;
  }
  return {
    ...plans,
    cycle: {
      ...plans.cycle,
      days: nextDays,
      deloadSessions: plans.cycle.deloadSessions.filter((d) => d.day !== dayId),
    },
    sessions: nextSessions,
  };
}

export function upsertSessionInPlans(
  plans: PlansFile,
  session: Omit<SessionTemplate, keyof Unit>,
): PlansFile {
  const existing = plans.sessions[session.id];
  const countsTowardRehabIds = session.countsTowardRehabIds
    ?.map((id) => id.trim())
    .filter(Boolean);

  const cleanedExercises = session.exercises.map((exItem) => {
    const cleanedWeeks: Record<number, Prescription> = {};
    for (const [wKey, presc] of Object.entries(exItem.weeks)) {
      const wNum = Number.parseInt(wKey, 10);
      if (Number.isFinite(wNum) && wNum >= 1) {
        cleanedWeeks[wNum] = cleanPrescription(presc);
      }
    }
    return {
      exerciseId: exItem.exerciseId.trim(),
      weeks: cleanedWeeks,
    };
  });

  const basePayload: Omit<SessionTemplate, keyof Unit> = {
    id: session.id.trim(),
    name: session.name.trim(),
    focus: session.focus,
    warmupFlowId: session.warmupFlowId.trim(),
    stretchFlowId: session.stretchFlowId.trim(),
    ...(countsTowardRehabIds && countsTowardRehabIds.length > 0
      ? { countsTowardRehabIds }
      : {}),
    exercises: cleanedExercises,
  };

  const nextUnit: SessionTemplate = existing
    ? {
        ...basePayload,
        updatedAt: existing.updatedAt,
        updatedBy: existing.updatedBy,
      }
    : makeSeedUnit(basePayload);

  return {
    ...plans,
    sessions: {
      ...plans.sessions,
      [nextUnit.id]: nextUnit,
    },
  };
}

export function upsertFlowInPlans(
  plans: PlansFile,
  flow: Omit<FlowTemplate, keyof Unit>,
): PlansFile {
  const id = flow.id.trim();
  const name = trimOptional(flow.name);
  const existing = plans.flows[id];
  const prependFlowIds =
    flow.kind === 'warmup' && flow.prependFlowIds
      ? Array.from(
          new Set(
            flow.prependFlowIds
              .map((fid) => fid.trim())
              .filter((fid) => fid.length > 0 && fid !== id),
          ),
        )
      : undefined;
  const prependSkippable =
    flow.kind === 'warmup' && prependFlowIds && prependFlowIds.length > 0
      ? trimOptional(flow.prependSkippableIfRehabDoneId)
      : undefined;

  const basePayload: Omit<FlowTemplate, keyof Unit> = {
    id,
    ...(name ? { name } : {}),
    kind: flow.kind,
    items: flow.items.map(cleanFlowItem),
    ...(prependFlowIds && prependFlowIds.length > 0 ? { prependFlowIds } : {}),
    ...(prependSkippable ? { prependSkippableIfRehabDoneId: prependSkippable } : {}),
  };

  const nextUnit: FlowTemplate = existing
    ? {
        ...basePayload,
        updatedAt: existing.updatedAt,
        updatedBy: existing.updatedBy,
      }
    : makeSeedUnit(basePayload);

  return {
    ...plans,
    flows: {
      ...plans.flows,
      [id]: nextUnit,
    },
  };
}

export function deleteFlowFromPlans(plans: PlansFile, flowId: string): PlansFile {
  const refs = findFlowReferences(plans, flowId);
  if (refs.length > 0) {
    throw new Error(`该流程仍被引用，无法删除：${refs.join('、')}`);
  }
  const nextFlows: PlansFile['flows'] = {};
  for (const [k, v] of Object.entries(plans.flows)) {
    if (k === flowId) continue;
    nextFlows[k] = v;
  }
  return {
    ...plans,
    flows: nextFlows,
  };
}

export function upsertRehabModuleInPlans(
  plans: PlansFile,
  mod: Omit<RehabModule, keyof Unit>,
): PlansFile {
  const id = mod.id.trim();
  const existing = plans.rehabModules[id];
  const stages = mod.stages.map(cleanRehabStage);
  if (stages.length === 0) {
    throw new Error('康复模块至少需要 1 个阶段');
  }
  const quickItems = mod.quickItems?.map(cleanRehabItem).filter((i) => i.exerciseId.length > 0);
  const minimalItems = mod.minimalItems
    ?.map(cleanRehabItem)
    .filter((i) => i.exerciseId.length > 0);

  const schedule: RehabModule['schedule'] =
    mod.schedule.type === 'weekly'
      ? {
          type: 'weekly',
          target: Math.max(1, Math.trunc(Number.isFinite(mod.schedule.target) ? mod.schedule.target : 2)),
        }
      : { type: 'daily' };

  const basePayload: Omit<RehabModule, keyof Unit> = {
    id,
    name: mod.name.trim(),
    ...(mod.sided ? { sided: true } : {}),
    schedule,
    ...(quickItems && quickItems.length > 0 ? { quickItems } : {}),
    ...(minimalItems && minimalItems.length > 0 ? { minimalItems } : {}),
    stages,
  };

  const nextUnit: RehabModule = existing
    ? {
        ...basePayload,
        updatedAt: existing.updatedAt,
        updatedBy: existing.updatedBy,
      }
    : makeSeedUnit(basePayload);

  return {
    ...plans,
    rehabModules: {
      ...plans.rehabModules,
      [id]: nextUnit,
    },
  };
}

export function deleteRehabModuleFromPlans(plans: PlansFile, moduleId: string): PlansFile {
  const refs = findRehabModuleReferences(plans, moduleId);
  if (refs.length > 0) {
    throw new Error(`该康复模块仍被引用，无法删除：${refs.join('、')}`);
  }
  const nextMods: PlansFile['rehabModules'] = {};
  for (const [k, v] of Object.entries(plans.rehabModules)) {
    if (k === moduleId) continue;
    nextMods[k] = v;
  }
  return {
    ...plans,
    rehabModules: nextMods,
  };
}

export function upsertCustomExerciseInPlans(
  plans: PlansFile,
  exercise: ExerciseDef,
): PlansFile {
  const id = exercise.id.trim();
  const existing = plans.customExercises[id];

  const enName = trimOptional(exercise.enName);
  const videoQuery = trimOptional(exercise.videoQuery);
  const holdSecPerRep = positiveNumOptional(exercise.holdSecPerRep);
  const targetTags = exercise.targetTags.map((t) => t.trim()).filter(Boolean);
  const cues: [string, string, string] = [
    exercise.cues[0]?.trim() || '保持核心收紧',
    exercise.cues[1]?.trim() || '动作全程受控',
    exercise.cues[2]?.trim() || '呼吸均匀不憋气',
  ];

  let cleanedOverrides: Partial<Record<ResistanceTier, TierOverride>> | undefined;
  if (exercise.tierOverrides) {
    const out: Partial<Record<ResistanceTier, TierOverride>> = {};
    for (const t of [1, 2, 3, 4] as const) {
      const ov = exercise.tierOverrides[t];
      if (!ov) continue;
      const prevOv = existing?.tierOverrides?.[t];
      const ovName = trimOptional(ov.name);
      const ovEnName = trimOptional(ov.enName);
      const ovVideo = trimOptional(ov.videoQuery);
      const ovCues =
        ov.cues && ov.cues.some((c) => c.trim().length > 0)
          ? ([
              ov.cues[0]?.trim() || cues[0],
              ov.cues[1]?.trim() || cues[1],
              ov.cues[2]?.trim() || cues[2],
            ] as [string, string, string])
          : undefined;
      const cleanedOv: TierOverride = {
        ...(ovName ? { name: ovName } : {}),
        ...(ovEnName ? { enName: ovEnName } : {}),
        ...(ov.repUnit ? { repUnit: ov.repUnit } : {}),
        ...(ov.loadMode ? { loadMode: ov.loadMode } : {}),
        ...(ov.allowWeight !== undefined ? { allowWeight: ov.allowWeight } : {}),
        ...(ov.technique ? { technique: ov.technique } : {}),
        ...(ovCues ? { cues: ovCues } : {}),
        ...(ovVideo ? { videoQuery: ovVideo } : {}),
        ...(ov.media ?? prevOv?.media ? { media: ov.media ?? prevOv?.media } : {}),
      };
      if (Object.keys(cleanedOv).length > 0) {
        out[t] = cleanedOv;
      }
    }
    if (Object.keys(out).length > 0) {
      cleanedOverrides = out;
    }
  }

  const baseDef: ExerciseDef = {
    id,
    name: exercise.name.trim(),
    ...(enName ? { enName } : {}),
    ...(videoQuery ? { videoQuery } : {}),
    kind: exercise.kind,
    loadMode: exercise.loadMode,
    measure: exercise.measure,
    ...(exercise.repUnit ? { repUnit: exercise.repUnit } : {}),
    ...(exercise.perSide ? { perSide: true } : {}),
    ...(holdSecPerRep !== undefined ? { holdSecPerRep } : {}),
    ...(exercise.toFailure ? { toFailure: true } : {}),
    ...(exercise.tempoStart ? { tempoStart: exercise.tempoStart } : {}),
    ...(exercise.maxTier ? { maxTier: exercise.maxTier } : {}),
    ...(cleanedOverrides ? { tierOverrides: cleanedOverrides } : {}),
    cues,
    targetTags,
    ...(exercise.media ?? existing?.media ? { media: exercise.media ?? existing?.media } : {}),
  };

  const nextUnit: ExerciseDef & Unit = existing
    ? {
        ...baseDef,
        updatedAt: existing.updatedAt,
        updatedBy: existing.updatedBy,
      }
    : makeSeedUnit(baseDef);

  return {
    ...plans,
    customExercises: {
      ...plans.customExercises,
      [id]: nextUnit,
    },
  };
}

export function deleteCustomExerciseFromPlans(
  plans: PlansFile,
  exerciseId: string,
): PlansFile {
  const refs = findExerciseReferences(plans, exerciseId);
  if (refs.length > 0) {
    throw new Error(`该动作仍被引用，无法删除：${refs.join('、')}`);
  }
  const nextCustom: PlansFile['customExercises'] = {};
  for (const [k, v] of Object.entries(plans.customExercises)) {
    if (k === exerciseId) continue;
    nextCustom[k] = v;
  }
  return {
    ...plans,
    customExercises: nextCustom,
  };
}
