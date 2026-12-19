import { CalendarDays, ClipboardList, Flame, Settings } from 'lucide-react';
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

  const handleTabClick = (id: TabRoute) => {
    if (id === current) return;
    if (current === 'plans' && plansEditorDirty) {
      if (!window.confirm('计划页有尚未保存的修改，离开将放弃这些改动，确定切换吗？')) {
        return;
      }
      setPlansEditorDirty(false);
    }
    onChange(id);
  };

  return (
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
  );
}
