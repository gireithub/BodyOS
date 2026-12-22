import { Play } from 'lucide-react';
import { useDriftFreeTimer } from '../../hooks/useDriftFreeTimer';
import { formatClock } from './RunnerShell';

/**
 * 隔离重渲染的组休居中大字浮层：
 * - 仅用于视觉展示，绝不传 onComplete 给 useDriftFreeTimer，避免与底部 Dock 重复播报 Rest over
 */
export function ImageRestOverlay({
  restEndTimestamp,
  hint = '点图提前开跑',
}: {
  restEndTimestamp?: number;
  hint?: string;
}) {
  const timer = useDriftFreeTimer(restEndTimestamp);
  if (!timer.running) return null;

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 backdrop-blur-[2px]">
      <div
        className="flex flex-col items-center rounded-2xl border bg-black/75 px-5 py-2.5 text-center shadow-2xl"
        style={{
          borderColor: 'color-mix(in srgb, var(--timer) 60%, transparent)',
          color: 'var(--timer)',
        }}
      >
        <span className="text-[11px] font-extrabold tracking-wider">组间休息</span>
        <span className="tabular-nums mt-0.5 text-5xl leading-none font-black">
          {formatClock(timer.remainingSec)}
        </span>
        <span className="mt-1 text-[10px] font-semibold text-zinc-300">{hint}</span>
      </div>
    </div>
  );
}

/**
 * 待开始态与组休态合一浮层：
 * - 组休倒计时进行时展示居中琥珀色大字倒计时；
 * - 组休结束（或无组休）瞬间自动无缝切回轻量半透明「点图开始…」药丸；
 * - 250ms 跳秒完全隔离在本组件内，不触发外层 Runner 重渲染。
 */
export function IdleOrRestImageOverlay({
  restEndTimestamp,
  idleLabel,
  idleSubLabel,
  accentVar,
  restHint = '点图提前开跑',
}: {
  restEndTimestamp?: number;
  idleLabel: string;
  idleSubLabel?: string;
  accentVar: string;
  restHint?: string;
}) {
  const timer = useDriftFreeTimer(restEndTimestamp);

  if (timer.running) {
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 backdrop-blur-[2px]">
        <div
          className="flex flex-col items-center rounded-2xl border bg-black/75 px-5 py-2.5 text-center shadow-2xl"
          style={{
            borderColor: 'color-mix(in srgb, var(--timer) 60%, transparent)',
            color: 'var(--timer)',
          }}
        >
          <span className="text-[11px] font-extrabold tracking-wider">组间休息</span>
          <span className="tabular-nums mt-0.5 text-5xl leading-none font-black">
            {formatClock(timer.remainingSec)}
          </span>
          <span className="mt-1 text-[10px] font-semibold text-zinc-300">{restHint}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-extrabold text-zinc-100 shadow-lg backdrop-blur-md">
        <Play className="h-3.5 w-3.5 fill-current" style={{ color: accentVar }} />
        <span>{idleLabel}</span>
        {idleSubLabel && (
          <span className="font-mono text-[11px] font-semibold text-zinc-300">{idleSubLabel}</span>
        )}
      </div>
    </div>
  );
}
