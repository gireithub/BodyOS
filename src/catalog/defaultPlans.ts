import { makeSeedUnit } from '../sync/clock';
import type {
  PlansFile,
  Prescription,
  StateFile,
} from '../types/models';

export const TEMPLATE_VERSION = '2026.12.v8';

function p(
  sets: number,
  reps: number,
  restSec: number,
  tempo?: string,
): Prescription {
  return tempo ? { sets, reps, tempo, restSec } : { sets, reps, restSec };
}

export function createDefaultPlans(): PlansFile {
  return {
    schemaVersion: 4,
    templateVersion: TEMPLATE_VERSION,
    cycle: makeSeedUnit({
      weeks: 4,
      days: ['D1', 'D2', 'D3', 'D4', 'D5'],
      peakWeeks: [3, 4],
      deloadSessions: [
        { week: 4, day: 'D4' },
        { week: 4, day: 'D5' },
      ],
    }),
    sessions: {
      D1: makeSeedUnit({
        id: 'D1',
        name: '推（胸+肩+三头）',
        focus: 'upper',
        warmupFlowId: 'warmup-d1',
        stretchFlowId: 'stretch-d1',
        exercises: [
          {
            exerciseId: 'decline-deficit-pushup',
            weeks: {
              1: p(4, 10, 90, '2-0-1'),
              2: p(4, 12, 75, '2-0-1'),
              3: p(4, 12, 75, '3-1-1'),
              4: p(5, 10, 75, '3-2-1'),
            },
          },
          {
            exerciseId: 'archer-pushup',
            weeks: {
              1: p(4, 10, 90, '2-0-1'),
              2: p(4, 12, 75, '2-0-1'),
              3: p(4, 12, 75, '3-1-1'),
              4: p(4, 12, 75, '3-2-1'),
            },
          },
          {
            exerciseId: 'kneeling-db-ohp',
            weeks: {
              1: p(4, 10, 90, '2-0-1'),
              2: p(4, 12, 75, '2-0-1'),
              3: p(4, 10, 75, '3-1-1'),
              4: p(4, 10, 75, '3-2-1'),
            },
          },
          {
            exerciseId: 'db-lateral-raise',
            weeks: {
              1: p(3, 15, 60, '2-0-1'),
              2: p(3, 16, 60, '3-0-1'),
              3: p(3, 14, 60, '3-1-1'),
              4: p(3, 12, 60, '3-2-1'),
            },
          },
          {
            exerciseId: 'overhead-db-triceps',
            weeks: {
              1: p(3, 12, 60, '2-0-1'),
              2: p(3, 14, 60, '3-0-1'),
              3: p(3, 12, 60, '3-1-1'),
              4: p(3, 12, 60, '3-2-1'),
            },
          },
        ],
      }),
      D2: makeSeedUnit({
        id: 'D2',
        name: '拉（背+后束+二头）',
        focus: 'upper',
        warmupFlowId: 'warmup-d2',
        stretchFlowId: 'stretch-d2',
        exercises: [
          {
            exerciseId: 'weighted-pullup',
            weeks: {
              1: p(4, 7, 90, '2-0-1'),
              2: p(4, 8, 75, '2-0-1'),
              3: p(4, 8, 75, '3-1-1'),
              4: p(4, 9, 75, '3-1-1'),
            },
          },
          {
            exerciseId: 'one-arm-supported-row',
            weeks: {
              1: p(4, 12, 90, '2-0-1'),
              2: p(4, 14, 75, '2-0-1'),
              3: p(4, 12, 75, '3-1-1'),
              4: p(5, 12, 75, '3-2-1'),
            },
          },
          {
            exerciseId: 'chinup',
            weeks: {
              1: p(3, 9, 90, '2-0-1'),
              2: p(3, 10, 75, '2-0-1'),
              3: p(3, 10, 75, '3-1-1'),
              4: p(3, 11, 75, '3-1-1'),
            },
          },
          {
            exerciseId: 'bent-over-rear-delt-fly',
            weeks: {
              1: p(3, 15, 60, '2-0-1'),
              2: p(3, 16, 60, '3-0-1'),
              3: p(3, 15, 60, '3-1-1'),
              4: p(4, 14, 60, '3-1-1'),
            },
          },
          {
            exerciseId: 'db-hammer-curl',
            weeks: {
              1: p(3, 12, 60, '2-0-1'),
              2: p(3, 13, 60, '3-0-1'),
              3: p(3, 11, 60, '3-1-1'),
              4: p(3, 10, 60, '3-2-1'),
            },
          },
        ],
      }),
      D3: makeSeedUnit({
        id: 'D3',
        name: '下肢 A（股四+核心）',
        focus: 'lower',
        warmupFlowId: 'warmup-d3',
        stretchFlowId: 'stretch-d3',
        countsTowardRehabIds: ['core-back'],
        exercises: [
          {
            exerciseId: 'bulgarian-split-squat',
            weeks: {
              1: p(4, 8, 90, '2-0-1'),
              2: p(4, 10, 75, '2-0-1'),
              3: p(4, 9, 75, '3-1-1'),
              4: p(4, 10, 75, '3-2-1'),
            },
          },
          {
            exerciseId: 'b-stance-rdl',
            weeks: {
              1: p(4, 10, 90, '2-0-1'),
              2: p(4, 12, 75, '2-0-1'),
              3: p(4, 10, 75, '3-1-1'),
              4: p(5, 10, 75, '3-2-1'),
            },
          },
          {
            exerciseId: 'heel-elevated-db-squat',
            weeks: {
              1: p(3, 14, 90, '2-0-1'),
              2: p(3, 16, 75, '2-0-1'),
              3: p(3, 14, 75, '3-1-1'),
              4: p(4, 14, 75, '3-2-1'),
            },
          },
          {
            exerciseId: 'bird-dog',
            weeks: {
              1: p(3, 14, 60, '2-0-1'),
              2: p(3, 16, 60, '2-0-1'),
              3: p(3, 18, 60, '2-0-1'),
              4: p(3, 20, 60, '2-0-1'),
            },
          },
          {
            exerciseId: 'dead-bug-cross-crunch',
            weeks: {
              1: p(3, 14, 60, '2-0-1'),
              2: p(3, 16, 60, '2-0-1'),
              3: p(3, 18, 60, '2-0-1'),
              4: p(3, 20, 60, '2-0-1'),
            },
          },
        ],
      }),
      D4: makeSeedUnit({
        id: 'D4',
        name: '上肢综合',
        focus: 'upper',
        warmupFlowId: 'warmup-d4',
        stretchFlowId: 'stretch-d4',
        exercises: [
          {
            exerciseId: 'bar-deficit-pushup',
            weeks: {
              1: p(4, 14, 90, '2-0-1'),
              2: p(4, 16, 75, '2-0-1'),
              3: p(4, 14, 75, '3-1-1'),
              4: p(3, 10, 90, '2-0-1'),
            },
          },
          {
            exerciseId: 'floor-db-fly',
            weeks: {
              1: p(3, 12, 90, '2-0-1'),
              2: p(3, 14, 75, '2-0-1'),
              3: p(3, 12, 75, '3-1-1'),
              4: p(3, 10, 90, '2-0-1'),
            },
          },
          {
            exerciseId: 'pullup-bw',
            weeks: {
              1: p(4, 10, 90, '2-0-1'),
              2: p(4, 11, 75, '2-0-1'),
              3: p(4, 12, 75, '2-0-1'),
              4: p(3, 7, 90, '2-0-1'),
            },
          },
          {
            exerciseId: 'one-arm-supported-row',
            weeks: {
              1: p(4, 12, 90, '2-0-1'),
              2: p(4, 14, 75, '2-0-1'),
              3: p(4, 12, 75, '3-1-1'),
              4: p(3, 10, 90, '2-0-1'),
            },
          },
          {
            exerciseId: 'bent-over-rear-delt-fly',
            weeks: {
              1: p(3, 15, 60, '2-0-1'),
              2: p(3, 16, 60, '2-0-1'),
              3: p(3, 15, 60, '3-1-1'),
              4: p(3, 12, 90, '2-0-1'),
            },
          },
        ],
      }),
      D5: makeSeedUnit({
        id: 'D5',
        name: '下肢 B（后链+肩臂）',
        focus: 'lower',
        warmupFlowId: 'warmup-d5',
        stretchFlowId: 'stretch-d5',
        exercises: [
          {
            exerciseId: 'b-stance-rdl',
            weeks: {
              1: p(4, 10, 90, '2-0-1'),
              2: p(4, 12, 75, '2-0-1'),
              3: p(4, 10, 75, '3-1-1'),
              4: p(3, 8, 90, '2-0-1'),
            },
          },
          {
            exerciseId: 'db-reverse-lunge',
            weeks: {
              1: p(4, 9, 90, '2-0-1'),
              2: p(4, 10, 75, '2-0-1'),
              3: p(4, 10, 75, '3-1-1'),
              4: p(3, 8, 90, '2-0-1'),
            },
          },
          {
            exerciseId: 'db-single-leg-glute-bridge',
            weeks: {
              1: p(3, 12, 75, '2-0-1'),
              2: p(3, 14, 75, '2-0-1'),
              3: p(3, 12, 75, '3-1-1'),
              4: p(3, 10, 90, '2-0-1'),
            },
          },
          {
            exerciseId: 'db-lateral-raise',
            weeks: {
              1: p(3, 15, 60, '2-0-1'),
              2: p(3, 16, 60, '2-0-1'),
              3: p(3, 14, 60, '3-1-1'),
              4: p(3, 12, 90, '2-0-1'),
            },
          },
          {
            exerciseId: 'db-bicep-curl',
            weeks: {
              1: p(3, 12, 60, '2-0-1'),
              2: p(3, 13, 60, '2-0-1'),
              3: p(3, 11, 60, '3-1-1'),
              4: p(3, 10, 90, '2-0-1'),
            },
          },
          {
            exerciseId: 'floor-db-skullcrusher',
            weeks: {
              1: p(3, 12, 60, '2-0-1'),
              2: p(3, 14, 60, '2-0-1'),
              3: p(3, 12, 60, '3-1-1'),
              4: p(3, 10, 90, '2-0-1'),
            },
          },
        ],
      }),
    },
    flows: {
      'warmup-ankle-pre': makeSeedUnit({
        id: 'warmup-ankle-pre',
        kind: 'warmup',
        items: [
          { exerciseId: 'wu-ankle-knee-to-wall', sets: 1, reps: 10 },
          { exerciseId: 'wu-ankle-shortfoot', sets: 1, reps: 8 },
          { exerciseId: 'wu-ankle-calf-raise', sets: 1, reps: 10 },
        ],
      }),
      'warmup-d1': makeSeedUnit({
        id: 'warmup-d1',
        kind: 'warmup',
        items: [
          { exerciseId: 'wu-open-book', sets: 1, reps: 6 },
          { exerciseId: 'wu-wrist-circles', sets: 1, durationSec: 20 },
          { exerciseId: 'wu-scapular-pushup', sets: 1, reps: 10 },
          { exerciseId: 'wu-wall-slides', sets: 1, reps: 8 },
          { exerciseId: 'wu-shoulder-ext-rot', sets: 1, reps: 10 },
          { exerciseId: 'wu-pushup-control', sets: 1, reps: 8 },
          {
            exerciseId: 'wu-kneeling-ohp-light',
            sets: 1,
            reps: 8,
            weightRatioOf: { exerciseId: 'kneeling-db-ohp', ratio: 0.5 },
          },
        ],
      }),
      'warmup-d2': makeSeedUnit({
        id: 'warmup-d2',
        kind: 'warmup',
        items: [
          { exerciseId: 'wu-cat-cow', sets: 1, reps: 8 },
          { exerciseId: 'wu-thread-the-needle', sets: 1, reps: 5 },
          { exerciseId: 'wu-deadhang', sets: 1, durationSec: 15 },
          { exerciseId: 'wu-scap-pullup', sets: 1, reps: 8 },
          { exerciseId: 'wu-prone-wy', sets: 1, reps: 12 },
          { exerciseId: 'wu-easy-pullup', sets: 1, reps: 5 },
          {
            exerciseId: 'wu-one-arm-row-light',
            sets: 1,
            reps: 8,
            weightRatioOf: { exerciseId: 'one-arm-supported-row', ratio: 0.5 },
          },
        ],
      }),
      'warmup-d3': makeSeedUnit({
        id: 'warmup-d3',
        kind: 'warmup',
        prependFlowIds: ['warmup-ankle-pre'],
        prependSkippableIfRehabDoneId: 'right-ankle',
        items: [
          { exerciseId: 'wu-hip-90-90', sets: 1, reps: 6 },
          { exerciseId: 'wu-worlds-greatest', sets: 1, reps: 4 },
          { exerciseId: 'wu-bw-bulgarian', sets: 1, reps: 6 },
          { exerciseId: 'wu-bw-hip-hinge', sets: 1, reps: 8 },
        ],
      }),
      'warmup-d4': makeSeedUnit({
        id: 'warmup-d4',
        kind: 'warmup',
        items: [
          { exerciseId: 'wu-open-book', sets: 1, reps: 6 },
          { exerciseId: 'wu-wall-slides', sets: 1, reps: 8 },
          { exerciseId: 'wu-shoulder-ext-rot', sets: 1, reps: 10 },
          { exerciseId: 'wu-deadhang', sets: 1, durationSec: 15 },
          { exerciseId: 'wu-scap-pullup', sets: 1, reps: 8 },
          { exerciseId: 'wu-wrist-circles', sets: 1, durationSec: 20 },
          { exerciseId: 'wu-scapular-pushup', sets: 1, reps: 10 },
          { exerciseId: 'wu-pushup-control', sets: 1, reps: 8 },
          { exerciseId: 'wu-easy-pullup', sets: 1, reps: 4 },
        ],
      }),
      'warmup-d5': makeSeedUnit({
        id: 'warmup-d5',
        kind: 'warmup',
        prependFlowIds: ['warmup-ankle-pre'],
        prependSkippableIfRehabDoneId: 'right-ankle',
        items: [
          { exerciseId: 'wu-worlds-greatest', sets: 1, reps: 4 },
          { exerciseId: 'wu-bw-single-glute-bridge', sets: 1, reps: 8 },
          { exerciseId: 'wu-bw-reverse-lunge', sets: 1, reps: 6 },
          { exerciseId: 'wu-arm-shoulder-circles', sets: 1, reps: 10 },
          { exerciseId: 'wu-shoulder-ext-rot', sets: 1, reps: 10 },
        ],
      }),
      'stretch-d1': makeSeedUnit({
        id: 'stretch-d1',
        kind: 'stretch',
        items: [
          { exerciseId: 'st-doorway-pec', durationSec: 40 },
          { exerciseId: 'st-overhead-triceps', durationSec: 35 },
          { exerciseId: 'st-cross-body-rear-delt', durationSec: 30 },
          { exerciseId: 'st-child-pose', durationSec: 45 },
        ],
      }),
      'stretch-d2': makeSeedUnit({
        id: 'stretch-d2',
        kind: 'stretch',
        items: [
          { exerciseId: 'st-lat-hang-door', durationSec: 40 },
          { exerciseId: 'st-wall-bicep-forearm', durationSec: 35 },
          { exerciseId: 'st-upper-back-hug', durationSec: 35 },
          { exerciseId: 'st-neck-upper-trap', durationSec: 30 },
        ],
      }),
      'stretch-d3': makeSeedUnit({
        id: 'stretch-d3',
        kind: 'stretch',
        items: [
          { exerciseId: 'st-half-kneeling-hip-flexor', durationSec: 20 },
          { exerciseId: 'st-standing-quad', durationSec: 20 },
          { exerciseId: 'st-figure-4-glute', durationSec: 35 },
          { exerciseId: 'st-gentle-hamstring', durationSec: 35 },
          { exerciseId: 'st-calf-gastroc', durationSec: 20 },
          { exerciseId: 'st-calf-soleus', durationSec: 20 },
          { exerciseId: 'st-plantar-release', durationSec: 30 },
        ],
      }),
      'stretch-d4': makeSeedUnit({
        id: 'stretch-d4',
        kind: 'stretch',
        items: [
          { exerciseId: 'st-doorway-pec', durationSec: 35 },
          { exerciseId: 'st-lat-hang-door', durationSec: 35 },
          { exerciseId: 'st-cross-body-rear-delt', durationSec: 30 },
          { exerciseId: 'st-child-pose', durationSec: 30 },
        ],
      }),
      'stretch-d5': makeSeedUnit({
        id: 'stretch-d5',
        kind: 'stretch',
        items: [
          { exerciseId: 'st-figure-4-glute', durationSec: 40 },
          { exerciseId: 'st-gentle-hamstring', durationSec: 40 },
          { exerciseId: 'st-half-kneeling-hip-flexor', durationSec: 20 },
          { exerciseId: 'st-standing-quad', durationSec: 20 },
          { exerciseId: 'st-calf-gastroc', durationSec: 20 },
          { exerciseId: 'st-calf-soleus', durationSec: 20 },
          { exerciseId: 'st-plantar-release', durationSec: 30 },
          { exerciseId: 'st-overhead-triceps', durationSec: 15 },
          { exerciseId: 'st-wall-bicep-forearm', durationSec: 15 },
        ],
      }),
      'acute-driving': makeSeedUnit({
        id: 'acute-driving',
        kind: 'acute',
        items: [
          { exerciseId: 'acute-mckenzie-extension', sets: 1, reps: 10 },
          { exerciseId: 'acute-hip-flexor-stretch', durationSec: 30 },
          { exerciseId: 'acute-standing-cat-cow', sets: 1, reps: 10 },
          { exerciseId: 'acute-standing-figure-4', durationSec: 30 },
          { exerciseId: 'acute-supported-traction-breathing', durationSec: 60 },
        ],
      }),
    },
    rehabModules: {
      'right-ankle': makeSeedUnit({
        id: 'right-ankle',
        name: '脚踝稳定与耐力康复',
        sided: true,
        schedule: { type: 'daily' },
        minimalItems: [
          { id: 'min-short-foot', exerciseId: 'rehab-short-foot', sets: 2, reps: 8, side: 'affected' },
          { id: 'min-sls', exerciseId: 'rehab-sls-eyes-open', sets: 2, durationSec: 20, side: 'affected' },
        ],
        stages: [
          {
            stage: 1,
            title: '阶段 1 · 基础激活与本体感觉',
            summary: '重建足底足弓支撑、唤醒腓骨肌外翻控制、恢复基础静态平衡',
            items: [
              { id: 's1-short-foot', exerciseId: 'rehab-short-foot', sets: 3, reps: 10, side: 'affected', bandCondition: 'always' },
              { id: 's1-ankle-circles', exerciseId: 'rehab-ankle-circles', sets: 2, reps: 10, side: 'affected', bandCondition: 'always' },
              { id: 's1-wall-eversion', exerciseId: 'rehab-wall-eversion', sets: 3, reps: 8, side: 'affected', bandCondition: 'without-band' },
              { id: 's1-band-eversion', exerciseId: 'rehab-band-eversion', sets: 3, reps: 15, side: 'affected', bandCondition: 'with-band' },
              { id: 's1-band-inversion', exerciseId: 'rehab-band-inversion', sets: 3, reps: 15, side: 'affected', bandCondition: 'with-band' },
              { id: 's1-slow-calf-raise-straight', exerciseId: 'rehab-slow-calf-raise-straight', sets: 2, reps: 12, side: 'both', bandCondition: 'always' },
              { id: 's1-slow-calf-raise-bent', exerciseId: 'rehab-slow-calf-raise-bent', sets: 2, reps: 12, side: 'both', bandCondition: 'always' },
              { id: 's1-sls-affected', exerciseId: 'rehab-sls-eyes-open', sets: 3, durationSec: 30, side: 'affected', bandCondition: 'always' },
              { id: 's1-sls-other', exerciseId: 'rehab-sls-eyes-open', sets: 2, durationSec: 30, side: 'other', bandCondition: 'always' },
            ],
            protectiveItems: ['s1-short-foot', 's1-wall-eversion', 's1-ankle-circles'],
            criteria: [
              { id: 'sls-30s-steady', label: '患侧睁眼单脚站 30s 无明显晃动？', type: 'boolean' },
            ],
            upgradeRule: {
              windowDays: 7,
              requiredPassDays: 5,
              minCheckInDays: 3,
              maxPainNextDay: 2,
            },
          },
          {
            stage: 2,
            title: '阶段 2 · 离心耐力与动态稳定',
            summary: '强化比目鱼肌与跟腱离心耐力、拉高步行痛阈、建立多方向动态稳定',
            items: [
              { id: 's2-toe-piano', exerciseId: 'rehab-toe-piano', sets: 3, reps: 10, side: 'affected', bandCondition: 'always' },
              { id: 's2-eccentric-straight-raise', exerciseId: 'rehab-eccentric-straight-raise', sets: 2, reps: 10, side: 'affected', bandCondition: 'always' },
              { id: 's2-eccentric-bent-raise', exerciseId: 'rehab-eccentric-bent-raise', sets: 2, reps: 10, side: 'affected', bandCondition: 'always' },
              { id: 's2-band-eversion', exerciseId: 'rehab-band-eversion', sets: 3, reps: 15, side: 'affected', bandCondition: 'with-band' },
              { id: 's2-sebt', exerciseId: 'rehab-sebt-reach', sets: 3, reps: 15, side: 'affected', bandCondition: 'always' },
              { id: 's2-sls-headturn', exerciseId: 'rehab-sls-headturn', sets: 2, durationSec: 25, side: 'affected', bandCondition: 'always' },
              { id: 's2-sls-eyes-closed', exerciseId: 'rehab-sls-eyes-closed', sets: 2, durationSec: 20, side: 'affected', bandCondition: 'always' },
              { id: 's2-heel-walk', exerciseId: 'rehab-heel-walk', sets: 2, reps: 20, side: 'both', bandCondition: 'always' },
              { id: 's2-toe-walk', exerciseId: 'rehab-toe-walk', sets: 2, reps: 20, side: 'both', bandCondition: 'always' },
            ],
            protectiveItems: ['s2-toe-piano'],
            criteria: [
              { id: 'single-heel-raise', label: '患侧无痛单脚提踵次数', type: 'number', threshold: 20 },
              { id: 'sls-closed-sec', label: '患侧闭眼单脚站秒数', type: 'number', threshold: 20 },
            ],
            upgradeRule: {
              windowDays: 7,
              requiredPassDays: 3,
              minCheckInDays: 2,
              maxPainNextDay: 2,
            },
          },
          {
            stage: 3,
            title: '阶段 3 · 不稳定平面与步行迁移',
            summary: '模拟不平路面抗扭转反射、提升长时间步行耐力上限',
            items: [
              { id: 's3-towel-sls', exerciseId: 'rehab-towel-sls', sets: 3, durationSec: 35, side: 'affected', bandCondition: 'always' },
              { id: 's3-weighted-raise', exerciseId: 'rehab-weighted-bent-raise', sets: 3, reps: 15, side: 'affected', bandCondition: 'always' },
              { id: 's3-hop-stick', exerciseId: 'rehab-hop-and-stick', sets: 3, reps: 6, side: 'affected', bandCondition: 'always' },
              { id: 's3-sock-raise', exerciseId: 'rehab-sock-calf-raise', sets: 3, reps: 12, side: 'both', bandCondition: 'always' },
            ],
            protectiveItems: ['s3-sock-raise'],
            criteria: [],
          },
        ],
      }),
      'core-back': makeSeedUnit({
        id: 'core-back',
        name: '核心与臀肌护腰强化',
        sided: false,
        schedule: { type: 'weekly', target: 3 },
        quickItems: [
          { id: 'core-q-side-plank', exerciseId: 'core-side-plank', sets: 3, durationSec: 25, side: 'both' },
          { id: 'core-q-glute-bridge', exerciseId: 'core-glute-bridge', sets: 3, reps: 15, side: 'both' },
        ],
        stages: [
          {
            stage: 1,
            title: '日常核心与臀肌稳定',
            summary: '强化深层抗旋与臀大肌激活，缓解久坐/长途开车腰部不适',
            items: [
              { id: 'core-bird-dog', exerciseId: 'bird-dog', sets: 3, reps: 14, side: 'both' },
              { id: 'core-cross-crunch', exerciseId: 'dead-bug-cross-crunch', sets: 3, reps: 14, side: 'both' },
              { id: 'core-side-plank', exerciseId: 'core-side-plank', sets: 3, durationSec: 25, side: 'both' },
              { id: 'core-glute-bridge', exerciseId: 'core-glute-bridge', sets: 3, reps: 15, side: 'both' },
            ],
            criteria: [],
          },
        ],
      }),
    },
    tierRules: makeSeedUnit({
      tempo: {
        1: '2-0-1',
        2: '3-1-1',
        3: '4-2-1',
        4: '2-0-1',
      },
      restCapSec: {
        2: 75,
        3: 60,
        4: 75,
      },
      passRate: 0.9,
    }),
    customExercises: {},
  };
}

export const DEFAULT_DUMBBELL_STEPS_KG: readonly number[] = [
  7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11,
];

export function createDefaultState(): StateFile {
  const res = (weightKg?: number) =>
    makeSeedUnit({
      ...(weightKg !== undefined ? { weightKg } : {}),
      tier: 1 as const,
      repBonus: 0,
    });

  return {
    schemaVersion: 4,
    // 公开默认模板中 profile 保持空白，绝不硬编码个人体征
    profile: makeSeedUnit({}),
    equipment: makeSeedUnit({
      dumbbellStepsKg: [...DEFAULT_DUMBBELL_STEPS_KG],
      hasPullupBar: true,
      hasPushupBars: true,
      hasResistanceBand: true,
    }),
    exerciseResistance: {
      'decline-deficit-pushup': res(),
      'archer-pushup': res(),
      'kneeling-db-ohp': res(11),
      'db-lateral-raise': res(7.5),
      'overhead-db-triceps': res(11),
      'weighted-pullup': res(7.5),
      'one-arm-supported-row': res(11),
      chinup: res(),
      'bent-over-rear-delt-fly': res(7.5),
      'db-hammer-curl': res(11),
      'bulgarian-split-squat': res(11),
      'b-stance-rdl': res(11),
      'heel-elevated-db-squat': res(11),
      'bird-dog': res(),
      'dead-bug-cross-crunch': res(),
      'bar-deficit-pushup': res(),
      'floor-db-fly': res(11),
      'pullup-bw': res(),
      'db-reverse-lunge': res(11),
      'db-single-leg-glute-bridge': res(11),
      'db-bicep-curl': res(11),
      'floor-db-skullcrusher': res(7.5),
    },
    rehabStates: {
      'right-ankle': makeSeedUnit({
        enabled: true,
        stage: 1,
        useResistanceBand: true,
        affectedSide: 'right' as const,
      }),
      'core-back': makeSeedUnit({
        enabled: true,
        stage: 1,
        useResistanceBand: false,
      }),
    },
    syncedPrefs: makeSeedUnit({
      metronomeDefault: false,
      weekStartsOn: 1 as const,
    }),
    exerciseVideos: {},
  };
}
