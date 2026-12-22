import { useEffect } from 'react';
import { Activity, FastForward, Pause, Play, X } from 'lucide-react';
import type { WarmupCadence } from '../../domain/flowGuidance';
import type { AudioCuesApi } from '../../hooks/useAudioCues';
import { useGuidedRepPacer, type PacerSpeed } from '../../hooks/useGuidedRepPacer';
import type { ExerciseDef, ExerciseMedia } from '../../types/models';
import { ExerciseVisual } from '../ExerciseVisual';
import type { FlashTone } from './RunnerShell';

export interface GuidedVisualPacerProps {
  media?: ExerciseMedia;
  name: string;
  kind?: ExerciseDef['kind'];
  targetTags?: string[];
  stepKey: string;
  targetReps: number;
  perSide: boolean;
  alternating?: boolean;
  cadence: WarmupCadence;
  note?: string;
  tone?: 'accent' | 'timer' | 'rehab';
  audio: AudioCuesApi;
  onFlash: (tone?: FlashTone) => void;
  onStart?: () => void;
  onComplete: () => void;
  nextStepName?: string;
  stopSignal?: number;
}

const SPEED_OPTIONS: Array<{ value: PacerSpeed; label: string }> = [
  { value: 0.75, label: '偏慢' },
  { value: 1, label: '标准' },
  { value: 1.25, label: '偏快' },
];

/**
 * 统一暗色一体图框 + 点图控节拍组件（用于热身、拉伸、康复的计次动作）：
 * - 未启动时展示纯解剖图与居中半透明「点图开始节拍」提示，零额外高度
 * - 点图即开跑（3-2-1 预备）；预备/换侧点图跳过等待立刻开始；运行/暂停点图切换暂停与继续
 * - 100ms 节拍刷新完全隔离在本组件内，不触发父级 Runner 重渲染
 */
export function GuidedVisualPacer({
  media,
  name,
  kind,
  targetTags,
  stepKey,
  targetReps,
  perSide,
  alternating = false,
  cadence,
  note,
  tone = 'accent',
  audio,
  onFlash,
  onStart,
  onComplete,
  nextStepName,
  stopSignal = 0,
}: GuidedVisualPacerProps) {
  const pacer = useGuidedRepPacer({
    stepKey,
    targetReps,
    perSide,
    cadence,
    onSetComplete: () => {
      onFlash('accent');
      onComplete();
    },
    playPrepBeat: audio.playPrepBeat,
    playStartCue: audio.playStartCue,
    playMetronomePhase: audio.playMetronomePhase,
    playSwitchSide: audio.playSwitchSide,
    playRestDone: audio.playRestDone,
    playSetComplete: audio.playSetComplete,
    playLastRepsCue: audio.playLastRepsCue,
    playRepTick: audio.playRepTick,
    nextStepName,
  });

  const { stop } = pacer;
  useEffect(() => {
    if (stopSignal > 0) {
      stop();
    }
  }, [stopSignal, stop]);

  const accentVar =
    tone === 'rehab' ? 'var(--rehab)' : tone === 'timer' ? 'var(--timer)' : 'var(--accent)';
  const accentFgVar =
    tone === 'rehab'
      ? 'var(--rehab-fg)'
      : tone === 'timer'
        ? 'var(--timer-fg)'
        : 'var(--accent-fg)';

  const isWaitState = pacer.status === 'prep' || pacer.status === 'switch-side';
  const isSwitchTone = pacer.status === 'switch-side';
  const showFooter = pacer.status !== 'idle';
  const progressPct =
    pacer.targetReps > 0 ? Math.min(100, Math.round((pacer.currentRep / pacer.targetReps) * 100)) : 0;
  const alternatingSide =
    alternating && pacer.status !== 'idle'
      ? pacer.currentRep % 2 === 0
        ? '左'
        : '右'
      : null;

  const handleImageTap = () => {
    if (pacer.status === 'idle') {
      audio.unlock();
      onStart?.();
      pacer.start();
      return;
    }
    if (pacer.status === 'prep' || pacer.status === 'switch-side') {
      pacer.skipPrep();
      return;
    }
    if (pacer.status === 'running') {
      pacer.pause();
      return;
    }
    if (pacer.status === 'paused') {
      pacer.resume();
    }
  };

  const tapAriaLabel =
    pacer.status === 'idle'
      ? '点图开始节拍跟练'
      : isWaitState
        ? '点图跳过等待立刻开始'
        : pacer.status === 'running'
          ? '点图暂停节拍'
          : '点图继续节拍';

  return (
    <div className="space-y-1.5">
      <div
        className={`overflow-hidden rounded-2xl border bg-[#0b0c10] transition-colors ${
          isSwitchTone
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
              activePhase={pacer.visualPhase}
              frameless
            />
          </button>

          {pacer.status === 'idle' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-extrabold text-zinc-100 shadow-lg backdrop-blur-md">
                <Play className="h-3.5 w-3.5 fill-current" style={{ color: accentVar }} />
                <span>点图开始节拍</span>
                <span className="font-mono text-[11px] font-semibold text-zinc-300">
                  {cadence.tempo}
                </span>
              </div>
            </div>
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
                  {isSwitchTone ? pacer.switchSecLeft : pacer.prepSecLeft}
                </span>
                <span className="mt-1 text-[10px] font-semibold text-zinc-300">
                  点图立刻开始
                </span>
              </div>
            </div>
          )}

          {pacer.status === 'paused' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3.5 py-1.5 text-xs font-extrabold text-zinc-100 shadow-lg backdrop-blur-md">
                <Play className="h-3.5 w-3.5 fill-current" style={{ color: accentVar }} />
                <span>已暂停 · 点图继续</span>
              </div>
            </div>
          )}
        </div>

        {/* 下部：无缝暗色节拍底栏（开始后展开，点 ✕ 可停止并收起） */}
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
              {/* 第一行：阶段状态 + 侧别提示 + 计次 */}
              <div className="flex items-center justify-between gap-2">
                <div
                  className="flex min-w-0 items-center gap-1.5 font-bold"
                  style={{
                    color:
                      pacer.status === 'paused'
                        ? '#e4e4e7'
                        : isSwitchTone
                          ? 'var(--timer)'
                          : accentVar,
                  }}
                >
                  <Activity
                    className={`h-4 w-4 shrink-0 ${
                      pacer.status !== 'paused' ? 'animate-pulse' : ''
                    }`}
                  />
                  {pacer.status === 'prep' ? (
                    <span className="truncate text-sm font-black">预备 {pacer.prepSecLeft}s</span>
                  ) : pacer.status === 'switch-side' ? (
                    <span className="truncate text-sm font-black">
                      换另一侧 {pacer.switchSecLeft}s
                    </span>
                  ) : pacer.status === 'paused' ? (
                    <span className="truncate text-sm font-black">已暂停</span>
                  ) : (
                    <span className="truncate text-sm font-black">
                      {pacer.phaseLabel} {pacer.phaseSecLeft}s
                    </span>
                  )}

                  {alternatingSide && (
                    <span className="shrink-0 rounded-lg bg-white/12 px-1.5 py-0.5 text-[11px] font-black text-zinc-100">
                      {alternatingSide}侧
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-baseline gap-1.5">
                  {perSide && (
                    <span className="rounded-lg bg-white/10 px-1.5 py-0.5 text-[10px] font-extrabold text-zinc-200">
                      第 {pacer.side}/2 侧
                    </span>
                  )}
                  <span className="tabular-nums text-lg leading-none font-black text-zinc-100">
                    {pacer.currentRep}
                    <span className="text-xs font-bold text-zinc-400">/{pacer.targetReps}</span>
                  </span>
                </div>
              </div>

              {/* 第二行：三档调速 + 紧凑控制按钮 + 收起 */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-white/10 p-0.5 text-[11px]">
                  {SPEED_OPTIONS.map((opt) => {
                    const active = pacer.speed === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => pacer.setSpeed(opt.value)}
                        className="rounded-lg px-2 py-0.5 font-bold transition-colors"
                        style={
                          active
                            ? { backgroundColor: accentVar, color: accentFgVar }
                            : { color: '#a1a1aa' }
                        }
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {isWaitState ? (
                    <button
                      type="button"
                      onClick={pacer.skipPrep}
                      className="tap-scale inline-flex h-8 items-center gap-1 rounded-xl bg-white/12 px-2.5 text-[11px] font-black text-zinc-100"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      <span>立刻开始</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={pacer.status === 'running' ? pacer.pause : pacer.resume}
                      aria-label={pacer.status === 'running' ? '暂停节拍' : '继续节拍'}
                      className="tap-scale inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/12 text-zinc-100"
                    >
                      {pacer.status === 'running' ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={pacer.stop}
                    aria-label="停止并收起节拍器"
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

      {note && (
        <p className="rounded-xl bg-[var(--bg-page)] px-3 py-1.5 text-[11px] leading-snug text-[var(--text-secondary)]">
          {note}
        </p>
      )}
    </div>
  );
}
