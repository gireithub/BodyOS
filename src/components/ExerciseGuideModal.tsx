import { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  Image as ImageIcon,
  Link2,
  RotateCcw,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import {
  buildExerciseVideoLinks,
  getExerciseVideoKey,
  parseVideoUrl,
  resolveActiveVideo,
  resolveExerciseMedia,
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
  const [showBindForm, setShowBindForm] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [startSecInput, setStartSecInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [savingVideo, setSavingVideo] = useState(false);
  const [previewPhase, setPreviewPhase] = useState<'idle' | 'start' | 'peak'>('idle');
  const [formError, setFormError] = useState<string | null>(null);

  const isOnline = useOnlineStatus();
  const exerciseVideos = useAppStore((s) => s.state?.exerciseVideos);
  const setExerciseVideoOverride = useAppStore((s) => s.setExerciseVideoOverride);
  const clearExerciseVideoOverride = useAppStore((s) => s.clearExerciseVideoOverride);

  useEffect(() => {
    setPreviewTier(tier);
    setActiveTab('diagram');
    setPreviewPhase('idle');
    setShowBindForm(false);
    setFormError(null);
  }, [exercise?.id, tier]);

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
  const hasActiveUserOverride = Boolean(currentOverride && !currentOverride.deletedAt);

  useEffect(() => {
    if (!showBindForm) return;
    if (currentOverride && !currentOverride.deletedAt) {
      setUrlInput(currentOverride.url);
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
  }, [showBindForm, videoKey, currentOverride]);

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
  const activeVideo = resolveActiveVideo(exercise, activeTier, exerciseVideos);
  const videoLinks = buildExerciseVideoLinks(exercise, activeTier);
  const repUnit = override?.repUnit ?? exercise.repUnit;
  const loadMode = override?.loadMode ?? exercise.loadMode;

  const handleSaveCustomVideo = async () => {
    const trimmedUrl = urlInput.trim();
    const manualSec =
      startSecInput.trim() !== ''
        ? /^\d+$/.test(startSecInput.trim())
          ? Number.parseInt(startSecInput.trim(), 10)
          : Number.NaN
        : undefined;

    if (manualSec !== undefined && (Number.isNaN(manualSec) || manualSec < 0)) {
      setFormError('起播秒数请填写非负整数（如 45）');
      return;
    }

    const parsed = parseVideoUrl(trimmedUrl, manualSec);
    if (!parsed) {
      setFormError('请粘贴有效的 http/https 视频链接（支持 YouTube / B站 / 小红书）');
      return;
    }

    setSavingVideo(true);
    setFormError(null);
    try {
      await setExerciseVideoOverride(videoKey, {
        url: trimmedUrl,
        ...(parsed.startSec !== undefined ? { startSec: parsed.startSec } : {}),
        ...(noteInput.trim() ? { note: noteInput.trim() } : {}),
      });
      setShowBindForm(false);
    } finally {
      setSavingVideo(false);
    }
  };

  const handleClearCustomVideo = async () => {
    setSavingVideo(true);
    try {
      await clearExerciseVideoOverride(videoKey);
      setShowBindForm(false);
    } finally {
      setSavingVideo(false);
    }
  };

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
        {/* 顶栏 */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-lg font-extrabold">{title}</h3>
              {activeTier && (
                <span className="rounded-lg bg-[var(--bg-card-elevated)] px-2 py-0.5 text-xs font-bold text-[var(--accent)]">
                  L{activeTier}
                </span>
              )}
            </div>
            {exercise.enName && (
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{exercise.enName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭示范弹窗"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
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
                onClick={() => setPreviewTier(1)}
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

        {/* Tab 2：懒加载真人视频 + 自绑个人链接 */}
        {activeTab === 'video' && (
          <div className="mt-3 space-y-3">
            {activeVideo ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-[var(--accent)]/15 px-2 py-0.5 font-bold text-[var(--accent)]">
                      {activeVideo.origin === 'user' ? '我的常用视频' : '精选示范'}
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
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      该平台（{PROVIDER_LABEL[activeVideo.provider]}）暂不支持站内嵌入播放
                    </div>
                    <p className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">
                      {activeVideo.watchUrl}
                    </p>
                    <a
                      href={activeVideo.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--accent-fg)]"
                    >
                      <span>一键打开观看</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}

                {activeVideo.note && (
                  <div className="rounded-xl bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                    备注：{activeVideo.note}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-center">
                <Video className="mx-auto h-6 w-6 text-[var(--text-secondary)]" />
                <div className="mt-2 text-xs font-bold text-[var(--text-primary)]">
                  该动作尚未绑定直达视频
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  先点击下方去 YouTube 或小红书挑一条顺眼的示范，把链接贴进来即可一键站内播放并多端同步。
                </p>
              </div>
            )}

            {/* 绑定 / 更换个人常用视频入口 */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowBindForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]"
                >
                  <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{hasActiveUserOverride ? '更换我的常用视频' : '绑定我的常用视频'}</span>
                </button>
                {hasActiveUserOverride && (
                  <button
                    type="button"
                    disabled={savingVideo}
                    onClick={() => void handleClearCustomVideo()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--danger)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>恢复默认</span>
                  </button>
                )}
              </div>

              {showBindForm && (
                <div className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                      视频链接（支持 YouTube / B站 / 小红书）
                    </label>
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=...&t=45s"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
                    />
                    {parsedPreview && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--accent)]">
                        <span>已识别：{PROVIDER_LABEL[parsedPreview.provider]}</span>
                        {parsedPreview.embedUrl ? <span>· 支持弹窗内播</span> : <span>· 外部直达</span>}
                        {parsedPreview.startSec !== undefined && (
                          <span>· 自动从 {parsedPreview.startSec}s 起播</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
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
                        placeholder="自动从链接提取"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        备注（可选）
                      </label>
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="如：手肘角度讲得最细"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {formError && <p className="text-[11px] font-medium text-[var(--danger)]">{formError}</p>}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBindForm(false)}
                      className="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={savingVideo}
                      onClick={() => void handleSaveCustomVideo()}
                      className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-extrabold text-[var(--accent-fg)] disabled:opacity-50"
                    >
                      {savingVideo ? '保存中…' : '保存并同步'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 底部外部搜索兜底：YouTube 主 + 小红书辅 */}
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
          <a
            href={videoLinks.xiaohongshuUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)]"
          >
            <span>小红书</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
