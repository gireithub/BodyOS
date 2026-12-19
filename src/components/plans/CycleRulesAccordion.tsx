import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { TEMPLATE_VERSION } from '../../catalog/defaultPlans';
import {
  addTrainingDayToPlans,
  applyCycleAndTierRulesEdit,
  deleteTrainingDayFromPlans,
} from '../../domain/planEditor';
import { useAppStore } from '../../stores/useAppStore';
import { ChipSelector, SegmentedControl, StepperField } from '../ui/FormKit';
import type { CycleConfig, PlansFile, ResistanceTier, TierRules, Unit } from '../../types/models';

interface CycleRulesAccordionProps {
  plans: PlansFile;
  onSaved: (msg: string) => void;
  onSelectDay: (dayId: string) => void;
}

const TIERS: ResistanceTier[] = [1, 2, 3, 4];

const TEMPO_PRESETS = [
  { value: '2-0-1', label: '2-0-1' },
  { value: '3-0-1', label: '3-0-1' },
  { value: '3-1-1', label: '3-1-1' },
  { value: '3-2-1', label: '3-2-1' },
  { value: '4-2-1', label: '4-2-1' },
];

export function CycleRulesAccordion({ plans, onSaved, onSelectDay }: CycleRulesAccordionProps) {
  const commitPlansUpdate = useAppStore((s) => s.commitPlansUpdate);
  const resetPlansToDefault = useAppStore((s) => s.resetPlansToDefault);

  const [rulesOpen, setRulesOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [weeks, setWeeks] = useState(plans.cycle.weeks);
  const [days, setDays] = useState<string[]>(plans.cycle.days);
  const [peakWeeks, setPeakWeeks] = useState<number[]>(plans.cycle.peakWeeks);
  const [deloadSessions, setDeloadSessions] = useState<Array<{ week: number; day: string }>>(
    plans.cycle.deloadSessions,
  );
  const [tempo, setTempo] = useState<Record<ResistanceTier, string>>({
    1: plans.tierRules.tempo[1] ?? '2-0-1',
    2: plans.tierRules.tempo[2] ?? '3-1-1',
    3: plans.tierRules.tempo[3] ?? '4-2-1',
    4: plans.tierRules.tempo[4] ?? '2-0-1',
  });
  const [restCapSec, setRestCapSec] = useState<Record<ResistanceTier, number>>({
    1: plans.tierRules.restCapSec[1] ?? 0,
    2: plans.tierRules.restCapSec[2] ?? 75,
    3: plans.tierRules.restCapSec[3] ?? 60,
    4: plans.tierRules.restCapSec[4] ?? 75,
  });
  const [passRatePct, setPassRatePct] = useState(Math.round(plans.tierRules.passRate * 100));
  const [dirty, setDirty] = useState(false);
  const [remoteUpdatedWhileDirty, setRemoteUpdatedWhileDirty] = useState(false);

  // 新增训练日表单
  const [addingDay, setAddingDay] = useState(false);
  const [newDayName, setNewDayName] = useState('');
  const [newDayFocus, setNewDayFocus] = useState<'upper' | 'lower'>('upper');
  const [confirmDeleteDay, setConfirmDeleteDay] = useState<string | null>(null);

  const hydrateFromPlans = () => {
    setWeeks(plans.cycle.weeks);
    setDays([...plans.cycle.days]);
    setPeakWeeks([...plans.cycle.peakWeeks]);
    setDeloadSessions(plans.cycle.deloadSessions.map((d) => ({ ...d })));
    setTempo({
      1: plans.tierRules.tempo[1] ?? '2-0-1',
      2: plans.tierRules.tempo[2] ?? '3-1-1',
      3: plans.tierRules.tempo[3] ?? '4-2-1',
      4: plans.tierRules.tempo[4] ?? '2-0-1',
    });
    setRestCapSec({
      1: plans.tierRules.restCapSec[1] ?? 0,
      2: plans.tierRules.restCapSec[2] ?? 75,
      3: plans.tierRules.restCapSec[3] ?? 60,
      4: plans.tierRules.restCapSec[4] ?? 75,
    });
    setPassRatePct(Math.round(plans.tierRules.passRate * 100));
    setDirty(false);
    setRemoteUpdatedWhileDirty(false);
  };

  useEffect(() => {
    if (dirty) {
      setRemoteUpdatedWhileDirty(true);
      return;
    }
    hydrateFromPlans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans.cycle.updatedAt, plans.tierRules.updatedAt]);

  const weekList = Array.from({ length: weeks }, (_, i) => i + 1);

  const moveDay = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= days.length) return;
    setDays((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, picked);
      return copy;
    });
    setDirty(true);
  };

  const togglePeakWeek = (w: number) => {
    setPeakWeeks((prev) =>
      prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w].sort((a, b) => a - b),
    );
    setDirty(true);
  };

  const toggleDeload = (week: number, day: string) => {
    setDeloadSessions((prev) => {
      const exists = prev.some((d) => d.week === week && d.day === day);
      return exists
        ? prev.filter((d) => !(d.week === week && d.day === day))
        : [...prev, { week, day }];
    });
    setDirty(true);
  };

  const handleSaveRules = async () => {
    setError('');
    setSaving(true);
    try {
      const cleanedRestCap: Partial<Record<ResistanceTier, number>> = {};
      for (const t of TIERS) {
        if (restCapSec[t] > 0) cleanedRestCap[t] = restCapSec[t];
      }
      const nextCycle: Omit<CycleConfig, keyof Unit> = {
        weeks,
        days,
        peakWeeks: peakWeeks.filter((w) => w >= 1 && w <= weeks),
        deloadSessions: deloadSessions.filter(
          (d) => d.week >= 1 && d.week <= weeks && days.includes(d.day),
        ),
      };
      const nextTierRules: Omit<TierRules, keyof Unit> = {
        tempo,
        restCapSec: cleanedRestCap,
        passRate: Math.min(1, Math.max(0.5, passRatePct / 100)),
      };
      await commitPlansUpdate((prev) =>
        applyCycleAndTierRulesEdit(prev, nextCycle, nextTierRules),
      );
      setDirty(false);
      onSaved('已保存周期结构与抗阻等级规则');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDay = async () => {
    if (!newDayName.trim()) {
      setError('请填写新训练日名称');
      return;
    }
    if (
      dirty &&
      !window.confirm('当前周期/等级规则有未保存修改，新增训练日将先丢弃这些未保存改动，确定继续吗？')
    ) {
      return;
    }
    setError('');
    setSaving(true);
    try {
      let createdId = '';
      await commitPlansUpdate((prev) => {
        const res = addTrainingDayToPlans(prev, {
          name: newDayName.trim(),
          focus: newDayFocus,
        });
        createdId = res.dayId;
        return res.nextPlans;
      });
      setDirty(false);
      setRemoteUpdatedWhileDirty(false);
      setAddingDay(false);
      setNewDayName('');
      onSaved(`已新增训练日 ${createdId}`);
      if (createdId) onSelectDay(createdId);
    } catch (err) {
      setError(err instanceof Error ? err.message : '新增训练日失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDay = async (dayId: string) => {
    if (
      dirty &&
      !window.confirm('当前周期/等级规则有未保存修改，删除训练日将先丢弃这些未保存改动，确定继续吗？')
    ) {
      return;
    }
    setError('');
    setSaving(true);
    try {
      await commitPlansUpdate((prev) => deleteTrainingDayFromPlans(prev, dayId));
      setDirty(false);
      setRemoteUpdatedWhileDirty(false);
      setConfirmDeleteDay(null);
      onSaved(`已删除训练日 ${dayId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除训练日失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="surface-card overflow-hidden rounded-3xl">
      <button
        type="button"
        onClick={() => setRulesOpen((v) => !v)}
        aria-expanded={rulesOpen}
        className="flex w-full items-center justify-between gap-2 px-4 py-4 text-left"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black">周期结构、减载与抗阻等级规则</div>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              {plans.cycle.weeks} 周 × {plans.cycle.days.length} 天 · 达标率 ≥{' '}
              {Math.round(plans.tierRules.passRate * 100)}% · 模板 {plans.templateVersion}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-[var(--text-secondary)] transition-transform ${
            rulesOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {rulesOpen && (
        <div className="space-y-4 border-t border-[var(--border-subtle)] p-4 text-xs">
          {remoteUpdatedWhileDirty && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-300">
              <span>云端周期规则已更新，当前保留你的本地草稿。</span>
              <button
                type="button"
                onClick={hydrateFromPlans}
                className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 text-amber-200"
              >
                放弃草稿并载入最新
              </button>
            </div>
          )}
          {/* 周期周数 & 达标率 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
              <StepperField
                label="周期总周数"
                unit="周"
                value={weeks}
                min={1}
                max={12}
                onChange={(v) => {
                  setWeeks(v);
                  setDirty(true);
                }}
                compact
              />
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
              <StepperField
                label="周期升阶达标率门槛"
                unit="%"
                value={passRatePct}
                min={50}
                max={100}
                step={5}
                onChange={(v) => {
                  setPassRatePct(v);
                  setDirty(true);
                }}
                compact
              />
            </div>
          </div>

          {/* 峰值周选择 */}
          <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
            <div className="text-[11px] font-bold text-[var(--text-secondary)]">
              结算峰值考核周（需在这些周保持高完成率才推荐升阶）
            </div>
            <div className="flex flex-wrap gap-1.5">
              {weekList.map((w) => {
                const active = peakWeeks.includes(w);
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => togglePeakWeek(w)}
                    className={`tap-scale rounded-xl border px-3 py-1.5 text-xs font-bold ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    第 {w} 周 {active ? '✓' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 训练日列表、排序与增删 */}
          <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                训练日顺序与管理（{days.length} 天）
              </span>
              <button
                type="button"
                onClick={() => setAddingDay((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-black text-[var(--accent)]"
              >
                <Plus className="h-3 w-3" />
                <span>新增训练日</span>
              </button>
            </div>

            {addingDay && (
              <div className="space-y-2.5 rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg-card)] p-3">
                <input
                  type="text"
                  value={newDayName}
                  onChange={(e) => setNewDayName(e.target.value)}
                  placeholder="新训练日名称（如：肩臂补充日）"
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SegmentedControl
                    size="sm"
                    value={newDayFocus}
                    options={[
                      { value: 'upper', label: '上肢主导' },
                      { value: 'lower', label: '下肢主导' },
                    ]}
                    onChange={setNewDayFocus}
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAddingDay(false)}
                      className="rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 font-bold text-[var(--text-secondary)]"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleAddDay()}
                      className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 font-black text-[var(--accent-fg)]"
                    >
                      创建并编辑
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {days.map((dayId, idx) => {
                const sess = plans.sessions[dayId];
                return (
                  <div
                    key={dayId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-card)] px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectDay(dayId)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="font-mono font-black text-[var(--accent)]">{dayId}</span>
                      <span className="ml-2 font-bold text-[var(--text-primary)]">
                        {sess?.name ?? dayId}
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveDay(idx, -1)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === days.length - 1}
                        onClick={() => moveDay(idx, 1)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      {days.length > 1 &&
                        (confirmDeleteDay === dayId ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteDay(dayId)}
                            className="rounded-lg bg-[var(--danger)] px-2 py-1 text-[11px] font-black text-white"
                          >
                            确认删
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDay(dayId)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 减载课次矩阵 */}
          <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
            <div className="text-[11px] font-bold text-[var(--text-secondary)]">
              减载恢复课次（点击格子切换，减载课自动回归标准节奏与 90s 组休）
            </div>
            <div className="overflow-x-auto">
              <div className="grid gap-1.5" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(48px, 1fr))` }}>
                <div />
                {days.map((d) => (
                  <div key={d} className="text-center font-mono text-[11px] font-bold text-[var(--text-secondary)]">
                    {d}
                  </div>
                ))}
                {weekList.map((w) => (
                  <div key={w} className="contents">
                    <div className="flex items-center text-[11px] font-bold text-[var(--text-secondary)]">
                      第 {w} 周
                    </div>
                    {days.map((d) => {
                      const isDeload = deloadSessions.some((x) => x.week === w && x.day === d);
                      return (
                        <button
                          key={`${w}-${d}`}
                          type="button"
                          onClick={() => toggleDeload(w, d)}
                          className={`h-8 rounded-xl border text-[11px] font-bold transition-colors ${
                            isDeload
                              ? 'border-[var(--timer)] bg-[var(--timer-soft)] text-[var(--timer)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)]'
                          }`}
                        >
                          {isDeload ? '减载' : '—'}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* L1~L4 等级合成规则 */}
          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
            <div className="text-[11px] font-bold text-[var(--text-secondary)]">
              L1 ~ L4 抗阻等级默认节奏与组休上限（0 秒表示不限制）
            </div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {TIERS.map((t) => (
                <div
                  key={t}
                  className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3"
                >
                  <div className="font-mono text-xs font-black text-[var(--accent)]">L{t} 规则</div>
                  <ChipSelector
                    label="目标节奏"
                    value={tempo[t]}
                    options={TEMPO_PRESETS}
                    onChange={(v) => {
                      setTempo((prev) => ({ ...prev, [t]: v }));
                      setDirty(true);
                    }}
                  />
                  <StepperField
                    label="组休上限"
                    unit="秒（0=不限）"
                    value={restCapSec[t]}
                    min={0}
                    max={180}
                    step={15}
                    onChange={(v) => {
                      setRestCapSec((prev) => ({ ...prev, [t]: v }));
                      setDirty(true);
                    }}
                    compact
                  />
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--danger)]">
              {error}
            </div>
          )}

          {/* 保存规则 & 重置默认模板 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--rehab)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重置课表为默认模板（{TEMPLATE_VERSION}）</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await resetPlansToDefault();
                    setConfirmReset(false);
                    onSaved('已重置全部课表为默认模板');
                  }}
                  className="rounded-xl bg-[var(--danger)] px-3 py-1.5 text-xs font-black text-white"
                >
                  确认重置
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-bold"
                >
                  取消
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={saving || !dirty}
              onClick={() => void handleSaveRules()}
              className="tap-scale rounded-2xl bg-[var(--accent)] px-5 py-2.5 text-xs font-black text-[var(--accent-fg)] disabled:opacity-45"
            >
              {saving ? '保存中…' : '保存周期与等级规则'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
