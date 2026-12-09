import type { CuratedVideo } from '../types/models';

/**
 * 逐动作精选权威教学视频表（YouTube ID + 起止秒数）。
 * 红线：仅收录实际核验可播放/可嵌入的视频 ID，绝不编造占位 ID。
 * Milestone 2 将随剩余 78 张解剖图解一并批量录入并校验全量动作视频 ID。
 */
export const CURATED_VIDEOS: Record<string, CuratedVideo> = {};

/**
 * L4 进阶变式专属精选教学视频表。
 */
export const L4_CURATED_VIDEOS: Record<string, CuratedVideo> = {};
