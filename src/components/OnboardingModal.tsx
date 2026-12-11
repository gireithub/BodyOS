import { useState } from 'react';
import { DEFAULT_DUMBBELL_STEPS_KG } from '../catalog/defaultPlans';
import { useAppStore } from '../stores/useAppStore';
import { DumbbellStepsEditor, SegmentedControl, ToggleSwitch } from './ui/FormKit';

export function OnboardingModal() {
  const onboardingDone = useAppStore((s) => s.onboardingDone);
  const equipment = useAppStore((s) => s.state?.equipment);
  const ankleSide = useAppStore((s) => s.state?.rehabStates['right-ankle']?.affectedSide);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);

  const [steps, setSteps] = useState<number[]>(
    equipment?.dumbbellStepsKg ?? [...DEFAULT_DUMBBELL_STEPS_KG],
  );
  const [hasPullupBar, setHasPullupBar] = useState(equipment?.hasPullupBar ?? true);
  const [hasPushupBars, setHasPushupBars] = useState(equipment?.hasPushupBars ?? true);
  const [hasResistanceBand, setHasResistanceBand] = useState(equipment?.hasResistanceBand ?? false);
  const [affectedSide, setAffectedSide] = useState<'right' | 'left'>(ankleSide ?? 'right');

  if (onboardingDone) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 sm:items-center sm:p-4">
      <div className="surface-card max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl p-5 shadow-2xl">
        <div>
          <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-black text-[var(--accent)]">
            BodyOS · 离线优先
          </span>
          <h2 className="mt-2 text-xl font-black tracking-tight">欢迎使用 BodyOS</h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            所有数据默认保存在本机 IndexedDB，零隐私上传。可先快速设置器械档位与脚踝患侧，后续随时在设置页调整。
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
          <DumbbellStepsEditor steps={steps} onChange={setSteps} />
        </div>

        <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5">
          <div className="flex items-center justify-between py-2.5 text-xs font-bold">
            <span>单杠</span>
            <ToggleSwitch checked={hasPullupBar} onChange={setHasPullupBar} label="单杠" />
          </div>
          <div className="flex items-center justify-between py-2.5 text-xs font-bold">
            <span>俯卧撑支架</span>
            <ToggleSwitch checked={hasPushupBars} onChange={setHasPushupBars} label="俯卧撑支架" />
          </div>
          <div className="flex items-center justify-between py-2.5 text-xs font-bold">
            <span>弹力带（脚踝康复增强）</span>
            <ToggleSwitch
              checked={hasResistanceBand}
              onChange={setHasResistanceBand}
              label="弹力带"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[var(--text-secondary)]">脚踝康复重点侧</div>
          <SegmentedControl
            className="w-full"
            value={affectedSide}
            options={[
              { value: 'right', label: '右脚（默认）' },
              { value: 'left', label: '左脚' },
            ]}
            onChange={setAffectedSide}
          />
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => void completeOnboarding()}
            className="tap-scale min-h-[48px] flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-bold text-[var(--text-secondary)]"
          >
            跳过直接用
          </button>
          <button
            type="button"
            onClick={() =>
              void completeOnboarding({
                dumbbellStepsKg: steps.length > 0 ? steps : [...DEFAULT_DUMBBELL_STEPS_KG],
                hasPullupBar,
                hasPushupBars,
                hasResistanceBand,
                affectedSide,
              })
            }
            className="tap-scale min-h-[48px] flex-1 rounded-2xl bg-[var(--accent)] text-xs font-black text-[var(--accent-fg)]"
          >
            保存并开始
          </button>
        </div>
      </div>
    </div>
  );
}
