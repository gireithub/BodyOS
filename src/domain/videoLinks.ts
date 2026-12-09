import { CURATED_VIDEOS, L4_CURATED_VIDEOS } from '../catalog/curatedVideos';
import type {
  CuratedVideo,
  ExerciseDef,
  ExerciseMedia,
  ExerciseVideoOverride,
  PoseDef,
  ResistanceTier,
  VideoProvider,
} from '../types/models';

export interface ExerciseVideoLinks {
  youtubeUrl: string;
  xiaohongshuUrl: string;
  keyword: string;
}

export interface ParsedVideoSource {
  provider: VideoProvider;
  watchUrl: string;
  embedUrl?: string;
  startSec?: number;
  endSec?: number;
  videoId?: string;
}

export interface ActiveExerciseVideo extends ParsedVideoSource {
  origin: 'user' | 'curated';
  note?: string;
  channel?: string;
  title?: string;
}

/**
 * 解析当前动作在指定抗阻等级下应展示的姿态定义（优先使用等级变式专属姿态）。
 */
export function resolveExercisePose(
  exercise: ExerciseDef | undefined,
  tier?: ResistanceTier,
): PoseDef | undefined {
  if (!exercise) return undefined;
  if (tier && exercise.tierOverrides?.[tier]?.pose) {
    return exercise.tierOverrides[tier]!.pose;
  }
  return exercise.pose;
}

/**
 * 解析当前动作在指定抗阻等级下应展示的解剖分步图解（优先使用等级变式专属图解）。
 */
export function resolveExerciseMedia(
  exercise: ExerciseDef | undefined,
  tier?: ResistanceTier,
): ExerciseMedia | undefined {
  if (!exercise) return undefined;
  if (tier && exercise.tierOverrides?.[tier]?.media) {
    return exercise.tierOverrides[tier]!.media;
  }
  return exercise.media;
}

/**
 * 生成动作视频覆盖映射键（L4 独立变式使用 `${exerciseId}#L4`）。
 */
export function getExerciseVideoKey(exerciseId: string, tier?: ResistanceTier): string {
  return tier === 4 ? `${exerciseId}#L4` : exerciseId;
}

/**
 * 解析时间参数：支持纯数字秒（如 "90"）、"90s"、"1m30s"、"1h2m3s"。
 */
export function parseTimeParamToSec(raw: string | null | undefined): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return undefined;
  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10);
  }
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(trimmed);
  if (!match) return undefined;
  const h = match[1] ? Number.parseInt(match[1], 10) : 0;
  const m = match[2] ? Number.parseInt(match[2], 10) : 0;
  const s = match[3] ? Number.parseInt(match[3], 10) : 0;
  const total = h * 3600 + m * 60 + s;
  return total > 0 ? total : undefined;
}

/**
 * 解析用户粘贴或内置的视频链接：
 * - 仅接受 http:// / https:// 协议（拒绝 javascript: 等危险协议）
 * - 支持 YouTube（watch / youtu.be / shorts / embed）并生成 youtube-nocookie.com 懒加载嵌入地址
 * - 支持 B站（BV 号）并生成 player.bilibili.com 嵌入地址
 * - 支持小红书与其他外链（仅外部直达，不做强制内嵌）
 */
export function parseVideoUrl(
  rawUrl: string,
  overrideStartSec?: number,
  endSec?: number,
): ParsedVideoSource | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }

  const host = url.hostname.toLowerCase();
  const normalizedStartOverride =
    typeof overrideStartSec === 'number' && Number.isFinite(overrideStartSec) && overrideStartSec >= 0
      ? Math.floor(overrideStartSec)
      : undefined;

  // 1. YouTube
  const isYouTube =
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtube-nocookie.com' ||
    host.endsWith('.youtube-nocookie.com');

  if (isYouTube) {
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = url.pathname.replace(/^\/+/, '').split('/')[0] || null;
    } else if (url.pathname === '/watch') {
      videoId = url.searchParams.get('v');
    } else if (url.pathname.startsWith('/shorts/')) {
      videoId = url.pathname.slice('/shorts/'.length).split('/')[0] || null;
    } else if (url.pathname.startsWith('/embed/')) {
      videoId = url.pathname.slice('/embed/'.length).split('/')[0] || null;
    } else if (url.pathname.startsWith('/live/')) {
      videoId = url.pathname.slice('/live/'.length).split('/')[0] || null;
    }

    if (videoId && /^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
      const parsedStart =
        normalizedStartOverride ??
        parseTimeParamToSec(url.searchParams.get('start')) ??
        parseTimeParamToSec(url.searchParams.get('t'));

      const embedParams = new URLSearchParams({
        rel: '0',
        playsinline: '1',
        modestbranding: '1',
      });
      if (parsedStart && parsedStart > 0) {
        embedParams.set('start', String(parsedStart));
      }
      if (endSec && endSec > 0) {
        embedParams.set('end', String(Math.floor(endSec)));
      }

      const watchUrl =
        parsedStart && parsedStart > 0
          ? `https://www.youtube.com/watch?v=${videoId}&t=${parsedStart}s`
          : `https://www.youtube.com/watch?v=${videoId}`;

      return {
        provider: 'youtube',
        videoId,
        watchUrl,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?${embedParams.toString()}`,
        ...(parsedStart && parsedStart > 0 ? { startSec: parsedStart } : {}),
        ...(endSec && endSec > 0 ? { endSec: Math.floor(endSec) } : {}),
      };
    }
  }

  // 2. Bilibili
  const isBilibili = host === 'bilibili.com' || host.endsWith('.bilibili.com');
  if (isBilibili) {
    const bvMatch = /\/video\/(BV[0-9A-Za-z]+)/i.exec(url.pathname);
    if (bvMatch) {
      const bvid = bvMatch[1];
      const parsedStart =
        normalizedStartOverride ?? parseTimeParamToSec(url.searchParams.get('t'));
      const embedParams = new URLSearchParams({
        bvid,
        high_quality: '1',
        danmaku: '0',
        autoplay: '0',
      });
      if (parsedStart && parsedStart > 0) {
        embedParams.set('t', String(parsedStart));
      }
      const watchUrl =
        parsedStart && parsedStart > 0
          ? `https://www.bilibili.com/video/${bvid}?t=${parsedStart}`
          : `https://www.bilibili.com/video/${bvid}`;

      return {
        provider: 'bilibili',
        videoId: bvid,
        watchUrl,
        embedUrl: `https://player.bilibili.com/player.html?${embedParams.toString()}`,
        ...(parsedStart && parsedStart > 0 ? { startSec: parsedStart } : {}),
      };
    }
  }

  // 3. 小红书
  if (
    host === 'xiaohongshu.com' ||
    host.endsWith('.xiaohongshu.com') ||
    host === 'xhslink.com' ||
    host.endsWith('.xhslink.com')
  ) {
    return {
      provider: 'xiaohongshu',
      watchUrl: url.toString(),
      ...(normalizedStartOverride && normalizedStartOverride > 0
        ? { startSec: normalizedStartOverride }
        : {}),
    };
  }

  // 4. 其他有效 http(s) 外链
  return {
    provider: 'other',
    watchUrl: url.toString(),
    ...(normalizedStartOverride && normalizedStartOverride > 0
      ? { startSec: normalizedStartOverride }
      : {}),
  };
}

/**
 * 解析当前动作内置的精选示范视频（L4 优先匹配 L4_CURATED_VIDEOS）。
 */
export function resolveCuratedVideo(
  exercise: Pick<ExerciseDef, 'id' | 'tierOverrides'> | undefined,
  tier?: ResistanceTier,
): CuratedVideo | undefined {
  if (!exercise) return undefined;
  if (tier === 4 && exercise.tierOverrides?.[4]?.name) {
    return L4_CURATED_VIDEOS[exercise.id] ?? CURATED_VIDEOS[exercise.id];
  }
  return CURATED_VIDEOS[exercise.id];
}

/**
 * 解析最终生效的视频源：有效用户自绑覆盖（未删除） > 内置精选视频 > null。
 */
export function resolveActiveVideo(
  exercise: Pick<ExerciseDef, 'id' | 'tierOverrides'> | undefined,
  tier?: ResistanceTier,
  overrides?: Record<string, ExerciseVideoOverride>,
): ActiveExerciseVideo | null {
  if (!exercise) return null;

  const isL4Distinct = tier === 4 && Boolean(exercise.tierOverrides?.[4]?.name);
  const primaryKey = getExerciseVideoKey(exercise.id, isL4Distinct ? 4 : undefined);
  const userOverride = overrides?.[primaryKey];

  if (userOverride && !userOverride.deletedAt) {
    const parsed = parseVideoUrl(userOverride.url, userOverride.startSec);
    if (parsed) {
      return {
        ...parsed,
        origin: 'user',
        ...(userOverride.note ? { note: userOverride.note } : {}),
      };
    }
  }

  const curated = resolveCuratedVideo(exercise, tier);
  if (curated) {
    const parsed = parseVideoUrl(
      `https://www.youtube.com/watch?v=${curated.videoId}`,
      curated.startSec,
      curated.endSec,
    );
    if (parsed) {
      return {
        ...parsed,
        origin: 'curated',
        ...(curated.channel ? { channel: curated.channel } : {}),
        ...(curated.title ? { title: curated.title } : {}),
      };
    }
  }

  return null;
}

/**
 * 为动作生成精准的 YouTube（主）与小红书（辅）真人标准动作教学搜索链接。
 */
export function buildExerciseVideoLinks(
  exercise: Pick<ExerciseDef, 'name' | 'enName' | 'videoQuery' | 'kind' | 'tierOverrides'>,
  tier?: ResistanceTier,
): ExerciseVideoLinks {
  const override = tier ? exercise.tierOverrides?.[tier] : undefined;
  const displayName = override?.name ?? exercise.name;

  const xhsQuery =
    override?.videoQuery ??
    exercise.videoQuery ??
    `${displayName} 标准动作教学`;

  const ytQuery = override?.videoQuery
    ? override.videoQuery
    : exercise.enName
      ? `${exercise.enName} ${exercise.kind === 'rehab' ? 'ankle rehab exercise' : 'proper form'}`
      : `${displayName} exercise proper form`;

  return {
    youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}`,
    xiaohongshuUrl: `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(xhsQuery)}`,
    keyword: ytQuery,
  };
}
