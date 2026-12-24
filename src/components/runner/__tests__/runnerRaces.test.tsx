// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BottomNav } from '../../BottomNav';
import { NewRehabModuleCard } from '../../plans/NewRehabModuleCard';
import { SessionFinishModal } from '../SessionFinishModal';
import { WORKOUT_DRAFT_SLOT } from '../../../domain/workoutDraft';
import { useDriftFreeTimer } from '../../../hooks/useDriftFreeTimer';
import { useTempoMetronome } from '../../../hooks/useTempoMetronome';
import { useUnifiedStepTimer } from '../../../hooks/useUnifiedStepTimer';
import { db, ensureSeeded } from '../../../storage/db';
import { useAppStore } from '../../../stores/useAppStore';
import type { RehabDraftPayload, WorkoutDraftPayload } from '../../../types/models';

const playRestDoneMock = vi.fn();
const playSetCompleteMock = vi.fn();
const playMetronomePhaseMock = vi.fn();
const playPrepBeatMock = vi.fn();
const cancelSpeechMock = vi.fn();
const unlockMock = vi.fn();

const mockAudioApi = {
  unlock: unlockMock,
  cancelSpeech: cancelSpeechMock,
  playCheck: vi.fn(),
  playPrepBeat: playPrepBeatMock,
  playStartCue: vi.fn(),
  playMetronomePhase: playMetronomePhaseMock,
  playRestDone: playRestDoneMock,
  playSetComplete: playSetCompleteMock,
  playSwitchSide: vi.fn(),
  playLastRepsCue: vi.fn(),
  playFiveSecondsCue: vi.fn(),
  playTargetReached: vi.fn(),
  playBreathCue: vi.fn(),
  playRepTick: vi.fn(),
};

vi.mock('../../../hooks/useAudioCues', () => ({
  useAudioCues: () => mockAudioApi,
}));

vi.mock('../../../hooks/useWakeLock', () => ({
  useWakeLock: () => ({ supported: false, active: false }),
}));

// 动态导入依赖 mock 的页面组件
const { SessionRunner } = await import('../../../pages/SessionRunner');
const { RehabRunner } = await import('../../../pages/RehabRunner');

function makeWorkoutPayload(overrides: Partial<WorkoutDraftPayload> = {}): WorkoutDraftPayload {
  return {
    session: { cycle: 1, week: 1, day: 'D1' },
    sessionName: 'D1 上肢推力',
    isAdHoc: false,
    phase: 'main',
    startedAt: '2026-12-20T09:00:00.000Z',
    anklePreSkipped: false,
    warmupItems: [],
    activeWarmupIdx: 0,
    mainExercises: [
      {
        exerciseId: 'decline-deficit-pushup',
        displayName: '下斜深度俯卧撑',
        tier: 1,
        loadMode: 'bodyweight',
        repUnit: 'total',
        measure: 'reps',
        tempoStart: 'eccentric',
        toFailure: false,
        deload: false,
        cues: ['核心绷紧', '慢下控制', '推起呼气'],
        targetTags: ['上胸'],
        sets: [
          { targetReps: 10, actualReps: 10, tempo: '2-0-1', restSec: 60, completed: false },
          { targetReps: 10, actualReps: 10, tempo: '2-0-1', restSec: 60, completed: false },
        ],
      },
    ],
    activeExerciseIdx: 0,
    stretchItems: [],
    activeStretchIdx: 0,
    note: '',
    ...overrides,
  };
}

describe('Runner race-condition guards & UX dialogs (RTL)', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await ensureSeeded(db);
    await db.activeSessions.clear();
    await useAppStore.getState().reloadData();
    useAppStore.setState({ plansEditorDirty: false, activeRehabSlot: null });
  });

  afterEach(async () => {
    vi.useRealTimers();
    cleanup();
    await useAppStore.getState().flushPendingDraftWrites();
  });

  it('SessionFinishModal disables finish, discard, and backdrop dismiss while busy', () => {
    const onSubmit = vi.fn(async () => {});
    const onDiscard = vi.fn(async () => {});
    const onClose = vi.fn();

    render(
      <SessionFinishModal
        open={true}
        payload={makeWorkoutPayload()}
        progress={{
          completedSets: 2,
          totalSets: 2,
          ratio: 1,
          warmupDone: 0,
          warmupTotal: 0,
          stretchDone: 0,
          stretchTotal: 0,
          isUnderHalf: false,
        }}
        noteInput=""
        advanceAdHoc={false}
        confirmDiscard={true}
        busy={true}
        onNoteChange={vi.fn()}
        onAdvanceAdHocChange={vi.fn()}
        onConfirmDiscardChange={vi.fn()}
        onClose={onClose}
        onSubmit={onSubmit}
        onDiscard={onDiscard}
      />,
    );

    const submitBtn = screen.getByRole('button', { name: '正在保存…' });
    const confirmDiscardBtn = screen.getByRole('button', { name: '处理中…' });
    expect(submitBtn).toBeDisabled();
    expect(confirmDiscardBtn).toBeDisabled();

    // Backdrop click must NOT close modal while busy
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('BottomNav shows in-app confirmation modal when plansEditorDirty is true (never calls window.confirm)', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onChange = vi.fn();
    useAppStore.setState({ plansEditorDirty: true });

    render(<BottomNav current="plans" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: '今日' }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: '确认放弃未保存的计划修改' })).toBeInTheDocument();

    // Cancel stays on plans
    fireEvent.click(screen.getByRole('button', { name: '留在计划页' }));
    expect(onChange).not.toHaveBeenCalled();

    // Re-open and confirm switches tab and clears dirty state
    fireEvent.click(screen.getByRole('button', { name: '今日' }));
    fireEvent.click(screen.getByRole('button', { name: '放弃并切换' }));
    expect(onChange).toHaveBeenCalledWith('today');
    expect(useAppStore.getState().plansEditorDirty).toBe(false);
  });

  it('SessionRunner silently clears stale rest timer (overdueMs > 2000) without playing rest-done audio', async () => {
    const stalePayload = makeWorkoutPayload({
      restTimer: {
        endTimestamp: Date.now() - 12_000, // expired 12s ago while screen was locked
        totalSec: 60,
        label: '组休 60s',
      },
    });
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + 86_400_000).toISOString();
    useAppStore.setState({
      activeSessions: [
        {
          slot: WORKOUT_DRAFT_SLOT,
          kind: 'workout',
          startedAt: nowIso,
          updatedAt: nowIso,
          expiresAt: expiresIso,
          payload: stalePayload,
        },
      ],
    });

    render(<SessionRunner />);

    await vi.waitFor(() => {
      const draft = useAppStore
        .getState()
        .activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
      expect((draft?.payload as WorkoutDraftPayload | undefined)?.restTimer).toBeUndefined();
    });
    expect(playRestDoneMock).not.toHaveBeenCalled();
  });

  it('RehabRunner silently clears stale rest timer (overdueMs > 2000) without playing rest-done audio', async () => {
    const rehabSlot = 'rehab:right-ankle';
    const staleRehabPayload: RehabDraftPayload = {
      moduleId: 'right-ankle',
      moduleName: '右脚踝康复',
      mode: 'daily',
      stage: 1,
      startedAt: '2026-12-20T09:00:00.000Z',
      activeStepIdx: 0,
      steps: [
        {
          itemId: 's1-short-foot',
          exerciseId: 'rehab-short-foot',
          name: '短足训练',
          sideLabel: '仅右脚',
          perSide: false,
          cues: ['脚趾贴平', '足弓拱起', '保持 5 秒'],
          targetTags: ['足底内在肌'],
          sets: 3,
          completedSets: 1,
          reps: 10,
          holdSecPerRep: 5,
        },
      ],
      note: '',
      restTimer: {
        endTimestamp: Date.now() - 15_000,
        totalSec: 30,
        label: '短足训练 · 组休',
      },
    };

    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + 86_400_000).toISOString();
    useAppStore.setState({
      activeRehabSlot: rehabSlot,
      activeSessions: [
        {
          slot: rehabSlot,
          kind: 'rehab',
          startedAt: nowIso,
          updatedAt: nowIso,
          expiresAt: expiresIso,
          payload: staleRehabPayload,
        },
      ],
    });

    render(<RehabRunner />);

    await vi.waitFor(() => {
      const draft = useAppStore.getState().activeSessions.find((d) => d.slot === rehabSlot);
      expect((draft?.payload as RehabDraftPayload | undefined)?.restTimer).toBeUndefined();
    });
    expect(playRestDoneMock).not.toHaveBeenCalled();
  });

  it('NewRehabModuleCard opens without React Rules of Hooks violation', () => {
    const plans = useAppStore.getState().plans!;
    render(<NewRehabModuleCard plans={plans} onSaved={vi.fn()} />);

    const openBtn = screen.getByRole('button', { name: /新增康复模块/ });
    fireEvent.click(openBtn);
    expect(screen.getByPlaceholderText(/肩袖外旋稳定/)).toBeInTheDocument();
  });

  it('BottomNav dismisses unsaved confirmation modal on Escape and on external route change', () => {
    const onChange = vi.fn();
    useAppStore.setState({ plansEditorDirty: true });

    const { rerender } = render(<BottomNav current="plans" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: '今日' }));
    expect(screen.getByRole('dialog', { name: '确认放弃未保存的计划修改' })).toBeInTheDocument();

    // Pressing Escape dismisses the modal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('dialog', { name: '确认放弃未保存的计划修改' }),
    ).not.toBeInTheDocument();

    // Re-open, then simulate external route change (e.g. browser back to 'today')
    fireEvent.click(screen.getByRole('button', { name: '今日' }));
    expect(screen.getByRole('dialog', { name: '确认放弃未保存的计划修改' })).toBeInTheDocument();
    rerender(<BottomNav current="today" onChange={onChange} />);
    expect(
      screen.queryByRole('dialog', { name: '确认放弃未保存的计划修改' }),
    ).not.toBeInTheDocument();
  });

  it('useDriftFreeTimer immediately returns remainingSec=0 on the render where endTimestamp clears', () => {
    const future = Date.now() + 30_000;
    const { result, rerender } = renderHook(
      ({ end }: { end: number | undefined }) => useDriftFreeTimer(end),
      { initialProps: { end: future as number | undefined } },
    );
    expect(result.current.remainingSec).toBeGreaterThan(0);

    rerender({ end: undefined });
    expect(result.current.remainingSec).toBe(0);
    expect(result.current.running).toBe(false);
  });

  it('useTempoMetronome clears armed state on exercise switch and delays post-rest auto-start', () => {
    vi.useFakeTimers();
    const baseProps = {
      metronomeOn: true,
      enabled: true,
      exerciseKey: '0-pushup',
      setKey: '0-pushup-0',
      tempo: '2-0-1',
      tempoStart: 'eccentric' as const,
      targetReps: 10,
      repUnit: 'total' as const,
      toFailure: false,
      switchSideSec: 4,
      audio: mockAudioApi,
    };

    const { result, rerender } = renderHook((p: typeof baseProps) => useTempoMetronome(p), {
      initialProps: baseProps,
    });

    // Manually arm & start on Exercise 0
    act(() => result.current.start());
    expect(result.current.armed).toBe(true);
    expect(result.current.status).toBe('prep');

    // Enter rest (enabled: false) then finish rest (enabled: true) -> should delay auto-start by 850ms
    rerender({ ...baseProps, enabled: false });
    expect(result.current.status).toBe('idle');

    rerender({ ...baseProps, enabled: true, setKey: '0-pushup-1' });
    expect(result.current.status).toBe('idle'); // Not immediately firing on top of "Rest over"
    act(() => {
      vi.advanceTimersByTime(850);
    });
    expect(result.current.status).toBe('prep');

    // Switch to Exercise 1 -> disarms; switching back to Exercise 0 must NOT auto-start
    rerender({ ...baseProps, exerciseKey: '1-ohp', setKey: '1-ohp-0' });
    expect(result.current.armed).toBe(false);
    expect(result.current.status).toBe('idle');

    rerender({ ...baseProps, exerciseKey: '0-pushup', setKey: '0-pushup-1' });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.armed).toBe(false);
    expect(result.current.status).toBe('idle');
  });

  it('useUnifiedStepTimer does not call cancelSpeech on initial mount and guards against stepKey change', () => {
    vi.useFakeTimers();
    const onCompleteA = vi.fn();
    const onCompleteB = vi.fn();

    const { result, rerender } = renderHook(
      ({ stepKey, onComplete }: { stepKey: string; onComplete: () => void }) =>
        useUnifiedStepTimer({
          stepKey,
          mode: 'timed',
          durationSec: 5,
          perSide: false,
          audio: mockAudioApi,
          onComplete,
        }),
      { initialProps: { stepKey: 'step-A', onComplete: onCompleteA } },
    );

    // Initial mount must NOT call cancelSpeech (would cut off "Rest over" cue!)
    expect(cancelSpeechMock).not.toHaveBeenCalled();

    act(() => result.current.start());
    act(() => result.current.skipPrep());
    expect(result.current.status).toBe('running');

    // Switch to step-B right before timer finishes -> step-B must NEVER be auto-completed
    rerender({ stepKey: 'step-B', onComplete: onCompleteB });
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(onCompleteA).not.toHaveBeenCalled();
    expect(onCompleteB).not.toHaveBeenCalled();
  });
});
