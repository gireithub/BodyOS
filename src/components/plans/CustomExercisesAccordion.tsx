import { useState } from 'react';
import { ChevronDown, Dumbbell, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  deleteCustomExerciseFromPlans,
  slugifyId,
  upsertCustomExerciseInPlans,
} from '../../domain/planEditor';
import { useAppStore } from '../../stores/useAppStore';
import { SegmentedControl, StepperField, ToggleSwitch } from '../ui/FormKit';
import type {
  ExerciseDef,
  LoadMode,
  PlansFile,
  RepUnit,
  ResistanceTier,
  TechniqueKind,
  TierOverride,
} from '../../types/models';

interface CustomExercisesAccordionProps {
  plans: PlansFile;
  onSaved: (msg: string) => void;
  onPreview: (ex: ExerciseDef) => void;
}

const TIERS: ResistanceTier[] = [1, 2, 3, 4];

const KIND_LABELS: Record<ExerciseDef['kind'], string> = {
  dumbbell: '哑铃力量',
  bodyweight: '自重力量',
  mobility: '动态热身',
  stretch: '静态拉伸',
  rehab: '康复动作',
};

interface TierOverrideDraft {
  enabled: boolean;
  name: string;
  repUnit: '' | RepUnit;
  loadMode: '' | LoadMode;
  allowWeight: '' | 'true' | 'false';
  technique: '' | TechniqueKind;
  cues: [string, string, string];
  videoQuery: string;
}

interface CustomExerciseDraft {
  id: string;
  isNew: boolean;
  name: string;
  enName: string;
  kind: ExerciseDef['kind'];
  loadMode: LoadMode;
  measure: 'reps' | 'time';
  repUnit: RepUnit;
  perSide: boolean;
  holdSecPerRep: number;
  toFailure: boolean;
  tempoStart: 'eccentric' | 'concentric';
  maxTier: ResistanceTier;
  cues: [string, string, string];
  targetTagsText: string;
  videoQuery: string;
  tierOverrides: Record<ResistanceTier, TierOverrideDraft>;
}

function makeEmptyOverride(): TierOverrideDraft {
  return {
    enabled: false,
    name: '',
    repUnit: '',
    loadMode: '',
    allowWeight: '',
    technique: '',
    cues: ['', '', ''],
    videoQuery: '',
  };
}

function makeDraftFromExercise(ex?: ExerciseDef): CustomExerciseDraft {
  const overrides: Record<ResistanceTier, TierOverrideDraft> = {
    1: makeEmptyOverride(),
    2: makeEmptyOverride(),
    3: makeEmptyOverride(),
    4: makeEmptyOverride(),
  };
  if (ex?.tierOverrides) {
    for (const t of TIERS) {
      const ov = ex.tierOverrides[t];
      if (!ov) continue;
      overrides[t] = {
        enabled: true,
        name: ov.name ?? '',
        repUnit: ov.repUnit ?? '',
        loadMode: ov.loadMode ?? '',
        allowWeight: ov.allowWeight === undefined ? '' : ov.allowWeight ? 'true' : 'false',
        technique: ov.technique ?? '',
        cues: ov.cues ? [ov.cues[0], ov.cues[1], ov.cues[2]] : ['', '', ''],
        videoQuery: ov.videoQuery ?? '',
      };
    }
  }

  return {
    id: ex?.id ?? '',
    isNew: !ex,
    name: ex?.name ?? '',
    enName: ex?.enName ?? '',
    kind: ex?.kind ?? 'dumbbell',
    loadMode: ex?.loadMode ?? 'pair',
    measure: ex?.measure ?? 'reps',
    repUnit: ex?.repUnit ?? 'total',
    perSide: Boolean(ex?.perSide),
    holdSecPerRep: ex?.holdSecPerRep ?? 0,
    toFailure: Boolean(ex?.toFailure),
    tempoStart: ex?.tempoStart ?? 'eccentric',
    maxTier: ex?.maxTier ?? 4,
    cues: ex?.cues ? [ex.cues[0], ex.cues[1], ex.cues[2]] : ['核心收紧保持稳定', '全幅控制慢放', '发力匀速吐气'],
    targetTagsText: ex?.targetTags.join('、') ?? '',
    videoQuery: ex?.videoQuery ?? '',
    tierOverrides: overrides,
  };
}

export function CustomExercisesAccordion({
  plans,
  onSaved,
  onPreview,
}: CustomExercisesAccordionProps) {
  const commitPlansUpdate = useAppStore((s) => s.commitPlansUpdate);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CustomExerciseDraft | null>(null);
  const [activeTierTab, setActiveTierTab] = useState<ResistanceTier>(4);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const customList = Object.values(plans.customExercises).filter((e) => !e.deletedAt);

  const handleSave = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setError('动作名称不能为空');
      return;
    }
    const id = draft.isNew
      ? slugifyId('custom', draft.id || draft.name, new Set(Object.keys(plans.customExercises)))
      : draft.id;
    const targetTags = draft.targetTagsText
      .split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const tierOverrides: Partial<Record<ResistanceTier, TierOverride>> = {};
    for (const t of TIERS) {
      const ov = draft.tierOverrides[t];
      if (!ov.enabled) continue;
      const built: TierOverride = {
        ...(ov.name.trim() ? { name: ov.name.trim() } : {}),
        ...(ov.repUnit ? { repUnit: ov.repUnit } : {}),
        ...(ov.loadMode ? { loadMode: ov.loadMode } : {}),
        ...(ov.allowWeight === 'true'
          ? { allowWeight: true }
          : ov.allowWeight === 'false'
            ? { allowWeight: false }
            : {}),
        ...(ov.technique ? { technique: ov.technique } : {}),
        ...(ov.cues.some((c) => c.trim())
          ? {
              cues: [
                ov.cues[0].trim() || draft.cues[0],
                ov.cues[1].trim() || draft.cues[1],
                ov.cues[2].trim() || draft.cues[2],
              ] as [string, string, string],
            }
          : {}),
        ...(ov.videoQuery.trim() ? { videoQuery: ov.videoQuery.trim() } : {}),
      };
      if (Object.keys(built).length > 0) tierOverrides[t] = built;
    }

    const def: ExerciseDef = {
      id,
      name: draft.name.trim(),
      ...(draft.enName.trim() ? { enName: draft.enName.trim() } : {}),
      ...(draft.videoQuery.trim() ? { videoQuery: draft.videoQuery.trim() } : {}),
      kind: draft.kind,
      loadMode: draft.loadMode,
      measure: draft.measure,
      repUnit: draft.repUnit,
      ...(draft.perSide ? { perSide: true } : {}),
      ...(draft.holdSecPerRep > 0 ? { holdSecPerRep: draft.holdSecPerRep } : {}),
      ...(draft.toFailure ? { toFailure: true } : {}),
      tempoStart: draft.tempoStart,
      maxTier: draft.maxTier,
      ...(Object.keys(tierOverrides).length > 0 ? { tierOverrides } : {}),
      cues: [
        draft.cues[0].trim() || '核心收紧保持稳定',
        draft.cues[1].trim() || '全幅控制慢放',
        draft.cues[2].trim() || '发力匀速吐气',
      ],
      targetTags: targetTags.length > 0 ? targetTags : ['自定义'],
    };

    setError('');
    setSaving(true);
    try {
      await commitPlansUpdate((prev) => upsertCustomExerciseInPlans(prev, def));
      setDraft(null);
      onSaved(`已保存自定义动作「${def.name}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存自定义动作失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    setError('');
    setSaving(true);
    try {
      await commitPlansUpdate((prev) => deleteCustomExerciseFromPlans(prev, id));
      setConfirmDeleteId(null);
      onSaved(`已删除自定义动作「${name}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    } finally {
      setSaving(false);
    }
  };

  const activeOv = draft?.tierOverrides[activeTierTab];

  return (
    <section className="surface-card overflow-hidden rounded-3xl">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-4 text-left"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--core-soft)] text-[var(--core)]">
            <Dumbbell className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black">自定义动作库（含 L1~L4 进阶变式）</div>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              当前 {customList.length} 个自定义动作 · 可自由加入课表、热身/拉伸流与康复处方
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
          {/* 已有自定义动作清单 */}
          {!draft && (
            <div className="space-y-2.5">
              {customList.length === 0 ? (
                <p className="rounded-2xl bg-[var(--bg-page)] px-4 py-5 text-center text-xs text-[var(--text-secondary)]">
                  尚无自定义动作，点击下方按钮即可创建并加入任意课次。
                </p>
              ) : (
                <div className="space-y-2">
                  {customList.map((ex) => (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black">{ex.name}</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {KIND_LABELS[ex.kind]} · {ex.targetTags.join('、')}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPreview(ex)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-secondary)]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDraft(makeDraftFromExercise(ex));
                            setError('');
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--accent)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {confirmDeleteId === ex.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDelete(ex.id, ex.name)}
                            className="rounded-xl bg-[var(--danger)] px-2.5 py-1 text-[11px] font-black text-white"
                          >
                            确认删
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(ex.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setDraft(makeDraftFromExercise());
                  setError('');
                }}
                className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent-soft)] text-xs font-black text-[var(--accent)]"
              >
                <Plus className="h-4 w-4" />
                <span>新建自定义动作</span>
              </button>
            </div>
          )}

          {/* 新建 / 编辑动作完整表单 */}
          {draft && (
            <div className="space-y-4 rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg-page)] p-4">
              <div className="text-sm font-black">
                {draft.isNew ? '新建自定义动作' : `编辑动作 · ${draft.name}`}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)]">中文名称 *</label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="例如：阿诺德哑铃推举"
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-bold outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)]">英文名（可选）</label>
                  <input
                    type="text"
                    value={draft.enName}
                    onChange={(e) => setDraft({ ...draft, enName: e.target.value })}
                    placeholder="Arnold Dumbbell Press"
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)]">动作类别</label>
                  <select
                    value={draft.kind}
                    onChange={(e) =>
                      setDraft({ ...draft, kind: e.target.value as ExerciseDef['kind'] })
                    }
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-bold outline-none"
                  >
                    {(Object.keys(KIND_LABELS) as Array<ExerciseDef['kind']>).map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)]">
                    目标肌群标签（逗号或空格分隔）
                  </label>
                  <input
                    type="text"
                    value={draft.targetTagsText}
                    onChange={(e) => setDraft({ ...draft, targetTagsText: e.target.value })}
                    placeholder="肩前束、肩中束、三头"
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)]">负重方式</div>
                  <SegmentedControl
                    size="sm"
                    className="w-full"
                    value={draft.loadMode}
                    options={[
                      { value: 'pair', label: '双手哑铃' },
                      { value: 'single', label: '单只哑铃' },
                      { value: 'bodyweight', label: '自重' },
                    ]}
                    onChange={(v) => setDraft({ ...draft, loadMode: v })}
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)]">计数方式</div>
                  <SegmentedControl
                    size="sm"
                    className="w-full"
                    value={draft.repUnit}
                    options={[
                      { value: 'total', label: '总次数' },
                      { value: 'alternating', label: '左右交替' },
                      { value: 'per-side', label: '每侧独立' },
                    ]}
                    onChange={(v) => setDraft({ ...draft, repUnit: v })}
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)]">计量类型</div>
                  <SegmentedControl
                    size="sm"
                    className="w-full"
                    value={draft.measure}
                    options={[
                      { value: 'reps', label: '按次数' },
                      { value: 'time', label: '按秒数' },
                    ]}
                    onChange={(v) => setDraft({ ...draft, measure: v })}
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)]">节拍器起始相位</div>
                  <SegmentedControl
                    size="sm"
                    className="w-full"
                    value={draft.tempoStart}
                    options={[
                      { value: 'eccentric', label: '下放开始（推/蹲）' },
                      { value: 'concentric', label: '发力开始（拉/弯举）' },
                    ]}
                    onChange={(v) => setDraft({ ...draft, tempoStart: v })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <StepperField
                  label="最高进阶等级"
                  unit="级"
                  value={draft.maxTier}
                  min={1}
                  max={4}
                  onChange={(v) => setDraft({ ...draft, maxTier: v as ResistanceTier })}
                  compact
                />
                <StepperField
                  label="每次保持秒数（0=普通动作）"
                  unit="秒"
                  value={draft.holdSecPerRep}
                  min={0}
                  max={30}
                  onChange={(v) => setDraft({ ...draft, holdSecPerRep: v })}
                  compact
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-xl bg-[var(--bg-card)] px-3 py-2">
                  <span className="font-bold text-[var(--text-secondary)]">左右每侧均需完成</span>
                  <ToggleSwitch
                    checked={draft.perSide}
                    onChange={(v) => setDraft({ ...draft, perSide: v })}
                    label="每侧均做"
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[var(--bg-card)] px-3 py-2">
                  <span className="font-bold text-[var(--text-secondary)]">力竭动作（目标为下限）</span>
                  <ToggleSwitch
                    checked={draft.toFailure}
                    onChange={(v) => setDraft({ ...draft, toFailure: v })}
                    label="力竭动作"
                  />
                </div>
              </div>

              {/* 3 条动作口诀 */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[var(--text-secondary)]">3 条发力与避坑口诀</div>
                {[0, 1, 2].map((i) => (
                  <input
                    key={i}
                    type="text"
                    value={draft.cues[i]}
                    onChange={(e) => {
                      const next: [string, string, string] = [...draft.cues] as [
                        string,
                        string,
                        string,
                      ];
                      next[i] = e.target.value;
                      setDraft({ ...draft, cues: next });
                    }}
                    placeholder={`口诀 ${i + 1}`}
                    className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                  />
                ))}
              </div>

              {/* L1~L4 变式覆盖（可选） */}
              <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black">L1~L4 进阶变式定制（可选）</span>
                  <SegmentedControl
                    size="sm"
                    value={activeTierTab}
                    options={TIERS.map((t) => ({
                      value: t,
                      label: `L${t}${draft.tierOverrides[t].enabled ? '•' : ''}`,
                    }))}
                    onChange={setActiveTierTab}
                  />
                </div>

                {activeOv && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                        为 L{activeTierTab} 定制专属变式/技术
                      </span>
                      <ToggleSwitch
                        checked={activeOv.enabled}
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            tierOverrides: {
                              ...draft.tierOverrides,
                              [activeTierTab]: { ...activeOv, enabled: v },
                            },
                          })
                        }
                        label={`启用 L${activeTierTab} 定制`}
                      />
                    </div>

                    {activeOv.enabled && (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={activeOv.name}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              tierOverrides: {
                                ...draft.tierOverrides,
                                [activeTierTab]: { ...activeOv, name: e.target.value },
                              },
                            })
                          }
                          placeholder={`L${activeTierTab} 变式名称（留空沿用基础名）`}
                          className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                        />

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div className="space-y-1">
                            <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                              是否允许夹重/负重
                            </div>
                            <SegmentedControl
                              size="sm"
                              className="w-full"
                              value={activeOv.allowWeight}
                              options={[
                                { value: '', label: '沿用默认' },
                                { value: 'true', label: '开启负重' },
                                { value: 'false', label: '纯自重' },
                              ]}
                              onChange={(v) =>
                                setDraft({
                                  ...draft,
                                  tierOverrides: {
                                    ...draft.tierOverrides,
                                    [activeTierTab]: { ...activeOv, allowWeight: v },
                                  },
                                })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                              特殊抗阻技术
                            </div>
                            <SegmentedControl
                              size="sm"
                              className="w-full"
                              value={activeOv.technique}
                              options={[
                                { value: '', label: '无' },
                                { value: '1.5-rep', label: '1.5次' },
                                { value: 'peak-hold-2s', label: '顶峰停' },
                                { value: 'bottom-pause-2s', label: '底部停' },
                              ]}
                              onChange={(v) =>
                                setDraft({
                                  ...draft,
                                  tierOverrides: {
                                    ...draft.tierOverrides,
                                    [activeTierTab]: { ...activeOv, technique: v },
                                  },
                                })
                              }
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-2.5 font-bold text-[var(--danger)]">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(null);
                    setError('');
                  }}
                  className="rounded-xl bg-[var(--bg-elevated)] px-3.5 py-2 font-bold text-[var(--text-secondary)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="tap-scale rounded-xl bg-[var(--accent)] px-5 py-2 font-black text-[var(--accent-fg)] disabled:opacity-50"
                >
                  {saving ? '保存中…' : '保存动作'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
