import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  listActiveExercises,
  slugifyId,
  upsertRehabModuleInPlans,
} from '../../domain/planEditor';
import { useAppStore } from '../../stores/useAppStore';
import { SegmentedControl, StepperField, ToggleSwitch } from '../ui/FormKit';
import type { PlansFile } from '../../types/models';

export interface NewRehabModuleCardProps {
  plans: PlansFile;
  onSaved: (msg: string) => void;
}

export function NewRehabModuleCard({ plans, onSaved }: NewRehabModuleCardProps) {
  const commitPlansUpdate = useAppStore((s) => s.commitPlansUpdate);
  const allExercises = useMemo(() => listActiveExercises(plans), [plans]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [scheduleType, setScheduleType] = useState<'daily' | 'weekly'>('daily');
  const [weeklyTarget, setWeeklyTarget] = useState(3);
  const [sided, setSided] = useState(false);
  const [error, setError] = useState('');
  // 所有 Hook 必须在任何条件 return 之前声明，避免展开卡片时触发 React Rules of Hooks 崩溃
  const [creating, setCreating] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="surface-card tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-3xl border-dashed text-xs font-extrabold text-[var(--text-secondary)] hover:border-[var(--rehab)] hover:text-[var(--rehab)]"
      >
        <Plus className="h-4 w-4" />
        <span>新增康复模块（如膝盖 / 肩袖 / 颈椎）</span>
      </button>
    );
  }

  const handleCreate = async () => {
    if (creating) return;
    if (!name.trim()) {
      setError('请填写新康复模块名称');
      return;
    }
    const id = slugifyId('rehab', name, new Set(Object.keys(plans.rehabModules)));
    if (plans.rehabModules[id] && !plans.rehabModules[id].deletedAt) {
      setError(`已存在同标识模块 "${id}"`);
      return;
    }
    const firstEx = allExercises.find((e) => e.kind === 'rehab') ?? allExercises[0];
    setError('');
    setCreating(true);
    try {
      await commitPlansUpdate((prev) =>
        upsertRehabModuleInPlans(prev, {
          id,
          name: name.trim(),
          ...(sided ? { sided: true } : {}),
          schedule:
            scheduleType === 'daily'
              ? { type: 'daily' }
              : { type: 'weekly', target: Math.max(1, weeklyTarget) },
          stages: [
            {
              stage: 1,
              title: '阶段 1 · 基础激活',
              summary: '建立无痛控制与基础稳定性',
              items: firstEx
                ? [{ id: 's1-item-1', exerciseId: firstEx.id, sets: 3, reps: 10, side: 'both' }]
                : [],
              criteria: [],
            },
          ],
        }),
      );
      setOpen(false);
      setName('');
      onSaved(`已创建康复模块「${name.trim()}」，现已同步出现在今日页`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建模块失败');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="surface-card space-y-3 rounded-3xl p-4 text-xs">
      <div className="text-sm font-black">新增康复模块</div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[var(--text-secondary)]">模块名称</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：肩袖外旋稳定 / 膝盖离心康复"
            className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-bold outline-none focus:border-[var(--accent)]"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[var(--text-secondary)]">打卡频率</label>
          <SegmentedControl
            size="sm"
            className="w-full"
            value={scheduleType}
            options={[
              { value: 'daily', label: '每日打卡' },
              { value: 'weekly', label: '每周目标' },
            ]}
            onChange={setScheduleType}
          />
        </div>
      </div>

      {scheduleType === 'weekly' && (
        <StepperField
          label="每周目标次数"
          unit="次/周"
          value={weeklyTarget}
          min={1}
          max={14}
          onChange={setWeeklyTarget}
          compact
        />
      )}

      <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-page)] px-3.5 py-2.5">
        <span className="font-bold text-[var(--text-secondary)]">区分重点患侧（左/右）</span>
        <ToggleSwitch checked={sided} onChange={setSided} label="区分重点患侧" />
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-2.5 font-bold text-[var(--danger)]">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError('');
          }}
          className="rounded-xl bg-[var(--bg-elevated)] px-3.5 py-2 font-bold text-[var(--text-secondary)]"
        >
          取消
        </button>
        <button
          type="button"
          disabled={creating}
          onClick={() => void handleCreate()}
          className="tap-scale rounded-xl bg-[var(--accent)] px-4 py-2 font-black text-[var(--accent-fg)] disabled:opacity-50"
        >
          {creating ? '创建中…' : '创建模块'}
        </button>
      </div>
    </div>
  );
}
