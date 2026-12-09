import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  deleteRehabModuleFromPlans,
  listActiveExercises,
  slugifyId,
  upsertRehabModuleInPlans,
} from '../../domain/planEditor';
import { useAppStore } from '../../stores/useAppStore';
import type {
  ExerciseDef,
  PlansFileV3,
  RehabCriterion,
  RehabItem,
  RehabModule,
  RehabStage,
  RehabUpgradeRule,
} from '../../types/models';

interface RehabItemListEditorProps {
  items: RehabItem[];
  allExercises: ExerciseDef[];
  protectiveIds?: string[];
  onToggleProtective?: (itemId: string) => void;
  onChange: (next: RehabItem[]) => void;
  addLabel?: string;
}

function RehabItemListEditor({
  items,
  allExercises,
  protectiveIds,
  onToggleProtective,
  onChange,
  addLabel = '添加动作',
}: RehabItemListEditorProps) {
  const moveItem = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const copy = [...items];
    const [picked] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, picked);
    onChange(copy);
  };

  const handleAdd = () => {
    const defaultEx = allExercises.find((e) => e.kind === 'rehab') ?? allExercises[0];
    if (!defaultEx) return;
    const existingIds = new Set(items.map((i) => i.id));
    const id = slugifyId('item', defaultEx.id, existingIds);
    onChange([
      ...items,
      {
        id,
        exerciseId: defaultEx.id,
        sets: 2,
        ...(defaultEx.measure === 'time' ? { durationSec: 30 } : { reps: 10 }),
      },
    ]);
  };

  return (
    <div className="space-y-2">
      {items.map((item, idx) => {
        const patch = (p: Partial<RehabItem>) =>
          onChange(items.map((row, i) => (i === idx ? { ...row, ...p } : row)));
        const isProtective = protectiveIds?.includes(item.id) ?? false;

        return (
          <div
            key={`${item.id}-${idx}`}
            className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5"
          >
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[10px] text-[var(--text-secondary)]">#{idx + 1}</span>
              <select
                aria-label={`康复动作 ${idx + 1}`}
                value={item.exerciseId}
                onChange={(e) => patch({ exerciseId: e.target.value })}
                className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-bold"
              >
                {!allExercises.some((e) => e.id === item.exerciseId) && (
                  <option value={item.exerciseId}>{item.exerciseId}</option>
                )}
                {allExercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.kind})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveItem(idx, -1)}
                aria-label="上移"
                className="rounded-md border border-[var(--border-subtle)] p-1 text-[var(--text-secondary)] disabled:opacity-30"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={idx === items.length - 1}
                onClick={() => moveItem(idx, 1)}
                aria-label="下移"
                className="rounded-md border border-[var(--border-subtle)] p-1 text-[var(--text-secondary)] disabled:opacity-30"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                aria-label="删除"
                className="rounded-md border border-red-500/30 p-1 text-red-400"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <label className="block">
                <span className="text-[10px] text-[var(--text-secondary)]">组数</span>
                <input
                  type="number"
                  min={1}
                  value={item.sets}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    patch({ sets: Number.isFinite(n) && n > 0 ? n : 1 });
                  }}
                  className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[var(--text-secondary)]">次数</span>
                <input
                  type="number"
                  min={1}
                  placeholder="留空"
                  value={item.reps ?? ''}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    patch({ reps: Number.isFinite(n) && n > 0 ? n : undefined });
                  }}
                  className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[var(--text-secondary)]">时长(秒)</span>
                <input
                  type="number"
                  min={1}
                  placeholder="留空"
                  value={item.durationSec ?? ''}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    patch({ durationSec: Number.isFinite(n) && n > 0 ? n : undefined });
                  }}
                  className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="block">
                <span className="text-[10px] text-[var(--text-secondary)]">侧别 side</span>
                <select
                  value={item.side ?? ''}
                  onChange={(e) =>
                    patch({
                      side: (e.target.value || undefined) as RehabItem['side'],
                    })
                  }
                  className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1"
                >
                  <option value="">默认不限</option>
                  <option value="affected">仅患侧 affected</option>
                  <option value="other">仅健侧 other</option>
                  <option value="both">双侧 both</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-[var(--text-secondary)]">弹力带条件</span>
                <select
                  value={item.bandCondition ?? 'always'}
                  onChange={(e) =>
                    patch({
                      bandCondition: e.target.value as RehabItem['bandCondition'],
                    })
                  }
                  className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1"
                >
                  <option value="always">始终显示 always</option>
                  <option value="without-band">仅纯徒手 without-band</option>
                  <option value="with-band">仅开弹力带 with-band</option>
                </select>
              </label>
            </div>

            {onToggleProtective && (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={isProtective}
                  onChange={() => onToggleProtective(item.id)}
                />
                <span>纳入红灯保护降阶版（protectiveItems）</span>
              </label>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={handleAdd}
        className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)]/15 px-2.5 py-1.5 text-[11px] font-bold text-[var(--accent)]"
      >
        <Plus className="h-3 w-3" />
        {addLabel}
      </button>
    </div>
  );
}

interface RehabModuleEditorAccordionProps {
  plans: PlansFileV3;
  mod: RehabModule;
  onSaved: (msg: string) => void;
}

export function RehabModuleEditorAccordion({
  plans,
  mod,
  onSaved,
}: RehabModuleEditorAccordionProps) {
  const { commitPlansUpdate } = useAppStore();
  const allExercises = useMemo(() => listActiveExercises(plans), [plans]);

  const [open, setOpen] = useState(false);
  const [variantsOpen, setVariantsOpen] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [draftName, setDraftName] = useState(mod.name);
  const [draftSided, setDraftSided] = useState(Boolean(mod.sided));
  const [draftScheduleType, setDraftScheduleType] = useState<'daily' | 'weekly'>(mod.schedule.type);
  const [draftWeeklyTarget, setDraftWeeklyTarget] = useState(
    mod.schedule.type === 'weekly' ? mod.schedule.target : 2,
  );
  const [draftStages, setDraftStages] = useState<RehabStage[]>([]);
  const [draftQuickItems, setDraftQuickItems] = useState<RehabItem[]>([]);
  const [draftMinimalItems, setDraftMinimalItems] = useState<RehabItem[]>([]);

  const syncFromMod = () => {
    setDraftName(mod.name);
    setDraftSided(Boolean(mod.sided));
    setDraftScheduleType(mod.schedule.type);
    setDraftWeeklyTarget(mod.schedule.type === 'weekly' ? mod.schedule.target : 2);
    setDraftStages(
      mod.stages.map((s) => ({
        ...s,
        items: s.items.map((i) => ({ ...i })),
        ...(s.protectiveItems ? { protectiveItems: [...s.protectiveItems] } : {}),
        criteria: s.criteria.map((c) => ({ ...c })),
        ...(s.upgradeRule ? { upgradeRule: { ...s.upgradeRule } } : {}),
      })),
    );
    setDraftQuickItems((mod.quickItems ?? []).map((i) => ({ ...i })));
    setDraftMinimalItems((mod.minimalItems ?? []).map((i) => ({ ...i })));
    setStageIdx((prev) => Math.min(prev, Math.max(0, mod.stages.length - 1)));
    setConfirmDelete(false);
    setError('');
  };

  useEffect(() => {
    syncFromMod();
  }, [mod.id, mod.updatedAt]);

  const activeStage = draftStages[stageIdx] ?? draftStages[0];

  const patchActiveStage = (patch: Partial<RehabStage>) => {
    setDraftStages((prev) =>
      prev.map((st, idx) => (idx === stageIdx ? { ...st, ...patch } : st)),
    );
  };

  const handleAddStage = () => {
    const nextNum = draftStages.reduce((m, s) => Math.max(m, s.stage), 0) + 1;
    setDraftStages((prev) => [
      ...prev,
      {
        stage: nextNum,
        title: `阶段 ${nextNum}`,
        summary: '',
        items: [],
        criteria: [],
      },
    ]);
    setStageIdx(draftStages.length);
  };

  const handleRemoveStage = () => {
    if (draftStages.length <= 1) return;
    setDraftStages((prev) => prev.filter((_, idx) => idx !== stageIdx));
    setStageIdx((prev) => Math.max(0, prev - 1));
  };

  const toggleProtective = (itemId: string) => {
    if (!activeStage) return;
    const prev = activeStage.protectiveItems ?? [];
    const next = prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId];
    patchActiveStage({ protectiveItems: next });
  };

  const handleAddCriterion = () => {
    if (!activeStage) return;
    const existingIds = new Set(activeStage.criteria.map((c) => c.id));
    const id = slugifyId('crit', `c${activeStage.criteria.length + 1}`, existingIds);
    patchActiveStage({
      criteria: [...activeStage.criteria, { id, label: '无痛完成', type: 'boolean' }],
    });
  };

  const patchCriterion = (cIdx: number, patch: Partial<RehabCriterion>) => {
    if (!activeStage) return;
    patchActiveStage({
      criteria: activeStage.criteria.map((c, idx) => (idx === cIdx ? { ...c, ...patch } : c)),
    });
  };

  const toggleUpgradeRule = (enabled: boolean) => {
    if (!activeStage) return;
    if (!enabled) {
      patchActiveStage({ upgradeRule: undefined });
    } else {
      const defaults: RehabUpgradeRule = {
        windowDays: 7,
        requiredPassDays: 5,
        minCheckInDays: 3,
        maxPainNextDay: 2,
      };
      patchActiveStage({ upgradeRule: activeStage.upgradeRule ?? defaults });
    }
  };

  const handleSave = async () => {
    if (!draftName.trim()) {
      setError('请填写康复模块名称');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const { changedCount } = await commitPlansUpdate((prev) =>
        upsertRehabModuleInPlans(prev, {
          id: mod.id,
          name: draftName,
          sided: draftSided,
          schedule:
            draftScheduleType === 'weekly'
              ? { type: 'weekly', target: Math.max(1, draftWeeklyTarget) }
              : { type: 'daily' },
          quickItems: draftQuickItems,
          minimalItems: draftMinimalItems,
          stages: draftStages,
        }),
      );
      onSaved(changedCount > 0 ? `已保存「${draftName.trim()}」` : '内容无变化');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存康复模块失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setError('');
    try {
      await commitPlansUpdate((prev) => deleteRehabModuleFromPlans(prev, mod.id));
      setConfirmDelete(false);
      onSaved(`已删除康复模块「${mod.name}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除康复模块失败');
      setConfirmDelete(false);
    }
  };

  return (
    <div className="border-t border-[var(--border-subtle)] pt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold text-[var(--accent)]"
      >
        <span className="inline-flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          编辑模块规则与处方（{mod.stages.length} 个阶段）
        </span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-3 space-y-3 rounded-xl bg-[var(--bg-page)] p-3 text-xs">
          {/* 基本属性 */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="text-[10px] text-[var(--text-secondary)]">模块名称</span>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5"
              />
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="block">
                <span className="text-[10px] text-[var(--text-secondary)]">频率类型</span>
                <select
                  value={draftScheduleType}
                  onChange={(e) => setDraftScheduleType(e.target.value as 'daily' | 'weekly')}
                  className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5"
                >
                  <option value="daily">每日 daily</option>
                  <option value="weekly">每周目标 weekly</option>
                </select>
              </label>
              {draftScheduleType === 'weekly' && (
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">每周目标次数</span>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    value={draftWeeklyTarget}
                    onChange={(e) => {
                      const n = Number.parseInt(e.target.value, 10);
                      if (Number.isFinite(n) && n > 0) setDraftWeeklyTarget(n);
                    }}
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5 font-mono"
                  />
                </label>
              )}
            </div>
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={draftSided}
              onChange={(e) => setDraftSided(e.target.checked)}
            />
            <span>区分重点患侧（左/右脚或左/右侧，sided）</span>
          </label>

          {/* 阶段切换与编辑 */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {draftStages.map((s, idx) => (
                  <button
                    key={`${s.stage}-${idx}`}
                    type="button"
                    onClick={() => setStageIdx(idx)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      idx === stageIdx
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    阶段 {s.stage}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleAddStage}
                  className="inline-flex items-center gap-0.5 rounded-lg border border-dashed border-[var(--accent)]/50 px-2 py-1 text-[11px] font-bold text-[var(--accent)]"
                >
                  <Plus className="h-3 w-3" />
                  新增阶段
                </button>
              </div>
              {draftStages.length > 1 && (
                <button
                  type="button"
                  onClick={handleRemoveStage}
                  className="text-[11px] text-red-400 hover:underline"
                >
                  删除此阶段
                </button>
              )}
            </div>

            {activeStage && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[10px] text-[var(--text-secondary)]">阶段标题</span>
                    <input
                      type="text"
                      value={activeStage.title}
                      onChange={(e) => patchActiveStage({ title: e.target.value })}
                      className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[var(--text-secondary)]">阶段说明</span>
                    <input
                      type="text"
                      value={activeStage.summary}
                      onChange={(e) => patchActiveStage({ summary: e.target.value })}
                      className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5"
                    />
                  </label>
                </div>

                {/* 本阶段动作清单 */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold">本阶段动作清单（items）</div>
                  <RehabItemListEditor
                    items={activeStage.items}
                    allExercises={allExercises}
                    protectiveIds={activeStage.protectiveItems}
                    onToggleProtective={toggleProtective}
                    onChange={(next) => patchActiveStage({ items: next })}
                  />
                </div>

                {/* 自评项 criteria */}
                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold">
                      康复后自评项（criteria，{activeStage.criteria.length} 项）
                    </span>
                    <button
                      type="button"
                      onClick={handleAddCriterion}
                      className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--accent)]/15 px-2 py-1 text-[11px] font-bold text-[var(--accent)]"
                    >
                      <Plus className="h-3 w-3" />
                      添加自评
                    </button>
                  </div>
                  {activeStage.criteria.map((c, cIdx) => (
                    <div
                      key={`${c.id}-${cIdx}`}
                      className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[var(--bg-page)] p-2"
                    >
                      <input
                        type="text"
                        value={c.label}
                        onChange={(e) => patchCriterion(cIdx, { label: e.target.value })}
                        placeholder="自评描述"
                        className="min-w-[120px] flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                      />
                      <select
                        value={c.type}
                        onChange={(e) =>
                          patchCriterion(cIdx, {
                            type: e.target.value as 'boolean' | 'number',
                          })
                        }
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                      >
                        <option value="boolean">是/否</option>
                        <option value="number">数值</option>
                      </select>
                      {c.type === 'number' && (
                        <input
                          type="number"
                          placeholder="达标阈值"
                          value={c.threshold ?? ''}
                          onChange={(e) => {
                            const n = Number.parseFloat(e.target.value);
                            patchCriterion(cIdx, {
                              threshold: Number.isFinite(n) ? n : undefined,
                            });
                          }}
                          className="w-20 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-mono"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          patchActiveStage({
                            criteria: activeStage.criteria.filter((_, i) => i !== cIdx),
                          })
                        }
                        aria-label="删除自评"
                        className="rounded-md border border-red-500/30 p-1 text-red-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* 升阶窗口规则 upgradeRule */}
                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2">
                  <label className="inline-flex items-center gap-1.5 font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(activeStage.upgradeRule)}
                      onChange={(e) => toggleUpgradeRule(e.target.checked)}
                    />
                    <span>启用滑动窗口自动升阶评估（upgradeRule）</span>
                  </label>
                  {activeStage.upgradeRule && (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <label className="block">
                        <span className="text-[10px] text-[var(--text-secondary)]">窗口天数</span>
                        <input
                          type="number"
                          min={1}
                          value={activeStage.upgradeRule.windowDays}
                          onChange={(e) => {
                            const n = Number.parseInt(e.target.value, 10);
                            if (Number.isFinite(n) && n > 0) {
                              patchActiveStage({
                                upgradeRule: { ...activeStage.upgradeRule!, windowDays: n },
                              });
                            }
                          }}
                          className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-[var(--text-secondary)]">需达标天数</span>
                        <input
                          type="number"
                          min={1}
                          value={activeStage.upgradeRule.requiredPassDays}
                          onChange={(e) => {
                            const n = Number.parseInt(e.target.value, 10);
                            if (Number.isFinite(n) && n > 0) {
                              patchActiveStage({
                                upgradeRule: { ...activeStage.upgradeRule!, requiredPassDays: n },
                              });
                            }
                          }}
                          className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-[var(--text-secondary)]">最少打卡天</span>
                        <input
                          type="number"
                          min={0}
                          value={activeStage.upgradeRule.minCheckInDays}
                          onChange={(e) => {
                            const n = Number.parseInt(e.target.value, 10);
                            if (Number.isFinite(n) && n >= 0) {
                              patchActiveStage({
                                upgradeRule: { ...activeStage.upgradeRule!, minCheckInDays: n },
                              });
                            }
                          }}
                          className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-[var(--text-secondary)]">
                          次日痛感上限
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          value={activeStage.upgradeRule.maxPainNextDay}
                          onChange={(e) => {
                            const n = Number.parseFloat(e.target.value);
                            if (Number.isFinite(n) && n >= 0 && n <= 10) {
                              patchActiveStage({
                                upgradeRule: { ...activeStage.upgradeRule!, maxPainNextDay: n },
                              });
                            }
                          }}
                          className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 嵌套折叠：快捷版 quickItems & 保底版 minimalItems */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
            <button
              type="button"
              onClick={() => setVariantsOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-left font-bold"
            >
              <span>
                快捷版（{draftQuickItems.length}）与 2 分钟保底版（{draftMinimalItems.length}）
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${variantsOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {variantsOpen && (
              <div className="space-y-3 border-t border-[var(--border-subtle)] p-2.5">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold">快捷/精简版（quickItems）</div>
                  <RehabItemListEditor
                    items={draftQuickItems}
                    allExercises={allExercises}
                    onChange={setDraftQuickItems}
                    addLabel="添加快捷项"
                  />
                </div>
                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                  <div className="text-[11px] font-semibold">2 分钟忙碌保底版（minimalItems）</div>
                  <RehabItemListEditor
                    items={draftMinimalItems}
                    allExercises={allExercises}
                    onChange={setDraftMinimalItems}
                    addLabel="添加保底项"
                  />
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-red-300">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="rounded-xl border border-red-500/30 px-3 py-2 font-bold text-red-400 hover:bg-red-500/10"
              >
                删除模块
              </button>
            ) : (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="rounded-xl bg-red-500/20 px-3 py-2 font-bold text-red-300"
                >
                  确认删除
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-[var(--text-secondary)]"
                >
                  取消
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={syncFromMod}
                className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 font-bold text-[var(--text-secondary)]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 font-extrabold text-[var(--accent-fg)] disabled:opacity-50"
              >
                {saving ? '保存中…' : '保存模块'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface NewRehabModuleCardProps {
  plans: PlansFileV3;
  onSaved: (msg: string) => void;
}

export function NewRehabModuleCard({ plans, onSaved }: NewRehabModuleCardProps) {
  const { commitPlansUpdate } = useAppStore();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [scheduleType, setScheduleType] = useState<'daily' | 'weekly'>('daily');
  const [weeklyTarget, setWeeklyTarget] = useState(3);
  const [sided, setSided] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    setError('');
    const trimmed = name.trim();
    if (!trimmed) {
      setError('请输入康复模块名称');
      return;
    }
    const existingIds = new Set(Object.keys(plans.rehabModules));
    const id = slugifyId('rehab', trimmed, existingIds);
    try {
      await commitPlansUpdate((prev) =>
        upsertRehabModuleInPlans(prev, {
          id,
          name: trimmed,
          sided,
          schedule:
            scheduleType === 'weekly'
              ? { type: 'weekly', target: Math.max(1, weeklyTarget) }
              : { type: 'daily' },
          stages: [
            {
              stage: 1,
              title: '阶段 1',
              summary: '基础激活与稳定性建立',
              items: [],
              criteria: [],
            },
          ],
        }),
      );
      setName('');
      setOpen(false);
      onSaved(`已新增康复模块「${trimmed}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '新增康复模块失败');
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--accent)]/50 bg-[var(--bg-card)] py-3 text-xs font-bold text-[var(--accent)]"
      >
        <Plus className="h-4 w-4" />
        新增康复模块
      </button>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-card)] p-4 text-xs">
      <div className="font-bold text-[var(--accent)]">新增康复模块</div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          type="text"
          placeholder="模块名称，如：右肩袖稳定"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 outline-none focus:border-[var(--accent)]"
        />
        <div className="flex gap-1.5">
          <select
            aria-label="频率类型"
            value={scheduleType}
            onChange={(e) => setScheduleType(e.target.value as 'daily' | 'weekly')}
            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2"
          >
            <option value="daily">每日卡片</option>
            <option value="weekly">每周目标</option>
          </select>
          {scheduleType === 'weekly' && (
            <input
              type="number"
              min={1}
              max={14}
              value={weeklyTarget}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                if (Number.isFinite(n) && n > 0) setWeeklyTarget(n);
              }}
              className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-2 font-mono"
            />
          )}
        </div>
      </div>

      <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
        <input type="checkbox" checked={sided} onChange={(e) => setSided(e.target.checked)} />
        <span>区分重点患侧（左/右）</span>
      </label>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-2 text-red-300">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError('');
          }}
          className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 font-bold text-[var(--text-secondary)]"
        >
          取消
        </button>
        <button
          type="button"
          onClick={() => void handleCreate()}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 font-extrabold text-[var(--accent-fg)]"
        >
          创建模块
        </button>
      </div>
    </div>
  );
}
