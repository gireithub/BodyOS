import { RotateCcw, X } from 'lucide-react';
import { useAppStore } from '../stores/useAppStore';

/**
 * 全局混合自动保存「撤销条」（独立出 FormKit.tsx，避免首屏 App.tsx 静态引入 580 行表单套件）。
 */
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
