import { Check, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { DraftMainExercise, DraftSetState } from '../../types/models';

export const LOAD_MODE_SUFFIX: Record<DraftMainExercise['loadMode'], string> = {
  pair: 'kg/只',
  single: 'kg',
  bodyweight: 'kg',
};

export const REP_UNIT_HINT: Record<DraftMainExercise['repUnit'], string> = {
  total: '次',
  alternating: '次（左右交替）',
  'per-side': '次/每侧',
};

export function MainSetRow({
  exercise,
  setItem,
  idx,
  totalSets,
  isNextPending,
  isSingleFocused,
  onEdit,
  onToggle,
  onRemove,
}: {
  exercise: DraftMainExercise;
  setItem: DraftSetState;
  idx: number;
  totalSets: number;
  isNextPending: boolean;
  isSingleFocused: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const isHighlighted = isNextPending || isSingleFocused;
  const unitLabel =
    exercise.measure === 'time'
      ? exercise.repUnit === 'per-side'
        ? '秒/侧'
        : '秒'
      : exercise.repUnit === 'per-side'
        ? '次/侧'
        : exercise.repUnit === 'alternating'
          ? '次（交替）'
          : '次';

  return (
    <div
      className={`rounded-2xl border transition-all ${
        setItem.completed
          ? isSingleFocused
            ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)]/60 px-2.5 py-2 shadow-xs'
            : 'border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 px-2.5 py-1.5'
          : isNextPending
            ? 'border-[var(--accent)] bg-[var(--bg-card)] px-2.5 py-2 ring-1 ring-[var(--accent)]/50 shadow-md'
            : isSingleFocused
              ? 'border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-2 shadow-sm'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)]/85 px-2.5 py-1.5'
      }`}
    >
      <div className="flex items-center gap-2">
        <div
          className={`flex shrink-0 items-center justify-center rounded-xl font-mono text-xs font-black ${
            isHighlighted ? 'h-8 w-8' : 'h-7 w-7'
          } ${
            setItem.completed
              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
              : isNextPending
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
          }`}
        >
          {setItem.completed ? <Check className="h-4 w-4 stroke-[3]" /> : idx + 1}
        </div>

        <button
          type="button"
          onClick={onEdit}
          className={`tap-scale flex min-w-0 flex-1 items-center justify-between gap-1.5 rounded-xl bg-[var(--bg-page)] px-2.5 text-left ${
            isHighlighted ? 'py-1.5' : 'py-1'
          }`}
        >
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="tabular-nums text-sm font-black text-[var(--text-primary)]">
              {setItem.actualWeightKg !== undefined ? (
                <>
                  {setItem.actualWeightKg}
                  <span className="ml-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    {LOAD_MODE_SUFFIX[exercise.loadMode]}
                  </span>
                  <span className="mx-1 text-[var(--text-muted)]">×</span>
                </>
              ) : (
                <span className="mr-1 text-[11px] font-bold text-[var(--text-secondary)]">
                  自重 ×
                </span>
              )}
              {exercise.measure === 'time'
                ? setItem.actualReps
                : exercise.toFailure && !setItem.completed
                  ? `≥${setItem.actualReps}`
                  : setItem.actualReps}
              <span className="ml-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                {unitLabel}
              </span>
            </span>
            <span className="text-[11px] text-[var(--text-secondary)]">
              · 休 {setItem.restSec}s
            </span>
            {isNextPending ? (
              <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent)]">
                当前
              </span>
            ) : isSingleFocused && setItem.completed ? (
              <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent)]">
                已完成
              </span>
            ) : isSingleFocused ? (
              <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                待做
              </span>
            ) : null}
          </div>
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {!setItem.completed && totalSets > 1 && idx === totalSets - 1 && (
            <button
              type="button"
              onClick={onRemove}
              aria-label="删除此组"
              className="tap-scale inline-flex h-9 w-8 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggle}
            aria-label={setItem.completed ? `取消第 ${idx + 1} 组打勾` : `完成第 ${idx + 1} 组`}
            className={`tap-scale inline-flex items-center justify-center rounded-xl border transition-colors ${
              isHighlighted ? 'h-10 w-10' : 'h-9 w-9'
            } ${
              setItem.completed
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                : isNextPending
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      </div>
    </div>
  );
}
