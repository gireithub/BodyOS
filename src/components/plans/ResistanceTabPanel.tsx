import { useEffect, useMemo, useState } from 'react';
import { Eye, Minus, Plus, Search } from 'lucide-react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { ExerciseVisual } from '../ExerciseVisual';
import { exerciseUsesWeightAtTier } from '../../domain/compose';
import {
  applyExerciseResistanceWithUndo,
  computeNextTierPatch,
  computeSteppedWeightPatch,
} from '../../domain/resistanceActions';
import { resolveExerciseMedia } from '../../domain/videoLinks';
import type { ExerciseDef, PlansFile, ResistanceTier, StateFile } from '../../types/models';

const TIER_BRIEF: Record<ResistanceTier, string> = {
  1: '基础容量 · 标准节奏',
  2: '慢离心 3-1-1 · 底部停顿',
  3: '1.5次 / 4-2-1 深停顿 · 缩休',
  4: '高阶力学杠杆 / 单侧赤字变式',
};

export interface ResistanceTabPanelProps {
  plans: PlansFile;
  state: StateFile;
  days: string[];
  onOpenGuide: (exercise: ExerciseDef, tier?: ResistanceTier) => void;
}

export function ResistanceTabPanel({
  plans,
  state,
  days,
  onOpenGuide,
}: ResistanceTabPanelProps) {
  const [selectedDayFilter, setSelectedDayFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (selectedDayFilter !== 'ALL' && !days.includes(selectedDayFilter)) {
      setSelectedDayFilter('ALL');
    }
  }, [days, selectedDayFilter]);

  const sortedSteps = useMemo(
    () => [...state.equipment.dumbbellStepsKg].sort((a, b) => a - b),
    [state.equipment.dumbbellStepsKg],
  );

  // 汇总课表中所有出现的主训动作及其所属训练日
  const planExerciseList = useMemo(() => {
    const map = new Map<string, { ex: ExerciseDef; dayIds: string[] }>();
    for (const dayId of plans.cycle.days) {
      const sess = plans.sessions[dayId];
      if (!sess || sess.deletedAt) continue;
      for (const item of sess.exercises) {
        const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
        if (!ex) continue;
        const entry = map.get(ex.id);
        if (entry) {
          if (!entry.dayIds.includes(dayId)) entry.dayIds.push(dayId);
        } else {
          map.set(ex.id, { ex, dayIds: [dayId] });
        }
      }
    }
    return Array.from(map.values());
  }, [plans]);

  const filteredExercises = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return planExerciseList.filter(({ ex, dayIds }) => {
      if (selectedDayFilter !== 'ALL' && !dayIds.includes(selectedDayFilter)) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        (ex.enName?.toLowerCase().includes(q) ?? false) ||
        ex.targetTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [planExerciseList, selectedDayFilter, searchQuery]);

  return (
    <div className="space-y-3">
      {/* 筛选条：按训练日 + 关键词 */}
      <div className="surface-card space-y-2.5 rounded-3xl p-3.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="筛选动作名称或目标肌群…"
            className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pr-3 pl-10 text-xs outline-none focus:border-[var(--accent)]"
          />
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedDayFilter('ALL')}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ${
              selectedDayFilter === 'ALL'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            全部（{planExerciseList.length}）
          </button>
          {days.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDayFilter(d)}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ${
                selectedDayFilter === d
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              {d} · {plans.sessions[d]?.name.split('（')[0] ?? d}
            </button>
          ))}
        </div>
      </div>

      {/* 动作负重/等级卡片网格（宽屏双列） */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {filteredExercises.map(({ ex, dayIds }) => {
          const res = state.exerciseResistance[ex.id] ?? { tier: 1 as const, repBonus: 0 };
          const maxTier = ex.maxTier ?? 4;
          const tierOv = ex.tierOverrides?.[res.tier];
          const effectiveLoadMode = tierOv?.loadMode ?? ex.loadMode;
          const canUseWeight = exerciseUsesWeightAtTier(ex, res.tier);
          const displayName = tierOv?.name ?? ex.name;

          return (
            <div key={ex.id} className="surface-card space-y-3 rounded-3xl p-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenGuide(ex, res.tier)}
                  className="tap-scale shrink-0"
                >
                  <ExerciseVisual
                    media={resolveExerciseMedia(ex, res.tier)}
                    name={displayName}
                    kind={ex.kind}
                    variant="thumb"
                    className="h-14 w-16"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {dayIds.map((d) => (
                      <span
                        key={d}
                        className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-secondary)]"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                  <h3 className="mt-1 truncate text-sm font-black">{displayName}</h3>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                    {TIER_BRIEF[res.tier]}
                    {tierOv?.technique ? ` · ${tierOv.technique}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenGuide(ex, res.tier)}
                  aria-label="预览示范"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                >
                  <Eye className="h-4 w-4" />
                </button>
              </div>

              {/* 等级 L1..maxTier 直选 */}
              <div className="grid grid-cols-4 gap-1.5">
                {([1, 2, 3, 4] as ResistanceTier[]).map((t) => {
                  const disabled = t > maxTier;
                  const active = res.tier === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        const patch = computeNextTierPatch(ex, t, sortedSteps);
                        void applyExerciseResistanceWithUndo(ex, patch, `${ex.name} → L${t}`);
                      }}
                      className={`tap-scale min-h-[38px] rounded-xl text-xs font-black transition-colors disabled:opacity-25 ${
                        active
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      L{t}
                    </button>
                  );
                })}
              </div>

              {/* 重量步进 + 额外加次步进 */}
              <div className="grid grid-cols-2 gap-2.5">
                {canUseWeight ? (
                  <div className="flex items-center justify-between gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const patch = computeSteppedWeightPatch(ex.id, -1, sortedSteps);
                        void applyExerciseResistanceWithUndo(
                          ex,
                          patch,
                          `${ex.name} 负重 → ${patch.weightKg}kg`,
                        );
                      }}
                      className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-card)]"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <div className="text-center">
                      <div className="tabular-nums font-mono text-sm font-black">
                        {res.weightKg !== undefined
                          ? `${res.weightKg} kg`
                          : `未设(${sortedSteps[0] ?? 5}kg)`}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {effectiveLoadMode === 'pair' ? '单只重量' : '负重'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const patch = computeSteppedWeightPatch(ex.id, 1, sortedSteps);
                        void applyExerciseResistanceWithUndo(
                          ex,
                          patch,
                          `${ex.name} 负重 → ${patch.weightKg}kg`,
                        );
                      }}
                      className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-card)]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-bold text-[var(--text-muted)]">
                    纯自重动作
                  </div>
                )}

                {/* repBonus 微调 */}
                <div className="flex items-center justify-between gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5">
                  <button
                    type="button"
                    disabled={res.repBonus <= 0}
                    onClick={() =>
                      void applyExerciseResistanceWithUndo(
                        ex,
                        {
                          tier: res.tier,
                          repBonus: Math.max(0, res.repBonus - 1),
                          ...(res.weightKg !== undefined ? { weightKg: res.weightKg } : {}),
                        },
                        `${ex.name} 加次 → +${Math.max(0, res.repBonus - 1)}`,
                      )
                    }
                    className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-card)] disabled:opacity-30"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <div className="text-center">
                    <div className="tabular-nums font-mono text-sm font-black text-[var(--timer)]">
                      +{res.repBonus} 次
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">周期加次</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void applyExerciseResistanceWithUndo(
                        ex,
                        {
                          tier: res.tier,
                          repBonus: res.repBonus + 1,
                          ...(res.weightKg !== undefined ? { weightKg: res.weightKg } : {}),
                        },
                        `${ex.name} 加次 → +${res.repBonus + 1}`,
                      )
                    }
                    className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-card)]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
