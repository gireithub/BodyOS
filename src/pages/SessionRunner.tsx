import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  SkipForward,
  Timer,
  Trash2,
} from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { ExerciseGuideModal } from '../components/ExerciseGuideModal';
import { ExerciseVisual } from '../components/ExerciseVisual';
import { GuidedTimerCard } from '../components/runner/GuidedTimerCard';
import { GuidedVisualPacer } from '../components/runner/GuidedVisualPacer';
import {
  MainWorkoutBottomDock,
  MainWorkoutView,
} from '../components/runner/MainWorkoutView';
import { formatClock, RunnerShell, useVisualFlash } from '../components/runner/RunnerShell';
import { WarmupPacerPanel } from '../components/runner/WarmupPacerPanel';
import { getFlowStepCompletedSets, getWarmupCadence } from '../domain/flowGuidance';
import {
  resolveMainSetCompletion,
  resolveStretchStepOutcome,
  resolveWarmupStepOutcome,
  type CompletionSource,
} from '../domain/runnerFlow';
import { resolveExerciseEnName, resolveExerciseMedia } from '../domain/videoLinks';
import { summarizeDraftProgress, WORKOUT_DRAFT_SLOT } from '../domain/workoutDraft';
import { useAudioCues } from '../hooks/useAudioCues';
import { useDriftFreeTimer } from '../hooks/useDriftFreeTimer';
import { useWakeLock } from '../hooks/useWakeLock';
import { navigateTo } from '../router';
import { useAppStore } from '../stores/useAppStore';
import { toLocalDate } from '../sync/clock';
import type {
  DraftMainExercise,
  ExerciseDef,
  ResistanceTier,
  RestTimerState,
  TechniqueKind,
  WorkoutDraftPayload,
} from '../types/models';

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
  onDone: () => void;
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

  const audio = useAudioCues(soundEnabled, voiceCueEnabled);
  const wakeLock = useWakeLock(Boolean(payload));
  const { flash, triggerFlash } = useVisualFlash();

  const [stretchVisualPhase, setStretchVisualPhase] = useState<'idle' | 'start' | 'peak'>('idle');
  const [stretchCuesOpen, setStretchCuesOpen] = useState(false);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [advanceAdHoc, setAdvanceAdHoc] = useState(false);
  const autoFinishingRef = useRef(false);
  const activeStretchPillRef = useRef<HTMLButtonElement | null>(null);
  const lastMetronomeDoneSetKeyRef = useRef<string | null>(null);
  const handleMetronomeSetDone = useCallback((setKey: string) => {
    lastMetronomeDoneSetKeyRef.current = setKey;
  }, []);

  const [guideModal, setGuideModal] = useState<{
    exercise: ExerciseDef;
    tier?: ResistanceTier;
    tempo?: string;
    technique?: TechniqueKind;
    displayNameOverride?: string;
    cuesOverride?: [string, string, string];
  } | null>(null);

  useEffect(() => {
    setStretchCuesOpen(false);
    if (payload?.phase === 'stretch') {
      activeStretchPillRef.current?.scrollIntoView?.({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [payload?.activeStretchIdx, payload?.phase]);

  // 若恢复草稿时组休早已过期（> 2 秒前），静默清理避免数小时后突然误响铃闪屏
  useEffect(() => {
    if (payload?.restTimer && payload.restTimer.endTimestamp <= Date.now() - 2000) {
      void updateWorkoutDraft((p) => ({ ...p, restTimer: undefined }));
    }
  }, [payload?.restTimer, updateWorkoutDraft]);

  const handleRestDone = useCallback(() => {
    audio.playRestDone();
    triggerFlash('timer');
    void updateWorkoutDraft((p) => ({ ...p, restTimer: undefined }));
  }, [audio, triggerFlash, updateWorkoutDraft]);

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      audio.cancelSpeech();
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
  const today = toLocalDate();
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

  const toggleMainSet = (exIdx: number, setIdx: number) => {
    audio.unlock();
    const latestDraft = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    const latestPayload = (latestDraft?.payload as WorkoutDraftPayload | undefined) ?? payload;
    const targetEx = latestPayload.mainExercises[exIdx];
    const targetSet = targetEx?.sets[setIdx];
    if (!targetEx || !targetSet) return;
    const nextCompleted = !targetSet.completed;
    const setKey = `${exIdx}-${targetEx.exerciseId}-${setIdx}`;
    if (nextCompleted) {
      if (lastMetronomeDoneSetKeyRef.current === setKey) {
        lastMetronomeDoneSetKeyRef.current = null;
        audio.playCheck();
      } else {
        audio.playSetComplete();
      }
      triggerFlash('accent');
    } else {
      audio.playCheck();
    }

    void updateWorkoutDraft((prev) => {
      const liveSet = prev.mainExercises[exIdx]?.sets[setIdx];
      if (!liveSet) return prev;
      const liveNextCompleted = !liveSet.completed;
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
    void updateWorkoutDraft((prev) => ({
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
    }));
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

  const currentMainEx = payload.mainExercises[payload.activeExerciseIdx];
  const currentStretch = payload.stretchItems[payload.activeStretchIdx];
  const currentStretchEx = currentStretch
    ? EXERCISE_MAP[currentStretch.exerciseId] ?? customExercises[currentStretch.exerciseId]
    : undefined;
  const currentStretchEnName = resolveExerciseEnName(currentStretchEx);
  const currentStretchCompletedSets = currentStretch
    ? getFlowStepCompletedSets(currentStretch)
    : 0;
  const currentStretchStepKey = currentStretch
    ? `${currentStretch.id}-${payload.activeStretchIdx}-${currentStretchCompletedSets}`
    : 'none';
  const stretchNextOutcome = currentStretch
    ? resolveStretchStepOutcome(payload, payload.activeStretchIdx, 'guided')
    : null;
  const stretchNextStepName =
    stretchNextOutcome?.kind === 'next-step'
      ? payload.stretchItems[stretchNextOutcome.nextIdx]?.name
      : undefined;

  const completeStretchStep = async (idx: number, source: CompletionSource) => {
    if (autoFinishingRef.current) return;
    const latestDraft = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    const latestPayload = (latestDraft?.payload as WorkoutDraftPayload | undefined) ?? payload;
    const outcome = resolveStretchStepOutcome(latestPayload, idx, source);

    if (outcome.kind === 'increment-set') {
      void updateWorkoutDraft((p) => ({
        ...p,
        stretchItems: p.stretchItems.map((it, i) =>
          i === idx
            ? { ...it, completedSets: outcome.nextCompletedSets, completed: false }
            : it,
        ),
      }));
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
      setFinishModalOpen(true);
      return;
    }

    autoFinishingRef.current = true;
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
    }
  };

  const activeRestTimer =
    payload.restTimer && payload.restTimer.endTimestamp > Date.now() - 2000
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
          void updateWorkoutDraft((p) => {
            if (!p.restTimer) return p;
            const now = Date.now();
            const currentRemMs = Math.max(0, p.restTimer.endTimestamp - now);
            const nextRemMs =
              deltaSec < 0
                ? Math.max(1000, Math.min(currentRemMs, currentRemMs + deltaSec * 1000))
                : Math.max(3000, currentRemMs + deltaSec * 1000);
            const nextEnd = now + nextRemMs;
            const nextTotal = Math.max(p.restTimer.totalSec, Math.ceil(nextRemMs / 1000));
            return { ...p, restTimer: { ...p.restTimer, endTimestamp: nextEnd, totalSec: nextTotal } };
          })
        }
        onSkipRest={() => void updateWorkoutDraft((p) => ({ ...p, restTimer: undefined }))}
        onRestDone={handleRestDone}
        onPrevExercise={() =>
          void updateWorkoutDraft((p) => ({
            ...p,
            activeExerciseIdx: Math.max(0, p.activeExerciseIdx - 1),
          }))
        }
        onNextExercise={() =>
          void updateWorkoutDraft((p) => ({
            ...p,
            activeExerciseIdx: Math.min(p.mainExercises.length - 1, p.activeExerciseIdx + 1),
          }))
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
    const outcome = resolveWarmupStepOutcome(payload.warmupItems, safeWarmupIdx, 'manual');
    if (outcome.kind === 'increment-set') {
      void updateWorkoutDraft((p) => ({
        ...p,
        warmupItems: p.warmupItems.map((it, i) =>
          i === safeWarmupIdx
            ? {
                ...it,
                completedSets: outcome.nextCompletedSets,
                completed: outcome.nextCompletedSets >= it.sets,
              }
            : it,
        ),
      }));
      return;
    }
    void updateWorkoutDraft((p) => ({
      ...p,
      warmupItems: p.warmupItems.map((it, i) =>
        i === safeWarmupIdx ? { ...it, completed: true, completedSets: it.sets } : it,
      ),
      ...(outcome.kind === 'next-step'
        ? { activeWarmupIdx: outcome.nextIdx }
        : { phase: 'main' as const }),
    }));
  };

  const warmupBottomDock =
    payload.phase === 'warmup' ? (
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={safeWarmupIdx <= 0}
          onClick={() =>
            void updateWorkoutDraft((p) => ({
              ...p,
              activeWarmupIdx: Math.max(0, safeWarmupIdx - 1),
            }))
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
            void updateWorkoutDraft((p) => ({
              ...p,
              activeWarmupIdx: Math.min(p.warmupItems.length - 1, safeWarmupIdx + 1),
            }))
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
            void updateWorkoutDraft((p) => ({
              ...p,
              activeStretchIdx: Math.max(0, p.activeStretchIdx - 1),
            }))
          }
          aria-label="上一项拉伸"
          className="tap-scale inline-flex h-12 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-30"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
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
          className={`tap-scale flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-black ${
            currentStretch.completed
              ? 'border border-[var(--timer)]/40 bg-[var(--timer-soft)] text-[var(--timer)]'
              : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 text-[var(--timer)]" />
          <span>{currentStretch.completed ? '已完成（点击取消）' : '手动标记本项完成'}</span>
        </button>

        <button
          type="button"
          disabled={payload.activeStretchIdx >= payload.stretchItems.length - 1}
          onClick={() =>
            void updateWorkoutDraft((p) => ({
              ...p,
              activeStretchIdx: Math.min(p.stretchItems.length - 1, p.activeStretchIdx + 1),
            }))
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

  const belowHalf = progress.isUnderHalf;
  const scrollResetKey = `${payload.phase}-${
    payload.phase === 'warmup'
      ? (payload.activeWarmupIdx ?? 0)
      : payload.phase === 'main'
        ? payload.activeExerciseIdx
        : payload.activeStretchIdx
  }`;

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
              void updateWorkoutDraft((p) => ({ ...p, activeWarmupIdx: idx }))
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
            onCompleteSet={(idx) =>
              void updateWorkoutDraft((p) => ({
                ...p,
                warmupItems: p.warmupItems.map((it, i) => {
                  if (i !== idx) return it;
                  const nextSets = Math.min(it.sets, (it.completedSets ?? 0) + 1);
                  return {
                    ...it,
                    completedSets: nextSets,
                    completed: nextSets >= it.sets,
                  };
                }),
              }))
            }
            onOpenGuide={(ex) => setGuideModal({ exercise: ex })}
            onFinishWarmup={() => void updateWorkoutDraft((p) => ({ ...p, phase: 'main' }))}
            audio={audio}
            onFlash={triggerFlash}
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
            onSelectExercise={(idx) =>
              void updateWorkoutDraft((p) => ({ ...p, activeExerciseIdx: idx }))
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
          />
        )}

        {payload.phase === 'stretch' && (
          <div className="space-y-2 pb-2">
            {/* 拉伸步骤胶囊 */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {payload.stretchItems.map((item, idx) => {
                const isActive = idx === payload.activeStretchIdx;
                return (
                  <button
                    key={item.id}
                    ref={isActive ? activeStretchPillRef : null}
                    type="button"
                    onClick={() => {
                      void updateWorkoutDraft((p) => ({ ...p, activeStretchIdx: idx }));
                    }}
                    className={`tap-scale inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                      isActive
                        ? 'bg-[var(--timer)] text-[var(--timer-fg)]'
                        : item.completed
                          ? 'bg-[var(--timer-soft)] text-[var(--timer)]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.completed && <Check className="h-3 w-3" />}
                    <span className="max-w-[115px] truncate">{item.name}</span>
                  </button>
                );
              })}
            </div>

            {currentStretch && (
              <div className="space-y-2">
                <div className="surface-card space-y-2 rounded-2xl p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="rounded-md bg-[var(--timer-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--timer)]">
                        拉伸 {payload.activeStretchIdx + 1}/{payload.stretchItems.length}
                      </span>
                      <h2 className="mt-1 truncate text-base font-black">{currentStretch.name}</h2>
                      {currentStretchEnName && (
                        <p className="truncate text-[11px] leading-tight font-medium text-[var(--text-muted)]">
                          {currentStretchEnName}
                        </p>
                      )}
                      <p className="text-xs text-[var(--text-secondary)]">
                        {currentStretch.sets > 1
                          ? `第 ${Math.min(currentStretchCompletedSets + 1, currentStretch.sets)}/${currentStretch.sets} 组 · `
                          : ''}
                        {currentStretch.perSide ? '每侧 ' : ''}
                        {currentStretch.reps && !currentStretch.durationSec
                          ? `${currentStretch.reps} 次`
                          : `${currentStretch.durationSec ?? 35} 秒 · 4-6 慢呼吸放松`}
                      </p>
                    </div>
                    {currentStretchEx && (
                      <button
                        type="button"
                        onClick={() => setGuideModal({ exercise: currentStretchEx })}
                        aria-label="查看完整图解"
                        className="tap-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
                      >
                        <Info className="h-3.5 w-3.5 text-[var(--timer)]" />
                        <span>图解</span>
                      </button>
                    )}
                  </div>

                  {currentStretch.reps && !currentStretch.durationSec ? (
                    <GuidedVisualPacer
                      media={resolveExerciseMedia(currentStretchEx)}
                      name={currentStretch.name}
                      kind={currentStretchEx?.kind}
                      targetTags={currentStretchEx?.targetTags}
                      stepKey={currentStretchStepKey}
                      targetReps={currentStretch.reps}
                      perSide={currentStretch.perSide}
                      alternating={Boolean(currentStretch.alternating)}
                      cadence={getWarmupCadence(currentStretch.exerciseId)}
                      tone="timer"
                      audio={audio}
                      onFlash={triggerFlash}
                      onComplete={() => void completeStretchStep(payload.activeStretchIdx, 'guided')}
                      nextStepName={stretchNextStepName}
                    />
                  ) : (
                    <ExerciseVisual
                      media={resolveExerciseMedia(currentStretchEx)}
                      name={currentStretch.name}
                      kind={currentStretchEx?.kind}
                      targetTags={currentStretchEx?.targetTags}
                      variant="compact"
                      activePhase={stretchVisualPhase}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => setStretchCuesOpen((v) => !v)}
                    className="flex w-full items-center justify-between rounded-xl bg-[var(--bg-page)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]"
                  >
                    <span>动作要点与发力口诀</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${stretchCuesOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {stretchCuesOpen && (
                    <ul className="space-y-1 rounded-xl bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                      {currentStretch.cues.map((cue, idx) => (
                        <li key={idx} className="flex gap-2 leading-relaxed">
                          <span className="font-mono font-bold text-[var(--timer)]">{idx + 1}.</span>
                          <span>{cue}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {!(currentStretch.reps && !currentStretch.durationSec) && (
                  <GuidedTimerCard
                    stepKey={currentStretchStepKey}
                    mode="timed"
                    durationSec={currentStretch.durationSec ?? 35}
                    perSide={currentStretch.perSide}
                    enableBreathGuide
                    tone="timer"
                    audio={audio}
                    onFlash={triggerFlash}
                    onVisualPhaseChange={setStretchVisualPhase}
                    onComplete={() => void completeStretchStep(payload.activeStretchIdx, 'guided')}
                    nextStepName={stretchNextStepName}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </RunnerShell>

      {/* 结束训练弹窗（含放弃草稿二次确认保护） */}
      {finishModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setFinishModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-lg font-black">结束本次训练</h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                主训已完成 <strong className="text-[var(--text-primary)]">{progress.completedSets}/{progress.totalSets}</strong> 组
                （{Math.round(progress.ratio * 100)}%）· 热身 {progress.warmupDone}/{progress.warmupTotal} · 拉伸{' '}
                {progress.stretchDone}/{progress.stretchTotal}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                本次备注（可选）
              </label>
              <textarea
                rows={2}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="例如：状态不错、最后一组力竭、右肩略紧…"
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>

            {payload.isAdHoc && !payload.originalAdvancesQueue && (
              <label className="flex items-center gap-2 rounded-2xl bg-[var(--bg-page)] px-3.5 py-2.5 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={advanceAdHoc}
                  onChange={(e) => setAdvanceAdHoc(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span>从本节继续往后排（推进队列指针）</span>
              </label>
            )}

            {payload.originalAdvancesQueue ? (
              <div className="space-y-2">
                {progress.completedSets < progress.totalSets && (
                  <p className="rounded-2xl bg-[var(--rehab-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--rehab)]">
                    还剩 {progress.totalSets - progress.completedSets} 组未完成，本次保存将原地合并到今日记录，剩余组数稍后仍可继续补练。
                  </p>
                )}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    if (submitting) return;
                    setSubmitting(true);
                    try {
                      await finishWorkout({
                        outcome: 'completed',
                        advancesQueue: true,
                        note: noteInput,
                      });
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="tap-scale min-h-[50px] w-full rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] disabled:opacity-50"
                >
                  {submitting ? '正在保存…' : '保存补练进度（合并到今日记录）'}
                </button>
              </div>
            ) : belowHalf ? (
              <div className="space-y-2">
                <p className="rounded-2xl bg-[var(--rehab-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--rehab)]">
                  本次完成组数不足 50%，可先打卡稍后回家补练，或直接算完成：
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      if (submitting) return;
                      setSubmitting(true);
                      try {
                        await finishWorkout({
                          outcome: 'incomplete',
                          advancesQueue: false,
                          note: noteInput,
                        });
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="tap-scale min-h-[48px] rounded-2xl bg-[var(--accent)] px-3 text-xs font-black text-[var(--accent-fg)] disabled:opacity-50"
                  >
                    先打卡，稍后补练本节
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      if (submitting) return;
                      setSubmitting(true);
                      try {
                        await finishWorkout({
                          outcome: 'completed',
                          advancesQueue: payload.isAdHoc ? advanceAdHoc : true,
                          note: noteInput,
                        });
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="tap-scale min-h-[48px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold disabled:opacity-50"
                  >
                    算完成（推进队列）
                  </button>
                </div>
              </div>
            ) : progress.completedSets < progress.totalSets ? (
              <div className="space-y-2">
                <p className="rounded-2xl bg-[var(--rehab-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--rehab)]">
                  尚余 {progress.totalSets - progress.completedSets} 组未完成，先保存打卡后今天随时可在今日页继续补练并合并记录。
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    if (submitting) return;
                    setSubmitting(true);
                    try {
                      await finishWorkout({
                        outcome: 'completed',
                        advancesQueue: payload.isAdHoc ? advanceAdHoc : true,
                        note: noteInput,
                      });
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="tap-scale min-h-[50px] w-full rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] disabled:opacity-50"
                >
                  {submitting ? '正在保存…' : '保存并完成（剩余稍后仍可补练）'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    if (submitting) return;
                    setSubmitting(true);
                    try {
                      await finishWorkout({
                        outcome: 'incomplete',
                        advancesQueue: false,
                        note: noteInput,
                      });
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="tap-scale min-h-[46px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-bold text-[var(--text-primary)] disabled:opacity-50"
                >
                  先打卡，稍后补练（暂不推队列）
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  if (submitting) return;
                  setSubmitting(true);
                  try {
                    await finishWorkout({
                      outcome: 'completed',
                      advancesQueue: payload.isAdHoc ? advanceAdHoc : true,
                      note: noteInput,
                    });
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="tap-scale min-h-[50px] w-full rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] disabled:opacity-50"
              >
                {submitting
                  ? '正在保存…'
                  : payload.editingLogId
                    ? '保存补练记录并完成'
                    : '保存训练记录并完成'}
              </button>
            )}

            <div className="border-t border-[var(--border-subtle)] pt-3">
              {!confirmDiscard ? (
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(true)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>放弃草稿（不保存）</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFinishModalOpen(false)}
                    className="rounded-xl px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
                  >
                    继续训练
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5">
                  <span className="text-xs font-bold text-[var(--danger)]">
                    确定放弃本次未保存草稿？
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void discardWorkoutDraft()}
                      className="rounded-xl bg-[var(--danger)] px-3 py-1.5 text-xs font-black text-white"
                    >
                      确认放弃
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDiscard(false)}
                      className="rounded-xl bg-[var(--bg-card)] px-3 py-1.5 text-xs font-bold"
                    >
                      取消
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 动作标准示范弹窗 */}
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
