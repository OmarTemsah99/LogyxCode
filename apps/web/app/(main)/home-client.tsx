'use client';

import React from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import FeaturesSection from '@/components/home/FeaturesSection';
import BentoGrid from '@/components/home/BentoGrid';
// import TerminalSnippet from '@/components/home/TerminalSnippet';
import SocialProofSection from '@/components/home/SocialProofSection';
import CTASection from '@/components/home/CTASection';
import MacWindow from '@/components/MacWindow';
import TiltedCard from '@/components/ui/TiltedCard';
import Link from 'next/link';
import { useSession } from '@/lib/auth-client';

const HomePageClient = () => {
  const { data: session } = useSession();
  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col h-full min-h-[calc(100vh-56px)] items-center gap-24 py-14 px-6 lg:px-0">
      {/* Hero Section */}
      <div className="flex flex-col items-center justify-center h-full">
        <h1 className="flex flex-col items-center font-display text-4xl sm:text-5xl md:text-7xl font-bold tracking-tight mb-6 mt-10 md:mt-20 leading-[1.1] text-center">
          <span>Developer-First</span>
          <span className="text-primary">Knowledge System_</span>
        </h1>
        <p className="text-muted-foreground text-lg md:text-xl max-w-2xl text-center leading-relaxed">
          Local-first. End-to-end encrypted. AI-powered. A knowledge system that
          respects your intelligence and your data.
        </p>
        <div className="flex gap-4 mt-8">
          <Button radius={'sm'} size={'lg'} asChild>
            <Link
              href={session ? '/workspace' : '/signup?callbackURL=/workspace'}
            >
              {session ? 'Go to Workspace' : 'Create your workspace now'}
            </Link>
          </Button>
          <Button radius={'sm'} size={'lg'} variant={'bordered'} asChild>
            <Link href="/docs">View Documentation</Link>
          </Button>
        </div>
      </div>

      {/* App Preview Image Section */}
      <TiltedCard
        rotateAmplitude={5}
        scaleOnHover={1.02}
        className="w-full max-w-7xl"
      >
        <MacWindow ratio={18 / 9} title="logyxcode-app-preview.png">
          <Image
            src="/app_hero_image.png"
            alt="LogyxCode app preview showing workspace and knowledge graph"
            fill
            priority
            className="object-contain"
          />
        </MacWindow>
      </TiltedCard>

      {/* Features Section */}
      <FeaturesSection />

      {/* Bento Grid - Core Features */}
      <BentoGrid />

      {/* Terminal Snippet - Technical Credibility */}
      {/* <TerminalSnippet /> */}

      {/* Pricing Section - Hidden for now */}
      {/* <PricingSection /> */}

      {/* Social Proof */}
      <SocialProofSection />

      {/* CTA */}
      <CTASection />
    </div>
  );
};

export default HomePageClient;
