import { useMemo, useState } from 'react';
import { Code2, Footprints, SlidersHorizontal } from 'lucide-react';
import { CustomExercisesAccordion } from './CustomExercisesAccordion';
import { CycleRulesAccordion } from './CycleRulesAccordion';
import { FlowsEditorAccordion } from './FlowsEditorAccordion';
import { NewRehabModuleCard } from './NewRehabModuleCard';
import { RehabModuleEditorAccordion } from './RehabModuleEditorAccordion';
import { SegmentedControl, ToggleSwitch } from '../ui/FormKit';
import { moduleHasBandCondition } from '../../domain/rehab';
import { useAppStore } from '../../stores/useAppStore';
import { canonicalizeJson } from '../../sync/serialize';
import type { ExerciseDef, PlansFile, StateFile } from '../../types/models';

export interface AdvancedPlansTabProps {
  plans: PlansFile;
  state: StateFile;
  onSaved: (msg: string) => void;
  onSelectDay: (dayId: string) => void;
  onPreviewExercise: (exercise: ExerciseDef) => void;
}

export function AdvancedPlansTab({
  plans,
  state,
  onSaved,
  onSelectDay,
  onPreviewExercise,
}: AdvancedPlansTabProps) {
  const updateRehabState = useAppStore((s) => s.updateRehabState);
  const savePlansFromJson = useAppStore((s) => s.savePlansFromJson);

  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState('');

  const activeRehabModules = useMemo(
    () => Object.values(plans.rehabModules).filter((m) => !m.deletedAt),
    [plans.rehabModules],
  );

  return (
    <div className="space-y-4">
      {/* 快速康复状态配置卡 */}
      <section className="surface-card space-y-3 rounded-3xl p-4">
        <div className="flex items-center gap-2">
          <Footprints className="h-5 w-5 text-[var(--rehab)]" />
          <h2 className="text-sm font-black">康复模块快捷状态</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {activeRehabModules.map((mod) => {
            const rState = state.rehabStates[mod.id] ?? {
              enabled: true,
              stage: mod.stages[0]?.stage ?? 1,
              useResistanceBand: false,
              affectedSide: 'right' as const,
            };
            const hasBandItems = moduleHasBandCondition(mod);
            return (
              <div
                key={mod.id}
                className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold">{mod.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {mod.schedule.type === 'daily'
                        ? '每日独立卡片'
                        : `每周目标 ${mod.schedule.target} 次`}
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={rState.enabled}
                    onChange={(v) => void updateRehabState(mod.id, { enabled: v })}
                    label={`启用 ${mod.name}`}
                  />
                </div>

                {mod.stages.length > 1 && (
                  <SegmentedControl
                    size="sm"
                    className="w-full"
                    value={rState.stage}
                    options={mod.stages.map((st) => ({
                      value: st.stage,
                      label: `阶段 ${st.stage}`,
                    }))}
                    onChange={(st) =>
                      void updateRehabState(mod.id, { stage: st, clearSnooze: true })
                    }
                  />
                )}

                {(mod.sided || hasBandItems) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    {mod.sided && (
                      <SegmentedControl
                        size="sm"
                        value={rState.affectedSide ?? 'right'}
                        options={[
                          {
                            value: 'right',
                            label: mod.id === 'right-ankle' ? '患侧：右脚' : '重点：右侧',
                          },
                          {
                            value: 'left',
                            label: mod.id === 'right-ankle' ? '患侧：左脚' : '重点：左侧',
                          },
                        ]}
                        onChange={(side) => void updateRehabState(mod.id, { affectedSide: side })}
                      />
                    )}
                    {hasBandItems && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                          弹力带增强
                        </span>
                        <ToggleSwitch
                          checked={rState.useResistanceBand}
                          onChange={(v) =>
                            void updateRehabState(mod.id, { useResistanceBand: v })
                          }
                          label="弹力带增强"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 全量可视化编辑器组 */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 px-1 text-xs font-extrabold text-[var(--text-secondary)]">
          <SlidersHorizontal className="h-4 w-4 text-[var(--accent)]" />
          <span>完整结构化可视化表单</span>
        </div>
        <FlowsEditorAccordion plans={plans} onSaved={onSaved} />
        {activeRehabModules.map((mod) => (
          <RehabModuleEditorAccordion key={mod.id} plans={plans} mod={mod} onSaved={onSaved} />
        ))}
        <NewRehabModuleCard plans={plans} onSaved={onSaved} />
        <CycleRulesAccordion plans={plans} onSaved={onSaved} onSelectDay={onSelectDay} />
        <CustomExercisesAccordion
          plans={plans}
          onSaved={onSaved}
          onPreview={onPreviewExercise}
        />
      </div>

      {/* 折叠兜底：高级 JSON 编辑器 */}
      <section className="surface-card overflow-hidden rounded-3xl">
        <button
          type="button"
          onClick={() => {
            if (!jsonOpen) {
              setJsonText(canonicalizeJson(plans));
              setJsonError('');
            }
            setJsonOpen((v) => !v);
          }}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-extrabold text-[var(--text-secondary)]"
        >
          <span className="inline-flex items-center gap-2">
            <Code2 className="h-4 w-4" />
            <span>高级 JSON 原始计划查看 / 批量导入（Zod 严格校验）</span>
          </span>
          <span>{jsonOpen ? '收起' : '展开'}</span>
        </button>
        {jsonOpen && (
          <div className="space-y-3 border-t border-[var(--border-subtle)] p-4">
            <textarea
              rows={12}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-[11px] outline-none focus:border-[var(--accent)]"
            />
            {jsonError && (
              <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                {jsonError}
              </p>
            )}
            <button
              type="button"
              onClick={async () => {
                try {
                  const { changedCount } = await savePlansFromJson(jsonText);
                  setJsonError('');
                  onSaved(`JSON 保存成功（更新 ${changedCount} 个单元）`);
                } catch (err) {
                  setJsonError(err instanceof Error ? err.message : 'JSON 格式错误');
                }
              }}
              className="tap-scale rounded-2xl bg-[var(--accent)] px-4 py-2 text-xs font-black text-[var(--accent-fg)]"
            >
              校验并保存 JSON
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
