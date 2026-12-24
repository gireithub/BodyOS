import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Info } from 'lucide-react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { getFlowStepCompletedSets, getWarmupCadence } from '../../domain/flowGuidance';
import type { CompletionSource } from '../../domain/runnerFlow';
import { resolveExerciseEnName, resolveExerciseMedia } from '../../domain/videoLinks';
import type { AudioCuesApi } from '../../hooks/useAudioCues';
import type { DraftFlowStep, ExerciseDef } from '../../types/models';
import { GuidedVisualPacer } from './GuidedVisualPacer';
import { GuidedVisualTimer } from './GuidedVisualTimer';
import type { FlashTone } from './RunnerShell';

export interface StretchPacerPanelProps {
  items: DraftFlowStep[];
  activeIdx: number;
  customExercises: Record<string, ExerciseDef>;
  audio: AudioCuesApi;
  onFlash: (tone?: FlashTone) => void;
  onSelectIdx: (idx: number) => void;
  onCompleteStep: (
    idx: number,
    source: CompletionSource,
    expected?: { stepId: string; completedSets: number },
  ) => void;
  onOpenGuide: (ex: ExerciseDef) => void;
  stopSignal?: number;
}

export function StretchPacerPanel({
  items,
  activeIdx,
  customExercises,
  audio,
  onFlash,
  onSelectIdx,
  onCompleteStep,
  onOpenGuide,
  stopSignal = 0,
}: StretchPacerPanelProps) {
  const [cuesOpen, setCuesOpen] = useState(false);
  const activePillRef = useRef<HTMLButtonElement | null>(null);

  const safeIdx = Math.min(Math.max(0, activeIdx), Math.max(0, items.length - 1));
  const current = items[safeIdx];
  const currentEx = current
    ? EXERCISE_MAP[current.exerciseId] ?? customExercises[current.exerciseId]
    : undefined;
  const enName = resolveExerciseEnName(currentEx);
  const completedSets = current ? getFlowStepCompletedSets(current) : 0;
  const stepKey = current ? `${current.id}-${safeIdx}-${completedSets}` : 'none';

  useEffect(() => {
    setCuesOpen(false);
    activePillRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [safeIdx]);

  return (
    <div className="space-y-2 pb-2">
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
        {items.map((item, idx) => {
          const isActive = idx === safeIdx;
          return (
            <button
              key={item.id}
              ref={isActive ? activePillRef : null}
              type="button"
              onClick={() => onSelectIdx(idx)}
              className={`tap-scale inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                isActive
                  ? 'bg-[var(--timer)] text-[var(--timer-fg)]'
                  : item.completed
                    ? 'bg-[var(--timer-soft)] text-[var(--timer)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
              }`}
            >
              {item.completed && <Check className="h-3 w-3" />}
              <span className="max-w-[115px] truncate">{item.name}</span>
            </button>
          );
        })}
      </div>

      {current && (
        <div className="space-y-2">
          <div className="surface-card space-y-2 rounded-2xl p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="rounded-md bg-[var(--timer-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--timer)]">
                  拉伸 {safeIdx + 1}/{items.length}
                </span>
                <h2 className="mt-1 truncate text-base font-black">{current.name}</h2>
                {enName && (
                  <p className="truncate text-[11px] leading-tight font-medium text-[var(--text-muted)]">
                    {enName}
                  </p>
                )}
                <p className="text-xs text-[var(--text-secondary)]">
                  {current.sets > 1
                    ? `第 ${Math.min(completedSets + 1, current.sets)}/${current.sets} 组 · `
                    : ''}
                  {current.perSide ? '每侧 ' : ''}
                  {current.reps && !current.durationSec
                    ? `${current.reps} 次`
                    : `${current.durationSec ?? 35} 秒 · 4-6 慢呼吸放松`}
                </p>
              </div>
              {currentEx && (
                <button
                  type="button"
                  onClick={() => onOpenGuide(currentEx)}
                  aria-label="查看完整图解"
                  className="tap-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
                >
                  <Info className="h-3.5 w-3.5 text-[var(--timer)]" />
                  <span>图解</span>
                </button>
              )}
            </div>

            {current.reps && !current.durationSec ? (
              <GuidedVisualPacer
                media={resolveExerciseMedia(currentEx)}
                name={current.name}
                kind={currentEx?.kind}
                targetTags={currentEx?.targetTags}
                stepKey={stepKey}
                targetReps={current.reps}
                perSide={current.perSide}
                alternating={Boolean(current.alternating)}
                cadence={getWarmupCadence(current.exerciseId)}
                tone="timer"
                audio={audio}
                onFlash={onFlash}
                onComplete={() =>
                  onCompleteStep(safeIdx, 'guided', {
                    stepId: current.id,
                    completedSets,
                  })
                }
                stopSignal={stopSignal}
              />
            ) : (
              <GuidedVisualTimer
                media={resolveExerciseMedia(currentEx)}
                name={current.name}
                kind={currentEx?.kind}
                targetTags={currentEx?.targetTags}
                stepKey={stepKey}
                mode="timed"
                durationSec={current.durationSec ?? 35}
                perSide={current.perSide}
                enableBreathGuide
                tone="timer"
                audio={audio}
                onFlash={onFlash}
                onComplete={() =>
                  onCompleteStep(safeIdx, 'guided', {
                    stepId: current.id,
                    completedSets,
                  })
                }
                stopSignal={stopSignal}
              />
            )}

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
                    <span className="font-mono font-bold text-[var(--timer)]">{idx + 1}.</span>
                    <span>{cue}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
