import { useEffect } from 'react';
import { FastForward, Minus, Pause, Play, Plus, Timer, Wind, X } from 'lucide-react';
import type { AudioCuesApi } from '../../hooks/useAudioCues';
import { useUnifiedStepTimer } from '../../hooks/useUnifiedStepTimer';
import { useAppStore } from '../../stores/useAppStore';
import type { ExerciseDef, ExerciseMedia } from '../../types/models';
import { ExerciseVisual } from '../ExerciseVisual';
import { IdleOrRestImageOverlay } from './ImageRestOverlay';
import { formatClock, type FlashTone } from './RunnerShell';

export interface GuidedVisualTimerProps {
  media?: ExerciseMedia;
  name: string;
  kind?: ExerciseDef['kind'];
  targetTags?: string[];
  stepKey: string;
  mode: 'timed' | 'hold';
  durationSec?: number;
  holdSecPerRep?: number;
  targetReps?: number;
  perSide: boolean;
  enableBreathGuide?: boolean;
  tone?: 'accent' | 'timer' | 'rehab';
  audio: AudioCuesApi;
  onFlash: (tone?: FlashTone) => void;
  onStart?: () => void;
  onComplete: () => void;
  restEndTimestamp?: number;
  stopSignal?: number;
}

/**
 * 统一暗色一体图框 + 点图控计时 / 保持发力组件（用于康复、核心护腰、拉伸、护腰急救、热身及主训计时动作）：
 * - 未启动时展示纯解剖图与居中「点图开始计时 / 保持」药丸（或康复组休大字倒计时），零额外高度
 * - 点图即开跑（3-2-1 预备，若在组休中则自动跳过组休）；预备/换侧点图跳过等待；运行/暂停点图切换
 * - 120ms 计时刷新完全隔离在本组件内，不触发父级 Runner 重渲染
 */
export function GuidedVisualTimer({
  media,
  name,
  kind,
  targetTags,
  stepKey,
  mode,
  durationSec = 30,
  holdSecPerRep = 5,
  targetReps = 10,
  perSide,
  enableBreathGuide = false,
  tone = 'timer',
  audio,
  onFlash,
  onStart,
  onComplete,
  restEndTimestamp,
  stopSignal = 0,
}: GuidedVisualTimerProps) {
  const stretchBreathAudio = useAppStore((s) => s.stretchBreathAudio);
  const setStretchBreathAudio = useAppStore((s) => s.setStretchBreathAudio);

  const timer = useUnifiedStepTimer({
    stepKey,
    mode,
    durationSec,
    holdSecPerRep,
    targetReps,
    perSide,
    enableBreathGuide,
    breathAudioEnabled: stretchBreathAudio,
    audio,
    onFlash,
    onComplete,
  });

  const { stop } = timer;
  useEffect(() => {
    if (stopSignal > 0) {
      stop();
    }
  }, [stopSignal, stop]);

  const accentVar =
    tone === 'rehab' ? 'var(--rehab)' : tone === 'accent' ? 'var(--accent)' : 'var(--timer)';

  const isIdle = timer.status === 'idle' || timer.status === 'done';
  const isWaitState = timer.status === 'prep' || timer.status === 'switch-side';
  const isSwitchTone = timer.status === 'switch-side';
  const showFooter = !isIdle;
  const isRestBorder = isIdle && Boolean(restEndTimestamp);

  const progressPct =
    mode === 'timed'
      ? timer.totalSec > 0
        ? Math.min(100, Math.max(0, ((timer.totalSec - timer.remainingSec) / timer.totalSec) * 100))
        : 0
      : timer.holdTargetReps > 0
        ? Math.min(100, (timer.holdRepsDone / timer.holdTargetReps) * 100)
        : 0;

  const handleImageTap = () => {
    if (isIdle) {
      audio.unlock();
      onStart?.();
      timer.start();
      return;
    }
    if (isWaitState) {
      timer.skipPrep();
      return;
    }
    if (timer.status === 'running') {
      timer.pause();
      return;
    }
    if (timer.status === 'paused') {
      timer.resume();
    }
  };

  const tapAriaLabel = isIdle
    ? mode === 'timed'
      ? '点图开始计时跟练'
      : '点图开始保持跟练'
    : isWaitState
      ? '点图跳过等待立刻开始'
      : timer.status === 'running'
        ? '点图暂停计时'
        : '点图继续计时';

  const idleLabel = mode === 'timed' ? '点图开始计时' : '点图开始保持';
  const idleSubLabel =
    mode === 'timed'
      ? `${perSide ? '每侧 ' : ''}${formatClock(durationSec)}`
      : `${holdSecPerRep}s×${targetReps}次`;

  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-[#0b0c10] transition-colors ${
        isSwitchTone || isRestBorder
          ? 'border-[var(--timer)]/55'
          : showFooter
            ? 'border-[var(--accent)]/45'
            : 'border-[var(--border-subtle)]'
      }`}
      style={
        showFooter && !isSwitchTone
          ? { borderColor: `color-mix(in srgb, ${accentVar} 45%, transparent)` }
          : undefined
      }
    >
      {/* 上部：纯解剖图 + 点图控制 + 轻量状态浮层（运行态零遮挡） */}
      <div className="relative">
        <button
          type="button"
          onClick={handleImageTap}
          aria-label={tapAriaLabel}
          className="tap-scale block w-full text-left"
        >
          <ExerciseVisual
            media={media}
            name={name}
            kind={kind}
            targetTags={targetTags}
            variant="compact"
            activePhase={timer.visualPhase}
            frameless
          />
        </button>

        {isIdle && (
          <IdleOrRestImageOverlay
            restEndTimestamp={restEndTimestamp}
            idleLabel={idleLabel}
            idleSubLabel={idleSubLabel}
            accentVar={accentVar}
          />
        )}

        {isWaitState && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 backdrop-blur-[2px]">
            <div
              className="flex flex-col items-center rounded-2xl border bg-black/75 px-5 py-2.5 text-center shadow-2xl"
              style={{
                borderColor: isSwitchTone
                  ? 'color-mix(in srgb, var(--timer) 60%, transparent)'
                  : `color-mix(in srgb, ${accentVar} 60%, transparent)`,
                color: isSwitchTone ? 'var(--timer)' : accentVar,
              }}
            >
              <span className="text-[11px] font-extrabold tracking-wider">
                {isSwitchTone ? '请换另一侧 · 准备' : '摆好姿势 · 预备'}
              </span>
              <span className="tabular-nums mt-0.5 text-5xl leading-none font-black">
                {isSwitchTone ? timer.switchSecLeft : timer.prepSecLeft}
              </span>
              <span className="mt-1 text-[10px] font-semibold text-zinc-300">点图立刻开始</span>
            </div>
          </div>
        )}

        {timer.status === 'paused' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3.5 py-1.5 text-xs font-extrabold text-zinc-100 shadow-lg backdrop-blur-md">
              <Play className="h-3.5 w-3.5 fill-current" style={{ color: accentVar }} />
              <span>已暂停 · 点图继续</span>
            </div>
          </div>
        )}
      </div>

      {/* 下部：无缝暗色计时 / 保持底栏（开始后展开，点 ✕ 可停止并收起） */}
      {showFooter && (
        <div className="bg-[#12141c] text-xs text-zinc-100">
          <div className="h-[2px] w-full bg-white/10">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${progressPct}%`,
                backgroundColor: isSwitchTone ? 'var(--timer)' : accentVar,
              }}
            />
          </div>

          <div className="space-y-1.5 px-3 py-2">
            {/* 第一行：状态 + 侧别 + 核心倒计时/计次 */}
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex min-w-0 items-center gap-1.5 font-bold"
                style={{
                  color:
                    timer.status === 'paused'
                      ? '#e4e4e7'
                      : isSwitchTone
                        ? 'var(--timer)'
                        : accentVar,
                }}
              >
                <Timer
                  className={`h-4 w-4 shrink-0 ${
                    timer.status !== 'paused' ? 'animate-pulse' : ''
                  }`}
                />
                {timer.status === 'prep' ? (
                  <span className="truncate text-sm font-black">预备 {timer.prepSecLeft}s</span>
                ) : timer.status === 'switch-side' ? (
                  <span className="truncate text-sm font-black">
                    换另一侧 {timer.switchSecLeft}s
                  </span>
                ) : timer.status === 'paused' ? (
                  <span className="truncate text-sm font-black">已暂停</span>
                ) : mode === 'timed' ? (
                  <span className="truncate text-sm font-black">
                    {perSide ? `第 ${timer.side}/2 侧计时` : '倒计时跟练'}
                  </span>
                ) : (
                  <span
                    className={`truncate rounded-lg px-2 py-0.5 text-xs font-black ${
                      timer.holdPhase === 'hold'
                        ? 'bg-white/15 text-zinc-100'
                        : 'bg-white/8 text-zinc-300'
                    }`}
                  >
                    {timer.holdPhase === 'hold'
                      ? `保持发力 ${timer.holdSecLeft}s`
                      : `放松回落 ${timer.holdSecLeft}s`}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-baseline gap-1.5">
                {perSide && mode === 'hold' && (
                  <span className="rounded-lg bg-white/10 px-1.5 py-0.5 text-[10px] font-extrabold text-zinc-200">
                    第 {timer.side}/2 侧
                  </span>
                )}
                {mode === 'timed' ? (
                  <span
                    className="tabular-nums text-xl leading-none font-black tracking-tight"
                    style={{
                      color: timer.status === 'running' ? accentVar : '#f4f4f5',
                    }}
                  >
                    {formatClock(timer.remainingSec)}
                  </span>
                ) : (
                  <span className="tabular-nums text-lg leading-none font-black text-zinc-100">
                    {timer.holdRepsDone}
                    <span className="text-xs font-bold text-zinc-400">
                      /{timer.holdTargetReps}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* 4-6 深呼吸引导条（仅拉伸/减压呼吸运行态，纯 CSS GPU 动画，1Hz 状态更新） */}
            {enableBreathGuide && mode === 'timed' && timer.breath && timer.status === 'running' && (
              <div className="rounded-xl bg-white/6 px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-[var(--timer)]">
                    {timer.breath.phase === 'inhale' ? '鼻吸气 4s' : '慢吐气放松 6s'}
                  </span>
                  <span className="tabular-nums text-zinc-300">{timer.breath.secLeft}s</span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    key={timer.breath.cycleKey}
                    className="h-full w-full origin-left rounded-full bg-[var(--timer)]"
                    style={{
                      animationName:
                        timer.breath.phase === 'inhale'
                          ? 'bodyos-breath-inhale'
                          : 'bodyos-breath-exhale',
                      animationDuration: `${timer.breath.phaseDurationSec}s`,
                      animationTimingFunction: 'linear',
                      animationFillMode: 'forwards',
                      animationDelay: `-${timer.breath.animOffsetMs}ms`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* 第二行：紧凑调时/呼吸开关 + 暂停/收起 */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                {mode === 'timed' && !isWaitState && (
                  <>
                    <button
                      type="button"
                      onClick={() => timer.adjustSec(-10)}
                      aria-label="减少 10 秒"
                      className="tap-scale inline-flex h-8 items-center gap-0.5 rounded-xl bg-white/10 px-2 text-[11px] font-extrabold text-zinc-200"
                    >
                      <Minus className="h-3 w-3" />
                      <span>10s</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => timer.adjustSec(10)}
                      aria-label="增加 10 秒"
                      className="tap-scale inline-flex h-8 items-center gap-0.5 rounded-xl bg-white/10 px-2 text-[11px] font-extrabold text-zinc-200"
                    >
                      <Plus className="h-3 w-3" />
                      <span>10s</span>
                    </button>
                  </>
                )}
                {enableBreathGuide && mode === 'timed' && (
                  <button
                    type="button"
                    onClick={() => void setStretchBreathAudio(!stretchBreathAudio)}
                    className={`tap-scale inline-flex h-8 items-center gap-1 rounded-xl px-2 text-[11px] font-bold transition-colors ${
                      stretchBreathAudio
                        ? 'bg-[var(--timer-soft)] text-[var(--timer)]'
                        : 'bg-white/10 text-zinc-400'
                    }`}
                  >
                    <Wind className="h-3 w-3" />
                    <span>呼吸音 {stretchBreathAudio ? '开' : '关'}</span>
                  </button>
                )}
                {mode === 'hold' && (
                  <span className="truncate text-[11px] font-semibold text-zinc-400">
                    每次保持 {holdSecPerRep}s · 放松 2s
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {isWaitState ? (
                  <button
                    type="button"
                    onClick={timer.skipPrep}
                    className="tap-scale inline-flex h-8 items-center gap-1 rounded-xl bg-white/12 px-2.5 text-[11px] font-black text-zinc-100"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    <span>立刻开始</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={timer.status === 'running' ? timer.pause : timer.resume}
                    aria-label={timer.status === 'running' ? '暂停计时' : '继续计时'}
                    className="tap-scale inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/12 text-zinc-100"
                  >
                    {timer.status === 'running' ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={timer.stop}
                  aria-label="停止并收起计时器"
                  className="tap-scale inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-zinc-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
