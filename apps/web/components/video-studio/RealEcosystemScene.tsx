'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import MacWindow from '@/components/MacWindow';
import { B, clamp, ease, easeOutExpo, lerp, seg, spring } from './timeline';

interface EcoTile {
  readonly badge: string;
  readonly title: string;
  readonly sub: string;
  readonly posClass: string;
  readonly dx: number;
  readonly dy: number;
  readonly featured?: boolean;
  readonly lineD: string;
}

const ECO_TILES: readonly EcoTile[] = [
  {
    badge: 'RS',
    title: 'Tauri v2 · Rust',
    sub: 'Native desktop host',
    posClass: 'left-[150px] top-[168px]',
    dx: -80,
    dy: -40,
    lineD: 'M960 540 C 700 540, 560 220, 360 220',
  },
  {
    badge: 'DB',
    title: 'SQLite AES-GCM',
    sub: 'Encrypted local store',
    posClass: 'left-[110px] top-[490px]',
    dx: -110,
    dy: 0,
    lineD: 'M960 540 L 380 540',
  },
  {
    badge: '.md',
    title: 'Obsidian Vault',
    sub: 'Two-way mirror',
    posClass: 'left-[195px] top-[790px]',
    dx: -80,
    dy: 50,
    lineD: 'M960 540 C 700 540, 580 840, 400 840',
  },
  {
    badge: '51',
    title: '51 MCP Tools',
    sub: 'Cloud + Local loopback',
    posClass: 'right-[145px] top-[170px]',
    dx: 80,
    dy: -40,
    featured: true,
    lineD: 'M960 540 C 1220 540, 1360 225, 1525 225',
  },
  {
    badge: 'OS',
    title: 'macOS · Win · Linux',
    sub: 'Signed auto-updates',
    posClass: 'right-[105px] top-[490px]',
    dx: 110,
    dy: 0,
    lineD: 'M960 540 L 1545 540',
  },
  {
    badge: 'MIT',
    title: 'Open Source',
    sub: 'Self-host anytime',
    posClass: 'right-[170px] top-[790px]',
    dx: 80,
    dy: 50,
    lineD: 'M960 540 C 1220 540, 1340 840, 1515 840',
  },
];

export function RealEcosystemScene({
  t,
  constellationOp,
  appProofOp,
}: {
  readonly t: number;
  readonly constellationOp: number;
  readonly appProofOp: number;
}): React.ReactElement {
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const [pathLengths, setPathLengths] = useState<number[]>(
    ECO_TILES.map(() => 600),
  );

  useLayoutEffect(() => {
    setPathLengths(
      pathRefs.current.map((el) => (el ? el.getTotalLength() : 600)),
    );
  }, []);

  const cScale = lerp(0.93, 1.03, ease(seg(t, B(70.0), B(73.2))));
  const winScale = lerp(1.06, 0.98, easeOutExpo(seg(t, B(73.0), B(76.0))));
  const landP = easeOutExpo(seg(t, B(73.0), B(74.4)));
  const winRotX = lerp(9, 0, landP);
  const winY = lerp(36, 0, landP);
  const rimFlash = Math.sin(seg(t, B(73.0), B(73.8)) * Math.PI);
  const sheenX = lerp(-340, 1780, ease(seg(t, B(73.4), B(75.3))));

  return (
    <>
      <section
        className="absolute inset-0 overflow-hidden bg-[#0C0C10]"
        style={{
          opacity: constellationOp,
          visibility: constellationOp > 0.002 ? 'visible' : 'hidden',
          zIndex: 30,
        }}
      >
        <svg
          className="pointer-events-none absolute inset-0 h-[1080px] w-[1920px]"
          style={{ zIndex: 1 }}
        >
          {ECO_TILES.map((tile, i) => {
            const len = pathLengths[i] ?? 600;
            const pathEl = pathRefs.current[i];
            const flowFrac = 1 - ((t * 0.42 + i * 0.17) % 1);
            const pt = pathEl ? pathEl.getPointAtLength(len * flowFrac) : null;

            return (
              <g key={tile.title}>
                <path
                  ref={(el) => {
                    pathRefs.current[i] = el;
                  }}
                  d={tile.lineD}
                  stroke={tile.featured ? '#8B85F9' : '#6155F5'}
                  strokeOpacity={tile.featured ? 0.52 : 0.32}
                  strokeWidth={tile.featured ? 2.5 : 2}
                  strokeDasharray="6 8"
                  strokeDashoffset={t * 48}
                  fill="none"
                />
                {pt && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={tile.featured ? 5 : 4}
                    fill={tile.featured ? '#DFDEFD' : '#B5B1FB'}
                    opacity={Math.sin(flowFrac * Math.PI) * 0.95}
                  />
                )}
              </g>
            );
          })}
        </svg>

        <div
          className="absolute left-1/2 top-1/2 text-center"
          style={{
            transform: `translate(-50%, -50%) scale(${cScale.toFixed(4)})`,
            zIndex: 4,
          }}
        >
          <div className="font-['Space_Grotesk',sans-serif] text-[72px] font-bold leading-[1.08] tracking-[-0.04em] text-[#ECECF2]">
            One graph.
            <br />
            Everywhere you work.
          </div>
          <div className="mt-4 font-mono text-[16px] tracking-[0.2em] text-[#8B85F9]">
            CLOUD &nbsp;·&nbsp; DESKTOP &nbsp;·&nbsp; AGENTS
          </div>
        </div>

        {ECO_TILES.map((tile, i) => {
          const start = B(70.1 + i * 0.14);
          const p = clamp(spring(t - start, 16, 0.78), 0, 1.08);
          const op = seg(t, start, start + 0.35);
          const drift = Math.sin(t * 1.1 + i * 1.3) * 7;
          return (
            <div
              key={tile.title}
              className={`absolute flex items-center gap-3.5 whitespace-nowrap rounded-[20px] border px-7 py-5 shadow-[0_22px_48px_-18px_rgba(0,0,0,0.72)] ${tile.posClass} ${
                tile.featured
                  ? 'border-[#8B85F9] bg-[#1E1C36]'
                  : 'border-[#2C2C38] bg-[#1C1C23]'
              }`}
              style={{
                opacity: op,
                zIndex: 6,
                transform: `translate(${(tile.dx * (1 - p)).toFixed(1)}px, ${(tile.dy * (1 - p) + drift).toFixed(1)}px)`,
              }}
            >
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl font-mono text-[13px] font-bold ${
                  tile.featured
                    ? 'bg-[#6155F5] text-white'
                    : 'bg-white/[0.06] text-[#ECECF2]'
                }`}
              >
                {tile.badge}
              </div>
              <div>
                <div className="font-['Space_Grotesk',sans-serif] text-[22px] font-semibold text-[#ECECF2]">
                  {tile.title}
                </div>
                <div className="font-mono text-[12px] text-[#9A9AAA]">
                  {tile.sub}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Real production <MacWindow> with crisp 2.5D landing tilt & indigo impact rim */}
      <section
        className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden bg-[#0C0C10]"
        style={{
          opacity: appProofOp,
          visibility: appProofOp > 0.002 ? 'visible' : 'hidden',
          zIndex: 32,
          perspective: '1800px',
        }}
      >
        <div
          className="relative w-[1440px]"
          style={{
            transform: `rotateX(${winRotX.toFixed(2)}deg) translateY(${winY.toFixed(1)}px) scale(${winScale.toFixed(4)})`,
            transformOrigin: 'center center',
            borderRadius: '14px',
            boxShadow:
              rimFlash > 0.01
                ? `0 0 0 2px rgba(139,133,249,${(rimFlash * 0.72).toFixed(3)}), 0 0 64px rgba(97,85,245,${(rimFlash * 0.42).toFixed(3)})`
                : undefined,
          }}
        >
          <MacWindow
            title="LogyxCode — Platform v3 Launch"
            className="border-white/15 bg-[#141418] shadow-[0_46px_110px_-24px_rgba(0,0,0,0.88),0_0_0_1px_rgba(97,85,245,0.28)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/app_hero_image.png"
              alt="LogyxCode Live Split-View Workspace"
              className="block w-full"
            />
            <div
              className="pointer-events-none absolute inset-y-0 w-[220px]"
              style={{
                left: sheenX,
                background:
                  'linear-gradient(90deg, transparent, rgba(255,255,255,0.11), transparent)',
                transform: 'skewX(-20deg)',
              }}
            />
          </MacWindow>
        </div>
        <div
          className="mt-7 font-mono text-[15px] tracking-[0.2em] text-[#9A9AAA]"
          style={{ opacity: seg(t, B(73.5), B(74.2)) }}
        >
          LOGYXCODE v0.1.8 &nbsp;·&nbsp; LIVE SPLIT-VIEW WORKSPACE
        </div>
      </section>
    </>
  );
}
