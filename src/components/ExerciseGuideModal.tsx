import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ExternalLink,
  Image as ImageIcon,
  Pencil,
  Smartphone,
  Video,
  X,
} from 'lucide-react';
import {
  copyTextToClipboard,
  isMobileDevice,
  launchExternalAppScheme,
} from '../domain/externalApp';
import {
  buildExerciseVideoLinks,
  getExerciseVideoKey,
  resolveActiveVideo,
  resolveExerciseEnName,
  resolveExerciseMedia,
  resolveUserGuide,
  type ParsedVideoSource,
} from '../domain/videoLinks';
import { useAppStore } from '../stores/useAppStore';
import { ExerciseVisual } from './ExerciseVisual';
import { ExerciseVideoTab, SavedVideoActions } from './guide/ExerciseVideoTab';
import { PROVIDER_LABEL, UserGuideEditorForm } from './guide/UserGuideEditorForm';
import type {
  ExerciseDef,
  ResistanceTier,
  TechniqueKind,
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
  const [previewPhase, setPreviewPhase] = useState<'idle' | 'start' | 'peak'>('idle');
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
    setXhsNotice(null);
  }, [exercise?.id, tier, clearLaunchTimer]);

  useEffect(() => () => clearLaunchTimer(), [clearLaunchTimer]);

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

  const handleClearGuide = async () => {
    await clearExerciseVideoOverride(videoKey);
    setShowGuideEditor(false);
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
            {enName && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{enName}</p>}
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

        {showGuideEditor && (
          <UserGuideEditorForm
            videoKey={videoKey}
            currentOverride={currentOverride}
            hasActiveUserOverride={hasActiveUserOverride}
            onSave={async (payload) => {
              await setExerciseVideoOverride(videoKey, payload);
              setShowGuideEditor(false);
            }}
            onClear={handleClearGuide}
            onCancel={() => setShowGuideEditor(false)}
          />
        )}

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
                    <SavedVideoActions
                      video={userGuide.video}
                      isMobile={isMobile}
                      allowSwitchToVideoTab
                      onSwitchToVideoTab={() => setActiveTab('video')}
                      onOpenSavedXhsApp={handleOpenSavedXhsApp}
                      onCopyShortLinkNotice={handleCopyShortLinkNotice}
                    />
                  </div>
                )}
              </div>
            )}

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

        {activeTab === 'video' && (
          <ExerciseVideoTab
            title={title}
            isOnline={isOnline}
            isMobile={isMobile}
            activeVideo={activeVideo}
            userGuide={userGuide}
            hasActiveUserOverride={hasActiveUserOverride}
            onOpenEditor={() => setShowGuideEditor(true)}
            onClearGuide={handleClearGuide}
            onOpenSavedXhsApp={handleOpenSavedXhsApp}
            onCopyShortLinkNotice={handleCopyShortLinkNotice}
          />
        )}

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
