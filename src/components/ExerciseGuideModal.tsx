import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ClipboardPaste,
  ExternalLink,
  Image as ImageIcon,
  Pencil,
  Play,
  RotateCcw,
  Smartphone,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import {
  copyTextToClipboard,
  isMobileDevice,
  launchExternalAppScheme,
  readTextFromClipboard,
} from '../domain/externalApp';
import {
  buildExerciseVideoLinks,
  getExerciseVideoKey,
  parseVideoUrl,
  resolveActiveVideo,
  resolveExerciseEnName,
  resolveExerciseMedia,
  resolveUserGuide,
  type ParsedVideoSource,
} from '../domain/videoLinks';
import { useAppStore } from '../stores/useAppStore';
import { ExerciseVisual } from './ExerciseVisual';
import type {
  ExerciseDef,
  ResistanceTier,
  TechniqueKind,
  VideoProvider,
} from '../types/models';

export interface ExerciseGuideModalProps {
  exercise: ExerciseDef | null;
  tier?: ResistanceTier;
  tempo?: string;
  technique?: TechniqueKind;
  displayNameOverride?: string;
  cuesOverride?: [string, string, string];
  onClose: () => void;
}

interface XhsNoticeState {
  message: string;
  fallbackWebUrl?: string;
  showEditAction?: boolean;
}

const LOAD_MODE_LABEL: Record<ExerciseDef['loadMode'], string> = {
  pair: '双手哑铃',
  single: '单只哑铃',
  bodyweight: '自重 / 徒手',
};

const REP_UNIT_LABEL: Record<NonNullable<ExerciseDef['repUnit']>, string> = {
  total: '总次数',
  alternating: '左右交替',
  'per-side': '每侧独立计数',
};

const PROVIDER_LABEL: Record<VideoProvider, string> = {
  youtube: 'YouTube',
  bilibili: 'B站',
  xiaohongshu: '小红书',
  other: '外链视频',
};

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  return online;
}

export function ExerciseGuideModal({
  exercise,
  tier,
  tempo,
  technique,
  displayNameOverride,
  cuesOverride,
  onClose,
}: ExerciseGuideModalProps) {
  const hasL4Variant = Boolean(exercise?.tierOverrides?.[4]?.name);
  const [previewTier, setPreviewTier] = useState<ResistanceTier | undefined>(tier);
  const [activeTab, setActiveTab] = useState<'diagram' | 'video'>('diagram');
  const [showGuideEditor, setShowGuideEditor] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [startSecInput, setStartSecInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [savingGuide, setSavingGuide] = useState(false);
  const [previewPhase, setPreviewPhase] = useState<'idle' | 'start' | 'peak'>('idle');
  const [formError, setFormError] = useState<string | null>(null);
  const [pasteHint, setPasteHint] = useState<string | null>(null);
  const [xhsNotice, setXhsNotice] = useState<XhsNoticeState | null>(null);

  const launchCleanupRef = useRef<(() => void) | null>(null);
  const isMobile = useMemo(() => isMobileDevice(), []);
  const isOnline = useOnlineStatus();
  const exerciseVideos = useAppStore((s) => s.state?.exerciseVideos);
  const setExerciseVideoOverride = useAppStore((s) => s.setExerciseVideoOverride);
  const clearExerciseVideoOverride = useAppStore((s) => s.clearExerciseVideoOverride);

  const clearLaunchTimer = useCallback(() => {
    if (launchCleanupRef.current) {
      launchCleanupRef.current();
      launchCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearLaunchTimer();
    setPreviewTier(tier);
    setActiveTab('diagram');
    setPreviewPhase('idle');
    setShowGuideEditor(false);
    setFormError(null);
    setPasteHint(null);
    setXhsNotice(null);
  }, [exercise?.id, tier, clearLaunchTimer]);

  useEffect(() => {
    return () => {
      clearLaunchTimer();
    };
  }, [clearLaunchTimer]);

  useEffect(() => {
    if (!exercise) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exercise, onClose]);

  const activeTier = previewTier ?? tier;
  const isL4Distinct = activeTier === 4 && hasL4Variant;
  const videoKey = exercise ? getExerciseVideoKey(exercise.id, isL4Distinct ? 4 : undefined) : '';
  const currentOverride = videoKey ? exerciseVideos?.[videoKey] : undefined;
  const hasActiveUserOverride = Boolean(
    currentOverride &&
      !currentOverride.deletedAt &&
      (currentOverride.url?.trim() || currentOverride.note?.trim()),
  );

  useEffect(() => {
    clearLaunchTimer();
    setXhsNotice(null);
  }, [activeTier, clearLaunchTimer]);

  const hydratedStampRef = useRef<string>('');

  useEffect(() => {
    if (!showGuideEditor) {
      hydratedStampRef.current = '';
      return;
    }
    const nextStamp = `${videoKey}|${currentOverride?.updatedAt ?? 'none'}`;
    // 仅在首次打开、切换动作/变式或云端时间戳实际变化时水合，避免后台同步新引用覆盖未保存编辑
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
  }, [showGuideEditor, videoKey, currentOverride?.updatedAt, currentOverride?.deletedAt]);

  const parsedPreview = useMemo(() => {
    if (!urlInput.trim()) return null;
    const manualSec =
      startSecInput.trim() && /^\d+$/.test(startSecInput.trim())
        ? Number.parseInt(startSecInput.trim(), 10)
        : undefined;
    return parseVideoUrl(urlInput, manualSec);
  }, [urlInput, startSecInput]);

  if (!exercise) return null;

  const override = activeTier ? exercise.tierOverrides?.[activeTier] : undefined;
  const isCustomTierToggle = previewTier !== tier;

  const title = isCustomTierToggle
    ? override?.name ?? exercise.name
    : displayNameOverride ?? override?.name ?? exercise.name;
  const cues = isCustomTierToggle
    ? override?.cues ?? exercise.cues
    : cuesOverride ?? override?.cues ?? exercise.cues;
  const media = resolveExerciseMedia(exercise, activeTier);
  const enName = resolveExerciseEnName(exercise, activeTier);
  const userGuide = resolveUserGuide(exercise, activeTier, exerciseVideos);
  const activeVideo = resolveActiveVideo(exercise, activeTier, exerciseVideos);
  const videoLinks = buildExerciseVideoLinks(exercise, activeTier);
  const repUnit = override?.repUnit ?? exercise.repUnit;
  const loadMode = override?.loadMode ?? exercise.loadMode;

  const showStartSecField =
    parsedPreview?.provider === 'youtube' || parsedPreview?.provider === 'bilibili';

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

  const handleSaveGuide = async () => {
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
      await setExerciseVideoOverride(videoKey, {
        ...(parsed ? { url: parsed.watchUrl } : {}),
        ...(supportsStartSec && parsed?.startSec !== undefined
          ? { startSec: parsed.startSec }
          : {}),
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
      setShowGuideEditor(false);
    } finally {
      setSavingGuide(false);
    }
  };

  const handleClearGuide = async () => {
    setSavingGuide(true);
    try {
      await clearExerciseVideoOverride(videoKey);
      setShowGuideEditor(false);
    } finally {
      setSavingGuide(false);
    }
  };

  const handleOpenXiaohongshuSearch = () => {
    clearLaunchTimer();
    void copyTextToClipboard(videoLinks.xiaohongshuKeyword);
    setXhsNotice({
      message: `已复制搜索词「${videoLinks.xiaohongshuKeyword}」，正在拉起小红书 App…`,
    });
    launchCleanupRef.current = launchExternalAppScheme(videoLinks.xiaohongshuAppUrl, () => {
      setXhsNotice({
        message: `已复制搜索词「${videoLinks.xiaohongshuKeyword}」。若未自动跳转小红书，可切到 App 粘贴搜索，或打开网页版；找到好视频后可粘贴回来保存。`,
        fallbackWebUrl: videoLinks.xiaohongshuUrl,
        showEditAction: true,
      });
    });
  };

  const handleOpenSavedXhsApp = (video: ParsedVideoSource) => {
    const schemeUrl = video.appUrl ?? video.appLaunchUrl;
    if (!schemeUrl) return;
    clearLaunchTimer();
    void copyTextToClipboard(video.watchUrl);
    const isDirectNote = Boolean(video.appUrl);
    setXhsNotice({
      message: isDirectNote
        ? '已复制笔记链接，正在拉起小红书 App…'
        : '已复制短链，正在拉起小红书 App（进入后会自动弹出笔记口令）…',
    });
    launchCleanupRef.current = launchExternalAppScheme(schemeUrl, () => {
      setXhsNotice({
        message: '已复制链接到剪贴板。若未自动打开小红书，可切到 App 粘贴或改用网页打开。',
        fallbackWebUrl: video.watchUrl,
      });
    });
  };

  const handleCopyShortLinkNotice = (watchUrl: string) => {
    void copyTextToClipboard(watchUrl);
    setXhsNotice({
      message: '已复制短链；若网页未自动唤起小红书，点「拉起小红书 App」即可通过口令直达。',
    });
  };

  const renderSavedVideoActions = (
    video: ParsedVideoSource,
    options?: { allowSwitchToVideoTab?: boolean },
  ) => {
    if (video.embedUrl && options?.allowSwitchToVideoTab) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('video')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-extrabold text-[var(--accent-fg)]"
          >
            <Play className="h-3.5 w-3.5" />
            <span>站内播放</span>
          </button>
          <a
            href={video.watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)]"
          >
            <span>外部打开</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      );
    }

    if (video.provider === 'xiaohongshu') {
      if (!isMobile) {
        return (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={video.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--accent-fg)]"
            >
              <span>打开小红书笔记</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        );
      }

      if (video.appUrl) {
        return (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenSavedXhsApp(video)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--accent-fg)]"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>小红书 App 打开</span>
            </button>
            <a
              href={video.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
            >
              <span>网页打开</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        );
      }

      return (
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={video.watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => handleCopyShortLinkNotice(video.watchUrl)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--accent-fg)]"
          >
            <span>打开小红书笔记</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {video.appLaunchUrl && (
            <button
              type="button"
              onClick={() => handleOpenSavedXhsApp(video)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>拉起小红书 App</span>
            </button>
          )}
        </div>
      );
    }

    return (
      <a
        href={video.watchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--accent-fg)]"
      >
        <span>一键打开攻略</span>
        <ExternalLink className="h-3.5 w-3.5" />
      </a>
    );
  };

  const rawTrimmedInput = urlInput.trim();
  const wasExtractedFromShareText =
    Boolean(parsedPreview) && rawTrimmedInput !== parsedPreview?.watchUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${title} 动作标准示范`}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏：标题 + 常驻编辑攻略入口 + 关闭 */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-lg font-extrabold">{title}</h3>
              {activeTier && (
                <span className="rounded-lg bg-[var(--bg-card-elevated)] px-2 py-0.5 text-xs font-bold text-[var(--accent)]">
                  L{activeTier}
                </span>
              )}
            </div>
            {enName && (
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{enName}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowGuideEditor((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                showGuideEditor || hasActiveUserOverride
                  ? 'border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] text-[var(--text-primary)]'
              }`}
            >
              {hasActiveUserOverride ? (
                <Pencil className="h-3.5 w-3.5" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5" />
              )}
              <span>{hasActiveUserOverride ? '编辑攻略' : '添加攻略'}</span>
              {hasActiveUserOverride && !showGuideEditor && (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭示范弹窗"
              className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 顶部双 Tab：解剖图解 | 真人视频，以及可选 L1~L3 / L4 变式切换 */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="示范模式切换"
            className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'diagram'}
              onClick={() => setActiveTab('diagram')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition-colors ${
                activeTab === 'diagram'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>解剖图解</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'video'}
              onClick={() => setActiveTab('video')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition-colors ${
                activeTab === 'video'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Video className="h-3.5 w-3.5" />
              <span>真人视频</span>
              {activeVideo && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    activeTab === 'video' ? 'bg-[var(--accent-fg)]' : 'bg-[var(--accent)]'
                  }`}
                />
              )}
            </button>
          </div>

          {hasL4Variant && (
            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPreviewTier(tier === 4 ? 1 : undefined)}
                className={`rounded-lg px-2.5 py-1 font-bold ${
                  activeTier !== 4
                    ? 'bg-[var(--bg-card-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                L1~L3
              </button>
              <button
                type="button"
                onClick={() => setPreviewTier(4)}
                className={`rounded-lg px-2.5 py-1 font-bold ${
                  activeTier === 4
                    ? 'bg-[var(--bg-card-elevated)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                L4 变式
              </button>
            </div>
          )}
        </div>

        {/* 统一内联个人动作攻略编辑器（顶栏一键展开，无需翻页） */}
        {showGuideEditor && (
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

            {formError && (
              <p className="text-[11px] font-medium text-[var(--danger)]">{formError}</p>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div>
                {hasActiveUserOverride && (
                  <button
                    type="button"
                    disabled={savingGuide}
                    onClick={() => void handleClearGuide()}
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
                  onClick={() => setShowGuideEditor(false)}
                  className="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={savingGuide || (!urlInput.trim() && !noteInput.trim())}
                  onClick={() => void handleSaveGuide()}
                  className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-extrabold text-[var(--accent-fg)] disabled:opacity-50"
                >
                  {savingGuide ? '保存中…' : '保存并同步'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 1：离线秒开解剖图解 */}
        {activeTab === 'diagram' && (
          <>
            <div className="mt-3 space-y-2">
              <ExerciseVisual
                media={media}
                name={title}
                kind={exercise.kind}
                targetTags={exercise.targetTags}
                variant="hero"
                activePhase={previewPhase}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                {media?.layout === 'two-panel' && (
                  <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5">
                    {(
                      [
                        { key: 'idle', label: '双格全景' },
                        { key: 'start', label: media.phaseLabels?.[0] ?? '起始位' },
                        { key: 'peak', label: media.phaseLabels?.[1] ?? '顶峰/底部' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setPreviewPhase(opt.key)}
                        className={`rounded-lg px-2.5 py-1 font-bold transition-colors ${
                          previewPhase === opt.key
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
                {(tempo || (activeTier !== 4 && technique) || exercise.holdSecPerRep) && (
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[var(--text-secondary)]">
                    {tempo && (
                      <span className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5">
                        节奏 {tempo}
                      </span>
                    )}
                    {activeTier !== 4 && technique && (
                      <span className="rounded-lg bg-[var(--rehab-soft)] px-2 py-0.5 font-bold text-[var(--rehab)]">
                        {technique === '1.5-rep'
                          ? '1.5 次技术'
                          : technique === 'peak-hold-2s'
                            ? '顶峰停 2s'
                            : '底部停 2s'}
                      </span>
                    )}
                    {exercise.holdSecPerRep && (
                      <span className="rounded-lg bg-[var(--timer-soft)] px-2 py-0.5 font-bold text-[var(--timer)]">
                        保持 {exercise.holdSecPerRep}s
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 部位与规格标签 */}
            <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
              {exercise.targetTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-[var(--accent)]/12 px-2.5 py-0.5 font-semibold text-[var(--accent)]"
                >
                  {tag}
                </span>
              ))}
              <span className="rounded-full bg-[var(--bg-card-elevated)] px-2.5 py-0.5 text-[var(--text-secondary)]">
                {LOAD_MODE_LABEL[loadMode]}
              </span>
              {repUnit && repUnit !== 'total' && (
                <span className="rounded-full bg-[var(--bg-card-elevated)] px-2.5 py-0.5 text-[var(--text-secondary)]">
                  {REP_UNIT_LABEL[repUnit]}
                </span>
              )}
              {exercise.perSide && (
                <span className="rounded-full bg-[var(--bg-card-elevated)] px-2.5 py-0.5 text-[var(--text-secondary)]">
                  左右每侧均做
                </span>
              )}
            </div>

            {/* 我的动作攻略卡片（已保存笔记或链接时直接展示在默认图解页） */}
            {userGuide && (
              <div className="mt-3 space-y-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded-md bg-[var(--accent)]/15 px-2 py-0.5 font-bold text-[var(--accent)]">
                      我的攻略
                    </span>
                    {userGuide.video && (
                      <span className="rounded-md bg-[var(--bg-card-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                        {PROVIDER_LABEL[userGuide.video.provider]}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGuideEditor(true)}
                    className="text-[11px] font-bold text-[var(--accent)] hover:underline"
                  >
                    编辑
                  </button>
                </div>

                {userGuide.note && (
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-primary)]">
                    {userGuide.note}
                  </p>
                )}

                {userGuide.video && (
                  <div className="pt-0.5">
                    {renderSavedVideoActions(userGuide.video, { allowSwitchToVideoTab: true })}
                  </div>
                )}
              </div>
            )}

            {/* 发力与避坑口诀 */}
            <div className="mt-3 rounded-xl bg-[var(--bg-page)] p-3">
              <div className="mb-1.5 text-xs font-bold text-[var(--text-primary)]">
                发力与避坑要点
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {cues.map((cue, idx) => (
                  <li key={idx}>
                    {idx + 1}. {cue}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        {/* Tab 2：懒加载真人视频 + 自绑个人攻略 */}
        {activeTab === 'video' && (
          <div className="mt-3 space-y-3">
            {activeVideo ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-[var(--accent)]/15 px-2 py-0.5 font-bold text-[var(--accent)]">
                      {activeVideo.origin === 'user' ? '我的攻略视频' : '精选示范'}
                    </span>
                    <span className="rounded-md bg-[var(--bg-card-elevated)] px-2 py-0.5 text-[var(--text-secondary)]">
                      {PROVIDER_LABEL[activeVideo.provider]}
                    </span>
                    {activeVideo.startSec !== undefined && activeVideo.startSec > 0 && (
                      <span className="rounded-md bg-[var(--bg-card-elevated)] px-2 py-0.5 font-mono text-[var(--text-secondary)]">
                        从 {activeVideo.startSec}s 起播
                      </span>
                    )}
                  </div>
                  <a
                    href={activeVideo.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-bold text-[var(--accent)] hover:underline"
                  >
                    <span>外部打开</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                {!isOnline ? (
                  <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 text-center">
                    <WifiOff className="h-6 w-6 text-[var(--text-secondary)]" />
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      当前离线，联网后可播放内嵌视频
                    </div>
                    <p className="max-w-xs truncate text-[11px] text-[var(--text-secondary)]">
                      已绑定：{activeVideo.watchUrl}
                    </p>
                  </div>
                ) : activeVideo.embedUrl ? (
                  <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black">
                    <iframe
                      src={activeVideo.embedUrl}
                      title={`${title} 真人示范视频`}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="h-full w-full border-0"
                    />
                  </div>
                ) : (
                  <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      该平台（{PROVIDER_LABEL[activeVideo.provider]}）不支持站内嵌入播放
                    </div>
                    <p className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
                      {activeVideo.watchUrl}
                    </p>
                    <div>{renderSavedVideoActions(activeVideo)}</div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-center">
                <Video className="mx-auto h-6 w-6 text-[var(--text-secondary)]" />
                <div className="mt-2 text-xs font-bold text-[var(--text-primary)]">
                  该动作尚未绑定攻略视频
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  点击下方去 YouTube 或小红书挑一条顺眼的示范，直接粘贴分享口令或链接即可保存并多端同步。
                </p>
              </div>
            )}

            {userGuide?.note && (
              <div className="rounded-xl bg-[var(--bg-page)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
                <div className="mb-1 text-[11px] font-bold text-[var(--text-secondary)]">
                  我的攻略笔记
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{userGuide.note}</p>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5">
              <button
                type="button"
                onClick={() => setShowGuideEditor(true)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]"
              >
                <Pencil className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{hasActiveUserOverride ? '编辑我的攻略' : '添加我的攻略'}</span>
              </button>
              {hasActiveUserOverride && (
                <button
                  type="button"
                  disabled={savingGuide}
                  onClick={() => void handleClearGuide()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--danger)] disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>清空</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* 底部外部搜索兜底：YouTube 主 + 小红书辅（移动端直拉 App + 复制搜索词兜底） */}
        <div className="mt-4 flex gap-2">
          <a
            href={videoLinks.youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-extrabold text-[var(--accent-fg)]"
          >
            <span>YouTube 搜标准动作</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {isMobile ? (
            <button
              type="button"
              onClick={handleOpenXiaohongshuSearch}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)]"
            >
              <Smartphone className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>小红书</span>
            </button>
          ) : (
            <a
              href={videoLinks.xiaohongshuUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)]"
            >
              <span>小红书</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* 小红书 App 唤起状态与兜底提示条 */}
        {xhsNotice && (
          <div className="mt-2.5 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-[11px] text-[var(--text-secondary)]">
            <p className="leading-relaxed">{xhsNotice.message}</p>
            {(xhsNotice.fallbackWebUrl || xhsNotice.showEditAction) && (
              <div className="flex flex-wrap items-center gap-2">
                {xhsNotice.fallbackWebUrl && (
                  <a
                    href={xhsNotice.fallbackWebUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2.5 py-1 font-bold text-[var(--text-primary)]"
                  >
                    <span>打开网页版</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {xhsNotice.showEditAction && (
                  <button
                    type="button"
                    onClick={() => setShowGuideEditor(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)]/15 px-2.5 py-1 font-bold text-[var(--accent)]"
                  >
                    <BookmarkPlus className="h-3 w-3" />
                    <span>粘贴攻略链接</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
