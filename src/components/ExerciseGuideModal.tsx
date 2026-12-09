import { useEffect, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import {
  buildExerciseVideoLinks,
  resolveExerciseMedia,
  resolveExercisePose,
} from '../domain/videoLinks';
import { PoseFigure } from './PoseFigure';
import type { ExerciseDef, ResistanceTier, TechniqueKind } from '../types/models';

export interface ExerciseGuideModalProps {
  exercise: ExerciseDef | null;
  tier?: ResistanceTier;
  tempo?: string;
  technique?: TechniqueKind;
  displayNameOverride?: string;
  cuesOverride?: [string, string, string];
  onClose: () => void;
}

const LOAD_MODE_LABEL: Record<ExerciseDef['loadMode'], string> = {
  pair: '双手哑铃',
  single: '单只哑铃',
  bodyweight: '自重 / 徒手',
};

const REP_UNIT_LABEL: Record<NonNullable<ExerciseDef['repUnit']>, string> = {
  total: '总次数',
  alternating: '左右交替',
  'per-side': '每侧独立计数',
};

export function ExerciseGuideModal({
  exercise,
  tier,
  tempo,
  technique,
  displayNameOverride,
  cuesOverride,
  onClose,
}: ExerciseGuideModalProps) {
  const hasL4Variant = Boolean(exercise?.tierOverrides?.[4]?.name);
  const [previewTier, setPreviewTier] = useState<ResistanceTier | undefined>(tier);

  useEffect(() => {
    setPreviewTier(tier);
  }, [exercise?.id, tier]);

  useEffect(() => {
    if (!exercise) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exercise, onClose]);

  if (!exercise) return null;

  const activeTier = previewTier ?? tier;
  const override = activeTier ? exercise.tierOverrides?.[activeTier] : undefined;
  const isCustomTierToggle = previewTier !== tier;

  const title = isCustomTierToggle
    ? override?.name ?? exercise.name
    : displayNameOverride ?? override?.name ?? exercise.name;
  const cues = isCustomTierToggle
    ? override?.cues ?? exercise.cues
    : cuesOverride ?? override?.cues ?? exercise.cues;
  const pose = resolveExercisePose(exercise, activeTier);
  const media = resolveExerciseMedia(exercise, activeTier);
  const videoLinks = buildExerciseVideoLinks(exercise, activeTier);
  const repUnit = override?.repUnit ?? exercise.repUnit;
  const loadMode = override?.loadMode ?? exercise.loadMode;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${title} 动作标准示范`}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-lg font-extrabold">{title}</h3>
              {activeTier && (
                <span className="rounded-lg bg-[var(--bg-card-elevated)] px-2 py-0.5 text-xs font-bold text-[var(--accent)]">
                  L{activeTier}
                </span>
              )}
            </div>
            {exercise.enName && (
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{exercise.enName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭示范弹窗"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* L1~L3 / L4 变式切换 */}
        {hasL4Variant && (
          <div className="mt-3 inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPreviewTier(1)}
              className={`rounded-lg px-3 py-1 font-bold ${
                activeTier !== 4
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              标准版 (L1~L3)
            </button>
            <button
              type="button"
              onClick={() => setPreviewTier(4)}
              className={`rounded-lg px-3 py-1 font-bold ${
                activeTier === 4
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              L4 进阶变式
            </button>
          </div>
        )}

        {/* 大图交互式动作示范 */}
        <div className="mt-3">
          <PoseFigure
            pose={pose}
            media={media}
            targetTags={exercise.targetTags}
            size="full"
            tempo={tempo}
            tempoStart={exercise.tempoStart}
            technique={activeTier === 4 ? undefined : technique}
            holdSecPerRep={exercise.holdSecPerRep}
            interactive
          />
        </div>

        {/* 部位与规格标签 */}
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
          {exercise.targetTags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-[var(--accent)]/12 px-2.5 py-0.5 font-semibold text-[var(--accent)]"
            >
              {tag}
            </span>
          ))}
          <span className="rounded-full bg-[var(--bg-card-elevated)] px-2.5 py-0.5 text-[var(--text-secondary)]">
            {LOAD_MODE_LABEL[loadMode]}
          </span>
          {repUnit && repUnit !== 'total' && (
            <span className="rounded-full bg-[var(--bg-card-elevated)] px-2.5 py-0.5 text-[var(--text-secondary)]">
              {REP_UNIT_LABEL[repUnit]}
            </span>
          )}
          {exercise.perSide && (
            <span className="rounded-full bg-[var(--bg-card-elevated)] px-2.5 py-0.5 text-[var(--text-secondary)]">
              左右每侧均做
            </span>
          )}
        </div>

        {/* 发力与避坑口诀 */}
        <div className="mt-3 rounded-xl bg-[var(--bg-page)] p-3">
          <div className="mb-1.5 text-xs font-bold text-[var(--text-primary)]">
            发力与避坑要点
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {cues.map((cue, idx) => (
              <li key={idx}>
                {idx + 1}. {cue}
              </li>
            ))}
          </ul>
        </div>

        {/* 外部真人教学视频兜底：YouTube 主 + 小红书辅 */}
        <div className="mt-4 flex gap-2">
          <a
            href={videoLinks.youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-extrabold text-[var(--accent-fg)]"
          >
            <span>YouTube 搜标准动作</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={videoLinks.xiaohongshuUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)]"
          >
            <span>小红书</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
