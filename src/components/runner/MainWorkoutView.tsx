import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  History,
  Info,
  ListChecks,
  Plus,
  X,
} from 'lucide-react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { exerciseUsesWeightAtTier } from '../../domain/compose';
import { resolveSwitchSideSec } from '../../domain/metronomeEngine';
import { resolveExerciseEnName, resolveExerciseMedia } from '../../domain/videoLinks';
import type { AudioCuesApi } from '../../hooks/useAudioCues';
import { useAppStore } from '../../stores/useAppStore';
import { ExerciseVisual } from '../ExerciseVisual';
import type {
  DraftMainExercise,
  ExerciseDef,
  RestTimerState,
  WorkoutLog,
} from '../../types/models';
import { GuidedVisualTimer } from './GuidedVisualTimer';
import { MainSetRow } from './MainSetRow';
import { MainVisualStage } from './MainVisualStage';
import { MainWorkoutBottomDock } from './MainWorkoutBottomDock';
import type { FlashTone } from './RunnerShell';
import { SetQuickAdjustSheet } from './SetQuickAdjustSheet';

export { MainWorkoutBottomDock };

const TECHNIQUE_LABEL: Record<string, string> = {
  '1.5-rep': '1.5 次技术',
  'peak-hold-2s': '顶峰停 2s',
  'bottom-pause-2s': '底部停 2s',
};

/** 单遍 O(N) 扫描查找该动作最近一次有效记录，零数组拷贝与 O(N log N) 排序开销 */
function findLastSessionSummary(
  workouts: WorkoutLog[],
  exerciseId: string,
  excludeLogId?: string,
): { date: string; summary: string } | null {
  let latestWorkout: WorkoutLog | null = null;
  let latestEx: WorkoutLog['exercises'][number] | null = null;

  for (const w of workouts) {
    if (w.deletedAt || w.id === excludeLogId) continue;
    if (latestWorkout && w.endedAt <= latestWorkout.endedAt) continue;
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    if (!ex) continue;
    if (!ex.sets.some((s) => s.completed)) continue;
    latestWorkout = w;
    latestEx = ex;
  }

  if (!latestWorkout || !latestEx) return null;
  const doneSets = latestEx.sets.filter((s) => s.completed);
  const unitSuffix = latestEx.measure === 'time' ? 's' : '';
  const weights = new Set(doneSets.map((s) => s.actualWeightKg ?? 0));
  const repsStr = doneSets.map((s) => `${s.actualReps}${unitSuffix}`).join('/');
  if (weights.size === 1) {
    const kg = Array.from(weights)[0];
    return {
      date: latestWorkout.date.slice(5),
      summary: kg > 0 ? `${kg}kg × ${repsStr}` : `自重 × ${repsStr}`,
    };
  }
  return {
    date: latestWorkout.date.slice(5),
    summary: doneSets
      .map(
        (s) =>
          `${s.actualWeightKg ? `${s.actualWeightKg}kg×` : '自重×'}${s.actualReps}${unitSuffix}`,
      )
      .join(' · '),
  };
}

export interface MainWorkoutViewProps {
  exercises: DraftMainExercise[];
  activeIdx: number;
  customExercises: Record<string, ExerciseDef>;
  dumbbellSteps: number[];
  restTimer: RestTimerState | undefined;
  metronomeDefault?: boolean;
  excludeLogId?: string;
  audio: AudioCuesApi;
  onFlash?: (tone?: FlashTone) => void;
  onMetronomeSetDone?: (setKey: string) => void;
  onMetronomeSetRestart?: (setKey: string) => void;
  onSelectExercise: (idx: number) => void;
  onToggleSet: (exIdx: number, setIdx: number, options?: { forceComplete?: boolean }) => void;
  onAdjustSet: (
    exIdx: number,
    setIdx: number,
    patch: { weightKg?: number; reps: number; cascadeRemaining: boolean },
  ) => void;
  onAddSet: (exIdx: number) => void;
  onRemoveSet: (exIdx: number, setIdx: number) => void;
  onOpenGuide: (ex: ExerciseDef, draftEx: DraftMainExercise) => void;
  onSyncDefaultWeight: (exerciseId: string, weightKg: number) => Promise<void>;
  stopSignal?: number;
}

export function MainWorkoutView({
  exercises,
  activeIdx,
  customExercises,
  dumbbellSteps,
  restTimer,
  metronomeDefault = false,
  excludeLogId,
  audio,
  onFlash,
  onMetronomeSetDone,
  onMetronomeSetRestart,
  onSelectExercise,
  onToggleSet,
  onAdjustSet,
  onAddSet,
  onRemoveSet,
  onOpenGuide,
  onSyncDefaultWeight,
  stopSignal = 0,
}: MainWorkoutViewProps) {
  const workouts = useAppStore((s) => s.workouts);
  const [cuesOpen, setCuesOpen] = useState(false);
  const [editingSetIdx, setEditingSetIdx] = useState<number | null>(null);
  const [manualSetIdx, setManualSetIdx] = useState<number | null>(null);
  const [allSetsExpanded, setAllSetsExpanded] = useState(false);
  const [listDrawerOpen, setListDrawerOpen] = useState(false);
  const activePillRef = useRef<HTMLButtonElement | null>(null);

  const safeIdx = Math.min(Math.max(0, activeIdx), Math.max(0, exercises.length - 1));
  const current = exercises[safeIdx];
  const currentExerciseId = current?.exerciseId;
  const exDef = currentExerciseId
    ? EXERCISE_MAP[currentExerciseId] ?? customExercises[currentExerciseId]
    : undefined;
  const media = resolveExerciseMedia(exDef, current?.tier);
  const enName = resolveExerciseEnName(exDef, current?.tier);

  // 仅依赖 exerciseId 而非易变的 current 对象引用，点组/改次数不再重算全量历史
  const lastRecord = useMemo(
    () =>
      currentExerciseId
        ? findLastSessionSummary(workouts, currentExerciseId, excludeLogId)
        : null,
    [workouts, currentExerciseId, excludeLogId],
  );

  // 直接以 restTimer 存在与否判定组休状态，避免在 250ms 定时器清空前抢跑启动节拍器
  const isResting = Boolean(restTimer);
  const nextPendingIdx = current ? current.sets.findIndex((s) => !s.completed) : -1;
  const activeSet = current && nextPendingIdx >= 0 ? current.sets[nextPendingIdx] : undefined;
  const doneSetsCount = current ? current.sets.filter((s) => s.completed).length : 0;

  const prevProgressRef = useRef({ safeIdx, doneSetsCount });

  useEffect(() => {
    setCuesOpen(false);
    setEditingSetIdx(null);
    setManualSetIdx(null);
    setAllSetsExpanded(false);
    activePillRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [safeIdx]);

  useEffect(() => {
    const prev = prevProgressRef.current;
    if (prev.safeIdx === safeIdx && doneSetsCount > prev.doneSetsCount) {
      setManualSetIdx(null);
    }
    prevProgressRef.current = { safeIdx, doneSetsCount };
  }, [safeIdx, doneSetsCount]);

  if (!current) return null;

  const firstTempo = current.sets[0]?.tempo ?? '2-0-1';
  const activeTempo = activeSet?.tempo ?? firstTempo;
  const exerciseKey = `${safeIdx}-${current.exerciseId}`;
  const metronomeSetKey = activeSet
    ? `${exerciseKey}-${nextPendingIdx}`
    : `${exerciseKey}-done`;
  const switchSideSec = resolveSwitchSideSec(current.loadMode);

  const focusedSetIdx =
    manualSetIdx !== null && manualSetIdx >= 0 && manualSetIdx < current.sets.length
      ? manualSetIdx
      : nextPendingIdx >= 0
        ? nextPendingIdx
        : Math.max(0, current.sets.length - 1);
  const focusedSet = current.sets[focusedSetIdx];

  const completedExCount = exercises.filter(
    (ex) => ex.sets.length > 0 && ex.sets.every((s) => s.completed),
  ).length;
  const totalDoneSets = exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0,
  );
  const totalAllSets = exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

  const handleRemoveSet = (idx: number) => {
    if (manualSetIdx !== null && idx <= manualSetIdx) {
      setManualSetIdx(null);
    }
    onRemoveSet(safeIdx, idx);
  };

  return (
    <div className="space-y-2 pb-2">
      {/* 顶部横向动作胶囊 + 主训清单抽屉按钮 */}
      <div className="flex items-center gap-1.5">
        <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5">
          {exercises.map((ex, idx) => {
            const done = ex.sets.filter((s) => s.completed).length;
            const allDone = done === ex.sets.length && ex.sets.length > 0;
            const isActive = idx === safeIdx;
            return (
              <button
                key={`${ex.exerciseId}-${idx}`}
                ref={isActive ? activePillRef : null}
                type="button"
                onClick={() => {
                  setCuesOpen(false);
                  onSelectExercise(idx);
                }}
                className={`tap-scale inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : allDone
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                }`}
              >
                {allDone && <Check className="h-3 w-3" />}
                <span className="max-w-[110px] truncate">{ex.displayName}</span>
                <span className="tabular-nums text-[10px] opacity-80">
                  {done}/{ex.sets.length}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setListDrawerOpen(true)}
          aria-label="打开主训清单"
          className="tap-scale inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
        >
          <ListChecks className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className="tabular-nums">
            {completedExCount}/{exercises.length}
          </span>
        </button>
      </div>

      {/* 聚焦大图动作卡 */}
      <div className="surface-card space-y-2 rounded-2xl p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                主训 {safeIdx + 1}/{exercises.length}
              </span>
              <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] font-black text-[var(--accent)]">
                L{current.tier}
              </span>
              {current.deload && (
                <span className="rounded-md bg-[var(--timer-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--timer)]">
                  减载
                </span>
              )}
              <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                {activeTempo}
              </span>
              {current.technique && (
                <span className="rounded-md bg-[var(--rehab-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--rehab)]">
                  {TECHNIQUE_LABEL[current.technique] ?? current.technique}
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-base font-black tracking-tight">
              {current.displayName}
            </h2>
            {enName && (
              <p className="truncate text-[11px] leading-tight font-medium text-[var(--text-muted)]">
                {enName}
              </p>
            )}
            {lastRecord ? (
              <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                <History className="h-3 w-3 shrink-0 text-[var(--timer)]" />
                <span className="truncate">
                  上次（{lastRecord.date}）：{lastRecord.summary}
                </span>
              </p>
            ) : (
              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                {current.repUnit === 'per-side'
                  ? '单侧计数 · 做完两侧后点 1 次打勾'
                  : current.repUnit === 'alternating'
                    ? '左右交替总次数 · 做完后点 1 次打勾'
                    : current.toFailure
                      ? '力竭目标（下方次数为达标下限）'
                      : '保持动作节奏与核心稳定'}
              </p>
            )}
          </div>
          {exDef && (
            <button
              type="button"
              onClick={() => onOpenGuide(exDef, current)}
              aria-label="查看完整图解"
              className="tap-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
            >
              <Info className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>图解</span>
            </button>
          )}
        </div>

        {current.measure === 'time' && activeSet && !isResting ? (
          <GuidedVisualTimer
            media={media}
            name={current.displayName}
            kind={exDef?.kind}
            targetTags={exDef?.targetTags}
            stepKey={metronomeSetKey}
            mode="timed"
            durationSec={Math.max(5, activeSet.actualReps)}
            perSide={current.repUnit === 'per-side'}
            tone="accent"
            audio={audio}
            onFlash={onFlash ?? (() => {})}
            onComplete={() => {
              // 幂等完成：防倒计时归零瞬间与手动点底栏撞车把已完成组反勾成未完成
              if (nextPendingIdx >= 0) {
                onToggleSet(safeIdx, nextPendingIdx, { forceComplete: true });
              }
            }}
            stopSignal={stopSignal}
          />
        ) : (
          <MainVisualStage
            media={media}
            name={current.displayName}
            kind={exDef?.kind}
            targetTags={exDef?.targetTags}
            isTimed={current.measure === 'time'}
            metronomeDefault={metronomeDefault}
            isResting={isResting}
            exerciseKey={exerciseKey}
            setKey={metronomeSetKey}
            setIdx={nextPendingIdx >= 0 ? nextPendingIdx : 0}
            hasPendingSet={Boolean(activeSet)}
            tempo={activeTempo}
            tempoStart={current.tempoStart}
            technique={current.technique}
            targetReps={activeSet?.actualReps ?? current.sets[0]?.actualReps ?? 10}
            repUnit={current.repUnit}
            toFailure={current.toFailure}
            switchSideSec={switchSideSec}
            audio={audio}
            onFlash={onFlash}
            onMetronomeSetDone={onMetronomeSetDone}
            onMetronomeSetRestart={onMetronomeSetRestart}
            stopSignal={stopSignal}
          />
        )}

        <button
          type="button"
          onClick={() => setCuesOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-xl bg-[var(--bg-page)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]"
        >
          <span>动作要点与发力口诀</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${cuesOpen ? 'rotate-180' : ''}`} />
        </button>
        {cuesOpen && (
          <ul className="space-y-1 rounded-xl bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {current.cues.map((cue, idx) => (
              <li key={idx} className="flex gap-2 leading-relaxed">
                <span className="font-mono font-bold text-[var(--accent)]">{idx + 1}.</span>
                <span>{cue}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 聚焦组次切换条 + 当前聚焦组操作行 */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
            {current.sets.map((s, idx) => {
              const isSelected = !allSetsExpanded && idx === focusedSetIdx;
              const isNextPending = idx === nextPendingIdx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setManualSetIdx(idx);
                    setAllSetsExpanded(false);
                  }}
                  aria-label={`查看第 ${idx + 1} 组`}
                  className={`tap-scale inline-flex h-8 min-w-[36px] shrink-0 items-center justify-center gap-0.5 rounded-xl px-2 font-mono text-xs font-black transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                      : s.completed
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : isNextPending
                          ? 'border border-[var(--accent)]/60 bg-[var(--bg-card)] text-[var(--accent)]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  {s.completed && <Check className="h-3 w-3 stroke-[3]" />}
                  <span>{idx + 1}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onAddSet(safeIdx)}
              aria-label="临时加 1 组"
              className="tap-scale inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAllSetsExpanded((v) => !v)}
            className="tap-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
          >
            <span className="tabular-nums">
              {doneSetsCount}/{current.sets.length}
            </span>
            <span>{allSetsExpanded ? '收起' : '全部'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${allSetsExpanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {!allSetsExpanded ? (
          focusedSet && (
            <MainSetRow
              exercise={current}
              setItem={focusedSet}
              idx={focusedSetIdx}
              totalSets={current.sets.length}
              isNextPending={focusedSetIdx === nextPendingIdx}
              isSingleFocused
              onEdit={() => setEditingSetIdx(focusedSetIdx)}
              onToggle={() => onToggleSet(safeIdx, focusedSetIdx)}
              onRemove={() => handleRemoveSet(focusedSetIdx)}
            />
          )
        ) : (
          <div className="space-y-1.5">
            {current.sets.map((s, idx) => (
              <MainSetRow
                key={idx}
                exercise={current}
                setItem={s}
                idx={idx}
                totalSets={current.sets.length}
                isNextPending={idx === nextPendingIdx}
                isSingleFocused={false}
                onEdit={() => setEditingSetIdx(idx)}
                onToggle={() => onToggleSet(safeIdx, idx)}
                onRemove={() => handleRemoveSet(idx)}
              />
            ))}
          </div>
        )}
      </div>

      {/* 主训动作总览清单抽屉 */}
      {listDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setListDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="主训清单"
        >
          <div
            className="flex max-h-[80dvh] w-full max-w-md flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black">
                  主训清单（{completedExCount}/{exercises.length}）
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  已完成 {totalDoneSets}/{totalAllSets} 组 · 点击动作快速跳转
                </p>
              </div>
              <button
                type="button"
                onClick={() => setListDrawerOpen(false)}
                aria-label="关闭清单"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] overflow-y-auto">
              {exercises.map((item, idx) => {
                const ex = EXERCISE_MAP[item.exerciseId] ?? customExercises[item.exerciseId];
                const done = item.sets.filter((s) => s.completed).length;
                const allDone = done === item.sets.length && item.sets.length > 0;
                const sampleSet = item.sets.find((s) => !s.completed) ?? item.sets[0];
                const sampleSummary = sampleSet
                  ? `${sampleSet.actualWeightKg !== undefined ? `${sampleSet.actualWeightKg}kg × ` : '自重 × '}${sampleSet.actualReps}${item.measure === 'time' ? 's' : ' 次'}`
                  : '';
                return (
                  <button
                    key={`${item.exerciseId}-${idx}`}
                    type="button"
                    onClick={() => {
                      onSelectExercise(idx);
                      setListDrawerOpen(false);
                    }}
                    className="tap-scale flex w-full items-center gap-2.5 py-2 text-left"
                  >
                    <ExerciseVisual
                      media={resolveExerciseMedia(ex, item.tier)}
                      name={item.displayName}
                      kind={ex?.kind}
                      variant="thumb"
                      className="h-10 w-13 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p
                          className={`truncate text-xs font-bold ${
                            idx === safeIdx ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {item.displayName}
                        </p>
                        <span className="shrink-0 rounded bg-[var(--bg-elevated)] px-1 py-0.5 font-mono text-[10px] font-bold text-[var(--text-secondary)]">
                          L{item.tier}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {item.sets.length} 组{sampleSummary ? ` · ${sampleSummary}` : ''}
                      </p>
                    </div>
                    <span
                      className={`inline-flex h-7 min-w-[44px] shrink-0 items-center justify-center gap-0.5 rounded-xl px-2 font-mono text-[11px] font-black ${
                        allDone
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : idx === safeIdx
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {allDone ? (
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      ) : (
                        `${done}/${item.sets.length}`
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {editingSetIdx !== null && current.sets[editingSetIdx] && (
        <SetQuickAdjustSheet
          exercise={current}
          canSyncDefaultWeight={exerciseUsesWeightAtTier(exDef, current.tier)}
          setIdx={editingSetIdx}
          setItem={current.sets[editingSetIdx]}
          dumbbellSteps={dumbbellSteps}
          onClose={() => setEditingSetIdx(null)}
          onApply={(patch) => onAdjustSet(safeIdx, editingSetIdx, patch)}
          onSyncDefaultWeight={(kg) => onSyncDefaultWeight(current.exerciseId, kg)}
        />
      )}
    </div>
  );
}
