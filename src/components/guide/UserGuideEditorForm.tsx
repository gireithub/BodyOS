import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardPaste, RotateCcw } from 'lucide-react';
import { readTextFromClipboard } from '../../domain/externalApp';
import { parseVideoUrl } from '../../domain/videoLinks';
import type { ExerciseVideoOverride, VideoProvider } from '../../types/models';

export const PROVIDER_LABEL: Record<VideoProvider, string> = {
  youtube: 'YouTube',
  bilibili: 'B站',
  xiaohongshu: '小红书',
  other: '外链视频',
};

export interface UserGuideEditorFormProps {
  videoKey: string;
  currentOverride?: ExerciseVideoOverride;
  hasActiveUserOverride: boolean;
  onSave: (payload: { url?: string; startSec?: number; note?: string }) => Promise<void>;
  onClear: () => Promise<void>;
  onCancel: () => void;
}

export function UserGuideEditorForm({
  videoKey,
  currentOverride,
  hasActiveUserOverride,
  onSave,
  onClear,
  onCancel,
}: UserGuideEditorFormProps) {
  const [urlInput, setUrlInput] = useState('');
  const [startSecInput, setStartSecInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [savingGuide, setSavingGuide] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pasteHint, setPasteHint] = useState<string | null>(null);

  const hydratedStampRef = useRef<string>('');

  useEffect(() => {
    const nextStamp = `${videoKey}|${currentOverride?.updatedAt ?? 'none'}`;
    if (hydratedStampRef.current === nextStamp) return;
    hydratedStampRef.current = nextStamp;

    if (currentOverride && !currentOverride.deletedAt) {
      setUrlInput(currentOverride.url ?? '');
      setStartSecInput(
        currentOverride.startSec !== undefined ? String(currentOverride.startSec) : '',
      );
      setNoteInput(currentOverride.note ?? '');
    } else {
      setUrlInput('');
      setStartSecInput('');
      setNoteInput('');
    }
    setFormError(null);
    setPasteHint(null);
  }, [videoKey, currentOverride?.updatedAt, currentOverride?.deletedAt, currentOverride]);

  const parsedPreview = useMemo(() => {
    if (!urlInput.trim()) return null;
    const manualSec =
      startSecInput.trim() && /^\d+$/.test(startSecInput.trim())
        ? Number.parseInt(startSecInput.trim(), 10)
        : undefined;
    return parseVideoUrl(urlInput, manualSec);
  }, [urlInput, startSecInput]);

  const showStartSecField =
    parsedPreview?.provider === 'youtube' || parsedPreview?.provider === 'bilibili';
  const rawTrimmedInput = urlInput.trim();
  const wasExtractedFromShareText =
    Boolean(parsedPreview) && rawTrimmedInput !== parsedPreview?.watchUrl;

  const handlePasteFromClipboard = async () => {
    setPasteHint(null);
    const text = await readTextFromClipboard();
    if (!text) {
      setPasteHint('未能自动读取剪贴板，请长按输入框手动粘贴');
      return;
    }
    setUrlInput(text);
    const parsed = parseVideoUrl(text);
    if (parsed) {
      setFormError(null);
      setPasteHint(`已粘贴并识别为 ${PROVIDER_LABEL[parsed.provider]} 链接`);
    } else {
      setPasteHint('已粘贴剪贴板内容，但未识别到 http/https 链接');
    }
  };

  const handleSave = async () => {
    const trimmedUrl = urlInput.trim();
    const trimmedNote = noteInput.trim();

    if (!trimmedUrl && !trimmedNote) {
      setFormError('请至少填写攻略链接或个人笔记之一');
      return;
    }

    const manualSec =
      showStartSecField && startSecInput.trim() !== ''
        ? /^\d+$/.test(startSecInput.trim())
          ? Number.parseInt(startSecInput.trim(), 10)
          : Number.NaN
        : undefined;

    if (
      showStartSecField &&
      trimmedUrl &&
      manualSec !== undefined &&
      (Number.isNaN(manualSec) || manualSec < 0)
    ) {
      setFormError('起播秒数请填写非负整数（如 45）');
      return;
    }

    const parsed = trimmedUrl
      ? parseVideoUrl(trimmedUrl, showStartSecField ? manualSec : undefined)
      : null;
    if (trimmedUrl && !parsed) {
      setFormError(
        '未识别到有效链接（支持直接粘贴小红书/B站/YouTube 分享文案，或留空只保存文字笔记）',
      );
      return;
    }

    const supportsStartSec = parsed?.provider === 'youtube' || parsed?.provider === 'bilibili';

    setSavingGuide(true);
    setFormError(null);
    try {
      await onSave({
        ...(parsed ? { url: parsed.watchUrl } : {}),
        ...(supportsStartSec && parsed?.startSec !== undefined
          ? { startSec: parsed.startSec }
          : {}),
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
    } finally {
      setSavingGuide(false);
    }
  };

  const handleClear = async () => {
    setSavingGuide(true);
    try {
      await onClear();
    } finally {
      setSavingGuide(false);
    }
  };

  return (
    <div className="mt-3 space-y-2.5 rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg-page)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-extrabold text-[var(--text-primary)]">
          {hasActiveUserOverride ? '编辑我的动作攻略' : '添加我的动作攻略'}
        </div>
        <span className="text-[11px] text-[var(--text-secondary)]">自动多端同步</span>
      </div>

      <div>
        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
          攻略链接（可选，支持直接粘贴小红书分享口令 / YouTube / B站）
        </label>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              setPasteHint(null);
            }}
            placeholder="直接粘贴小红书分享口令，或 YouTube / B站链接"
            className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handlePasteFromClipboard()}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent)]/50"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>粘贴</span>
          </button>
        </div>

        {pasteHint && (
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{pasteHint}</p>
        )}

        {parsedPreview && (
          <div className="mt-1.5 space-y-1 rounded-xl bg-[var(--bg-card)] px-2.5 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--accent)]">
              <span>已识别：{PROVIDER_LABEL[parsedPreview.provider]}</span>
              {wasExtractedFromShareText && <span>· 已自动提取干净链接</span>}
              {parsedPreview.embedUrl ? (
                <span>· 支持弹窗内播</span>
              ) : parsedPreview.provider === 'xiaohongshu' ? (
                parsedPreview.appUrl ? (
                  <span>· 支持直达小红书 App</span>
                ) : (
                  <span>· 短链 · 支持唤醒与口令兜底</span>
                )
              ) : (
                <span>· 外部直达</span>
              )}
              {parsedPreview.startSec !== undefined && (
                <span>· 从 {parsedPreview.startSec}s 起播</span>
              )}
            </div>
            <p className="truncate font-mono text-[10px] text-[var(--text-secondary)]">
              {parsedPreview.watchUrl}
            </p>
          </div>
        )}
      </div>

      {showStartSecField && (
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
            起播秒数（可选）
          </label>
          <input
            type="number"
            min={0}
            inputMode="numeric"
            value={startSecInput}
            onChange={(e) => setStartSecInput(e.target.value)}
            placeholder="自动从链接提取，如 45"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
      )}

      <div>
        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
          个人攻略笔记（可选，可只写笔记不填链接）
        </label>
        <textarea
          rows={3}
          value={noteInput}
          onChange={(e) => setNoteInput(e.target.value)}
          placeholder="记录动作要领、发力感觉、呼吸或避坑提醒…"
          className="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      {formError && <p className="text-[11px] font-medium text-[var(--danger)]">{formError}</p>}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div>
          {hasActiveUserOverride && (
            <button
              type="button"
              disabled={savingGuide}
              onClick={() => void handleClear()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--danger)] disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              <span>清空我的攻略</span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
          >
            取消
          </button>
          <button
            type="button"
            disabled={savingGuide || (!urlInput.trim() && !noteInput.trim())}
            onClick={() => void handleSave()}
            className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-extrabold text-[var(--accent-fg)] disabled:opacity-50"
          >
            {savingGuide ? '保存中…' : '保存并同步'}
          </button>
        </div>
      </div>
    </div>
  );
}
