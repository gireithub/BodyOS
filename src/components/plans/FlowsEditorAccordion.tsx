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
import {
  ExercisePickerSheet,
  SegmentedControl,
  StepperField,
  ToggleSwitch,
} from '../ui/FormKit';
import type { FlowItem, FlowTemplate, PlansFile } from '../../types/models';

interface FlowsEditorAccordionProps {
  plans: PlansFile;
  preferredFlowIds?: string[];
  onSaved: (msg: string) => void;
}

const KIND_LABEL: Record<FlowTemplate['kind'], string> = {
  warmup: '热身',
  stretch: '拉伸',
  acute: '急救',
};

const FLOW_TITLE_MAP: Record<string, string> = {
  'warmup-d1': 'Day 1 推日热身',
  'warmup-d2': 'Day 2 拉日热身',
  'warmup-d3': 'Day 3 下肢 A 热身',
  'warmup-d4': 'Day 4 上肢综合热身',
  'warmup-d5': 'Day 5 下肢 B 热身',
  'warmup-ankle-pre': '脚踝前置激活（2 分钟）',
  'stretch-d1': 'Day 1 推日拉伸',
  'stretch-d2': 'Day 2 拉日拉伸',
  'stretch-d3': 'Day 3 下肢 A 拉伸',
  'stretch-d4': 'Day 4 上肢综合拉伸',
  'stretch-d5': 'Day 5 下肢 B 拉伸',
  'acute-driving': '久坐护腰急救',
};

function getFlowFriendlyName(flow: FlowTemplate): string {
  return flow.name?.trim() || FLOW_TITLE_MAP[flow.id] || `${KIND_LABEL[flow.kind]}流程 · ${flow.id}`;
}

export function FlowsEditorAccordion({
  plans,
  preferredFlowIds = [],
  onSaved,
}: FlowsEditorAccordionProps) {
  const commitPlansUpdate = useAppStore((s) => s.commitPlansUpdate);
  const [open, setOpen] = useState(false);

  const activeFlows = useMemo(() => listActiveFlows(plans), [plans]);
  const allExercises = useMemo(() => listActiveExercises(plans), [plans]);
  const customIds = useMemo(
    () =>
      new Set(
        Object.keys(plans.customExercises).filter((k) => !plans.customExercises[k].deletedAt),
      ),
    [plans.customExercises],
  );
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

  const [selectedId, setSelectedId] = useState<string>(() => sortedFlows[0]?.id ?? '');
  const [creatingNew, setCreatingNew] = useState(false);
  const [newFlowId, setNewFlowId] = useState('');
  const [newFlowKind, setNewFlowKind] = useState<FlowTemplate['kind']>('warmup');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pickerIdx, setPickerIdx] = useState<number | 'add' | 'ratio' | null>(null);
  const [ratioTargetIdx, setRatioTargetIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!creatingNew && !sortedFlows.some((f) => f.id === selectedId)) {
      setSelectedId(sortedFlows[0]?.id ?? '');
    }
  }, [sortedFlows, selectedId, creatingNew]);

  const selectedFlow = !creatingNew
    ? sortedFlows.find((f) => f.id === selectedId)
    : undefined;

  const [draftKind, setDraftKind] = useState<FlowTemplate['kind']>('warmup');
  const [draftItems, setDraftItems] = useState<FlowItem[]>([]);
  const [draftPrependIds, setDraftPrependIds] = useState<string[]>([]);
  const [draftSkippableRehabId, setDraftSkippableRehabId] = useState<string>('');
  const [dirty, setDirty] = useState(false);
  const [remoteUpdatedWhileDirty, setRemoteUpdatedWhileDirty] = useState(false);

  const hydrateFromSelected = (flow: FlowTemplate | undefined) => {
    if (!flow) {
      setDraftItems([]);
      setDraftPrependIds([]);
      setDraftSkippableRehabId('');
      setDirty(false);
      setRemoteUpdatedWhileDirty(false);
      return;
    }
    setDraftKind(flow.kind);
    setDraftItems(
      flow.items.map((it) => ({
        ...it,
        ...(it.weightRatioOf ? { weightRatioOf: { ...it.weightRatioOf } } : {}),
      })),
    );
    setDraftPrependIds([...(flow.prependFlowIds ?? [])]);
    setDraftSkippableRehabId(flow.prependSkippableIfRehabDoneId ?? '');
    setDirty(false);
    setRemoteUpdatedWhileDirty(false);
    setConfirmDelete(false);
    setError('');
  };

  useEffect(() => {
    if (creatingNew) return;
    if (dirty && selectedFlow) {
      setRemoteUpdatedWhileDirty(true);
      return;
    }
    hydrateFromSelected(selectedFlow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFlow?.id, selectedFlow?.updatedAt, creatingNew]);

  const exerciseMap = useMemo(
    () => new Map(allExercises.map((e) => [e.id, e])),
    [allExercises],
  );

  const otherFlows = useMemo(
    () => activeFlows.filter((f) => f.id !== (creatingNew ? '' : selectedId)),
    [activeFlows, creatingNew, selectedId],
  );

  const startCreate = () => {
    setCreatingNew(true);
    setNewFlowId('');
    setNewFlowKind('warmup');
    setDraftKind('warmup');
    setDraftItems([]);
    setDraftPrependIds([]);
    setDraftSkippableRehabId('');
    setDirty(true);
    setConfirmDelete(false);
    setError('');
  };

  const updateItem = (idx: number, patch: Partial<FlowItem>) => {
    setDraftItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
    setDirty(true);
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= draftItems.length) return;
    setDraftItems((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, picked);
      return copy;
    });
    setDirty(true);
  };

  const handleSave = async () => {
    setError('');
    const trimmedNewName = newFlowId.trim();
    if (creatingNew && !trimmedNewName) {
      setError('请填写新流程名称');
      return;
    }
    const targetId = creatingNew
      ? slugifyId(draftKind, trimmedNewName, new Set(Object.keys(plans.flows)))
      : selectedId;
    if (!targetId) {
      setError('请填写流程标识');
      return;
    }
    if (draftItems.length === 0) {
      setError('流程至少需要包含 1 个动作');
      return;
    }

    const effectiveKind = creatingNew ? newFlowKind : draftKind;
    const effectivePrependIds = effectiveKind === 'warmup' ? draftPrependIds : [];
    const effectiveSkippableId =
      effectiveKind === 'warmup' && effectivePrependIds.length > 0 ? draftSkippableRehabId : '';
    const effectiveName = creatingNew ? trimmedNewName : selectedFlow?.name;

    setSaving(true);
    try {
      await commitPlansUpdate((prev) =>
        upsertFlowInPlans(prev, {
          id: targetId,
          ...(effectiveName ? { name: effectiveName } : {}),
          kind: effectiveKind,
          items: draftItems,
          ...(effectivePrependIds.length > 0 ? { prependFlowIds: effectivePrependIds } : {}),
          ...(effectiveSkippableId ? { prependSkippableIfRehabDoneId: effectiveSkippableId } : {}),
        }),
      );
      setCreatingNew(false);
      setSelectedId(targetId);
      setDirty(false);
      setRemoteUpdatedWhileDirty(false);
      onSaved(`已保存流程「${effectiveName || FLOW_TITLE_MAP[targetId] || targetId}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存流程失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    setError('');
    setSaving(true);
    try {
      await commitPlansUpdate((prev) => deleteFlowFromPlans(prev, selectedId));
      setConfirmDelete(false);
      onSaved(`已删除流程「${FLOW_TITLE_MAP[selectedId] ?? selectedId}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除流程失败');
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
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--timer-soft)] text-[var(--timer)]">
            <Wind className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black">热身 / 拉伸 / 急救流程编辑</div>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              共 {activeFlows.length} 套流程 · 自定义动作顺序、组次/时长、轻重量热身比例与前置激活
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
          {remoteUpdatedWhileDirty && !creatingNew && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-300">
              <span>云端流程已更新，当前保留你的本地草稿。</span>
              <button
                type="button"
                onClick={() => hydrateFromSelected(selectedFlow)}
                className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 text-amber-200"
              >
                放弃草稿并载入最新
              </button>
            </div>
          )}

          {/* 顶部流程选择器 + 新建按钮 */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={creatingNew ? '__new__' : selectedId}
              onChange={(e) => {
                const val = e.target.value;
                if (dirty && !window.confirm('当前流程有未保存的修改，切换将放弃改动，确定继续吗？')) {
                  return;
                }
                if (val === '__new__') {
                  startCreate();
                } else {
                  setCreatingNew(false);
                  setDirty(false);
                  setSelectedId(val);
                  hydrateFromSelected(sortedFlows.find((f) => f.id === val));
                }
              }}
              className="h-11 min-w-[200px] flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-xs font-bold outline-none focus:border-[var(--accent)]"
            >
              {sortedFlows.map((f) => (
                <option key={f.id} value={f.id}>
                  [{KIND_LABEL[f.kind]}] {getFlowFriendlyName(f)}（{f.items.length} 项）
                </option>
              ))}
              {creatingNew && <option value="__new__">+ 新建流程（编辑中）</option>}
            </select>

            <button
              type="button"
              onClick={startCreate}
              className="tap-scale inline-flex h-11 items-center gap-1 rounded-2xl bg-[var(--accent-soft)] px-3.5 text-xs font-black text-[var(--accent)]"
            >
              <Plus className="h-4 w-4" />
              <span>新建流程</span>
            </button>
          </div>

          {creatingNew && (
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg-page)] p-3.5 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--text-secondary)]">
                  新流程名称 / 标识
                </label>
                <input
                  type="text"
                  value={newFlowId}
                  onChange={(e) => setNewFlowId(e.target.value)}
                  placeholder="例如：上肢推日快热身"
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--text-secondary)]">流程类型</label>
                <SegmentedControl
                  size="sm"
                  className="w-full"
                  value={newFlowKind}
                  options={[
                    { value: 'warmup', label: '热身' },
                    { value: 'stretch', label: '拉伸' },
                    { value: 'acute', label: '急救' },
                  ]}
                  onChange={(v) => {
                    setNewFlowKind(v);
                    setDraftKind(v);
                    if (v !== 'warmup') {
                      setDraftPrependIds([]);
                      setDraftSkippableRehabId('');
                      setDraftItems((prev) =>
                        prev.map(({ weightRatioOf: _w, ...rest }) => rest),
                      );
                    }
                  }}
                />
              </div>
            </div>
          )}

          {/* 前置插入流程 & 今日康复联动跳过（仅热身/拉伸常用） */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 lg:grid-cols-2">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                开头自动插入前置流程（可选）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {otherFlows.filter((f) => f.kind === draftKind).map((f) => {
                  const active = draftPrependIds.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setDraftPrependIds((prev) => {
                          const next = prev.includes(f.id)
                            ? prev.filter((x) => x !== f.id)
                            : [...prev, f.id];
                          if (next.length === 0) {
                            setDraftSkippableRehabId('');
                          }
                          return next;
                        });
                        setDirty(true);
                      }}
                      className={`tap-scale rounded-xl border px-2.5 py-1 text-[11px] font-bold ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {getFlowFriendlyName(f)} {active ? '✓' : ''}
                    </button>
                  );
                })}
                {otherFlows.filter((f) => f.kind === draftKind).length === 0 && (
                  <span className="text-[11px] text-[var(--text-muted)]">无其他同类型流程</span>
                )}
              </div>
            </div>

            {draftPrependIds.length > 0 && (
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--text-secondary)]">
                  当日完成以下康复后，允许一键跳过前置块
                </label>
                <select
                  value={draftSkippableRehabId}
                  onChange={(e) => {
                    setDraftSkippableRehabId(e.target.value);
                    setDirty(true);
                  }}
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-bold outline-none focus:border-[var(--accent)]"
                >
                  <option value="">不联动跳过</option>
                  {activeRehabs.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 动作条目列表 */}
          <div className="space-y-2.5">
            {draftItems.map((item, idx) => {
              const ex = exerciseMap.get(item.exerciseId);
              const isTimed = item.durationSec !== undefined && item.reps === undefined;
              const ratioEx = item.weightRatioOf
                ? exerciseMap.get(item.weightRatioOf.exerciseId)
                : undefined;

              return (
                <div
                  key={`${item.exerciseId}-${idx}`}
                  className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setPickerIdx(idx)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="text-xs font-black text-[var(--text-primary)] underline decoration-dotted underline-offset-4">
                        {idx + 1}. {ex?.name ?? item.exerciseId}
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-secondary)] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftItems.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-secondary)] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftItems((prev) => prev.filter((_, i) => i !== idx));
                          setDirty(true);
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <StepperField
                      label="组数"
                      unit="组"
                      value={item.sets ?? 1}
                      min={1}
                      max={10}
                      onChange={(v) => updateItem(idx, { sets: v })}
                      compact
                    />
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold text-[var(--text-secondary)]">计量方式</div>
                      <SegmentedControl
                        size="sm"
                        className="w-full"
                        value={isTimed ? 'time' : 'reps'}
                        options={[
                          { value: 'reps', label: '按次数' },
                          { value: 'time', label: '按秒数' },
                        ]}
                        onChange={(m) =>
                          updateItem(
                            idx,
                            m === 'time'
                              ? { durationSec: item.durationSec ?? 30, reps: undefined }
                              : { reps: item.reps ?? 10, durationSec: undefined },
                          )
                        }
                      />
                    </div>
                    {isTimed ? (
                      <StepperField
                        label="时长"
                        unit="秒"
                        value={item.durationSec ?? 30}
                        min={5}
                        max={300}
                        step={5}
                        onChange={(v) => updateItem(idx, { durationSec: v })}
                        compact
                      />
                    ) : (
                      <StepperField
                        label="次数"
                        unit="次"
                        value={item.reps ?? 10}
                        min={1}
                        max={100}
                        onChange={(v) => updateItem(idx, { reps: v })}
                        compact
                      />
                    )}
                  </div>

                  {/* 轻重量热身比例开关 */}
                  {draftKind === 'warmup' && (
                    <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                          按主训动作比例自动推荐轻重量（如 50% 热身组）
                        </span>
                        <ToggleSwitch
                          checked={Boolean(item.weightRatioOf)}
                          onChange={(on) =>
                            updateItem(idx, {
                              weightRatioOf: on
                                ? { exerciseId: item.exerciseId, ratio: 0.5 }
                                : undefined,
                            })
                          }
                          label="启用轻重量比例"
                        />
                      </div>
                      {item.weightRatioOf && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRatioTargetIdx(idx);
                              setPickerIdx('ratio');
                            }}
                            className="h-9 truncate rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-left text-xs font-bold"
                          >
                            参照动作：{ratioEx?.name ?? item.weightRatioOf.exerciseId}
                          </button>
                          <StepperField
                            label="重量比例"
                            unit="倍"
                            value={item.weightRatioOf.ratio}
                            min={0.2}
                            max={1.2}
                            step={0.1}
                            onChange={(v) =>
                              updateItem(idx, {
                                weightRatioOf: { ...item.weightRatioOf!, ratio: v },
                              })
                            }
                            compact
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setPickerIdx('add')}
              className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--border-strong)] text-xs font-extrabold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Plus className="h-4 w-4" />
              <span>从动作库添加动作</span>
            </button>
          </div>

          {error && (
            <div className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--danger)]">
              {error}
            </div>
          )}

          {/* 底部保存/删除栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            {!creatingNew && selectedFlow ? (
              !confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[var(--danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>删除此流程</span>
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
              )
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCreatingNew(false);
                  setError('');
                }}
                className="rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
              >
                取消新建
              </button>
            )}

            <button
              type="button"
              disabled={saving || (!dirty && !creatingNew)}
              onClick={() => void handleSave()}
              className="tap-scale rounded-2xl bg-[var(--accent)] px-5 py-2.5 text-xs font-black text-[var(--accent-fg)] disabled:opacity-45"
            >
              {saving ? '保存中…' : creatingNew ? '创建流程' : '保存流程'}
            </button>
          </div>
        </div>
      )}

      <ExercisePickerSheet
        open={pickerIdx !== null}
        title={
          pickerIdx === 'ratio'
            ? '选择参照主训动作'
            : pickerIdx === 'add'
              ? '添加流程动作'
              : '替换为其他动作'
        }
        exercises={allExercises}
        customIds={customIds}
        defaultKind={
          pickerIdx === 'ratio'
            ? 'dumbbell'
            : draftKind === 'stretch'
              ? 'stretch'
              : draftKind === 'warmup'
                ? 'mobility'
                : 'all'
        }
        onClose={() => {
          setPickerIdx(null);
          setRatioTargetIdx(null);
        }}
        onSelect={(ex) => {
          if (pickerIdx === 'add') {
            setDraftItems((prev) => [
              ...prev,
              ex.measure === 'time'
                ? { exerciseId: ex.id, sets: 1, durationSec: 35 }
                : { exerciseId: ex.id, sets: 1, reps: 10 },
            ]);
            setDirty(true);
          } else if (pickerIdx === 'ratio' && ratioTargetIdx !== null) {
            updateItem(ratioTargetIdx, {
              weightRatioOf: {
                exerciseId: ex.id,
                ratio: draftItems[ratioTargetIdx]?.weightRatioOf?.ratio ?? 0.5,
              },
            });
          } else if (typeof pickerIdx === 'number') {
            updateItem(pickerIdx, { exerciseId: ex.id });
          }
        }}
      />
    </section>
  );
}
