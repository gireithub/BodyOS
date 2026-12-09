import type { ExerciseMedia } from '../types/models';
import { EXERCISE_POSES, L4_VARIANT_POSES } from './poses';

function fedb(
  dbId: string,
  exerciseId: string,
  options?: { referenceNote?: string; isL4?: boolean },
): ExerciseMedia {
  const pose = options?.isL4 ? L4_VARIANT_POSES[exerciseId] : EXERCISE_POSES[exerciseId];
  return {
    frames: [`exercises/fedb-${dbId}/0.jpg`, `exercises/fedb-${dbId}/1.jpg`],
    source: 'free-exercise-db',
    ...(pose?.phaseLabels ? { phaseLabels: pose.phaseLabels } : {}),
    ...(options?.referenceNote ? { referenceNote: options.referenceNote } : {}),
  };
}

/**
 * 公有领域（The Unlicense）yuhonas/free-exercise-db 真人实拍双帧图映射。
 * 共覆盖 55 个基础动作（含 21/22 主训、14/14 静态拉伸及主要热身与康复/核心动作）；
 * 其余细分足踝康复与小众热身无缝回退至精绘足踝特写 / 矢量动画。
 */
export const EXERCISE_MEDIA: Record<string, ExerciseMedia> = {
  // 一、主训力量（21/22；bird-dog 保留精绘矢量动画）
  'decline-deficit-pushup': fedb('Decline_Push-Up', 'decline-deficit-pushup', {
    referenceNote: '参考图 · 本课手握 10cm 支架加深胸肌拉伸行程',
  }),
  'archer-pushup': fedb('Push-Up_Wide', 'archer-pushup', {
    referenceNote: '参考图 · 宽距撑稳后重心交替向单侧平移下放',
  }),
  'kneeling-db-ohp': fedb('Standing_Dumbbell_Press', 'kneeling-db-ohp', {
    referenceNote: '参考图 · 本课采用双膝跪姿夹臀收肋锁死核心',
  }),
  'db-lateral-raise': fedb('Side_Lateral_Raise', 'db-lateral-raise'),
  'overhead-db-triceps': fedb('Standing_Dumbbell_Triceps_Extension', 'overhead-db-triceps'),
  'weighted-pullup': fedb('Weighted_Pull_Ups', 'weighted-pullup'),
  'one-arm-supported-row': fedb('One-Arm_Dumbbell_Row', 'one-arm-supported-row'),
  chinup: fedb('Chin-Up', 'chinup'),
  'bent-over-rear-delt-fly': fedb('Seated_Bent-Over_Rear_Delt_Raise', 'bent-over-rear-delt-fly', {
    referenceNote: '参考图 · 本课站姿髋铰链俯身约 70° 执行',
  }),
  'db-hammer-curl': fedb('Hammer_Curls', 'db-hammer-curl'),
  'bulgarian-split-squat': fedb('Split_Squat_with_Dumbbells', 'bulgarian-split-squat'),
  'b-stance-rdl': fedb('Stiff-Legged_Dumbbell_Deadlift', 'b-stance-rdl', {
    referenceNote: '参考图 · 本课后脚尖点地采用错步单侧主导',
  }),
  'heel-elevated-db-squat': fedb('Dumbbell_Squat', 'heel-elevated-db-squat', {
    referenceNote: '参考图 · 本课脚跟垫厚书/片以保持躯干更直立',
  }),
  'dead-bug-cross-crunch': fedb('Cross-Body_Crunch', 'dead-bug-cross-crunch'),
  'bar-deficit-pushup': fedb('Pushups', 'bar-deficit-pushup', {
    referenceNote: '参考图 · 本课双手握 10cm 支架胸口沉低于手面',
  }),
  'floor-db-fly': fedb('Dumbbell_Flyes', 'floor-db-fly', {
    referenceNote: '参考图 · 本课在地板仰卧执行，上臂触地即停护肩',
  }),
  'pullup-bw': fedb('Pullups', 'pullup-bw'),
  'db-reverse-lunge': fedb('Dumbbell_Rear_Lunge', 'db-reverse-lunge'),
  'db-single-leg-glute-bridge': fedb('Single_Leg_Glute_Bridge', 'db-single-leg-glute-bridge', {
    referenceNote: '参考图 · 本课在髋部折痕处加放单只哑铃负重',
  }),
  'db-bicep-curl': fedb('Dumbbell_Bicep_Curl', 'db-bicep-curl'),
  'floor-db-skullcrusher': fedb('Lying_Dumbbell_Tricep_Extension', 'floor-db-skullcrusher', {
    referenceNote: '参考图 · 本课地板仰卧执行，轻触头部两侧地板即停',
  }),

  // 二、动态热身（13/17）
  'wu-open-book': fedb('Side-Lying_Floor_Stretch', 'wu-open-book', {
    referenceNote: '参考图 · 侧卧夹膝上方臂画大弧向后打开胸椎',
  }),
  'wu-wrist-scapula': fedb('Kneeling_Forearm_Stretch', 'wu-wrist-scapula', {
    referenceNote: '参考图 · 腕关节热身后接俯卧撑位肩胛前伸后缩',
  }),
  'wu-pushup-control': fedb('Pushups', 'wu-pushup-control'),
  'wu-kneeling-ohp-light': fedb('Standing_Dumbbell_Press', 'wu-kneeling-ohp-light', {
    referenceNote: '参考图 · 约 50% 轻重量跪姿热身找轨迹',
  }),
  'wu-cat-cow-twist': fedb('Cat_Stretch', 'wu-cat-cow-twist', {
    referenceNote: '参考图 · 猫牛式穿插单手胸椎微旋',
  }),
  'wu-deadhang-scap-pullup': fedb('Scapular_Pull-Up', 'wu-deadhang-scap-pullup'),
  'wu-easy-pullup': fedb('Pullups', 'wu-easy-pullup'),
  'wu-one-arm-row-light': fedb('One-Arm_Dumbbell_Row', 'wu-one-arm-row-light'),
  'wu-ankle-knee-to-wall': fedb('Standing_Soleus_And_Achilles_Stretch', 'wu-ankle-knee-to-wall', {
    referenceNote: '参考图 · 面对墙脚跟踩死，膝沿二趾动态触墙背屈',
  }),
  'wu-worlds-greatest': fedb('Worlds_Greatest_Stretch', 'wu-worlds-greatest'),
  'wu-bw-bulgarian-hinge': fedb('Split_Squat_with_Dumbbells', 'wu-bw-bulgarian-hinge', {
    referenceNote: '参考图 · 热身阶段徒手不持铃找准站距与平衡',
  }),
  'wu-single-glute-lunge': fedb('Single_Leg_Glute_Bridge', 'wu-single-glute-lunge'),
  'wu-shoulder-circles': fedb('Shoulder_Circles', 'wu-shoulder-circles'),

  // 三、静态拉伸（14/14 全部覆盖）
  'st-doorway-pec': fedb('One_Arm_Against_Wall', 'st-doorway-pec'),
  'st-overhead-triceps': fedb('Triceps_Stretch', 'st-overhead-triceps'),
  'st-cross-body-rear-delt': fedb('Shoulder_Stretch', 'st-cross-body-rear-delt'),
  'st-child-pose': fedb('Childs_Pose', 'st-child-pose'),
  'st-lat-hang-door': fedb('One_Handed_Hang', 'st-lat-hang-door'),
  'st-wall-bicep-forearm': fedb('Standing_Biceps_Stretch', 'st-wall-bicep-forearm'),
  'st-upper-back-hug': fedb('Upper_Back_Stretch', 'st-upper-back-hug'),
  'st-neck-upper-trap': fedb('Side_Neck_Stretch', 'st-neck-upper-trap'),
  'st-quad-hip-flexor': fedb('Kneeling_Hip_Flexor', 'st-quad-hip-flexor'),
  'st-figure-4-glute': fedb('Ankle_On_The_Knee', 'st-figure-4-glute'),
  'st-gentle-hamstring': fedb('Leg-Up_Hamstring_Stretch', 'st-gentle-hamstring'),
  'st-calf-gastroc-soleus': fedb('Calf_Stretch_Hands_Against_Wall', 'st-calf-gastroc-soleus'),
  'st-plantar-release': fedb('Foot-SMR', 'st-plantar-release'),
  'st-quick-arms': fedb('Triceps_Stretch', 'st-quick-arms', {
    referenceNote: '参考图 · 前 12s 过头拉三头，后 13s 扶墙展二头',
  }),

  // 四、康复与急救（8/22；其余微观足踝康复保留 11 种专属足踝特写动画）
  'rehab-ankle-circles': fedb('Ankle_Circles', 'rehab-ankle-circles'),
  'rehab-slow-calf-raise': fedb('Calf_Raise_On_A_Dumbbell', 'rehab-slow-calf-raise', {
    referenceNote: '参考图 · 徒手平地直膝/微屈膝 3s 慢起慢落',
  }),
  'rehab-weighted-bent-raise': fedb('Standing_Dumbbell_Calf_Raise', 'rehab-weighted-bent-raise', {
    referenceNote: '参考图 · 单脚微屈膝约 20° 同侧手持铃扶墙提踵',
  }),
  'rehab-hop-and-stick': fedb('Single-Leg_Hop_Progression', 'rehab-hop-and-stick'),
  'acute-mckenzie-extension': fedb('Elbows_Back', 'acute-mckenzie-extension', {
    referenceNote: '参考图 · 双手掌根抵腰骶温和向后仰伸停 2s',
  }),
  'acute-hip-flexor-stretch': fedb('Kneeling_Hip_Flexor', 'acute-hip-flexor-stretch'),
  'acute-cat-cow': fedb('Cat_Stretch', 'acute-cat-cow'),
  'core-side-plank': fedb('Side_Bridge', 'core-side-plank'),
  'core-glute-bridge': fedb('Butt_Lift_Bridge', 'core-glute-bridge'),
};

/**
 * 全部 7 个 L4 进阶变式真人实拍映射（均带精准差异提示）。
 */
export const L4_VARIANT_MEDIA: Record<string, ExerciseMedia> = {
  'decline-deficit-pushup': fedb('Push-Ups_With_Feet_Elevated', 'decline-deficit-pushup', {
    isL4: true,
    referenceNote: '参考图 · L4 握支架重心大幅前移伪俄挺深度下放',
  }),
  'kneeling-db-ohp': fedb('Dumbbell_One-Arm_Shoulder_Press', 'kneeling-db-ohp', {
    isL4: true,
    referenceNote: '参考图 · L4 双膝跪姿单臂推举，对侧核心抗侧屈',
  }),
  'bulgarian-split-squat': fedb('Split_Squat_with_Dumbbells', 'bulgarian-split-squat', {
    isL4: true,
    referenceNote: '参考图 · L4 前脚垫高 5~8cm 加深赤字行程',
  }),
  'b-stance-rdl': fedb('Kettlebell_One-Legged_Deadlift', 'b-stance-rdl', {
    isL4: true,
    referenceNote: '参考图 · L4 双手持哑铃后腿完全离地悬空单腿硬拉',
  }),
  'bar-deficit-pushup': fedb('Pushups', 'bar-deficit-pushup', {
    isL4: true,
    referenceNote: '参考图 · L4 支架后移重心前倾伪俄挺深度下放',
  }),
  'pullup-bw': fedb('Weighted_Pull_Ups', 'pullup-bw', {
    isL4: true,
  }),
  'db-reverse-lunge': fedb('Dumbbell_Rear_Lunge', 'db-reverse-lunge', {
    isL4: true,
    referenceNote: '参考图 · L4 前脚垫高 5~8cm 后撤深蹲加大行程',
  }),
};
