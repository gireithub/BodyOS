import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  Timer,
} from 'lucide-react';
import { LazyExerciseGuideModal as ExerciseGuideModal } from '../components/LazyExerciseGuideModal';
import {
  MainWorkoutBottomDock,
  MainWorkoutView,
} from '../components/runner/MainWorkoutView';
import { formatClock, RunnerShell, useVisualFlash } from '../components/runner/RunnerShell';
import { SessionFinishModal } from '../components/runner/SessionFinishModal';
import { StretchPacerPanel } from '../components/runner/StretchPacerPanel';
import { WarmupPacerPanel } from '../components/runner/WarmupPacerPanel';
import { getFlowStepCompletedSets } from '../domain/flowGuidance';
import {
  resolveMainSetCompletion,
  resolveStretchStepOutcome,
  resolveWarmupStepOutcome,
  type CompletionSource,
} from '../domain/runnerFlow';
import { summarizeDraftProgress, WORKOUT_DRAFT_SLOT } from '../domain/workoutDraft';
import { useAudioCues } from '../hooks/useAudioCues';
import {
  useDriftFreeTimer,
  type DriftFreeTimerCompleteInfo,
} from '../hooks/useDriftFreeTimer';
import { useLocalToday } from '../hooks/useLocalToday';
import { useWakeLock } from '../hooks/useWakeLock';
import { navigateTo } from '../router';
import { useAppStore } from '../stores/useAppStore';
import type {
  DraftMainExercise,
  ExerciseDef,
  ResistanceTier,
  RestTimerState,
  TechniqueKind,
  WorkoutDraftPayload,
} from '../types/models';

const STALE_REST_OVERDUE_MS = 2000;

/** 跨阶段极简组休顶条：切去热身/拉伸时保持组休倒计时不断且不遮挡正文 */
function CrossPhaseRestPill({
  restTimer,
  onReturnMain,
  onSkip,
  onDone,
}: {
  restTimer: RestTimerState;
  onReturnMain: () => void;
  onSkip: () => void;
  onDone: (info: DriftFreeTimerCompleteInfo) => void;
}) {
  const timer = useDriftFreeTimer(restTimer.endTimestamp, onDone);
  if (!timer.running) return null;
  return (
    <div className="mt-2 flex items-center justify-between gap-2 rounded-2xl border border-[var(--timer)]/40 bg-[var(--timer-soft)] px-3 py-1.5 text-xs">
      <div className="flex items-center gap-1.5 font-extrabold text-[var(--timer)]">
        <Timer className="h-3.5 w-3.5" />
        <span>主训组休</span>
        <span className="tabular-nums font-mono text-sm font-black">
          {formatClock(timer.remainingSec)}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onReturnMain}
          className="rounded-xl bg-[var(--timer)] px-2.5 py-1 text-[11px] font-black text-[var(--timer-fg)]"
        >
          回主训
        </button>
        <button
          type="button"
          onClick={onSkip}
          className="inline-flex items-center gap-0.5 rounded-xl bg-[var(--bg-card)] px-2 py-1 text-[11px] font-bold text-[var(--text-secondary)]"
        >
          <SkipForward className="h-3 w-3" />
          <span>跳过</span>
        </button>
      </div>
    </div>
  );
}

export function SessionRunner() {
  const plans = useAppStore((s) => s.plans);
  const state = useAppStore((s) => s.state);
  const rehabLogs = useAppStore((s) => s.rehabLogs);
  const soundEnabled = useAppStore((s) => s.soundEnabled);
  const voiceCueEnabled = useAppStore((s) => s.voiceCueEnabled);
  const workoutDraftRow = useAppStore((s) =>
    s.activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT),
  );
  const updateWorkoutDraft = useAppStore((s) => s.updateWorkoutDraft);
  const finishWorkout = useAppStore((s) => s.finishWorkout);
  const discardWorkoutDraft = useAppStore((s) => s.discardWorkoutDraft);
  const updateExerciseResistance = useAppStore((s) => s.updateExerciseResistance);

  const payload = workoutDraftRow?.payload as WorkoutDraftPayload | undefined;

  const today = useLocalToday();
  const audio = useAudioCues(soundEnabled, voiceCueEnabled);
  const wakeLock = useWakeLock(Boolean(payload));
  const { flash, triggerFlash } = useVisualFlash();

  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [runnerStopSignal, setRunnerStopSignal] = useState(0);
  const finishModalOpenRef = useRef(false);
  finishModalOpenRef.current = finishModalOpen;
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [advanceAdHoc, setAdvanceAdHoc] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [autoFinishing, setAutoFinishing] = useState(false);
  const autoFinishingRef = useRef(false);
  const lastMetronomeDoneSetKeyRef = useRef<string | null>(null);

  const handleMetronomeSetDone = useCallback((setKey: string) => {
    lastMetronomeDoneSetKeyRef.current = setKey;
  }, []);

  const handleMetronomeSetRestart = useCallback((setKey: string) => {
    if (lastMetronomeDoneSetKeyRef.current === setKey) {
      lastMetronomeDoneSetKeyRef.current = null;
    }
  }, []);

  const [guideModal, setGuideModal] = useState<{
    exercise: ExerciseDef;
    tier?: ResistanceTier;
    tempo?: string;
    technique?: TechniqueKind;
    displayNameOverride?: string;
    cuesOverride?: [string, string, string];
  } | null>(null);

  // 恢复草稿时若组休早已过期（> 2 秒前），静默清理避免数小时后突然误响铃闪屏
  useEffect(() => {
    if (payload?.restTimer && payload.restTimer.endTimestamp <= Date.now() - STALE_REST_OVERDUE_MS) {
      void updateWorkoutDraft((p) => ({ ...p, restTimer: undefined }));
    }
  }, [payload?.restTimer, updateWorkoutDraft]);

  const handleRestDone = useCallback(
    (info: DriftFreeTimerCompleteInfo) => {
      // 锁屏很久后再解锁，超过 2 秒的过期组休静默清理，不爆音也不闪屏
      if (info.overdueMs <= STALE_REST_OVERDUE_MS) {
        audio.playRestDone();
        triggerFlash('timer');
      }
      void updateWorkoutDraft((p) => (p.restTimer ? { ...p, restTimer: undefined } : p));
    },
    [audio, triggerFlash, updateWorkoutDraft],
  );

  useEffect(() => {
    return () => {
      audio.cancelSpeech({ preserveCompletion: true });
    };
  }, [audio]);

  if (!payload || !plans || !state) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-[var(--text-secondary)]">当前没有进行中的训练草稿。</p>
        <button
          type="button"
          onClick={() => navigateTo('today')}
          className="rounded-2xl bg-[var(--accent)] px-5 py-2.5 text-sm font-black text-[var(--accent-fg)]"
        >
          返回今日页
        </button>
      </div>
    );
  }

  const customExercises = plans.customExercises;
  const progress = summarizeDraftProgress(payload);
  const rehabDoneToday =
    Boolean(payload.prependSkippableIfRehabDoneId) &&
    rehabLogs.some(
      (r) =>
        !r.deletedAt &&
        r.moduleId === payload.prependSkippableIfRehabDoneId &&
        r.date === today,
    );
  const canSkipAnklePre =
    rehabDoneToday &&
    !payload.anklePreSkipped &&
    payload.warmupItems.some((i) => i.isPrepended && !i.completed);

  const toggleMainSet = (
    exIdx: number,
    setIdx: number,
    options?: { forceComplete?: boolean },
  ) => {
    audio.unlock();
    const forceComplete = Boolean(options?.forceComplete);
    const latestDraft = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    const latestPayload = (latestDraft?.payload as WorkoutDraftPayload | undefined) ?? payload;
    const targetEx = latestPayload.mainExercises[exIdx];
    const targetSet = targetEx?.sets[setIdx];
    if (!targetEx || !targetSet) return;
    if (forceComplete && targetSet.completed) return;

    const nextCompleted = forceComplete ? true : !targetSet.completed;
    const setKey = `${exIdx}-${targetEx.exerciseId}-${setIdx}`;
    if (nextCompleted) {
      if (forceComplete) {
        // 计时动作完成回调由 GuidedVisualTimer 自身已播报 playSetComplete，此处不重复播报
        triggerFlash('accent');
      } else if (lastMetronomeDoneSetKeyRef.current === setKey) {
        lastMetronomeDoneSetKeyRef.current = null;
        audio.playCheck();
        triggerFlash('accent');
      } else {
        audio.playSetComplete();
        triggerFlash('accent');
      }
    } else {
      audio.playCheck();
    }

    void updateWorkoutDraft((prev) => {
      const liveSet = prev.mainExercises[exIdx]?.sets[setIdx];
      if (!liveSet) return prev;
      if (forceComplete && liveSet.completed) return prev;
      const liveNextCompleted = forceComplete ? true : !liveSet.completed;
      const outcome = resolveMainSetCompletion(
        prev.mainExercises,
        exIdx,
        setIdx,
        liveNextCompleted,
        prev.stretchItems.length,
      );

      const nextExs = prev.mainExercises.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, j) =>
            j === setIdx ? { ...s, completed: liveNextCompleted } : s,
          ),
        };
      });

      let restTimer = prev.restTimer;
      if (outcome.clearRest) {
        restTimer = undefined;
      } else if (outcome.startRest && liveSet.restSec > 0) {
        const restLabel =
          outcome.kind === 'next-exercise'
            ? `下项：${prev.mainExercises[outcome.nextIdx].displayName} · 组休`
            : `${prev.mainExercises[exIdx].displayName} · 组休`;
        restTimer = {
          endTimestamp: Date.now() + liveSet.restSec * 1000,
          totalSec: liveSet.restSec,
          label: restLabel,
        };
      }

      if (outcome.kind === 'next-exercise') {
        return {
          ...prev,
          mainExercises: nextExs,
          activeExerciseIdx: outcome.nextIdx,
          restTimer,
        };
      }

      if (outcome.kind === 'enter-stretch') {
        const firstIncompleteStretch = prev.stretchItems.findIndex((it) => !it.completed);
        return {
          ...prev,
          mainExercises: nextExs,
          phase: 'stretch',
          activeStretchIdx: firstIncompleteStretch >= 0 ? firstIncompleteStretch : 0,
          restTimer: undefined,
        };
      }

      return { ...prev, mainExercises: nextExs, restTimer };
    });
  };

  const adjustMainSet = (
    exIdx: number,
    setIdx: number,
    patch: { weightKg?: number; reps: number; cascadeRemaining: boolean },
  ) => {
    void updateWorkoutDraft(
      (prev) => ({
        ...prev,
        mainExercises: prev.mainExercises.map((ex, i) => {
          if (i !== exIdx) return ex;
          return {
            ...ex,
            sets: ex.sets.map((s, j) => {
              if (j === setIdx) {
                return {
                  ...s,
                  actualWeightKg: patch.weightKg,
                  actualReps: patch.reps,
                };
              }
              if (patch.cascadeRemaining && j > setIdx && !s.completed) {
                return {
                  ...s,
                  actualWeightKg: patch.weightKg,
                };
              }
              return s;
            }),
          };
        }),
      }),
      { debounce: true },
    );
  };

  const addMainSet = (exIdx: number) => {
    void updateWorkoutDraft((prev) => ({
      ...prev,
      mainExercises: prev.mainExercises.map((ex, i) => {
        if (i !== exIdx) return ex;
        const template = ex.sets[ex.sets.length - 1];
        if (!template) return ex;
        return {
          ...ex,
          sets: [...ex.sets, { ...template, completed: false }],
        };
      }),
    }));
  };

  const removeMainSet = (exIdx: number, setIdx: number) => {
    void updateWorkoutDraft((prev) => ({
      ...prev,
      mainExercises: prev.mainExercises.map((ex, i) => {
        if (i !== exIdx || ex.sets.length <= 1) return ex;
        return { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) };
      }),
    }));
  };

  const handleSyncDefaultWeight = async (exerciseId: string, weightKg: number) => {
    const cur = state.exerciseResistance[exerciseId] ?? { tier: 1 as const, repBonus: 0 };
    await updateExerciseResistance(exerciseId, {
      tier: cur.tier,
      repBonus: cur.repBonus,
      weightKg,
    });
  };

  /** 原子完成热身步骤并推进下一项或主训（单次草稿更新，校验 guided 步骤归属防双增） */
  const completeWarmupStep = (
    idx: number,
    source: CompletionSource,
    expected?: { stepId: string; completedSets: number },
  ) => {
    void updateWorkoutDraft((p) => {
      const target = p.warmupItems[idx];
      if (!target) return p;
      if (source === 'guided') {
        if (target.completed) return p;
        if (
          expected &&
          (target.id !== expected.stepId ||
            getFlowStepCompletedSets(target) !== expected.completedSets)
        ) {
          return p;
        }
      }
      const outcome = resolveWarmupStepOutcome(p.warmupItems, idx, source);
      if (outcome.kind === 'increment-set') {
        return {
          ...p,
          warmupItems: p.warmupItems.map((it, i) =>
            i === idx
              ? {
                  ...it,
                  completedSets: outcome.nextCompletedSets,
                  completed: outcome.nextCompletedSets >= it.sets,
                }
              : it,
          ),
        };
      }
      return {
        ...p,
        warmupItems: p.warmupItems.map((it, i) =>
          i === idx ? { ...it, completed: true, completedSets: it.sets } : it,
        ),
        ...(outcome.kind === 'next-step'
          ? { activeWarmupIdx: outcome.nextIdx }
          : { phase: 'main' as const }),
      };
    });
  };

  const completeStretchStep = async (
    idx: number,
    source: CompletionSource,
    expected?: { stepId: string; completedSets: number },
  ) => {
    if (autoFinishingRef.current) return;
    if (source === 'guided' && finishModalOpenRef.current) return;
    const latestDraft = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    const latestPayload = (latestDraft?.payload as WorkoutDraftPayload | undefined) ?? payload;
    const target = latestPayload.stretchItems[idx];
    if (!target) return;

    if (source === 'guided') {
      if (target.completed) return;
      if (
        expected &&
        (target.id !== expected.stepId ||
          getFlowStepCompletedSets(target) !== expected.completedSets)
      ) {
        return;
      }
    }

    const outcome = resolveStretchStepOutcome(latestPayload, idx, source);

    if (outcome.kind === 'increment-set') {
      void updateWorkoutDraft((p) => {
        const live = p.stretchItems[idx];
        if (!live || (source === 'guided' && live.completed)) return p;
        return {
          ...p,
          stretchItems: p.stretchItems.map((it, i) =>
            i === idx
              ? { ...it, completedSets: outcome.nextCompletedSets, completed: false }
              : it,
          ),
        };
      });
      return;
    }

    if (outcome.kind === 'next-step') {
      void updateWorkoutDraft((p) => ({
        ...p,
        stretchItems: p.stretchItems.map((it, i) =>
          i === idx ? { ...it, completed: true, completedSets: Math.max(1, it.sets) } : it,
        ),
        activeStretchIdx: outcome.nextIdx,
      }));
      return;
    }

    if (outcome.kind === 'open-finish-modal') {
      void updateWorkoutDraft((p) => ({
        ...p,
        stretchItems: p.stretchItems.map((it, i) =>
          i === idx ? { ...it, completed: true, completedSets: Math.max(1, it.sets) } : it,
        ),
      }));
      setNoteInput(latestPayload.note);
      setAdvanceAdHoc(!latestPayload.isAdHoc);
      setConfirmDiscard(false);
      setRunnerStopSignal((n) => n + 1);
      setFinishModalOpen(true);
      return;
    }

    autoFinishingRef.current = true;
    setAutoFinishing(true);
    try {
      await updateWorkoutDraft((p) => ({
        ...p,
        stretchItems: p.stretchItems.map((it, i) =>
          i === idx ? { ...it, completed: true, completedSets: Math.max(1, it.sets) } : it,
        ),
      }));
      await finishWorkout({
        outcome: 'completed',
        advancesQueue: true,
        note: latestPayload.note,
      });
    } finally {
      autoFinishingRef.current = false;
      setAutoFinishing(false);
    }
  };

  const currentMainEx = payload.mainExercises[payload.activeExerciseIdx];
  const currentStretch = payload.stretchItems[payload.activeStretchIdx];
  const activeRestTimer =
    payload.restTimer && payload.restTimer.endTimestamp > Date.now() - STALE_REST_OVERDUE_MS
      ? payload.restTimer
      : undefined;

  const phaseTabs = (
    <div>
      <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1 text-xs">
        {(
          [
            { key: 'warmup', label: `热身 ${progress.warmupDone}/${progress.warmupTotal}` },
            { key: 'main', label: `主训 ${progress.completedSets}/${progress.totalSets}` },
            { key: 'stretch', label: `拉伸 ${progress.stretchDone}/${progress.stretchTotal}` },
          ] as const
        ).map((tab) => {
          const active = payload.phase === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => void updateWorkoutDraft((p) => ({ ...p, phase: tab.key }))}
              className={`tap-scale rounded-xl py-1 font-extrabold transition-colors ${
                active
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {payload.phase !== 'main' && activeRestTimer && (
        <CrossPhaseRestPill
          restTimer={activeRestTimer}
          onReturnMain={() => void updateWorkoutDraft((p) => ({ ...p, phase: 'main' }))}
          onSkip={() => void updateWorkoutDraft((p) => ({ ...p, restTimer: undefined }))}
          onDone={handleRestDone}
        />
      )}
    </div>
  );

  const mainBottomDock =
    payload.phase === 'main' ? (
      <MainWorkoutBottomDock
        exercise={currentMainEx}
        exerciseIdx={payload.activeExerciseIdx}
        totalExercises={payload.mainExercises.length}
        restTimer={activeRestTimer}
        onCompleteNextSet={(setIdx) => toggleMainSet(payload.activeExerciseIdx, setIdx)}
        onAdjustRest={(deltaSec) =>
          void updateWorkoutDraft(
            (p) => {
              if (!p.restTimer) return p;
              const now = Date.now();
              const currentRemMs = Math.max(0, p.restTimer.endTimestamp - now);
              const nextRemMs =
                deltaSec < 0
                  ? Math.max(1000, Math.min(currentRemMs, currentRemMs + deltaSec * 1000))
                  : Math.max(3000, currentRemMs + deltaSec * 1000);
              const nextEnd = now + nextRemMs;
              const nextTotal = Math.max(p.restTimer.totalSec, Math.ceil(nextRemMs / 1000));
              return {
                ...p,
                restTimer: { ...p.restTimer, endTimestamp: nextEnd, totalSec: nextTotal },
              };
            },
            { debounce: true },
          )
        }
        onSkipRest={() => void updateWorkoutDraft((p) => ({ ...p, restTimer: undefined }))}
        onRestDone={handleRestDone}
        onPrevExercise={() =>
          void updateWorkoutDraft(
            (p) => ({
              ...p,
              activeExerciseIdx: Math.max(0, p.activeExerciseIdx - 1),
            }),
            { debounce: true },
          )
        }
        onNextExercise={() =>
          void updateWorkoutDraft(
            (p) => ({
              ...p,
              activeExerciseIdx: Math.min(p.mainExercises.length - 1, p.activeExerciseIdx + 1),
            }),
            { debounce: true },
          )
        }
        onGoStretch={() => void updateWorkoutDraft((p) => ({ ...p, phase: 'stretch' }))}
      />
    ) : undefined;

  const safeWarmupIdx = Math.min(
    Math.max(0, payload.activeWarmupIdx ?? 0),
    Math.max(0, payload.warmupItems.length - 1),
  );
  const currentWarmup = payload.warmupItems[safeWarmupIdx];
  const allWarmupDone =
    payload.warmupItems.length > 0 && payload.warmupItems.every((i) => i.completed);

  const handleManualWarmupDockAction = () => {
    if (!currentWarmup) {
      void updateWorkoutDraft((p) => ({ ...p, phase: 'main' }));
      return;
    }
    audio.unlock();
    if (allWarmupDone) {
      audio.playCheck();
      void updateWorkoutDraft((p) => ({ ...p, phase: 'main' }));
      return;
    }
    if (currentWarmup.completed) {
      audio.playCheck();
      void updateWorkoutDraft((p) => ({
        ...p,
        warmupItems: p.warmupItems.map((it, i) =>
          i === safeWarmupIdx ? { ...it, completed: false, completedSets: 0 } : it,
        ),
      }));
      return;
    }
    audio.playSetComplete();
    triggerFlash('accent');
    completeWarmupStep(safeWarmupIdx, 'manual');
  };

  const warmupBottomDock =
    payload.phase === 'warmup' ? (
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={safeWarmupIdx <= 0}
          onClick={() =>
            void updateWorkoutDraft(
              (p) => ({
                ...p,
                activeWarmupIdx: Math.max(0, safeWarmupIdx - 1),
              }),
              { debounce: true },
            )
          }
          aria-label="上一项热身"
          className="tap-scale inline-flex h-12 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-30"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={handleManualWarmupDockAction}
          className={`tap-scale flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-black shadow-lg ${
            currentWarmup?.completed && !allWarmupDone
              ? 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
              : 'bg-[var(--accent)] text-[var(--accent-fg)]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>
            {allWarmupDone
              ? '热身完成 · 进入主训'
              : currentWarmup?.completed
                ? '已完成（点此取消）'
                : currentWarmup && currentWarmup.sets > 1
                  ? `完成第 ${(currentWarmup.completedSets ?? 0) + 1}/${currentWarmup.sets} 组`
                  : '直接打勾'}
          </span>
        </button>

        <button
          type="button"
          disabled={safeWarmupIdx >= payload.warmupItems.length - 1}
          onClick={() =>
            void updateWorkoutDraft(
              (p) => ({
                ...p,
                activeWarmupIdx: Math.min(p.warmupItems.length - 1, safeWarmupIdx + 1),
              }),
              { debounce: true },
            )
          }
          aria-label="下一项热身"
          className="tap-scale inline-flex h-12 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-30"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    ) : undefined;

  const stretchBottomDock =
    payload.phase === 'stretch' && currentStretch ? (
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={payload.activeStretchIdx <= 0}
          onClick={() =>
            void updateWorkoutDraft(
              (p) => ({
                ...p,
                activeStretchIdx: Math.max(0, p.activeStretchIdx - 1),
              }),
              { debounce: true },
            )
          }
          aria-label="上一项拉伸"
          className="tap-scale inline-flex h-12 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-30"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          disabled={autoFinishing}
          onClick={() => {
            audio.unlock();
            const idx = payload.activeStretchIdx;
            if (currentStretch.completed) {
              audio.playCheck();
              void updateWorkoutDraft((p) => ({
                ...p,
                stretchItems: p.stretchItems.map((it, i) =>
                  i === idx ? { ...it, completed: false, completedSets: 0 } : it,
                ),
              }));
            } else {
              audio.playSetComplete();
              triggerFlash('accent');
              void completeStretchStep(idx, 'manual');
            }
          }}
          className={`tap-scale flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-black disabled:opacity-50 ${
            currentStretch.completed
              ? 'border border-[var(--timer)]/40 bg-[var(--timer-soft)] text-[var(--timer)]'
              : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 text-[var(--timer)]" />
          <span>
            {currentStretch.completed
              ? '已完成（点击取消）'
              : currentStretch.sets > 1
                ? `完成第 ${(currentStretch.completedSets ?? 0) + 1}/${currentStretch.sets} 组`
                : '手动标记本项完成'}
          </span>
        </button>

        <button
          type="button"
          disabled={payload.activeStretchIdx >= payload.stretchItems.length - 1}
          onClick={() =>
            void updateWorkoutDraft(
              (p) => ({
                ...p,
                activeStretchIdx: Math.min(p.stretchItems.length - 1, p.activeStretchIdx + 1),
              }),
              { debounce: true },
            )
          }
          aria-label="下一项拉伸"
          className="tap-scale inline-flex h-12 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-30"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    ) : undefined;

  const activeBottomDock =
    payload.phase === 'main'
      ? mainBottomDock
      : payload.phase === 'warmup'
        ? warmupBottomDock
        : stretchBottomDock;

  const scrollResetKey = `${payload.phase}-${
    payload.phase === 'warmup'
      ? (payload.activeWarmupIdx ?? 0)
      : payload.phase === 'main'
        ? payload.activeExerciseIdx
        : payload.activeStretchIdx
  }`;

  const modalBusy = submitting || autoFinishing;

  return (
    <>
      <RunnerShell
        title={`W${payload.session.week} · ${payload.session.day} ${payload.sessionName}`}
        subtitle={`主训 ${progress.completedSets}/${progress.totalSets} 组`}
        wakeLockActive={wakeLock.active}
        flash={flash}
        onBack={() => navigateTo('today')}
        onFinishClick={() => {
          setNoteInput(payload.note);
          setAdvanceAdHoc(!payload.isAdHoc);
          setConfirmDiscard(false);
          setRunnerStopSignal((n) => n + 1);
          setFinishModalOpen(true);
        }}
        finishLabel="结束训练"
        subHeader={phaseTabs}
        bottomDock={activeBottomDock}
        scrollResetKey={scrollResetKey}
      >
        {payload.phase === 'warmup' && (
          <WarmupPacerPanel
            items={payload.warmupItems}
            activeIdx={payload.activeWarmupIdx ?? 0}
            customExercises={customExercises}
            canSkipAnklePre={canSkipAnklePre}
            onSkipAnklePre={() =>
              void updateWorkoutDraft((p) => {
                const nextWarmupItems = p.warmupItems.map((it) =>
                  it.isPrepended ? { ...it, completed: true, completedSets: it.sets } : it,
                );
                const curIdx = p.activeWarmupIdx ?? 0;
                const firstRemaining = nextWarmupItems.findIndex((it) => !it.completed);
                if (firstRemaining < 0) {
                  return {
                    ...p,
                    anklePreSkipped: true,
                    warmupItems: nextWarmupItems,
                    phase: 'main',
                  };
                }
                return {
                  ...p,
                  anklePreSkipped: true,
                  warmupItems: nextWarmupItems,
                  activeWarmupIdx: nextWarmupItems[curIdx]?.completed ? firstRemaining : curIdx,
                };
              })
            }
            onSelectIdx={(idx) =>
              void updateWorkoutDraft((p) => ({ ...p, activeWarmupIdx: idx }), { debounce: true })
            }
            onToggleStep={(idx, forceComplete) =>
              void updateWorkoutDraft((p) => ({
                ...p,
                warmupItems: p.warmupItems.map((it, i) => {
                  if (i !== idx) return it;
                  const nextDone = forceComplete ?? !it.completed;
                  return {
                    ...it,
                    completed: nextDone,
                    completedSets: nextDone ? it.sets : 0,
                  };
                }),
              }))
            }
            onCompleteStep={completeWarmupStep}
            onOpenGuide={(ex) => setGuideModal({ exercise: ex })}
            onFinishWarmup={() => void updateWorkoutDraft((p) => ({ ...p, phase: 'main' }))}
            audio={audio}
            onFlash={triggerFlash}
            stopSignal={runnerStopSignal}
          />
        )}

        {payload.phase === 'main' && (
          <MainWorkoutView
            exercises={payload.mainExercises}
            activeIdx={payload.activeExerciseIdx}
            customExercises={customExercises}
            dumbbellSteps={state.equipment.dumbbellStepsKg}
            restTimer={activeRestTimer}
            metronomeDefault={state.syncedPrefs.metronomeDefault}
            excludeLogId={payload.editingLogId}
            audio={audio}
            onFlash={triggerFlash}
            onMetronomeSetDone={handleMetronomeSetDone}
            onMetronomeSetRestart={handleMetronomeSetRestart}
            onSelectExercise={(idx) =>
              void updateWorkoutDraft((p) => ({ ...p, activeExerciseIdx: idx }), { debounce: true })
            }
            onToggleSet={toggleMainSet}
            onAdjustSet={adjustMainSet}
            onAddSet={addMainSet}
            onRemoveSet={removeMainSet}
            onOpenGuide={(ex: ExerciseDef, draftEx: DraftMainExercise) =>
              setGuideModal({
                exercise: ex,
                tier: draftEx.tier,
                tempo: draftEx.sets[0]?.tempo,
                technique: draftEx.technique,
                displayNameOverride: draftEx.displayName,
                cuesOverride: draftEx.cues,
              })
            }
            onSyncDefaultWeight={handleSyncDefaultWeight}
            stopSignal={runnerStopSignal}
          />
        )}

        {payload.phase === 'stretch' && (
          <StretchPacerPanel
            items={payload.stretchItems}
            activeIdx={payload.activeStretchIdx}
            customExercises={customExercises}
            audio={audio}
            onFlash={triggerFlash}
            onSelectIdx={(idx) =>
              void updateWorkoutDraft((p) => ({ ...p, activeStretchIdx: idx }), { debounce: true })
            }
            onCompleteStep={(idx, source, expected) =>
              void completeStretchStep(idx, source, expected)
            }
            onOpenGuide={(ex) => setGuideModal({ exercise: ex })}
            stopSignal={runnerStopSignal}
          />
        )}
      </RunnerShell>

      <SessionFinishModal
        open={finishModalOpen}
        payload={payload}
        progress={progress}
        noteInput={noteInput}
        advanceAdHoc={advanceAdHoc}
        confirmDiscard={confirmDiscard}
        busy={modalBusy}
        onNoteChange={setNoteInput}
        onAdvanceAdHocChange={setAdvanceAdHoc}
        onConfirmDiscardChange={setConfirmDiscard}
        onClose={() => setFinishModalOpen(false)}
        onSubmit={async ({ outcome, advancesQueue }) => {
          if (modalBusy) return;
          setSubmitting(true);
          try {
            await finishWorkout({ outcome, advancesQueue, note: noteInput });
          } finally {
            setSubmitting(false);
          }
        }}
        onDiscard={async () => {
          if (modalBusy) return;
          setSubmitting(true);
          try {
            await discardWorkoutDraft();
          } finally {
            setSubmitting(false);
          }
        }}
      />

      <ExerciseGuideModal
        exercise={guideModal?.exercise ?? null}
        tier={guideModal?.tier}
        tempo={guideModal?.tempo}
        technique={guideModal?.technique}
        displayNameOverride={guideModal?.displayNameOverride}
        cuesOverride={guideModal?.cuesOverride}
        onClose={() => setGuideModal(null)}
      />
    </>
  );
}
