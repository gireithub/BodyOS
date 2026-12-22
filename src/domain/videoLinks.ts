import { CURATED_VIDEOS, L4_CURATED_VIDEOS } from '../catalog/curatedVideos';
import type {
  CuratedVideo,
  ExerciseDef,
  ExerciseMedia,
  ExerciseVideoOverride,
  ResistanceTier,
  VideoProvider,
} from '../types/models';

export interface ExerciseVideoLinks {
  youtubeUrl: string;
  xiaohongshuUrl: string;
  xiaohongshuAppUrl: string;
  xiaohongshuKeyword: string;
  keyword: string;
}

export interface ParsedVideoSource {
  provider: VideoProvider;
  watchUrl: string;
  embedUrl?: string;
  /** 具体内容页 App Deep-Link（如 xhsdiscover://item/<noteId>） */
  appUrl?: string;
  /** App 主入口协议（如 xhsdiscover://，用于短链口令兜底） */
  appLaunchUrl?: string;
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

export interface ActiveUserGuide {
  url?: string;
  startSec?: number;
  note?: string;
  video: ParsedVideoSource | null;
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
 * 解析当前动作在指定抗阻等级下应展示的英文名称（优先使用等级变式专属英文名）。
 */
export function resolveExerciseEnName(
  exercise: Pick<ExerciseDef, 'enName' | 'tierOverrides'> | undefined,
  tier?: ResistanceTier,
): string | undefined {
  if (!exercise) return undefined;
  if (tier && exercise.tierOverrides?.[tier]?.enName) {
    return exercise.tierOverrides[tier]!.enName;
  }
  return exercise.enName;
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
 * 从任意文本（含小红书/B站分享口令）中提取首个有效 http/https 链接。
 */
export function extractFirstHttpUrl(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const match = /https?:\/\/[^\s<>"'`\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]+/i.exec(trimmed);
  if (!match) return null;

  const candidate = match[0].replace(/[.,!?;:)\]]+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

/**
 * 解析用户粘贴或内置的视频链接（支持整段小红书/B站/YouTube 分享口令）：
 * - 仅接受 http:// / https:// 协议（拒绝 javascript: 等危险协议）
 * - 支持 YouTube（watch / youtu.be / shorts / embed）并生成 youtube-nocookie.com 懒加载嵌入地址
 * - 支持 B站（BV 号内嵌 + b23.tv 短链直达）
 * - 支持小红书（含笔记 ID 时生成 xhsdiscover://item/<id> 直达协议，短链升级 https 并附带 App 兜底协议）
 */
export function parseVideoUrl(
  rawUrl: string,
  overrideStartSec?: number,
  endSec?: number,
): ParsedVideoSource | null {
  const extracted = extractFirstHttpUrl(rawUrl);
  if (!extracted) return null;

  let url: URL;
  try {
    url = new URL(extracted);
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
      const rawP = url.searchParams.get('p');
      const pageNum = rawP && /^\d+$/.test(rawP) && Number(rawP) > 1 ? Number(rawP) : undefined;
      const embedParams = new URLSearchParams({
        bvid,
        high_quality: '1',
        danmaku: '0',
        autoplay: '0',
      });
      if (pageNum) {
        embedParams.set('p', String(pageNum));
      }
      if (parsedStart && parsedStart > 0) {
        embedParams.set('t', String(parsedStart));
      }
      const watchParams = new URLSearchParams();
      if (pageNum) watchParams.set('p', String(pageNum));
      if (parsedStart && parsedStart > 0) watchParams.set('t', String(parsedStart));
      const watchQuery = watchParams.toString();
      const watchUrl = watchQuery
        ? `https://www.bilibili.com/video/${bvid}?${watchQuery}`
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
  if (host === 'b23.tv' || host.endsWith('.b23.tv')) {
    return {
      provider: 'bilibili',
      watchUrl: url.toString(),
      ...(normalizedStartOverride && normalizedStartOverride > 0
        ? { startSec: normalizedStartOverride }
        : {}),
    };
  }

  // 3. 小红书
  if (
    host === 'xiaohongshu.com' ||
    host.endsWith('.xiaohongshu.com') ||
    host === 'xhslink.com' ||
    host.endsWith('.xhslink.com')
  ) {
    const normalized = new URL(url.toString());
    if (normalized.protocol === 'http:') {
      normalized.protocol = 'https:';
    }
    const noteMatch =
      /\/(?:explore|discovery\/item)\/([0-9a-zA-Z]+)/.exec(normalized.pathname) ??
      /\/user\/profile\/[0-9a-zA-Z]+\/([0-9a-zA-Z]+)/.exec(normalized.pathname);
    const noteId = noteMatch?.[1];

    return {
      provider: 'xiaohongshu',
      ...(noteId ? { videoId: noteId, appUrl: `xhsdiscover://item/${noteId}` } : {}),
      appLaunchUrl: 'xhsdiscover://',
      watchUrl: normalized.toString(),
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
 * 解析当前动作的用户个人攻略（支持仅笔记、仅链接或链接+笔记）。
 */
export function resolveUserGuide(
  exercise: Pick<ExerciseDef, 'id' | 'tierOverrides'> | undefined,
  tier?: ResistanceTier,
  overrides?: Record<string, ExerciseVideoOverride>,
): ActiveUserGuide | null {
  if (!exercise) return null;

  const isL4Distinct = tier === 4 && Boolean(exercise.tierOverrides?.[4]?.name);
  const primaryKey = getExerciseVideoKey(exercise.id, isL4Distinct ? 4 : undefined);
  const userOverride = overrides?.[primaryKey];

  if (!userOverride || userOverride.deletedAt) return null;

  const parsedVideo = userOverride.url
    ? parseVideoUrl(userOverride.url, userOverride.startSec)
    : null;
  const note = userOverride.note?.trim() || undefined;

  if (!parsedVideo && !note) return null;

  return {
    ...(parsedVideo ? { url: parsedVideo.watchUrl } : userOverride.url?.trim() ? { url: userOverride.url.trim() } : {}),
    ...(parsedVideo?.startSec !== undefined ? { startSec: parsedVideo.startSec } : {}),
    ...(note ? { note } : {}),
    video: parsedVideo,
  };
}

/**
 * 解析最终生效的视频源：有效用户自绑覆盖（未删除且含有效链接） > 内置精选视频 > null。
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

  if (userOverride && !userOverride.deletedAt && userOverride.url) {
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
  exercise: Pick<ExerciseDef, 'name' | 'enName' | 'videoQuery' | 'kind' | 'tierOverrides'> &
    Partial<Pick<ExerciseDef, 'id' | 'targetTags'>>,
  tier?: ResistanceTier,
): ExerciseVideoLinks {
  const override = tier ? exercise.tierOverrides?.[tier] : undefined;
  const displayName = override?.name ?? exercise.name;

  const xhsQuery =
    override?.videoQuery ??
    exercise.videoQuery ??
    `${displayName} 标准动作教学`;

  const resolvedEnName = resolveExerciseEnName(exercise, tier);
  let ytQuery: string;
  if (override?.videoQuery) {
    ytQuery = override.videoQuery;
  } else if (resolvedEnName) {
    if (exercise.kind === 'rehab') {
      const lowerEn = resolvedEnName.toLowerCase();
      const isAnkle =
        Boolean(exercise.id?.startsWith('rehab-')) ||
        Boolean(exercise.targetTags?.some((t) => /踝|足|小腿|跟腱|腓/.test(t))) ||
        lowerEn.includes('ankle') ||
        lowerEn.includes('foot') ||
        lowerEn.includes('calf');
      if (lowerEn.includes('rehab')) {
        ytQuery = `${resolvedEnName} exercise`;
      } else {
        ytQuery = `${resolvedEnName} ${isAnkle ? 'ankle rehab exercise' : 'back core rehab exercise'}`;
      }
    } else {
      ytQuery = `${resolvedEnName} proper form`;
    }
  } else {
    ytQuery = `${displayName} exercise proper form`;
  }

  return {
    youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}`,
    xiaohongshuUrl: `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(xhsQuery)}`,
    xiaohongshuAppUrl: `xhsdiscover://search/result?keyword=${encodeURIComponent(xhsQuery)}`,
    xiaohongshuKeyword: xhsQuery,
    keyword: ytQuery,
  };
}
