import type { ExerciseDef, ExerciseMedia, PoseDef, ResistanceTier } from '../types/models';

export interface ExerciseVideoLinks {
  youtubeUrl: string;
  xiaohongshuUrl: string;
  keyword: string;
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
 * 解析当前动作在指定抗阻等级下应展示的双帧标准图片（优先使用等级变式专属图片）。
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
