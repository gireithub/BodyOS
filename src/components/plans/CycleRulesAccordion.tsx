import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { TEMPLATE_VERSION } from '../../catalog/defaultPlans';
import {
  addTrainingDayToPlans,
  applyCycleAndTierRulesEdit,
  deleteTrainingDayFromPlans,
} from '../../domain/planEditor';
import { useAppStore } from '../../stores/useAppStore';
import type { CycleConfig, PlansFileV3, ResistanceTier, TierRules, Unit } from '../../types/models';

interface CycleRulesAccordionProps {
  plans: PlansFileV3;
  onSaved: (msg: string) => void;
  onSelectDay: (dayId: string) => void;
}

const TIERS: ResistanceTier[] = [1, 2, 3, 4];

export function CycleRulesAccordion({ plans, onSaved, onSelectDay }: CycleRulesAccordionProps) {
  const { commitPlansUpdate, resetPlansToDefault } = useAppStore();

  const [rulesOpen, setRulesOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Cycle & TierRules local draft
  const [weeks, setWeeks] = useState(plans.cycle.weeks);
  const [days, setDays] = useState<string[]>(plans.cycle.days);
  const [peakWeeks, setPeakWeeks] = useState<number[]>(plans.cycle.peakWeeks);
  const [deloadSessions, setDeloadSessions] = useState<Array<{ week: number; day: string }>>(
    plans.cycle.deloadSessions,
  );
  const [tempo, setTempo] = useState<Record<ResistanceTier, string>>({
    1: plans.tierRules.tempo[1] ?? '2-0-1',
    2: plans.tierRules.tempo[2] ?? '3-0-1',
    3: plans.tierRules.tempo[3] ?? '3-1-1',
    4: plans.tierRules.tempo[4] ?? '2-0-1',
  });
  const [restCapSec, setRestCapSec] = useState<Record<ResistanceTier, string>>({
    1: plans.tierRules.restCapSec[1] !== undefined ? String(plans.tierRules.restCapSec[1]) : '',
    2: plans.tierRules.restCapSec[2] !== undefined ? String(plans.tierRules.restCapSec[2]) : '',
    3: plans.tierRules.restCapSec[3] !== undefined ? String(plans.tierRules.restCapSec[3]) : '',
    4: plans.tierRules.restCapSec[4] !== undefined ? String(plans.tierRules.restCapSec[4]) : '',
  });
  const [passRatePct, setPassRatePct] = useState(Math.round(plans.tierRules.passRate * 100));

  // Inline add training day
  const [addingDay, setAddingDay] = useState(false);
  const [newDayName, setNewDayName] = useState('');
  const [newDayFocus, setNewDayFocus] = useState<'upper' | 'lower'>('upper');

  const syncFromPlans = () => {
    setWeeks(plans.cycle.weeks);
    setDays([...plans.cycle.days]);
    setPeakWeeks([...plans.cycle.peakWeeks]);
    setDeloadSessions(plans.cycle.deloadSessions.map((d) => ({ ...d })));
    setTempo({
      1: plans.tierRules.tempo[1] ?? '2-0-1',
      2: plans.tierRules.tempo[2] ?? '3-0-1',
      3: plans.tierRules.tempo[3] ?? '3-1-1',
      4: plans.tierRules.tempo[4] ?? '2-0-1',
    });
    setRestCapSec({
      1: plans.tierRules.restCapSec[1] !== undefined ? String(plans.tierRules.restCapSec[1]) : '',
      2: plans.tierRules.restCapSec[2] !== undefined ? String(plans.tierRules.restCapSec[2]) : '',
      3: plans.tierRules.restCapSec[3] !== undefined ? String(plans.tierRules.restCapSec[3]) : '',
      4: plans.tierRules.restCapSec[4] !== undefined ? String(plans.tierRules.restCapSec[4]) : '',
    });
    setPassRatePct(Math.round(plans.tierRules.passRate * 100));
    setError('');
  };

  useEffect(() => {
    syncFromPlans();
  }, [plans.cycle.updatedAt, plans.tierRules.updatedAt, plans.cycle.days.join(',')]);

  const weekNumbers = Array.from({ length: Math.max(1, Math.min(12, weeks)) }, (_, i) => i + 1);

  const togglePeakWeek = (w: number) => {
    setPeakWeeks((prev) =>
      prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w].sort((a, b) => a - b),
    );
  };

  const isDeload = (w: number, d: string) =>
    deloadSessions.some((entry) => entry.week === w && entry.day === d);

  const toggleDeload = (w: number, d: string) => {
    setDeloadSessions((prev) => {
      const exists = prev.some((entry) => entry.week === w && entry.day === d);
      if (exists) {
        return prev.filter((entry) => !(entry.week === w && entry.day === d));
      }
      return [...prev, { week: w, day: d }];
    });
  };

  const moveDay = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= days.length) return;
    setDays((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, picked);
      return copy;
    });
  };

  const handleSaveRules = async () => {
    setSaving(true);
    setError('');
    try {
      const nextCycle: Omit<CycleConfig, keyof Unit> = {
        weeks,
        days,
        peakWeeks,
        deloadSessions,
      };
      const parsedRestCap: Partial<Record<ResistanceTier, number>> = {};
      for (const t of TIERS) {
        const raw = restCapSec[t].trim();
        if (!raw) continue;
        const n = Number.parseInt(raw, 10);
        if (!Number.isFinite(n) || n <= 0) {
          throw new Error(`L${t} 组休上限必须为正整数或留空`);
        }
        parsedRestCap[t] = n;
      }
      const nextTierRules: Omit<TierRules, keyof Unit> = {
        tempo,
        restCapSec: parsedRestCap,
        passRate: Math.min(1, Math.max(0, passRatePct / 100)),
      };
      const { changedCount } = await commitPlansUpdate((prev) =>
        applyCycleAndTierRulesEdit(prev, nextCycle, nextTierRules),
      );
      onSaved(changedCount > 0 ? '已保存周期与进阶规则' : '内容无变化');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDay = async () => {
    setError('');
    try {
      let createdId = '';
      await commitPlansUpdate((prev) => {
        const res = addTrainingDayToPlans(prev, {
          name: newDayName,
          focus: newDayFocus,
        });
        createdId = res.dayId;
        return res.nextPlans;
      });
      setNewDayName('');
      setAddingDay(false);
      if (createdId) onSelectDay(createdId);
      onSaved(`已新增训练日 ${createdId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '新增训练日失败');
    }
  };

  const handleDeleteDay = async (dayId: string) => {
    setError('');
    try {
      await commitPlansUpdate((prev) => deleteTrainingDayFromPlans(prev, dayId));
      onSaved(`已删除训练日 ${dayId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除训练日失败');
    }
  };

  return (
    <div className="space-y-3">
      {/* 周期与进阶规则（默认折叠） */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <button
          type="button"
          onClick={() => setRulesOpen((v) => !v)}
          aria-expanded={rulesOpen}
          className="flex w-full items-center justify-between gap-2 p-4 text-left"
        >
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[var(--accent)]" />
            <div>
              <div className="text-sm font-bold">周期与进阶规则</div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {plans.cycle.weeks} 周 · {plans.cycle.days.length} 天 · 峰值周 W
                {plans.cycle.peakWeeks.join('/W') || '—'} · 达标率{' '}
                {Math.round(plans.tierRules.passRate * 100)}%
              </div>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform ${
              rulesOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {rulesOpen && (
          <div className="space-y-4 border-t border-[var(--border-subtle)] px-4 pt-3 pb-4 text-xs">
            {/* 周期周数 */}
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-page)] p-3">
              <div>
                <div className="font-semibold">周期总周数</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  增周自动复制上一周处方；减周自动清理越界峰值周与减载
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setWeeks((w) => Math.max(1, w - 1))}
                  className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] font-bold"
                >
                  −
                </button>
                <span className="w-8 text-center font-mono text-sm font-bold">{weeks}</span>
                <button
                  type="button"
                  onClick={() => setWeeks((w) => Math.min(12, w + 1))}
                  className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] font-bold"
                >
                  +
                </button>
              </div>
            </div>

            {/* 训练日顺序与增删 */}
            <div className="space-y-2 rounded-xl bg-[var(--bg-page)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">训练日顺序（{days.length} 天）</span>
                <button
                  type="button"
                  onClick={() => setAddingDay((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)]/15 px-2.5 py-1 text-[11px] font-bold text-[var(--accent)]"
                >
                  <Plus className="h-3 w-3" />
                  新增训练日
                </button>
              </div>

              {addingDay && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-card)] p-2.5">
                  <input
                    type="text"
                    placeholder="课名，如：核心与弱项补强"
                    value={newDayName}
                    onChange={(e) => setNewDayName(e.target.value)}
                    className="min-w-[140px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 outline-none focus:border-[var(--accent)]"
                  />
                  <select
                    aria-label="新训练日上下肢分类"
                    value={newDayFocus}
                    onChange={(e) => setNewDayFocus(e.target.value as 'upper' | 'lower')}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5"
                  >
                    <option value="upper">上肢</option>
                    <option value="lower">下肢</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleAddDay()}
                    className="rounded-lg bg-[var(--accent)] px-3 py-1.5 font-bold text-[var(--accent-fg)]"
                  >
                    添加
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                {days.map((d, idx) => {
                  const s = plans.sessions[d];
                  return (
                    <div
                      key={d}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono font-bold text-[var(--accent)]">{d}</span>
                        <span className="ml-2 text-[var(--text-secondary)]">
                          {s?.name ?? '未命名'}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveDay(idx, -1)}
                          aria-label={`上移 ${d}`}
                          className="rounded-md border border-[var(--border-subtle)] p-1 text-[var(--text-secondary)] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === days.length - 1}
                          onClick={() => moveDay(idx, 1)}
                          aria-label={`下移 ${d}`}
                          className="rounded-md border border-[var(--border-subtle)] p-1 text-[var(--text-secondary)] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {days.length > 1 && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteDay(d)}
                            aria-label={`删除 ${d}`}
                            className="rounded-md border border-red-500/30 p-1 text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 峰值周 */}
            <div className="space-y-2 rounded-xl bg-[var(--bg-page)] p-3">
              <div className="font-semibold">峰值周（用于周期结算考核）</div>
              <div className="flex flex-wrap gap-1.5">
                {weekNumbers.map((w) => {
                  const active = peakWeeks.includes(w);
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => togglePeakWeek(w)}
                      className={`rounded-lg px-3 py-1.5 font-mono font-bold transition-colors ${
                        active
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                      }`}
                    >
                      W{w}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 减载课次矩阵 */}
            <div className="space-y-2 rounded-xl bg-[var(--bg-page)] p-3">
              <div>
                <div className="font-semibold">减载课次（点击格子切换）</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  减载课次将忽略抗阻等级加成，保持轻载恢复
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-center text-[11px]">
                  <thead>
                    <tr className="text-[var(--text-secondary)]">
                      <th className="p-1 text-left">周\日</th>
                      {days.map((d) => (
                        <th key={d} className="p-1 font-mono">
                          {d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {weekNumbers.map((w) => (
                      <tr key={w}>
                        <td className="p-1 text-left font-mono font-bold text-[var(--text-secondary)]">
                          W{w}
                        </td>
                        {days.map((d) => {
                          const on = isDeload(w, d);
                          return (
                            <td key={d} className="p-1">
                              <button
                                type="button"
                                onClick={() => toggleDeload(w, d)}
                                className={`w-full rounded-md py-1 font-bold transition-colors ${
                                  on
                                    ? 'bg-amber-500/25 text-amber-300 ring-1 ring-amber-400/50'
                                    : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {on ? '减载' : '—'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 等级规则 tierRules */}
            <div className="space-y-2.5 rounded-xl bg-[var(--bg-page)] p-3">
              <div className="font-semibold">抗阻等级合成规则（tierRules）</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TIERS.map((t) => (
                  <div
                    key={t}
                    className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2"
                  >
                    <div className="font-mono font-bold text-[var(--accent)]">L{t}</div>
                    <label className="block">
                      <span className="text-[10px] text-[var(--text-secondary)]">默认节奏</span>
                      <input
                        type="text"
                        value={tempo[t]}
                        onChange={(e) => setTempo((prev) => ({ ...prev, [t]: e.target.value }))}
                        placeholder="2-0-1"
                        className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-[var(--text-secondary)]">组休上限(秒)</span>
                      <input
                        type="number"
                        min={15}
                        max={300}
                        placeholder="不限"
                        value={restCapSec[t]}
                        onChange={(e) =>
                          setRestCapSec((prev) => ({ ...prev, [t]: e.target.value }))
                        }
                        className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <div>
                  <div className="font-medium">周期结算升级达标率（passRate）</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    完成组达标比例 ≥ 此值且峰值周达标才建议升级
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={passRatePct}
                    onChange={(e) => {
                      const n = Number.parseInt(e.target.value, 10);
                      if (Number.isFinite(n)) setPassRatePct(Math.min(100, Math.max(0, n)));
                    }}
                    className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 text-right font-mono font-bold outline-none focus:border-[var(--accent)]"
                  />
                  <span className="font-mono text-[var(--text-secondary)]">%</span>
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-red-300">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={syncFromPlans}
                className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 font-bold text-[var(--text-secondary)]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveRules()}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 font-extrabold text-[var(--accent-fg)] disabled:opacity-50"
              >
                {saving ? '保存中…' : '保存修改'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 模板版本与重置（默认折叠） */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <button
          type="button"
          onClick={() => {
            setTemplateOpen((v) => !v);
            setConfirmReset(false);
          }}
          aria-expanded={templateOpen}
          className="flex w-full items-center justify-between gap-2 p-4 text-left"
        >
          <div className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-[var(--accent)]" />
            <div>
              <div className="flex items-center gap-2 text-sm font-bold">
                <span>模板版本与重置</span>
                {plans.templateVersion !== TEMPLATE_VERSION && (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    新版 {TEMPLATE_VERSION} 可用
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                当前模板 {plans.templateVersion}
              </div>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform ${
              templateOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {templateOpen && (
          <div className="space-y-3 border-t border-[var(--border-subtle)] px-4 pt-3 pb-4 text-xs">
            <p className="leading-relaxed text-[var(--text-secondary)]">
              重置后会将周期、各课表、热身拉伸流、康复模块与等级规则恢复为当前应用内置的最新默认模板（
              <span className="font-mono">{TEMPLATE_VERSION}</span>
              ），不会删除你的历史训练记录、打卡日志与已保存的哑铃负重。
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="rounded-xl border border-red-500/35 px-3.5 py-2 font-bold text-red-400 hover:bg-red-500/10"
                >
                  重置为默认模板
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await resetPlansToDefault();
                      setConfirmReset(false);
                      onSaved('已重置为最新默认模板');
                    }}
                    className="rounded-xl bg-red-500/20 px-3.5 py-2 font-bold text-red-300"
                  >
                    再次点击确认重置
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-[var(--text-secondary)]"
                  >
                    取消
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
