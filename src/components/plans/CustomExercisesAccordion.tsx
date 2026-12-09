import { useState } from 'react';
import { ChevronDown, Dumbbell, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  deleteCustomExerciseFromPlans,
  slugifyId,
  upsertCustomExerciseInPlans,
} from '../../domain/planEditor';
import { useAppStore } from '../../stores/useAppStore';
import type {
  ExerciseDef,
  LoadMode,
  PlansFileV3,
  RepUnit,
  ResistanceTier,
  TechniqueKind,
  TierOverride,
} from '../../types/models';

interface CustomExercisesAccordionProps {
  plans: PlansFileV3;
  onSaved: (msg: string) => void;
  onPreview: (ex: ExerciseDef) => void;
}

const TIERS: ResistanceTier[] = [1, 2, 3, 4];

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
  repUnit: '' | RepUnit;
  perSide: boolean;
  holdSecPerRep: string;
  toFailure: boolean;
  tempoStart: '' | 'eccentric' | 'concentric';
  maxTier: ResistanceTier;
  cues: [string, string, string];
  targetTags: string;
  videoQuery: string;
  tierOverrides: Record<ResistanceTier, TierOverrideDraft>;
}

function emptyTierOverrideDraft(): TierOverrideDraft {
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

function makeEmptyDraft(): CustomExerciseDraft {
  return {
    id: '',
    isNew: true,
    name: '',
    enName: '',
    kind: 'dumbbell',
    loadMode: 'pair',
    measure: 'reps',
    repUnit: 'total',
    perSide: false,
    holdSecPerRep: '',
    toFailure: false,
    tempoStart: 'eccentric',
    maxTier: 3,
    cues: ['', '', ''],
    targetTags: '',
    videoQuery: '',
    tierOverrides: {
      1: emptyTierOverrideDraft(),
      2: emptyTierOverrideDraft(),
      3: emptyTierOverrideDraft(),
      4: emptyTierOverrideDraft(),
    },
  };
}

function fromExerciseDef(ex: ExerciseDef): CustomExerciseDraft {
  const tierOverrides: Record<ResistanceTier, TierOverrideDraft> = {
    1: emptyTierOverrideDraft(),
    2: emptyTierOverrideDraft(),
    3: emptyTierOverrideDraft(),
    4: emptyTierOverrideDraft(),
  };
  for (const t of TIERS) {
    const ov = ex.tierOverrides?.[t];
    if (ov) {
      tierOverrides[t] = {
        enabled: true,
        name: ov.name ?? '',
        repUnit: ov.repUnit ?? '',
        loadMode: ov.loadMode ?? '',
        allowWeight:
          ov.allowWeight === true ? 'true' : ov.allowWeight === false ? 'false' : '',
        technique: ov.technique ?? '',
        cues: ov.cues ? [ov.cues[0], ov.cues[1], ov.cues[2]] : ['', '', ''],
        videoQuery: ov.videoQuery ?? '',
      };
    }
  }
  return {
    id: ex.id,
    isNew: false,
    name: ex.name,
    enName: ex.enName ?? '',
    kind: ex.kind,
    loadMode: ex.loadMode,
    measure: ex.measure,
    repUnit: ex.repUnit ?? '',
    perSide: Boolean(ex.perSide),
    holdSecPerRep: ex.holdSecPerRep !== undefined ? String(ex.holdSecPerRep) : '',
    toFailure: Boolean(ex.toFailure),
    tempoStart: ex.tempoStart ?? '',
    maxTier: ex.maxTier ?? 4,
    cues: [ex.cues[0] ?? '', ex.cues[1] ?? '', ex.cues[2] ?? ''],
    targetTags: ex.targetTags.join(', '),
    videoQuery: ex.videoQuery ?? '',
    tierOverrides,
  };
}

export function CustomExercisesAccordion({
  plans,
  onSaved,
  onPreview,
}: CustomExercisesAccordionProps) {
  const { commitPlansUpdate } = useAppStore();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CustomExerciseDraft | null>(null);
  const [overridesOpen, setOverridesOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const activeCustom = Object.values(plans.customExercises).filter((ex) => !ex.deletedAt);

  const handleSave = async () => {
    if (!draft) return;
    setError('');
    const trimmedName = draft.name.trim();
    if (!trimmedName) {
      setError('请填写动作中文名');
      return;
    }
    setSaving(true);
    try {
      const existingIds = new Set(Object.keys(plans.customExercises));
      const id = draft.isNew
        ? slugifyId('custom', draft.enName || trimmedName, existingIds)
        : draft.id;

      const tierOverrides: Partial<Record<ResistanceTier, TierOverride>> = {};
      for (const t of TIERS) {
        const ov = draft.tierOverrides[t];
        if (!ov.enabled) continue;
        tierOverrides[t] = {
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
            ? { cues: [ov.cues[0], ov.cues[1], ov.cues[2]] }
            : {}),
          ...(ov.videoQuery.trim() ? { videoQuery: ov.videoQuery.trim() } : {}),
        };
      }

      const holdNum = draft.holdSecPerRep.trim()
        ? Number.parseFloat(draft.holdSecPerRep.trim())
        : undefined;

      const def: ExerciseDef = {
        id,
        name: trimmedName,
        ...(draft.enName.trim() ? { enName: draft.enName.trim() } : {}),
        ...(draft.videoQuery.trim() ? { videoQuery: draft.videoQuery.trim() } : {}),
        kind: draft.kind,
        loadMode: draft.loadMode,
        measure: draft.measure,
        ...(draft.repUnit ? { repUnit: draft.repUnit } : {}),
        ...(draft.perSide ? { perSide: true } : {}),
        ...(holdNum !== undefined && Number.isFinite(holdNum) && holdNum > 0
          ? { holdSecPerRep: holdNum }
          : {}),
        ...(draft.toFailure ? { toFailure: true } : {}),
        ...(draft.tempoStart ? { tempoStart: draft.tempoStart } : {}),
        maxTier: draft.maxTier,
        ...(Object.keys(tierOverrides).length > 0 ? { tierOverrides } : {}),
        cues: draft.cues,
        targetTags: draft.targetTags
          .split(/[,，\s]+/)
          .map((t) => t.trim())
          .filter(Boolean),
      };

      await commitPlansUpdate((prev) => upsertCustomExerciseInPlans(prev, def));
      setDraft(null);
      setOverridesOpen(false);
      onSaved(draft.isNew ? `已新增自定义动作「${trimmedName}」` : `已更新「${trimmedName}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存自定义动作失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (exerciseId: string, name: string) => {
    setError('');
    try {
      await commitPlansUpdate((prev) => deleteCustomExerciseFromPlans(prev, exerciseId));
      setConfirmDeleteId(null);
      if (draft?.id === exerciseId) setDraft(null);
      onSaved(`已删除自定义动作「${name}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
      setConfirmDeleteId(null);
    }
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
          <Dumbbell className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <div className="text-sm font-bold">自定义动作库（{activeCustom.length} 项）</div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              新增动作会自动出现在单节编辑、热身拉伸流与康复动作下拉列表中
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
          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-red-300">
              {error}
            </div>
          )}

          {activeCustom.length === 0 && !draft && (
            <div className="rounded-xl bg-[var(--bg-page)] p-3 text-[var(--text-secondary)]">
              尚无自定义动作，点击下方按钮可创建并加入动作库。
            </div>
          )}

          {activeCustom.length > 0 && (
            <div className="space-y-2">
              {activeCustom.map((ex) => (
                <div
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="font-bold">{ex.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {ex.kind} · {ex.loadMode} · {ex.measure} · 最高 L{ex.maxTier ?? 4}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPreview(ex)}
                      className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--accent)]"
                      aria-label={`示范 ${ex.name}`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(fromExerciseDef(ex));
                        setOverridesOpen(false);
                        setError('');
                      }}
                      className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      aria-label={`编辑 ${ex.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {confirmDeleteId === ex.id ? (
                      <button
                        type="button"
                        onClick={() => void handleDelete(ex.id, ex.name)}
                        className="rounded-lg bg-red-500/20 px-2 py-1 text-[11px] font-bold text-red-300"
                      >
                        确认删
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ex.id)}
                        className="rounded-lg border border-red-500/30 p-1.5 text-red-400 hover:bg-red-500/10"
                        aria-label={`删除 ${ex.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {!draft ? (
            <button
              type="button"
              onClick={() => {
                setDraft(makeEmptyDraft());
                setOverridesOpen(false);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)]/15 px-3.5 py-2 font-bold text-[var(--accent)]"
            >
              <Plus className="h-3.5 w-3.5" />
              新增自定义动作
            </button>
          ) : (
            <div className="space-y-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-page)] p-3">
              <div className="font-bold text-[var(--accent)]">
                {draft.isNew ? '新建自定义动作' : `编辑动作：${draft.id}`}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">中文名 *</span>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="如：哑铃阿诺德推举"
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 outline-none focus:border-[var(--accent)]"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">英文名（可选）</span>
                  <input
                    type="text"
                    value={draft.enName}
                    onChange={(e) => setDraft({ ...draft, enName: e.target.value })}
                    placeholder="Arnold Press"
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 outline-none focus:border-[var(--accent)]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">分类 kind</span>
                  <select
                    value={draft.kind}
                    onChange={(e) =>
                      setDraft({ ...draft, kind: e.target.value as ExerciseDef['kind'] })
                    }
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5"
                  >
                    <option value="dumbbell">哑铃 dumbbell</option>
                    <option value="bodyweight">自重 bodyweight</option>
                    <option value="mobility">热身 mobility</option>
                    <option value="stretch">拉伸 stretch</option>
                    <option value="rehab">康复 rehab</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">负重口径</span>
                  <select
                    value={draft.loadMode}
                    onChange={(e) => setDraft({ ...draft, loadMode: e.target.value as LoadMode })}
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5"
                  >
                    <option value="pair">双只哑铃 pair</option>
                    <option value="single">单只哑铃 single</option>
                    <option value="bodyweight">纯自重 bodyweight</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">计量方式</span>
                  <select
                    value={draft.measure}
                    onChange={(e) =>
                      setDraft({ ...draft, measure: e.target.value as 'reps' | 'time' })
                    }
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5"
                  >
                    <option value="reps">计次 reps</option>
                    <option value="time">计时 time</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">最高抗阻等级</span>
                  <select
                    value={draft.maxTier}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        maxTier: Number.parseInt(e.target.value, 10) as ResistanceTier,
                      })
                    }
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5"
                  >
                    {TIERS.map((t) => (
                      <option key={t} value={t}>
                        L{t}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">次数口径 repUnit</span>
                  <select
                    value={draft.repUnit}
                    onChange={(e) => setDraft({ ...draft, repUnit: e.target.value as '' | RepUnit })}
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5"
                  >
                    <option value="">默认 total</option>
                    <option value="total">总次数 total</option>
                    <option value="alternating">左右交替 alternating</option>
                    <option value="per-side">每侧计次 per-side</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">节拍起始相位</span>
                  <select
                    value={draft.tempoStart}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        tempoStart: e.target.value as '' | 'eccentric' | 'concentric',
                      })
                    }
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5"
                  >
                    <option value="">默认</option>
                    <option value="eccentric">离心先下 eccentric</option>
                    <option value="concentric">向心先拉 concentric</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    每次保持秒（可选）
                  </span>
                  <input
                    type="number"
                    min={1}
                    placeholder="如 5"
                    value={draft.holdSecPerRep}
                    onChange={(e) => setDraft({ ...draft, holdSecPerRep: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5 font-mono"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.perSide}
                    onChange={(e) => setDraft({ ...draft, perSide: e.target.checked })}
                  />
                  <span>分左右侧执行（perSide）</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.toFailure}
                    onChange={(e) => setDraft({ ...draft, toFailure: e.target.checked })}
                  />
                  <span>力竭目标（toFailure）</span>
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] text-[var(--text-secondary)]">3 条动作要点口诀</span>
                {[0, 1, 2].map((idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={draft.cues[idx]}
                    onChange={(e) => {
                      const nextCues: [string, string, string] = [...draft.cues];
                      nextCues[idx] = e.target.value;
                      setDraft({ ...draft, cues: nextCues });
                    }}
                    placeholder={`口诀 ${idx + 1}`}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 outline-none focus:border-[var(--accent)]"
                  />
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    目标肌群标签（逗号分隔）
                  </span>
                  <input
                    type="text"
                    value={draft.targetTags}
                    onChange={(e) => setDraft({ ...draft, targetTags: e.target.value })}
                    placeholder="肩前束, 肩中束, 三头"
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    视频搜索关键词（YouTube/小红书）
                  </span>
                  <input
                    type="text"
                    value={draft.videoQuery}
                    onChange={(e) => setDraft({ ...draft, videoQuery: e.target.value })}
                    placeholder="dumbbell arnold press form"
                    className="mt-0.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5"
                  />
                </label>
              </div>

              {/* 嵌套折叠：各阶变式覆盖 tierOverrides */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                <button
                  type="button"
                  onClick={() => setOverridesOpen((v) => !v)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left font-bold"
                >
                  <span>高级：各阶变式覆盖（tierOverrides L1~L4）</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      overridesOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {overridesOpen && (
                  <div className="space-y-2 border-t border-[var(--border-subtle)] p-2.5">
                    {TIERS.map((t) => {
                      const ov = draft.tierOverrides[t];
                      const patchOv = (p: Partial<TierOverrideDraft>) =>
                        setDraft({
                          ...draft,
                          tierOverrides: {
                            ...draft.tierOverrides,
                            [t]: { ...ov, ...p },
                          },
                        });
                      return (
                        <div
                          key={t}
                          className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2"
                        >
                          <label className="flex items-center gap-2 font-bold">
                            <input
                              type="checkbox"
                              checked={ov.enabled}
                              onChange={(e) => patchOv({ enabled: e.target.checked })}
                            />
                            <span className="font-mono text-[var(--accent)]">L{t} 覆盖</span>
                          </label>
                          {ov.enabled && (
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                placeholder="变式名称（可选）"
                                value={ov.name}
                                onChange={(e) => patchOv({ name: e.target.value })}
                                className="col-span-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                              />
                              <select
                                value={ov.technique}
                                onChange={(e) =>
                                  patchOv({ technique: e.target.value as '' | TechniqueKind })
                                }
                                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                              >
                                <option value="">无特殊技术</option>
                                <option value="1.5-rep">1.5 次技术</option>
                                <option value="peak-hold-2s">顶峰停顿 2s</option>
                                <option value="bottom-pause-2s">底部停顿 2s</option>
                              </select>
                              <select
                                value={ov.allowWeight}
                                onChange={(e) =>
                                  patchOv({
                                    allowWeight: e.target.value as '' | 'true' | 'false',
                                  })
                                }
                                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                              >
                                <option value="">沿用负重开关</option>
                                <option value="true">开启负重</option>
                                <option value="false">关闭负重</option>
                              </select>
                              <select
                                value={ov.loadMode}
                                onChange={(e) =>
                                  patchOv({ loadMode: e.target.value as '' | LoadMode })
                                }
                                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                              >
                                <option value="">沿用 loadMode</option>
                                <option value="pair">pair</option>
                                <option value="single">single</option>
                                <option value="bodyweight">bodyweight</option>
                              </select>
                              <select
                                value={ov.repUnit}
                                onChange={(e) =>
                                  patchOv({ repUnit: e.target.value as '' | RepUnit })
                                }
                                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                              >
                                <option value="">沿用 repUnit</option>
                                <option value="total">total</option>
                                <option value="alternating">alternating</option>
                                <option value="per-side">per-side</option>
                              </select>
                              <input
                                type="text"
                                placeholder="变式视频搜索词（可选）"
                                value={ov.videoQuery}
                                onChange={(e) => patchOv({ videoQuery: e.target.value })}
                                className="col-span-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                              />
                              {[0, 1, 2].map((ci) => (
                                <input
                                  key={ci}
                                  type="text"
                                  placeholder={`变式口诀 ${ci + 1}（留空则沿用）`}
                                  value={ov.cues[ci]}
                                  onChange={(e) => {
                                    const nextC: [string, string, string] = [...ov.cues];
                                    nextC[ci] = e.target.value;
                                    patchOv({ cues: nextC });
                                  }}
                                  className="col-span-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(null);
                    setError('');
                  }}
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
