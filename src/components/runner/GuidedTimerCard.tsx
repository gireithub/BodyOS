import { useEffect } from 'react';
import {
  FastForward,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Wind,
} from 'lucide-react';
import { useUnifiedStepTimer } from '../../hooks/useUnifiedStepTimer';
import { useAppStore } from '../../stores/useAppStore';
import type { AudioCuesApi } from '../../hooks/useAudioCues';
import { formatClock, type FlashTone } from './RunnerShell';

export interface GuidedTimerCardProps {
  stepKey: string;
  mode: 'timed' | 'hold';
  durationSec?: number;
  holdSecPerRep?: number;
  targetReps?: number;
  perSide: boolean;
  enableBreathGuide?: boolean;
  tone?: 'timer' | 'rehab' | 'accent';
  audio: AudioCuesApi;
  onFlash: (tone?: FlashTone) => void;
  onVisualPhaseChange?: (phase: 'idle' | 'start' | 'peak') => void;
  onStart?: () => void;
  onComplete: () => void;
  autoStart?: boolean;
  onAutoStartConsumed?: () => void;
  nextStepName?: string;
}

/**
 * 隔离重渲染的统一计时/保持卡片：
 * 120ms 计时刷新完全局限于本组件内部，绝不触发整个 Runner 重渲染。
 */
export function GuidedTimerCard({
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
  onVisualPhaseChange,
  onStart,
  onComplete,
  autoStart = false,
  onAutoStartConsumed,
  nextStepName,
}: GuidedTimerCardProps) {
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
    autoStart,
    onAutoStartConsumed,
    nextStepName,
  });

  useEffect(() => {
    onVisualPhaseChange?.(timer.visualPhase);
  }, [timer.visualPhase, onVisualPhaseChange]);

  const accentVar =
    tone === 'rehab' ? 'var(--rehab)' : tone === 'accent' ? 'var(--accent)' : 'var(--timer)';
  const accentFgVar =
    tone === 'rehab' ? 'var(--rehab-fg)' : tone === 'accent' ? 'var(--accent-fg)' : 'var(--timer-fg)';

  const progressPct =
    mode === 'timed'
      ? timer.totalSec > 0
        ? Math.min(100, Math.max(0, ((timer.totalSec - timer.remainingSec) / timer.totalSec) * 100))
        : 0
      : timer.holdTargetReps > 0
        ? Math.min(100, (timer.holdRepsDone / timer.holdTargetReps) * 100)
        : 0;

  return (
    <div className="surface-card rounded-2xl p-3">
      {/* 顶部状态标签 */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[var(--text-secondary)]">
          {mode === 'timed'
            ? perSide
              ? `计时 · 第 ${timer.side}/2 侧`
              : '倒计时跟练'
            : `保持发力 · 每次 ${holdSecPerRep}s × ${targetReps} 次${perSide ? `（第 ${timer.side}/2 侧）` : ''}`}
        </span>

        {enableBreathGuide && mode === 'timed' && (
          <button
            type="button"
            onClick={() => void setStretchBreathAudio(!stretchBreathAudio)}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
              stretchBreathAudio
                ? 'bg-[var(--timer-soft)] text-[var(--timer)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            <Wind className="h-3 w-3" />
            <span>呼吸音 {stretchBreathAudio ? '开' : '关'}</span>
          </button>
        )}
      </div>

      {/* 核心大字视觉区 */}
      <div className="mt-2 text-center">
        {timer.status === 'prep' ? (
          <div className="py-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--rehab)]">
              摆好姿势 · 预备开始
            </div>
            <div className="tabular-nums mt-0.5 text-5xl font-black text-[var(--rehab)]">
              {timer.prepSecLeft}
            </div>
          </div>
        ) : timer.status === 'switch-side' ? (
          <div className="py-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--timer)]">
              请换另一侧 · 自动衔接
            </div>
            <div className="tabular-nums mt-0.5 text-5xl font-black text-[var(--timer)]">
              {timer.switchSecLeft}
            </div>
          </div>
        ) : mode === 'timed' ? (
          <div className="py-0.5">
            <div
              className="tabular-nums text-5xl font-black tracking-tight"
              style={{ color: timer.status === 'running' ? accentVar : 'var(--text-primary)' }}
            >
              {formatClock(timer.remainingSec)}
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{ width: `${progressPct}%`, backgroundColor: accentVar }}
              />
            </div>
          </div>
        ) : (
          <div className="py-0.5">
            <div className="flex items-baseline justify-center gap-3">
              <span
                className={`rounded-2xl px-3 py-1 text-sm font-black ${
                  timer.status === 'running' && timer.holdPhase === 'hold'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {timer.status === 'idle'
                  ? '待开始'
                  : timer.status === 'paused'
                    ? '已暂停'
                    : timer.status === 'done'
                      ? '本组已完成'
                      : timer.holdPhase === 'hold'
                        ? `保持发力 ${timer.holdSecLeft}s`
                        : `放松回落 ${timer.holdSecLeft}s`}
              </span>
              <span className="tabular-nums text-4xl font-black text-[var(--text-primary)]">
                {timer.holdRepsDone}
                <span className="text-lg font-bold text-[var(--text-secondary)]">
                  /{timer.holdTargetReps}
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

      {/* 4-6 深呼吸引导条 */}
      {timer.breath && timer.status === 'running' && (
        <div className="mt-2 rounded-xl bg-[var(--bg-page)] px-3 py-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-[var(--timer)]">
              {timer.breath.phase === 'inhale' ? '鼻吸气 4s' : '慢吐气放松 6s'}
            </span>
            <span className="tabular-nums text-[var(--text-secondary)]">{timer.breath.secLeft}s</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full bg-[var(--timer)] transition-all duration-150"
              style={{ width: `${timer.breath.progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* 大触控控制栏（44px+） */}
      <div className="mt-2.5 flex items-center gap-2">
        {timer.status === 'idle' || timer.status === 'done' ? (
          <button
            type="button"
            onClick={() => {
              onStart?.();
              timer.start();
            }}
            className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-black shadow-lg"
            style={{ backgroundColor: accentVar, color: accentFgVar }}
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{timer.status === 'done' ? '再来一次' : '开始跟练（3秒预备）'}</span>
          </button>
        ) : timer.status === 'prep' || timer.status === 'switch-side' ? (
          <>
            <button
              type="button"
              onClick={timer.skipPrep}
              className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-black"
              style={{ backgroundColor: accentVar, color: accentFgVar }}
            >
              <FastForward className="h-4 w-4" />
              <span>跳过等待，立刻开始</span>
            </button>
            <button
              type="button"
              onClick={timer.stop}
              aria-label="重置"
              className="tap-scale inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </>
        ) : (
          <>
            {mode === 'timed' && (
              <button
                type="button"
                onClick={() => timer.adjustSec(-10)}
                aria-label="减少 10 秒"
                className="tap-scale inline-flex h-11 min-w-[52px] items-center justify-center gap-0.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-extrabold text-[var(--text-primary)]"
              >
                <Minus className="h-3.5 w-3.5" />
                <span>10s</span>
              </button>
            )}

            <button
              type="button"
              onClick={timer.status === 'running' ? timer.pause : timer.resume}
              className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-black"
              style={{
                backgroundColor: timer.status === 'paused' ? accentVar : 'var(--bg-elevated)',
                color: timer.status === 'paused' ? accentFgVar : 'var(--text-primary)',
              }}
            >
              {timer.status === 'running' ? (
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

            {mode === 'timed' && (
              <button
                type="button"
                onClick={() => timer.adjustSec(10)}
                aria-label="增加 10 秒"
                className="tap-scale inline-flex h-11 min-w-[52px] items-center justify-center gap-0.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-extrabold text-[var(--text-primary)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>10s</span>
              </button>
            )}

            <button
              type="button"
              onClick={timer.stop}
              aria-label="重置计时"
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
