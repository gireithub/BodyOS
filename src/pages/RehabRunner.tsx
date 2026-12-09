import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Play,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { ExerciseGuideModal } from '../components/ExerciseGuideModal';
import { PoseFigure } from '../components/PoseFigure';
import { resolveExerciseMedia, resolveExercisePose } from '../domain/videoLinks';
import { useAudioCues } from '../hooks/useAudioCues';
import { useDriftFreeTimer } from '../hooks/useDriftFreeTimer';
import { useWakeLock } from '../hooks/useWakeLock';
import { navigateTo } from '../router';
import { useAppStore } from '../stores/useAppStore';
import type { RehabDraftPayload, RehabDraftStep, RehabMode } from '../types/models';

const MODE_BADGE: Record<RehabMode, string> = {
  daily: '每日完整版',
  protective: '红灯保护降阶',
  minimal: '2 分钟忙碌保底',
  core_strength: '核心完整版',
  core_quick: '侧桥 + 臀桥精简版',
  acute_relief: '长途开车 5 分钟急救',
};

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface RehabRunnerProps {
  acute?: boolean;
}

export function RehabRunner({ acute = false }: RehabRunnerProps) {
  const {
    plans,
    activeSessions,
    activeRehabSlot,
    soundEnabled,
    setSoundEnabled,
    updateRehabDraft,
    discardRehabDraft,
    finishRehab,
    finishAcuteDriving,
  } = useAppStore();

  // 轻量化开车急救流（纯内存，不写 activeSessions）
  const initialAcuteSteps = useMemo<RehabDraftStep[]>(() => {
    if (!acute || !plans) return [];
    const flow = plans.flows['acute-driving'];
    if (!flow) return [];
    return flow.items
      .map((item, idx) => {
        const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
        if (!ex) return null;
        return {
          itemId: `acute-${idx}-${item.exerciseId}`,
          exerciseId: ex.id,
          name: ex.name,
          sets: item.sets ?? 1,
          ...(item.reps !== undefined ? { reps: item.reps } : {}),
          ...(item.durationSec !== undefined ? { durationSec: item.durationSec } : {}),
          ...(ex.holdSecPerRep !== undefined ? { holdSecPerRep: ex.holdSecPerRep } : {}),
          perSide: Boolean(ex.perSide),
          cues: ex.cues,
          targetTags: ex.targetTags,
          ...(ex.pose ? { pose: ex.pose } : {}),
          completedSets: 0,
        };
      })
      .filter((x): x is RehabDraftStep => x !== null);
  }, [acute, plans]);

  const [acuteSteps, setAcuteSteps] = useState<RehabDraftStep[]>(initialAcuteSteps);
  const [acuteIdx, setAcuteIdx] = useState(0);

  useEffect(() => {
    if (acute) {
      setAcuteSteps(initialAcuteSteps);
      setAcuteIdx(0);
    }
  }, [acute, initialAcuteSteps]);

  // 持久康复槽位
  const resolvedSlot =
    activeRehabSlot ?? activeSessions.find((d) => d.kind === 'rehab')?.slot ?? null;
  const draftRow = !acute && resolvedSlot
    ? activeSessions.find((d) => d.slot === resolvedSlot)
    : undefined;
  const draftPayload = draftRow?.payload as RehabDraftPayload | undefined;

  const steps = acute ? acuteSteps : draftPayload?.steps ?? [];
  const activeIdx = acute ? acuteIdx : draftPayload?.activeStepIdx ?? 0;
  const currentStep = steps[activeIdx];
  const mode: RehabMode = acute ? 'acute_relief' : draftPayload?.mode ?? 'daily';
  const title = acute ? '长途开车 5 分钟护腰急救' : draftPayload?.moduleName ?? '康复训练';

  const wakeLock = useWakeLock(steps.length > 0);
  const audio = useAudioCues(soundEnabled);

  const [flashActive, setFlashActive] = useState(false);
  const triggerFlash = useCallback(() => {
    setFlashActive(true);
    window.setTimeout(() => setFlashActive(false), 600);
  }, []);

  // 计时类状态
  const [sideNum, setSideNum] = useState<1 | 2>(1);
  const [timerEndTs, setTimerEndTs] = useState<number | null>(null);
  const [bufferEndTs, setBufferEndTs] = useState<number | null>(null);

  // 保持类（holdSecPerRep）节拍器状态
  const [holdRunning, setHoldRunning] = useState(false);
  const [holdPhase, setHoldPhase] = useState<'hold' | 'relax'>('hold');
  const [holdSecLeft, setHoldSecLeft] = useState(0);
  const [holdRepCount, setHoldRepCount] = useState(0);

  // 结束弹窗 + 阶段自评状态
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [note, setNote] = useState('');
  const [assessment, setAssessment] = useState<Record<string, boolean | number>>({});
  const [guideOpen, setGuideOpen] = useState(false);

  const setActiveStepIdx = useCallback(
    (nextIdx: number) => {
      setTimerEndTs(null);
      setBufferEndTs(null);
      setSideNum(1);
      setHoldRunning(false);
      setHoldRepCount(0);
      if (acute) {
        setAcuteIdx(nextIdx);
      } else if (resolvedSlot) {
        void updateRehabDraft(resolvedSlot, (prev) => ({
          ...prev,
          activeStepIdx: nextIdx,
        }));
      }
    },
    [acute, resolvedSlot, updateRehabDraft],
  );

  const incrementCurrentSet = useCallback(() => {
    audio.playCheck();
    if (acute) {
      setAcuteSteps((prev) =>
        prev.map((s, i) =>
          i === activeIdx ? { ...s, completedSets: Math.min(s.sets, s.completedSets + 1) } : s,
        ),
      );
    } else if (resolvedSlot) {
      void updateRehabDraft(resolvedSlot, (prev) => ({
        ...prev,
        steps: prev.steps.map((s, i) =>
          i === activeIdx ? { ...s, completedSets: Math.min(s.sets, s.completedSets + 1) } : s,
        ),
      }));
    }
  }, [acute, activeIdx, audio, resolvedSlot, updateRehabDraft]);

  // 保持类节拍器循环
  useEffect(() => {
    if (!holdRunning || !currentStep?.holdSecPerRep) return;
    const holdDur = currentStep.holdSecPerRep;
    const relaxDur = 2;
    const targetReps = currentStep.reps ?? 10;

    let phase: 'hold' | 'relax' = 'hold';
    let secLeft = holdDur;
    let repsDone = 0;

    audio.playMetronomePhase('concentric');
    setHoldPhase('hold');
    setHoldSecLeft(holdDur);
    setHoldRepCount(0);

    const timer = window.setInterval(() => {
      if (secLeft > 1) {
        secLeft -= 1;
        setHoldSecLeft(secLeft);
        return;
      }

      if (phase === 'hold') {
        repsDone += 1;
        setHoldRepCount(repsDone);
        if (repsDone >= targetReps) {
          audio.playRestDone();
          triggerFlash();
          setHoldRunning(false);
          incrementCurrentSet();
          return;
        }
        phase = 'relax';
        secLeft = relaxDur;
        audio.playMetronomePhase('eccentric');
        setHoldPhase('relax');
        setHoldSecLeft(relaxDur);
      } else {
        phase = 'hold';
        secLeft = holdDur;
        audio.playMetronomePhase('concentric');
        setHoldPhase('hold');
        setHoldSecLeft(holdDur);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [holdRunning, currentStep, audio, triggerFlash, incrementCurrentSet]);

  // 计时类到期处理
  const handleTimerComplete = useCallback(() => {
    if (!currentStep) return;
    if (currentStep.perSide && sideNum === 1) {
      audio.playSwitchSide();
      triggerFlash();
      setSideNum(2);
      setTimerEndTs(Date.now() + (currentStep.durationSec ?? 30) * 1000);
      return;
    }

    audio.playRestDone();
    triggerFlash();
    setTimerEndTs(null);
    setSideNum(1);
    incrementCurrentSet();

    const nextSetsDone = currentStep.completedSets + 1;
    if (nextSetsDone >= currentStep.sets && activeIdx + 1 < steps.length) {
      setBufferEndTs(Date.now() + 3000);
    }
  }, [
    activeIdx,
    audio,
    currentStep,
    incrementCurrentSet,
    sideNum,
    steps.length,
    triggerFlash,
  ]);

  const countdown = useDriftFreeTimer(timerEndTs, handleTimerComplete);

  const handleBufferComplete = useCallback(() => {
    setBufferEndTs(null);
    if (activeIdx + 1 < steps.length) {
      setActiveStepIdx(activeIdx + 1);
    }
  }, [activeIdx, setActiveStepIdx, steps.length]);

  const bufferTimer = useDriftFreeTimer(bufferEndTs, handleBufferComplete);

  if (steps.length === 0 || !currentStep) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-[var(--text-secondary)]">当前没有进行中的康复任务。</p>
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

  // 脚踝每日完整版才需要弹出阶段自评项
  const stageCriteria =
    !acute && draftPayload?.mode === 'daily' && plans
      ? plans.rehabModules[draftPayload.moduleId]?.stages.find(
          (s) => s.stage === draftPayload.stage,
        )?.criteria ?? []
      : [];

  const totalSets = steps.reduce((acc, s) => acc + s.sets, 0);
  const completedSetsTotal = steps.reduce((acc, s) => acc + s.completedSets, 0);
  const isTimed = currentStep.durationSec !== undefined;
  const isHold = !isTimed && currentStep.holdSecPerRep !== undefined;

  const openFinish = () => {
    setTimerEndTs(null);
    setBufferEndTs(null);
    setHoldRunning(false);
    setConfirmDiscard(false);
    // 初始化数字类自评默认值
    const initAssess: Record<string, boolean | number> = {};
    for (const c of stageCriteria) {
      if (c.type === 'number') {
        initAssess[c.id] = c.threshold ?? 15;
      }
    }
    setAssessment(initAssess);
    setFinishModalOpen(true);
  };

  return (
    <div className="relative flex h-full flex-col bg-[var(--bg-page)]">
      {flashActive && (
        <div className="pointer-events-none fixed inset-0 z-50 border-4 border-[var(--accent)] bg-[var(--accent)]/20" />
      )}

      {/* 顶部栏 */}
      <header className="pt-safe-header shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 pb-2.5">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateTo('today')}
            className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>{acute ? '退出' : '暂离'}</span>
          </button>

          <div className="min-w-0 flex-1 text-center">
            <div className="truncate text-sm font-bold">{title}</div>
            <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="text-[var(--accent)]">{MODE_BADGE[mode]}</span>
              <span>
                {completedSetsTotal}/{totalSets} 组
              </span>
              {wakeLock.active && <span>· 常亮</span>}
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
              className="rounded-xl p-2 text-[var(--text-secondary)]"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={openFinish}
              className="rounded-xl bg-[var(--bg-card-elevated)] px-2.5 py-1.5 text-xs font-bold"
            >
              完成
            </button>
          </div>
        </div>
      </header>

      <div className="pb-safe-scroll-md flex-1 overflow-y-auto overscroll-y-contain px-4 pt-4">
        <div className="mx-auto max-w-2xl space-y-4">
          {/* 步骤切换胶囊 */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {steps.map((s, idx) => {
              const done = s.completedSets >= s.sets;
              const selected = idx === activeIdx;
              return (
                <button
                  key={s.itemId}
                  type="button"
                  onClick={() => setActiveStepIdx(idx)}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-left text-xs font-medium ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="font-bold">
                    {s.name}
                    {s.sideLabel ? ` (${s.sideLabel})` : ''}
                  </div>
                  <div className="text-[10px]">
                    {s.completedSets}/{s.sets} 组 {done ? '✓' : ''}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 当前动作主卡片 */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-xl font-extrabold">{currentStep.name}</h2>
                  {currentStep.sideLabel && (
                    <span className="rounded-lg bg-[var(--accent)]/15 px-2 py-0.5 text-xs font-bold text-[var(--accent)]">
                      {currentStep.sideLabel}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  目标：{currentStep.sets} 组 ×{' '}
                  {isTimed
                    ? `${currentStep.perSide ? '每侧 ' : ''}${currentStep.durationSec}s`
                    : `${currentStep.reps ?? 10} 次${
                        currentStep.holdSecPerRep ? `（每次保持 ${currentStep.holdSecPerRep}s）` : ''
                      }`}
                  {' · '}已完成 {currentStep.completedSets}/{currentStep.sets} 组
                </p>
              </div>
            </div>

            <div className="mt-4">
              {(() => {
                const currentEx =
                  EXERCISE_MAP[currentStep.exerciseId] ??
                  plans?.customExercises[currentStep.exerciseId];
                const livePose = resolveExercisePose(currentEx) ?? currentStep.pose;
                const liveMedia = resolveExerciseMedia(currentEx);
                return (
                  <PoseFigure
                    pose={livePose}
                    media={liveMedia}
                    targetTags={currentStep.targetTags}
                    size="compact"
                    holdSecPerRep={currentStep.holdSecPerRep}
                    onExpand={currentEx ? () => setGuideOpen(true) : undefined}
                  />
                );
              })()}
            </div>

            <ul className="mt-4 space-y-1.5 rounded-xl bg-[var(--bg-page)] p-3 text-xs text-[var(--text-secondary)]">
              {currentStep.cues.map((c, i) => (
                <li key={i}>
                  {i + 1}. {c}
                </li>
              ))}
            </ul>

            {(EXERCISE_MAP[currentStep.exerciseId] ??
              plans?.customExercises[currentStep.exerciseId]) && (
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="mt-2.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] py-2 text-xs font-bold text-[var(--accent)]"
              >
                放大示范（慢放/定格）与搜真人视频
              </button>
            )}

            {/* 交互控制区：计时类 / 保持类 / 计次类 */}
            <div className="mt-5">
              {isTimed ? (
                <div className="space-y-4 text-center">
                  <div className="font-mono text-5xl font-black text-[var(--accent)]">
                    {bufferTimer.running
                      ? `下一项 ${bufferTimer.remainingSec}s`
                      : countdown.running
                        ? formatClock(countdown.remainingSec)
                        : formatClock(currentStep.durationSec ?? 30)}
                  </div>
                  {currentStep.perSide && countdown.running && (
                    <p className="text-xs font-bold text-[var(--accent)]">
                      当前：第 {sideNum} / 2 侧
                    </p>
                  )}
                  <div className="flex gap-2">
                    {!countdown.running && !bufferTimer.running ? (
                      <button
                        type="button"
                        onClick={() => {
                          audio.unlock();
                          setSideNum(1);
                          setTimerEndTs(Date.now() + (currentStep.durationSec ?? 30) * 1000);
                        }}
                        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-4 text-base font-extrabold text-[var(--accent-fg)]"
                      >
                        <Play className="h-5 w-5" />
                        <span>开始本组倒计时</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTimerEndTs(null);
                          setBufferEndTs(null);
                        }}
                        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--bg-card-elevated)] py-4 text-base font-bold"
                      >
                        <Square className="h-4 w-4" />
                        <span>停止计时</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        audio.unlock();
                        incrementCurrentSet();
                      }}
                      aria-label="直接打勾本组"
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]"
                    >
                      <Check className="h-7 w-7 text-[var(--accent)]" strokeWidth={2.8} />
                    </button>
                  </div>
                </div>
              ) : isHold ? (
                <div className="space-y-4 text-center">
                  {holdRunning && (
                    <div>
                      <div className="text-3xl font-black text-[var(--accent)]">
                        {holdPhase === 'hold' ? `保持 ${holdSecLeft}s` : `放松 ${holdSecLeft}s`}
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        本组次数：{holdRepCount} / {currentStep.reps ?? 10}
                      </p>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        audio.unlock();
                        setHoldRunning((v) => !v);
                      }}
                      className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-4 text-base font-extrabold ${
                        holdRunning
                          ? 'bg-[var(--bg-card-elevated)] text-[var(--text-primary)]'
                          : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      }`}
                    >
                      {holdRunning ? <Square className="h-4 w-4" /> : <Play className="h-5 w-5" />}
                      <span>{holdRunning ? '停止保持节拍' : '开始保持节拍'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audio.unlock();
                        incrementCurrentSet();
                      }}
                      aria-label="完成一组"
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]"
                    >
                      <Check className="h-7 w-7 text-[var(--accent)]" strokeWidth={2.8} />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex gap-1.5">
                    {Array.from({ length: currentStep.sets }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-3 w-8 rounded-full ${
                          i < currentStep.completedSets
                            ? 'bg-[var(--accent)]'
                            : 'bg-[var(--bg-card-elevated)]'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      incrementCurrentSet();
                    }}
                    className="flex h-16 min-w-[140px] items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-6 text-base font-extrabold text-[var(--accent-fg)] active:scale-95"
                  >
                    <Check className="h-6 w-6" strokeWidth={3} />
                    <span>完成 1 组</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 下一项 / 结束 */}
          <div className="flex gap-2">
            {activeIdx + 1 < steps.length ? (
              <button
                type="button"
                onClick={() => setActiveStepIdx(activeIdx + 1)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-card-elevated)] py-3.5 text-sm font-bold"
              >
                <span>下一项：{steps[activeIdx + 1].name}</span>
                <SkipForward className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={openFinish}
                className="flex-1 rounded-2xl bg-[var(--accent)] py-4 text-base font-extrabold text-[var(--accent-fg)]"
              >
                完成并保存记录
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 完成与阶段自评弹窗 */}
      {finishModalOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl">
            <h3 className="text-lg font-extrabold">完成{title}</h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              已完成 {completedSetsTotal} / {totalSets} 组 · {MODE_BADGE[mode]}
            </p>

            {stageCriteria.length > 0 && (
              <div className="mt-4 space-y-3 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/5 p-3">
                <div className="text-xs font-bold text-[var(--accent)]">
                  阶段 {draftPayload?.stage} 达标快速自评（用于 7 天窗口升阶评估）
                </div>
                {stageCriteria.map((c) => (
                  <div key={c.id} className="space-y-1.5 text-xs">
                    <div className="font-medium">{c.label}</div>
                    {c.type === 'boolean' ? (
                      <div className="grid grid-cols-2 gap-2">
                        {[true, false].map((val) => (
                          <button
                            key={String(val)}
                            type="button"
                            onClick={() => setAssessment((prev) => ({ ...prev, [c.id]: val }))}
                            className={`rounded-xl border py-2 font-bold ${
                              assessment[c.id] === val
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {val ? '是，达标' : '否，还需巩固'}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={typeof assessment[c.id] === 'number' ? (assessment[c.id] as number) : 0}
                        onChange={(e) =>
                          setAssessment((prev) => ({
                            ...prev,
                            [c.id]: Number.parseInt(e.target.value, 10) || 0,
                          }))
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono text-sm"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                备注（可选）
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例如：右脚外踝放松不少"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (acute) {
                  const doneIds = acuteSteps
                    .filter((s) => s.completedSets > 0)
                    .map((s) => s.itemId);
                  void finishAcuteDriving(doneIds, note);
                } else if (resolvedSlot) {
                  void finishRehab(resolvedSlot, {
                    assessment: stageCriteria.length > 0 ? assessment : undefined,
                    note,
                  });
                }
              }}
              className="mt-4 w-full rounded-xl bg-[var(--accent)] py-3 text-sm font-extrabold text-[var(--accent-fg)]"
            >
              保存记录
            </button>

            <div className="mt-3 flex items-center justify-between text-xs">
              {!acute && resolvedSlot ? (
                !confirmDiscard ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(true)}
                    className="text-red-400 hover:underline"
                  >
                    放弃草稿
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void discardRehabDraft(resolvedSlot)}
                    className="rounded-lg bg-red-500/20 px-2.5 py-1 font-bold text-red-300"
                  >
                    确认放弃
                  </button>
                )
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setFinishModalOpen(false)}
                className="rounded-lg px-3 py-1.5 text-[var(--text-secondary)]"
              >
                继续
              </button>
            </div>
          </div>
        </div>
      )}

      <ExerciseGuideModal
        exercise={
          guideOpen
            ? EXERCISE_MAP[currentStep.exerciseId] ??
              plans?.customExercises[currentStep.exerciseId] ??
              null
            : null
        }
        displayNameOverride={currentStep.name}
        cuesOverride={currentStep.cues}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}
