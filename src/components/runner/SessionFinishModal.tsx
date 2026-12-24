import { Trash2 } from 'lucide-react';
import type { WorkoutDraftPayload } from '../../types/models';

export interface SessionFinishModalProps {
  open: boolean;
  payload: WorkoutDraftPayload;
  progress: {
    completedSets: number;
    totalSets: number;
    ratio: number;
    warmupDone: number;
    warmupTotal: number;
    stretchDone: number;
    stretchTotal: number;
    isUnderHalf: boolean;
  };
  noteInput: string;
  advanceAdHoc: boolean;
  confirmDiscard: boolean;
  busy: boolean;
  onNoteChange: (val: string) => void;
  onAdvanceAdHocChange: (val: boolean) => void;
  onConfirmDiscardChange: (val: boolean) => void;
  onClose: () => void;
  onSubmit: (opts: { outcome: 'completed' | 'incomplete'; advancesQueue: boolean }) => Promise<void>;
  onDiscard: () => Promise<void>;
}

export function SessionFinishModal({
  open,
  payload,
  progress,
  noteInput,
  advanceAdHoc,
  confirmDiscard,
  busy,
  onNoteChange,
  onAdvanceAdHocChange,
  onConfirmDiscardChange,
  onClose,
  onSubmit,
  onDiscard,
}: SessionFinishModalProps) {
  if (!open) return null;

  const belowHalf = progress.isUnderHalf;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
      onClick={() => {
        if (!busy) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h3 className="text-lg font-black">结束本次训练</h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            主训已完成{' '}
            <strong className="text-[var(--text-primary)]">
              {progress.completedSets}/{progress.totalSets}
            </strong>{' '}
            组（{Math.round(progress.ratio * 100)}%）· 热身 {progress.warmupDone}/
            {progress.warmupTotal} · 拉伸 {progress.stretchDone}/{progress.stretchTotal}
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
            本次备注（可选）
          </label>
          <textarea
            rows={2}
            value={noteInput}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder="例如：状态不错、最后一组力竭、右肩略紧…"
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>

        {payload.isAdHoc && !payload.originalAdvancesQueue && (
          <label className="flex items-center gap-2 rounded-2xl bg-[var(--bg-page)] px-3.5 py-2.5 text-xs font-semibold">
            <input
              type="checkbox"
              checked={advanceAdHoc}
              onChange={(e) => onAdvanceAdHocChange(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>从本节继续往后排（推进队列指针）</span>
          </label>
        )}

        {payload.originalAdvancesQueue ? (
          <div className="space-y-2">
            {progress.completedSets < progress.totalSets && (
              <p className="rounded-2xl bg-[var(--rehab-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--rehab)]">
                还剩 {progress.totalSets - progress.completedSets} 组未完成，本次保存将原地合并到今日记录，剩余组数稍后仍可继续补练。
              </p>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void onSubmit({ outcome: 'completed', advancesQueue: true })}
              className="tap-scale min-h-[50px] w-full rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] disabled:opacity-50"
            >
              {busy ? '正在保存…' : '保存补练进度（合并到今日记录）'}
            </button>
          </div>
        ) : belowHalf ? (
          <div className="space-y-2">
            <p className="rounded-2xl bg-[var(--rehab-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--rehab)]">
              本次完成组数不足 50%，可先打卡稍后回家补练，或直接算完成：
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onSubmit({ outcome: 'incomplete', advancesQueue: false })}
                className="tap-scale min-h-[48px] rounded-2xl bg-[var(--accent)] px-3 text-xs font-black text-[var(--accent-fg)] disabled:opacity-50"
              >
                先打卡，稍后补练本节
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void onSubmit({
                    outcome: 'completed',
                    advancesQueue: payload.isAdHoc ? advanceAdHoc : true,
                  })
                }
                className="tap-scale min-h-[48px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold disabled:opacity-50"
              >
                算完成（推进队列）
              </button>
            </div>
          </div>
        ) : progress.completedSets < progress.totalSets ? (
          <div className="space-y-2">
            <p className="rounded-2xl bg-[var(--rehab-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--rehab)]">
              尚余 {progress.totalSets - progress.completedSets} 组未完成，先保存打卡后今天随时可在今日页继续补练并合并记录。
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void onSubmit({
                  outcome: 'completed',
                  advancesQueue: payload.isAdHoc ? advanceAdHoc : true,
                })
              }
              className="tap-scale min-h-[50px] w-full rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] disabled:opacity-50"
            >
              {busy ? '正在保存…' : '保存并完成（剩余稍后仍可补练）'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onSubmit({ outcome: 'incomplete', advancesQueue: false })}
              className="tap-scale min-h-[46px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-bold text-[var(--text-primary)] disabled:opacity-50"
            >
              先打卡，稍后补练（暂不推队列）
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void onSubmit({
                outcome: 'completed',
                advancesQueue: payload.isAdHoc ? advanceAdHoc : true,
              })
            }
            className="tap-scale min-h-[50px] w-full rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] disabled:opacity-50"
          >
            {busy
              ? '正在保存…'
              : payload.editingLogId
                ? '保存补练记录并完成'
                : '保存训练记录并完成'}
          </button>
        )}

        <div className="border-t border-[var(--border-subtle)] pt-3">
          {!confirmDiscard ? (
            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={busy}
                onClick={() => onConfirmDiscardChange(true)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--danger)] disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>放弃草稿（不保存）</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-xl px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] disabled:opacity-45"
              >
                继续训练
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5">
              <span className="text-xs font-bold text-[var(--danger)]">
                确定放弃本次未保存草稿？
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onDiscard()}
                  className="rounded-xl bg-[var(--danger)] px-3 py-1.5 text-xs font-black text-white disabled:opacity-45"
                >
                  {busy ? '处理中…' : '确认放弃'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onConfirmDiscardChange(false)}
                  className="rounded-xl bg-[var(--bg-card)] px-3 py-1.5 text-xs font-bold disabled:opacity-45"
                >
                  取消
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
