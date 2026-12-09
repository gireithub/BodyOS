import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Eye, Plus, Settings2, Trash2 } from 'lucide-react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import {
  addTrainingDayToPlans,
  deleteTrainingDayFromPlans,
  listActiveExercises,
  listActiveFlows,
  listActiveRehabModules,
  upsertSessionInPlans,
} from '../../domain/planEditor';
import { useAppStore } from '../../stores/useAppStore';
import type {
  ExerciseDef,
  PlansFileV3,
  Prescription,
  ResistanceTier,
  SessionTemplate,
  StateFileV3,
} from '../../types/models';
import { FlowsEditorAccordion } from './FlowsEditorAccordion';

interface SessionEditorPanelProps {
  plans: PlansFileV3;
  state: StateFileV3;
  activeDay: string;
  onSelectDay: (day: string) => void;
  onSaved: (msg: string) => void;
  onPreview: (target: { exercise: ExerciseDef; tier?: ResistanceTier; tempo?: string }) => void;
}

export function SessionEditorPanel({
  plans,
  state,
  activeDay,
  onSelectDay,
  onSaved,
  onPreview,
}: SessionEditorPanelProps) {
  const { commitPlansUpdate } = useAppStore();

  const days = plans.cycle.days;
  const weeks = useMemo(
    () => Array.from({ length: plans.cycle.weeks }, (_, i) => i + 1),
    [plans.cycle.weeks],
  );
  const session = activeDay ? plans.sessions[activeDay] : undefined;

  const strengthCatalog = useMemo(
    () => listActiveExercises(plans, ['dumbbell', 'bodyweight']),
    [plans],
  );
  const activeFlows = useMemo(() => listActiveFlows(plans), [plans]);
  const activeRehabs = useMemo(() => listActiveRehabModules(plans), [plans]);

  const [metaOpen, setMetaOpen] = useState(false);
  const [addingDay, setAddingDay] = useState(false);
  const [newDayName, setNewDayName] = useState('');
  const [newDayFocus, setNewDayFocus] = useState<'upper' | 'lower'>('upper');
  const [confirmDeleteDay, setConfirmDeleteDay] = useState(false);

  // Local draft of current SessionTemplate
  const [draftName, setDraftName] = useState('');
  const [draftFocus, setDraftFocus] = useState<'upper' | 'lower'>('upper');
  const [draftWarmupId, setDraftWarmupId] = useState('');
  const [draftStretchId, setDraftStretchId] = useState('');
  const [draftRehabIds, setDraftRehabIds] = useState<string[]>([]);
  const [draftExercises, setDraftExercises] = useState<SessionTemplate['exercises']>([]);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const syncFromSession = (s: SessionTemplate | undefined) => {
    if (!s) return;
    setDraftName(s.name);
    setDraftFocus(s.focus);
    setDraftWarmupId(s.warmupFlowId);
    setDraftStretchId(s.stretchFlowId);
    setDraftRehabIds([...(s.countsTowardRehabIds ?? [])]);
    setDraftExercises(
      s.exercises.map((item) => ({
        exerciseId: item.exerciseId,
        weeks: Object.fromEntries(
          Object.entries(item.weeks).map(([k, v]) => [Number(k), { ...v }]),
        ),
      })),
    );
    setDirty(false);
    setConfirmDeleteDay(false);
    setError('');
  };

  useEffect(() => {
    syncFromSession(session);
  }, [session?.id, session?.updatedAt]);

  const handleAddDay = async () => {
    setError('');
    try {
      let createdId = '';
      await commitPlansUpdate((prev) => {
        const res = addTrainingDayToPlans(prev, {
          name: newDayName,
          focus: newDayFocus,
        });
        createdId = res.dayId;
        return res.nextPlans;
      });
      setNewDayName('');
      setAddingDay(false);
      if (createdId) onSelectDay(createdId);
      onSaved(`已新增训练日 ${createdId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '新增训练日失败');
    }
  };

  const handleDeleteDay = async () => {
    if (!session) return;
    setError('');
    try {
      await commitPlansUpdate((prev) => deleteTrainingDayFromPlans(prev, session.id));
      const fallback = days.find((d) => d !== session.id);
      if (fallback) onSelectDay(fallback);
      setConfirmDeleteDay(false);
      onSaved(`已删除训练日 ${session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除训练日失败');
      setConfirmDeleteDay(false);
    }
  };

  const handleAddExercise = () => {
    const picked =
      strengthCatalog.find((e) => !draftExercises.some((row) => row.exerciseId === e.id)) ??
      strengthCatalog[0];
    if (!picked) return;
    const defaultWeeks: Record<number, Prescription> = {};
    for (const w of weeks) {
      defaultWeeks[w] =
        picked.measure === 'time'
          ? { sets: 3, durationSec: 30, restSec: 60, tempo: '2-0-1' }
          : { sets: 3, reps: 10, restSec: 75, tempo: '2-0-1' };
    }
    setDraftExercises((prev) => [...prev, { exerciseId: picked.id, weeks: defaultWeeks }]);
    setDirty(true);
  };

  const moveExercise = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= draftExercises.length) return;
    setDraftExercises((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, picked);
      return copy;
    });
    setDirty(true);
  };

  const replaceExercise = (exIdx: number, nextExerciseId: string) => {
    setDraftExercises((prev) =>
      prev.map((item, i) => (i === exIdx ? { ...item, exerciseId: nextExerciseId } : item)),
    );
    setDirty(true);
  };

  const editPrescription = (exIdx: number, week: number, patch: Partial<Prescription>) => {
    setDraftExercises((prev) =>
      prev.map((item, i) => {
        if (i !== exIdx) return item;
        const base = item.weeks[week] ?? { sets: 3, reps: 10, restSec: 75, tempo: '2-0-1' };
        return {
          ...item,
          weeks: {
            ...item.weeks,
            [week]: { ...base, ...patch },
          },
        };
      }),
    );
    setDirty(true);
  };

  const toggleLinkedRehab = (moduleId: string) => {
    setDraftRehabIds((prev) =>
      prev.includes(moduleId) ? prev.filter((x) => x !== moduleId) : [...prev, moduleId],
    );
    setDirty(true);
  };

  const handleSaveSession = async () => {
    if (!session) return;
    if (!draftName.trim()) {
      setError('请填写训练日名称');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const { changedCount } = await commitPlansUpdate((prev) =>
        upsertSessionInPlans(prev, {
          id: session.id,
          name: draftName,
          focus: draftFocus,
          warmupFlowId: draftWarmupId,
          stretchFlowId: draftStretchId,
          countsTowardRehabIds: draftRehabIds,
          exercises: draftExercises,
        }),
      );
      setDirty(false);
      onSaved(changedCount > 0 ? `已保存 ${session.id} 课次配置` : '内容无变化');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存本节配置失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
      {/* 训练日列表 + 新增按钮 */}
      <div className="space-y-2">
        <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col">
          {days.map((day) => {
            const s = plans.sessions[day];
            const active = day === activeDay;
            return (
              <button
                key={day}
                type="button"
                onClick={() => onSelectDay(day)}
                className={`shrink-0 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                }`}
              >
                <div className="font-bold">{day}</div>
                <div className="opacity-80">{s?.name ?? day}</div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setAddingDay((v) => !v)}
            className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--accent)]/50 px-3.5 py-2.5 text-xs font-bold text-[var(--accent)]"
          >
            <Plus className="h-3.5 w-3.5" />
            新增训练日
          </button>
        </div>

        {addingDay && (
          <div className="space-y-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-card)] p-3 text-xs">
            <input
              type="text"
              placeholder="课名，如：弱项补强"
              value={newDayName}
              onChange={(e) => setNewDayName(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 outline-none focus:border-[var(--accent)]"
            />
            <div className="flex gap-2">
              <select
                aria-label="上下肢分类"
                value={newDayFocus}
                onChange={(e) => setNewDayFocus(e.target.value as 'upper' | 'lower')}
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5"
              >
                <option value="upper">上肢</option>
                <option value="lower">下肢</option>
              </select>
              <button
                type="button"
                onClick={() => void handleAddDay()}
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 font-bold text-[var(--accent-fg)]"
              >
                添加
              </button>
            </div>
          </div>
        )}
      </div>

      {session && (
        <div className="space-y-3">
          {/* 折叠：本节基础配置 */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
            <button
              type="button"
              onClick={() => setMetaOpen((v) => !v)}
              aria-expanded={metaOpen}
              className="flex w-full items-center justify-between gap-2 p-4 text-left"
            >
              <div className="flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-[var(--accent)]" />
                <div>
                  <div className="text-sm font-bold">
                    本节基础配置（{session.id} · {draftName || session.name}）
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {draftFocus === 'upper' ? '上肢' : '下肢'} · 热身 {draftWarmupId} · 拉伸{' '}
                    {draftStretchId}
                  </div>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform ${
                  metaOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {metaOpen && (
              <div className="space-y-3 border-t border-[var(--border-subtle)] px-4 pt-3 pb-4 text-xs">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[10px] text-[var(--text-secondary)]">训练日名称</span>
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => {
                        setDraftName(e.target.value);
                        setDirty(true);
                      }}
                      className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 outline-none focus:border-[var(--accent)]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      肌群部位分类（用于连续下肢轻提示）
                    </span>
                    <select
                      value={draftFocus}
                      onChange={(e) => {
                        setDraftFocus(e.target.value as 'upper' | 'lower');
                        setDirty(true);
                      }}
                      className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5"
                    >
                      <option value="upper">上肢 upper</option>
                      <option value="lower">下肢 lower</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[var(--text-secondary)]">绑定热身流</span>
                    <select
                      value={draftWarmupId}
                      onChange={(e) => {
                        setDraftWarmupId(e.target.value);
                        setDirty(true);
                      }}
                      className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 font-mono"
                    >
                      {!activeFlows.some((f) => f.id === draftWarmupId) && (
                        <option value={draftWarmupId}>{draftWarmupId}</option>
                      )}
                      {activeFlows.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.id} ({f.kind})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[var(--text-secondary)]">绑定拉伸流</span>
                    <select
                      value={draftStretchId}
                      onChange={(e) => {
                        setDraftStretchId(e.target.value);
                        setDirty(true);
                      }}
                      className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 font-mono"
                    >
                      {!activeFlows.some((f) => f.id === draftStretchId) && (
                        <option value={draftStretchId}>{draftStretchId}</option>
                      )}
                      {activeFlows.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.id} ({f.kind})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* 联动计入康复模块 countsTowardRehabIds */}
                <div className="space-y-1">
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    完成本节时自动计入以下康复模块周目标（countsTowardRehabIds）
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeRehabs.map((mod) => {
                      const active = draftRehabIds.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => toggleLinkedRehab(mod.id)}
                          className={`rounded-lg px-2.5 py-1 font-bold ${
                            active
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {mod.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {days.length > 1 && (
                  <div className="border-t border-[var(--border-subtle)] pt-3">
                    {!confirmDeleteDay ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDay(true)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-500/30 px-3 py-1.5 font-bold text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删除训练日 {session.id}
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDeleteDay()}
                          className="rounded-xl bg-red-500/20 px-3 py-1.5 font-bold text-red-300"
                        >
                          确认删除 {session.id}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDay(false)}
                          className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-[var(--text-secondary)]"
                        >
                          取消
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 主训动作列表 */}
          {draftExercises.length === 0 && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-xs text-[var(--text-secondary)]">
              本节尚无主训动作，点击下方「+ 添加动作」开始编排。
            </div>
          )}

          {draftExercises.map((item, exIdx) => {
            const targetEx =
              EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
            const isTimeBased = targetEx?.measure === 'time';

            return (
              <div
                key={`${item.exerciseId}-${exIdx}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-secondary)]">
                    动作 {exIdx + 1}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      aria-label={`替换动作 ${exIdx + 1}`}
                      value={item.exerciseId}
                      onChange={(e) => replaceExercise(exIdx, e.target.value)}
                      className="max-w-[200px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-bold outline-none focus:border-[var(--accent)]"
                    >
                      {!strengthCatalog.some((e) => e.id === item.exerciseId) && (
                        <option value={item.exerciseId}>
                          {targetEx?.name ?? item.exerciseId}
                        </option>
                      )}
                      {strengthCatalog.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name}
                        </option>
                      ))}
                    </select>
                    {targetEx && (
                      <button
                        type="button"
                        onClick={() => {
                          const r = state.exerciseResistance[item.exerciseId];
                          onPreview({
                            exercise: targetEx,
                            tier: r?.tier ?? 1,
                            tempo: item.weeks[1]?.tempo,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5 text-xs font-bold text-[var(--accent)]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>示范</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={exIdx === 0}
                      onClick={() => moveExercise(exIdx, -1)}
                      aria-label={`上移动作 ${exIdx + 1}`}
                      className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={exIdx === draftExercises.length - 1}
                      onClick={() => moveExercise(exIdx, 1)}
                      aria-label={`下移动作 ${exIdx + 1}`}
                      className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftExercises((prev) => prev.filter((_, i) => i !== exIdx));
                        setDirty(true);
                      }}
                      aria-label={`删除动作 ${exIdx + 1}`}
                      className="rounded-lg border border-red-500/30 p-1.5 text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {weeks.map((w) => {
                    const presc = item.weeks[w] ?? {
                      sets: 3,
                      reps: isTimeBased ? undefined : 10,
                      durationSec: isTimeBased ? 30 : undefined,
                      restSec: 75,
                      tempo: '2-0-1',
                    };
                    const showDuration = isTimeBased || presc.durationSec !== undefined;
                    return (
                      <div
                        key={w}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-xs"
                      >
                        <div className="mb-1.5 font-bold text-[var(--accent)]">W{w}</div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="block">
                            <span className="text-[10px] text-[var(--text-secondary)]">组数</span>
                            <input
                              type="number"
                              min={1}
                              max={12}
                              value={presc.sets}
                              onChange={(e) => {
                                const v = Number.parseInt(e.target.value, 10);
                                editPrescription(exIdx, w, { sets: Number.isFinite(v) ? v : 1 });
                              }}
                              className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-mono"
                            />
                          </label>
                          {showDuration ? (
                            <label className="block">
                              <span className="text-[10px] text-[var(--text-secondary)]">
                                时长(秒)
                              </span>
                              <input
                                type="number"
                                min={1}
                                max={600}
                                value={presc.durationSec ?? 30}
                                onChange={(e) => {
                                  const v = Number.parseInt(e.target.value, 10);
                                  editPrescription(exIdx, w, {
                                    durationSec: Number.isFinite(v) && v > 0 ? v : undefined,
                                  });
                                }}
                                className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-mono"
                              />
                            </label>
                          ) : (
                            <label className="block">
                              <span className="text-[10px] text-[var(--text-secondary)]">次数</span>
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={presc.reps ?? 10}
                                onChange={(e) => {
                                  const v = Number.parseInt(e.target.value, 10);
                                  editPrescription(exIdx, w, {
                                    reps: Number.isFinite(v) && v > 0 ? v : undefined,
                                  });
                                }}
                                className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-mono"
                              />
                            </label>
                          )}
                          <label className="block">
                            <span className="text-[10px] text-[var(--text-secondary)]">组休(秒)</span>
                            <input
                              type="number"
                              min={0}
                              max={300}
                              step={15}
                              value={presc.restSec}
                              onChange={(e) => {
                                const v = Number.parseInt(e.target.value, 10);
                                editPrescription(exIdx, w, { restSec: Number.isFinite(v) ? v : 0 });
                              }}
                              className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-mono"
                            />
                          </label>
                          <label className="block">
                            <span className="text-[10px] text-[var(--text-secondary)]">节奏</span>
                            <input
                              type="text"
                              placeholder="2-0-1"
                              value={presc.tempo ?? ''}
                              onChange={(e) =>
                                editPrescription(exIdx, w, { tempo: e.target.value })
                              }
                              className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-mono"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleAddExercise}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)]/15 px-3.5 py-2 text-xs font-bold text-[var(--accent)]"
            >
              <Plus className="h-3.5 w-3.5" />
              添加动作
            </button>

            {dirty && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => syncFromSession(session)}
                  className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--text-secondary)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveSession()}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-extrabold text-[var(--accent-fg)] disabled:opacity-50"
                >
                  {saving ? '保存中…' : '保存本节修改'}
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          {/* 折叠：热身 / 拉伸 / 急救流配置 */}
          <FlowsEditorAccordion
            plans={plans}
            preferredFlowIds={[draftWarmupId, draftStretchId].filter(Boolean)}
            onSaved={onSaved}
          />
        </div>
      )}
    </div>
  );
}
