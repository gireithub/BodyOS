import { ExternalLink, Pencil, Play, RotateCcw, Smartphone, Video, WifiOff } from 'lucide-react';
import type { ActiveExerciseVideo, ActiveUserGuide, ParsedVideoSource } from '../../domain/videoLinks';
import { PROVIDER_LABEL } from './UserGuideEditorForm';

export function SavedVideoActions({
  video,
  isMobile,
  allowSwitchToVideoTab,
  onSwitchToVideoTab,
  onOpenSavedXhsApp,
  onCopyShortLinkNotice,
}: {
  video: ParsedVideoSource;
  isMobile: boolean;
  allowSwitchToVideoTab?: boolean;
  onSwitchToVideoTab: () => void;
  onOpenSavedXhsApp: (video: ParsedVideoSource) => void;
  onCopyShortLinkNotice: (watchUrl: string) => void;
}) {
  if (video.embedUrl && allowSwitchToVideoTab) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onSwitchToVideoTab}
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
            onClick={() => onOpenSavedXhsApp(video)}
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
          onClick={() => onCopyShortLinkNotice(video.watchUrl)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--accent-fg)]"
        >
          <span>打开小红书笔记</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        {video.appLaunchUrl && (
          <button
            type="button"
            onClick={() => onOpenSavedXhsApp(video)}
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
}

export function ExerciseVideoTab({
  title,
  isOnline,
  isMobile,
  activeVideo,
  userGuide,
  hasActiveUserOverride,
  onOpenEditor,
  onClearGuide,
  onOpenSavedXhsApp,
  onCopyShortLinkNotice,
}: {
  title: string;
  isOnline: boolean;
  isMobile: boolean;
  activeVideo: ActiveExerciseVideo | null;
  userGuide: ActiveUserGuide | null;
  hasActiveUserOverride: boolean;
  onOpenEditor: () => void;
  onClearGuide: () => Promise<void>;
  onOpenSavedXhsApp: (video: ParsedVideoSource) => void;
  onCopyShortLinkNotice: (watchUrl: string) => void;
}) {
  return (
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
              <div>
                <SavedVideoActions
                  video={activeVideo}
                  isMobile={isMobile}
                  onSwitchToVideoTab={() => {}}
                  onOpenSavedXhsApp={onOpenSavedXhsApp}
                  onCopyShortLinkNotice={onCopyShortLinkNotice}
                />
              </div>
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
          onClick={onOpenEditor}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]"
        >
          <Pencil className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>{hasActiveUserOverride ? '编辑我的攻略' : '添加我的攻略'}</span>
        </button>
        {hasActiveUserOverride && (
          <button
            type="button"
            onClick={() => void onClearGuide()}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--danger)]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>清空</span>
          </button>
        )}
      </div>
    </div>
  );
}
