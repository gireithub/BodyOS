import { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { LazyExerciseGuideModal as ExerciseGuideModal } from '../components/LazyExerciseGuideModal';
import { AdvancedPlansTab } from '../components/plans/AdvancedPlansTab';
import { ResistanceTabPanel } from '../components/plans/ResistanceTabPanel';
import { ScheduleMatrixTab } from '../components/plans/ScheduleMatrixTab';
import { SessionEditorPanel } from '../components/plans/SessionEditorPanel';
import { SegmentedControl, SplitMasterDetail } from '../components/ui/FormKit';
import { deriveQueueState } from '../domain/queue';
import { WORKOUT_DRAFT_SLOT } from '../domain/workoutDraft';
import { useAppStore } from '../stores/useAppStore';
import type { ExerciseDef, ResistanceTier, SessionRef } from '../types/models';

type PlansTab = 'resistance' | 'editor' | 'matrix' | 'advanced';

export function PlansPage() {
  const plans = useAppStore((s) => s.plans);
  const state = useAppStore((s) => s.state);
  const workouts = useAppStore((s) => s.workouts);
  const queueEvents = useAppStore((s) => s.queueEvents);
  const settlements = useAppStore((s) => s.settlements);
  const jumpToSession = useAppStore((s) => s.jumpToSession);
  const startWorkout = useAppStore((s) => s.startWorkout);
  const resumeWorkout = useAppStore((s) => s.resumeWorkout);
  const hasWorkoutDraft = useAppStore((s) =>
    s.activeSessions.some((d) => d.slot === WORKOUT_DRAFT_SLOT),
  );
  const setPlansEditorDirty = useAppStore((s) => s.setPlansEditorDirty);

  const [tab, setTab] = useState<PlansTab>('resistance');
  const [activeEditDay, setActiveEditDay] = useState<string>('D1');
  const [editorDirty, setEditorDirty] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<
    null | { kind: 'day'; day: string } | { kind: 'tab'; tab: PlansTab }
  >(null);
  const [pendingOverwriteStart, setPendingOverwriteStart] = useState<{
    ref: SessionRef;
    isAdHoc: boolean;
  } | null>(null);
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [guideModal, setGuideModal] = useState<{
    exercise: ExerciseDef;
    tier?: ResistanceTier;
  } | null>(null);

  useEffect(() => {
    setPlansEditorDirty(tab === 'editor' && editorDirty);
    return () => {
      setPlansEditorDirty(false);
    };
  }, [tab, editorDirty, setPlansEditorDirty]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 2400);
  };

  const queueState = useMemo(
    () => (plans ? deriveQueueState(plans.cycle, workouts, queueEvents, settlements) : null),
    [plans, workouts, queueEvents, settlements],
  );

  if (!plans || !state || !queueState) return null;

  const days = plans.cycle.days;
  const currentCycle = queueState.status === 'ready' ? queueState.session.cycle : queueState.cycle;
  const safeEditDay =
    days.includes(activeEditDay) &&
    plans.sessions[activeEditDay] &&
    !plans.sessions[activeEditDay].deletedAt
      ? activeEditDay
      : days[0] ?? 'D1';

  const requestTabSwitch = (nextTab: PlansTab) => {
    if (nextTab === tab) return;
    if (tab === 'editor' && editorDirty) {
      setPendingLeave({ kind: 'tab', tab: nextTab });
    } else {
      setTab(nextTab);
    }
  };

  const requestDaySwitch = (nextDay: string) => {
    if (nextDay === safeEditDay) return;
    if (editorDirty) {
      setPendingLeave({ kind: 'day', day: nextDay });
    } else {
      setActiveEditDay(nextDay);
    }
  };

  const requestStartFromMatrix = (ref: SessionRef, isAdHoc: boolean) => {
    if (hasWorkoutDraft) {
      setPendingOverwriteStart({ ref, isAdHoc });
    } else {
      void startWorkout(ref, isAdHoc);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-2 pb-6">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black tracking-tight">计划与调参</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {plans.cycle.weeks} 周 × {days.length} 分化 · 常规参数即时生效 · 宽屏支持双栏编辑
          </p>
        </div>
      </header>

      {/* 顶部 4 分段导航 */}
      <SegmentedControl
        className="w-full"
        value={tab}
        options={[
          { value: 'resistance', label: '负重等级' },
          { value: 'editor', label: '单节编辑' },
          { value: 'matrix', label: '课表总览' },
          { value: 'advanced', label: '高级配置' },
        ]}
        onChange={requestTabSwitch}
      />

      {/* Tab 1: 负重与抗阻等级 */}
      {tab === 'resistance' && (
        <ResistanceTabPanel
          plans={plans}
          state={state}
          days={days}
          onOpenGuide={(exercise, tier) => setGuideModal({ exercise, tier })}
        />
      )}

      {/* Tab 2: 单节编辑（桌面宽屏双栏主从） */}
      {tab === 'editor' && (
        <SplitMasterDetail
          master={
            <div className="surface-card space-y-1.5 rounded-3xl p-3">
              <div className="px-2 pb-1 text-[11px] font-bold text-[var(--text-secondary)]">
                选择要编辑的训练日
              </div>
              {days.map((dayId) => {
                const sess = plans.sessions[dayId];
                const active = dayId === safeEditDay;
                return (
                  <button
                    key={dayId}
                    type="button"
                    onClick={() => requestDaySwitch(dayId)}
                    className={`tap-scale flex w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-3 text-left transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-black">{dayId}</div>
                      <div className="truncate text-xs font-bold opacity-90">
                        {sess?.name ?? dayId}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        active ? 'bg-black/15' : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {sess?.exercises.length ?? 0} 项
                    </span>
                  </button>
                );
              })}
            </div>
          }
          detail={
            <SessionEditorPanel
              plans={plans}
              dayId={safeEditDay}
              onDirtyChange={setEditorDirty}
              onSaved={showToast}
              onPreview={(ex) => setGuideModal({ exercise: ex })}
            />
          }
        />
      )}

      {/* Tab 3: 课表总览矩阵 */}
      {tab === 'matrix' && (
        <ScheduleMatrixTab
          plans={plans}
          state={state}
          days={days}
          queueState={queueState}
          currentCycle={currentCycle}
          onJumpToSession={(ref) => {
            void jumpToSession(ref);
            showToast(`已将队列设为 W${ref.week} · ${ref.day}`);
          }}
          onStartFromMatrix={requestStartFromMatrix}
          onOpenGuide={(exercise, tier) => setGuideModal({ exercise, tier })}
        />
      )}

      {/* Tab 4: 全量高级配置 */}
      {tab === 'advanced' && (
        <AdvancedPlansTab
          plans={plans}
          state={state}
          onSaved={showToast}
          onSelectDay={(d) => {
            setActiveEditDay(d);
            setTab('editor');
          }}
          onPreviewExercise={(exercise) => setGuideModal({ exercise })}
        />
      )}

      {/* 切日 / 切标签未保存拦截弹窗 */}
      {pendingLeave && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setPendingLeave(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black">当前训练日尚未保存</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              直接离开将丢弃 {safeEditDay} 的未保存修改，确认放弃吗？
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (pendingLeave.kind === 'day') {
                    setActiveEditDay(pendingLeave.day);
                  } else {
                    setTab(pendingLeave.tab);
                  }
                  setEditorDirty(false);
                  setPendingLeave(null);
                }}
                className="flex-1 rounded-2xl bg-[var(--danger)] py-2.5 text-xs font-black text-white"
              >
                放弃修改并离开
              </button>
              <button
                type="button"
                onClick={() => setPendingLeave(null)}
                className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-2.5 text-xs font-bold"
              >
                留在当前页
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 覆盖进行中草稿二次确认弹窗 */}
      {pendingOverwriteStart && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setPendingOverwriteStart(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black">当前有进行中的训练草稿</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              直接开始 W{pendingOverwriteStart.ref.week}·{pendingOverwriteStart.ref.day}{' '}
              将覆盖当前未完成草稿。
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingOverwriteStart(null);
                  resumeWorkout();
                }}
                className="min-h-[44px] w-full rounded-2xl bg-[var(--accent)] text-xs font-black text-[var(--accent-fg)]"
              >
                继续原草稿
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = pendingOverwriteStart;
                    setPendingOverwriteStart(null);
                    void startWorkout(target.ref, target.isAdHoc);
                  }}
                  className="flex-1 rounded-2xl bg-[var(--danger)] py-2.5 text-xs font-black text-white"
                >
                  覆盖开始新课
                </button>
                <button
                  type="button"
                  onClick={() => setPendingOverwriteStart(null)}
                  className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-2.5 text-xs font-bold"
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ExerciseGuideModal
        exercise={guideModal?.exercise ?? null}
        tier={guideModal?.tier}
        onClose={() => setGuideModal(null)}
      />

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom,0px)-12px,6px)+4rem)] z-40 flex justify-center px-4">
          <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-card)]/95 px-4 py-2.5 text-xs font-bold shadow-2xl backdrop-blur-xl">
            <Check className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{toast}</span>
          </div>
        </div>
      )}
    </div>
  );
}
