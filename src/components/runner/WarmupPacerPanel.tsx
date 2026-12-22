import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  FastForward,
  Info,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  X,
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
  const [cuesOpen, setCuesOpen] = useState(false);
  const [listDrawerOpen, setListDrawerOpen] = useState(false);
  const activePillRef = useRef<HTMLButtonElement | null>(null);

  const currentCompletedSets = current ? getFlowStepCompletedSets(current) : 0;
  const currentStepKey = current
    ? `${current.id}-${safeIdx}-${currentCompletedSets}-${current.completed ? 1 : 0}`
    : 'none';
  const guidedNextOutcome = resolveWarmupStepOutcome(items, safeIdx, 'guided');
  const guidedNextStepName =
    guidedNextOutcome.kind === 'next-step' ? items[guidedNextOutcome.nextIdx]?.name : undefined;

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
        return;
      }

      onToggleStep(safeIdx, true);
      onFlash('accent');

      if (outcome.kind === 'next-step') {
        onSelectIdx(outcome.nextIdx);
        return;
      }

      onFinishWarmup();
    },
    [current, items, onCompleteSet, onFinishWarmup, onFlash, onSelectIdx, onToggleStep, safeIdx],
  );

  useEffect(() => {
    setCuesOpen(false);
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
    playStartCue: audio.playStartCue,
    playMetronomePhase: audio.playMetronomePhase,
    playSwitchSide: audio.playSwitchSide,
    playRestDone: audio.playRestDone,
    playSetComplete: audio.playSetComplete,
    playLastRepsCue: audio.playLastRepsCue,
    playRepTick: audio.playRepTick,
    nextStepName: guidedNextStepName,
  });

  const activePhase = isTimed ? timerVisualPhase : pacer.visualPhase;
  const doneCount = items.filter((i) => i.completed).length;
  const pacerProgressPct =
    pacer.targetReps > 0 ? Math.min(100, (pacer.currentRep / pacer.targetReps) * 100) : 0;
  const alternatingSide =
    current?.alternating && pacer.status !== 'idle'
      ? pacer.currentRep % 2 === 0
        ? '左'
        : '右'
      : null;

  return (
    <div className="space-y-2 pb-2">
      {canSkipAnklePre && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--rehab)]/35 bg-[var(--rehab-soft)] px-3 py-1.5 text-xs">
          <span className="truncate font-semibold text-[var(--rehab)]">
            今日已完成脚踝康复，可跳过前置激活
          </span>
          <button
            type="button"
            onClick={() => {
              pacer.stop();
              onSkipAnklePre();
            }}
            className="tap-scale shrink-0 rounded-xl bg-[var(--rehab)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--rehab-fg)]"
          >
            一键跳过
          </button>
        </div>
      )}

      {/* 顶部热身动作横向胶囊 + 快捷清单/跳主训 */}
      <div className="flex items-center gap-1.5">
        <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5">
          {items.map((item, idx) => {
            const isActive = idx === safeIdx;
            return (
              <button
                key={item.id}
                ref={isActive ? activePillRef : null}
                type="button"
                onClick={() => {
                  onSelectIdx(idx);
                }}
                className={`tap-scale inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : item.completed
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                }`}
              >
                {item.completed && <Check className="h-3 w-3" />}
                <span className="max-w-[110px] truncate">{item.name}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setListDrawerOpen(true)}
          aria-label="打开热身清单"
          className="tap-scale inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
        >
          <ListChecks className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className="tabular-nums">{doneCount}/{items.length}</span>
        </button>
      </div>

      {/* 聚焦跟练卡（iPhone 17 一屏紧凑排布：口诀默认折叠） */}
      {current && (
        <div className="space-y-2">
          <div className="surface-card space-y-2 rounded-2xl p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                    热身 {safeIdx + 1}/{items.length}
                  </span>
                  {current.warmupWeightKg !== undefined && (
                    <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent)]">
                      轻重量 {current.warmupWeightKg} kg
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      pacer.stop();
                      onFinishWarmup();
                    }}
                    className="inline-flex items-center gap-0.5 rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent)]"
                  >
                    <span>跳过进主训</span>
                    <SkipForward className="h-2.5 w-2.5" />
                  </button>
                </div>
                <h2 className="mt-1 truncate text-base font-black tracking-tight">{current.name}</h2>
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  {current.durationSec
                    ? `${current.perSide ? '每侧 ' : ''}${current.durationSec} 秒`
                    : `${current.sets > 1 ? `${current.sets} × ` : ''}${
                        current.perSide
                          ? '每侧 '
                          : current.alternating
                            ? '左右交替 '
                            : ''
                      }${current.reps ?? 10} 次`}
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
                  className="tap-scale inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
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
              variant="compact"
              activePhase={activePhase}
            />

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
                {current.cues.map((cue, idx) => (
                  <li key={idx} className="flex gap-2 leading-relaxed">
                    <span className="font-mono font-bold text-[var(--accent)]">{idx + 1}.</span>
                    <span>{cue}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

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
              nextStepName={guidedNextStepName}
            />
          ) : (
            <div className="surface-card rounded-2xl p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--text-secondary)]">
                  节拍跟练 · {cadence.tempo}
                  {current.perSide ? `（第 ${pacer.side}/2 侧）` : ''}
                </span>
                <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-[11px]">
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

              <div className="mt-2 text-center">
                {pacer.status === 'prep' ? (
                  <div className="py-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--rehab)]">
                      摆好姿势 · 预备开始
                    </div>
                    <div className="tabular-nums mt-0.5 text-5xl font-black text-[var(--rehab)]">
                      {pacer.prepSecLeft}
                    </div>
                  </div>
                ) : pacer.status === 'switch-side' ? (
                  <div className="py-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--timer)]">
                      请换另一侧 · 自动衔接
                    </div>
                    <div className="tabular-nums mt-0.5 text-5xl font-black text-[var(--timer)]">
                      {pacer.switchSecLeft}
                    </div>
                  </div>
                ) : (
                  <div className="py-0.5">
                    <div className="flex items-baseline justify-center gap-2.5">
                      <span
                        className={`rounded-xl px-2.5 py-1 text-xs font-black ${
                          pacer.status === 'running'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {pacer.status === 'idle'
                          ? '待开始'
                          : pacer.status === 'paused'
                            ? '已暂停'
                            : `${pacer.phaseLabel} ${pacer.phaseSecLeft}s`}
                      </span>
                      {alternatingSide && (
                        <span className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5 text-xs font-black text-[var(--text-primary)]">
                          {alternatingSide}侧
                        </span>
                      )}
                      <span className="tabular-nums text-4xl font-black text-[var(--text-primary)]">
                        {pacer.currentRep}
                        <span className="text-base font-bold text-[var(--text-secondary)]">
                          /{pacer.targetReps}
                        </span>
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                        style={{ width: `${pacerProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                {pacer.status === 'idle' ? (
                  <button
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      pacer.start();
                    }}
                    className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] shadow-lg"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>开始跟练（3秒预备）</span>
                  </button>
                ) : pacer.status === 'prep' || pacer.status === 'switch-side' ? (
                  <>
                    <button
                      type="button"
                      onClick={pacer.skipPrep}
                      className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)]"
                    >
                      <FastForward className="h-4 w-4" />
                      <span>跳过等待，立刻开始</span>
                    </button>
                    <button
                      type="button"
                      onClick={pacer.stop}
                      aria-label="重置"
                      className="tap-scale inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={pacer.status === 'running' ? pacer.pause : pacer.resume}
                      className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-elevated)] text-sm font-extrabold"
                    >
                      {pacer.status === 'running' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                      <span>{pacer.status === 'running' ? '暂停' : '继续'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={pacer.stop}
                      aria-label="重置"
                      className="tap-scale inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 热身清单抽屉弹窗：释放主视野一屏不滚，点右上角清单随时一键直勾 */}
      {listDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setListDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="热身清单"
        >
          <div
            className="flex max-h-[80dvh] w-full max-w-md flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black">热身清单（{doneCount}/{items.length}）</h3>
                <p className="text-[11px] text-[var(--text-secondary)]">点击动作跳转，右侧一键直勾</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    pacer.stop();
                    setListDrawerOpen(false);
                    onFinishWarmup();
                  }}
                  className="tap-scale inline-flex items-center gap-1 rounded-xl bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-extrabold text-[var(--accent)]"
                >
                  <span>进入主训</span>
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setListDrawerOpen(false)}
                  aria-label="关闭清单"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] overflow-y-auto">
              {items.map((item, idx) => {
                const ex = EXERCISE_MAP[item.exerciseId] ?? customExercises[item.exerciseId];
                return (
                  <div key={item.id} className="flex items-center gap-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectIdx(idx);
                        setListDrawerOpen(false);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <ExerciseVisual
                        media={resolveExerciseMedia(ex)}
                        name={item.name}
                        kind={ex?.kind}
                        variant="thumb"
                        className="h-10 w-13 shrink-0"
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
                            : `${
                                item.perSide
                                  ? '每侧 '
                                  : item.alternating
                                    ? '左右交替 '
                                    : ''
                              }${item.reps ?? 10} 次`}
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
                      className={`tap-scale inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        item.completed
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
