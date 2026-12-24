import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Footprints, Plus, Trash2 } from 'lucide-react';
import {
  deleteRehabModuleFromPlans,
  listActiveExercises,
  upsertRehabModuleInPlans,
} from '../../domain/planEditor';
import { useAppStore } from '../../stores/useAppStore';
import { SegmentedControl, StepperField, ToggleSwitch } from '../ui/FormKit';
import { RehabItemListEditor } from './RehabItemListEditor';
import type {
  PlansFile,
  RehabCriterion,
  RehabItem,
  RehabModule,
  RehabStage,
  RehabUpgradeRule,
} from '../../types/models';

export { NewRehabModuleCard } from './NewRehabModuleCard';

interface RehabModuleEditorAccordionProps {
  plans: PlansFile;
  mod: RehabModule;
  onSaved: (msg: string) => void;
}

export function RehabModuleEditorAccordion({
  plans,
  mod,
  onSaved,
}: RehabModuleEditorAccordionProps) {
  const commitPlansUpdate = useAppStore((s) => s.commitPlansUpdate);
  const updateRehabState = useAppStore((s) => s.updateRehabState);
  const allExercises = useMemo(() => listActiveExercises(plans), [plans]);
  const customIds = useMemo(
    () =>
      new Set(
        Object.keys(plans.customExercises).filter((k) => !plans.customExercises[k].deletedAt),
      ),
    [plans.customExercises],
  );

  const [open, setOpen] = useState(false);
  const [variantsOpen, setVariantsOpen] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState(mod.name);
  const [sided, setSided] = useState(Boolean(mod.sided));
  const [scheduleType, setScheduleType] = useState<'daily' | 'weekly'>(mod.schedule.type);
  const [weeklyTarget, setWeeklyTarget] = useState(
    mod.schedule.type === 'weekly' ? mod.schedule.target : 3,
  );
  const [stages, setStages] = useState<RehabStage[]>(() => structuredClone(mod.stages));
  const [quickItems, setQuickItems] = useState<RehabItem[]>(() =>
    structuredClone(mod.quickItems ?? []),
  );
  const [minimalItems, setMinimalItems] = useState<RehabItem[]>(() =>
    structuredClone(mod.minimalItems ?? []),
  );
  const [dirty, setDirty] = useState(false);
  const [remoteUpdatedWhileDirty, setRemoteUpdatedWhileDirty] = useState(false);

  const hydrateFromMod = () => {
    setName(mod.name);
    setSided(Boolean(mod.sided));
    setScheduleType(mod.schedule.type);
    setWeeklyTarget(mod.schedule.type === 'weekly' ? mod.schedule.target : 3);
    setStages(structuredClone(mod.stages));
    setQuickItems(structuredClone(mod.quickItems ?? []));
    setMinimalItems(structuredClone(mod.minimalItems ?? []));
    setStageIdx((i) => Math.min(i, Math.max(0, mod.stages.length - 1)));
    setDirty(false);
    setRemoteUpdatedWhileDirty(false);
    setConfirmDelete(false);
    setError('');
  };

  useEffect(() => {
    if (dirty) {
      setRemoteUpdatedWhileDirty(true);
      return;
    }
    hydrateFromMod();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mod.id, mod.updatedAt]);

  const currentStage = stages[stageIdx] ?? stages[0];

  const updateCurrentStage = (updater: (st: RehabStage) => RehabStage) => {
    setStages((prev) => prev.map((st, i) => (i === stageIdx ? updater(st) : st)));
    setDirty(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('模块名称不能为空');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await commitPlansUpdate((prev) =>
        upsertRehabModuleInPlans(prev, {
          id: mod.id,
          name: name.trim(),
          ...(sided ? { sided: true } : {}),
          schedule:
            scheduleType === 'daily'
              ? { type: 'daily' }
              : { type: 'weekly', target: Math.max(1, weeklyTarget) },
          stages,
          ...(quickItems.length > 0 ? { quickItems } : {}),
          ...(minimalItems.length > 0 ? { minimalItems } : {}),
        }),
      );
      const curUserStage = useAppStore.getState().state?.rehabStates[mod.id]?.stage;
      const maxStageNum = Math.max(1, stages.length);
      if (curUserStage !== undefined && curUserStage > maxStageNum) {
        await updateRehabState(mod.id, { stage: maxStageNum, clearSnooze: true });
      }
      setDirty(false);
      setRemoteUpdatedWhileDirty(false);
      onSaved(`已保存康复模块「${name.trim()}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存模块失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setError('');
    setSaving(true);
    try {
      await commitPlansUpdate((prev) => deleteRehabModuleFromPlans(prev, mod.id));
      setConfirmDelete(false);
      onSaved(`已删除康复模块「${mod.name}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除模块失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="surface-card overflow-hidden rounded-3xl">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-4 text-left"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--rehab-soft)] text-[var(--rehab)]">
            <Footprints className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-black">{mod.name}</div>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              {mod.schedule.type === 'daily' ? '每日打卡' : `每周目标 ${mod.schedule.target} 次`} · 共{' '}
              {mod.stages.length} 个阶段 · 编辑动作处方与升阶条件
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-[var(--text-secondary)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="space-y-4 border-t border-[var(--border-subtle)] p-4 text-xs">
          {remoteUpdatedWhileDirty && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-300">
              <span>云端康复模块已更新，当前保留你的本地草稿。</span>
              <button
                type="button"
                onClick={hydrateFromMod}
                className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 text-amber-200"
              >
                放弃草稿并载入最新
              </button>
            </div>
          )}

          {/* 基础信息 */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[var(--text-secondary)]">模块名称</label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-bold outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[var(--text-secondary)]">打卡频率</label>
              <SegmentedControl
                size="sm"
                className="w-full"
                value={scheduleType}
                options={[
                  { value: 'daily', label: '每日独立打卡' },
                  { value: 'weekly', label: '按周目标打卡' },
                ]}
                onChange={(v) => {
                  setScheduleType(v);
                  setDirty(true);
                }}
              />
            </div>

            {scheduleType === 'weekly' && (
              <StepperField
                label="每周目标次数"
                unit="次/周"
                value={weeklyTarget}
                min={1}
                max={14}
                onChange={(v) => {
                  setWeeklyTarget(v);
                  setDirty(true);
                }}
                compact
              />
            )}

            <div className="flex items-center justify-between rounded-xl bg-[var(--bg-card)] px-3 py-2">
              <span className="font-bold text-[var(--text-secondary)]">区分重点患侧（左/右）</span>
              <ToggleSwitch
                checked={sided}
                onChange={(v) => {
                  setSided(v);
                  setDirty(true);
                }}
                label="区分重点患侧"
              />
            </div>
          </div>

          {/* 阶段切换条 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {stages.map((st, i) => (
                <button
                  key={st.stage}
                  type="button"
                  onClick={() => setStageIdx(i)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                    i === stageIdx
                      ? 'bg-[var(--rehab)] text-[var(--rehab-fg)]'
                      : 'bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  阶段 {st.stage}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const nextNum = stages.length + 1;
                  setStages((prev) => [
                    ...prev,
                    {
                      stage: nextNum,
                      title: `阶段 ${nextNum}`,
                      summary: '',
                      items: [],
                      criteria: [],
                    },
                  ]);
                  setStageIdx(stages.length);
                  setDirty(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--rehab-soft)] px-2.5 py-1.5 text-[11px] font-black text-[var(--rehab)]"
              >
                <Plus className="h-3 w-3" />
                <span>新增阶段</span>
              </button>
              {stages.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = stages
                      .filter((_, i) => i !== stageIdx)
                      .map((st, i) => ({ ...st, stage: i + 1 }));
                    setStages(next);
                    setStageIdx(Math.max(0, stageIdx - 1));
                    setDirty(true);
                  }}
                  className="rounded-xl bg-[var(--danger-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--danger)]"
                >
                  删当前阶段
                </button>
              )}
            </div>
          </div>

          {/* 当前阶段详情 */}
          {currentStage && (
            <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)]">阶段名称</label>
                  <input
                    type="text"
                    value={currentStage.title}
                    onChange={(e) =>
                      updateCurrentStage((st) => ({ ...st, title: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-bold outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)]">阶段目标摘要</label>
                  <input
                    type="text"
                    value={currentStage.summary}
                    onChange={(e) =>
                      updateCurrentStage((st) => ({ ...st, summary: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                  本阶段动作处方（{currentStage.items.length} 项）
                </div>
                <RehabItemListEditor
                  items={currentStage.items}
                  allExercises={allExercises}
                  customIds={customIds}
                  protectiveIds={currentStage.protectiveItems}
                  onToggleProtective={(itemId) =>
                    updateCurrentStage((st) => {
                      const set = new Set(st.protectiveItems ?? []);
                      if (set.has(itemId)) set.delete(itemId);
                      else set.add(itemId);
                      return { ...st, protectiveItems: Array.from(set) };
                    })
                  }
                  onChange={(nextItems) => updateCurrentStage((st) => ({ ...st, items: nextItems }))}
                />
              </div>

              {/* 升阶自评指标 */}
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                    打卡结束自评项（{currentStage.criteria.length} 项）
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentStage((st) => ({
                        ...st,
                        criteria: [
                          ...st.criteria,
                          {
                            id: `c-${Date.now().toString(36)}`,
                            label: '完成无明显痛感或晃动？',
                            type: 'boolean',
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-card)] px-2 py-1 text-[11px] font-bold text-[var(--accent)]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>加自评项</span>
                  </button>
                </div>

                {currentStage.criteria.map((c: RehabCriterion, cIdx: number) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-card)] p-2.5"
                  >
                    <input
                      type="text"
                      value={c.label}
                      onChange={(e) =>
                        updateCurrentStage((st) => ({
                          ...st,
                          criteria: st.criteria.map((x, i) =>
                            i === cIdx ? { ...x, label: e.target.value } : x,
                          ),
                        }))
                      }
                      className="h-9 min-w-[160px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 text-xs outline-none focus:border-[var(--accent)]"
                    />
                    <SegmentedControl
                      size="sm"
                      value={c.type}
                      options={[
                        { value: 'boolean', label: '是/否' },
                        { value: 'number', label: '达标数值' },
                      ]}
                      onChange={(t) =>
                        updateCurrentStage((st) => ({
                          ...st,
                          criteria: st.criteria.map((x, i) =>
                            i === cIdx
                              ? {
                                  ...x,
                                  type: t,
                                  ...(t === 'number'
                                    ? { threshold: x.threshold ?? 20 }
                                    : { threshold: undefined }),
                                }
                              : x,
                          ),
                        }))
                      }
                    />
                    {c.type === 'number' && (
                      <div className="w-28">
                        <StepperField
                          value={c.threshold ?? 20}
                          min={1}
                          max={300}
                          onChange={(v) =>
                            updateCurrentStage((st) => ({
                              ...st,
                              criteria: st.criteria.map((x, i) =>
                                i === cIdx ? { ...x, threshold: v } : x,
                              ),
                            }))
                          }
                          compact
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentStage((st) => ({
                          ...st,
                          criteria: st.criteria.filter((_, i) => i !== cIdx),
                        }))
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* 滑动窗口升阶规则 */}
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                    启用半自动升阶提醒规则
                  </span>
                  <ToggleSwitch
                    checked={Boolean(currentStage.upgradeRule)}
                    onChange={(on) =>
                      updateCurrentStage((st) => ({
                        ...st,
                        upgradeRule: on
                          ? {
                              windowDays: 7,
                              requiredPassDays: 5,
                              minCheckInDays: 3,
                              maxPainNextDay: 2,
                            }
                          : undefined,
                      }))
                    }
                    label="启用升阶规则"
                  />
                </div>

                {currentStage.upgradeRule && (
                  <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                    {(
                      [
                        { key: 'windowDays', label: '考察窗口', unit: '天', min: 1, max: 30 },
                        { key: 'requiredPassDays', label: '达标天数', unit: '天', min: 1, max: 30 },
                        { key: 'minCheckInDays', label: '最少微日志', unit: '天', min: 0, max: 30 },
                        { key: 'maxPainNextDay', label: '次日痛感上限', unit: '分', min: 0, max: 10 },
                      ] as Array<{
                        key: keyof RehabUpgradeRule;
                        label: string;
                        unit: string;
                        min: number;
                        max: number;
                      }>
                    ).map((f) => (
                      <StepperField
                        key={f.key}
                        label={f.label}
                        unit={f.unit}
                        value={currentStage.upgradeRule![f.key]}
                        min={f.min}
                        max={f.max}
                        onChange={(v) =>
                          updateCurrentStage((st) => ({
                            ...st,
                            upgradeRule: { ...st.upgradeRule!, [f.key]: v },
                          }))
                        }
                        compact
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 精简版 / 2 分钟保底版配置（折叠） */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
            <button
              type="button"
              onClick={() => setVariantsOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-bold text-[var(--text-secondary)]"
            >
              <span>
                精简版（{quickItems.length} 项）与忙碌保底版（{minimalItems.length} 项）
              </span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${variantsOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {variantsOpen && (
              <div className="space-y-4 border-t border-[var(--border-subtle)] p-3.5">
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                    忙碌日 2 分钟保底版
                  </div>
                  <RehabItemListEditor
                    items={minimalItems}
                    allExercises={allExercises}
                    customIds={customIds}
                    onChange={(next) => {
                      setMinimalItems(next);
                      setDirty(true);
                    }}
                    addLabel="添加保底版动作"
                  />
                </div>
                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                    关联主训日精简补做版
                  </div>
                  <RehabItemListEditor
                    items={quickItems}
                    allExercises={allExercises}
                    customIds={customIds}
                    onChange={(next) => {
                      setQuickItems(next);
                      setDirty(true);
                    }}
                    addLabel="添加精简版动作"
                  />
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--danger)]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>删除此模块</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDelete()}
                  className="rounded-xl bg-[var(--danger)] px-3 py-1.5 text-xs font-black text-white"
                >
                  确认删除
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-bold"
                >
                  取消
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={saving || !dirty}
              onClick={() => void handleSave()}
              className="tap-scale rounded-2xl bg-[var(--accent)] px-5 py-2.5 text-xs font-black text-[var(--accent-fg)] disabled:opacity-45"
            >
              {saving ? '保存中…' : '保存模块配置'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
