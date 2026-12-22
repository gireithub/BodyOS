import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FastForward,
  History,
  Info,
  ListChecks,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { exerciseUsesWeightAtTier, stepDumbbellWeight } from '../../domain/compose';
import { resolveSwitchSideSec } from '../../domain/metronomeEngine';
import { resolveExerciseEnName, resolveExerciseMedia } from '../../domain/videoLinks';
import type { AudioCuesApi } from '../../hooks/useAudioCues';
import { useDriftFreeTimer } from '../../hooks/useDriftFreeTimer';
import { useTempoMetronome } from '../../hooks/useTempoMetronome';
import { useAppStore } from '../../stores/useAppStore';
import { ExerciseVisual } from '../ExerciseVisual';
import type {
  DraftMainExercise,
  DraftSetState,
  ExerciseDef,
  ExerciseMedia,
  RestTimerState,
  TechniqueKind,
  WorkoutLog,
} from '../../types/models';
import { GuidedTimerCard } from './GuidedTimerCard';
import { formatClock, type FlashTone } from './RunnerShell';

const TECHNIQUE_LABEL: Record<string, string> = {
  '1.5-rep': '1.5 次技术',
  'peak-hold-2s': '顶峰停 2s',
  'bottom-pause-2s': '底部停 2s',
};

const REP_UNIT_HINT: Record<DraftMainExercise['repUnit'], string> = {
  total: '次',
  alternating: '次（左右交替）',
  'per-side': '次/每侧',
};

const LOAD_MODE_SUFFIX: Record<DraftMainExercise['loadMode'], string> = {
  pair: 'kg/只',
  single: 'kg',
  bodyweight: 'kg',
};

function findLastSessionSummary(
  workouts: WorkoutLog[],
  exerciseId: string,
  excludeLogId?: string,
): { date: string; summary: string } | null {
  const sorted = workouts
    .filter((w) => !w.deletedAt && w.id !== excludeLogId)
    .sort((a, b) => (a.endedAt < b.endedAt ? 1 : -1));

  for (const w of sorted) {
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    if (!ex) continue;
    const doneSets = ex.sets.filter((s) => s.completed);
    if (doneSets.length === 0) continue;
    const unitSuffix = ex.measure === 'time' ? 's' : '';
    const weights = new Set(doneSets.map((s) => s.actualWeightKg ?? 0));
    const repsStr = doneSets.map((s) => `${s.actualReps}${unitSuffix}`).join('/');
    if (weights.size === 1) {
      const kg = Array.from(weights)[0];
      return {
        date: w.date.slice(5),
        summary: kg > 0 ? `${kg}kg × ${repsStr}` : `自重 × ${repsStr}`,
      };
    }
    return {
      date: w.date.slice(5),
      summary: doneSets
        .map(
          (s) =>
            `${s.actualWeightKg ? `${s.actualWeightKg}kg×` : '自重×'}${s.actualReps}${unitSuffix}`,
        )
        .join(' · '),
    };
  }
  return null;
}

/**
 * 一体化暗色图框 + 点图控主训节拍器：
 * - 上部为纯解剖大图：点图直接开始 3-2-1 预备、预备/换侧点图跳过等待立刻开始、运行/暂停点图切换暂停与继续
 * - 未启动时居中轻叠「点图开始节拍」毛玻璃提示，运行中零遮挡并同步双格起始/顶峰高亮
 * - 开始后下部无缝展开暗色节拍底栏（含重来与 ✕ 停止收起）；100ms 计时推进完全隔离在本组件内
 */
function MainVisualStage({
  media,
  name,
  kind,
  targetTags,
  isTimed,
  timedVisualPhase,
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
}: {
  media?: ExerciseMedia;
  name: string;
  kind?: ExerciseDef['kind'];
  targetTags?: string[];
  isTimed: boolean;
  timedVisualPhase: 'idle' | 'start' | 'peak';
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

  const notifiedDoneSetKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (display.status === 'done') {
      if (notifiedDoneSetKeyRef.current !== setKey) {
        notifiedDoneSetKeyRef.current = setKey;
        onMetronomeSetDone?.(setKey);
      }
    } else if (notifiedDoneSetKeyRef.current === setKey) {
      notifiedDoneSetKeyRef.current = null;
    }
  }, [display.status, setKey, onMetronomeSetDone]);

  const handleStop = () => {
    setDismissedForExercise(true);
    display.stop();
  };

  const showFooter =
    !isTimed &&
    (display.armed ||
      display.status !== 'idle' ||
      (Boolean(metronomeDefault) && !dismissedForExercise));

  const resolvedVisualPhase: 'idle' | 'start' | 'peak' = isTimed
    ? timedVisualPhase
    : active
      ? display.visualPhase
      : 'idle';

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
      {/* 上部：纯解剖图 + 点图控节拍 + 轻量过渡/暂停浮层（运行态零遮挡） */}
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

      {/* 下部：无缝暗色节拍底栏（点图开始后展开，点 ✕ 可停止并收起；深色中性色兼容浅色主题） */}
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
              {/* 第一行：阶段状态 + 侧别提示 + 计次 */}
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

              {/* 第二行：组号/tempo + 紧凑控制按钮 + 停止收起 */}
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
                    onClick={display.restart}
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

/** 隔离底部组休/主按钮 Dock：计时跳秒只重绘底部栏，永不遮挡上方内容 */
export function MainWorkoutBottomDock({
  exercise,
  exerciseIdx,
  totalExercises,
  restTimer,
  onCompleteNextSet,
  onAdjustRest,
  onSkipRest,
  onRestDone,
  onPrevExercise,
  onNextExercise,
  onGoStretch,
}: {
  exercise: DraftMainExercise | undefined;
  exerciseIdx: number;
  totalExercises: number;
  restTimer: RestTimerState | undefined;
  onCompleteNextSet: (setIdx: number) => void;
  onAdjustRest: (deltaSec: number) => void;
  onSkipRest: () => void;
  onRestDone: () => void;
  onPrevExercise: () => void;
  onNextExercise: () => void;
  onGoStretch: () => void;
}) {
  const timer = useDriftFreeTimer(restTimer?.endTimestamp, onRestDone);
  const isResting = Boolean(restTimer && timer.running);

  if (isResting && restTimer) {
    const pct =
      restTimer.totalSec > 0
        ? Math.min(100, Math.max(0, ((restTimer.totalSec - timer.remainingSec) / restTimer.totalSec) * 100))
        : 0;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <span className="text-xs font-bold text-[var(--timer)]">组间休息</span>
            <span className="tabular-nums text-3xl font-black text-[var(--text-primary)]">
              {formatClock(timer.remainingSec)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAdjustRest(-15)}
              className="tap-scale inline-flex h-11 items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-extrabold"
            >
              -15s
            </button>
            <button
              type="button"
              onClick={() => onAdjustRest(15)}
              className="tap-scale inline-flex h-11 items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-extrabold"
            >
              +15s
            </button>
            <button
              type="button"
              onClick={onSkipRest}
              className="tap-scale inline-flex h-11 items-center gap-1 rounded-2xl bg-[var(--timer)] px-4 text-xs font-black text-[var(--timer-fg)]"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>跳过</span>
            </button>
          </div>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
          <div
            className="h-full rounded-full bg-[var(--timer)] transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  const nextSetIdx = exercise ? exercise.sets.findIndex((s) => !s.completed) : -1;
  const nextSet = nextSetIdx >= 0 && exercise ? exercise.sets[nextSetIdx] : null;
  const hasPrev = exerciseIdx > 0;
  const hasNext = exerciseIdx < totalExercises - 1;

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={!hasPrev}
        onClick={onPrevExercise}
        aria-label="上一动作"
        className="tap-scale inline-flex h-13 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-30"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      {nextSet && exercise ? (
        <button
          type="button"
          onClick={() => onCompleteNextSet(nextSetIdx)}
          className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 text-sm font-black text-[var(--accent-fg)] shadow-lg"
        >
          <Check className="h-5 w-5 stroke-[3]" />
          <span className="truncate">
            完成第 {nextSetIdx + 1} 组
            <span className="ml-1.5 font-mono text-xs opacity-85">
              {nextSet.actualWeightKg !== undefined
                ? `${nextSet.actualWeightKg}kg × ${nextSet.actualReps}`
                : `${nextSet.actualReps} 次`}
            </span>
          </span>
        </button>
      ) : hasNext ? (
        <button
          type="button"
          onClick={onNextExercise}
          className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 text-sm font-black text-[var(--accent-fg)] shadow-lg"
        >
          <span>下一动作</span>
          <ChevronRight className="h-5 w-5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onGoStretch}
          className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--timer)] px-4 text-sm font-black text-[var(--timer-fg)] shadow-lg"
        >
          <span>全部完成 · 进入拉伸</span>
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      <button
        type="button"
        disabled={!hasNext}
        onClick={onNextExercise}
        aria-label="下一动作"
        className="tap-scale inline-flex h-13 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-30"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}

/** 底部大触控调参抽屉：44px+ 步进器 + 器械档位直选 + 顺延剩余组 + 同步默认重量 */
function SetQuickAdjustSheet({
  exercise,
  canSyncDefaultWeight,
  setIdx,
  setItem,
  dumbbellSteps,
  onClose,
  onApply,
  onSyncDefaultWeight,
}: {
  exercise: DraftMainExercise;
  canSyncDefaultWeight: boolean;
  setIdx: number;
  setItem: DraftSetState;
  dumbbellSteps: number[];
  onClose: () => void;
  onApply: (next: { weightKg?: number; reps: number; cascadeRemaining: boolean }) => void;
  onSyncDefaultWeight: (weightKg: number) => Promise<void>;
}) {
  const isTimed = exercise.measure === 'time';
  const [weightKg, setWeightKg] = useState<number | undefined>(setItem.actualWeightKg);
  const [reps, setReps] = useState<number>(setItem.actualReps);
  const [cascadeRemaining, setCascadeRemaining] = useState(
    setItem.actualWeightKg !== undefined,
  );
  const [syncedNotice, setSyncedNotice] = useState(false);

  const updateWeight = (nextKg: number | undefined) => {
    setWeightKg(nextKg);
    setSyncedNotice(false);
  };

  const stepWeight = (dir: -1 | 1) => {
    updateWeight(stepDumbbellWeight(weightKg, dumbbellSteps, dir));
  };

  const weightChanged = weightKg !== setItem.actualWeightKg;
  const showCascadeOption = weightKg !== undefined || weightChanged;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isTimed ? '微调本组重量与时长' : '微调本组重量与次数'}
    >
      <div
        className="w-full max-w-md space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-black">
              第 {setIdx + 1} 组微调 · {exercise.displayName}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              目标 {setItem.targetWeightKg !== undefined ? `${setItem.targetWeightKg} kg × ` : ''}
              {isTimed
                ? `${setItem.targetReps} 秒`
                : `${exercise.toFailure ? `≥${setItem.targetReps}` : setItem.targetReps} ${REP_UNIT_HINT[exercise.repUnit]}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 重量调节区 */}
        <div className="space-y-2 rounded-2xl bg-[var(--bg-page)] p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--text-secondary)]">
              负重（{LOAD_MODE_SUFFIX[exercise.loadMode]}）
            </span>
            {weightKg !== undefined && (
              <button
                type="button"
                onClick={() => updateWeight(undefined)}
                className="text-[11px] font-semibold text-[var(--text-secondary)] underline"
              >
                改回自重
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepWeight(-1)}
              className="tap-scale inline-flex h-12 w-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
            >
              <Minus className="h-5 w-5" />
            </button>
            <div className="tabular-nums flex-1 text-center text-2xl font-black">
              {weightKg !== undefined ? `${weightKg} kg` : '自重'}
            </div>
            <button
              type="button"
              onClick={() => stepWeight(1)}
              className="tap-scale inline-flex h-12 w-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          {dumbbellSteps.length > 0 && (
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pt-1">
              {dumbbellSteps.map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => updateWeight(step)}
                  className={`tap-scale shrink-0 rounded-xl px-3 py-1.5 font-mono text-xs font-bold ${
                    weightKg === step
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                  }`}
                >
                  {step}
                </button>
              ))}
            </div>
          )}

          {showCascadeOption && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={cascadeRemaining}
                  onChange={(e) => setCascadeRemaining(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span>同时顺延到后续未完成组</span>
              </label>
              {weightKg !== undefined && canSyncDefaultWeight && (
                <button
                  type="button"
                  onClick={async () => {
                    await onSyncDefaultWeight(weightKg);
                    setSyncedNotice(true);
                  }}
                  className="rounded-xl bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--accent)]"
                >
                  {syncedNotice ? '✓ 已设为今后默认' : '设为今后默认重量'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* 次数 / 时长调节区 */}
        <div className="space-y-2 rounded-2xl bg-[var(--bg-page)] p-3.5">
          <div className="text-xs font-bold text-[var(--text-secondary)]">
            {isTimed ? '实际时长（秒）' : `实际次数（${REP_UNIT_HINT[exercise.repUnit]}）`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReps((r) => Math.max(0, r - (isTimed ? 10 : 2)))}
              className="tap-scale inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-black"
            >
              {isTimed ? '-10' : '-2'}
            </button>
            <button
              type="button"
              onClick={() => setReps((r) => Math.max(0, r - (isTimed ? 5 : 1)))}
              className="tap-scale inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
            >
              <Minus className="h-5 w-5" />
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={600}
              value={reps}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                setReps(Number.isFinite(n) && n >= 0 ? n : 0);
              }}
              className="tabular-nums h-12 w-full flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-center text-2xl font-black outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() => setReps((r) => r + (isTimed ? 5 : 1))}
              className="tap-scale inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setReps((r) => r + (isTimed ? 10 : 2))}
              className="tap-scale inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-black"
            >
              {isTimed ? '+10' : '+2'}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onApply({
              weightKg,
              reps,
              cascadeRemaining: showCascadeOption ? cascadeRemaining : false,
            });
            onClose();
          }}
          className="tap-scale min-h-[48px] w-full rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)]"
        >
          确认应用
        </button>
      </div>
    </div>
  );
}

export interface MainWorkoutViewProps {
  exercises: DraftMainExercise[];
  activeIdx: number;
  customExercises: Record<string, ExerciseDef>;
  dumbbellSteps: number[];
  restTimer: RestTimerState | undefined;
  metronomeDefault?: boolean;
  excludeLogId?: string;
  audio: AudioCuesApi;
  onFlash?: (tone?: FlashTone) => void;
  onMetronomeSetDone?: (setKey: string) => void;
  onSelectExercise: (idx: number) => void;
  onToggleSet: (exIdx: number, setIdx: number) => void;
  onAdjustSet: (
    exIdx: number,
    setIdx: number,
    patch: { weightKg?: number; reps: number; cascadeRemaining: boolean },
  ) => void;
  onAddSet: (exIdx: number) => void;
  onRemoveSet: (exIdx: number, setIdx: number) => void;
  onOpenGuide: (ex: ExerciseDef, draftEx: DraftMainExercise) => void;
  onSyncDefaultWeight: (exerciseId: string, weightKg: number) => Promise<void>;
}

function MainSetRow({
  exercise,
  setItem,
  idx,
  totalSets,
  isNextPending,
  isSingleFocused,
  onEdit,
  onToggle,
  onRemove,
}: {
  exercise: DraftMainExercise;
  setItem: DraftSetState;
  idx: number;
  totalSets: number;
  isNextPending: boolean;
  isSingleFocused: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const isHighlighted = isNextPending || isSingleFocused;
  const unitLabel =
    exercise.measure === 'time'
      ? exercise.repUnit === 'per-side'
        ? '秒/侧'
        : '秒'
      : exercise.repUnit === 'per-side'
        ? '次/侧'
        : exercise.repUnit === 'alternating'
          ? '次（交替）'
          : '次';

  return (
    <div
      className={`rounded-2xl border transition-all ${
        setItem.completed
          ? isSingleFocused
            ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)]/60 px-2.5 py-2 shadow-xs'
            : 'border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 px-2.5 py-1.5'
          : isNextPending
            ? 'border-[var(--accent)] bg-[var(--bg-card)] px-2.5 py-2 ring-1 ring-[var(--accent)]/50 shadow-md'
            : isSingleFocused
              ? 'border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-2 shadow-sm'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)]/85 px-2.5 py-1.5'
      }`}
    >
      <div className="flex items-center gap-2">
        {/* 组号徽章 */}
        <div
          className={`flex shrink-0 items-center justify-center rounded-xl font-mono text-xs font-black ${
            isHighlighted ? 'h-8 w-8' : 'h-7 w-7'
          } ${
            setItem.completed
              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
              : isNextPending
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
          }`}
        >
          {setItem.completed ? <Check className="h-4 w-4 stroke-[3]" /> : idx + 1}
        </div>

        {/* 单行参数展示（点击弹出大触控微调抽屉） */}
        <button
          type="button"
          onClick={onEdit}
          className={`tap-scale flex min-w-0 flex-1 items-center justify-between gap-1.5 rounded-xl bg-[var(--bg-page)] px-2.5 text-left ${
            isHighlighted ? 'py-1.5' : 'py-1'
          }`}
        >
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="tabular-nums text-sm font-black text-[var(--text-primary)]">
              {setItem.actualWeightKg !== undefined ? (
                <>
                  {setItem.actualWeightKg}
                  <span className="ml-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    {LOAD_MODE_SUFFIX[exercise.loadMode]}
                  </span>
                  <span className="mx-1 text-[var(--text-muted)]">×</span>
                </>
              ) : (
                <span className="mr-1 text-[11px] font-bold text-[var(--text-secondary)]">
                  自重 ×
                </span>
              )}
              {exercise.measure === 'time'
                ? setItem.actualReps
                : exercise.toFailure && !setItem.completed
                  ? `≥${setItem.actualReps}`
                  : setItem.actualReps}
              <span className="ml-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                {unitLabel}
              </span>
            </span>
            <span className="text-[11px] text-[var(--text-secondary)]">
              · 休 {setItem.restSec}s
            </span>
            {isNextPending ? (
              <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent)]">
                当前
              </span>
            ) : isSingleFocused && setItem.completed ? (
              <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent)]">
                已完成
              </span>
            ) : isSingleFocused ? (
              <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                待做
              </span>
            ) : null}
          </div>
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
        </button>

        {/* 右侧触控打勾 / 删除多余组 */}
        <div className="flex shrink-0 items-center gap-1">
          {!setItem.completed && totalSets > 1 && idx === totalSets - 1 && (
            <button
              type="button"
              onClick={onRemove}
              aria-label="删除此组"
              className="tap-scale inline-flex h-9 w-8 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggle}
            aria-label={setItem.completed ? `取消第 ${idx + 1} 组打勾` : `完成第 ${idx + 1} 组`}
            className={`tap-scale inline-flex items-center justify-center rounded-xl border transition-colors ${
              isHighlighted ? 'h-10 w-10' : 'h-9 w-9'
            } ${
              setItem.completed
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                : isNextPending
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function MainWorkoutView({
  exercises,
  activeIdx,
  customExercises,
  dumbbellSteps,
  restTimer,
  metronomeDefault = false,
  excludeLogId,
  audio,
  onFlash,
  onMetronomeSetDone,
  onSelectExercise,
  onToggleSet,
  onAdjustSet,
  onAddSet,
  onRemoveSet,
  onOpenGuide,
  onSyncDefaultWeight,
}: MainWorkoutViewProps) {
  const workouts = useAppStore((s) => s.workouts);
  const [cuesOpen, setCuesOpen] = useState(false);
  const [editingSetIdx, setEditingSetIdx] = useState<number | null>(null);
  const [timedVisualPhase, setTimedVisualPhase] = useState<'idle' | 'start' | 'peak'>('idle');
  const [manualSetIdx, setManualSetIdx] = useState<number | null>(null);
  const [allSetsExpanded, setAllSetsExpanded] = useState(false);
  const [listDrawerOpen, setListDrawerOpen] = useState(false);
  const activePillRef = useRef<HTMLButtonElement | null>(null);

  const safeIdx = Math.min(Math.max(0, activeIdx), Math.max(0, exercises.length - 1));
  const current = exercises[safeIdx];
  const exDef = current
    ? EXERCISE_MAP[current.exerciseId] ?? customExercises[current.exerciseId]
    : undefined;
  const media = resolveExerciseMedia(exDef, current?.tier);
  const enName = resolveExerciseEnName(exDef, current?.tier);

  const lastRecord = useMemo(
    () => (current ? findLastSessionSummary(workouts, current.exerciseId, excludeLogId) : null),
    [workouts, current, excludeLogId],
  );

  // 直接以 restTimer 存在与否判定组休状态，避免在 250ms 定时器清空前抢跑启动节拍器
  const isResting = Boolean(restTimer);
  const nextPendingIdx = current ? current.sets.findIndex((s) => !s.completed) : -1;
  const activeSet = current && nextPendingIdx >= 0 ? current.sets[nextPendingIdx] : undefined;
  const doneSetsCount = current ? current.sets.filter((s) => s.completed).length : 0;

  const prevProgressRef = useRef({ safeIdx, doneSetsCount });

  useEffect(() => {
    setCuesOpen(false);
    setEditingSetIdx(null);
    setManualSetIdx(null);
    setAllSetsExpanded(false);
    setTimedVisualPhase('idle');
    activePillRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [safeIdx]);

  // 完成任意一组后，聚焦自动回到最新的下一待做组；取消已完成组打勾时保留当前回看焦点
  useEffect(() => {
    const prev = prevProgressRef.current;
    if (prev.safeIdx === safeIdx && doneSetsCount > prev.doneSetsCount) {
      setManualSetIdx(null);
    }
    prevProgressRef.current = { safeIdx, doneSetsCount };
  }, [safeIdx, doneSetsCount]);

  // 计时主训在组休或无待做组时卸载 GuidedTimerCard，确保双格高亮归位
  useEffect(() => {
    if (current?.measure === 'time' && (!activeSet || isResting)) {
      setTimedVisualPhase('idle');
    }
  }, [current?.measure, activeSet, isResting]);

  if (!current) return null;

  const firstTempo = current.sets[0]?.tempo ?? '2-0-1';
  const activeTempo = activeSet?.tempo ?? firstTempo;
  const exerciseKey = `${safeIdx}-${current.exerciseId}`;
  const metronomeSetKey = activeSet
    ? `${exerciseKey}-${nextPendingIdx}`
    : `${exerciseKey}-done`;
  const switchSideSec = resolveSwitchSideSec(current.loadMode);

  const focusedSetIdx =
    manualSetIdx !== null && manualSetIdx >= 0 && manualSetIdx < current.sets.length
      ? manualSetIdx
      : nextPendingIdx >= 0
        ? nextPendingIdx
        : Math.max(0, current.sets.length - 1);
  const focusedSet = current.sets[focusedSetIdx];

  const completedExCount = exercises.filter(
    (ex) => ex.sets.length > 0 && ex.sets.every((s) => s.completed),
  ).length;
  const totalDoneSets = exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0,
  );
  const totalAllSets = exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

  const handleRemoveSet = (idx: number) => {
    if (manualSetIdx !== null && idx <= manualSetIdx) {
      setManualSetIdx(null);
    }
    onRemoveSet(safeIdx, idx);
  };

  return (
    <div className="space-y-2 pb-2">
      {/* 顶部横向动作胶囊 + 主训清单抽屉按钮 */}
      <div className="flex items-center gap-1.5">
        <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5">
          {exercises.map((ex, idx) => {
            const done = ex.sets.filter((s) => s.completed).length;
            const allDone = done === ex.sets.length && ex.sets.length > 0;
            const isActive = idx === safeIdx;
            return (
              <button
                key={`${ex.exerciseId}-${idx}`}
                ref={isActive ? activePillRef : null}
                type="button"
                onClick={() => {
                  setCuesOpen(false);
                  onSelectExercise(idx);
                }}
                className={`tap-scale inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : allDone
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                }`}
              >
                {allDone && <Check className="h-3 w-3" />}
                <span className="max-w-[110px] truncate">{ex.displayName}</span>
                <span className="tabular-nums text-[10px] opacity-80">
                  {done}/{ex.sets.length}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setListDrawerOpen(true)}
          aria-label="打开主训清单"
          className="tap-scale inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
        >
          <ListChecks className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className="tabular-nums">
            {completedExCount}/{exercises.length}
          </span>
        </button>
      </div>

      {/* 聚焦大图动作卡（与热身卡同款视觉与高度，点大图或右上角 Info 可看完整图解） */}
      <div className="surface-card space-y-2 rounded-2xl p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                主训 {safeIdx + 1}/{exercises.length}
              </span>
              <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] font-black text-[var(--accent)]">
                L{current.tier}
              </span>
              {current.deload && (
                <span className="rounded-md bg-[var(--timer-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--timer)]">
                  减载
                </span>
              )}
              <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                {activeTempo}
              </span>
              {current.technique && (
                <span className="rounded-md bg-[var(--rehab-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--rehab)]">
                  {TECHNIQUE_LABEL[current.technique] ?? current.technique}
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-base font-black tracking-tight">
              {current.displayName}
            </h2>
            {enName && (
              <p className="truncate text-[11px] leading-tight font-medium text-[var(--text-muted)]">
                {enName}
              </p>
            )}
            {lastRecord ? (
              <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                <History className="h-3 w-3 shrink-0 text-[var(--timer)]" />
                <span className="truncate">
                  上次（{lastRecord.date}）：{lastRecord.summary}
                </span>
              </p>
            ) : (
              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                {current.repUnit === 'per-side'
                  ? '单侧计数 · 做完两侧后点 1 次打勾'
                  : current.repUnit === 'alternating'
                    ? '左右交替总次数 · 做完后点 1 次打勾'
                    : current.toFailure
                      ? '力竭目标（下方次数为达标下限）'
                      : '保持动作节奏与核心稳定'}
              </p>
            )}
          </div>
          {exDef && (
            <button
              type="button"
              onClick={() => onOpenGuide(exDef, current)}
              aria-label="查看完整图解"
              className="tap-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
            >
              <Info className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>图解</span>
            </button>
          )}
        </div>

        <MainVisualStage
          media={media}
          name={current.displayName}
          kind={exDef?.kind}
          targetTags={exDef?.targetTags}
          isTimed={current.measure === 'time'}
          timedVisualPhase={timedVisualPhase}
          metronomeDefault={metronomeDefault}
          isResting={isResting}
          exerciseKey={exerciseKey}
          setKey={metronomeSetKey}
          setIdx={nextPendingIdx >= 0 ? nextPendingIdx : 0}
          hasPendingSet={Boolean(activeSet)}
          tempo={activeTempo}
          tempoStart={current.tempoStart}
          technique={current.technique}
          targetReps={activeSet?.actualReps ?? current.sets[0]?.actualReps ?? 10}
          repUnit={current.repUnit}
          toFailure={current.toFailure}
          switchSideSec={switchSideSec}
          audio={audio}
          onFlash={onFlash}
          onMetronomeSetDone={onMetronomeSetDone}
        />

        {/* 可折叠 3 条口诀 */}
        <button
          type="button"
          onClick={() => setCuesOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-xl bg-[var(--bg-page)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]"
        >
          <span>动作要点与发力口诀</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${cuesOpen ? 'rotate-180' : ''}`} />
        </button>
        {cuesOpen && (
          <ul className="space-y-1 rounded-xl bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {current.cues.map((cue, idx) => (
              <li key={idx} className="flex gap-2 leading-relaxed">
                <span className="font-mono font-bold text-[var(--accent)]">{idx + 1}.</span>
                <span>{cue}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 计时主训继续使用独立倒计时跟练卡（同步上方双格解剖图阶段高亮） */}
      {current.measure === 'time' && activeSet && !isResting && (
        <GuidedTimerCard
          stepKey={metronomeSetKey}
          mode="timed"
          durationSec={Math.max(5, activeSet.actualReps)}
          perSide={current.repUnit === 'per-side'}
          tone="accent"
          audio={audio}
          onFlash={onFlash ?? (() => {})}
          onVisualPhaseChange={setTimedVisualPhase}
          onComplete={() => {
            if (nextPendingIdx >= 0) onToggleSet(safeIdx, nextPendingIdx);
          }}
        />
      )}

      {/* 聚焦组次切换条 + 当前聚焦组操作行（支持一键展开全部组总览对比） */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
            {current.sets.map((s, idx) => {
              const isSelected = !allSetsExpanded && idx === focusedSetIdx;
              const isNextPending = idx === nextPendingIdx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setManualSetIdx(idx);
                    setAllSetsExpanded(false);
                  }}
                  aria-label={`查看第 ${idx + 1} 组`}
                  className={`tap-scale inline-flex h-8 min-w-[36px] shrink-0 items-center justify-center gap-0.5 rounded-xl px-2 font-mono text-xs font-black transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                      : s.completed
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : isNextPending
                          ? 'border border-[var(--accent)]/60 bg-[var(--bg-card)] text-[var(--accent)]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  {s.completed && <Check className="h-3 w-3 stroke-[3]" />}
                  <span>{idx + 1}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onAddSet(safeIdx)}
              aria-label="临时加 1 组"
              className="tap-scale inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAllSetsExpanded((v) => !v)}
            className="tap-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)]"
          >
            <span className="tabular-nums">
              {doneSetsCount}/{current.sets.length}
            </span>
            <span>{allSetsExpanded ? '收起' : '全部'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${allSetsExpanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {!allSetsExpanded ? (
          focusedSet && (
            <MainSetRow
              exercise={current}
              setItem={focusedSet}
              idx={focusedSetIdx}
              totalSets={current.sets.length}
              isNextPending={focusedSetIdx === nextPendingIdx}
              isSingleFocused
              onEdit={() => setEditingSetIdx(focusedSetIdx)}
              onToggle={() => onToggleSet(safeIdx, focusedSetIdx)}
              onRemove={() => handleRemoveSet(focusedSetIdx)}
            />
          )
        ) : (
          <div className="space-y-1.5">
            {current.sets.map((s, idx) => (
              <MainSetRow
                key={idx}
                exercise={current}
                setItem={s}
                idx={idx}
                totalSets={current.sets.length}
                isNextPending={idx === nextPendingIdx}
                isSingleFocused={false}
                onEdit={() => setEditingSetIdx(idx)}
                onToggle={() => onToggleSet(safeIdx, idx)}
                onRemove={() => handleRemoveSet(idx)}
              />
            ))}
          </div>
        )}
      </div>

      {/* 主训动作总览清单抽屉（与热身清单一致，带缩略图快速跳转） */}
      {listDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setListDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="主训清单"
        >
          <div
            className="flex max-h-[80dvh] w-full max-w-md flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black">
                  主训清单（{completedExCount}/{exercises.length}）
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  已完成 {totalDoneSets}/{totalAllSets} 组 · 点击动作快速跳转
                </p>
              </div>
              <button
                type="button"
                onClick={() => setListDrawerOpen(false)}
                aria-label="关闭清单"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] overflow-y-auto">
              {exercises.map((item, idx) => {
                const ex = EXERCISE_MAP[item.exerciseId] ?? customExercises[item.exerciseId];
                const done = item.sets.filter((s) => s.completed).length;
                const allDone = done === item.sets.length && item.sets.length > 0;
                const sampleSet = item.sets.find((s) => !s.completed) ?? item.sets[0];
                const sampleSummary = sampleSet
                  ? `${sampleSet.actualWeightKg !== undefined ? `${sampleSet.actualWeightKg}kg × ` : '自重 × '}${sampleSet.actualReps}${item.measure === 'time' ? 's' : ' 次'}`
                  : '';
                return (
                  <button
                    key={`${item.exerciseId}-${idx}`}
                    type="button"
                    onClick={() => {
                      onSelectExercise(idx);
                      setListDrawerOpen(false);
                    }}
                    className="tap-scale flex w-full items-center gap-2.5 py-2 text-left"
                  >
                    <ExerciseVisual
                      media={resolveExerciseMedia(ex, item.tier)}
                      name={item.displayName}
                      kind={ex?.kind}
                      variant="thumb"
                      className="h-10 w-13 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p
                          className={`truncate text-xs font-bold ${
                            idx === safeIdx ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {item.displayName}
                        </p>
                        <span className="shrink-0 rounded bg-[var(--bg-elevated)] px-1 py-0.5 font-mono text-[10px] font-bold text-[var(--text-secondary)]">
                          L{item.tier}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {item.sets.length} 组{sampleSummary ? ` · ${sampleSummary}` : ''}
                      </p>
                    </div>
                    <span
                      className={`inline-flex h-7 min-w-[44px] shrink-0 items-center justify-center gap-0.5 rounded-xl px-2 font-mono text-[11px] font-black ${
                        allDone
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : idx === safeIdx
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {allDone ? (
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      ) : (
                        `${done}/${item.sets.length}`
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 组参数大触控微调弹窗 */}
      {editingSetIdx !== null && current.sets[editingSetIdx] && (
        <SetQuickAdjustSheet
          exercise={current}
          canSyncDefaultWeight={exerciseUsesWeightAtTier(exDef, current.tier)}
          setIdx={editingSetIdx}
          setItem={current.sets[editingSetIdx]}
          dumbbellSteps={dumbbellSteps}
          onClose={() => setEditingSetIdx(null)}
          onApply={(patch) => onAdjustSet(safeIdx, editingSetIdx, patch)}
          onSyncDefaultWeight={(kg) => onSyncDefaultWeight(current.exerciseId, kg)}
        />
      )}
    </div>
  );
}
