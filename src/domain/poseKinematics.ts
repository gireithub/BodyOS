import type { FullbodyBase, Joint, PoseDef } from '../types/models';

export const VIEWBOX_W = 260;
export const VIEWBOX_H = 160;
export const GROUND_Y = 142;

export interface Point2D {
  x: number;
  y: number;
}

export interface FullbodySkeleton {
  hip: Point2D;
  shoulder: Point2D;
  head: Point2D;
  elbowL: Point2D;
  handL: Point2D;
  elbowR: Point2D;
  handR: Point2D;
  kneeL: Point2D;
  ankleL: Point2D;
  footL: Point2D;
  kneeR: Point2D;
  ankleR: Point2D;
  footR: Point2D;
  trunkAngleRad: number;
  facing: 'right' | 'left';
}

interface BaseDefaults {
  hipX: number;
  hipY: number;
  trunk: number;
  shoulderL: number;
  elbowL: number;
  shoulderR: number;
  elbowR: number;
  hipL: number;
  kneeL: number;
  ankleL: number;
  hipR: number;
  kneeR: number;
  ankleR: number;
}

const BASE_DEFAULTS: Record<FullbodyBase, BaseDefaults> = {
  standing: {
    hipX: 130,
    hipY: 88,
    trunk: -90,
    shoulderL: 82,
    elbowL: 88,
    shoulderR: 98,
    elbowR: 92,
    hipL: 84,
    kneeL: 88,
    ankleL: 0,
    hipR: 96,
    kneeR: 92,
    ankleR: 0,
  },
  supine: {
    hipX: 132,
    hipY: 132,
    trunk: 180,
    shoulderL: 0,
    elbowL: 0,
    shoulderR: 0,
    elbowR: 0,
    hipL: -30,
    kneeL: 65,
    ankleL: 0,
    hipR: -25,
    kneeR: 60,
    ankleR: 0,
  },
  prone: {
    hipX: 132,
    hipY: 128,
    trunk: 180,
    shoulderL: 165,
    elbowL: 180,
    shoulderR: 165,
    elbowR: 180,
    hipL: 5,
    kneeL: 5,
    ankleL: 90,
    hipR: 5,
    kneeR: 5,
    ankleR: 90,
  },
  quadruped: {
    hipX: 104,
    hipY: 96,
    trunk: 0,
    shoulderL: 90,
    elbowL: 90,
    shoulderR: 90,
    elbowR: 90,
    hipL: 90,
    kneeL: 180,
    ankleL: 180,
    hipR: 90,
    kneeR: 180,
    ankleR: 180,
  },
  kneeling: {
    hipX: 130,
    hipY: 108,
    trunk: -90,
    shoulderL: 82,
    elbowL: 88,
    shoulderR: 98,
    elbowR: 92,
    hipL: 90,
    kneeL: 180,
    ankleL: 180,
    hipR: 90,
    kneeR: 180,
    ankleR: 180,
  },
  'half-kneeling': {
    hipX: 122,
    hipY: 108,
    trunk: -90,
    shoulderL: 82,
    elbowL: 88,
    shoulderR: 98,
    elbowR: 92,
    hipL: 10,
    kneeL: 90,
    ankleL: 0,
    hipR: 95,
    kneeR: 175,
    ankleR: 175,
  },
  seated: {
    hipX: 112,
    hipY: 126,
    trunk: -92,
    shoulderL: 65,
    elbowL: 50,
    shoulderR: 75,
    elbowR: 60,
    hipL: 15,
    kneeL: 78,
    ankleL: 0,
    hipR: 25,
    kneeR: 85,
    ankleR: 0,
  },
  hanging: {
    hipX: 130,
    hipY: 94,
    trunk: -90,
    shoulderL: -102,
    elbowL: -90,
    shoulderR: -78,
    elbowR: -90,
    hipL: 92,
    kneeL: 95,
    ankleL: 10,
    hipR: 88,
    kneeR: 95,
    ankleR: 10,
  },
  pushup: {
    hipX: 118,
    hipY: 104,
    trunk: -12,
    shoulderL: 90,
    elbowL: 90,
    shoulderR: 90,
    elbowR: 90,
    hipL: 162,
    kneeL: 162,
    ankleL: 85,
    hipR: 162,
    kneeR: 162,
    ankleR: 85,
  },
  'side-lying': {
    hipX: 122,
    hipY: 126,
    trunk: 180,
    shoulderL: 15,
    elbowL: 10,
    shoulderR: 10,
    elbowR: 10,
    hipL: 35,
    kneeL: 125,
    ankleL: 125,
    hipR: 35,
    kneeR: 125,
    ankleR: 125,
  },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function project(origin: Point2D, angleDeg: number, length: number): Point2D {
  const rad = degToRad(angleDeg);
  return {
    x: origin.x + Math.cos(rad) * length,
    y: origin.y + Math.sin(rad) * length,
  };
}

/**
 * 纯函数：根据 fullbody 姿态定义和进度 t ∈ [0, 1] 计算全部关节点坐标。
 */
export function computeFullbodySkeleton(
  def: Extract<PoseDef, { mode: 'fullbody' }>,
  t: number,
): FullbodySkeleton {
  const base: FullbodyBase = def.base ?? 'standing';
  const defaults = BASE_DEFAULTS[base];
  const facing: 'right' | 'left' = def.facing ?? 'right';

  const val = (j: Joint, fallback: number): number => {
    const s = def.start[j] ?? fallback;
    const e = def.end[j] ?? s;
    if (def.mid) {
      const m = def.mid[j] ?? lerp(s, e, 0.5);
      if (t <= 0.5) {
        return lerp(s, m, t * 2);
      }
      return lerp(m, e, (t - 0.5) * 2);
    }
    return lerp(s, e, t);
  };

  const hip: Point2D = {
    x: val('hipX', defaults.hipX),
    y: val('hipY', defaults.hipY),
  };

  const trunkDeg = val('trunk', defaults.trunk);
  const trunkAngleRad = degToRad(trunkDeg);
  const shoulder = project(hip, trunkDeg, 36);

  const headOffset = val('head', 0);
  const head = project(shoulder, trunkDeg + headOffset, 13);

  // 正面视图肩宽 / 髋宽微偏，让左右肢体不重叠成一条线
  const shoulderOffset = def.view === 'front' ? 9 : 0;
  const hipOffset = def.view === 'front' ? 6 : 0;

  const shOriginL: Point2D = { x: shoulder.x - shoulderOffset, y: shoulder.y };
  const shOriginR: Point2D = { x: shoulder.x + shoulderOffset, y: shoulder.y };
  const hipOriginL: Point2D = { x: hip.x - hipOffset, y: hip.y };
  const hipOriginR: Point2D = { x: hip.x + hipOffset, y: hip.y };

  const shLAng = val('shoulderL', defaults.shoulderL);
  const elLAng = val('elbowL', defaults.elbowL);
  const elbowL = project(shOriginL, shLAng, 21);
  const handL = project(elbowL, elLAng, 19);

  const shRAng = val('shoulderR', defaults.shoulderR);
  const elRAng = val('elbowR', defaults.elbowR);
  const elbowR = project(shOriginR, shRAng, 21);
  const handR = project(elbowR, elRAng, 19);

  const hipLAng = val('hipL', defaults.hipL);
  const kneeLAng = val('kneeL', defaults.kneeL);
  const ankleLAng = val('ankleL', facing === 'left' ? 180 - defaults.ankleL : defaults.ankleL);
  const kneeL = project(hipOriginL, hipLAng, 26);
  const ankleL = project(kneeL, kneeLAng, 25);
  const footL = project(ankleL, ankleLAng, 9);

  const hipRAng = val('hipR', defaults.hipR);
  const kneeRAng = val('kneeR', defaults.kneeR);
  const ankleRAng = val('ankleR', facing === 'left' ? 180 - defaults.ankleR : defaults.ankleR);
  const kneeR = project(hipOriginR, hipRAng, 26);
  const ankleR = project(kneeR, kneeRAng, 25);
  const footR = project(ankleR, ankleRAng, 9);

  return {
    hip,
    shoulder,
    head,
    elbowL,
    handL,
    elbowR,
    handR,
    kneeL,
    ankleL,
    footL,
    kneeR,
    ankleR,
    footR,
    trunkAngleRad,
    facing,
  };
}

export function isSkeletonInBounds(skeleton: FullbodySkeleton, margin = 10): boolean {
  const pts: Point2D[] = [
    skeleton.hip,
    skeleton.shoulder,
    skeleton.head,
    skeleton.elbowL,
    skeleton.handL,
    skeleton.elbowR,
    skeleton.handR,
    skeleton.kneeL,
    skeleton.ankleL,
    skeleton.footL,
    skeleton.kneeR,
    skeleton.ankleR,
    skeleton.footR,
  ];
  return pts.every(
    (p) =>
      Number.isFinite(p.x) &&
      Number.isFinite(p.y) &&
      p.x >= -margin &&
      p.x <= VIEWBOX_W + margin &&
      p.y >= -margin &&
      p.y <= VIEWBOX_H + margin,
  );
}
