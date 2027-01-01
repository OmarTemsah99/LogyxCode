'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { B, clamp, easeOutExpo, lerp, seg, spring } from './timeline';

export interface RealGraphSceneProps {
  readonly t: number;
  readonly opacity: number;
}

interface GraphNodeDef {
  readonly id: string;
  readonly kind: 'DOCUMENT' | 'TICKET' | 'FOKERA' | 'BUBBLE';
  readonly kindLabel: string;
  readonly title: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly startAnchor: readonly [number, number];
  readonly endAnchor: readonly [number, number];
  readonly cp1: readonly [number, number];
  readonly cp2: readonly [number, number];
  readonly pulseColor: string;
}

const HUB = { x: 960, y: 540, w: 368, h: 122 };

// Every edge terminates cleanly on the outer border perimeter of HUB and each satellite card
// so zero SVG paths pass behind or conflict with card text or translucent surfaces.
const SATELLITES: readonly GraphNodeDef[] = [
  {
    id: 'rfc',
    kind: 'DOCUMENT',
    kindLabel: 'DOCUMENT · BACKLINK',
    title: 'System Architecture RFC',
    color: '#6155F5',
    x: 420,
    y: 270,
    w: 400,
    h: 102,
    startAnchor: [HUB.x - HUB.w / 2, HUB.y - 26],
    endAnchor: [420 + 200, 270 + 18],
    cp1: [705, 514],
    cp2: [690, 288],
    pulseColor: '#C7D2FE',
  },
  {
    id: 'spec',
    kind: 'DOCUMENT',
    kindLabel: 'DOCUMENT · SPEC',
    title: 'API Gateway Spec',
    color: '#3B82F6',
    x: 1500,
    y: 270,
    w: 360,
    h: 102,
    startAnchor: [HUB.x + HUB.w / 2, HUB.y - 26],
    endAnchor: [1500 - 180, 270 + 18],
    cp1: [1215, 514],
    cp2: [1230, 288],
    pulseColor: '#BFDBFE',
  },
  {
    id: 'ticket',
    kind: 'TICKET',
    kindLabel: 'KANBAN · IN REVIEW',
    title: 'ENG-142 · Redis Limiter',
    color: '#A855F7',
    x: 420,
    y: 810,
    w: 400,
    h: 102,
    startAnchor: [HUB.x - HUB.w / 2, HUB.y + 26],
    endAnchor: [420 + 200, 810 - 18],
    cp1: [705, 566],
    cp2: [690, 792],
    pulseColor: '#E9D5FF',
  },
  {
    id: 'runbook',
    kind: 'FOKERA',
    kindLabel: 'RUNBOOK · VERIFIED',
    title: 'Zero-Downtime Migration',
    color: '#10B981',
    x: 1500,
    y: 810,
    w: 410,
    h: 102,
    startAnchor: [HUB.x + HUB.w / 2, HUB.y + 26],
    endAnchor: [1500 - 205, 810 - 18],
    cp1: [1215, 566],
    cp2: [1220, 792],
    pulseColor: '#A7F3D0',
  },
];

function EntityGlyph({
  kind,
  color,
}: {
  readonly kind: GraphNodeDef['kind'];
  readonly color: string;
}): React.ReactElement {
  if (kind === 'DOCUMENT') {
    return (
      <svg width={18} height={18} viewBox="0 0 18 18" className="shrink-0">
        <circle cx={9} cy={9} r={6.5} fill={color} />
      </svg>
    );
  }
  if (kind === 'TICKET') {
    return (
      <svg width={18} height={18} viewBox="0 0 18 18" className="shrink-0">
        <rect x={2.5} y={2.5} width={13} height={13} rx={3.5} fill={color} />
      </svg>
    );
  }
  if (kind === 'FOKERA') {
    return (
      <svg width={18} height={18} viewBox="0 0 18 18" className="shrink-0">
        <polygon points="9,1.5 16.5,9 9,16.5 1.5,9" fill={color} />
      </svg>
    );
  }
  return (
    <svg width={20} height={20} viewBox="0 0 20 20" className="shrink-0">
      <polygon points="10,1.5 17.5,5.7 17.5,14.3 10,18.5 2.5,14.3 2.5,5.7" fill={color} />
    </svg>
  );
}

function edgePathD(n: GraphNodeDef): string {
  return `M ${n.startAnchor[0]} ${n.startAnchor[1]} C ${n.cp1[0]} ${n.cp1[1]}, ${n.cp2[0]} ${n.cp2[1]}, ${n.endAnchor[0]} ${n.endAnchor[1]}`;
}

export function RealGraphScene({
  t,
  opacity,
}: RealGraphSceneProps): React.ReactElement {
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const [lengths, setLengths] = useState<number[]>([300, 300, 300, 300]);

  useLayoutEffect(() => {
    setLengths(
      pathRefs.current.map((el) => (el ? el.getTotalLength() : 300)),
    );
  }, []);

  const hubScale = 1.0;
  const ringP = easeOutExpo(seg(t, B(25.0), B(26.2)));
  const ringOp = (1 - seg(t, B(25.0), B(26.2))) * 0.6;
  const pillOp = seg(t, B(28.0), B(28.8));
  const pillY = lerp(16, 0, easeOutExpo(seg(t, B(28.0), B(28.8))));

  return (
    <section
      className="absolute inset-0 bg-[#0C0C10] overflow-hidden"
      style={{
        opacity,
        visibility: opacity > 0.002 ? 'visible' : 'hidden',
        zIndex: 24,
      }}
    >
      <div
        className="absolute -inset-28"
        style={{
          backgroundImage: 'radial-gradient(rgba(97,85,245,0.22) 1.5px, transparent 1.5px)',
          backgroundSize: '36px 36px',
          transform: `translate(${(Math.sin(t * 0.4) * 12).toFixed(1)}px, ${(Math.cos(t * 0.3) * 10).toFixed(1)}px)`,
        }}
      />

      {/* Connector SVG strictly behind opaque z-10 nodes, anchored to exact border ports */}
      <svg
        width={1920}
        height={1080}
        viewBox="0 0 1920 1080"
        className="absolute inset-0 pointer-events-none"
        style={{ zIndex: 4 }}
      >
        {SATELLITES.map((n, i) => {
          const len = lengths[i] ?? 300;
          const ep = easeOutExpo(seg(t, B(25.6 + i * 0.2), B(27.3 + i * 0.2)));
          const pulseStart = B(27.4 + i * 0.14);
          const pFrac = t >= pulseStart ? ((t - pulseStart) * 0.72) % 1 : -1;
          const pathEl = pathRefs.current[i];
          const pt =
            pathEl && pFrac >= 0
              ? pathEl.getPointAtLength(len * pFrac)
              : null;

          return (
            <g key={n.id}>
              <path
                ref={(el) => {
                  pathRefs.current[i] = el;
                }}
                d={edgePathD(n)}
                stroke={n.color}
                strokeWidth={3}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={len}
                strokeDashoffset={len * (1 - ep)}
              />
              {ep > 0.04 && (
                <circle
                  cx={n.startAnchor[0]}
                  cy={n.startAnchor[1]}
                  r={4.5}
                  fill={n.color}
                />
              )}
              {ep > 0.96 && (
                <circle
                  cx={n.endAnchor[0]}
                  cy={n.endAnchor[1]}
                  r={4.5}
                  fill={n.color}
                />
              )}
              {pt && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={5.5}
                  fill={n.pulseColor}
                  opacity={Math.sin(pFrac * Math.PI) * 0.95}
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Expanding indigo shockwave ring as mention morph lands into Hub */}
      {ringOp > 0.005 && (
        <div
          className="pointer-events-none absolute rounded-2xl border-2 border-[#8B85F9]"
          style={{
            left: HUB.x,
            top: HUB.y,
            width: HUB.w,
            height: HUB.h,
            opacity: ringOp,
            transform: `translate(-50%, -50%) scale(${lerp(1.0, 1.48, ringP).toFixed(4)})`,
            zIndex: 8,
          }}
        />
      )}

      {/* Opaque Hub Card */}
      <div
        className="absolute flex items-center gap-4 rounded-2xl border-2 border-[#8B85F9] bg-[#181824] px-8 shadow-[0_0_0_10px_rgba(97,85,245,0.12),0_28px_64px_-16px_rgba(97,85,245,0.45)]"
        style={{
          left: HUB.x,
          top: HUB.y,
          width: HUB.w,
          height: HUB.h,
          transform: `translate(-50%, -50%) scale(${hubScale.toFixed(4)})`,
          zIndex: 10,
        }}
      >
        <EntityGlyph kind="BUBBLE" color="#8B85F9" />
        <div className="flex flex-col gap-1">
          <span className="font-mono text-[11px] tracking-[0.14em] text-[#9A9AAA]">
            THOUGHTS BOARD · HUB
          </span>
          <span className="font-['Space_Grotesk',sans-serif] text-[30px] font-bold tracking-tight text-[#ECECF2] whitespace-nowrap">
            Edge Gateway
          </span>
        </div>
      </div>

      {/* Opaque Satellite Nodes */}
      {SATELLITES.map((n, i) => {
        const startT = B(26.3 + i * 0.2);
        const s = clamp(spring(t - startT, 18, 0.78), 0, 1.15);
        const op = seg(t, startT, startT + 0.22);
        return (
          <div
            key={n.id}
            className="absolute flex items-center gap-3.5 rounded-2xl border border-[#2E2E3E] bg-[#181824] px-6 shadow-[0_22px_48px_-16px_rgba(0,0,0,0.72)]"
            style={{
              left: n.x,
              top: n.y,
              width: n.w,
              height: n.h,
              opacity: op,
              transform: `translate(-50%, -50%) scale(${lerp(0.84, 1, s).toFixed(4)})`,
              zIndex: 10,
            }}
          >
            <EntityGlyph kind={n.kind} color={n.color} />
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-[11px] tracking-[0.13em] text-[#9A9AAA]">
                {n.kindLabel}
              </span>
              <span className="font-['Space_Grotesk',sans-serif] text-[22px] font-semibold text-[#ECECF2] whitespace-nowrap">
                {n.title}
              </span>
            </div>
          </div>
        );
      })}

      <div
        className="absolute left-1/2 bottom-[74px] rounded-full border border-[#6155F5]/45 bg-[#181824] px-6 py-2.5 font-mono text-[14px] tracking-[0.18em] text-[#B5B1FB] whitespace-nowrap"
        style={{
          opacity: pillOp,
          transform: `translate(-50%, ${pillY.toFixed(1)}px)`,
          zIndex: 12,
        }}
      >
        4 LINKED ARTIFACTS &nbsp;·&nbsp; LIVE BACKLINKS
      </div>
    </section>
  );
}
