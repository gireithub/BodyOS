import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2, Wind } from 'lucide-react';
import {
  deleteFlowFromPlans,
  listActiveExercises,
  listActiveFlows,
  listActiveRehabModules,
  slugifyId,
  upsertFlowInPlans,
} from '../../domain/planEditor';
import { useAppStore } from '../../stores/useAppStore';
import type { FlowItem, FlowTemplate, PlansFileV3 } from '../../types/models';

interface FlowsEditorAccordionProps {
  plans: PlansFileV3;
  preferredFlowIds?: string[];
  onSaved: (msg: string) => void;
}

const KIND_LABEL: Record<FlowTemplate['kind'], string> = {
  warmup: '热身',
  stretch: '拉伸',
  acute: '急救',
};

export function FlowsEditorAccordion({
  plans,
  preferredFlowIds = [],
  onSaved,
}: FlowsEditorAccordionProps) {
  const { commitPlansUpdate } = useAppStore();
  const [open, setOpen] = useState(false);

  const activeFlows = useMemo(() => listActiveFlows(plans), [plans]);
  const allExercises = useMemo(() => listActiveExercises(plans), [plans]);
  const activeRehabs = useMemo(() => listActiveRehabModules(plans), [plans]);

  const sortedFlows = useMemo(() => {
    const prefSet = new Set(preferredFlowIds);
    return [...activeFlows].sort((a, b) => {
      const ap = prefSet.has(a.id) ? 0 : 1;
      const bp = prefSet.has(b.id) ? 0 : 1;
      if (ap !== bp) return ap - bp;
      return a.id.localeCompare(b.id);
    });
  }, [activeFlows, preferredFlowIds]);

  const [selectedId, setSelectedId] = useState<string>(
    preferredFlowIds[0] ?? sortedFlows[0]?.id ?? '',
  );
  const [creating, setCreating] = useState(false);
  const [newFlowName, setNewFlowName] = useState('');
  const [newFlowKind, setNewFlowKind] = useState<FlowTemplate['kind']>('warmup');

  const [draftKind, setDraftKind] = useState<FlowTemplate['kind']>('warmup');
  const [draftItems, setDraftItems] = useState<FlowItem[]>([]);
  const [draftPrependIds, setDraftPrependIds] = useState<string[]>([]);
  const [draftSkipRehabId, setDraftSkipRehabId] = useState<string>('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const currentFlow = activeFlows.find((f) => f.id === selectedId) ?? sortedFlows[0];

  useEffect(() => {
    if (!currentFlow) return;
    if (selectedId !== currentFlow.id) {
      setSelectedId(currentFlow.id);
    }
  }, [currentFlow?.id]);

  const syncDraftFromCurrent = (flow: FlowTemplate | undefined) => {
    if (!flow) return;
    setDraftKind(flow.kind);
    setDraftItems(
      flow.items.map((i) => ({
        ...i,
        ...(i.weightRatioOf ? { weightRatioOf: { ...i.weightRatioOf } } : {}),
      })),
    );
    setDraftPrependIds([...(flow.prependFlowIds ?? [])]);
    setDraftSkipRehabId(flow.prependSkippableIfRehabDoneId ?? '');
    setConfirmDelete(false);
    setError('');
  };

  useEffect(() => {
    syncDraftFromCurrent(currentFlow);
  }, [currentFlow?.id, currentFlow?.updatedAt]);

  const moveItem = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= draftItems.length) return;
    setDraftItems((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, picked);
      return copy;
    });
  };

  const handleAddItem = () => {
    const defaultEx =
      allExercises.find((e) =>
        draftKind === 'stretch' ? e.kind === 'stretch' : e.kind === 'mobility',
      ) ?? allExercises[0];
    if (!defaultEx) return;
    setDraftItems((prev) => [
      ...prev,
      {
        exerciseId: defaultEx.id,
        sets: 1,
        ...(defaultEx.measure === 'time' ? { durationSec: 30 } : { reps: 10 }),
      },
    ]);
  };

  const handleCreateFlow = async () => {
    setError('');
    const existingIds = new Set(Object.keys(plans.flows));
    const id = slugifyId(newFlowKind, newFlowName || newFlowKind, existingIds);
    try {
      await commitPlansUpdate((prev) =>
        upsertFlowInPlans(prev, {
          id,
          kind: newFlowKind,
          items: [],
        }),
      );
      setCreating(false);
      setNewFlowName('');
      setSelectedId(id);
      onSaved(`已新建流程 ${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '新建流程失败');
    }
  };

  const handleSave = async () => {
    if (!currentFlow) return;
    setSaving(true);
    setError('');
    try {
      const { changedCount } = await commitPlansUpdate((prev) =>
        upsertFlowInPlans(prev, {
          id: currentFlow.id,
          kind: draftKind,
          items: draftItems,
          prependFlowIds: draftPrependIds,
          prependSkippableIfRehabDoneId: draftSkipRehabId || undefined,
        }),
      );
      onSaved(changedCount > 0 ? `已保存流程 ${currentFlow.id}` : '内容无变化');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存流程失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!currentFlow) return;
    setError('');
    try {
      await commitPlansUpdate((prev) => deleteFlowFromPlans(prev, currentFlow.id));
      setConfirmDelete(false);
      onSaved(`已删除流程 ${currentFlow.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除流程失败');
      setConfirmDelete(false);
    }
  };

  const togglePrepend = (fid: string) => {
    setDraftPrependIds((prev) =>
      prev.includes(fid) ? prev.filter((x) => x !== fid) : [...prev, fid],
    );
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 p-4 text-left"
      >
        <div className="flex items-center gap-2">
          <Wind className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <div className="text-sm font-bold">
              热身 / 拉伸 / 急救流配置（{activeFlows.length} 个）
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              编辑任意流程的动作清单、热身负重比例与前置跳过联动
            </div>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] px-4 pt-3 pb-4 text-xs">
          {/* 选择或新建流 */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="选择要编辑的流程"
              value={currentFlow?.id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="min-w-[160px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono font-bold outline-none focus:border-[var(--accent)]"
            >
              {sortedFlows.map((f) => (
                <option key={f.id} value={f.id}>
                  [{KIND_LABEL[f.kind]}] {f.id}
                  {preferredFlowIds.includes(f.id) ? '（本节绑定）' : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)]/15 px-3 py-2 font-bold text-[var(--accent)]"
            >
              <Plus className="h-3.5 w-3.5" />
              新建流
            </button>
          </div>

          {creating && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-page)] p-2.5">
              <input
                type="text"
                placeholder="流程标识关键词（可选，如 upper-light）"
                value={newFlowName}
                onChange={(e) => setNewFlowName(e.target.value)}
                className="min-w-[140px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5"
              />
              <select
                aria-label="新流程类型"
                value={newFlowKind}
                onChange={(e) => setNewFlowKind(e.target.value as FlowTemplate['kind'])}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5"
              >
                <option value="warmup">热身 warmup</option>
                <option value="stretch">拉伸 stretch</option>
                <option value="acute">急救 acute</option>
              </select>
              <button
                type="button"
                onClick={() => void handleCreateFlow()}
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 font-bold text-[var(--accent-fg)]"
              >
                创建
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-red-300">
              {error}
            </div>
          )}

          {currentFlow && (
            <div className="space-y-3 rounded-xl bg-[var(--bg-page)] p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">流程类型 kind</span>
                  <select
                    value={draftKind}
                    onChange={(e) => setDraftKind(e.target.value as FlowTemplate['kind'])}
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5"
                  >
                    <option value="warmup">热身 warmup</option>
                    <option value="stretch">拉伸 stretch</option>
                    <option value="acute">急救 acute</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    若已完成某康复则允许跳过前置流
                  </span>
                  <select
                    value={draftSkipRehabId}
                    onChange={(e) => setDraftSkipRehabId(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5"
                  >
                    <option value="">不联动</option>
                    {activeRehabs.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.id})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* 前置流 prependFlowIds */}
              <div className="space-y-1">
                <div className="text-[10px] text-[var(--text-secondary)]">
                  前置流（prependFlowIds，开始本流前自动插入）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeFlows
                    .filter((f) => f.id !== currentFlow.id)
                    .map((f) => {
                      const active = draftPrependIds.includes(f.id);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => togglePrepend(f.id)}
                          className={`rounded-lg px-2 py-1 font-mono text-[11px] ${
                            active
                              ? 'bg-[var(--accent)] font-bold text-[var(--accent-fg)]'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {f.id}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* 动作条目列表 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">动作清单（{draftItems.length} 项）</span>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)]/15 px-2.5 py-1 text-[11px] font-bold text-[var(--accent)]"
                  >
                    <Plus className="h-3 w-3" />
                    添加动作
                  </button>
                </div>

                {draftItems.map((item, idx) => {
                  const patchItem = (patch: Partial<FlowItem>) =>
                    setDraftItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
                    );
                  const hasRatio = Boolean(item.weightRatioOf);
                  return (
                    <div
                      key={`${item.exerciseId}-${idx}`}
                      className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                          #{idx + 1}
                        </span>
                        <select
                          aria-label={`流程第 ${idx + 1} 项动作`}
                          value={item.exerciseId}
                          onChange={(e) => patchItem({ exerciseId: e.target.value })}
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
                          disabled={idx === draftItems.length - 1}
                          onClick={() => moveItem(idx, 1)}
                          aria-label="下移"
                          className="rounded-md border border-[var(--border-subtle)] p-1 text-[var(--text-secondary)] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                          }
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
                            placeholder="1"
                            value={item.sets ?? ''}
                            onChange={(e) => {
                              const n = Number.parseInt(e.target.value, 10);
                              patchItem({ sets: Number.isFinite(n) && n > 0 ? n : undefined });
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
                              patchItem({ reps: Number.isFinite(n) && n > 0 ? n : undefined });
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
                              patchItem({
                                durationSec: Number.isFinite(n) && n > 0 ? n : undefined,
                              });
                            }}
                            className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono"
                          />
                        </label>
                      </div>

                      {/* 热身负重比例 weightRatioOf */}
                      <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-1.5">
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                          <input
                            type="checkbox"
                            checked={hasRatio}
                            onChange={(e) =>
                              patchItem({
                                weightRatioOf: e.target.checked
                                  ? { exerciseId: item.exerciseId, ratio: 0.5 }
                                  : undefined,
                              })
                            }
                          />
                          <span>按主训动作比例换算热身重量（weightRatioOf）</span>
                        </label>
                        {item.weightRatioOf && (
                          <div className="grid grid-cols-[1fr_84px] gap-1.5">
                            <select
                              aria-label="参照主训动作"
                              value={item.weightRatioOf.exerciseId}
                              onChange={(e) =>
                                patchItem({
                                  weightRatioOf: {
                                    exerciseId: e.target.value,
                                    ratio: item.weightRatioOf?.ratio ?? 0.5,
                                  },
                                })
                              }
                              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1"
                            >
                              {allExercises.map((ex) => (
                                <option key={ex.id} value={ex.id}>
                                  {ex.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min={0.1}
                              max={2}
                              step={0.05}
                              value={item.weightRatioOf.ratio}
                              onChange={(e) => {
                                const r = Number.parseFloat(e.target.value);
                                patchItem({
                                  weightRatioOf: {
                                    exerciseId: item.weightRatioOf!.exerciseId,
                                    ratio: Number.isFinite(r) ? r : 0.5,
                                  },
                                });
                              }}
                              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="rounded-xl border border-red-500/30 px-3 py-2 font-bold text-red-400 hover:bg-red-500/10"
                  >
                    删除此流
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
                    onClick={() => syncDraftFromCurrent(currentFlow)}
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
                    {saving ? '保存中…' : '保存流配置'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
