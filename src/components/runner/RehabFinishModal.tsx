import { Trash2 } from 'lucide-react';
import type { RehabCriterion, RehabDraftPayload } from '../../types/models';

export interface RehabFinishModalProps {
  open: boolean;
  acute: boolean;
  payload: RehabDraftPayload;
  completedStepsCount: number;
  criteria: RehabCriterion[];
  assessment: Record<string, boolean | number>;
  noteInput: string;
  confirmDiscard: boolean;
  busy: boolean;
  onAssessmentChange: (
    updater: (prev: Record<string, boolean | number>) => Record<string, boolean | number>,
  ) => void;
  onNoteChange: (val: string) => void;
  onConfirmDiscardChange: (val: boolean) => void;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  onDiscard: () => Promise<void>;
}

export function RehabFinishModal({
  open,
  acute,
  payload,
  completedStepsCount,
  criteria,
  assessment,
  noteInput,
  confirmDiscard,
  busy,
  onAssessmentChange,
  onNoteChange,
  onConfirmDiscardChange,
  onClose,
  onSubmit,
  onDiscard,
}: RehabFinishModalProps) {
  if (!open) return null;

  const zeroSetsCompleted = !acute && payload.steps.every((s) => s.completedSets === 0);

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
          <h3 className="text-lg font-black">
            {payload.editingLogId ? `补练完成 · ${payload.moduleName}` : `完成 ${payload.moduleName}`}
          </h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            已完成 {completedStepsCount}/{payload.steps.length} 项动作
          </p>
        </div>

        {!acute && completedStepsCount < payload.steps.length && (
          <p className="rounded-2xl bg-[var(--rehab-soft)] px-3.5 py-2.5 text-xs leading-relaxed font-semibold text-[var(--rehab)]">
            还剩 {payload.steps.length - completedStepsCount} 项未完成，先保存打卡不影响今日打卡，回家可在今日页一键继续补练剩余动作。
          </p>
        )}

        {criteria.length > 0 && (
          <div className="space-y-2.5 rounded-2xl bg-[var(--bg-page)] p-3.5">
            <div className="text-xs font-bold text-[var(--rehab)]">
              阶段 {payload.stage} 升阶自评（可选）
            </div>
            {criteria.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="leading-snug text-[var(--text-primary)]">{c.label}</span>
                {c.type === 'boolean' ? (
                  <div className="inline-flex shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5">
                    {[
                      { v: true, label: '是' },
                      { v: false, label: '否' },
                    ].map((opt) => (
                      <button
                        key={String(opt.v)}
                        type="button"
                        onClick={() =>
                          onAssessmentChange((prev) => ({ ...prev, [c.id]: opt.v }))
                        }
                        className={`rounded-lg px-3 py-1 font-bold ${
                          assessment[c.id] === opt.v
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder={c.threshold ? `≥${c.threshold}` : '数值'}
                    value={typeof assessment[c.id] === 'number' ? String(assessment[c.id]) : ''}
                    onChange={(e) => {
                      const n = Number.parseFloat(e.target.value);
                      onAssessmentChange((prev) => {
                        const copy = { ...prev };
                        if (Number.isFinite(n)) copy[c.id] = n;
                        else delete copy[c.id];
                        return copy;
                      });
                    }}
                    className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-center font-mono text-xs outline-none focus:border-[var(--accent)]"
                  />
                )}
              </div>
            ))}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
            体感备注（可选）
          </label>
          <textarea
            rows={2}
            value={noteInput}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder={
              acute
                ? '例如：站姿拉伸后腰部轻松很多、右侧臀肌较紧…'
                : '例如：单脚站稳了很多、外踝轻微酸胀…'
            }
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>

        {zeroSetsCompleted && (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
            请至少完成 1 组动作后再保存打卡，0 组空记录不会计入连续打卡或周目标。
          </p>
        )}

        <button
          type="button"
          disabled={busy || zeroSetsCompleted}
          onClick={() => void onSubmit()}
          className="tap-scale min-h-[50px] w-full rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] disabled:opacity-45"
        >
          {busy ? '正在保存…' : payload.editingLogId ? '保存补练进度' : '保存打卡记录'}
        </button>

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
                <span>放弃草稿</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-xl px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] disabled:opacity-45"
              >
                继续练习
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5">
              <span className="text-xs font-bold text-[var(--danger)]">确定放弃当前草稿？</span>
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
