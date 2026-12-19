import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { isDeloadSession } from '../../domain/compose';
import {
  listActiveExercises,
  listActiveFlows,
  listActiveRehabModules,
  upsertSessionInPlans,
} from '../../domain/planEditor';
import { resolveExerciseMedia } from '../../domain/videoLinks';
import { useAppStore } from '../../stores/useAppStore';
import { ExerciseVisual } from '../ExerciseVisual';
import {
  ChipSelector,
  ExercisePickerSheet,
  SegmentedControl,
  StepperField,
} from '../ui/FormKit';
import type {
  ExerciseDef,
  PlansFile,
  Prescription,
  SessionTemplate,
} from '../../types/models';

const REST_PRESETS = [
  { value: 45, label: '45s' },
  { value: 60, label: '60s' },
  { value: 75, label: '75s' },
  { value: 90, label: '90s' },
  { value: 120, label: '120s' },
];

const TEMPO_PRESETS = [
  { value: '2-0-1', label: '2-0-1' },
  { value: '3-0-1', label: '3-0-1' },
  { value: '3-1-1', label: '3-1-1' },
  { value: '3-2-1', label: '3-2-1' },
  { value: '4-2-1', label: '4-2-1' },
];

const FLOW_FRIENDLY_NAME: Record<string, string> = {
  'warmup-d1': 'Day 1 推日专项热身',
  'warmup-d2': 'Day 2 拉日专项热身',
  'warmup-d3': 'Day 3 下肢 A 热身（含脚踝前置）',
  'warmup-d4': 'Day 4 上肢综合快热身',
  'warmup-d5': 'Day 5 下肢 B 热身（含脚踝前置）',
  'warmup-ankle-pre': '脚踝前置激活（2 分钟）',
  'stretch-d1': 'Day 1 推日拉伸',
  'stretch-d2': 'Day 2 拉日拉伸',
  'stretch-d3': 'Day 3 下肢 A 拉伸',
  'stretch-d4': 'Day 4 上肢综合拉伸',
  'stretch-d5': 'Day 5 下肢 B 拉伸',
  'acute-driving': '久坐护腰急救',
};

interface SessionEditorPanelProps {
  plans: PlansFile;
  dayId: string;
  onDirtyChange?: (dirty: boolean) => void;
  onSaved: (msg: string) => void;
  onPreview: (ex: ExerciseDef) => void;
}

function makeDefaultWeeks(
  weekCount: number,
  ex: ExerciseDef,
): Record<number, Prescription> {
  const weeks: Record<number, Prescription> = {};
  for (let w = 1; w <= weekCount; w++) {
    weeks[w] =
      ex.measure === 'time'
        ? { sets: 3, durationSec: 30, restSec: 60 }
        : { sets: 3, reps: 10, restSec: 75, tempo: '2-0-1' };
  }
  return weeks;
}

export function SessionEditorPanel({
  plans,
  dayId,
  onDirtyChange,
  onSaved,
  onPreview,
}: SessionEditorPanelProps) {
  const commitPlansUpdate = useAppStore((s) => s.commitPlansUpdate);
  const registerActionUndo = useAppStore((s) => s.registerActionUndo);

  const session = plans.sessions[dayId];
  const weekCount = plans.cycle.weeks;
  const weeks = useMemo(() => Array.from({ length: weekCount }, (_, i) => i + 1), [weekCount]);

  const allExercises = useMemo(() => listActiveExercises(plans), [plans]);
  const customIds = useMemo(
    () => new Set(Object.keys(plans.customExercises).filter((k) => !plans.customExercises[k].deletedAt)),
    [plans.customExercises],
  );
  const warmupFlows = useMemo(
    () => listActiveFlows(plans).filter((f) => f.kind === 'warmup'),
    [plans],
  );
  const stretchFlows = useMemo(
    () => listActiveFlows(plans).filter((f) => f.kind === 'stretch'),
    [plans],
  );
  const activeRehabs = useMemo(() => listActiveRehabModules(plans), [plans]);

  const [draft, setDraft] = useState<Omit<SessionTemplate, 'updatedAt' | 'updatedBy' | 'deletedAt'> | null>(null);
  const [activeWeek, setActiveWeek] = useState<number>(1);
  const [dirty, setDirty] = useState(false);
  const [remoteUpdatedWhileDirty, setRemoteUpdatedWhileDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [pickerTarget, setPickerTarget] = useState<null | { mode: 'add' } | { mode: 'replace'; idx: number }>(null);
  const lastDayIdRef = useRef<string>(dayId);

  const hydrateFromSession = () => {
    if (!session) return;
    setDraft({
      id: session.id,
      name: session.name,
      focus: session.focus,
      warmupFlowId: session.warmupFlowId,
      stretchFlowId: session.stretchFlowId,
      ...(session.countsTowardRehabIds ? { countsTowardRehabIds: [...session.countsTowardRehabIds] } : {}),
      exercises: session.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        weeks: Object.fromEntries(
          Object.entries(e.weeks).map(([k, v]) => [Number(k), { ...v }]),
        ),
      })),
    });
    setDirty(false);
    setRemoteUpdatedWhileDirty(false);
    setSaveError('');
    setActiveWeek((w) => Math.min(w, weekCount));
  };

  useEffect(() => {
    if (!session) return;
    const switchedDay = lastDayIdRef.current !== dayId;
    lastDayIdRef.current = dayId;
    if (!switchedDay && dirty) {
      setRemoteUpdatedWhileDirty(true);
      return;
    }
    hydrateFromSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayId, session?.updatedAt, weekCount]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  if (!draft || !session) {
    return (
      <div className="surface-card rounded-3xl p-6 text-center text-xs text-[var(--text-secondary)]">
        未找到该训练日配置
      </div>
    );
  }

  const patchDraft = (
    updater: (
      prev: Omit<SessionTemplate, 'updatedAt' | 'updatedBy' | 'deletedAt'>,
    ) => Omit<SessionTemplate, 'updatedAt' | 'updatedBy' | 'deletedAt'>,
  ) => {
    setDraft((prev) => (prev ? updater(prev) : prev));
    setDirty(true);
  };

  const updatePresc = (exIdx: number, week: number, patch: Partial<Prescription>) => {
    patchDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.map((item, i) => {
        if (i !== exIdx) return item;
        const cur = item.weeks[week] ?? { sets: 3, reps: 10, restSec: 75, tempo: '2-0-1' };
        return {
          ...item,
          weeks: {
            ...item.weeks,
            [week]: { ...cur, ...patch },
          },
        };
      }),
    }));
  };

  const copyWeek1ToAll = () => {
    patchDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.map((item) => {
        const w1 = item.weeks[1] ?? Object.values(item.weeks)[0];
        if (!w1) return item;
        const nextWeeks: Record<number, Prescription> = {};
        for (const w of weeks) {
          nextWeeks[w] = { ...w1 };
        }
        return { ...item, weeks: nextWeeks };
      }),
    }));
  };

  const autoLinearProgression = () => {
    patchDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.map((item) => {
        const w1 = item.weeks[1] ?? Object.values(item.weeks)[0];
        if (!w1) return item;
        const nextWeeks: Record<number, Prescription> = {};
        for (const w of weeks) {
          const isDeload = isDeloadSession(plans.cycle, w, dayId);
          if (isDeload) {
            nextWeeks[w] = {
              ...w1,
              sets: Math.max(2, w1.sets - 1),
              ...(w1.reps !== undefined ? { reps: Math.max(6, w1.reps - 2) } : {}),
              tempo: '2-0-1',
              restSec: Math.max(90, w1.restSec),
            };
          } else {
            nextWeeks[w] = {
              ...w1,
              ...(w1.reps !== undefined ? { reps: w1.reps + (w - 1) } : {}),
              ...(w1.durationSec !== undefined ? { durationSec: w1.durationSec + (w - 1) * 5 } : {}),
              tempo: w >= 3 ? '3-1-1' : w1.tempo ?? '2-0-1',
              restSec: w >= 2 ? Math.min(w1.restSec, Math.max(45, w1.restSec - 15)) : w1.restSec,
            };
          }
        }
        return { ...item, weeks: nextWeeks };
      }),
    }));
  };

  const copyExerciseWeekToAll = (exIdx: number) => {
    patchDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.map((item, i) => {
        if (i !== exIdx) return item;
        const cur = item.weeks[activeWeek] ?? item.weeks[1];
        if (!cur) return item;
        const nextWeeks: Record<number, Prescription> = {};
        for (const w of weeks) nextWeeks[w] = { ...cur };
        return { ...item, weeks: nextWeeks };
      }),
    }));
  };

  const moveExercise = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= draft.exercises.length) return;
    patchDraft((prev) => {
      const copy = [...prev.exercises];
      const [picked] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, picked);
      return { ...prev, exercises: copy };
    });
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      setSaveError('课次名称不能为空');
      return;
    }
    setSaving(true);
    setSaveError('');
    const prevSnapshot: Omit<SessionTemplate, 'updatedAt' | 'updatedBy' | 'deletedAt'> = {
      id: session.id,
      name: session.name,
      focus: session.focus,
      warmupFlowId: session.warmupFlowId,
      stretchFlowId: session.stretchFlowId,
      ...(session.countsTowardRehabIds ? { countsTowardRehabIds: [...session.countsTowardRehabIds] } : {}),
      exercises: session.exercises,
    };
    try {
      await commitPlansUpdate((prev) => upsertSessionInPlans(prev, draft));
      setDirty(false);
      onSaved(`已保存 ${dayId} · ${draft.name}`);
      registerActionUndo(`已保存 ${dayId} 课表`, async () => {
        await commitPlansUpdate((prev) => upsertSessionInPlans(prev, prevSnapshot));
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {remoteUpdatedWhileDirty && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs font-bold text-amber-300">
          <span>云端课表已更新，当前保留你的本地草稿。</span>
          <button
            type="button"
            onClick={hydrateFromSession}
            className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 text-amber-200"
          >
            放弃草稿并载入最新
          </button>
        </div>
      )}
      {/* 课次基础信息卡片 */}
      <div className="surface-card space-y-3.5 rounded-3xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="rounded-lg bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-black text-[var(--accent)]">
              {dayId}
            </span>
            <h2 className="mt-1 text-base font-black">{draft.name || '未命名课次'}</h2>
          </div>
          {dirty && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="tap-scale inline-flex h-10 items-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4 text-xs font-black text-[var(--accent-fg)] shadow-lg disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? '保存中…' : '保存修改'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[var(--text-secondary)]">课次名称</label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => patchDraft((p) => ({ ...p, name: e.target.value }))}
              className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-sm font-bold outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[var(--text-secondary)]">部位侧重</label>
            <SegmentedControl
              className="w-full"
              value={draft.focus}
              options={[
                { value: 'upper', label: '上肢主导' },
                { value: 'lower', label: '下肢主导' },
              ]}
              onChange={(v) => patchDraft((p) => ({ ...p, focus: v }))}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[var(--text-secondary)]">绑定热身流程</label>
            <select
              value={draft.warmupFlowId}
              onChange={(e) => patchDraft((p) => ({ ...p, warmupFlowId: e.target.value }))}
              className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-bold outline-none focus:border-[var(--accent)]"
            >
              {warmupFlows.map((f) => (
                <option key={f.id} value={f.id}>
                  {FLOW_FRIENDLY_NAME[f.id] ?? f.id}（{f.items.length} 项）
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[var(--text-secondary)]">绑定拉伸流程</label>
            <select
              value={draft.stretchFlowId}
              onChange={(e) => patchDraft((p) => ({ ...p, stretchFlowId: e.target.value }))}
              className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-bold outline-none focus:border-[var(--accent)]"
            >
              {stretchFlows.map((f) => (
                <option key={f.id} value={f.id}>
                  {FLOW_FRIENDLY_NAME[f.id] ?? f.id}（{f.items.length} 项）
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 计入周目标康复模块（友好中文多选胶囊） */}
        {activeRehabs.filter((m) => m.schedule.type === 'weekly').length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-[var(--text-secondary)]">
              完成本课次自动计入以下周目标康复
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeRehabs
                .filter((m) => m.schedule.type === 'weekly')
                .map((m) => {
                  const active = (draft.countsTowardRehabIds ?? []).includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        patchDraft((p) => {
                          const cur = new Set(p.countsTowardRehabIds ?? []);
                          if (cur.has(m.id)) cur.delete(m.id);
                          else cur.add(m.id);
                          const arr = Array.from(cur);
                          return {
                            ...p,
                            ...(arr.length > 0 ? { countsTowardRehabIds: arr } : { countsTowardRehabIds: undefined }),
                          };
                        })
                      }
                      className={`tap-scale rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        active
                          ? 'border-[var(--core)] bg-[var(--core-soft)] text-[var(--core)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {m.name} {active ? '✓' : ''}
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      {/* 周次切换 + 批量工具条（彻底消灭 96 个小输入框） */}
      <div className="surface-card space-y-3 rounded-3xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold text-[var(--text-primary)]">
            按周编辑处方（共 {draft.exercises.length} 个动作）
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={copyWeek1ToAll}
              className="tap-scale inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)]"
            >
              <Copy className="h-3 w-3 text-[var(--timer)]" />
              <span>W1 同步到全周</span>
            </button>
            <button
              type="button"
              onClick={autoLinearProgression}
              className="tap-scale inline-flex items-center gap-1 rounded-xl bg-[var(--accent-soft)] px-2.5 py-1.5 text-[11px] font-extrabold text-[var(--accent)]"
            >
              <Wand2 className="h-3 w-3" />
              <span>一键生成波浪渐进</span>
            </button>
          </div>
        </div>

        <SegmentedControl
          className="w-full"
          value={activeWeek}
          options={weeks.map((w) => ({
            value: w,
            label: `第 ${w} 周`,
            badge: isDeloadSession(plans.cycle, w, dayId) ? '减载' : undefined,
          }))}
          onChange={setActiveWeek}
        />

        {/* 单周聚焦动作卡片列表 */}
        <div className="space-y-3 pt-1">
          {draft.exercises.map((item, idx) => {
            const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
            const presc = item.weeks[activeWeek] ?? {
              sets: 3,
              reps: 10,
              restSec: 75,
              tempo: '2-0-1',
            };
            const isTimed = ex?.measure === 'time' || (presc.durationSec !== undefined && presc.reps === undefined);

            return (
              <div
                key={`${item.exerciseId}-${idx}`}
                className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5"
              >
                {/* 动作标题行 */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => ex && onPreview(ex)}
                    className="shrink-0"
                    title="预览解剖图解"
                  >
                    <ExerciseVisual
                      media={resolveExerciseMedia(ex)}
                      name={ex?.name ?? item.exerciseId}
                      kind={ex?.kind}
                      variant="thumb"
                      className="h-11 w-14"
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setPickerTarget({ mode: 'replace', idx })}
                      className="flex max-w-full items-center gap-1.5 text-left"
                    >
                      <span className="truncate text-sm font-black text-[var(--text-primary)] underline decoration-dotted underline-offset-4">
                        {ex?.name ?? item.exerciseId}
                      </span>
                    </button>
                    {/* 4 周速览胶囊 */}
                    <div className="mt-1 flex flex-wrap gap-1 font-mono text-[10px] text-[var(--text-secondary)]">
                      {weeks.map((w) => {
                        const wp = item.weeks[w];
                        return (
                          <span
                            key={w}
                            className={`rounded px-1.5 py-0.5 ${
                              w === activeWeek
                                ? 'bg-[var(--accent-soft)] font-bold text-[var(--accent)]'
                                : 'bg-[var(--bg-card)]'
                            }`}
                          >
                            W{w}:{wp ? `${wp.sets}×${wp.durationSec ? `${wp.durationSec}s` : wp.reps ?? '-'}` : '-'}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {ex && (
                      <button
                        type="button"
                        onClick={() => onPreview(ex)}
                        aria-label="查看图解"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-secondary)]"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveExercise(idx, -1)}
                      aria-label="上移"
                      className="inline-flex h-9 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-secondary)] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draft.exercises.length - 1}
                      onClick={() => moveExercise(idx, 1)}
                      aria-label="下移"
                      className="inline-flex h-9 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-secondary)] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft((p) => ({
                          ...p,
                          exercises: p.exercises.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="移除动作"
                      className="inline-flex h-9 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 大触控步进器：组数 + 次数/秒数 */}
                <div className="grid grid-cols-2 gap-3">
                  <StepperField
                    label="组数"
                    unit="组"
                    value={presc.sets}
                    min={1}
                    max={12}
                    onChange={(v) => updatePresc(idx, activeWeek, { sets: v })}
                    compact
                  />
                  {isTimed ? (
                    <StepperField
                      label="时长"
                      unit="秒"
                      value={presc.durationSec ?? 30}
                      min={5}
                      max={300}
                      step={5}
                      onChange={(v) => updatePresc(idx, activeWeek, { durationSec: v, reps: undefined })}
                      compact
                    />
                  ) : (
                    <StepperField
                      label="目标次数"
                      unit="次"
                      value={presc.reps ?? 10}
                      min={1}
                      max={100}
                      onChange={(v) => updatePresc(idx, activeWeek, { reps: v, durationSec: undefined })}
                      compact
                    />
                  )}
                </div>

                {/* 快捷胶囊：组休 + 节奏 */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <ChipSelector
                    label="组间休息"
                    value={presc.restSec}
                    options={REST_PRESETS}
                    onChange={(v) => updatePresc(idx, activeWeek, { restSec: v })}
                  />
                  <ChipSelector
                    label="动作节奏"
                    value={presc.tempo ?? '2-0-1'}
                    options={TEMPO_PRESETS}
                    onChange={(v) => updatePresc(idx, activeWeek, { tempo: v })}
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => copyExerciseWeekToAll(idx)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent)]"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>将本动作 W{activeWeek} 套用到所有周</span>
                  </button>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setPickerTarget({ mode: 'add' })}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--border-strong)] text-xs font-extrabold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <Plus className="h-4 w-4" />
            <span>从动作库添加主训动作</span>
          </button>
        </div>
      </div>

      {/* 吸底未保存提示条 */}
      {saveError && (
        <div className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-2.5 text-xs font-bold text-[var(--danger)]">
          {saveError}
        </div>
      )}
      {dirty && (
        <div className="sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-card)]/95 px-4 py-3 shadow-2xl backdrop-blur-xl">
          <span className="text-xs font-bold text-[var(--text-primary)]">
            {dayId} 有尚未保存的改动
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft({
                  id: session.id,
                  name: session.name,
                  focus: session.focus,
                  warmupFlowId: session.warmupFlowId,
                  stretchFlowId: session.stretchFlowId,
                  ...(session.countsTowardRehabIds
                    ? { countsTowardRehabIds: [...session.countsTowardRehabIds] }
                    : {}),
                  exercises: session.exercises,
                });
                setDirty(false);
              }}
              className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-bold text-[var(--text-secondary)]"
            >
              还原
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="tap-scale rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-black text-[var(--accent-fg)]"
            >
              {saving ? '保存中…' : '保存课表'}
            </button>
          </div>
        </div>
      )}

      {/* 可搜索动作选择抽屉 */}
      <ExercisePickerSheet
        open={pickerTarget !== null}
        title={pickerTarget?.mode === 'replace' ? '替换为其他动作' : '添加主训动作'}
        exercises={allExercises}
        customIds={customIds}
        selectedId={
          pickerTarget?.mode === 'replace'
            ? draft.exercises[pickerTarget.idx]?.exerciseId
            : undefined
        }
        onClose={() => setPickerTarget(null)}
        onSelect={(ex) => {
          if (!pickerTarget) return;
          if (pickerTarget.mode === 'add') {
            patchDraft((p) => ({
              ...p,
              exercises: [
                ...p.exercises,
                { exerciseId: ex.id, weeks: makeDefaultWeeks(weekCount, ex) },
              ],
            }));
          } else {
            const idx = pickerTarget.idx;
            patchDraft((p) => ({
              ...p,
              exercises: p.exercises.map((item, i) => {
                if (i !== idx) return item;
                const prevEx = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
                const measureChanged = prevEx ? prevEx.measure !== ex.measure : false;
                if (!measureChanged) {
                  return { ...item, exerciseId: ex.id };
                }
                const rebuilt: Record<number, Prescription> = {};
                for (const w of weeks) {
                  const oldW = item.weeks[w];
                  rebuilt[w] =
                    ex.measure === 'time'
                      ? {
                          sets: oldW?.sets ?? 3,
                          durationSec: 30,
                          restSec: oldW?.restSec ?? 60,
                        }
                      : {
                          sets: oldW?.sets ?? 3,
                          reps: 10,
                          restSec: oldW?.restSec ?? 75,
                          tempo: oldW?.tempo ?? '2-0-1',
                        };
                }
                return { exerciseId: ex.id, weeks: rebuilt };
              }),
            }));
          }
        }}
      />
    </div>
  );
}
