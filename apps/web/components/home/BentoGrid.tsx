'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from '@/components/ui/card';
import { SUPABASE_MEDIA_BASE } from '@/lib/marketing-media';
import { cn } from '@/lib/utils';
import { motion } from 'motion/react';
import React, { useEffect, useRef } from 'react';

interface LazyLoopVideoProps {
  src: string;
  poster: string;
  ariaLabel: string;
}

const LazyLoopVideo: React.FC<LazyLoopVideoProps> = ({
  src,
  poster,
  ariaLabel,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof window === 'undefined') return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const applyMotionPreference = (matches: boolean) => {
      if (matches) {
        video.pause();
        video.removeAttribute('autoplay');
      } else {
        video.play().catch(() => {
          // Autoplay blocked or not yet loaded
        });
      }
    };

    applyMotionPreference(motionQuery.matches);
    const handleMotionChange = (event: MediaQueryListEvent) => {
      applyMotionPreference(event.matches);
    };
    motionQuery.addEventListener('change', handleMotionChange);

    let observer: IntersectionObserver | null = null;
    if (
      typeof HTMLMediaElement !== 'undefined' &&
      !Object.hasOwn(HTMLMediaElement.prototype, 'loading') &&
      'IntersectionObserver' in window
    ) {
      observer = new IntersectionObserver((entries, obs) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLVideoElement;
            if (!target.src && target.dataset.src) {
              target.src = target.dataset.src;
              target.load();
              if (!motionQuery.matches) {
                target.play().catch(() => {});
              }
            }
            obs.unobserve(target);
          }
        }
      });
      observer.observe(video);
    }

    return () => {
      motionQuery.removeEventListener('change', handleMotionChange);
      observer?.disconnect();
    };
  }, []);

  return (
    <div className="absolute inset-0 px-3.5 py-0 opacity-85 group-hover:opacity-100 transition-opacity duration-300">
      <div className="relative w-full h-full rounded-lg overflow-hidden border border-primary/20 bg-obsidian/60">
        <video
          ref={videoRef}
          src={src}
          data-src={src}
          poster={poster}
          width={1920}
          height={1080}
          preload="metadata"
          autoPlay
          loop
          muted
          playsInline
          aria-label={ariaLabel}
          className="h-full w-full object-cover"
          {...({ loading: 'lazy' } as React.VideoHTMLAttributes<HTMLVideoElement>)}
        />
      </div>
    </div>
  );
};

interface BentoItemProps {
  title: string;
  description: string;
  size: 'small' | 'medium' | 'large';
  className?: string;
  visual?: React.ReactNode;
}

const BentoItem: React.FC<BentoItemProps> = ({
  title,
  description,
  size,
  className,
  visual,
}) => {
  return (
    <motion.div
      whileHover={{ scale: 1.01, y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className={cn(
        size === 'large' && 'md:col-span-2 md:row-span-2',
        size === 'medium' && 'md:col-span-1 md:row-span-1',
        size === 'small' && 'md:col-span-1 md:row-span-1',
        className,
      )}
    >
      <Card className="group relative flex h-full flex-col gap-2.5 py-3.5 overflow-hidden transition-all duration-300 hover:border-primary/50 hover:shadow-2xl hover:shadow-primary/10 border-primary/10 bg-card/60 backdrop-blur-sm">
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

        {/* Visual Content Area */}
        {visual && (
          <div className="relative z-10 flex-1 w-full overflow-hidden min-h-[160px] md:min-h-[190px]">
            {visual}
          </div>
        )}

        <CardContent className="relative z-10 px-3.5 pt-0 pb-0">
          <CardTitle className="mb-1 text-base md:text-lg">{title}</CardTitle>
          <CardDescription className="text-xs sm:text-sm leading-snug">
            {description}
          </CardDescription>
        </CardContent>

        {/* Decorative blur effect */}
        <div className="absolute -right-4 -bottom-4 h-24 w-24 rounded-full bg-primary/5 blur-3xl group-hover:bg-primary/10 transition-colors duration-500" />
      </Card>
    </motion.div>
  );
};

const bentoItems: BentoItemProps[] = [
  {
    title: 'Bidirectional Knowledge Graph',
    description:
      'Explore how RFCs, architecture nodes, and delivery tickets connect across an interactive force-directed graph.',
    size: 'large',
    visual: (
      <LazyLoopVideo
        src={`${SUPABASE_MEDIA_BASE}/loop-graph.mp4`}
        poster={`${SUPABASE_MEDIA_BASE}/poster-graph.png`}
        ariaLabel="Interactive 2D force-directed knowledge graph loop"
      />
    ),
  },
  {
    title: 'BlockNote Engineering Docs',
    description:
      'Rich slash-command RFC editor with @mentions, code blocks, version snapshots, and clean /s/:sid short URLs.',
    size: 'medium',
    visual: (
      <LazyLoopVideo
        src={`${SUPABASE_MEDIA_BASE}/loop-docs.mp4`}
        poster={`${SUPABASE_MEDIA_BASE}/poster-docs.png`}
        ariaLabel="BlockNote engineering RFC editor loop"
      />
    ),
  },
  {
    title: 'Graph-Linked Kanban',
    description:
      'Sprint boards where every ticket links directly to its architecture node and RFC specification.',
    size: 'medium',
    visual: (
      <LazyLoopVideo
        src={`${SUPABASE_MEDIA_BASE}/loop-kanban.mp4`}
        poster={`${SUPABASE_MEDIA_BASE}/poster-kanban.png`}
        ariaLabel="Kanban sprint board linked to documents and canvas nodes"
      />
    ),
  },
  {
    title: '51-Tool MCP Server',
    description:
      'Connect Claude Code, Cursor, or Antigravity via Cloud HTTPS/SSE, stdio, or Desktop Local MCP (127.0.0.1:47321/mcp) to read and mutate your workspace.',
    size: 'medium',
    visual: (
      <LazyLoopVideo
        src={`${SUPABASE_MEDIA_BASE}/loop-mcp.mp4`}
        poster={`${SUPABASE_MEDIA_BASE}/poster-mcp.png`}
        ariaLabel="AI agent calling LogyxCode 51-tool MCP server across Knowledge Graph, Docs, Thoughts Board, and Kanban"
      />
    ),
  },
  {
    title: 'Thoughts Board & Fokeras',
    description:
      'Infinite spatial canvas with rough.js hand-drawn vectors, containers, elbow arrows, and embedded document cards.',
    size: 'large',
    visual: (
      <LazyLoopVideo
        src={`${SUPABASE_MEDIA_BASE}/loop-canvas.mp4`}
        poster={`${SUPABASE_MEDIA_BASE}/poster-canvas.png`}
        ariaLabel="Thoughts Board spatial architecture canvas loop"
      />
    ),
  },
  {
    title: 'Zero Lock-In Portability',
    description:
      'Export any document as Markdown, any canvas as SVG or JSON scene files, and share read-only public links in one click.',
    size: 'medium',
    visual: (
      <div className="flex h-full flex-wrap items-center justify-center gap-2 px-4 py-4 font-mono text-xs">
        <span className="rounded-md border border-border/60 bg-background/60 px-2.5 py-1 text-foreground">
          RFC.md
        </span>
        <span className="rounded-md border border-border/60 bg-background/60 px-2.5 py-1 text-foreground">
          board.svg
        </span>
        <span className="rounded-md border border-border/60 bg-background/60 px-2.5 py-1 text-foreground">
          scene.json
        </span>
        <span className="rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-primary">
          /share/[token]
        </span>
      </div>
    ),
  },
];

const BentoGrid: React.FC = () => {
  return (
    <section className="mx-auto w-full max-w-7xl">
      <div className="mb-12 text-center">
        <h2 className="text-3xl font-bold tracking-tight md:text-5xl">
          Built for <span className="text-primary">systems engineering_</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
          Specs, spatial architecture canvases, sprint boards, and AI coding
          agents—connected in one dependency graph.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:grid-rows-3">
        {bentoItems.map((item, index) => (
          <BentoItem key={index} {...item} />
        ))}
      </div>
    </section>
  );
};

export default BentoGrid;
