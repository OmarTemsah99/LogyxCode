'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { BrandLogoReveal } from './BrandLogoReveal';
import { RealEcosystemScene } from './RealEcosystemScene';
import { RealEditorScene } from './RealEditorScene';
import { RealGraphScene } from './RealGraphScene';
import { RealKanbanScene } from './RealKanbanScene';
import { RealThoughtsBoardScene } from './RealThoughtsBoardScene';
import {
  B,
  DURATION,
  clamp,
  ease,
  easeInOutQuart,
  easeOutExpo,
  formatTimecode,
  lerp,
  rng,
  sceneOpacity,
  seg,
  spring,
} from './timeline';

declare global {
  interface Window {
    VIDEO?: { w: number; h: number; duration: number };
    seek?: (t: number) => void;
  }
}

function Intertitle({
  op,
  scale,
  exitP = 0,
  lead,
  highlight,
  hlProgress,
  variant = 'light',
}: {
  readonly op: number;
  readonly scale: number;
  readonly exitP?: number;
  readonly lead: string;
  readonly highlight: string;
  readonly hlProgress: number;
  readonly variant?: 'light' | 'dark' | 'purple';
}): React.ReactElement {
  const isDark = variant === 'dark';
  const hlBg =
    variant === 'purple'
      ? 'rgba(168, 85, 247, 0.18)'
      : isDark
        ? 'rgba(97, 85, 245, 0.30)'
        : 'rgba(97, 85, 245, 0.16)';
  const hlColor =
    variant === 'purple' ? '#7E22CE' : isDark ? '#B5B1FB' : '#6155F5';
  const punchScale = scale * lerp(1, 1.32, easeInOutQuart(exitP));

  return (
    <section
      className={`absolute inset-0 flex items-center justify-center overflow-hidden ${
        isDark ? 'bg-[#0C0C10]' : 'bg-[#F5F5FA]'
      }`}
      style={{
        opacity: op,
        visibility: op > 0.002 ? 'visible' : 'hidden',
        zIndex: 20,
      }}
    >
      <div
        className="flex items-center gap-3.5 whitespace-nowrap font-['Space_Grotesk',sans-serif] text-[56px] font-semibold tracking-[-0.03em]"
        style={{
          color: isDark ? '#ECECF2' : '#141418',
          transform: `scale(${punchScale.toFixed(4)})`,
        }}
      >
        <span>{lead}</span>
        <span className="relative inline-block rounded-xl px-3.5 pb-1 pt-0.5">
          <span
            className="absolute inset-0 rounded-xl"
            style={{
              background: hlBg,
              transformOrigin: 'left center',
              transform: `scaleX(${hlProgress.toFixed(4)})`,
            }}
          />
          <span className="relative z-10" style={{ color: hlColor }}>
            {highlight}
          </span>
        </span>
      </div>
    </section>
  );
}

export function LaunchTourStudio(): React.ReactElement {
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
    const rand = rng(2027);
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
    window.VIDEO = { w: 1920, h: 1080, duration: DURATION };
    window.seek = (nextT: number) => {
      flushSync(() => {
        setTime(clamp(nextT, 0, DURATION));
      });
    };

    const fit = (): void => {
      if (render) {
        setStageScale(1);
        return;
      }
      const s = Math.min(
        (window.innerWidth - 24) / 1920,
        (window.innerHeight - 96) / 1080,
      );
      setStageScale(s);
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
      const next = ((performance.now() - startedAt) / 1000) % DURATION;
      setTime(next);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, isRenderMode, time]);

  const t = time;

  // Ambient HUD state
  let hudScene = 'SCENE 01 / 06';
  let hudCat = 'OPENING';
  let hudLight = t >= B(1.9) && t < B(3.92);
  let hudOp = 0.78;
  if (t >= B(12) && t < B(31)) {
    hudScene = 'SCENE 02 / 06';
    hudCat = 'DOCS & GRAPH';
    hudLight = t < B(16.2);
  } else if (t >= B(31) && t < B(53)) {
    hudScene = 'SCENE 03 / 06';
    hudCat = 'LIVE BOARD';
    hudLight = t < B(35.2);
  } else if (t >= B(53) && t < B(66)) {
    hudScene = 'SCENE 04 / 06';
    hudCat = 'KANBAN';
    hudLight = t < B(57.2);
  } else if (t >= B(66) && t < B(76)) {
    hudScene = 'SCENE 05 / 06';
    hudCat = 'DESKTOP & MCP';
    hudLight = false;
  } else if (t >= B(76)) {
    hudScene = 'SCENE 06 / 06';
    hudCat = 'LOGYXCODE';
    hudLight = false;
    hudOp = 0.56;
  }

  // Scene 1A: Kinetic problem triplet with CLEAN spark collapse (zero leftover line!)
  const hookOp = sceneOpacity(t, 0, B(6.05), 0, 0.14);
  const hk1Y = lerp(88, 0, spring(t - B(0), 20, 0.72));
  const wipe2 = easeOutExpo(seg(t, B(1.85), B(2.3)));
  const hk2Y = lerp(88, 0, spring(t - B(2.0), 22, 0.72));
  const hk2Line = easeOutExpo(seg(t, B(2.3), B(3.0)));
  const floodUp = easeOutExpo(seg(t, B(3.85), B(4.32)));
  // Collapses completely to 0 BEFORE B(6.0) so ZERO horizontal line touches the logo!
  const floodDown = easeInOutQuart(seg(t, B(5.42), B(5.96)));
  const floodScaleY = Math.max(0, floodUp * 120 * (1 - floodDown));
  const floodScaleX = lerp(1, 0.04, easeInOutQuart(seg(t, B(5.65), B(5.98))));
  const hk3Op = seg(t, B(4.1), B(4.32)) * (1 - seg(t, B(5.32), B(5.58)));
  const hk3Y = lerp(78, 0, spring(t - B(4.1), 22, 0.7));

  // Scene 1B: 100% Brand-color 2D Logo Slam + calm 1.5-beat porcelain iris
  const brandOp = sceneOpacity(t, B(5.98), B(12.25), 0.14, B(0.8));
  const brandTitleY = lerp(96, 0, spring(t - B(8.0), 18, 0.76));
  const brandSubOp = seg(t, B(8.6), B(9.3));
  const brandSubY = lerp(18, 0, easeOutExpo(seg(t, B(8.6), B(9.4))));
  const brandScale = lerp(0.95, 1.03, ease(seg(t, B(6.05), B(11.3))));
  const irisScale = easeInOutQuart(seg(t, B(10.7), B(12.2))) * 130;

  // Chapter intertitles + Real-UI scenes riding full beats (BEAT_FADE = 0.572s)
  const BEAT_FADE = B(1.0);
  const t1Op = sceneOpacity(t, B(11.6), B(16.6), B(0.8), BEAT_FADE);
  const edOp = sceneOpacity(t, B(15.8), B(25.6), BEAT_FADE, BEAT_FADE);
  const grOp = sceneOpacity(t, B(24.7), B(31.6), BEAT_FADE, BEAT_FADE);
  const t2Op = sceneOpacity(t, B(30.8), B(35.6), BEAT_FADE, BEAT_FADE);
  const bdOp = sceneOpacity(t, B(34.8), B(53.6), BEAT_FADE, BEAT_FADE);
  const t3Op = sceneOpacity(t, B(52.8), B(57.6), BEAT_FADE, BEAT_FADE);
  const kbOp = sceneOpacity(t, B(56.8), B(66.6), BEAT_FADE, BEAT_FADE);
  const t4Op = sceneOpacity(t, B(65.8), B(70.6), BEAT_FADE, BEAT_FADE);
  const ecoOp = sceneOpacity(t, B(69.8), B(73.6), BEAT_FADE, BEAT_FADE);
  const appOp = sceneOpacity(t, B(72.8), B(76.6), BEAT_FADE, BEAT_FADE);
  const endOp = sceneOpacity(t, B(75.8), DURATION, BEAT_FADE, 0);
  const appUiActive = Math.max(seg(edOp, 0, 0.35), seg(bdOp, 0, 0.35), seg(kbOp, 0, 0.35));

  // End card URL typing
  const urlFull = 'logyxcode.dev';
  const urlShown = urlFull.slice(0, Math.floor(seg(t, B(78.0), B(79.6)) * urlFull.length));

  const silkShiftA = Math.sin(t * 0.25) * 90;
  const silkShiftB = Math.cos(t * 0.22) * 110;

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center overflow-hidden bg-[#060608] select-none">
      <div
        id="video-stage"
        className="relative h-[1080px] w-[1920px] shrink-0 overflow-hidden bg-[#0C0C10]"
        style={{
          position: isRenderMode ? 'fixed' : 'relative',
          left: isRenderMode ? 0 : undefined,
          top: isRenderMode ? 0 : undefined,
          transformOrigin: isRenderMode ? 'top left' : 'center center',
          transform: isRenderMode ? 'none' : `scale(${stageScale.toFixed(4)})`,
        }}
      >
        {/* Subtle dark studio silk gradient backdrop */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(620px 620px at ${420 + silkShiftA}px 540px, rgba(97,85,245,0.18), transparent 70%), radial-gradient(740px 740px at ${1220 + silkShiftB}px 520px, rgba(93,88,248,0.13), transparent 72%), #0C0C10`,
          }}
        />

        {/* Scene 1A: Kinetic Hook Triplet */}
        <section
          className="absolute inset-0 overflow-hidden"
          style={{ opacity: hookOp, visibility: hookOp > 0.002 ? 'visible' : 'hidden', zIndex: 10 }}
        >
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0C0C10]">
            <div className="mb-6 font-mono text-[18px] font-medium tracking-[0.22em] text-[#8B85F9]/90">
              01 &nbsp;·&nbsp; THE PROBLEM
            </div>
            <div className="overflow-hidden px-6 py-3">
              <div
                className="whitespace-nowrap font-['Space_Grotesk',sans-serif] text-[112px] font-bold leading-none tracking-[-0.04em] text-[#ECECF2]"
                style={{ transform: `translateY(${hk1Y.toFixed(1)}px)` }}
              >
                Specs live in docs.
              </div>
            </div>
          </div>

          <div
            className="absolute inset-0 flex flex-col items-center justify-center bg-[#F5F5FA]"
            style={{ clipPath: `inset(0 ${((1 - wipe2) * 100).toFixed(2)}% 0 0)` }}
          >
            <div className="mb-6 font-mono text-[18px] font-medium tracking-[0.22em] text-[#6155F5]">
              02 &nbsp;·&nbsp; DISCONNECTED
            </div>
            <div className="overflow-hidden px-6 py-3">
              <div
                className="whitespace-nowrap font-['Space_Grotesk',sans-serif] text-[112px] font-bold leading-none tracking-[-0.04em] text-[#141418]"
                style={{ transform: `translateY(${hk2Y.toFixed(1)}px)` }}
              >
                Diagrams drift on boards.
              </div>
              <div
                className="mt-4 h-[7px] w-full rounded bg-[#6155F5]"
                style={{ transformOrigin: 'left center', transform: `scaleX(${hk2Line.toFixed(4)})` }}
              />
            </div>
          </div>

          <div
            className="absolute inset-x-0 top-1/2 h-[10px] bg-[#6155F5]"
            style={{
              opacity: floodScaleY > 0.05 ? 1 : 0,
              transformOrigin: 'center center',
              transform: `scale(${floodScaleX.toFixed(4)}, ${floodScaleY.toFixed(3)})`,
            }}
          />

          <div
            className="absolute inset-0 flex flex-col items-center justify-center"
            style={{ opacity: hk3Op }}
          >
            <div className="mb-6 font-mono text-[18px] font-medium tracking-[0.22em] text-white/90">
              03 &nbsp;·&nbsp; LOST CONTEXT
            </div>
            <div className="overflow-hidden px-6 py-3">
              <div
                className="whitespace-nowrap font-['Space_Grotesk',sans-serif] text-[112px] font-bold leading-none tracking-[-0.04em] text-white"
                style={{ transform: `translateY(${hk3Y.toFixed(1)}px)` }}
              >
                Tickets lose the why.
              </div>
            </div>
          </div>
        </section>

        {/* Scene 1B: 100% Brand-Color 2D Vector Neural Logo Slam (zero leftover hairline!) */}
        <section
          className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden"
          style={{ opacity: brandOp, visibility: brandOp > 0.002 ? 'visible' : 'hidden', zIndex: 12 }}
        >
          <div
            className="relative z-10 flex flex-col items-center"
            style={{ transform: `scale(${brandScale.toFixed(4)})` }}
          >
            <div className="mb-9">
              <BrandLogoReveal idPrefix="open" size={260} t={t} start={B(6.02)} />
            </div>
            <div className="overflow-hidden px-3 py-1">
              <div
                className="font-['Space_Grotesk',sans-serif] text-[88px] font-bold leading-none tracking-[-0.04em] text-[#ECECF2]"
                style={{ transform: `translateY(${brandTitleY.toFixed(1)}px)` }}
              >
                LogyxCode
              </div>
            </div>
            <div
              className="mt-5 font-mono text-[18px] font-medium tracking-[0.26em] text-[#8B85F9]"
              style={{ opacity: brandSubOp, transform: `translateY(${brandSubY.toFixed(1)}px)` }}
            >
              ONE WORKSPACE &nbsp;·&nbsp; ZERO DRIFT
            </div>
          </div>
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-5 w-5 rounded-full bg-[#F5F5FA]"
            style={{ transform: `translate(-50%, -50%) scale(${irisScale.toFixed(3)})`, zIndex: 20 }}
          />
        </section>

        {/* Chapter 1: Docs + Bidirectional Knowledge Graph */}
        <Intertitle
          op={t1Op}
          scale={lerp(0.98, 1.14, ease(seg(t, B(11.8), B(15.6))))}
          exitP={seg(t, B(15.6), B(16.6))}
          lead="Write the spec."
          highlight="Link it live."
          hlProgress={easeOutExpo(seg(t, B(13.2), B(14.5)))}
        />
        <RealEditorScene t={t} opacity={edOp} />
        <RealGraphScene t={t} opacity={grOp} />

        {/* Chapter 2: Real Thoughts Board (<CanvasView>) + Human Cursor Chat */}
        <Intertitle
          op={t2Op}
          scale={lerp(0.98, 1.14, ease(seg(t, B(31.0), B(34.6))))}
          exitP={seg(t, B(34.6), B(35.6))}
          lead="Think together."
          highlight="Zero lag."
          hlProgress={easeOutExpo(seg(t, B(32.2), B(33.5)))}
        />
        <RealThoughtsBoardScene t={t} opacity={bdOp} />

        {/* Chapter 3: Real Kanban + Connected Knowledge */}
        <Intertitle
          op={t3Op}
          scale={lerp(0.98, 1.14, ease(seg(t, B(53.0), B(56.6))))}
          exitP={seg(t, B(56.6), B(57.6))}
          lead="Context ships"
          highlight="with the ticket."
          hlProgress={easeOutExpo(seg(t, B(54.2), B(55.5)))}
          variant="purple"
        />
        <RealKanbanScene t={t} opacity={kbOp} />

        {/* Chapter 4: Ecosystem + Real <MacWindow> App Proof */}
        <Intertitle
          op={t4Op}
          scale={lerp(0.98, 1.12, ease(seg(t, B(66.0), B(69.6))))}
          exitP={seg(t, B(69.6), B(70.6))}
          lead="Cloud sync."
          highlight="Local-first desktop."
          hlProgress={easeOutExpo(seg(t, B(67.2), B(68.5)))}
          variant="dark"
        />
        <RealEcosystemScene t={t} constellationOp={ecoOp} appProofOp={appOp} />

        {/* Scene 6: 100% Brand-Color End Card */}
        <section
          className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden"
          style={{ opacity: endOp, visibility: endOp > 0.002 ? 'visible' : 'hidden', zIndex: 40 }}
        >
          <div className="relative z-10 flex flex-col items-center">
            <div className="mb-8">
              <BrandLogoReveal idPrefix="end" size={196} t={t} start={B(76.1)} />
            </div>
            <div
              className="font-['Space_Grotesk',sans-serif] text-[98px] font-bold leading-none tracking-[-0.045em] text-white"
              style={{
                opacity: seg(t, B(76.8), B(77.4)),
                transform: `translateY(${lerp(24, 0, clamp(spring(t - B(76.8), 18, 0.78), 0, 1.1)).toFixed(1)}px)`,
              }}
            >
              LogyxCode
            </div>
            <div
              className="mt-4 text-[30px] font-normal tracking-[-0.015em] text-[#ECECF2]/85"
              style={{ opacity: seg(t, B(77.4), B(78.0)) }}
            >
              From first RFC to production.
            </div>
            <div
              className="mt-9 min-w-[360px] rounded-full border border-[#8B85F9]/55 bg-[#6155F5]/16 px-9 py-3.5 text-center font-mono text-[28px] font-semibold tracking-[0.14em] text-[#B5B1FB]"
              style={{ opacity: seg(t, B(77.85), B(78.2)) }}
            >
              {urlShown}
              <span
                className="ml-1 inline-block h-[26px] w-[3px] bg-[#8B85F9] align-middle"
                style={{
                  opacity:
                    urlShown.length < urlFull.length || Math.floor(t * 2) % 2 === 0
                      ? 1
                      : 0,
                }}
              />
            </div>
            <div
              className="mt-8 h-px w-[220px] bg-white/20"
              style={{ opacity: seg(t, B(79.1), B(79.7)) }}
            />
            <div
              className="mt-4 font-mono text-[14px] tracking-[0.22em] text-[#ECECF2]/68"
              style={{ opacity: seg(t, B(79.2), B(79.9)) }}
            >
              FREE STARTER &nbsp;·&nbsp; OPEN SOURCE &nbsp;·&nbsp; macOS &nbsp;·&nbsp; WINDOWS &nbsp;·&nbsp; LINUX
            </div>
            <div
              className="mt-4 rounded-full border border-[#8B85F9]/35 bg-[#6155F5]/20 px-5 py-1.5 font-mono text-[12px] font-medium tracking-[0.22em] text-[#DFDEFD]"
              style={{ opacity: seg(t, B(79.6), B(80.3)) }}
            >
              TRY FREE AT LOGYXCODE.DEV
            </div>
          </div>
        </section>

        {/* Subtle Viewfinder HUD */}
        <div
          className="pointer-events-none fixed inset-[34px_40px] z-[80]"
          style={{
            position: 'absolute',
            opacity: Number((hudOp * (1 - appUiActive)).toFixed(3)),
            color: hudLight ? 'rgba(20,20,24,0.62)' : 'rgba(236,236,242,0.64)',
          }}
        >
          {['left-0 top-0 border-l-[1.5px] border-t-[1.5px]', 'right-0 top-0 border-r-[1.5px] border-t-[1.5px]', 'bottom-0 left-0 border-b-[1.5px] border-l-[1.5px]', 'bottom-0 right-0 border-b-[1.5px] border-r-[1.5px]'].map((cls, i) => (
            <div
              key={i}
              className={`absolute h-[18px] w-[18px] ${cls}`}
              style={{ borderColor: hudLight ? 'rgba(20,20,24,0.34)' : 'rgba(236,236,242,0.34)' }}
            />
          ))}
          <div className="absolute -top-0.5 right-7 font-mono text-[13px] tracking-[0.14em] whitespace-nowrap">
            {hudScene}
          </div>
          <div className="absolute -bottom-0.5 left-7 font-mono text-[13px] tracking-[0.14em] whitespace-nowrap">
            {hudCat}
          </div>
          <div className="absolute -bottom-0.5 right-7 flex items-center gap-2 font-mono text-[13px] tracking-[0.14em] whitespace-nowrap">
            <span className="h-[7px] w-[7px] rounded-full bg-[#EF4444]" />
            <span>{formatTimecode(t)}</span>
          </div>
        </div>

        {/* Subtle seeded grain overlay */}
        {grainTile && (
          <div
            className="pointer-events-none absolute inset-0 z-[90] opacity-[0.032] mix-blend-overlay"
            style={{ backgroundImage: grainTile, backgroundRepeat: 'repeat' }}
          />
        )}
      </div>

      {/* Scrub controls shown only outside ?render */}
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
            value={Math.round((t / DURATION) * 1000)}
            onChange={(e) => {
              setPlaying(false);
              setTime((Number(e.target.value) / 1000) * DURATION);
            }}
            className="flex-1 accent-[#6155F5]"
          />
          <span className="min-w-[112px] text-right text-[#9A9AAA]">
            {t.toFixed(2)} / {DURATION.toFixed(2)}
          </span>
        </div>
      )}
    </div>
  );
}
