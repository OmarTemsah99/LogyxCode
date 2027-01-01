'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { FileText, Kanban, Network, Workflow } from 'lucide-react';
import { BrandLogoReveal } from './BrandLogoReveal';
import { McpAgentChatPane } from './McpAgentChatPane';
import {
  getActiveWorkspaceView,
  getDividerSeamGlow,
  getMcpSplitCamera,
  MB,
  MCP_DURATION,
} from './mcpTimeline';
import { McpWorkspacePane } from './McpWorkspacePane';
import {
  clamp,
  easeInOutQuart,
  easeOutExpo,
  formatTimecode,
  lerp,
  rng,
  seg,
  spring,
} from './timeline';

declare global {
  interface Window {
    VIDEO?: { w: number; h: number; duration: number };
    seek?: (t: number) => void;
  }
}

export function McpDemoStudio(): React.ReactElement {
  const [time, setTime] = useState(0);
  const [isRenderMode, setIsRenderMode] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [stageScale, setStageScale] = useState(1);

  const grainTile = useMemo(() => {
    if (typeof document === 'undefined') return '';
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 192;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(192, 192);
    const rand = rng(9042);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(rand() * 255);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return `url(${c.toDataURL('image/png')})`;
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const render = params.has('render');
    setIsRenderMode(render);
    window.VIDEO = { w: 1920, h: 1080, duration: MCP_DURATION };
    window.seek = (nextT: number) => {
      flushSync(() => {
        setTime(clamp(nextT, 0, MCP_DURATION));
      });
    };

    const fit = (): void => {
      if (render) {
        setStageScale(1);
        return;
      }
      setStageScale(
        Math.min(
          (window.innerWidth - 24) / 1920,
          (window.innerHeight - 96) / 1080,
        ),
      );
    };
    fit();
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      delete window.seek;
      delete window.VIDEO;
    };
  }, []);

  useEffect(() => {
    if (!playing || isRenderMode) return undefined;
    let raf = 0;
    const startedAt = performance.now() - time * 1000;
    const step = (): void => {
      setTime(((performance.now() - startedAt) / 1000) % MCP_DURATION);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, isRenderMode, time]);

  const t = time;
  const cam = getMcpSplitCamera(t);
  const activeView = getActiveWorkspaceView(t);
  const seamGlow = getDividerSeamGlow(t);

  // Opening kinetic hook MB(0)..MB(4.2)
  const hookOp = 1 - easeInOutQuart(seg(t, MB(3.2), MB(4.35)));
  const hookKickerOp = seg(t, MB(0.1), MB(0.85));
  const hookY = lerp(56, 0, clamp(spring(t - MB(0.25), 16, 0.78), 0, 1.06));
  const hookHl = easeOutExpo(seg(t, MB(1.2), MB(2.5)));
  const hookScale = lerp(1, 1.06, easeInOutQuart(seg(t, MB(3.0), MB(4.35))));

  // Split Desktop Window MB(3.6)..MB(70.5)
  const winIn = easeOutExpo(seg(t, MB(3.6), MB(4.8)));
  const winOut = 1 - easeInOutQuart(seg(t, MB(69.2), MB(70.6)));
  const winOp = winIn * winOut;

  // Completion Pull-Out Pill MB(63.5)..MB(69.2)
  const summaryPillOp =
    easeOutExpo(seg(t, MB(63.5), MB(64.8))) *
    (1 - seg(t, MB(68.8), MB(69.6)));

  // 100% Brand-Color 2D End Card MB(69.5)..MB(80.0)
  const endOp = seg(t, MB(69.5), MB(71.0));
  const urlFull = 'logyxcode.dev/docs/mcp';
  const urlShown = urlFull.slice(
    0,
    Math.floor(seg(t, MB(72.0), MB(74.8)) * urlFull.length),
  );

  // Drifting studio silk backdrop
  const silkA = Math.sin(t * 0.34) * 140;
  const silkB = Math.cos(t * 0.28) * 150;

  // Subtle HUD on pull-out & end card
  const hudOp =
    seg(t, MB(62.8), MB(64.8)) * 0.76 + seg(t, MB(70.0), MB(71.4)) * 0.14;

  const tabs: readonly {
    id: typeof activeView;
    label: string;
    icon: React.ReactNode;
  }[] = [
    { id: 'graph', label: 'Knowledge Graph', icon: <Network className="size-3" /> },
    { id: 'editor', label: 'Edge Gateway RFC', icon: <FileText className="size-3" /> },
    { id: 'canvas', label: 'Team Thoughts', icon: <Workflow className="size-3" /> },
    { id: 'kanban', label: 'Kanban Board', icon: <Kanban className="size-3" /> },
  ];

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center overflow-hidden bg-[#060608] select-none">
      <div
        id="video-stage"
        className="relative h-[1080px] w-[1920px] shrink-0 overflow-hidden bg-[#09090D]"
        style={{
          position: isRenderMode ? 'fixed' : 'relative',
          left: isRenderMode ? 0 : undefined,
          top: isRenderMode ? 0 : undefined,
          transformOrigin: isRenderMode ? 'top left' : 'center center',
          transform: isRenderMode ? 'none' : `scale(${stageScale.toFixed(4)})`,
        }}
      >
        {/* Drifting Studio Silk Radial Backdrop */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(880px 880px at ${520 + silkA}px ${360 + silkB * 0.5}px, rgba(97,85,245,0.22), transparent 68%), radial-gradient(760px 760px at ${1460 - silkB}px ${740 - silkA * 0.4}px, rgba(16,185,129,0.12), transparent 70%), radial-gradient(640px 640px at 960px 180px, rgba(139,133,249,0.12), transparent 68%), #09090D`,
          }}
        />

        {/* Elevated Split Desktop Window (1760x980 centered) */}
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            opacity: winOp,
            visibility: winOp > 0.002 ? 'visible' : 'hidden',
            zIndex: 15,
          }}
        >
          <div
            className="relative flex h-[980px] w-[1760px] flex-col overflow-hidden rounded-[18px] border border-[#2B2E42] bg-[#0C0C11] shadow-[0_50px_130px_-28px_rgba(0,0,0,0.92),0_0_0_1px_rgba(139,133,249,0.10)]"
            style={{
              transform: `perspective(1800px) rotateX(${cam.tilt.toFixed(2)}deg) translate(${cam.tx.toFixed(1)}px, ${cam.ty.toFixed(1)}px) scale(${cam.scale.toFixed(4)})`,
              transformOrigin: 'center center',
            }}
          >
            {/* Unified macOS + Antigravity / LogyxCode Top Title Bar */}
            <div className="flex h-10 shrink-0 items-center border-b border-[#222434] bg-[#12121A]">
              <div className="flex h-full w-[620px] shrink-0 items-center justify-between border-r border-[#242636] px-4">
                <div className="flex items-center gap-2">
                  <span className="size-3 rounded-full bg-[#FF5F57]" />
                  <span className="size-3 rounded-full bg-[#FEBC2E]" />
                  <span className="size-3 rounded-full bg-[#28C840]" />
                  <span className="ml-3 truncate text-[12px] font-medium text-[#CFD2E4]">
                    LogyxCode &nbsp;/&nbsp; Checkout p99 Incident
                  </span>
                </div>
                <span className="rounded bg-[#1D1F2D] px-2 py-0.5 font-mono text-[10px] text-[#9EA3BC]">
                  127.0.0.1:47321
                </span>
              </div>

              <div className="flex h-full flex-1 items-center gap-1 px-2">
                {tabs.map((tab) => {
                  const isActive = tab.id === activeView;
                  return (
                    <div
                      key={tab.id}
                      className="flex h-7 items-center gap-1.5 rounded-md border px-3 text-[11.5px]"
                      style={{
                        backgroundColor: isActive ? '#1C1D2A' : 'transparent',
                        borderColor: isActive ? '#343652' : 'transparent',
                        color: isActive ? '#ECECF2' : '#7E8299',
                        fontWeight: isActive ? 600 : 400,
                      }}
                    >
                      <span className={isActive ? 'text-[#8B85F9]' : 'text-[#5F6378]'}>
                        {tab.icon}
                      </span>
                      <span>{tab.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Split Content Row with Sleek Vertical Luminous Conduit Seam */}
            <div className="relative flex min-h-0 flex-1">
              <McpAgentChatPane t={t} />

              <div className="relative z-40 h-full w-px shrink-0 bg-[#252738]">
                {seamGlow.active && (
                  <>
                    <div
                      className="pointer-events-none absolute -left-[2px] h-40 w-[5px] rounded-full"
                      style={{
                        top: `${seamGlow.y - 80}px`,
                        backgroundColor: seamGlow.color,
                        opacity: seamGlow.intensity * 0.65,
                        filter: 'blur(6px)',
                      }}
                    />
                    <div
                      className="pointer-events-none absolute -left-px h-28 w-[3px] rounded-full"
                      style={{
                        top: `${seamGlow.y - 56}px`,
                        background: `linear-gradient(180deg, transparent 0%, ${seamGlow.color} 50%, transparent 100%)`,
                        opacity: seamGlow.intensity,
                      }}
                    />
                  </>
                )}
              </div>

              <McpWorkspacePane t={t} />
            </div>
          </div>
        </div>

        {/* Opening Kinetic Hook MB(0)..MB(4.35) */}
        {hookOp > 0.005 && (
          <section
            className="pointer-events-none absolute inset-0 z-[55] flex flex-col items-center justify-center overflow-hidden"
            style={{
              opacity: hookOp,
              background: `radial-gradient(760px 760px at ${780 + silkA * 0.6}px 500px, rgba(97,85,245,0.28), transparent 68%), #09090D`,
            }}
          >
            <div
              className="flex flex-col items-center text-center"
              style={{ transform: `scale(${hookScale.toFixed(4)})` }}
            >
              <div
                className="mb-6 font-mono text-[16px] font-medium tracking-[0.24em] text-[#8B85F9]"
                style={{ opacity: hookKickerOp }}
              >
                51 NATIVE MCP TOOLS
              </div>
              <div className="overflow-hidden px-4 py-2">
                <div
                  className="font-['Space_Grotesk',sans-serif] text-[88px] font-bold leading-[1.06] tracking-[-0.04em] text-[#ECECF2]"
                  style={{ transform: `translateY(${hookY.toFixed(1)}px)` }}
                >
                  One prompt.
                </div>
              </div>
              <div className="relative mt-5 inline-block rounded-2xl px-6 py-2">
                <div
                  className="absolute inset-0 rounded-2xl bg-[#6155F5]/25"
                  style={{
                    transformOrigin: 'left center',
                    transform: `scaleX(${hookHl.toFixed(4)})`,
                  }}
                />
                <div className="relative z-10 font-['Space_Grotesk',sans-serif] text-[50px] font-semibold tracking-[-0.03em] text-[#B5B1FB]">
                  Your entire workspace updates live.
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Completion Pull-Out Summary Badge */}
        {summaryPillOp > 0.01 && (
          <div
            className="pointer-events-none absolute bottom-[44px] left-1/2 z-[50] whitespace-nowrap rounded-full border border-[#8B85F9]/55 bg-[#151624]/95 px-6 py-2.5 font-mono text-[14px] font-semibold tracking-[0.16em] text-[#DFDEFD] shadow-[0_18px_46px_rgba(0,0,0,0.72)]"
            style={{
              opacity: summaryPillOp,
              transform: `translate(-50%, ${lerp(14, 0, summaryPillOp).toFixed(1)}px)`,
            }}
          >
            4 WORKSPACE VIEWS &nbsp;·&nbsp; 6 MCP CALLS &nbsp;·&nbsp; ZERO MANUAL CLICKS
          </div>
        )}

        {/* 100% Brand-Color 2D End Card */}
        <section
          className="absolute inset-0 z-[60] flex flex-col items-center justify-center"
          style={{
            opacity: endOp,
            visibility: endOp > 0.002 ? 'visible' : 'hidden',
            background: `radial-gradient(820px 820px at ${960 + silkA * 0.4}px 480px, rgba(97,85,245,0.22), transparent 68%), #09090D`,
          }}
        >
          <div className="mb-8">
            <BrandLogoReveal
              idPrefix="mcp-end"
              size={184}
              t={t}
              start={MB(70.0)}
            />
          </div>
          <div
            className="font-['Space_Grotesk',sans-serif] text-[88px] font-bold leading-none tracking-[-0.045em] text-white"
            style={{
              opacity: seg(t, MB(70.6), MB(71.6)),
              transform: `translateY(${lerp(22, 0, easeOutExpo(seg(t, MB(70.6), MB(71.8)))).toFixed(1)}px)`,
            }}
          >
            LogyxCode MCP
          </div>
          <div
            className="mt-4 text-[28px] text-[#ECECF2]/85"
            style={{ opacity: seg(t, MB(71.4), MB(72.4)) }}
          >
            51 native workspace tools for every AI agent.
          </div>
          <div
            className="mt-9 min-w-[440px] rounded-full border border-[#8B85F9]/55 bg-[#6155F5]/16 px-9 py-3.5 text-center font-mono text-[26px] font-semibold tracking-[0.12em] text-[#B5B1FB]"
            style={{ opacity: seg(t, MB(72.2), MB(73.0)) }}
          >
            {urlShown}
            <span
              className="ml-1 inline-block h-[24px] w-[3px] bg-[#8B85F9] align-middle"
              style={{
                opacity:
                  urlShown.length < urlFull.length || Math.floor(t * 2) % 2 === 0
                    ? 1
                    : 0,
              }}
            />
          </div>
          <div
            className="mt-7 font-mono text-[14px] tracking-[0.22em] text-[#ECECF2]/62"
            style={{ opacity: seg(t, MB(75.0), MB(76.2)) }}
          >
            LOCAL 127.0.0.1:47321 &nbsp;·&nbsp; CLOUD SSE &nbsp;·&nbsp; OPEN SOURCE
          </div>
        </section>

        {/* Subtle HUD */}
        <div
          className="pointer-events-none absolute inset-[26px_34px] z-[80] text-[#ECECF2]/70"
          style={{ opacity: clamp(hudOp, 0, 0.85) }}
        >
          {[
            'left-0 top-0 border-l-[1.5px] border-t-[1.5px]',
            'right-0 top-0 border-r-[1.5px] border-t-[1.5px]',
            'bottom-0 left-0 border-b-[1.5px] border-l-[1.5px]',
            'bottom-0 right-0 border-b-[1.5px] border-r-[1.5px]',
          ].map((cls, i) => (
            <div
              key={i}
              className={`absolute h-[16px] w-[16px] border-white/30 ${cls}`}
            />
          ))}
          <div className="absolute -top-0.5 right-6 whitespace-nowrap font-mono text-[12px] tracking-[0.14em]">
            LOGYXCODE MCP
          </div>
          <div className="absolute -bottom-0.5 left-6 whitespace-nowrap font-mono text-[12px] tracking-[0.14em]">
            LIVE INCIDENT WORKFLOW · ZERO FAKE CURSORS
          </div>
          <div className="absolute -bottom-0.5 right-6 flex items-center gap-2 whitespace-nowrap font-mono text-[12px] tracking-[0.14em]">
            <span className="h-[7px] w-[7px] rounded-full bg-[#EF4444]" />
            <span>{formatTimecode(t)}</span>
          </div>
        </div>

        {grainTile && (
          <div
            className="pointer-events-none absolute inset-0 z-[90] opacity-[0.028] mix-blend-overlay"
            style={{ backgroundImage: grainTile, backgroundRepeat: 'repeat' }}
          />
        )}
      </div>

      {!isRenderMode && (
        <div className="fixed bottom-5 left-1/2 z-[100000] flex w-[min(760px,calc(100vw-32px))] -translate-x-1/2 items-center gap-3.5 rounded-xl border border-[#2C2C38] bg-[#141418]/95 px-4 py-3 font-mono text-xs text-[#ECECF2] backdrop-blur-md">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="min-w-[74px] rounded-lg bg-[#6155F5] px-4 py-2 font-semibold text-white"
          >
            {playing ? 'PAUSE' : 'PLAY'}
          </button>
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round((t / MCP_DURATION) * 1000)}
            onChange={(e) => {
              setPlaying(false);
              setTime((Number(e.target.value) / 1000) * MCP_DURATION);
            }}
            className="flex-1 accent-[#6155F5]"
          />
          <span className="min-w-[112px] text-right text-[#9A9AAA]">
            {t.toFixed(2)} / {MCP_DURATION.toFixed(2)}
          </span>
        </div>
      )}
    </div>
  );
}
