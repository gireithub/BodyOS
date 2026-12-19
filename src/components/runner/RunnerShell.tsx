import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, CheckCircle2, Volume2, VolumeX, Zap } from 'lucide-react';
import { audioController } from '../../core/audioController';
import { useAppStore } from '../../stores/useAppStore';

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export type FlashTone = 'accent' | 'timer' | 'rehab';

export function useVisualFlash() {
  const visualFlashEnabled = useAppStore((s) => s.visualFlashEnabled);
  const [flash, setFlash] = useState<{ key: number; tone: FlashTone } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const triggerFlash = useCallback(
    (tone: FlashTone = 'accent') => {
      if (!visualFlashEnabled) return;
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      setFlash({ key: Date.now(), tone });
      timerRef.current = setTimeout(() => {
        setFlash(null);
        timerRef.current = null;
      }, 450);
    },
    [visualFlashEnabled],
  );

  return { flash, triggerFlash };
}

interface RunnerShellProps {
  title: string;
  subtitle?: string;
  wakeLockActive: boolean;
  flash: { key: number; tone: FlashTone } | null;
  onBack: () => void;
  onFinishClick: () => void;
  finishLabel?: string;
  subHeader?: ReactNode;
  bottomDock?: ReactNode;
  scrollResetKey?: string | number;
  children: ReactNode;
}

export function RunnerShell({
  title,
  subtitle,
  wakeLockActive,
  flash,
  onBack,
  onFinishClick,
  finishLabel = '结束',
  subHeader,
  bottomDock,
  scrollResetKey,
  children,
}: RunnerShellProps) {
  const soundEnabled = useAppStore((s) => s.soundEnabled);
  const setSoundEnabled = useAppStore((s) => s.setSoundEnabled);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [scrollResetKey]);

  const flashColor =
    flash?.tone === 'timer'
      ? 'ring-[var(--timer)] bg-[var(--timer)]/12'
      : flash?.tone === 'rehab'
        ? 'ring-[var(--rehab)] bg-[var(--rehab)]/12'
        : 'ring-[var(--accent)] bg-[var(--accent)]/12';

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--bg-page)]">
      {/* iOS 静音模式醒目视觉闪屏兜底 */}
      {flash && (
        <div
          key={flash.key}
          className={`pointer-events-none fixed inset-0 z-50 ring-8 ring-inset animate-flash-ring ${flashColor}`}
        />
      )}

      {/* 极简紧凑顶栏：最大化释放运动屏幕视野 */}
      <header className="pt-safe-header shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3 pb-2 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="返回今日页"
            className="tap-scale inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <div className="flex items-center justify-center gap-1.5">
              <h1 className="truncate text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
                {title}
              </h1>
              {wakeLockActive && (
                <span
                  title="屏幕常亮已激活"
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]"
                >
                  <Zap className="h-2.5 w-2.5" />
                </span>
              )}
            </div>
            {subtitle && (
              <p className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                if (next) audioController.unlock();
                else audioController.cancelSpeech();
                void setSoundEnabled(next);
              }}
              aria-label={soundEnabled ? '静音提示音' : '开启提示音'}
              className={`tap-scale inline-flex h-10 w-10 items-center justify-center rounded-2xl border ${
                soundEnabled
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                  : 'border-[var(--rehab)]/40 bg-[var(--rehab-soft)] text-[var(--rehab)]'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onFinishClick}
              className="tap-scale inline-flex h-10 items-center gap-1 rounded-2xl bg-[var(--bg-card-elevated)] px-3.5 text-xs font-extrabold text-[var(--text-primary)] border border-[var(--border-subtle)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>{finishLabel}</span>
            </button>
          </div>
        </div>

        {subHeader && <div className="mx-auto mt-2 max-w-3xl">{subHeader}</div>}
      </header>

      {/* 主内容滚动区 */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overscroll-y-contain px-3 py-3"
      >
        <div className="mx-auto w-full max-w-3xl">{children}</div>
      </div>

      {/* 底部拇指热区 Dock（不再悬浮遮挡正文） */}
      {bottomDock && (
        <div className="pb-safe-compact shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3 pt-2.5 backdrop-blur-xl">
          <div className="mx-auto w-full max-w-3xl">{bottomDock}</div>
        </div>
      )}
    </div>
  );
}
