import { useState } from 'react';
import { DEFAULT_DUMBBELL_STEPS_KG } from '../catalog/defaultPlans';
import { useAppStore } from '../stores/useAppStore';

export function OnboardingModal() {
  const { onboardingDone, state, completeOnboarding } = useAppStore();
  const [stepsText, setStepsText] = useState(
    (state?.equipment.dumbbellStepsKg ?? DEFAULT_DUMBBELL_STEPS_KG).join(', '),
  );
  const [hasPullupBar, setHasPullupBar] = useState(state?.equipment.hasPullupBar ?? true);
  const [hasPushupBars, setHasPushupBars] = useState(state?.equipment.hasPushupBars ?? true);
  const [hasResistanceBand, setHasResistanceBand] = useState(
    state?.equipment.hasResistanceBand ?? false,
  );
  const [affectedSide, setAffectedSide] = useState<'right' | 'left'>(
    state?.rehabStates['right-ankle']?.affectedSide ?? 'right',
  );
  const [error, setError] = useState('');

  if (onboardingDone) return null;

  const handleSave = async () => {
    const parsed = stepsText
      .split(/[,，\s]+/)
      .map((s) => Number.parseFloat(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);

    const unique = Array.from(new Set(parsed));
    if (unique.length === 0) {
      setError('请至少输入一个有效的哑铃重量档位（如 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11）');
      return;
    }

    await completeOnboarding({
      dumbbellStepsKg: unique,
      hasPullupBar,
      hasPushupBars,
      hasResistanceBand,
      affectedSide,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl">
        <h2 className="text-lg font-bold">欢迎使用 BodyOS</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          所有数据默认纯本地存储，零隐私上传。可先快速确认器械与脚踝患侧，或直接跳过使用通用模板。
        </p>

        <div className="mt-4 space-y-3 text-sm">
          <div>
            <label className="mb-1 block font-medium">哑铃可选重量档位（kg，逗号分隔）</label>
            <input
              type="text"
              value={stepsText}
              onChange={(e) => {
                setStepsText(e.target.value);
                setError('');
              }}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
            />
            {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setHasPullupBar((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                hasPullupBar
                  ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              单杠 {hasPullupBar ? '✓' : ''}
            </button>
            <button
              type="button"
              onClick={() => setHasPushupBars((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                hasPushupBars
                  ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              俯卧撑支架 {hasPushupBars ? '✓' : ''}
            </button>
            <button
              type="button"
              onClick={() => setHasResistanceBand((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                hasResistanceBand
                  ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              弹力带 {hasResistanceBand ? '✓' : ''}
            </button>
          </div>

          <div>
            <span className="mb-1 block font-medium">脚踝康复重点患侧</span>
            <div className="grid grid-cols-2 gap-2">
              {(['right', 'left'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setAffectedSide(side)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    affectedSide === side
                      ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {side === 'right' ? '右脚（默认）' : '左脚'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => void completeOnboarding()}
            className="flex-1 rounded-xl border border-[var(--border-subtle)] px-4 py-3 text-sm font-medium text-[var(--text-secondary)]"
          >
            跳过直接用
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-bold text-[var(--accent-fg)]"
          >
            保存并开始
          </button>
        </div>
      </div>
    </div>
  );
}
