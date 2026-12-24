import { lazy, Suspense } from 'react';
import type { ExerciseGuideModalProps } from './ExerciseGuideModal';

const ExerciseGuideModalImpl = lazy(() =>
  import('./ExerciseGuideModal').then((m) => ({ default: m.ExerciseGuideModal })),
);

/**
 * 按需懒加载动作图解弹窗：未打开时返回 null，避免 26+ KB 指南/视频编辑器打进 Today/Plans/Runner 首包。
 */
export function LazyExerciseGuideModal(props: ExerciseGuideModalProps) {
  if (!props.exercise) return null;
  return (
    <Suspense fallback={null}>
      <ExerciseGuideModalImpl {...props} />
    </Suspense>
  );
}
