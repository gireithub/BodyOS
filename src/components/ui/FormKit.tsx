import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, Minus, Plus, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import { resolveExerciseMedia } from '../../domain/videoLinks';
import { useAppStore } from '../../stores/useAppStore';
import { ExerciseVisual } from '../ExerciseVisual';
import type { ExerciseDef } from '../../types/models';

/* ───────── 1. iOS 风格高触控拨动开关 ───────── */
export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-45 ${
        checked ? 'bg-[var(--accent)]' : 'bg-[var(--bg-elevated)] border border-[var(--border-strong)]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full shadow-md transition-transform duration-200 ${
          checked
            ? 'translate-x-6 bg-[var(--accent-fg)]'
            : 'translate-x-1 bg-[var(--text-secondary)]'
        }`}
      />
    </button>
  );
}

/* ───────── 2. 分段控制器 ───────── */
export function SegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
  size = 'md',
  className = '',
}: {
  value: T;
  options: Array<{ value: T; label: string; badge?: string }>;
  onChange: (next: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <div
      className={`inline-flex rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`tap-scale inline-flex flex-1 items-center justify-center gap-1 rounded-xl font-extrabold transition-colors ${
              size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'min-h-[38px] px-3.5 py-1.5 text-xs'
            } ${
              active
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{opt.label}</span>
            {opt.badge && (
              <span
                className={`rounded-md px-1 py-0.5 text-[10px] ${
                  active ? 'bg-black/15' : 'bg-[var(--bg-elevated)]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ───────── 3. 大触控步进器（44px+ + 直输数字） ───────── */
export function StepperField({
  label,
  value,
  min = 0,
  max = 999,
  step = 1,
  unit,
  onChange,
  compact = false,
}: {
  label?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  onChange: (next: number) => void;
  compact?: boolean;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Number(n.toFixed(2))));

  return (
    <div className="space-y-1">
      {label && (
        <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]">
          <span>{label}</span>
          {unit && <span className="opacity-75">{unit}</span>}
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={value <= min}
          onClick={() => onChange(clamp(value - step))}
          aria-label={`减少 ${label ?? ''}`}
          className={`tap-scale inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-35 ${
            compact ? 'h-9 w-9' : 'h-11 w-11'
          }`}
        >
          <Minus className="h-4 w-4" />
        </button>
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = Number.parseFloat(e.target.value);
            if (Number.isFinite(parsed)) onChange(clamp(parsed));
          }}
          className={`tabular-nums w-full min-w-[44px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-center font-mono font-extrabold text-[var(--text-primary)] outline-none focus:border-[var(--accent)] ${
            compact ? 'h-9 text-xs' : 'h-11 text-sm'
          }`}
        />
        <button
          type="button"
          disabled={value >= max}
          onClick={() => onChange(clamp(value + step))}
          aria-label={`增加 ${label ?? ''}`}
          className={`tap-scale inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-35 ${
            compact ? 'h-9 w-9' : 'h-11 w-11'
          }`}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/* ───────── 4. 预设胶囊快选器 ───────── */
export function ChipSelector<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: Array<{ value: T; label: string; sub?: string }>;
  onChange: (next: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      {label && <div className="text-[11px] font-bold text-[var(--text-secondary)]">{label}</div>}
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`tap-scale rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{opt.label}</span>
              {opt.sub && <span className="ml-1 text-[10px] opacity-80">{opt.sub}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ───────── 5. 哑铃档位范围生成器 + 可增删胶囊 ───────── */
export function DumbbellStepsEditor({
  steps,
  onChange,
}: {
  steps: number[];
  onChange: (next: number[]) => void;
}) {
  const [showGen, setShowGen] = useState(false);
  const [minKg, setMinKg] = useState(steps[0] ?? 2.5);
  const [maxKg, setMaxKg] = useState(steps[steps.length - 1] ?? 11);
  const [incKg, setIncKg] = useState(0.5);
  const [addInput, setAddInput] = useState('');

  useEffect(() => {
    if (steps.length > 0) {
      setMinKg(steps[0]);
      setMaxKg(steps[steps.length - 1]);
    }
  }, [steps]);

  const handleGenerate = () => {
    if (incKg <= 0 || maxKg < minKg) return;
    const out: number[] = [];
    for (let v = minKg; v <= maxKg + 0.001 && out.length < 60; v += incKg) {
      out.push(Number(v.toFixed(2)));
    }
    if (out.length > 0) {
      onChange(Array.from(new Set(out)).sort((a, b) => a - b));
      setShowGen(false);
    }
  };

  const handleAddSingle = () => {
    const n = Number.parseFloat(addInput.trim());
    if (!Number.isFinite(n) || n <= 0) return;
    const next = Array.from(new Set([...steps, Number(n.toFixed(2))])).sort((a, b) => a - b);
    onChange(next);
    setAddInput('');
  };

  const handleRemove = (target: number) => {
    if (steps.length <= 1) return;
    onChange(steps.filter((s) => s !== target));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[var(--text-secondary)]">
          哑铃可选重量档位（共 {steps.length} 档 · 上限 {steps[steps.length - 1] ?? 0} kg）
        </span>
        <button
          type="button"
          onClick={() => setShowGen((v) => !v)}
          className="tap-scale inline-flex items-center gap-1 rounded-xl bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--accent)]"
        >
          <Sparkles className="h-3 w-3" />
          <span>{showGen ? '收起生成器' : '范围快速生成'}</span>
        </button>
      </div>

      {showGen && (
        <div className="space-y-3 rounded-2xl border border-[var(--accent)]/30 bg-[var(--bg-page)] p-3">
          <div className="grid grid-cols-3 gap-2">
            <StepperField label="起始" unit="kg" value={minKg} min={0.5} max={50} step={0.5} onChange={setMinKg} compact />
            <StepperField label="上限" unit="kg" value={maxKg} min={1} max={80} step={0.5} onChange={setMaxKg} compact />
            <StepperField label="步进" unit="kg" value={incKg} min={0.5} max={5} step={0.5} onChange={setIncKg} compact />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setMinKg(2.5);
                  setMaxKg(11);
                  setIncKg(0.5);
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-semibold text-[var(--text-secondary)]"
              >
                2.5–11kg / 0.5
              </button>
              <button
                type="button"
                onClick={() => {
                  setMinKg(2.5);
                  setMaxKg(20);
                  setIncKg(2.5);
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-semibold text-[var(--text-secondary)]"
              >
                2.5–20kg / 2.5
              </button>
            </div>
            <button
              type="button"
              onClick={handleGenerate}
              className="tap-scale rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-black text-[var(--accent-fg)]"
            >
              生成并应用
            </button>
          </div>
        </div>
      )}

      {/* 档位胶囊池 */}
      <div className="flex flex-wrap gap-1.5">
        {steps.map((kg) => (
          <span
            key={kg}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--text-primary)]"
          >
            <span>{kg}</span>
            {steps.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemove(kg)}
                aria-label={`移除 ${kg} kg`}
                className="text-[var(--text-muted)] hover:text-[var(--danger)]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}
        <div className="inline-flex items-center gap-1">
          <input
            type="number"
            inputMode="decimal"
            step="0.5"
            min="0.5"
            placeholder="+ 档位"
            value={addInput}
            onChange={(e) => setAddInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddSingle();
              }
            }}
            className="h-7 w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
          />
          {addInput.trim() && (
            <button
              type="button"
              onClick={handleAddSingle}
              className="inline-flex h-7 items-center rounded-xl bg-[var(--accent)] px-2 text-[11px] font-black text-[var(--accent-fg)]"
            >
              添加
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────── 6. 可搜索动作选择抽屉（替换 85 项原生 <select>） ───────── */
const KIND_FILTERS: Array<{ key: 'all' | ExerciseDef['kind'] | 'custom'; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'dumbbell', label: '哑铃' },
  { key: 'bodyweight', label: '自重' },
  { key: 'mobility', label: '热身' },
  { key: 'stretch', label: '拉伸' },
  { key: 'rehab', label: '康复' },
  { key: 'custom', label: '自定义' },
];

export function ExercisePickerSheet({
  open,
  title = '选择动作',
  exercises,
  customIds,
  selectedId,
  defaultKind = 'all',
  onSelect,
  onClose,
}: {
  open: boolean;
  title?: string;
  exercises: ExerciseDef[];
  customIds?: Set<string>;
  selectedId?: string;
  defaultKind?: 'all' | ExerciseDef['kind'] | 'custom';
  onSelect: (ex: ExerciseDef) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | ExerciseDef['kind'] | 'custom'>(defaultKind);

  useEffect(() => {
    if (open) {
      setQuery('');
      setKindFilter(defaultKind);
    }
  }, [open, defaultKind]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (kindFilter === 'custom') {
        if (!customIds?.has(ex.id)) return false;
      } else if (kindFilter !== 'all' && ex.kind !== kindFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.id.toLowerCase().includes(q) ||
        (ex.enName?.toLowerCase().includes(q) ?? false) ||
        ex.targetTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [exercises, query, kindFilter, customIds]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
          <h3 className="text-base font-black">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5 border-b border-[var(--border-subtle)] p-3.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索中文名、英文名或目标肌群（如 胸 / 臀 / 脚踝）…"
              className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pr-3.5 pl-10 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {KIND_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setKindFilter(f.key)}
                className={`shrink-0 rounded-xl px-3 py-1 text-xs font-bold ${
                  kindFilter === f.key
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
              没有找到匹配的动作
            </div>
          ) : (
            <div className="space-y-1">
              {filtered.map((ex) => {
                const isSelected = ex.id === selectedId;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      onSelect(ex);
                      onClose();
                    }}
                    className={`tap-scale flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                        : 'hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <ExerciseVisual
                      media={resolveExerciseMedia(ex)}
                      name={ex.name}
                      kind={ex.kind}
                      variant="thumb"
                      className="h-11 w-14 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-[var(--text-primary)]">
                          {ex.name}
                        </span>
                        {customIds?.has(ex.id) && (
                          <span className="rounded bg-[var(--core-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--core)]">
                            自定义
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {ex.targetTags.join(' · ') || ex.enName || ex.id}
                      </p>
                    </div>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────── 7. 桌面宽屏双栏主从布局容器 ───────── */
export function SplitMasterDetail({
  master,
  detail,
}: {
  master: ReactNode;
  detail: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      <div className="lg:col-span-4 lg:sticky lg:top-3">{master}</div>
      <div className="lg:col-span-8">{detail}</div>
    </div>
  );
}

/* ───────── 8. 全局混合自动保存「撤销条」 ───────── */
export function ActionUndoBanner() {
  const actionUndo = useAppStore((s) => s.actionUndo);
  const performActionUndo = useAppStore((s) => s.performActionUndo);
  const clearActionUndo = useAppStore((s) => s.clearActionUndo);

  if (!actionUndo) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom,0px)-12px,6px)+4.25rem)] z-40 flex justify-center px-4">
      <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-card)]/95 px-4 py-2.5 text-xs shadow-2xl backdrop-blur-xl">
        <span className="truncate font-bold text-[var(--text-primary)]">{actionUndo.label}</span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void performActionUndo()}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-1 font-black text-[var(--accent-fg)]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>撤销</span>
          </button>
          <button
            type="button"
            onClick={clearActionUndo}
            aria-label="关闭提示"
            className="text-[var(--text-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
