import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Info } from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { ExerciseVisual } from '../components/ExerciseVisual';
import { LazyExerciseGuideModal as ExerciseGuideModal } from '../components/LazyExerciseGuideModal';
import { GuidedVisualPacer } from '../components/runner/GuidedVisualPacer';
import { GuidedVisualTimer } from '../components/runner/GuidedVisualTimer';
import { ImageRestOverlay } from '../components/runner/ImageRestOverlay';
import { RehabBottomDock } from '../components/runner/RehabBottomDock';
import { RehabFinishModal } from '../components/runner/RehabFinishModal';
import { RunnerShell, useVisualFlash } from '../components/runner/RunnerShell';
import { getDefaultRehabRestSec, getRehabRepGuidance } from '../domain/flowGuidance';
import {
  resolveRehabStepOutcome,
  shouldStartRehabRest,
  type CompletionSource,
} from '../domain/runnerFlow';
import { resolveExerciseEnName, resolveExerciseMedia } from '../domain/videoLinks';
import { useAudioCues } from '../hooks/useAudioCues';
import type { DriftFreeTimerCompleteInfo } from '../hooks/useDriftFreeTimer';
import { useWakeLock } from '../hooks/useWakeLock';
import { navigateTo } from '../router';
import { ACUTE_DRAFT_SLOT, useAppStore } from '../stores/useAppStore';
import type {
  ExerciseDef,
  RehabDraftPayload,
  RestTimerState,
} from '../types/models';

const STALE_REST_OVERDUE_MS = 2000;

export function RehabRunner({ acute = false }: { acute?: boolean }) {
  const plans = useAppStore((s) => s.plans);
  const soundEnabled = useAppStore((s) => s.soundEnabled);
  const voiceCueEnabled = useAppStore((s) => s.voiceCueEnabled);
  const activeRehabSlot = useAppStore((s) => s.activeRehabSlot);
  const draftRow = useAppStore((s) => {
    if (acute) return s.activeSessions.find((d) => d.slot === ACUTE_DRAFT_SLOT);
    if (s.activeRehabSlot) {
      return (
        s.activeSessions.find((d) => d.slot === s.activeRehabSlot) ??
        s.activeSessions.find((d) => d.kind === 'rehab')
      );
    }
    return s.activeSessions.find((d) => d.kind === 'rehab');
  });

  const updateRehabDraft = useAppStore((s) => s.updateRehabDraft);
  const finishRehab = useAppStore((s) => s.finishRehab);
  const discardRehabDraft = useAppStore((s) => s.discardRehabDraft);
  const startAcuteDriving = useAppStore((s) => s.startAcuteDriving);
  const finishAcuteDriving = useAppStore((s) => s.finishAcuteDriving);

  const slot = draftRow?.slot ?? (acute ? ACUTE_DRAFT_SLOT : activeRehabSlot ?? '');
  const payload = draftRow?.payload as RehabDraftPayload | undefined;

  const audio = useAudioCues(soundEnabled, voiceCueEnabled);
  const wakeLock = useWakeLock(Boolean(payload));
  const { flash, triggerFlash } = useVisualFlash();

  const [cuesOpen, setCuesOpen] = useState(false);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [runnerStopSignal, setRunnerStopSignal] = useState(0);
  const finishModalOpenRef = useRef(false);
  finishModalOpenRef.current = finishModalOpen;
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [assessment, setAssessment] = useState<Record<string, boolean | number>>({});
  const [guideExercise, setGuideExercise] = useState<ExerciseDef | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [autoFinishing, setAutoFinishing] = useState(false);
  const recoveredEmptyAcuteRef = useRef(false);
  const autoFinishingRef = useRef(false);
  const exitingAcuteRef = useRef(false);
  const activePillRef = useRef<HTMLButtonElement | null>(null);

  const safeIdx = payload
    ? Math.min(Math.max(0, payload.activeStepIdx), Math.max(0, payload.steps.length - 1))
    : 0;
  const currentStep = payload?.steps[safeIdx];
  const mod = payload && plans ? plans.rehabModules[payload.moduleId] : undefined;
  const stageDef =
    payload &&
    !acute &&
    (payload.mode === 'daily' || payload.mode === 'core_strength') &&
    payload.stage !== undefined
      ? mod?.stages.find((st) => st.stage === payload.stage)
      : undefined;
  const criteria = stageDef?.criteria ?? [];
  const hasCriteria = criteria.length > 0;
  const currentEx =
    currentStep && plans
      ? EXERCISE_MAP[currentStep.exerciseId] ?? plans.customExercises[currentStep.exerciseId]
      : undefined;
  const isTimed = Boolean(currentStep?.durationSec && !currentStep?.reps);
  const isHold = Boolean(currentStep?.holdSecPerRep && currentStep?.reps && !isTimed);
  const isRepOnly = Boolean(currentStep && !isTimed && !isHold && (currentStep.reps ?? 0) > 0);
  const repGuidance =
    isRepOnly && currentStep
      ? getRehabRepGuidance(currentStep.exerciseId, currentEx?.tempoStart)
      : null;
  const currentStepKey = currentStep
    ? `${currentStep.itemId}-${safeIdx}-${currentStep.completedSets}`
    : 'none';

  useEffect(() => {
    if (!acute || !plans || exitingAcuteRef.current) return;
    if (!draftRow) {
      void startAcuteDriving();
      return;
    }
    if (payload && payload.steps.length === 0 && !recoveredEmptyAcuteRef.current) {
      recoveredEmptyAcuteRef.current = true;
      void startAcuteDriving();
    }
  }, [acute, plans, draftRow, payload, startAcuteDriving]);

  useEffect(() => {
    return () => {
      audio.cancelSpeech({ preserveCompletion: true });
    };
  }, [audio]);

  useEffect(() => {
    setCuesOpen(false);
    activePillRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [safeIdx]);

  // 恢复草稿时若组休早已过期（> 2 秒前），静默清理避免恢复页面时突然误响铃闪屏
  useEffect(() => {
    if (slot && payload?.restTimer && payload.restTimer.endTimestamp <= Date.now() - STALE_REST_OVERDUE_MS) {
      void updateRehabDraft(slot, (p) => ({ ...p, restTimer: undefined }));
    }
  }, [slot, payload?.restTimer, updateRehabDraft]);

  const handleRestDone = useCallback(
    (info: DriftFreeTimerCompleteInfo) => {
      if (info.overdueMs <= STALE_REST_OVERDUE_MS) {
        audio.playRestDone();
        triggerFlash('timer');
      }
      if (slot) {
        void updateRehabDraft(slot, (p) => (p.restTimer ? { ...p, restTimer: undefined } : p));
      }
    },
    [audio, slot, triggerFlash, updateRehabDraft],
  );

  const clearRestTimerIfActive = useCallback(() => {
    if (!slot) return;
    const latestDraft = useAppStore.getState().activeSessions.find((d) => d.slot === slot);
    const latestPayload = latestDraft?.payload as RehabDraftPayload | undefined;
    if (!latestPayload?.restTimer) return;
    void updateRehabDraft(slot, (p) => (p.restTimer ? { ...p, restTimer: undefined } : p));
  }, [slot, updateRehabDraft]);

  const handleAdjustRest = useCallback(
    (deltaSec: number) => {
      if (!slot) return;
      void updateRehabDraft(
        slot,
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
      );
    },
    [slot, updateRehabDraft],
  );

  const handleSkipRest = useCallback(() => {
    if (!slot) return;
    void updateRehabDraft(slot, (p) => (p.restTimer ? { ...p, restTimer: undefined } : p));
  }, [slot, updateRehabDraft]);

  const changeSetCount = useCallback(
    async (
      delta: 1 | -1,
      source: CompletionSource = 'manual',
      expected?: { itemId: string; completedSets: number },
    ) => {
      if (!slot || autoFinishingRef.current) return;
      if (source === 'guided' && finishModalOpenRef.current) return;
      const latestDraft = useAppStore.getState().activeSessions.find((d) => d.slot === slot);
      const latestPayload = latestDraft?.payload as RehabDraftPayload | undefined;
      if (!latestPayload) return;
      const idx = Math.min(
        Math.max(0, latestPayload.activeStepIdx),
        Math.max(0, latestPayload.steps.length - 1),
      );
      const step = latestPayload.steps[idx];
      if (!step) return;

      // 校验引导计时/节拍回调的发起步骤与组次，彻底防止同时手动点完成时误递增下一步
      if (source === 'guided' && expected) {
        if (step.itemId !== expected.itemId || step.completedSets !== expected.completedSets) {
          return;
        }
      }

      audio.unlock();
      if (delta > 0 && source === 'manual') {
        audio.playSetComplete();
        triggerFlash('rehab');
      }
      const nextCompleted = Math.min(step.sets, Math.max(0, step.completedSets + delta));

      if (delta < 0) {
        void updateRehabDraft(slot, (p) => ({
          ...p,
          steps: p.steps.map((s, i) => (i === idx ? { ...s, completedSets: nextCompleted } : s)),
          restTimer: undefined,
        }));
        return;
      }

      const outcome = resolveRehabStepOutcome(
        latestPayload.steps,
        idx,
        nextCompleted,
        hasCriteria,
        source,
      );
      const stepRestSec = acute ? 0 : (step.restSec ?? getDefaultRehabRestSec(step.exerciseId));
      const startRest = shouldStartRehabRest(outcome, stepRestSec, acute);

      if (outcome.kind === 'stay') {
        const restTimer: RestTimerState | undefined = startRest
          ? {
              endTimestamp: Date.now() + stepRestSec * 1000,
              totalSec: stepRestSec,
              label: `${step.name} · 组休`,
            }
          : undefined;
        void updateRehabDraft(slot, (p) => ({
          ...p,
          steps: p.steps.map((s, i) => (i === idx ? { ...s, completedSets: nextCompleted } : s)),
          restTimer,
        }));
        return;
      }

      if (outcome.kind === 'next-step') {
        const nextStepName = latestPayload.steps[outcome.nextIdx]?.name ?? '';
        const restTimer: RestTimerState | undefined = startRest
          ? {
              endTimestamp: Date.now() + stepRestSec * 1000,
              totalSec: stepRestSec,
              label: nextStepName ? `下项：${nextStepName} · 组休` : `${step.name} · 组休`,
            }
          : undefined;
        void updateRehabDraft(slot, (p) => ({
          ...p,
          steps: p.steps.map((s, i) => (i === idx ? { ...s, completedSets: nextCompleted } : s)),
          activeStepIdx: outcome.nextIdx,
          restTimer,
        }));
        return;
      }

      if (outcome.kind === 'open-finish-modal') {
        void updateRehabDraft(slot, (p) => ({
          ...p,
          steps: p.steps.map((s, i) => (i === idx ? { ...s, completedSets: nextCompleted } : s)),
          restTimer: undefined,
        }));
        setNoteInput(latestPayload.note);
        setAssessment(latestPayload.initialAssessment ?? {});
        setConfirmDiscard(false);
        setRunnerStopSignal((n) => n + 1);
        setFinishModalOpen(true);
        return;
      }

      autoFinishingRef.current = true;
      setAutoFinishing(true);
      try {
        const updatedSteps = latestPayload.steps.map((s, i) =>
          i === idx ? { ...s, completedSets: nextCompleted } : s,
        );
        await updateRehabDraft(slot, (p) => ({
          ...p,
          steps: p.steps.map((s, i) => (i === idx ? { ...s, completedSets: nextCompleted } : s)),
          restTimer: undefined,
        }));
        if (acute) {
          exitingAcuteRef.current = true;
          const doneIds = updatedSteps.filter((s) => s.completedSets > 0).map((s) => s.itemId);
          await finishAcuteDriving(doneIds, latestPayload.note);
        } else {
          await finishRehab(slot, { note: latestPayload.note });
        }
      } finally {
        autoFinishingRef.current = false;
        setAutoFinishing(false);
      }
    },
    [
      acute,
      audio,
      finishAcuteDriving,
      finishRehab,
      hasCriteria,
      slot,
      triggerFlash,
      updateRehabDraft,
    ],
  );

  if (!payload || !plans) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-[var(--text-secondary)]">
          {acute ? '正在准备护腰急救流程…' : '当前没有进行中的康复草稿。'}
        </p>
        <button
          type="button"
          onClick={() => navigateTo('today')}
          className="rounded-2xl bg-[var(--rehab)] px-5 py-2.5 text-sm font-black text-[var(--rehab-fg)]"
        >
          返回今日页
        </button>
      </div>
    );
  }

  const media = resolveExerciseMedia(currentEx);
  const currentEnName = resolveExerciseEnName(currentEx);
  const enableBreath =
    acute && currentStep?.exerciseId === 'acute-supported-traction-breathing';
  const currentStepRestSec =
    acute || !currentStep
      ? 0
      : (currentStep.restSec ?? getDefaultRehabRestSec(currentStep.exerciseId));
  const activeRestTimer =
    payload.restTimer && payload.restTimer.endTimestamp > Date.now() - STALE_REST_OVERDUE_MS
      ? payload.restTimer
      : undefined;

  const completedStepsCount = payload.steps.filter((s) => s.completedSets >= s.sets).length;
  const hasPrev = safeIdx > 0;
  const hasNext = safeIdx < payload.steps.length - 1;
  const modalBusy = submitting || autoFinishing;

  const bottomDock =
    currentStep || activeRestTimer ? (
      <RehabBottomDock
        step={currentStep}
        hasPrev={hasPrev}
        hasNext={hasNext}
        restTimer={activeRestTimer}
        onPrev={() => {
          void updateRehabDraft(
            slot,
            (p) => ({ ...p, activeStepIdx: Math.max(0, p.activeStepIdx - 1) }),
            { debounce: true },
          );
        }}
        onNext={() => {
          void updateRehabDraft(
            slot,
            (p) => ({ ...p, activeStepIdx: Math.min(p.steps.length - 1, p.activeStepIdx + 1) }),
            { debounce: true },
          );
        }}
        onUndoSet={() => void changeSetCount(-1, 'manual')}
        onCompleteSet={() => void changeSetCount(1, 'manual')}
        onOpenFinish={() => {
          setNoteInput(payload.note);
          setAssessment(payload.initialAssessment ?? {});
          setConfirmDiscard(false);
          setRunnerStopSignal((n) => n + 1);
          setFinishModalOpen(true);
        }}
        onAdjustRest={handleAdjustRest}
        onSkipRest={handleSkipRest}
        onRestDone={handleRestDone}
      />
    ) : undefined;

  return (
    <>
      <RunnerShell
        title={payload.moduleName}
        subtitle={`已完成 ${completedStepsCount}/${payload.steps.length} 项${payload.stage ? ` · 阶段 ${payload.stage}` : ''}`}
        wakeLockActive={wakeLock.active}
        flash={flash}
        onBack={() => navigateTo('today')}
        onFinishClick={() => {
          setNoteInput(payload.note);
          setAssessment(payload.initialAssessment ?? {});
          setConfirmDiscard(false);
          setRunnerStopSignal((n) => n + 1);
          setFinishModalOpen(true);
        }}
        finishLabel="完成打卡"
        bottomDock={bottomDock}
        scrollResetKey={safeIdx}
      >
        <div className="space-y-2 pb-2">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {payload.steps.map((step, idx) => {
              const isActive = idx === safeIdx;
              const isDone = step.completedSets >= step.sets;
              return (
                <button
                  key={step.itemId}
                  ref={isActive ? activePillRef : null}
                  type="button"
                  onClick={() => {
                    void updateRehabDraft(slot, (p) => ({ ...p, activeStepIdx: idx }), {
                      debounce: true,
                    });
                  }}
                  className={`tap-scale inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                    isActive
                      ? 'bg-[var(--rehab)] text-[var(--rehab-fg)]'
                      : isDone
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  {isDone && <Check className="h-3 w-3" />}
                  <span className="max-w-[115px] truncate">{step.name}</span>
                  <span className="tabular-nums text-[10px] opacity-80">
                    {step.completedSets}/{step.sets}
                  </span>
                </button>
              );
            })}
          </div>

          {!currentStep && (
            <div className="surface-card space-y-3 rounded-3xl p-5 text-center">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {acute
                  ? '暂无可用的护腰急救动作，请前往计划页检查急救流程配置。'
                  : '当前康复阶段暂无可用动作，请前往计划页检查康复模块配置。'}
              </p>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateTo('plans')}
                  className="tap-scale rounded-2xl bg-[var(--accent)] px-4 py-2 text-xs font-black text-[var(--accent-fg)]"
                >
                  前往计划页
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('today')}
                  className="tap-scale rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-bold"
                >
                  返回今日页
                </button>
              </div>
            </div>
          )}

          {currentStep && (
            <>
              <div className="surface-card space-y-2 rounded-2xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[var(--rehab-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--rehab)]">
                        第 {safeIdx + 1}/{payload.steps.length} 项
                      </span>
                      {currentStep.sideLabel && (
                        <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-primary)]">
                          {currentStep.sideLabel}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1 truncate text-base font-black">{currentStep.name}</h2>
                    {currentEnName && (
                      <p className="truncate text-[11px] leading-tight font-medium text-[var(--text-muted)]">
                        {currentEnName}
                      </p>
                    )}
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      {currentStep.sets} 组 ×{' '}
                      {isTimed
                        ? `${currentStep.perSide ? '每侧 ' : ''}${currentStep.durationSec} 秒`
                        : `${currentStep.perSide ? '每侧 ' : ''}${currentStep.reps ?? 10} 次${
                            currentStep.holdSecPerRep
                              ? `（每次保持 ${currentStep.holdSecPerRep}s）`
                              : ''
                          }`}
                      {currentStepRestSec > 0 ? ` · 休 ${currentStepRestSec}s` : ''}
                      <span className="ml-2 font-mono text-[var(--accent)]">
                        已完成 {currentStep.completedSets}/{currentStep.sets} 组
                      </span>
                    </p>
                  </div>
                  {currentEx && (
                    <button
                      type="button"
                      onClick={() => setGuideExercise(currentEx)}
                      aria-label="查看完整图解"
                      className="tap-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
                    >
                      <Info
                        className={`h-3.5 w-3.5 ${acute ? 'text-[var(--timer)]' : 'text-[var(--rehab)]'}`}
                      />
                      <span>图解</span>
                    </button>
                  )}
                </div>

                {isTimed || isHold ? (
                  <GuidedVisualTimer
                    media={media}
                    name={currentStep.name}
                    kind={currentEx?.kind}
                    targetTags={currentStep.targetTags}
                    stepKey={currentStepKey}
                    mode={isTimed ? 'timed' : 'hold'}
                    durationSec={currentStep.durationSec}
                    holdSecPerRep={currentStep.holdSecPerRep}
                    targetReps={currentStep.reps}
                    perSide={currentStep.perSide}
                    enableBreathGuide={enableBreath}
                    tone={acute ? 'timer' : 'rehab'}
                    audio={audio}
                    onFlash={triggerFlash}
                    onStart={clearRestTimerIfActive}
                    onComplete={() =>
                      void changeSetCount(1, 'guided', {
                        itemId: currentStep.itemId,
                        completedSets: currentStep.completedSets,
                      })
                    }
                    restEndTimestamp={activeRestTimer?.endTimestamp}
                    stopSignal={runnerStopSignal}
                  />
                ) : repGuidance?.kind === 'paced' ? (
                  <GuidedVisualPacer
                    media={media}
                    name={currentStep.name}
                    kind={currentEx?.kind}
                    targetTags={currentStep.targetTags}
                    stepKey={currentStepKey}
                    targetReps={currentStep.reps ?? 10}
                    perSide={currentStep.perSide}
                    cadence={repGuidance.cadence}
                    note={repGuidance.note}
                    tone={acute ? 'timer' : 'rehab'}
                    audio={audio}
                    onFlash={triggerFlash}
                    onStart={clearRestTimerIfActive}
                    onComplete={() =>
                      void changeSetCount(1, 'guided', {
                        itemId: currentStep.itemId,
                        completedSets: currentStep.completedSets,
                      })
                    }
                    restEndTimestamp={activeRestTimer?.endTimestamp}
                    stopSignal={runnerStopSignal}
                  />
                ) : (
                  <div
                    className={`relative overflow-hidden rounded-2xl border bg-[#0b0c10] transition-colors ${
                      activeRestTimer
                        ? 'border-[var(--timer)]/55'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    {activeRestTimer ? (
                      <button
                        type="button"
                        onClick={handleSkipRest}
                        aria-label="点图跳过组休"
                        className="tap-scale block w-full text-left"
                      >
                        <ExerciseVisual
                          media={media}
                          name={currentStep.name}
                          kind={currentEx?.kind}
                          targetTags={currentStep.targetTags}
                          variant="compact"
                          activePhase="idle"
                          frameless
                        />
                      </button>
                    ) : (
                      <ExerciseVisual
                        media={media}
                        name={currentStep.name}
                        kind={currentEx?.kind}
                        targetTags={currentStep.targetTags}
                        variant="compact"
                        activePhase="idle"
                        frameless
                      />
                    )}
                    <ImageRestOverlay
                      restEndTimestamp={activeRestTimer?.endTimestamp}
                      hint="点图跳过组休"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setCuesOpen((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl bg-[var(--bg-page)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]"
                >
                  <span>动作要点与发力口诀</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${cuesOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {cuesOpen && (
                  <ul className="space-y-1 rounded-xl bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                    {currentStep.cues.map((cue, idx) => (
                      <li key={idx} className="flex gap-2 leading-relaxed">
                        <span className="font-mono font-bold text-[var(--rehab)]">{idx + 1}.</span>
                        <span>{cue}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {repGuidance?.kind === 'free' && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <span className="font-bold text-[var(--text-primary)]">自由节奏 · </span>
                  <span>{repGuidance.reason}</span>
                </div>
              )}
            </>
          )}
        </div>
      </RunnerShell>

      <RehabFinishModal
        open={finishModalOpen}
        acute={acute}
        payload={payload}
        completedStepsCount={completedStepsCount}
        criteria={criteria}
        assessment={assessment}
        noteInput={noteInput}
        confirmDiscard={confirmDiscard}
        busy={modalBusy}
        onAssessmentChange={setAssessment}
        onNoteChange={setNoteInput}
        onConfirmDiscardChange={setConfirmDiscard}
        onClose={() => setFinishModalOpen(false)}
        onSubmit={async () => {
          if (modalBusy) return;
          setSubmitting(true);
          try {
            if (acute) {
              exitingAcuteRef.current = true;
              const doneIds = payload.steps
                .filter((s) => s.completedSets > 0)
                .map((s) => s.itemId);
              await finishAcuteDriving(doneIds, noteInput);
            } else {
              await finishRehab(slot, { assessment, note: noteInput });
            }
          } finally {
            setSubmitting(false);
          }
        }}
        onDiscard={async () => {
          if (modalBusy) return;
          setSubmitting(true);
          if (acute) exitingAcuteRef.current = true;
          try {
            await discardRehabDraft(slot);
          } finally {
            setSubmitting(false);
          }
        }}
      />

      <ExerciseGuideModal exercise={guideExercise} onClose={() => setGuideExercise(null)} />
    </>
  );
}
