import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import type { AudioCuesApi } from '../../hooks/useAudioCues';
import { useTempoMetronome } from '../../hooks/useTempoMetronome';
import type {
  DraftMainExercise,
  ExerciseDef,
  ExerciseMedia,
  TechniqueKind,
} from '../../types/models';
import { ExerciseVisual } from '../ExerciseVisual';
import type { FlashTone } from './RunnerShell';

/**
 * 一体化暗色图框 + 点图控主训节拍器：
 * - 上部为纯解剖大图：点图直接开始 3-2-1 预备、预备/换侧点图跳过等待立刻开始、运行/暂停点图切换暂停与继续
 * - 未启动时居中轻叠「点图开始节拍」毛玻璃提示，运行中零遮挡并同步双格起始/顶峰高亮
 * - 开始后下部无缝展开暗色节拍底栏（含重来与 ✕ 停止收起）；100ms 计时推进完全隔离在本组件内
 */
export function MainVisualStage({
  media,
  name,
  kind,
  targetTags,
  isTimed,
  metronomeDefault = false,
  isResting,
  exerciseKey,
  setKey,
  setIdx,
  hasPendingSet,
  tempo,
  tempoStart,
  technique,
  targetReps,
  repUnit,
  toFailure,
  switchSideSec,
  audio,
  onFlash,
  onMetronomeSetDone,
  onMetronomeSetRestart,
  stopSignal = 0,
}: {
  media?: ExerciseMedia;
  name: string;
  kind?: ExerciseDef['kind'];
  targetTags?: string[];
  isTimed: boolean;
  metronomeDefault?: boolean;
  isResting: boolean;
  exerciseKey: string;
  setKey: string;
  setIdx: number;
  hasPendingSet: boolean;
  tempo: string;
  tempoStart: 'eccentric' | 'concentric';
  technique?: TechniqueKind;
  targetReps: number;
  repUnit: DraftMainExercise['repUnit'];
  toFailure: boolean;
  switchSideSec: number;
  audio: AudioCuesApi;
  onFlash?: (tone?: FlashTone) => void;
  onMetronomeSetDone?: (setKey: string) => void;
  onMetronomeSetRestart?: (setKey: string) => void;
  stopSignal?: number;
}) {
  const [dismissedForExercise, setDismissedForExercise] = useState(false);

  useEffect(() => {
    setDismissedForExercise(false);
  }, [exerciseKey]);

  const active = !isTimed && !isResting && hasPendingSet;
  const display = useTempoMetronome({
    metronomeOn: !isTimed,
    enabled: active,
    exerciseKey,
    setKey,
    tempo,
    tempoStart,
    technique,
    targetReps,
    repUnit,
    toFailure,
    switchSideSec,
    audio,
    onFlash,
  });

  const { stop } = display;
  useEffect(() => {
    if (stopSignal > 0) {
      stop();
    }
  }, [stopSignal, stop]);

  const notifiedDoneSetKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (display.status === 'done') {
      if (notifiedDoneSetKeyRef.current !== setKey) {
        notifiedDoneSetKeyRef.current = setKey;
        onMetronomeSetDone?.(setKey);
      }
    } else if (notifiedDoneSetKeyRef.current === setKey) {
      notifiedDoneSetKeyRef.current = null;
      onMetronomeSetRestart?.(setKey);
    }
  }, [display.status, setKey, onMetronomeSetDone, onMetronomeSetRestart]);

  const handleStop = () => {
    setDismissedForExercise(true);
    display.stop();
  };

  const handleRestart = () => {
    onMetronomeSetRestart?.(setKey);
    display.restart();
  };

  const showFooter =
    !isTimed &&
    (display.armed ||
      display.status !== 'idle' ||
      (Boolean(metronomeDefault) && !dismissedForExercise));

  const resolvedVisualPhase: 'idle' | 'start' | 'peak' =
    !isTimed && active ? display.visualPhase : 'idle';

  const isWaitState =
    display.status === 'prep' ||
    display.status === 'switch-side' ||
    (display.status === 'paused' &&
      (display.pausedFrom === 'prep' || display.pausedFrom === 'switch-side'));
  const isSwitchTone =
    active &&
    (display.status === 'switch-side' ||
      (display.status === 'paused' && display.pausedFrom === 'switch-side'));
  const isDone = active && display.status === 'done';
  const showTransitionOverlay =
    active && (display.status === 'prep' || display.status === 'switch-side');
  const isSwitchOverlay = display.status === 'switch-side';
  const showIdleHint = active && display.status === 'idle';
  const showPausedOverlay = active && display.status === 'paused';

  const showActiveHud = active && display.status !== 'idle';
  const progressPct =
    showActiveHud && display.targetReps > 0
      ? Math.min(100, Math.round((display.currentRep / display.targetReps) * 100))
      : 0;

  const canTapToPace = active && display.status !== 'done';

  const handleImageTap = () => {
    if (!canTapToPace) return;
    if (display.status === 'idle') {
      setDismissedForExercise(false);
      display.start();
      return;
    }
    if (display.status === 'prep' || display.status === 'switch-side') {
      display.skipWait();
      return;
    }
    if (display.status === 'running') {
      display.pause();
      return;
    }
    if (display.status === 'paused') {
      display.resume();
    }
  };

  const tapAriaLabel = !canTapToPace
    ? name
    : display.status === 'idle'
      ? '点图开始节拍'
      : display.status === 'prep' || display.status === 'switch-side'
        ? '点图跳过等待立刻开始'
        : display.status === 'running'
          ? '点图暂停节拍'
          : '点图继续节拍';

  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-[#0b0c10] transition-colors ${
        isSwitchTone
          ? 'border-[var(--timer)]/55'
          : isDone
            ? 'border-[var(--accent)]/70'
            : showFooter && display.active
              ? 'border-[var(--accent)]/45'
              : 'border-[var(--border-subtle)]'
      }`}
    >
      <div className="relative">
        <button
          type="button"
          onClick={handleImageTap}
          disabled={!canTapToPace}
          aria-label={tapAriaLabel}
          className="tap-scale block w-full text-left disabled:cursor-default"
        >
          <ExerciseVisual
            media={media}
            name={name}
            kind={kind}
            targetTags={targetTags}
            variant="compact"
            activePhase={resolvedVisualPhase}
            frameless
          />
        </button>

        {showIdleHint && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-extrabold text-zinc-100 shadow-lg backdrop-blur-md">
              <Play className="h-3.5 w-3.5 fill-current text-[var(--accent)]" />
              <span>点图开始节拍</span>
              <span className="font-mono text-[11px] font-semibold text-zinc-300">{tempo}</span>
            </div>
          </div>
        )}

        {showTransitionOverlay && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 backdrop-blur-[2px]">
            <div
              className={`flex flex-col items-center rounded-2xl border px-5 py-2.5 text-center shadow-2xl ${
                isSwitchOverlay
                  ? 'border-[var(--timer)]/60 bg-black/75 text-[var(--timer)]'
                  : 'border-[var(--accent)]/60 bg-black/75 text-[var(--accent)]'
              }`}
            >
              <span className="text-[11px] font-extrabold tracking-wider">
                {isSwitchOverlay ? '换另一侧 · 准备' : '摆好姿势 · 预备'}
              </span>
              <span className="tabular-nums mt-0.5 text-5xl leading-none font-black">
                {isSwitchOverlay ? display.switchSecLeft : display.prepSecLeft}
              </span>
              <span className="mt-1 text-[10px] font-semibold text-zinc-300">点图立刻开始</span>
            </div>
          </div>
        )}

        {showPausedOverlay && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3.5 py-1.5 text-xs font-extrabold text-zinc-100 shadow-lg backdrop-blur-md">
              <Play className="h-3.5 w-3.5 fill-current text-[var(--accent)]" />
              <span>已暂停 · 点图继续</span>
            </div>
          </div>
        )}
      </div>

      {showFooter && (
        <div className="bg-[#12141c] text-xs text-zinc-100">
          {showActiveHud ? (
            <div className="h-[2px] w-full bg-white/10">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: isSwitchTone ? 'var(--timer)' : 'var(--accent)',
                }}
              />
            </div>
          ) : (
            <div className="h-px w-full bg-white/10" />
          )}

          {isResting ? (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-zinc-300">
              <div className="flex min-w-0 items-center gap-1.5 font-bold">
                <Activity className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                <span className="truncate">节拍器已随组休自动暂停</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="font-mono text-[11px] text-zinc-400">{tempo}</span>
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="停止并收起节拍器"
                  className="tap-scale inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-zinc-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : !hasPendingSet ? (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-[var(--accent)]">
              <div className="flex min-w-0 items-center gap-1.5 font-bold">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">本动作全部组次已完成</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="font-mono text-[11px] opacity-80">{tempo}</span>
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="收起节拍器"
                  className="tap-scale inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-zinc-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : display.status === 'idle' ? (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5">
              <div className="flex min-w-0 items-center gap-1.5 font-bold text-zinc-100">
                <Activity className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span className="truncate">第 {setIdx + 1} 组节拍</span>
                <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-300">
                  {tempo}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setDismissedForExercise(false);
                    display.start();
                  }}
                  className="tap-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-[var(--accent)] px-3 text-xs font-black text-[var(--accent-fg)] shadow-xs"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>开始（3s）</span>
                </button>
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="收起节拍器"
                  className="tap-scale inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-zinc-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`flex min-w-0 items-center gap-1.5 font-bold ${
                    isSwitchTone ? 'text-[var(--timer)]' : 'text-[var(--accent)]'
                  }`}
                >
                  <Activity
                    className={`h-4 w-4 shrink-0 ${display.active ? 'animate-pulse' : ''}`}
                  />
                  {display.status === 'prep' ? (
                    <span className="truncate text-sm font-black">
                      预备 {display.prepSecLeft}s
                    </span>
                  ) : display.status === 'switch-side' ? (
                    <span className="truncate text-sm font-black">
                      换另一侧 {display.switchSecLeft}s
                    </span>
                  ) : display.status === 'paused' ? (
                    <span className="truncate text-sm font-black text-zinc-200">
                      已暂停
                      {display.pausedFrom === 'switch-side'
                        ? ` · 换侧 ${display.switchSecLeft}s`
                        : display.pausedFrom === 'prep'
                          ? ` · 预备 ${display.prepSecLeft}s`
                          : ''}
                    </span>
                  ) : isDone ? (
                    <span className="truncate text-sm font-black">本组已做完 · 请点下方打勾</span>
                  ) : (
                    <span className="truncate text-sm font-black">
                      {display.phaseLabel} {display.phaseSecLeft}s
                    </span>
                  )}

                  {display.alternatingSide && (
                    <span className="shrink-0 rounded-lg bg-white/12 px-1.5 py-0.5 text-[11px] font-black text-zinc-100">
                      {display.alternatingSide}侧
                    </span>
                  )}
                  {toFailure && display.targetReached && (
                    <span className="shrink-0 rounded-lg bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-black text-[var(--accent-fg)]">
                      已达标
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-baseline gap-1.5">
                  {repUnit === 'per-side' && (
                    <span className="rounded-lg bg-white/10 px-1.5 py-0.5 text-[10px] font-extrabold text-zinc-200">
                      第 {display.side}/2 侧
                    </span>
                  )}
                  <span className="tabular-nums text-lg leading-none font-black text-zinc-100">
                    {display.currentRep}
                    <span className="text-xs font-bold text-zinc-400">
                      /{toFailure ? `≥${display.targetReps}` : display.targetReps}
                    </span>
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-zinc-400">
                  <span>第 {setIdx + 1} 组</span>
                  <span>·</span>
                  <span className="font-mono">{tempo}</span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {repUnit === 'per-side' &&
                    toFailure &&
                    display.side === 1 &&
                    display.targetReached &&
                    (display.status === 'running' || display.status === 'paused') && (
                      <button
                        type="button"
                        onClick={display.switchSideNow}
                        className="tap-scale inline-flex h-8 items-center gap-1 rounded-xl bg-[var(--timer)] px-2.5 text-[11px] font-black text-[var(--timer-fg)] shadow-xs"
                      >
                        <span>换另一侧</span>
                      </button>
                    )}
                  {isWaitState && (
                    <button
                      type="button"
                      onClick={display.skipWait}
                      className="tap-scale inline-flex h-8 items-center gap-1 rounded-xl bg-white/12 px-2.5 text-[11px] font-black text-zinc-100"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      <span>立刻开始</span>
                    </button>
                  )}
                  {!isDone && (
                    <button
                      type="button"
                      onClick={display.status === 'paused' ? display.resume : display.pause}
                      aria-label={display.status === 'paused' ? '继续节拍器' : '暂停节拍器'}
                      className="tap-scale inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/12 text-zinc-100"
                    >
                      {display.status === 'paused' ? (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Pause className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRestart}
                    aria-label="重新开始本组节拍"
                    className="tap-scale inline-flex h-8 items-center gap-1 rounded-xl bg-white/10 px-2 text-[11px] font-bold text-zinc-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {isDone && <span>重来</span>}
                  </button>
                  <button
                    type="button"
                    onClick={handleStop}
                    aria-label="停止并收起节拍器"
                    className="tap-scale inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-zinc-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
