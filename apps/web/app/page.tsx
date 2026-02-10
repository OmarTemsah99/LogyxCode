import React from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import FeaturesSection from '@/components/home/FeaturesSection';
import BentoGrid from '@/components/home/BentoGrid';
import TerminalSnippet from '@/components/home/TerminalSnippet';
import PricingSection from '@/components/home/PricingSection';
import SocialProofSection from '@/components/home/SocialProofSection';
import CTASection from '@/components/home/CTASection';
import MacWindow from '@/components/MacWindow';
import TiltedCard from '@/components/ui/TiltedCard';

const HomePage = () => {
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
          <Button radius={'sm'} size={'lg'}>
            Get Started Free
          </Button>
          <Button radius={'sm'} size={'lg'} variant={'bordered'}>
            View Documentation
          </Button>
        </div>
      </div>

      {/* App Preview Image Section */}
      <TiltedCard
        rotateAmplitude={5}
        scaleOnHover={1.02}
        className="w-full max-w-7xl"
      >
        <MacWindow ratio={16 / 10} title="logyxcode-app-preview.webp">
          <Image
            src="/Frame.webp"
            alt="LogyxCode app preview showing graph view and editor"
            width={1920}
            height={1080}
            priority
            className="object-cover"
          />
        </MacWindow>
      </TiltedCard>

      {/* Features Section */}
      <FeaturesSection />

      {/* Bento Grid - Core Features */}
      <BentoGrid />

      {/* Terminal Snippet - Technical Credibility */}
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

export default HomePage;
