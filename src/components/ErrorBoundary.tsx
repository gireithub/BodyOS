import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Download, Home, RotateCcw } from 'lucide-react';
import { db } from '../storage/db';
import { toLocalDate } from '../sync/clock';

interface ErrorBoundaryProps {
  children: ReactNode;
  scope?: 'app' | 'route';
  onReset?: () => void;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[BodyOS ErrorBoundary]', error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  private handleGoHome = () => {
    this.setState({ error: null });
    window.location.hash = '#/today';
    this.props.onReset?.();
  };

  private handleEmergencyExport = async () => {
    try {
      const { exportFullBackup } = await import('../sync/backup');
      const json = await exportFullBackup(db);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bodyos-emergency-${toLocalDate()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Emergency backup export failed', err);
    }
  };

  render() {
    if (!this.state.error) return this.props.children;

    const isApp = this.props.scope === 'app';

    return (
      <div className="flex h-full min-h-[260px] w-full items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl border border-[var(--danger)]/35 bg-[var(--bg-card)] p-6 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--danger)]/15 text-[var(--danger)]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                {isApp ? '应用遇到意外错误' : '当前页面渲染异常'}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                你的训练日志与草稿安全保存在本机 IndexedDB 中，不会丢失。
              </p>
            </div>
          </div>

          <pre className="mt-4 max-h-28 overflow-auto rounded-2xl bg-[var(--bg-page)] p-3 font-mono text-[11px] text-[var(--text-secondary)]">
            {this.state.error.message || 'Unknown error'}
          </pre>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4 text-xs font-extrabold text-[var(--accent-fg)]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>重试渲染</span>
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-bold text-[var(--text-primary)]"
            >
              <Home className="h-4 w-4" />
              <span>回到今日</span>
            </button>
            <button
              type="button"
              onClick={() => void this.handleEmergencyExport()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] px-3.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Download className="h-4 w-4" />
              <span>导出应急 JSON 备份</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
