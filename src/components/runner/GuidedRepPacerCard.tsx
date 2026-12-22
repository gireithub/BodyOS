import { useEffect } from 'react';
import { FastForward, Pause, Play, RotateCcw } from 'lucide-react';
import type { WarmupCadence } from '../../domain/flowGuidance';
import type { AudioCuesApi } from '../../hooks/useAudioCues';
import { useGuidedRepPacer, type PacerSpeed } from '../../hooks/useGuidedRepPacer';
import type { FlashTone } from './RunnerShell';

export interface GuidedRepPacerCardProps {
  stepKey: string;
  targetReps: number;
  perSide: boolean;
  cadence: WarmupCadence;
  note?: string;
  tone?: 'timer' | 'rehab' | 'accent';
  audio: AudioCuesApi;
  onFlash: (tone?: FlashTone) => void;
  onVisualPhaseChange?: (phase: 'idle' | 'start' | 'peak') => void;
  onComplete: () => void;
  autoStart?: boolean;
  onAutoStartConsumed?: () => void;
  nextStepName?: string;
}

const SPEED_OPTIONS: Array<{ value: PacerSpeed; label: string }> = [
  { value: 0.75, label: '偏慢' },
  { value: 1, label: '标准' },
  { value: 1.25, label: '偏快' },
];

/**
 * 隔离重渲染的康复计次节拍跟练卡：
 * 100ms 节拍刷新完全局限于本组件内部，绝不触发整个 RehabRunner 重渲染。
 */
export function GuidedRepPacerCard({
  stepKey,
  targetReps,
  perSide,
  cadence,
  note,
  tone = 'rehab',
  audio,
  onFlash,
  onVisualPhaseChange,
  onComplete,
  autoStart = false,
  onAutoStartConsumed,
  nextStepName,
}: GuidedRepPacerCardProps) {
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
    autoStart,
    onAutoStartConsumed,
    nextStepName,
  });

  useEffect(() => {
    onVisualPhaseChange?.(pacer.visualPhase);
  }, [pacer.visualPhase, onVisualPhaseChange]);

  const accentVar =
    tone === 'rehab' ? 'var(--rehab)' : tone === 'accent' ? 'var(--accent)' : 'var(--timer)';
  const accentFgVar =
    tone === 'rehab'
      ? 'var(--rehab-fg)'
      : tone === 'accent'
        ? 'var(--accent-fg)'
        : 'var(--timer-fg)';

  const progressPct =
    pacer.targetReps > 0 ? Math.min(100, (pacer.currentRep / pacer.targetReps) * 100) : 0;

  return (
    <div className="surface-card rounded-2xl p-3">
      {/* 顶部状态标签与三档调速 */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[var(--text-secondary)]">
          节拍跟练 · {cadence.tempo}
          {perSide ? `（第 ${pacer.side}/2 侧）` : ''}
        </span>

        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-[11px]">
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
                    : { color: 'var(--text-secondary)' }
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 核心大字视觉区 */}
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
            <div className="flex items-baseline justify-center gap-3">
              <span
                className={`rounded-2xl px-3 py-1 text-sm font-black ${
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
              <span className="tabular-nums text-4xl font-black text-[var(--text-primary)]">
                {pacer.currentRep}
                <span className="text-lg font-bold text-[var(--text-secondary)]">
                  /{pacer.targetReps}
                </span>
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{ width: `${progressPct}%`, backgroundColor: accentVar }}
              />
            </div>
          </div>
        )}
      </div>

      {note && (
        <p className="mt-2 rounded-xl bg-[var(--bg-page)] px-3 py-1.5 text-[11px] leading-snug text-[var(--text-secondary)]">
          {note}
        </p>
      )}

      {/* 大触控控制栏（44px+） */}
      <div className="mt-2.5 flex items-center gap-2">
        {pacer.status === 'idle' ? (
          <button
            type="button"
            onClick={() => {
              audio.unlock();
              pacer.start();
            }}
            className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-black shadow-lg"
            style={{ backgroundColor: accentVar, color: accentFgVar }}
          >
            <Play className="h-4 w-4 fill-current" />
            <span>开始跟练（3秒预备）</span>
          </button>
        ) : pacer.status === 'prep' || pacer.status === 'switch-side' ? (
          <>
            <button
              type="button"
              onClick={pacer.skipPrep}
              className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-black"
              style={{ backgroundColor: accentVar, color: accentFgVar }}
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
              className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-black"
              style={{
                backgroundColor: pacer.status === 'paused' ? accentVar : 'var(--bg-elevated)',
                color: pacer.status === 'paused' ? accentFgVar : 'var(--text-primary)',
              }}
            >
              {pacer.status === 'running' ? (
                <>
                  <Pause className="h-4 w-4" />
                  <span>暂停</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>继续</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={pacer.stop}
              aria-label="重置节拍"
              className="tap-scale inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
