import { useEffect, useState } from 'react';
import { AlertTriangle, CalendarDays, ClipboardList, Flame, Settings } from 'lucide-react';
import type { TabRoute } from '../router';
import { useAppStore } from '../stores/useAppStore';

interface BottomNavProps {
  current: TabRoute;
  onChange: (tab: TabRoute) => void;
}

const ITEMS: Array<{ id: TabRoute; label: string; Icon: typeof Flame }> = [
  { id: 'today', label: '今日', Icon: Flame },
  { id: 'plans', label: '计划', Icon: ClipboardList },
  { id: 'history', label: '记录', Icon: CalendarDays },
  { id: 'settings', label: '设置', Icon: Settings },
];

export function BottomNav({ current, onChange }: BottomNavProps) {
  const plansEditorDirty = useAppStore((s) => s.plansEditorDirty);
  const setPlansEditorDirty = useAppStore((s) => s.setPlansEditorDirty);
  const [pendingTab, setPendingTab] = useState<TabRoute | null>(null);

  // 外部路由变更（如浏览器返回）或草稿已保存时自动关闭确认弹窗
  useEffect(() => {
    setPendingTab(null);
  }, [current, plansEditorDirty]);

  // 支持 Escape 键关闭未保存确认弹窗
  useEffect(() => {
    if (!pendingTab) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingTab(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingTab]);

  const handleTabClick = (id: TabRoute) => {
    if (id === current) return;
    if (current === 'plans' && plansEditorDirty) {
      setPendingTab(id);
      return;
    }
    onChange(id);
  };

  return (
    <>
      <nav
        aria-label="主导航"
        className="pb-safe-compact shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-xl"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-4 px-2">
          {ITEMS.map(({ id, label, Icon }) => {
            const active = current === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabClick(id)}
                className={`tap-scale relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 pt-1.5 pb-1 text-[11px] font-bold transition-colors ${
                  active
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent)]" />
                )}
                <Icon className="h-5 w-5" strokeWidth={active ? 2.5 : 1.8} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 应用内未保存离开确认弹窗（替代 iOS 独立 PWA 体验割裂的原生 window.confirm） */}
      {pendingTab && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
          onClick={() => setPendingTab(null)}
          role="dialog"
          aria-modal="true"
          aria-label="确认放弃未保存的计划修改"
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--rehab-soft)] text-[var(--rehab)]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-black">计划页有未保存的修改</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  离开当前页面将放弃尚未保存的计划改动，确定要切换标签页吗？
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingTab(null)}
                className="tap-scale min-h-[42px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-bold text-[var(--text-primary)]"
              >
                留在计划页
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingTab;
                  setPendingTab(null);
                  setPlansEditorDirty(false);
                  onChange(target);
                }}
                className="tap-scale min-h-[42px] rounded-2xl bg-[var(--danger)] px-4 text-xs font-black text-white"
              >
                放弃并切换
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
