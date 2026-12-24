import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  ExercisePickerSheet,
  SegmentedControl,
  StepperField,
  ToggleSwitch,
} from '../ui/FormKit';
import type { ExerciseDef, RehabItem } from '../../types/models';

export interface RehabItemListEditorProps {
  items: RehabItem[];
  allExercises: ExerciseDef[];
  customIds: Set<string>;
  protectiveIds?: string[];
  onToggleProtective?: (itemId: string) => void;
  onChange: (next: RehabItem[]) => void;
  addLabel?: string;
}

export function RehabItemListEditor({
  items,
  allExercises,
  customIds,
  protectiveIds,
  onToggleProtective,
  onChange,
  addLabel = '添加动作',
}: RehabItemListEditorProps) {
  const [pickerTarget, setPickerTarget] = useState<number | 'add' | null>(null);
  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e])), [allExercises]);

  const moveItem = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const copy = [...items];
    const [picked] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, picked);
    onChange(copy);
  };

  const updateItem = (idx: number, patch: Partial<RehabItem>) => {
    onChange(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  return (
    <div className="space-y-2.5">
      {items.map((item, idx) => {
        const ex = exMap.get(item.exerciseId);
        const isTimed = item.durationSec !== undefined && item.reps === undefined;
        const isProtective = protectiveIds?.includes(item.id) ?? false;

        return (
          <div
            key={`${item.id}-${idx}`}
            className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPickerTarget(idx)}
                className="min-w-0 flex-1 text-left"
              >
                <span className="text-xs font-black text-[var(--text-primary)] underline decoration-dotted underline-offset-4">
                  {idx + 1}. {ex?.name ?? item.exerciseId}
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChange(items.filter((_, i) => i !== idx))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <StepperField
                label="组数"
                unit="组"
                value={item.sets}
                min={1}
                max={10}
                onChange={(v) => updateItem(idx, { sets: v })}
                compact
              />
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-[var(--text-secondary)]">计量方式</div>
                <SegmentedControl
                  size="sm"
                  className="w-full"
                  value={isTimed ? 'time' : 'reps'}
                  options={[
                    { value: 'reps', label: '按次数' },
                    { value: 'time', label: '按秒数' },
                  ]}
                  onChange={(m) =>
                    updateItem(
                      idx,
                      m === 'time'
                        ? { durationSec: item.durationSec ?? 30, reps: undefined }
                        : { reps: item.reps ?? 10, durationSec: undefined },
                    )
                  }
                />
              </div>
              {isTimed ? (
                <StepperField
                  label="时长"
                  unit="秒"
                  value={item.durationSec ?? 30}
                  min={5}
                  max={300}
                  step={5}
                  onChange={(v) => updateItem(idx, { durationSec: v })}
                  compact
                />
              ) : (
                <StepperField
                  label="次数"
                  unit="次"
                  value={item.reps ?? 10}
                  min={1}
                  max={100}
                  onChange={(v) => updateItem(idx, { reps: v })}
                  compact
                />
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-[var(--text-secondary)]">执行侧别</div>
                <SegmentedControl
                  size="sm"
                  className="w-full"
                  value={item.side ?? 'both'}
                  options={[
                    { value: 'both', label: '双侧' },
                    { value: 'affected', label: '仅患侧' },
                    { value: 'other', label: '仅健侧' },
                  ]}
                  onChange={(v) => updateItem(idx, { side: v })}
                />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-[var(--text-secondary)]">弹力带条件</div>
                <SegmentedControl
                  size="sm"
                  className="w-full"
                  value={item.bandCondition ?? 'always'}
                  options={[
                    { value: 'always', label: '始终显示' },
                    { value: 'without-band', label: '无弹力带' },
                    { value: 'with-band', label: '有弹力带' },
                  ]}
                  onChange={(v) => updateItem(idx, { bandCondition: v })}
                />
              </div>
            </div>

            {onToggleProtective && (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
                <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                  纳入「红灯保护降阶版」清单
                </span>
                <ToggleSwitch
                  checked={isProtective}
                  onChange={() => onToggleProtective(item.id)}
                  label="纳入保护降阶"
                />
              </div>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => setPickerTarget('add')}
        className="tap-scale flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--border-strong)] text-xs font-extrabold text-[var(--text-secondary)] hover:border-[var(--rehab)] hover:text-[var(--rehab)]"
      >
        <Plus className="h-4 w-4" />
        <span>{addLabel}</span>
      </button>

      <ExercisePickerSheet
        open={pickerTarget !== null}
        title={pickerTarget === 'add' ? '添加康复动作' : '替换为其他动作'}
        exercises={allExercises}
        customIds={customIds}
        defaultKind="rehab"
        onClose={() => setPickerTarget(null)}
        onSelect={(ex) => {
          if (pickerTarget === 'add') {
            const newId = `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
            onChange([
              ...items,
              ex.measure === 'time'
                ? {
                    id: newId,
                    exerciseId: ex.id,
                    sets: 3,
                    durationSec: 30,
                    side: 'both',
                    bandCondition: 'always',
                  }
                : {
                    id: newId,
                    exerciseId: ex.id,
                    sets: 3,
                    reps: 10,
                    side: 'both',
                    bandCondition: 'always',
                  },
            ]);
          } else if (typeof pickerTarget === 'number') {
            updateItem(pickerTarget, { exerciseId: ex.id });
          }
        }}
      />
    </div>
  );
}
