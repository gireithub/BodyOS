import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Columns2, Maximize2, Pause, Play, ZoomIn } from 'lucide-react';
import {
  computeFullbodySkeleton,
  GROUND_Y,
  VIEWBOX_H,
  VIEWBOX_W,
  type Point2D,
} from '../domain/poseKinematics';
import { evaluatePosePhase } from '../domain/poseTiming';
import type {
  BodyRegion,
  ExerciseMedia,
  FootCloseupKind,
  HeldProp,
  PoseArrow,
  PoseDef,
  PoseProp,
  TechniqueKind,
} from '../types/models';

export interface PoseFigureProps {
  pose?: PoseDef;
  media?: ExerciseMedia;
  targetTags?: string[];
  size?: 'thumb' | 'compact' | 'full';
  compact?: boolean;
  tempo?: string;
  tempoStart?: 'eccentric' | 'concentric';
  technique?: TechniqueKind;
  holdSecPerRep?: number;
  interactive?: boolean;
  onExpand?: () => void;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}

function useAnimationClock(running: boolean): number {
  const [elapsedMs, setElapsedMs] = useState(0);
  const accRef = useRef(0);
  const lastRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      lastRef.current = null;
      return;
    }

    let raf = 0;
    const tick = (now: number) => {
      if (document.visibilityState === 'hidden') {
        lastRef.current = null;
      } else {
        if (lastRef.current !== null) {
          accRef.current += Math.min(100, now - lastRef.current);
          setElapsedMs(accRef.current);
        }
        lastRef.current = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  return elapsedMs;
}

function DumbbellGlyph({ cx, cy, angle = 0 }: { cx: number; cy: number; angle?: number }) {
  return (
    <g transform={`translate(${cx}, ${cy}) rotate(${angle})`}>
      <line
        x1="-9"
        y1="0"
        x2="9"
        y2="0"
        stroke="var(--text-secondary)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <rect
        x="-11.5"
        y="-4.5"
        width="4.5"
        height="9"
        rx="1.2"
        fill="var(--text-primary)"
        stroke="var(--bg-page)"
        strokeWidth="0.8"
      />
      <rect
        x="7"
        y="-4.5"
        width="4.5"
        height="9"
        rx="1.2"
        fill="var(--text-primary)"
        stroke="var(--bg-page)"
        strokeWidth="0.8"
      />
    </g>
  );
}

function MotionArrow({ arrow, markerId }: { arrow: PoseArrow; markerId: string }) {
  const [x1, y1] = arrow.from;
  const [x2, y2] = arrow.to;
  const d = arrow.curve
    ? `M ${x1} ${y1} Q ${arrow.curve[0]} ${arrow.curve[1]} ${x2} ${y2}`
    : `M ${x1} ${y1} L ${x2} ${y2}`;

  return (
    <path
      d={d}
      fill="none"
      stroke="var(--accent)"
      strokeWidth="2"
      strokeDasharray="4 3"
      strokeLinecap="round"
      opacity="0.82"
      markerEnd={`url(#${markerId}-end)`}
      markerStart={arrow.bidir ? `url(#${markerId}-start)` : undefined}
    />
  );
}

function midpoint(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function FootCloseupSvg({
  closeupKind,
  highlight,
  t,
  markerId,
}: {
  closeupKind: FootCloseupKind;
  highlight: Extract<PoseDef, { mode: 'foot-closeup' }>['highlight'];
  t: number;
  markerId: string;
}) {
  const has = (h: (typeof highlight)[number]) => highlight.includes(h);

  // 1. 夹卷袜提踵（双踝后视图）
  if (closeupKind === 'sock-raise') {
    const lift = lerp(0, 26, t);
    return (
      <svg
        viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
        className="h-full w-full"
        role="img"
        aria-label="夹卷袜提踵示意图"
      >
        <line x1="20" y1="138" x2="240" y2="138" stroke="var(--border-subtle)" strokeWidth="2" />
        {/* 左右小腿与跟腱 */}
        {[92, 168].map((x, idx) => (
          <g key={x}>
            <line
              x1={x}
              y1={24 - lift * 0.45}
              x2={x}
              y2={106 - lift}
              stroke="var(--text-primary)"
              strokeWidth="12"
              strokeLinecap="round"
              opacity="0.85"
            />
            {has('achilles') && (
              <line
                x1={x}
                y1={56 - lift * 0.45}
                x2={x}
                y2={112 - lift}
                stroke="var(--accent)"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
            )}
            {/* 脚跟与前掌 */}
            <ellipse
              cx={x}
              cy={124 - lift}
              rx="14"
              ry="12"
              fill="var(--bg-card-elevated)"
              stroke="var(--text-primary)"
              strokeWidth="2.5"
            />
            {/* 前掌接触地面投影 */}
            <ellipse
              cx={x}
              cy="136"
              rx="15"
              ry="3.5"
              fill="var(--text-secondary)"
              opacity="0.3"
            />
            {/* 内踝高亮 */}
            {has('medial-ankle') && (
              <circle
                cx={idx === 0 ? x + 11 : x - 11}
                cy={104 - lift}
                r="6.5"
                fill="var(--accent)"
                opacity="0.55"
              />
            )}
          </g>
        ))}
        {/* 中间夹住的卷袜 / 软球 */}
        <ellipse
          cx="130"
          cy={106 - lift}
          rx="18"
          ry="14"
          fill="var(--accent)"
          fillOpacity="0.28"
          stroke="var(--accent)"
          strokeWidth="2.5"
        />
        <text
          x="130"
          y={110 - lift}
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="var(--accent)"
        >
          袜/球
        </text>
        {/* 垂直提踵箭头 */}
        <line
          x1="212"
          y1="126"
          x2="212"
          y2="82"
          stroke="var(--accent)"
          strokeWidth="2.2"
          strokeDasharray="4 3"
          markerEnd={`url(#${markerId}-end)`}
        />
      </svg>
    );
  }

  // 2. 弹力带抗阻外翻 / 内翻（正面视角）
  if (closeupKind === 'band-eversion' || closeupKind === 'band-inversion') {
    const isEversion = closeupKind === 'band-eversion';
    const rot = isEversion ? lerp(0, 22, t) : lerp(0, -22, t);
    const bandAnchorX = isEversion ? 36 : 224;
    const bandTargetX = isEversion ? 142 + lerp(0, 12, t) : 118 - lerp(0, 12, t);

    return (
      <svg
        viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
        className="h-full w-full"
        role="img"
        aria-label={isEversion ? '弹力带抗阻外翻示意图' : '弹力带抗阻内翻示意图'}
      >
        <line x1="20" y1="138" x2="240" y2="138" stroke="var(--border-subtle)" strokeWidth="2" />
        {/* 固定小腿 */}
        <line
          x1="130"
          y1="18"
          x2="130"
          y2="84"
          stroke="var(--text-primary)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <circle cx="130" cy="84" r="6" fill="var(--bg-card)" stroke="var(--accent)" strokeWidth="2.5" />

        {/* 弹力带锚点与拉紧带 */}
        <rect
          x={bandAnchorX - 6}
          y="96"
          width="12"
          height="24"
          rx="3"
          fill="var(--bg-card-elevated)"
          stroke="var(--border-subtle)"
          strokeWidth="2"
        />
        <line
          x1={bandAnchorX}
          y1="108"
          x2={bandTargetX}
          y2="112"
          stroke="var(--accent)"
          strokeWidth={lerp(3, 5, t)}
          strokeLinecap="round"
          opacity="0.85"
        />

        {/* 旋转前掌 */}
        <g transform={`rotate(${rot} 130 84)`}>
          <path
            d="M 114 84 L 146 84 L 152 124 Q 130 134 108 124 Z"
            fill="var(--bg-card-elevated)"
            stroke="var(--text-primary)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {has('lateral-ankle') && (
            <circle cx="147" cy="96" r="8" fill="var(--accent)" opacity="0.5" />
          )}
          {has('medial-ankle') && (
            <circle cx="113" cy="96" r="8" fill="var(--accent)" opacity="0.5" />
          )}
        </g>

        {/* 发力方向箭头 */}
        <path
          d={isEversion ? 'M 156 118 Q 180 110 192 94' : 'M 104 118 Q 80 110 68 94'}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.4"
          strokeDasharray="4 3"
          markerEnd={`url(#${markerId}-end)`}
        />
      </svg>
    );
  }

  // 3. 脚踝画圈 / 字母表
  if (closeupKind === 'ankle-circle') {
    const circleAngle = t * Math.PI * 2;
    const tipX = 130 + Math.cos(circleAngle) * 52;
    const tipY = 104 + Math.sin(circleAngle) * 22;
    return (
      <svg
        viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
        className="h-full w-full"
        role="img"
        aria-label="脚踝慢速画圈示意图"
      >
        <line x1="20" y1="142" x2="240" y2="142" stroke="var(--border-subtle)" strokeWidth="2" />
        <line
          x1="130"
          y1="16"
          x2="130"
          y2="72"
          stroke="var(--text-primary)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <circle cx="130" cy="74" r="11" fill="var(--accent)" opacity="0.3" />
        <circle cx="130" cy="74" r="5" fill="var(--accent)" />
        <ellipse
          cx="130"
          cy="104"
          rx="54"
          ry="23"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.2"
          strokeDasharray="5 4"
          opacity="0.75"
        />
        <line
          x1="130"
          y1="74"
          x2={tipX}
          y2={tipY}
          stroke="var(--text-primary)"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx={tipX} cy={tipY} r="7.5" fill="var(--accent)" />
      </svg>
    );
  }

  // 4. 台阶单脚离心提踵（前掌踩台阶，脚跟低于水平面）
  if (closeupKind === 'eccentric-step') {
    // t=0 最高点 (+22)，t=1 离心落底 (-16 低于台阶面)
    const heelDelta = lerp(24, -14, t);
    const stepTop = 104;
    return (
      <svg
        viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
        className="h-full w-full"
        role="img"
        aria-label="台阶单脚离心提踵示意图"
      >
        <line x1="20" y1="142" x2="240" y2="142" stroke="var(--border-subtle)" strokeWidth="2" />
        {/* 台阶砖块 */}
        <rect
          x="126"
          y={stepTop}
          width="104"
          height={142 - stepTop}
          rx="4"
          fill="var(--bg-card-elevated)"
          stroke="var(--border-subtle)"
          strokeWidth="2"
        />
        <line
          x1="56"
          y1={stepTop}
          x2="126"
          y2={stepTop}
          stroke="var(--border-subtle)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* 小腿与跟腱 */}
        <line
          x1="92"
          y1={16 - heelDelta * 0.45}
          x2="96"
          y2={76 - heelDelta}
          stroke="var(--text-primary)"
          strokeWidth="11"
          strokeLinecap="round"
        />
        {has('achilles') && (
          <line
            x1="84"
            y1={36 - heelDelta * 0.45}
            x2="86"
            y2={94 - heelDelta}
            stroke="var(--accent)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        )}

        {/* 足部：前掌固定在台阶上，脚跟升降越过水平线 */}
        <path
          d={`M 76 ${98 - heelDelta} Q 76 ${108 - heelDelta} 92 ${108 - heelDelta} L 146 ${stepTop} L 182 ${stepTop} Q 190 ${stepTop - 6} 184 ${stepTop - 13} L 146 ${stepTop - 16} Q 116 ${82 - heelDelta * 0.6} 98 ${70 - heelDelta} Z`}
          fill="var(--bg-card-elevated)"
          stroke="var(--text-primary)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {has('lateral-ankle') && (
          <circle cx="96" cy={86 - heelDelta} r="7.5" fill="var(--accent)" opacity="0.5" />
        )}

        {/* 4s 慢落向下箭头 */}
        <line
          x1="54"
          y1="74"
          x2="54"
          y2="122"
          stroke="var(--accent)"
          strokeWidth="2.4"
          strokeDasharray="4 3"
          markerEnd={`url(#${markerId}-end)`}
        />
      </svg>
    );
  }

  // 5. 脚跟走 + 脚尖走（前段勾脚尖，后段踮脚尖）
  if (closeupKind === 'heel-toe-walk') {
    const isHeelPhase = t < 0.5;
    const localU = isHeelPhase ? t * 2 : (t - 0.5) * 2;
    const tiltDeg = isHeelPhase ? lerp(-8, -24, localU) : lerp(8, 28, localU);
    const pivotX = isHeelPhase ? 96 : 162;
    const pivotY = 128;

    return (
      <svg
        viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
        className="h-full w-full"
        role="img"
        aria-label="脚跟走与脚尖走示意图"
      >
        <line x1="20" y1="132" x2="240" y2="132" stroke="var(--border-subtle)" strokeWidth="2" />
        <g transform={`rotate(${tiltDeg} ${pivotX} ${pivotY})`}>
          <line
            x1="96"
            y1="26"
            x2="98"
            y2="92"
            stroke="var(--text-primary)"
            strokeWidth="11"
            strokeLinecap="round"
          />
          {/* 前小腿 / 小腿后侧交替高亮 */}
          {isHeelPhase ? (
            <line
              x1="106"
              y1="44"
              x2="108"
              y2="96"
              stroke="var(--accent)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          ) : (
            <line
              x1="88"
              y1="44"
              x2="90"
              y2="104"
              stroke="var(--accent)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          )}
          <path
            d="M 80 120 Q 80 130 96 130 L 164 130 L 188 128 Q 196 122 190 114 L 158 108 Q 124 96 102 86 L 84 94 Z"
            fill="var(--bg-card-elevated)"
            stroke="var(--text-primary)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </g>
        <line
          x1="168"
          y1="54"
          x2="216"
          y2="54"
          stroke="var(--accent)"
          strokeWidth="2.2"
          strokeDasharray="4 3"
          markerEnd={`url(#${markerId}-end)`}
        />
      </svg>
    );
  }

  // 6. 脚趾钢琴（大趾与四趾交替抬起）
  if (closeupKind === 'toe-piano') {
    const bigToeUp = t < 0.5 ? Math.sin(t * 2 * Math.PI) * 14 : 0;
    const fourToesUp = t >= 0.5 ? Math.sin((t - 0.5) * 2 * Math.PI) * 12 : 0;
    return (
      <svg
        viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
        className="h-full w-full"
        role="img"
        aria-label="脚趾钢琴交替抬起示意图"
      >
        <line x1="20" y1="132" x2="240" y2="132" stroke="var(--border-subtle)" strokeWidth="2" />
        <line x1="72" y1="24" x2="76" y2="88" stroke="var(--text-primary)" strokeWidth="11" strokeLinecap="round" />
        {/* 其余四趾（后层） */}
        <path
          d={`M 164 128 L 198 ${126 - fourToesUp} Q 205 ${121 - fourToesUp} 199 ${116 - fourToesUp} L 164 114 Z`}
          fill={fourToesUp > 2 ? 'var(--accent)' : 'var(--bg-card-elevated)'}
          fillOpacity={fourToesUp > 2 ? 0.45 : 1}
          stroke="var(--text-primary)"
          strokeWidth="2"
        />
        {/* 足部主体（带稳固足弓） */}
        <path
          d="M 56 120 Q 56 130 74 130 Q 116 116 164 130 L 168 106 Q 124 94 86 80 L 62 90 Z"
          fill="var(--bg-card-elevated)"
          stroke="var(--text-primary)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* 大脚趾（前层独立抬起） */}
        <path
          d={`M 160 129 L 194 ${128 - bigToeUp} Q 204 ${122 - bigToeUp} 198 ${114 - bigToeUp} L 162 110 Z`}
          fill={bigToeUp > 2 ? 'var(--accent)' : 'var(--bg-card-elevated)'}
          fillOpacity={bigToeUp > 2 ? 0.65 : 1}
          stroke="var(--text-primary)"
          strokeWidth="2.5"
        />
        {has('arch') && (
          <path
            d="M 86 126 Q 120 112 154 126"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="4"
            strokeLinecap="round"
          />
        )}
      </svg>
    );
  }

  // 7. 通用侧面足部（short-foot / wall-eversion / heel-raise / plantar-release）
  const archLift = closeupKind === 'short-foot' ? lerp(2, 18, t) : 5;
  const heelLift = closeupKind === 'heel-raise' ? lerp(0, 30, t) : 0;
  const pushX = closeupKind === 'wall-eversion' ? lerp(0, 6, t) : 0;
  const rollX = closeupKind === 'plantar-release' ? lerp(88, 162, t) : 124;

  return (
    <svg
      viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
      className="h-full w-full"
      role="img"
      aria-label="足踝动作示意图"
    >
      <line x1="20" y1="132" x2="240" y2="132" stroke="var(--border-subtle)" strokeWidth="2" />

      {closeupKind === 'wall-eversion' && (
        <g>
          <rect
            x="208"
            y="18"
            width="14"
            height="114"
            rx="3"
            fill="var(--bg-card-elevated)"
            stroke="var(--border-subtle)"
            strokeWidth="2"
          />
          <line
            x1={174 + pushX}
            y1="96"
            x2="202"
            y2="96"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinecap="round"
            markerEnd={`url(#${markerId}-end)`}
          />
        </g>
      )}

      <g transform={`translate(${pushX * 0.4}, 0)`}>
        <line
          x1="74"
          y1={20 - heelLift * 0.45}
          x2="78"
          y2={88 - heelLift}
          stroke={has('achilles') ? 'var(--accent)' : 'var(--text-primary)'}
          strokeWidth="11"
          strokeLinecap="round"
        />
        {has('achilles') && (
          <line
            x1="66"
            y1={42 - heelLift * 0.45}
            x2="68"
            y2={104 - heelLift}
            stroke="var(--accent)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        )}

        {/* 足部解剖轮廓 */}
        <path
          d={`M 62 ${118 - heelLift} Q 62 ${130 - heelLift} 78 ${130 - heelLift} Q 120 ${130 - archLift - heelLift * 0.5} 166 130 L 198 130 Q 208 124 202 115 L 166 108 Q 128 ${94 - heelLift * 0.6} 90 ${80 - heelLift} L 68 ${88 - heelLift} Z`}
          fill="var(--bg-card-elevated)"
          stroke="var(--text-primary)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {has('arch') && (
          <path
            d={`M 88 ${128 - heelLift * 0.7} Q 124 ${124 - archLift} 160 128`}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        )}

        {closeupKind === 'short-foot' && (
          <line
            x1="124"
            y1="124"
            x2="124"
            y2="104"
            stroke="var(--accent)"
            strokeWidth="2.2"
            markerEnd={`url(#${markerId}-end)`}
          />
        )}

        {has('plantar') && (
          <line
            x1="82"
            y1="130"
            x2="170"
            y2="130"
            stroke="var(--accent)"
            strokeWidth="3.5"
            strokeDasharray="4 3"
          />
        )}

        {closeupKind === 'plantar-release' && (
          <circle cx={rollX} cy="126" r="8.5" fill="var(--accent)" opacity="0.88" />
        )}

        {(has('lateral-ankle') || has('medial-ankle')) && (
          <circle cx="80" cy={94 - heelLift} r="9" fill="var(--accent)" opacity="0.48" />
        )}
      </g>
    </svg>
  );
}

function FullbodySvg({
  def,
  t,
  markerId,
}: {
  def: Extract<PoseDef, { mode: 'fullbody' }>;
  t: number;
  markerId: string;
}) {
  const sk = computeFullbodySkeleton(def, t);
  const hasRegion = (r: BodyRegion) => def.highlight.includes(r);
  const props: PoseProp[] = def.props ?? [];
  const heldProps: HeldProp[] = def.heldProps ?? [];
  const arrows: PoseArrow[] = def.arrows ?? [];

  const strokeFor = (regions: BodyRegion[]) =>
    regions.some(hasRegion) ? 'var(--accent)' : 'var(--text-primary)';

  const base = def.base ?? 'standing';
  const chairOnRight = base === 'supine';
  const chairX = chairOnRight ? 176 : 46;

  // 头部朝向小指示点（侧面时明显区分朝向）
  const faceDirX = def.view === 'side' ? (sk.facing === 'left' ? -5.5 : 5.5) : 0;

  // 躯干中点（用于胸/背/核心光晕）
  const torsoMid = midpoint(sk.hip, sk.shoulder);
  const chestPos = midpoint(torsoMid, sk.shoulder);
  const lowerBackPos = midpoint(sk.hip, torsoMid);

  return (
    <svg
      viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
      className="h-full w-full"
      role="img"
      aria-label="全身动作示意图"
    >
      <defs>
        <marker
          id={`${markerId}-end`}
          viewBox="0 0 10 10"
          refX="7"
          refY="5"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--accent)" />
        </marker>
        <marker
          id={`${markerId}-start`}
          viewBox="0 0 10 10"
          refX="3"
          refY="5"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto"
        >
          <path d="M 9 1.5 L 1.5 5 L 9 8.5 z" fill="var(--accent)" />
        </marker>
      </defs>

      {/* 地面线 */}
      <line x1="16" y1={GROUND_Y} x2="244" y2={GROUND_Y} stroke="var(--border-subtle)" strokeWidth="2" />

      {/* 环境道具层 */}
      {props.includes('mat') && (
        <rect
          x="42"
          y={GROUND_Y - 2}
          width="176"
          height="4.5"
          rx="2"
          fill="var(--accent)"
          opacity="0.22"
        />
      )}
      {props.includes('wall') && (
        <rect
          x="216"
          y="16"
          width="12"
          height={GROUND_Y - 16}
          rx="2.5"
          fill="var(--bg-card-elevated)"
          stroke="var(--border-subtle)"
          strokeWidth="1.5"
        />
      )}
      {props.includes('wall-left') && (
        <rect
          x="32"
          y="16"
          width="12"
          height={GROUND_Y - 16}
          rx="2.5"
          fill="var(--bg-card-elevated)"
          stroke="var(--border-subtle)"
          strokeWidth="1.5"
        />
      )}
      {props.includes('doorframe') && (
        <g stroke="var(--border-subtle)" strokeWidth="3.5" strokeLinecap="round">
          <line x1="198" y1="18" x2="198" y2={GROUND_Y} />
          <line x1="198" y1="18" x2="236" y2="18" />
        </g>
      )}
      {props.includes('bar') && (
        <g>
          <line x1="66" y1="22" x2="194" y2="22" stroke="var(--text-secondary)" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="74" y1="10" x2="74" y2="22" stroke="var(--border-subtle)" strokeWidth="2.5" />
          <line x1="186" y1="10" x2="186" y2="22" stroke="var(--border-subtle)" strokeWidth="2.5" />
        </g>
      )}
      {props.includes('chair') && (
        <g>
          <rect
            x={chairX}
            y="104"
            width="42"
            height="6"
            rx="2"
            fill="var(--bg-card-elevated)"
            stroke="var(--border-subtle)"
            strokeWidth="1.8"
          />
          <line x1={chairX + 6} y1="110" x2={chairX + 6} y2={GROUND_Y} stroke="var(--border-subtle)" strokeWidth="2.5" />
          <line x1={chairX + 36} y1="110" x2={chairX + 36} y2={GROUND_Y} stroke="var(--border-subtle)" strokeWidth="2.5" />
        </g>
      )}
      {props.includes('step') && (
        <rect
          x="114"
          y={GROUND_Y - 12}
          width="48"
          height="12"
          rx="2.5"
          fill="var(--bg-card-elevated)"
          stroke="var(--border-subtle)"
          strokeWidth="1.8"
        />
      )}
      {props.includes('towel') && (
        <g>
          <rect
            x="108"
            y={GROUND_Y - 8}
            width="44"
            height="8"
            rx="3.5"
            fill="var(--accent)"
            fillOpacity="0.28"
            stroke="var(--accent)"
            strokeWidth="1.5"
          />
        </g>
      )}
      {props.includes('pushup-bars') && (
        <g stroke="var(--text-secondary)" strokeWidth="2.6" strokeLinecap="round" fill="none">
          <path d={`M 148 ${GROUND_Y} L 148 ${GROUND_Y - 11} L 172 ${GROUND_Y - 11} L 172 ${GROUND_Y}`} />
          <line x1="152" y1={GROUND_Y - 11} x2="168" y2={GROUND_Y - 11} stroke="var(--accent)" strokeWidth="3.5" />
        </g>
      )}

      {/* 远侧肢体（左肢，低透明度区分层次） */}
      <g opacity="0.48" strokeLinecap="round" strokeLinejoin="round">
        <line
          x1={sk.shoulder.x - (def.view === 'front' ? 9 : 0)}
          y1={sk.shoulder.y}
          x2={sk.elbowL.x}
          y2={sk.elbowL.y}
          stroke={strokeFor(['arms', 'shoulders'])}
          strokeWidth="6.5"
        />
        <line
          x1={sk.elbowL.x}
          y1={sk.elbowL.y}
          x2={sk.handL.x}
          y2={sk.handL.y}
          stroke={strokeFor(['arms'])}
          strokeWidth="5.2"
        />
        <line
          x1={sk.hip.x - (def.view === 'front' ? 6 : 0)}
          y1={sk.hip.y}
          x2={sk.kneeL.x}
          y2={sk.kneeL.y}
          stroke={strokeFor(['quads', 'hamstrings', 'glutes', 'hips'])}
          strokeWidth="8"
        />
        <line
          x1={sk.kneeL.x}
          y1={sk.kneeL.y}
          x2={sk.ankleL.x}
          y2={sk.ankleL.y}
          stroke={strokeFor(['calves', 'ankle'])}
          strokeWidth="6.2"
        />
        <line
          x1={sk.ankleL.x}
          y1={sk.ankleL.y}
          x2={sk.footL.x}
          y2={sk.footL.y}
          stroke="var(--text-primary)"
          strokeWidth="5"
        />
      </g>

      {/* 目标肌群柔和光晕 */}
      {hasRegion('chest') && <circle cx={chestPos.x} cy={chestPos.y} r="11" fill="var(--accent)" opacity="0.26" />}
      {hasRegion('back') && <circle cx={torsoMid.x} cy={torsoMid.y} r="12" fill="var(--accent)" opacity="0.24" />}
      {hasRegion('core') && <circle cx={lowerBackPos.x} cy={lowerBackPos.y} r="11" fill="var(--accent)" opacity="0.26" />}
      {hasRegion('lower-back') && <circle cx={lowerBackPos.x} cy={lowerBackPos.y} r="11" fill="var(--accent)" opacity="0.3" />}
      {(hasRegion('glutes') || hasRegion('hips')) && (
        <circle cx={sk.hip.x} cy={sk.hip.y} r="11" fill="var(--accent)" opacity="0.3" />
      )}
      {hasRegion('shoulders') && (
        <circle cx={sk.shoulder.x} cy={sk.shoulder.y} r="10" fill="var(--accent)" opacity="0.28" />
      )}

      {/* 躯干轮廓与头部 */}
      <line
        x1={sk.hip.x}
        y1={sk.hip.y}
        x2={sk.shoulder.x}
        y2={sk.shoulder.y}
        stroke={strokeFor(['chest', 'back', 'core', 'lower-back'])}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <circle
        cx={sk.head.x}
        cy={sk.head.y}
        r="9"
        fill="var(--bg-card)"
        stroke="var(--text-primary)"
        strokeWidth="2.8"
      />
      {faceDirX !== 0 && (
        <circle cx={sk.head.x + faceDirX} cy={sk.head.y - 1} r="1.6" fill="var(--text-secondary)" />
      )}

      {/* 近侧肢体（右肢） */}
      <g strokeLinecap="round" strokeLinejoin="round">
        <line
          x1={sk.shoulder.x + (def.view === 'front' ? 9 : 0)}
          y1={sk.shoulder.y}
          x2={sk.elbowR.x}
          y2={sk.elbowR.y}
          stroke={strokeFor(['arms', 'shoulders', 'chest', 'back'])}
          strokeWidth="6.8"
        />
        <line
          x1={sk.elbowR.x}
          y1={sk.elbowR.y}
          x2={sk.handR.x}
          y2={sk.handR.y}
          stroke={strokeFor(['arms'])}
          strokeWidth="5.4"
        />
        <line
          x1={sk.hip.x + (def.view === 'front' ? 6 : 0)}
          y1={sk.hip.y}
          x2={sk.kneeR.x}
          y2={sk.kneeR.y}
          stroke={strokeFor(['quads', 'hamstrings', 'glutes', 'hips'])}
          strokeWidth="8.2"
        />
        <line
          x1={sk.kneeR.x}
          y1={sk.kneeR.y}
          x2={sk.ankleR.x}
          y2={sk.ankleR.y}
          stroke={strokeFor(['calves', 'ankle'])}
          strokeWidth="6.4"
        />
        <line
          x1={sk.ankleR.x}
          y1={sk.ankleR.y}
          x2={sk.footR.x}
          y2={sk.footR.y}
          stroke="var(--text-primary)"
          strokeWidth="5.2"
        />
      </g>

      {/* 关节高光小圆点 */}
      {[sk.shoulder, sk.hip, sk.kneeR, sk.elbowR].map((pt, i) => (
        <circle key={i} cx={pt.x} cy={pt.y} r="2.2" fill="var(--bg-page)" opacity="0.7" />
      ))}

      {/* 踝部高亮 */}
      {hasRegion('ankle') && (
        <circle cx={sk.ankleR.x} cy={sk.ankleR.y} r="8" fill="var(--accent)" opacity="0.45" />
      )}

      {/* 随手 / 随足器械（哑铃） */}
      {heldProps.includes('db-pair') && (
        <>
          <DumbbellGlyph cx={sk.handL.x} cy={sk.handL.y} />
          <DumbbellGlyph cx={sk.handR.x} cy={sk.handR.y} />
        </>
      )}
      {heldProps.includes('db-right') && <DumbbellGlyph cx={sk.handR.x} cy={sk.handR.y} />}
      {heldProps.includes('db-left') && <DumbbellGlyph cx={sk.handL.x} cy={sk.handL.y} />}
      {heldProps.includes('db-overhead-both') && (
        <DumbbellGlyph cx={(sk.handL.x + sk.handR.x) / 2} cy={(sk.handL.y + sk.handR.y) / 2} angle={90} />
      )}
      {heldProps.includes('db-hip') && <DumbbellGlyph cx={sk.hip.x} cy={sk.hip.y - 6} />}
      {heldProps.includes('db-feet') && (
        <DumbbellGlyph
          cx={(sk.ankleL.x + sk.ankleR.x) / 2}
          cy={(sk.ankleL.y + sk.ankleR.y) / 2}
          angle={90}
        />
      )}

      {/* 运动轨迹箭头 */}
      {arrows.map((arrow, idx) => (
        <MotionArrow key={idx} arrow={arrow} markerId={markerId} />
      ))}
    </svg>
  );
}

export function PoseFigure({
  pose,
  media,
  targetTags = [],
  size,
  compact = false,
  tempo,
  tempoStart,
  technique,
  holdSecPerRep,
  interactive = false,
  onExpand,
}: PoseFigureProps) {
  const resolvedSize = size ?? (compact ? 'compact' : 'full');
  const isThumb = resolvedSize === 'thumb';
  const prefersReducedMotion = usePrefersReducedMotion();
  const markerId = useId().replace(/:/g, '');

  const [playing, setPlaying] = useState(!prefersReducedMotion);
  const [speed, setSpeed] = useState<0.5 | 1>(1);
  const [freezeAt, setFreezeAt] = useState<'start' | 'end' | null>(null);
  const [zoomPanel, setZoomPanel] = useState<'left' | 'right' | null>(null);
  const [imgError, setImgError] = useState(false);

  const mediaKey = media ? `${media.src}|${media.layout}` : '';

  useEffect(() => {
    setFreezeAt(null);
    setZoomPanel(null);
    setImgError(false);
    setPlaying(!prefersReducedMotion);
  }, [pose, mediaKey, prefersReducedMotion]);

  const useIllustration = Boolean(media) && !imgError;
  const hasCadence = Boolean(tempo || holdSecPerRep);
  const shouldAnimate = useIllustration
    ? !isThumb && hasCadence && playing && !prefersReducedMotion
    : Boolean(pose) && playing && freezeAt === null && !(isThumb && prefersReducedMotion);
  const elapsedMs = useAnimationClock(shouldAnimate);

  const phase = useMemo(
    () =>
      evaluatePosePhase(elapsedMs, {
        tempo,
        tempoStart,
        technique,
        holdSecPerRep,
        speed,
        freezeAt: useIllustration ? null : freezeAt,
        phaseLabels: media?.phaseLabels ?? pose?.phaseLabels,
      }),
    [
      elapsedMs,
      tempo,
      tempoStart,
      technique,
      holdSecPerRep,
      speed,
      freezeAt,
      useIllustration,
      media?.phaseLabels,
      pose?.phaseLabels,
    ],
  );

  if (!useIllustration && !pose) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-center ${
          isThumb ? 'h-14 w-20' : resolvedSize === 'compact' ? 'h-28' : 'h-40'
        }`}
      >
        <div className="flex flex-wrap justify-center gap-1">
          {targetTags.slice(0, isThumb ? 1 : 3).map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-[var(--bg-card-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const containerSizeClass = isThumb
    ? 'h-14 w-20 shrink-0'
    : useIllustration
      ? 'aspect-video w-full'
      : resolvedSize === 'compact'
        ? 'h-36 w-full'
        : 'h-52 sm:h-60 w-full';

  const baseUrl = import.meta.env.BASE_URL;
  const illustrationUrl = media ? `${baseUrl}${media.src}` : '';
  const leftLabel = media?.phaseLabels?.[0] ?? pose?.phaseLabels?.[0] ?? '起始位';
  const rightLabel = media?.phaseLabels?.[1] ?? pose?.phaseLabels?.[1] ?? '底部/顶峰位';
  const isTwoPanel = media?.layout === 'two-panel';
  const thumbFocus = media?.thumbFocus ?? (isTwoPanel ? 'right' : 'center');
  const activeSide: 'left' | 'right' = phase.t >= 0.5 ? 'right' : 'left';
  const canZoomPanels = useIllustration && isTwoPanel && interactive && !isThumb && !onExpand;

  return (
    <div className={isThumb ? 'shrink-0' : 'w-full space-y-2'}>
      <div
        onClick={onExpand}
        role={onExpand ? 'button' : undefined}
        tabIndex={onExpand ? 0 : undefined}
        onKeyDown={
          onExpand
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onExpand();
                }
              }
            : undefined
        }
        aria-label={onExpand ? '打开完整动作示范' : undefined}
        className={`relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] ${
          useIllustration ? 'bg-[#09090b]' : 'bg-[var(--bg-page)]'
        } ${isThumb ? (useIllustration ? 'p-0' : 'p-1') : useIllustration ? 'p-0' : 'p-2'} ${containerSizeClass} ${
          onExpand ? 'cursor-pointer transition-colors hover:border-[var(--accent)]/60' : ''
        }`}
      >
        {useIllustration && media ? (
          isThumb ? (
            <img
              src={illustrationUrl}
              alt="动作解剖图解"
              loading="lazy"
              onError={() => setImgError(true)}
              className={
                isTwoPanel
                  ? `h-full w-[200%] max-w-none object-cover ${
                      thumbFocus === 'left' ? 'translate-x-0' : '-translate-x-1/2'
                    }`
                  : 'h-full w-full object-cover object-center'
              }
            />
          ) : isTwoPanel && zoomPanel ? (
            <button
              type="button"
              onClick={() => setZoomPanel(null)}
              aria-label="恢复双格对比视图"
              className="relative block h-full w-full overflow-hidden text-left"
            >
              <img
                src={illustrationUrl}
                alt={zoomPanel === 'left' ? leftLabel : rightLabel}
                loading="lazy"
                onError={() => setImgError(true)}
                className={`h-full w-[200%] max-w-none object-contain transition-transform duration-200 ${
                  zoomPanel === 'right' ? '-translate-x-1/2' : 'translate-x-0'
                }`}
              />
              <span className="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-black/75 px-2 py-0.5 text-[11px] font-bold text-[var(--accent)] backdrop-blur-xs">
                {zoomPanel === 'left' ? `1. ${leftLabel}` : `2. ${rightLabel}`} · 点击恢复双格
              </span>
            </button>
          ) : (
            <>
              <img
                src={illustrationUrl}
                alt="动作解剖分步图解"
                loading="lazy"
                onError={() => setImgError(true)}
                className="h-full w-full object-contain"
              />

              {isTwoPanel && (
                <div className="absolute inset-0 grid grid-cols-2">
                  {/* 左格：起始位 */}
                  {canZoomPanels ? (
                    <button
                      type="button"
                      onClick={() => setZoomPanel('left')}
                      aria-label={`放大查看 ${leftLabel}`}
                      className={`group relative h-full w-full text-left transition-all duration-200 ${
                        hasCadence && playing && activeSide === 'left'
                          ? 'bg-[var(--accent)]/[0.04] ring-1 ring-inset ring-[var(--accent)]/60'
                          : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-zinc-100 backdrop-blur-xs">
                        1. {leftLabel}
                      </span>
                      <span className="pointer-events-none absolute top-2 left-2 hidden items-center gap-0.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] text-zinc-300 group-hover:inline-flex">
                        <ZoomIn className="h-3 w-3" />
                        细看
                      </span>
                    </button>
                  ) : (
                    <div
                      className={`relative h-full w-full transition-all duration-200 ${
                        hasCadence && playing && activeSide === 'left'
                          ? 'bg-[var(--accent)]/[0.04] ring-1 ring-inset ring-[var(--accent)]/60'
                          : ''
                      }`}
                    >
                      <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-zinc-100 backdrop-blur-xs">
                        1. {leftLabel}
                      </span>
                    </div>
                  )}

                  {/* 右格：底部/顶峰位 */}
                  {canZoomPanels ? (
                    <button
                      type="button"
                      onClick={() => setZoomPanel('right')}
                      aria-label={`放大查看 ${rightLabel}`}
                      className={`group relative h-full w-full text-left transition-all duration-200 ${
                        hasCadence && playing && activeSide === 'right'
                          ? 'bg-[var(--accent)]/[0.04] ring-1 ring-inset ring-[var(--accent)]/60'
                          : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-lime-300 backdrop-blur-xs">
                        2. {rightLabel}
                      </span>
                      <span className="pointer-events-none absolute top-2 right-2 hidden items-center gap-0.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] text-zinc-300 group-hover:inline-flex">
                        <ZoomIn className="h-3 w-3" />
                        细看
                      </span>
                    </button>
                  ) : (
                    <div
                      className={`relative h-full w-full transition-all duration-200 ${
                        hasCadence && playing && activeSide === 'right'
                          ? 'bg-[var(--accent)]/[0.04] ring-1 ring-inset ring-[var(--accent)]/60'
                          : ''
                      }`}
                    >
                      <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-lime-300 backdrop-blur-xs">
                        2. {rightLabel}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* 节奏联动：仅微细阶段条与轻胶囊，画面主体零闪烁 */}
              {hasCadence && (
                <>
                  <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-100 backdrop-blur-xs">
                    {phase.stageLabel}
                  </div>
                  <div className="pointer-events-none absolute right-0 bottom-0 left-0 h-1 bg-white/10">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-100"
                      style={{ width: `${Math.round(phase.t * 100)}%` }}
                    />
                  </div>
                </>
              )}
            </>
          )
        ) : pose?.mode === 'foot-closeup' ? (
          <FootCloseupSvg
            closeupKind={pose.closeupKind}
            highlight={pose.highlight}
            t={phase.t}
            markerId={markerId}
          />
        ) : pose ? (
          <FullbodySvg def={pose} t={phase.t} markerId={markerId} />
        ) : null}

        {/* 矢量回退模式下的实时阶段标签 */}
        {!isThumb && !useIllustration && (
          <div className="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-zinc-100 backdrop-blur-xs">
            {phase.stageLabel}
          </div>
        )}

        {/* 放大提示角标 */}
        {onExpand && (
          <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-lg bg-black/65 text-zinc-100">
            <Maximize2 className="h-3 w-3" />
          </span>
        )}
      </div>

      {/* 交互控制栏 */}
      {interactive && !isThumb && (
        useIllustration ? (
          (hasCadence || isTwoPanel) && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {hasCadence && (
                  <button
                    type="button"
                    onClick={() => setPlaying((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2.5 py-1.5 font-bold text-[var(--text-primary)]"
                  >
                    {playing ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>暂停节奏</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>节奏指示</span>
                      </>
                    )}
                  </button>
                )}

                {isTwoPanel && zoomPanel && (
                  <button
                    type="button"
                    onClick={() => setZoomPanel(null)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--accent)] bg-[var(--accent)]/15 px-2.5 py-1.5 font-bold text-[var(--accent)]"
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    <span>恢复双格</span>
                  </button>
                )}

                {isTwoPanel && !zoomPanel && !onExpand && (
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    点击左/右格可放大细看
                  </span>
                )}
              </div>

              {hasCadence && (
                <button
                  type="button"
                  onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}
                  className={`rounded-xl border px-2.5 py-1.5 font-mono font-bold ${
                    speed === 0.5
                      ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {speed === 0.5 ? '0.5× 慢放中' : '0.5× 慢放'}
                </button>
              )}
            </div>
          )
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (freezeAt !== null) {
                    setFreezeAt(null);
                    setPlaying(true);
                  } else {
                    setPlaying((v) => !v);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2.5 py-1.5 font-bold text-[var(--text-primary)]"
              >
                {playing && freezeAt === null ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>暂停</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>播放</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setFreezeAt((prev) => (prev === 'start' ? null : 'start'))}
                className={`rounded-xl border px-2.5 py-1.5 font-bold ${
                  freezeAt === 'start'
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                }`}
              >
                起始位
              </button>

              <button
                type="button"
                onClick={() => setFreezeAt((prev) => (prev === 'end' ? null : 'end'))}
                className={`rounded-xl border px-2.5 py-1.5 font-bold ${
                  freezeAt === 'end'
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                }`}
              >
                底部/顶峰位
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}
              className={`rounded-xl border px-2.5 py-1.5 font-mono font-bold ${
                speed === 0.5
                  ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
              }`}
            >
              {speed === 0.5 ? '0.5× 慢放中' : '0.5× 慢放'}
            </button>
          </div>
        )
      )}
    </div>
  );
}
