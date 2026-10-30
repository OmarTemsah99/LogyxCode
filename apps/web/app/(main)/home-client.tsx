'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Play, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import FeaturesSection from '@/components/home/FeaturesSection';
import BentoGrid from '@/components/home/BentoGrid';
import TerminalSnippet from '@/components/home/TerminalSnippet';
import PricingSection from '@/components/home/PricingSection';
import SocialProofSection from '@/components/home/SocialProofSection';
import CTASection from '@/components/home/CTASection';
import MacWindow from '@/components/MacWindow';
import TiltedCard from '@/components/ui/TiltedCard';
import Link from 'next/link';
import { useSession } from '@/lib/auth-client';

const HomePageClient = () => {
  const { data: session } = useSession();
  const [showLaunchTour, setShowLaunchTour] = useState(false);

  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col h-full min-h-[calc(100vh-56px)] items-center gap-24 py-14 px-6 lg:px-0">
      {/* Hero Section */}
      <div className="flex flex-col items-center justify-center h-full">
        <Badge
          variant="secondary"
          className="mt-6 md:mt-14 mb-4 gap-1.5 px-3 py-1 font-mono text-xs"
        >
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span>Thoughts Board Canvas + 34-Tool MCP Server Now Live</span>
        </Badge>
        <h1 className="flex flex-col items-center font-display text-4xl sm:text-5xl md:text-7xl font-bold tracking-tight mb-6 leading-[1.1] text-center">
          <span>Connected Engineering &</span>
          <span className="text-primary">AI-Agent Workspace_</span>
        </h1>
        <p className="text-muted-foreground text-lg md:text-xl max-w-3xl text-center leading-relaxed">
          Eliminate Three-Tool Drift. Write RFCs in BlockNote, map systems on the
          Thoughts Board canvas, and ship Kanban tickets in one bidirectional
          dependency graph—natively wired to Claude Code, Cursor, and Antigravity
          via 34 MCP tools.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4 mt-8">
          <Button radius={'sm'} size={'lg'} asChild>
            <Link
              href={session ? '/workspace' : '/signup?callbackURL=/workspace'}
            >
              {session ? 'Go to Workspace' : 'Start 14-Day Pro Trial'}
            </Link>
          </Button>
          <Button radius={'sm'} size={'lg'} variant={'bordered'} asChild>
            <Link href="/canvas-playground">Try Live Canvas (No Login)</Link>
          </Button>
          <Button
            radius={'sm'}
            size={'lg'}
            variant={'ghost'}
            onClick={() => setShowLaunchTour((prev) => !prev)}
            className="gap-2"
          >
            <Play className="h-4 w-4 text-primary" />
            {showLaunchTour ? 'Show App Preview' : 'Watch Product Tour'}
          </Button>
        </div>
      </div>

      {/* App Preview Image / Product Launch Video Section */}
      <TiltedCard
        rotateAmplitude={showLaunchTour ? 0 : 5}
        scaleOnHover={showLaunchTour ? 1 : 1.02}
        className="w-full max-w-7xl"
      >
        <MacWindow
          ratio={showLaunchTour ? 16 / 9 : 2558 / 1272}
          title={
            showLaunchTour
              ? 'logyxcode-product-tour.mp4'
              : 'logyxcode-app-preview.png'
          }
        >
          {showLaunchTour ? (
            <video
              src="/media/launch-tour.mp4"
              poster="/app_hero_image.png"
              width={1280}
              height={720}
              controls
              autoPlay
              playsInline
              className="h-full w-full object-contain bg-black"
            />
          ) : (
            <div className="relative h-full w-full group">
              <Image
                src="/app_hero_image.png"
                alt="LogyxCode connected workspace showing BlockNote RFCs, Thoughts Board canvas, and knowledge graph"
                fill
                priority
                className="object-cover"
              />
              <button
                type="button"
                onClick={() => setShowLaunchTour(true)}
                aria-label="Play LogyxCode product launch video"
                className="absolute bottom-4 right-4 z-20 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-black/80 px-4 py-2 text-xs font-mono text-white shadow-lg backdrop-blur-md transition-transform hover:scale-105 hover:border-primary"
              >
                <Play className="h-3.5 w-3.5 fill-primary text-primary" />
                Play Product Tour
              </button>
            </div>
          )}
        </MacWindow>
      </TiltedCard>

      {/* Features Section */}
      <FeaturesSection />

      {/* Bento Grid - Core Features */}
      <BentoGrid />

      {/* Terminal Snippet - MCP & CLI Technical Credibility */}
      <TerminalSnippet />

      {/* Pricing Section */}
      <PricingSection />

      {/* Social Proof */}
      <SocialProofSection />

      {/* CTA */}
      <CTASection />
    </div>
  );
};

export default HomePageClient;
