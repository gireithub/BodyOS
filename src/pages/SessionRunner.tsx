import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  FastForward,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { ExerciseGuideModal } from '../components/ExerciseGuideModal';
import { PoseFigure } from '../components/PoseFigure';
import {
  estimateRemainingFlowSec,
  evaluateBreathPhase,
  getFlowStepCompletedSets,
  getWarmupCadence,
} from '../domain/flowGuidance';
import { resolveExerciseMedia, resolveExercisePose } from '../domain/videoLinks';
import { summarizeDraftProgress, WORKOUT_DRAFT_SLOT } from '../domain/workoutDraft';
import { useAudioCues } from '../hooks/useAudioCues';
import { useDriftFreeTimer } from '../hooks/useDriftFreeTimer';
import { useGuidedRepPacer, type PacerSpeed } from '../hooks/useGuidedRepPacer';
import { useTempoMetronome } from '../hooks/useTempoMetronome';
import { useWakeLock } from '../hooks/useWakeLock';
import { navigateTo } from '../router';
import { useAppStore } from '../stores/useAppStore';
import { toLocalDate } from '../sync/clock';
import type {
  DraftMainExercise,
  ExerciseDef,
  ResistanceTier,
  TechniqueKind,
  WorkoutDraftPayload,
} from '../types/models';

const TECHNIQUE_LABEL: Record<TechniqueKind, string> = {
  '1.5-rep': '1.5 次技术',
  'peak-hold-2s': '顶峰停顿 2s',
  'bottom-pause-2s': '底部停顿 2s',
};

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatRepBadge(ex: DraftMainExercise, reps: number): string {
  if (ex.repUnit === 'per-side') return `每侧 ${reps} 次`;
  if (ex.repUnit === 'alternating') {
    const half = Math.floor(reps / 2);
    return `交替共 ${reps} 次（每侧 ${half}）`;
  }
  return `${ex.toFailure ? '≥' : ''}${reps} 次`;
}

export function SessionRunner() {
  const {
    plans,
    state,
    rehabLogs,
    activeSessions,
    soundEnabled,
    setSoundEnabled,
    updateWorkoutDraft,
    discardWorkoutDraft,
    finishWorkout,
  } = useAppStore();

  const draftRow = activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
  const payload = draftRow?.payload as WorkoutDraftPayload | undefined;

  const wakeLock = useWakeLock(Boolean(payload));
  const audio = useAudioCues(soundEnabled);

  const [flashActive, setFlashActive] = useState(false);
  const triggerFlash = useCallback(() => {
    setFlashActive(true);
    window.setTimeout(() => setFlashActive(false), 650);
  }, []);

  const [showCues, setShowCues] = useState(false);
  const [guideModal, setGuideModal] = useState<{
    exercise: ExerciseDef;
    tier?: ResistanceTier;
    tempo?: string;
    technique?: TechniqueKind;
    displayName?: string;
    cues?: [string, string, string];
  } | null>(null);
  const [metronomeOn, setMetronomeOn] = useState(
    Boolean(state?.syncedPrefs.metronomeDefault),
  );
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [adHocAdvance, setAdHocAdvance] = useState(false);
  const [finishNote, setFinishNote] = useState(payload?.note ?? '');

  // 热身下一项 3 秒缓冲
  const [warmupBufferEndTs, setWarmupBufferEndTs] = useState<number | null>(null);

  // 拉伸计时器本地运行态（含 3-2-1 预备、暂停继续、5s 换边缓冲、4-6 呼吸引导）
  const [stretchSide, setStretchSide] = useState<1 | 2>(1);
  const [stretchPrepLeft, setStretchPrepLeft] = useState<number | null>(null);
  const [stretchEndTs, setStretchEndTs] = useState<number | null>(null);
  const [stretchSideTotalSec, setStretchSideTotalSec] = useState<number>(30);
  const [stretchPausedSec, setStretchPausedSec] = useState<number | null>(null);
  const [stretchSwitchEndTs, setStretchSwitchEndTs] = useState<number | null>(null);
  const [bufferEndTs, setBufferEndTs] = useState<number | null>(null);
  const [breathGuideOn, setBreathGuideOn] = useState(true);
  const lastBreathPhaseRef = useRef<'inhale' | 'exhale' | null>(null);

  const resetStretchTimers = useCallback(() => {
    setStretchPrepLeft(null);
    setStretchEndTs(null);
    setStretchPausedSec(null);
    setStretchSwitchEndTs(null);
    setBufferEndTs(null);
    lastBreathPhaseRef.current = null;
  }, []);

  // 组间倒计时（持久化在 draft.restTimer.endTimestamp）
  const restEndTs = payload?.restTimer?.endTimestamp ?? null;
  const handleRestComplete = useCallback(() => {
    audio.playRestDone();
    triggerFlash();
    void updateWorkoutDraft((prev) => ({ ...prev, restTimer: undefined }));
  }, [audio, triggerFlash, updateWorkoutDraft]);

  const restTimer = useDriftFreeTimer(restEndTs, handleRestComplete);

  // 当前可见热身列表与聚焦动作
  const visibleWarmup = useMemo(() => {
    if (!payload) return [];
    return payload.anklePreSkipped
      ? payload.warmupItems.filter((i) => !i.isPrepended)
      : payload.warmupItems;
  }, [payload]);

  const activeWarmupIdx = Math.min(
    Math.max(0, payload?.activeWarmupIdx ?? 0),
    Math.max(0, visibleWarmup.length - 1),
  );
  const currentWarmup = visibleWarmup[activeWarmupIdx];
  const currentWarmupCadence = useMemo(
    () => getWarmupCadence(currentWarmup?.exerciseId ?? ''),
    [currentWarmup?.exerciseId],
  );

  const markWarmupSetDone = useCallback(
    (stepId: string, autoAdvance: boolean) => {
      if (!payload) return;
      const targetStep = visibleWarmup.find((s) => s.id === stepId);
      if (!targetStep) return;
      const prevSets = getFlowStepCompletedSets(targetStep);
      const nextSets = Math.min(targetStep.sets, prevSets + 1);
      const nowCompleted = nextSets >= targetStep.sets;

      void updateWorkoutDraft((prev) => ({
        ...prev,
        warmupItems: prev.warmupItems.map((it) =>
          it.id === stepId ? { ...it, completedSets: nextSets, completed: nowCompleted } : it,
        ),
      }));

      if (autoAdvance && nowCompleted) {
        triggerFlash();
        if (activeWarmupIdx + 1 < visibleWarmup.length) {
          setWarmupBufferEndTs(Date.now() + 3000);
        }
      }
    },
    [activeWarmupIdx, payload, triggerFlash, updateWorkoutDraft, visibleWarmup],
  );

  const warmupPacer = useGuidedRepPacer({
    stepKey: `${payload?.phase ?? 'none'}-${currentWarmup?.id ?? 'none'}`,
    targetReps: currentWarmup?.reps ?? 10,
    perSide: Boolean(currentWarmup?.perSide),
    cadence: currentWarmupCadence,
    onSetComplete: () => {
      if (currentWarmup) {
        markWarmupSetDone(currentWarmup.id, true);
      }
    },
    playPrepBeat: audio.playPrepBeat,
    playMetronomePhase: audio.playMetronomePhase,
    playSwitchSide: audio.playSwitchSide,
    playRestDone: audio.playRestDone,
    playRepTick: audio.playRepTick,
  });

  const handleWarmupBufferComplete = useCallback(() => {
    setWarmupBufferEndTs(null);
    if (!payload) return;
    const nextIdx = activeWarmupIdx + 1;
    if (nextIdx < visibleWarmup.length) {
      void updateWorkoutDraft((prev) => ({ ...prev, activeWarmupIdx: nextIdx }));
    }
  }, [activeWarmupIdx, payload, updateWorkoutDraft, visibleWarmup.length]);

  const warmupBufferTimer = useDriftFreeTimer(warmupBufferEndTs, handleWarmupBufferComplete);

  // 拉伸倒计时
  const currentStretch = payload?.stretchItems[payload.activeStretchIdx];

  const beginStretchCountdown = useCallback(
    (durationSec: number) => {
      setStretchPrepLeft(null);
      setStretchSwitchEndTs(null);
      setStretchPausedSec(null);
      setStretchSideTotalSec(durationSec);
      lastBreathPhaseRef.current = null;
      setStretchEndTs(Date.now() + durationSec * 1000);
    },
    [],
  );

  // 拉伸 3-2-1 摆姿预备倒计时
  useEffect(() => {
    if (stretchPrepLeft === null || !currentStretch) return;
    if (stretchPrepLeft <= 0) {
      beginStretchCountdown(currentStretch.durationSec ?? 30);
      return;
    }
    const t = window.setTimeout(() => {
      const next = stretchPrepLeft - 1;
      if (next > 0) {
        audio.playPrepBeat(next);
        setStretchPrepLeft(next);
      } else {
        audio.playMetronomePhase('concentric');
        beginStretchCountdown(currentStretch.durationSec ?? 30);
      }
    }, 1000);
    return () => window.clearTimeout(t);
  }, [stretchPrepLeft, currentStretch, audio, beginStretchCountdown]);

  const handleStretchComplete = useCallback(() => {
    if (!payload || !currentStretch) return;
    if (currentStretch.perSide && stretchSide === 1) {
      audio.playSwitchSide();
      triggerFlash();
      setStretchEndTs(null);
      setStretchSide(2);
      setStretchSwitchEndTs(Date.now() + 5000);
      return;
    }

    audio.playRestDone();
    triggerFlash();
    setStretchEndTs(null);
    setStretchSide(1);
    lastBreathPhaseRef.current = null;

    const idx = payload.activeStretchIdx;
    void updateWorkoutDraft((prev) => ({
      ...prev,
      stretchItems: prev.stretchItems.map((it, i) =>
        i === idx ? { ...it, completed: true, completedSets: it.sets } : it,
      ),
    }));

    if (idx + 1 < payload.stretchItems.length) {
      setBufferEndTs(Date.now() + 3000);
    }
  }, [audio, currentStretch, payload, stretchSide, triggerFlash, updateWorkoutDraft]);

  const stretchTimer = useDriftFreeTimer(stretchEndTs, handleStretchComplete);

  // 单侧拉伸 5 秒换边缓冲到期后自动开跑第 2 侧
  const handleStretchSwitchComplete = useCallback(() => {
    if (!currentStretch) return;
    audio.playMetronomePhase('concentric');
    beginStretchCountdown(currentStretch.durationSec ?? 30);
  }, [audio, beginStretchCountdown, currentStretch]);

  const stretchSwitchTimer = useDriftFreeTimer(stretchSwitchEndTs, handleStretchSwitchComplete);

  const handleBufferComplete = useCallback(() => {
    setBufferEndTs(null);
    if (!payload) return;
    const nextIdx = payload.activeStretchIdx + 1;
    if (nextIdx < payload.stretchItems.length) {
      const nextItem = payload.stretchItems[nextIdx];
      void updateWorkoutDraft((prev) => ({ ...prev, activeStretchIdx: nextIdx }));
      setStretchSide(1);
      beginStretchCountdown(nextItem.durationSec ?? 30);
    }
  }, [beginStretchCountdown, payload, updateWorkoutDraft]);

  const bufferTimer = useDriftFreeTimer(bufferEndTs, handleBufferComplete);

  // 拉伸 4-6 呼吸引导相位与轻柔提示音
  const stretchElapsedSec = stretchTimer.running
    ? Math.max(0, stretchSideTotalSec - stretchTimer.remainingSec)
    : 0;
  const stretchBreath = stretchTimer.running ? evaluateBreathPhase(stretchElapsedSec, 4, 6) : null;

  useEffect(() => {
    if (!stretchTimer.running || !stretchBreath || !breathGuideOn) {
      lastBreathPhaseRef.current = null;
      return;
    }
    if (lastBreathPhaseRef.current !== stretchBreath.phase) {
      lastBreathPhaseRef.current = stretchBreath.phase;
      audio.playBreathCue(stretchBreath.phase);
    }
  }, [stretchTimer.running, stretchBreath?.phase, breathGuideOn, audio]);

  // 节拍器（仅在主训阶段激活）
  const activeExercise = payload?.mainExercises[payload.activeExerciseIdx];
  const activeTempo =
    activeExercise?.sets.find((s) => !s.completed)?.tempo ??
    activeExercise?.sets[0]?.tempo ??
    '2-0-1';

  const metronome = useTempoMetronome({
    enabled: Boolean(payload && payload.phase === 'main' && metronomeOn && activeExercise),
    tempo: activeTempo,
    tempoStart: activeExercise?.tempoStart ?? 'eccentric',
    playPrepBeat: audio.playPrepBeat,
    playMetronomePhase: audio.playMetronomePhase,
  });

  // 切阶段/切动作时自动停止跟练器与拉伸计时，防串音
  useEffect(() => {
    setShowCues(false);
  }, [payload?.activeExerciseIdx, payload?.phase]);

  useEffect(() => {
    if (payload?.phase !== 'warmup') {
      warmupPacer.stop();
      setWarmupBufferEndTs(null);
    }
    if (payload?.phase !== 'stretch') {
      resetStretchTimers();
      setStretchSide(1);
    }
  }, [payload?.phase, resetStretchTimers, warmupPacer.stop]);

  if (!payload || !state) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-[var(--text-secondary)]">当前没有进行中的训练草稿。</p>
        <button
          type="button"
          onClick={() => navigateTo('today')}
          className="rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--accent-fg)]"
        >
          返回今日
        </button>
      </div>
    );
  }

  const today = toLocalDate();
  const ankleDoneToday = Boolean(
    payload.prependSkippableIfRehabDoneId &&
      rehabLogs.some(
        (l) =>
          !l.deletedAt &&
          l.moduleId === payload.prependSkippableIfRehabDoneId &&
          l.date === today,
      ),
  );
  const hasPrependedWarmup = payload.warmupItems.some((i) => i.isPrepended);
  const warmupRemainingMin = Math.max(
    1,
    Math.ceil(estimateRemainingFlowSec(visibleWarmup) / 60),
  );
  const stretchRemainingMin = Math.max(
    1,
    Math.ceil(estimateRemainingFlowSec(payload.stretchItems) / 60),
  );

  const progress = summarizeDraftProgress(payload);
  const stepsKg = [...state.equipment.dumbbellStepsKg].sort((a, b) => a - b);

  const stepWeight = (current: number | undefined, dir: -1 | 1): number | undefined => {
    if (current === undefined || stepsKg.length === 0) return current;
    const idx = stepsKg.findIndex((s) => s >= current);
    if (idx === -1) return stepsKg[stepsKg.length - 1];
    const nextIdx = Math.min(stepsKg.length - 1, Math.max(0, idx + dir));
    return stepsKg[nextIdx];
  };

  const handleToggleSet = (exIdx: number, setIdx: number) => {
    audio.unlock();
    const targetSet = payload.mainExercises[exIdx]?.sets[setIdx];
    if (!targetSet) return;
    const becomingCompleted = !targetSet.completed;
    if (becomingCompleted) {
      audio.playCheck();
    }

    void updateWorkoutDraft((prev) => {
      const nextExercises = prev.mainExercises.map((ex, ei) => {
        if (ei !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, si) =>
            si === setIdx ? { ...s, completed: becomingCompleted } : s,
          ),
        };
      });
      return {
        ...prev,
        mainExercises: nextExercises,
        restTimer:
          becomingCompleted && targetSet.restSec > 0
            ? {
                endTimestamp: Date.now() + targetSet.restSec * 1000,
                totalSec: targetSet.restSec,
                label: `${prev.mainExercises[exIdx].displayName} · 第 ${setIdx + 1} 组休`,
              }
            : prev.restTimer,
      };
    });
  };

  const handleAdjustSet = (
    exIdx: number,
    setIdx: number,
    field: 'actualReps' | 'actualWeightKg',
    delta: -1 | 1,
  ) => {
    void updateWorkoutDraft((prev) => ({
      ...prev,
      mainExercises: prev.mainExercises.map((ex, ei) => {
        if (ei !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, si) => {
            if (si !== setIdx) return s;
            if (field === 'actualReps') {
              return { ...s, actualReps: Math.max(0, s.actualReps + delta) };
            }
            return { ...s, actualWeightKg: stepWeight(s.actualWeightKg, delta) };
          }),
        };
      }),
    }));
  };

  const adjustRestTimer = (deltaSec: number) => {
    if (!payload.restTimer) return;
    const nextEnd = Math.max(Date.now() + 1000, payload.restTimer.endTimestamp + deltaSec * 1000);
    const nextTotal = Math.max(15, payload.restTimer.totalSec + deltaSec);
    void updateWorkoutDraft((prev) => ({
      ...prev,
      restTimer: prev.restTimer
        ? { ...prev.restTimer, endTimestamp: nextEnd, totalSec: nextTotal }
        : undefined,
    }));
  };

  const skipRestTimer = () => {
    void updateWorkoutDraft((prev) => ({ ...prev, restTimer: undefined }));
  };

  const openFinishModal = () => {
    setFinishNote(payload.note);
    setConfirmDiscard(false);
    setAdHocAdvance(false);
    setFinishModalOpen(true);
  };

  return (
    <div className="relative flex h-full flex-col bg-[var(--bg-page)]">
      {/* iOS 静音键视觉闪烁提醒 */}
      {flashActive && (
        <div className="pointer-events-none fixed inset-0 z-50 border-4 border-[var(--accent)] bg-[var(--accent)]/20 transition-opacity" />
      )}

      {/* 顶部栏 + 三段式流水线 */}
      <header className="pt-safe-header shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 pb-2.5">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateTo('today')}
            className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>暂离</span>
          </button>

          <div className="min-w-0 flex-1 text-center">
            <div className="truncate text-sm font-bold">
              W{payload.session.week} · {payload.session.day} {payload.sessionName}
            </div>
            <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span>
                主训 {progress.completedSets}/{progress.totalSets} 组
              </span>
              {wakeLock.active && (
                <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                  常亮
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                audio.unlock();
                void setSoundEnabled(!soundEnabled);
              }}
              aria-label="切换提示音"
              className="rounded-xl p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={openFinishModal}
              className="rounded-xl bg-[var(--bg-card-elevated)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)]"
            >
              结束
            </button>
          </div>
        </div>

        <div className="mx-auto mt-2 grid max-w-2xl grid-cols-3 gap-1.5">
          {(
            [
              { id: 'warmup', label: '1. 动态热身' },
              { id: 'main', label: '2. 主训打卡' },
              { id: 'stretch', label: '3. 静态拉伸' },
            ] as const
          ).map((tab) => {
            const active = payload.phase === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  audio.unlock();
                  void updateWorkoutDraft((prev) => ({ ...prev, phase: tab.id }));
                }}
                className={`rounded-xl py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* 主体滚动区 */}
      <div className="pb-safe-scroll-lg flex-1 overflow-y-auto overscroll-y-contain px-4 pt-4">
        <div className="mx-auto max-w-2xl">
          {/* ─── 阶段 1：动态热身（跟练节拍计次 + 快捷清单） ─── */}
          {payload.phase === 'warmup' && (
            <div className="space-y-4">
              {ankleDoneToday && hasPrependedWarmup && !payload.anklePreSkipped && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 p-3 text-xs">
                  <span className="font-medium text-[var(--accent)]">
                    今日已完成脚踝康复，可跳过开头的 2 分钟脚踝前置激活
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      warmupPacer.stop();
                      setWarmupBufferEndTs(null);
                      void updateWorkoutDraft((prev) => ({
                        ...prev,
                        anklePreSkipped: true,
                        activeWarmupIdx: 0,
                      }));
                    }}
                    className="shrink-0 rounded-xl bg-[var(--accent)] px-3 py-1.5 font-bold text-[var(--accent-fg)]"
                  >
                    一键跳过
                  </button>
                </div>
              )}

              {/* 顶部热身动作切换胶囊 */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {visibleWarmup.map((step, idx) => {
                  const doneSets = getFlowStepCompletedSets(step);
                  const selected = idx === activeWarmupIdx;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        warmupPacer.stop();
                        setWarmupBufferEndTs(null);
                        void updateWorkoutDraft((prev) => ({ ...prev, activeWarmupIdx: idx }));
                      }}
                      className={`shrink-0 rounded-xl border px-3 py-2 text-left text-xs font-medium ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="font-bold">{step.name}</div>
                      <div className="text-[10px]">
                        {doneSets}/{step.sets} 组 {step.completed ? '✓' : ''}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 当前热身聚焦跟练卡片 */}
              {currentWarmup &&
                (() => {
                  const wuEx =
                    EXERCISE_MAP[currentWarmup.exerciseId] ??
                    plans?.customExercises[currentWarmup.exerciseId];
                  const doneSets = getFlowStepCompletedSets(currentWarmup);
                  const targetReps = currentWarmup.reps ?? 10;
                  const repPct = Math.min(100, Math.round((warmupPacer.currentRep / targetReps) * 100));

                  return (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                            <span>
                              热身 {activeWarmupIdx + 1} / {visibleWarmup.length}
                            </span>
                            <span>·</span>
                            <span>
                              {doneSets}/{currentWarmup.sets} 组
                            </span>
                            <span>·</span>
                            <span>余约 {warmupRemainingMin} 分钟</span>
                            {currentWarmup.isPrepended && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                脚踝前置
                              </span>
                            )}
                          </div>
                          <h2 className="mt-1 text-xl font-extrabold">{currentWarmup.name}</h2>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            目标：{currentWarmup.sets} 组 ×{' '}
                            {currentWarmup.reps
                              ? `${currentWarmup.perSide ? '每侧 ' : ''}${currentWarmup.reps} 次`
                              : `${currentWarmup.durationSec ?? 30}s`}
                            {currentWarmup.warmupWeightKg !== undefined
                              ? ` · 约 50% 热身重 → ${currentWarmup.warmupWeightKg} kg`
                              : ''}
                          </p>
                        </div>

                        {/* 速度三档切换 */}
                        <div className="inline-flex shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-[11px]">
                          {(
                            [
                              { v: 0.75 as PacerSpeed, label: '偏慢' },
                              { v: 1 as PacerSpeed, label: '标准' },
                              { v: 1.25 as PacerSpeed, label: '偏快' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.v}
                              type="button"
                              onClick={() => warmupPacer.setSpeed(opt.v)}
                              className={`rounded-lg px-2 py-1 font-bold ${
                                warmupPacer.speed === opt.v
                                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-3">
                        <PoseFigure
                          pose={resolveExercisePose(wuEx)}
                          media={resolveExerciseMedia(wuEx)}
                          targetTags={wuEx?.targetTags}
                          size="compact"
                          tempo={currentWarmupCadence.tempo}
                          tempoStart={currentWarmupCadence.tempoStart}
                          onExpand={
                            wuEx
                              ? () =>
                                  setGuideModal({
                                    exercise: wuEx,
                                    tempo: currentWarmupCadence.tempo,
                                    displayName: currentWarmup.name,
                                    cues: currentWarmup.cues,
                                  })
                              : undefined
                          }
                        />
                      </div>

                      {/* 实时节拍计次仪表盘 */}
                      <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-center">
                        {warmupBufferTimer.running ? (
                          <div className="space-y-1">
                            <div className="text-xs font-bold text-[var(--accent)]">本项已完成 ✓</div>
                            <div className="font-mono text-3xl font-black text-[var(--accent)]">
                              {warmupBufferTimer.remainingSec}s 后进入下一项
                            </div>
                          </div>
                        ) : warmupPacer.status === 'prep' ? (
                          <div className="space-y-2">
                            <div className="text-xs font-bold text-[var(--text-secondary)]">
                              摆好起始姿势，准备跟练
                            </div>
                            <div className="font-mono text-4xl font-black text-[var(--accent)]">
                              预备 {warmupPacer.prepSecLeft}
                            </div>
                            <button
                              type="button"
                              onClick={warmupPacer.skipPrep}
                              className="rounded-lg bg-[var(--bg-card-elevated)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]"
                            >
                              跳过预备
                            </button>
                          </div>
                        ) : warmupPacer.status === 'switch-side' ? (
                          <div className="space-y-2">
                            <div className="text-xs font-bold text-amber-300">
                              第 1 侧完成！换另一侧摆好姿势
                            </div>
                            <div className="font-mono text-4xl font-black text-amber-300">
                              换边 {warmupPacer.switchSecLeft}s
                            </div>
                            <button
                              type="button"
                              onClick={warmupPacer.skipPrep}
                              className="rounded-lg bg-[var(--bg-card-elevated)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]"
                            >
                              立刻开始第 2 侧
                            </button>
                          </div>
                        ) : warmupPacer.status === 'running' || warmupPacer.status === 'paused' ? (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                              <span>
                                {currentWarmup.perSide
                                  ? `第 ${warmupPacer.side}/2 侧`
                                  : `节拍 ${currentWarmupCadence.tempo}`}
                              </span>
                              <span className="font-mono font-bold text-[var(--accent)]">
                                {warmupPacer.currentRep} / {targetReps} 次
                              </span>
                            </div>
                            <div className="flex items-baseline justify-center gap-2">
                              <span className="text-2xl font-black text-[var(--accent)]">
                                {warmupPacer.status === 'paused'
                                  ? '已暂停'
                                  : warmupPacer.phaseLabel}
                              </span>
                              {warmupPacer.status === 'running' && (
                                <span className="font-mono text-3xl font-black text-[var(--text-primary)]">
                                  {warmupPacer.phaseSecLeft}s
                                </span>
                              )}
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-card-elevated)]">
                              <div
                                className="h-full bg-[var(--accent)] transition-all duration-300"
                                style={{ width: `${repPct}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                            <span>
                              默认节奏 <strong className="font-mono text-[var(--text-primary)]">{currentWarmupCadence.tempo}</strong> · 自动节拍计次
                            </span>
                            <span className="text-[var(--accent)]">
                              {currentWarmup.perSide ? '含 4s 自动换边' : '3s 预备音'}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* 热身跟练主控区 */}
                      <div className="mt-3 flex gap-2">
                        {warmupPacer.status === 'idle' ? (
                          <button
                            type="button"
                            onClick={() => {
                              audio.unlock();
                              setWarmupBufferEndTs(null);
                              warmupPacer.start();
                            }}
                            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3.5 text-sm font-extrabold text-[var(--accent-fg)]"
                          >
                            <Play className="h-4 w-4" />
                            <span>开始节拍跟练</span>
                          </button>
                        ) : warmupPacer.status === 'paused' ? (
                          <button
                            type="button"
                            onClick={() => {
                              audio.unlock();
                              warmupPacer.resume();
                            }}
                            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3.5 text-sm font-extrabold text-[var(--accent-fg)]"
                          >
                            <Play className="h-4 w-4" />
                            <span>继续跟练</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={
                              warmupPacer.status === 'running'
                                ? warmupPacer.pause
                                : warmupPacer.stop
                            }
                            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--bg-card-elevated)] py-3.5 text-sm font-bold"
                          >
                            <Pause className="h-4 w-4" />
                            <span>{warmupPacer.status === 'running' ? '暂停' : '取消'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            audio.unlock();
                            audio.playCheck();
                            warmupPacer.stop();
                            setWarmupBufferEndTs(null);
                            markWarmupSetDone(currentWarmup.id, true);
                          }}
                          aria-label="直接打勾完成 1 组"
                          className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] text-[var(--accent)]"
                        >
                          <Check className="h-6 w-6" strokeWidth={2.8} />
                        </button>

                        {activeWarmupIdx + 1 < visibleWarmup.length && (
                          <button
                            type="button"
                            onClick={() => {
                              warmupPacer.stop();
                              setWarmupBufferEndTs(null);
                              void updateWorkoutDraft((prev) => ({
                                ...prev,
                                activeWarmupIdx: activeWarmupIdx + 1,
                              }));
                            }}
                            aria-label="下一项热身"
                            className="flex items-center justify-center gap-1 rounded-2xl border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-secondary)]"
                          >
                            <SkipForward className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <ul className="mt-3 space-y-1 rounded-xl bg-[var(--bg-page)] p-3 text-xs text-[var(--text-secondary)]">
                        {currentWarmup.cues.map((cue, idx) => (
                          <li key={idx}>
                            {idx + 1}. {cue}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}

              {/* 下方快捷热身清单（熟手可一键勾掉或点行切换） */}
              <div className="space-y-2">
                {visibleWarmup.map((step, idx) => {
                  const exDef = EXERCISE_MAP[step.exerciseId] ?? plans?.customExercises[step.exerciseId];
                  const selected = idx === activeWarmupIdx;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center justify-between gap-2.5 rounded-2xl border p-2.5 transition-colors ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                          : step.completed
                            ? 'border-[var(--accent)]/35 bg-[var(--bg-card)]/70'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          warmupPacer.stop();
                          setWarmupBufferEndTs(null);
                          void updateWorkoutDraft((prev) => ({ ...prev, activeWarmupIdx: idx }));
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <PoseFigure
                          pose={resolveExercisePose(exDef)}
                          media={resolveExerciseMedia(exDef)}
                          targetTags={exDef?.targetTags}
                          size="thumb"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold">{step.name}</div>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {step.sets > 1 ? `${step.sets}×` : ''}
                            {step.reps
                              ? `${step.perSide ? '每侧 ' : ''}${step.reps} 次`
                              : `${step.durationSec ?? 30}s`}
                            {step.warmupWeightKg !== undefined ? ` · ${step.warmupWeightKg} kg` : ''}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          audio.unlock();
                          if (!step.completed) audio.playCheck();
                          void updateWorkoutDraft((prev) => ({
                            ...prev,
                            warmupItems: prev.warmupItems.map((it) =>
                              it.id === step.id
                                ? {
                                    ...it,
                                    completed: !it.completed,
                                    completedSets: !it.completed ? it.sets : 0,
                                  }
                                : it,
                            ),
                          }));
                        }}
                        aria-label={`标记 ${step.name}`}
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                          step.completed
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Check className="h-5 w-5" strokeWidth={2.8} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  audio.unlock();
                  warmupPacer.stop();
                  setWarmupBufferEndTs(null);
                  void updateWorkoutDraft((prev) => ({ ...prev, phase: 'main' }));
                }}
                className="mt-2 w-full rounded-2xl bg-[var(--accent)] py-4 text-base font-extrabold text-[var(--accent-fg)]"
              >
                进入主训打卡 →
              </button>
            </div>
          )}

          {/* ─── 阶段 2：主训打卡 ─── */}
          {payload.phase === 'main' && activeExercise && (
            <div className="space-y-4">
              {/* 动作切换胶囊 */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {payload.mainExercises.map((ex, idx) => {
                  const done = ex.sets.filter((s) => s.completed).length;
                  const allDone = done === ex.sets.length;
                  const selected = idx === payload.activeExerciseIdx;
                  return (
                    <button
                      key={`${ex.exerciseId}-${idx}`}
                      type="button"
                      onClick={() =>
                        void updateWorkoutDraft((prev) => ({
                          ...prev,
                          activeExerciseIdx: idx,
                        }))
                      }
                      className={`shrink-0 rounded-xl border px-3 py-2 text-left text-xs font-medium ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                          : allDone
                            ? 'border-[var(--accent)]/30 bg-[var(--bg-card)] text-[var(--text-secondary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="font-bold">{ex.displayName}</div>
                      <div className="text-[10px]">
                        {done}/{ex.sets.length} 组 {allDone ? '✓' : ''}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 当前动作头卡片 */}
              {(() => {
                const activeExDef =
                  EXERCISE_MAP[activeExercise.exerciseId] ??
                  plans?.customExercises[activeExercise.exerciseId];
                const activePose = resolveExercisePose(activeExDef, activeExercise.tier);
                const activeMedia = resolveExerciseMedia(activeExDef, activeExercise.tier);
                const openMainGuide = activeExDef
                  ? () =>
                      setGuideModal({
                        exercise: activeExDef,
                        tier: activeExercise.tier,
                        tempo: activeTempo,
                        technique: activeExercise.technique,
                        displayName: activeExercise.displayName,
                        cues: activeExercise.cues,
                      })
                  : undefined;

                return (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <PoseFigure
                        pose={activePose}
                        media={activeMedia}
                        targetTags={activeExercise.targetTags}
                        size="thumb"
                        tempo={activeTempo}
                        tempoStart={activeExercise.tempoStart}
                        technique={activeExercise.technique}
                        onExpand={openMainGuide}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="text-lg font-extrabold leading-tight">
                            {activeExercise.displayName}
                          </h2>
                          <span className="rounded-lg bg-[var(--bg-card-elevated)] px-2 py-0.5 text-xs font-bold text-[var(--accent)]">
                            L{activeExercise.tier}
                          </span>
                          {activeExercise.technique && (
                            <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-300">
                              {TECHNIQUE_LABEL[activeExercise.technique]}
                            </span>
                          )}
                          {activeExercise.deload && (
                            <span className="rounded-lg bg-sky-500/15 px-2 py-0.5 text-xs font-bold text-sky-300">
                              减载
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {activeExercise.targetTags.join(' · ')} · 节奏 {activeTempo}（
                          {activeExercise.tempoStart === 'concentric' ? '先发力拉起' : '先慢离心下放'}）
                        </p>
                      </div>

                      {/* 节拍器开关 */}
                      <button
                        type="button"
                        onClick={() => {
                          audio.unlock();
                          setMetronomeOn((v) => !v);
                        }}
                        className={`flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold ${
                          metronomeOn
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Activity className="h-4 w-4" />
                        <span>{metronome.active ? metronome.label : '节拍器'}</span>
                      </button>
                    </div>

                    {/* 可折叠动作示范与发力口诀 */}
                    <button
                      type="button"
                      onClick={() => setShowCues((v) => !v)}
                      className="mt-3 flex w-full items-center justify-between rounded-xl bg-[var(--bg-card-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]"
                    >
                      <span>动作示范与发力口诀（3 条）</span>
                      {showCues ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    {showCues && (
                      <div className="mt-2.5 space-y-2.5">
                        <PoseFigure
                          pose={activePose}
                          media={activeMedia}
                          targetTags={activeExercise.targetTags}
                          size="compact"
                          tempo={activeTempo}
                          tempoStart={activeExercise.tempoStart}
                          technique={activeExercise.technique}
                          interactive
                          onExpand={openMainGuide}
                        />
                        <ul className="space-y-1.5 rounded-xl bg-[var(--bg-page)] p-3 text-xs text-[var(--text-secondary)]">
                          {activeExercise.cues.map((cue, i) => (
                            <li key={i}>
                              {i + 1}. {cue}
                            </li>
                          ))}
                        </ul>
                        {openMainGuide && (
                          <button
                            type="button"
                            onClick={openMainGuide}
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] py-2 text-xs font-bold text-[var(--accent)]"
                          >
                            全屏放大 / 搜真人教学视频
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 组次列表（≥ 64×64px 盲操打勾） */}
              <div className="space-y-2.5">
                {activeExercise.sets.map((setItem, sIdx) => (
                  <div
                    key={sIdx}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                      setItem.completed
                        ? 'border-[var(--accent)]/50 bg-[var(--accent)]/10'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--bg-card-elevated)] text-xs font-bold">
                          {sIdx + 1}
                        </span>
                        <span className="text-sm font-bold">
                          {setItem.actualWeightKg !== undefined
                            ? `${setItem.actualWeightKg} kg × `
                            : ''}
                          {formatRepBadge(activeExercise, setItem.actualReps)}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          休 {setItem.restSec}s
                        </span>
                      </div>

                      {/* 轻量微调器 */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {setItem.actualWeightKg !== undefined && (
                          <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                            <button
                              type="button"
                              onClick={() =>
                                handleAdjustSet(payload.activeExerciseIdx, sIdx, 'actualWeightKg', -1)
                              }
                              className="px-2.5 py-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              aria-label="减轻重量"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[46px] text-center font-mono font-semibold">
                              {setItem.actualWeightKg}kg
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdjustSet(payload.activeExerciseIdx, sIdx, 'actualWeightKg', 1)
                              }
                              className="px-2.5 py-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              aria-label="增加重量"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                          <button
                            type="button"
                            onClick={() =>
                              handleAdjustSet(payload.activeExerciseIdx, sIdx, 'actualReps', -1)
                            }
                            className="px-2.5 py-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            aria-label="减少次数"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[48px] text-center font-mono font-semibold">
                            {setItem.actualReps}次
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleAdjustSet(payload.activeExerciseIdx, sIdx, 'actualReps', 1)
                            }
                            className="px-2.5 py-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            aria-label="增加次数"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleSet(payload.activeExerciseIdx, sIdx)}
                      aria-label={`完成第 ${sIdx + 1} 组`}
                      className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border transition-all active:scale-95 ${
                        setItem.completed
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] text-[var(--text-primary)]'
                      }`}
                    >
                      <Check className="h-8 w-8" strokeWidth={3} />
                    </button>
                  </div>
                ))}
              </div>

              {/* 底部动作切换 / 进入拉伸 */}
              <div className="flex gap-2 pt-2">
                {payload.activeExerciseIdx + 1 < payload.mainExercises.length ? (
                  <button
                    type="button"
                    onClick={() =>
                      void updateWorkoutDraft((prev) => ({
                        ...prev,
                        activeExerciseIdx: prev.activeExerciseIdx + 1,
                      }))
                    }
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-card-elevated)] py-3.5 text-sm font-bold"
                  >
                    <span>下一动作：{payload.mainExercises[payload.activeExerciseIdx + 1].displayName}</span>
                    <FastForward className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      void updateWorkoutDraft((prev) => ({ ...prev, phase: 'stretch' }));
                    }}
                    className="flex-1 rounded-2xl bg-[var(--accent)] py-3.5 text-sm font-extrabold text-[var(--accent-fg)]"
                  >
                    进入静态拉伸 →
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ─── 阶段 3：静态拉伸（摆姿预备 + 4-6 呼吸引导 + 暂停微调 + 换边缓冲） ─── */}
          {payload.phase === 'stretch' && (
            <div className="space-y-4">
              {currentStretch && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 text-center">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                    <span>
                      拉伸 {payload.activeStretchIdx + 1} / {payload.stretchItems.length}
                      {currentStretch.perSide ? ` · 第 ${stretchSide}/2 侧` : ''}
                      {` · 余约 ${stretchRemainingMin} 分钟`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        audio.unlock();
                        setBreathGuideOn((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold ${
                        breathGuideOn
                          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Wind className="h-3.5 w-3.5" />
                      <span>{breathGuideOn ? '4-6 呼吸音开' : '呼吸音关'}</span>
                    </button>
                  </div>

                  <h2 className="mt-1.5 text-xl font-extrabold">{currentStretch.name}</h2>

                  <div className="mt-3">
                    {(() => {
                      const stEx =
                        EXERCISE_MAP[currentStretch.exerciseId] ??
                        plans?.customExercises[currentStretch.exerciseId];
                      return (
                        <PoseFigure
                          pose={resolveExercisePose(stEx)}
                          media={resolveExerciseMedia(stEx)}
                          targetTags={stEx?.targetTags}
                          size="compact"
                          onExpand={
                            stEx
                              ? () =>
                                  setGuideModal({
                                    exercise: stEx,
                                    displayName: currentStretch.name,
                                    cues: currentStretch.cues,
                                  })
                              : undefined
                          }
                        />
                      );
                    })()}
                  </div>

                  {/* 大字状态与倒计时 */}
                  <div className="my-4 space-y-2">
                    <div className="font-mono text-5xl font-black tracking-tight text-[var(--accent)]">
                      {stretchPrepLeft !== null
                        ? `预备 ${stretchPrepLeft}`
                        : stretchSwitchTimer.running
                          ? `换边 ${stretchSwitchTimer.remainingSec}s`
                          : bufferTimer.running
                            ? `下一项 ${bufferTimer.remainingSec}s`
                            : stretchTimer.running
                              ? formatClock(stretchTimer.remainingSec)
                              : stretchPausedSec !== null
                                ? formatClock(stretchPausedSec)
                                : formatClock(currentStretch.durationSec ?? 30)}
                    </div>

                    {stretchPrepLeft !== null && (
                      <div className="flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                        <span>先摆好拉伸姿态，马上开始倒数</span>
                        <button
                          type="button"
                          onClick={() => beginStretchCountdown(currentStretch.durationSec ?? 30)}
                          className="rounded-lg bg-[var(--bg-card-elevated)] px-2.5 py-1 font-bold text-[var(--accent)]"
                        >
                          跳过预备
                        </button>
                      </div>
                    )}

                    {stretchSwitchTimer.running && (
                      <div className="flex items-center justify-center gap-2 text-xs text-amber-300">
                        <span>第 1 侧完成！换另一侧摆好姿势</span>
                        <button
                          type="button"
                          onClick={() => beginStretchCountdown(currentStretch.durationSec ?? 30)}
                          className="rounded-lg bg-[var(--bg-card-elevated)] px-2.5 py-1 font-bold text-[var(--accent)]"
                        >
                          立刻开始
                        </button>
                      </div>
                    )}

                    {/* 4-6 呼吸引导进度条 */}
                    {stretchTimer.running && stretchBreath && (
                      <div className="mx-auto max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-left">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span
                            className={
                              stretchBreath.phase === 'inhale'
                                ? 'text-sky-300'
                                : 'text-[var(--accent)]'
                            }
                          >
                            {stretchBreath.label}
                          </span>
                          <span className="font-mono text-[var(--text-secondary)]">
                            {stretchBreath.secLeft}s
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-card-elevated)]">
                          <div
                            className={`h-full transition-all duration-300 ${
                              stretchBreath.phase === 'inhale' ? 'bg-sky-400' : 'bg-[var(--accent)]'
                            }`}
                            style={{ width: `${Math.round(stretchBreath.progress * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* 运行中或暂停时提供 -10s / +10s / 重置微调 */}
                    {(stretchTimer.running || stretchPausedSec !== null) && (
                      <div className="flex items-center justify-center gap-2 pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            const cur = stretchTimer.running
                              ? stretchTimer.remainingSec
                              : stretchPausedSec ?? 30;
                            const next = Math.max(5, cur - 10);
                            if (stretchTimer.running) {
                              setStretchEndTs(Date.now() + next * 1000);
                            } else {
                              setStretchPausedSec(next);
                            }
                          }}
                          className="rounded-xl bg-[var(--bg-card-elevated)] px-3 py-1.5 font-bold text-[var(--text-secondary)]"
                        >
                          -10s
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const cur = stretchTimer.running
                              ? stretchTimer.remainingSec
                              : stretchPausedSec ?? 30;
                            const next = cur + 10;
                            setStretchSideTotalSec((t) => Math.max(t, next));
                            if (stretchTimer.running) {
                              setStretchEndTs(Date.now() + next * 1000);
                            } else {
                              setStretchPausedSec(next);
                            }
                          }}
                          className="rounded-xl bg-[var(--bg-card-elevated)] px-3 py-1.5 font-bold text-[var(--text-secondary)]"
                        >
                          +10s
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetStretchTimers();
                            setStretchSide(1);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-[var(--text-secondary)]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>重置</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <ul className="mb-5 space-y-1 text-left text-xs text-[var(--text-secondary)]">
                    {currentStretch.cues.map((c, i) => (
                      <li key={i}>
                        {i + 1}. {c}
                      </li>
                    ))}
                  </ul>

                  <div className="flex gap-2">
                    {stretchTimer.running ? (
                      <button
                        type="button"
                        onClick={() => {
                          setStretchPausedSec(Math.max(1, stretchTimer.remainingSec));
                          setStretchEndTs(null);
                        }}
                        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--bg-card-elevated)] py-4 text-base font-bold"
                      >
                        <Pause className="h-5 w-5" />
                        <span>暂停</span>
                      </button>
                    ) : stretchPausedSec !== null ? (
                      <button
                        type="button"
                        onClick={() => {
                          audio.unlock();
                          const rem = stretchPausedSec;
                          setStretchPausedSec(null);
                          setStretchEndTs(Date.now() + rem * 1000);
                        }}
                        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-4 text-base font-extrabold text-[var(--accent-fg)]"
                      >
                        <Play className="h-5 w-5" />
                        <span>继续倒计时</span>
                      </button>
                    ) : stretchPrepLeft !== null || stretchSwitchTimer.running || bufferTimer.running ? (
                      <button
                        type="button"
                        onClick={() => resetStretchTimers()}
                        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--bg-card-elevated)] py-4 text-base font-bold"
                      >
                        <span>取消</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          audio.unlock();
                          setStretchSide(1);
                          audio.playPrepBeat(3);
                          setStretchPrepLeft(3);
                        }}
                        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-4 text-base font-extrabold text-[var(--accent-fg)]"
                      >
                        <Play className="h-5 w-5" />
                        <span>开始跟练倒计时</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        resetStretchTimers();
                        setStretchSide(1);
                        const idx = payload.activeStretchIdx;
                        void updateWorkoutDraft((prev) => ({
                          ...prev,
                          stretchItems: prev.stretchItems.map((it, i) =>
                            i === idx ? { ...it, completed: true, completedSets: it.sets } : it,
                          ),
                          activeStretchIdx: Math.min(
                            prev.stretchItems.length - 1,
                            idx + 1,
                          ),
                        }));
                      }}
                      className="flex items-center justify-center gap-1 rounded-2xl border border-[var(--border-subtle)] px-4 py-4 text-sm font-bold text-[var(--text-secondary)]"
                    >
                      <SkipForward className="h-4 w-4" />
                      <span>下一项</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {payload.stretchItems.map((it, idx) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      resetStretchTimers();
                      setStretchSide(1);
                      void updateWorkoutDraft((prev) => ({ ...prev, activeStretchIdx: idx }));
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs ${
                      idx === payload.activeStretchIdx
                        ? 'border-[var(--accent)] bg-[var(--accent)]/10 font-bold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span>
                      {it.name}（{it.perSide ? '每侧 ' : ''}
                      {it.durationSec ?? 30}s）
                    </span>
                    <span>{it.completed ? '✓' : ''}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={openFinishModal}
                className="w-full rounded-2xl bg-[var(--accent)] py-4 text-base font-extrabold text-[var(--accent-fg)]"
              >
                结束训练并保存
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 底部悬浮组间倒计时条 */}
      {payload.restTimer && restTimer.running && (
        <div className="pb-safe fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--accent)]/40 bg-[var(--bg-card)]/95 px-4 pt-3 backdrop-blur">
          <div className="mx-auto max-w-2xl pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Timer className="h-5 w-5 text-[var(--accent)]" />
                <div>
                  <div className="font-mono text-2xl font-black text-[var(--accent)]">
                    {formatClock(restTimer.remainingSec)}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {payload.restTimer.label}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => adjustRestTimer(-15)}
                  className="rounded-xl bg-[var(--bg-card-elevated)] px-3 py-2 text-xs font-bold"
                >
                  -15s
                </button>
                <button
                  type="button"
                  onClick={() => adjustRestTimer(15)}
                  className="rounded-xl bg-[var(--bg-card-elevated)] px-3 py-2 text-xs font-bold"
                >
                  +15s
                </button>
                <button
                  type="button"
                  onClick={skipRestTimer}
                  className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--accent-fg)]"
                >
                  跳过
                </button>
              </div>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-card-elevated)]">
              <div
                className="h-full bg-[var(--accent)] transition-all duration-200"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(0, (restTimer.remainingSec / payload.restTimer.totalSec) * 100),
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 结束训练弹窗 */}
      {finishModalOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl">
            <h3 className="text-lg font-extrabold">结束本次训练</h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              主训已完成 {progress.completedSets} / {progress.totalSets} 组（
              {Math.round(progress.ratio * 100)}%）
            </p>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                训练备注（可选）
              </label>
              <textarea
                rows={2}
                value={finishNote}
                onChange={(e) => setFinishNote(e.target.value)}
                placeholder="例如：右脚踝无不适，最后一组略力竭"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>

            {payload.isAdHoc ? (
              <div className="mt-4 space-y-3">
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={adHocAdvance}
                    onChange={(e) => setAdHocAdvance(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span>从这节继续往后排（推进主训队列指针）</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    void finishWorkout({
                      outcome: 'completed',
                      advancesQueue: adHocAdvance,
                      note: finishNote,
                    })
                  }
                  className="w-full rounded-xl bg-[var(--accent)] py-3 text-sm font-extrabold text-[var(--accent-fg)]"
                >
                  保存训练记录
                </button>
              </div>
            ) : progress.isUnderHalf ? (
              <div className="mt-4 space-y-2">
                <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                  主训完成组数不足 50%，请选择本次课的处理方式：
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void finishWorkout({
                      outcome: 'completed',
                      advancesQueue: true,
                      note: finishNote,
                    })
                  }
                  className="w-full rounded-xl bg-[var(--accent)] py-3 text-sm font-extrabold text-[var(--accent-fg)]"
                >
                  算完成（推进到下一节）
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void finishWorkout({
                      outcome: 'incomplete',
                      advancesQueue: false,
                      note: finishNote,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] py-3 text-sm font-bold"
                >
                  下次继续本节（记录但不推进）
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void finishWorkout({
                    outcome: 'completed',
                    advancesQueue: true,
                    note: finishNote,
                  })
                }
                className="mt-4 w-full rounded-xl bg-[var(--accent)] py-3 text-sm font-extrabold text-[var(--accent-fg)]"
              >
                确认保存并推进下一节
              </button>
            )}

            <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs">
              {!confirmDiscard ? (
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(true)}
                  className="text-red-400 hover:underline"
                >
                  放弃草稿（不保存）
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void discardWorkoutDraft()}
                  className="rounded-lg bg-red-500/20 px-2.5 py-1 font-bold text-red-300"
                >
                  再次点击确认放弃
                </button>
              )}
              <button
                type="button"
                onClick={() => setFinishModalOpen(false)}
                className="rounded-lg px-3 py-1.5 text-[var(--text-secondary)]"
              >
                继续训练
              </button>
            </div>
          </div>
        </div>
      )}

      <ExerciseGuideModal
        exercise={guideModal?.exercise ?? null}
        tier={guideModal?.tier}
        tempo={guideModal?.tempo}
        technique={guideModal?.technique}
        displayNameOverride={guideModal?.displayName}
        cuesOverride={guideModal?.cues}
        onClose={() => setGuideModal(null)}
      />
    </div>
  );
}
