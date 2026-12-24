import { memo, useEffect, useState } from 'react';
import { Dumbbell, Footprints, HeartPulse, Sparkles, StretchHorizontal } from 'lucide-react';
import type { ExerciseDef, ExerciseMedia } from '../types/models';

export interface ExerciseVisualProps {
  media?: ExerciseMedia;
  name?: string;
  kind?: ExerciseDef['kind'];
  targetTags?: string[];
  variant?: 'thumb' | 'card' | 'compact' | 'hero';
  /** 零 rAF 纯 CSS 阶段高亮：用于双格解剖图同步节拍或引导阶段 */
  activePhase?: 'idle' | 'start' | 'peak';
  /** 嵌入外层暗色一体图框时去掉外边框与圆角，避免双重描边 */
  frameless?: boolean;
  className?: string;
}

const MEDIA_CACHE_VERSION = '3';

function resolveMediaUrl(src: string): string {
  const base = import.meta.env.BASE_URL ?? './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanSrc = src.replace(/^\/+/, '');
  return `${normalizedBase}${cleanSrc}?v=${MEDIA_CACHE_VERSION}`;
}

function KindIcon({ kind, className }: { kind?: ExerciseDef['kind']; className?: string }) {
  switch (kind) {
    case 'rehab':
      return <Footprints className={className} />;
    case 'stretch':
      return <StretchHorizontal className={className} />;
    case 'mobility':
      return <HeartPulse className={className} />;
    case 'bodyweight':
      return <Sparkles className={className} />;
    default:
      return <Dumbbell className={className} />;
  }
}

/**
 * 极轻量动作图解渲染器：
 * - 内置 97/97 动作位（90 基础 + 7 个 L4 变式）统一展示 WebP 解剖插画（public/exercises/anatomy/*.webp）
 * - 零 requestAnimationFrame，通过纯 CSS 框线过渡做双格起始/顶峰阶段高亮
 * - 自定义动作或离线缺图时以高对比图标与肌群标签优雅兜底
 */
export const ExerciseVisual = memo(function ExerciseVisual({
  media,
  name,
  kind,
  targetTags,
  variant = 'card',
  activePhase = 'idle',
  frameless = false,
  className = '',
}: ExerciseVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [media?.src]);

  const showImg = Boolean(media?.src) && !imgFailed;
  const isTwoPanel = media?.layout === 'two-panel';
  const thumbFocus = media?.thumbFocus ?? (isTwoPanel ? 'right' : 'center');

  if (variant === 'thumb') {
    return (
      <div
        className={`relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] ${className}`}
      >
        {showImg && media ? (
          <img
            src={resolveMediaUrl(media.src)}
            alt={name ?? '动作示意'}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className={`h-full w-full object-cover ${
              isTwoPanel
                ? thumbFocus === 'left'
                  ? 'object-left'
                  : thumbFocus === 'right'
                    ? 'object-right'
                    : 'object-center'
                : 'object-center'
            }`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[var(--bg-elevated)] text-[var(--accent)]">
            <KindIcon kind={kind} className="h-5 w-5 opacity-80" />
          </div>
        )}
      </div>
    );
  }

  const sizeClass =
    variant === 'compact'
      ? 'h-[156px] sm:h-[200px]'
      : variant === 'hero'
        ? 'aspect-[16/9]'
        : 'aspect-[16/9]';
  const labels = media?.phaseLabels ?? (isTwoPanel ? ['起始位', '顶峰/底部'] : undefined);

  const frameClass = frameless
    ? 'bg-[#0b0c10]'
    : 'rounded-2xl border border-[var(--border-subtle)] bg-[#0b0c10]';

  return (
    <div
      className={`relative w-full overflow-hidden ${frameClass} ${sizeClass} ${className}`}
    >
      {showImg && media ? (
        <>
          <img
            src={resolveMediaUrl(media.src)}
            alt={name ?? '动作解剖图解'}
            loading="eager"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain"
          />

          {/* 双格纯 CSS 阶段高亮叠加（零 rAF 耗电） */}
          {isTwoPanel && (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-2">
              <div
                className={`relative transition-all duration-200 ${
                  activePhase === 'start'
                    ? 'ring-2 ring-inset ring-[var(--accent)] bg-[var(--accent)]/8'
                    : activePhase === 'peak'
                      ? 'bg-black/25'
                      : ''
                }`}
              >
                {labels?.[0] && (
                  <span
                    className={`absolute bottom-2 left-2 rounded-full px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-md transition-colors ${
                      activePhase === 'start'
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'bg-black/65 text-zinc-200'
                    }`}
                  >
                    {labels[0]}
                  </span>
                )}
              </div>
              <div
                className={`relative border-l border-white/10 transition-all duration-200 ${
                  activePhase === 'peak'
                    ? 'ring-2 ring-inset ring-[var(--accent)] bg-[var(--accent)]/8'
                    : activePhase === 'start'
                      ? 'bg-black/25'
                      : ''
                }`}
              >
                {labels?.[1] && (
                  <span
                    className={`absolute right-2 bottom-2 rounded-full px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-md transition-colors ${
                      activePhase === 'peak'
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'bg-black/65 text-zinc-200'
                    }`}
                  >
                    {labels[1]}
                  </span>
                )}
              </div>
            </div>
          )}

          {!isTwoPanel && activePhase !== 'idle' && (
            <div
              className={`pointer-events-none absolute inset-0 ${frameless ? '' : 'rounded-2xl'} ring-2 ring-inset ring-[var(--accent)]/80 transition-opacity duration-200`}
            />
          )}
        </>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 px-4 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)]/12 text-[var(--accent)]">
            <KindIcon kind={kind} className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-[var(--text-primary)]">{name ?? '动作图解'}</p>
            {targetTags && targetTags.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
                {targetTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-xs text-[var(--text-secondary)]">自定义动作 · 请参考下方动作口诀</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
