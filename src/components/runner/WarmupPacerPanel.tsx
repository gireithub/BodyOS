import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  FastForward,
  Info,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { getFlowStepCompletedSets, getWarmupCadence } from '../../domain/flowGuidance';
import { resolveWarmupStepOutcome, type CompletionSource } from '../../domain/runnerFlow';
import { resolveExerciseMedia } from '../../domain/videoLinks';
import { useGuidedRepPacer, type PacerSpeed } from '../../hooks/useGuidedRepPacer';
import type { AudioCuesApi } from '../../hooks/useAudioCues';
import { ExerciseVisual } from '../ExerciseVisual';
import type { DraftFlowStep, ExerciseDef } from '../../types/models';
import { GuidedTimerCard } from './GuidedTimerCard';
import type { FlashTone } from './RunnerShell';

interface WarmupPacerPanelProps {
  items: DraftFlowStep[];
  activeIdx: number;
  customExercises: Record<string, ExerciseDef>;
  canSkipAnklePre: boolean;
  onSkipAnklePre: () => void;
  onSelectIdx: (idx: number) => void;
  onToggleStep: (idx: number, forceComplete?: boolean) => void;
  onCompleteSet?: (idx: number) => void;
  onOpenGuide: (ex: ExerciseDef) => void;
  onFinishWarmup: () => void;
  audio: AudioCuesApi;
  onFlash: (tone?: FlashTone) => void;
}

const SPEED_OPTIONS: Array<{ value: PacerSpeed; label: string }> = [
  { value: 0.75, label: '偏慢' },
  { value: 1, label: '标准' },
  { value: 1.25, label: '偏快' },
];

export function WarmupPacerPanel({
  items,
  activeIdx,
  customExercises,
  canSkipAnklePre,
  onSkipAnklePre,
  onSelectIdx,
  onToggleStep,
  onCompleteSet,
  onOpenGuide,
  onFinishWarmup,
  audio,
  onFlash,
}: WarmupPacerPanelProps) {
  const safeIdx = Math.min(Math.max(0, activeIdx), Math.max(0, items.length - 1));
  const current = items[safeIdx];
  const currentEx = current
    ? EXERCISE_MAP[current.exerciseId] ?? customExercises[current.exerciseId]
    : undefined;
  const media = resolveExerciseMedia(currentEx);
  const cadence = getWarmupCadence(current?.exerciseId ?? '');
  const isTimed = Boolean(current?.durationSec && !current?.reps);

  const [timerVisualPhase, setTimerVisualPhase] = useState<'idle' | 'start' | 'peak'>('idle');
  const [autoStartForKey, setAutoStartForKey] = useState<string | null>(null);
  const activePillRef = useRef<HTMLButtonElement | null>(null);

  const currentCompletedSets = current ? getFlowStepCompletedSets(current) : 0;
  const currentStepKey = current ? `${current.id}-${safeIdx}-${currentCompletedSets}` : 'none';

  const handleStepComplete = useCallback(
    (source: CompletionSource) => {
      if (!current) return;
      const outcome = resolveWarmupStepOutcome(items, safeIdx, source);
      if (outcome.kind === 'increment-set') {
        if (onCompleteSet) {
          onCompleteSet(safeIdx);
        } else {
          onToggleStep(safeIdx, true);
        }
        onFlash('accent');
        setAutoStartForKey(null);
        return;
      }

      onToggleStep(safeIdx, true);
      onFlash('accent');

      if (outcome.kind === 'next-step') {
        const nextItem = items[outcome.nextIdx];
        const nextKey = nextItem
          ? `${nextItem.id}-${outcome.nextIdx}-${getFlowStepCompletedSets(nextItem)}`
          : null;
        setAutoStartForKey(outcome.autoStart ? nextKey : null);
        onSelectIdx(outcome.nextIdx);
        return;
      }

      setAutoStartForKey(null);
      onFinishWarmup();
    },
    [current, items, onCompleteSet, onFinishWarmup, onFlash, onSelectIdx, onToggleStep, safeIdx],
  );

  useEffect(() => {
    activePillRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [safeIdx]);

  const pacer = useGuidedRepPacer({
    stepKey: currentStepKey,
    targetReps: current?.reps ?? 10,
    perSide: Boolean(current?.perSide),
    cadence,
    onSetComplete: () => handleStepComplete('guided'),
    playPrepBeat: audio.playPrepBeat,
    playMetronomePhase: audio.playMetronomePhase,
    playSwitchSide: audio.playSwitchSide,
    playRestDone: audio.playRestDone,
    playSetComplete: audio.playSetComplete,
    playLastRepsCue: audio.playLastRepsCue,
    playRepTick: audio.playRepTick,
    autoStart: !isTimed && autoStartForKey === currentStepKey,
    onAutoStartConsumed: () => setAutoStartForKey(null),
  });

  const activePhase = isTimed ? timerVisualPhase : pacer.visualPhase;
  const doneCount = items.filter((i) => i.completed).length;

  return (
    <div className="space-y-3 pb-4">
      {canSkipAnklePre && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--rehab)]/35 bg-[var(--rehab-soft)] px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-[var(--rehab)]">
            今日已完成脚踝康复，可跳过前置激活
          </span>
          <button
            type="button"
            onClick={() => {
              setAutoStartForKey(null);
              pacer.stop();
              onSkipAnklePre();
            }}
            className="tap-scale shrink-0 rounded-xl bg-[var(--rehab)] px-3 py-1.5 text-xs font-extrabold text-[var(--rehab-fg)]"
          >
            一键跳过
          </button>
        </div>
      )}

      {/* 顶部热身动作横向胶囊 */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
        {items.map((item, idx) => {
          const isActive = idx === safeIdx;
          return (
            <button
              key={item.id}
              ref={isActive ? activePillRef : null}
              type="button"
              onClick={() => {
                setAutoStartForKey(null);
                onSelectIdx(idx);
              }}
              className={`tap-scale inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                isActive
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : item.completed
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
              }`}
            >
              {item.completed && <Check className="h-3 w-3" />}
              <span className="max-w-[120px] truncate">{item.name}</span>
            </button>
          );
        })}
      </div>

      {/* 聚焦跟练卡 */}
      {current && (
        <div className="surface-card space-y-3 rounded-3xl p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                  热身 {safeIdx + 1}/{items.length}
                </span>
                {current.warmupWeightKg !== undefined && (
                  <span className="rounded-lg bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--accent)]">
                    轻重量 {current.warmupWeightKg} kg
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 text-lg font-black tracking-tight">{current.name}</h2>
              <p className="mt-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                {current.durationSec
                  ? `${current.perSide ? '每侧 ' : ''}${current.durationSec} 秒`
                  : `${current.sets > 1 ? `${current.sets} × ` : ''}${current.perSide ? '每侧 ' : ''}${current.reps ?? 10} 次`}
                {current.sets > 1 && (
                  <span className="ml-2 font-mono text-[var(--accent)]">
                    已完成 {current.completedSets ?? (current.completed ? current.sets : 0)}/{current.sets} 组
                  </span>
                )}
              </p>
            </div>
            {currentEx && (
              <button
                type="button"
                onClick={() => onOpenGuide(currentEx)}
                aria-label="查看完整图解"
                className="tap-scale inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                <Info className="h-4 w-4" />
              </button>
            )}
          </div>

          <ExerciseVisual
            media={media}
            name={current.name}
            kind={currentEx?.kind}
            targetTags={currentEx?.targetTags}
            variant="card"
            activePhase={activePhase}
          />

          <ul className="space-y-1 rounded-2xl bg-[var(--bg-page)] px-3 py-2.5 text-xs text-[var(--text-secondary)]">
            {current.cues.map((cue, idx) => (
              <li key={idx} className="flex gap-2 leading-relaxed">
                <span className="font-mono font-bold text-[var(--accent)]">{idx + 1}.</span>
                <span>{cue}</span>
              </li>
            ))}
          </ul>

          {isTimed ? (
            <GuidedTimerCard
              stepKey={currentStepKey}
              mode="timed"
              durationSec={current.durationSec}
              perSide={current.perSide}
              tone="accent"
              audio={audio}
              onFlash={onFlash}
              onVisualPhaseChange={setTimerVisualPhase}
              onComplete={() => handleStepComplete('guided')}
              autoStart={isTimed && autoStartForKey === currentStepKey}
              onAutoStartConsumed={() => setAutoStartForKey(null)}
            />
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--text-secondary)]">
                  节拍跟练{current.perSide ? ` · 第 ${pacer.side}/2 侧` : ''}
                </span>
                <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5 text-[11px]">
                  {SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => pacer.setSpeed(opt.value)}
                      className={`rounded-lg px-2 py-0.5 font-bold ${
                        pacer.speed === opt.value
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {pacer.status !== 'idle' && (
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-[var(--bg-card)] px-4 py-3">
                  <div>
                    <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                      {pacer.status === 'prep'
                        ? '摆姿预备'
                        : pacer.status === 'switch-side'
                          ? '换另一侧'
                          : pacer.phaseLabel}
                    </div>
                    <div className="tabular-nums text-2xl font-black text-[var(--accent)]">
                      {pacer.status === 'prep'
                        ? `${pacer.prepSecLeft}s`
                        : pacer.status === 'switch-side'
                          ? `${pacer.switchSecLeft}s`
                          : `${pacer.phaseSecLeft}s`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[var(--text-secondary)]">次数</div>
                    <div className="tabular-nums text-2xl font-black">
                      {pacer.currentRep}
                      <span className="text-sm font-bold text-[var(--text-secondary)]">
                        /{pacer.targetReps}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center gap-2">
                {pacer.status === 'idle' ? (
                  <button
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      pacer.start();
                    }}
                    className="tap-scale inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-elevated)] text-xs font-extrabold text-[var(--text-primary)]"
                  >
                    <Play className="h-4 w-4 text-[var(--accent)]" />
                    <span>开启节拍跟练</span>
                  </button>
                ) : pacer.status === 'prep' || pacer.status === 'switch-side' ? (
                  <button
                    type="button"
                    onClick={pacer.skipPrep}
                    className="tap-scale inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] text-xs font-black text-[var(--accent-fg)]"
                  >
                    <FastForward className="h-4 w-4" />
                    <span>跳过等待</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={pacer.status === 'running' ? pacer.pause : pacer.resume}
                    className="tap-scale inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-elevated)] text-xs font-extrabold"
                  >
                    {pacer.status === 'running' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    <span>{pacer.status === 'running' ? '暂停' : '继续'}</span>
                  </button>
                )}

                {pacer.status !== 'idle' && (
                  <button
                    type="button"
                    onClick={pacer.stop}
                    aria-label="重置"
                    className="tap-scale inline-flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    audio.playCheck();
                    if (current.completed) {
                      onToggleStep(safeIdx, false);
                      setAutoStartForKey(null);
                    } else {
                      pacer.stop();
                      handleStepComplete('manual');
                    }
                  }}
                  className="tap-scale inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] text-xs font-black text-[var(--accent-fg)]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {current.completed
                      ? '已完成（点此取消）'
                      : current.sets > 1
                        ? `完成第 ${(current.completedSets ?? 0) + 1}/${current.sets} 组`
                        : '直接打勾'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 下方紧凑快捷清单：一键直勾 */}
      <div className="surface-card rounded-3xl p-3">
        <div className="mb-2 flex items-center justify-between px-1 text-xs">
          <span className="font-bold text-[var(--text-secondary)]">
            热身清单（{doneCount}/{items.length}）
          </span>
          <button
            type="button"
            onClick={() => {
              setAutoStartForKey(null);
              pacer.stop();
              onFinishWarmup();
            }}
            className="inline-flex items-center gap-1 font-extrabold text-[var(--accent)]"
          >
            <span>进入主训</span>
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {items.map((item, idx) => {
            const ex = EXERCISE_MAP[item.exerciseId] ?? customExercises[item.exerciseId];
            return (
              <div key={item.id} className="flex items-center gap-2.5 py-2">
                <button
                  type="button"
                  onClick={() => {
                    setAutoStartForKey(null);
                    onSelectIdx(idx);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <ExerciseVisual
                    media={resolveExerciseMedia(ex)}
                    name={item.name}
                    kind={ex?.kind}
                    variant="thumb"
                    className="h-11 w-14 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-xs font-bold ${
                        idx === safeIdx ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {item.durationSec
                        ? `${item.perSide ? '每侧 ' : ''}${item.durationSec}s`
                        : `${item.perSide ? '每侧 ' : ''}${item.reps ?? 10} 次`}
                      {item.warmupWeightKg !== undefined ? ` · ${item.warmupWeightKg}kg` : ''}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.playCheck();
                    if (!item.completed && idx === safeIdx) {
                      pacer.stop();
                      handleStepComplete('manual');
                    } else {
                      onToggleStep(idx);
                    }
                  }}
                  aria-label={`勾选 ${item.name}`}
                  className={`tap-scale inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-colors ${
                    item.completed
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Check className="h-5 w-5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
