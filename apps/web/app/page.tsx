import React from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import FeaturesSection from '@/components/home/FeaturesSection';
import MacWindow from '@/components/MacWindow';
import TiltedCard from '@/components/ui/TiltedCard';

const HomePage = () => {
  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col h-full min-h-[calc(100vh-56px)] items-center gap-20 py-14 px-6 lg:px-0">
      <div className="flex flex-col items-center justify-center h-full">
        <h1 className="flex flex-col items-center font-display text-4xl sm:text-5xl md:text-7xl font-bold tracking-tight mb-6 mt-10 md:mt-20 leading-[1.1] text-center">
          <span>The Collaborative OS</span>
          <span className="text-primary">for Developers_</span>
        </h1>
        <p className="text-muted-foreground text-lg md:text-xl max-w-2xl text-center leading-relaxed">
          LogyxCode is a markdown-based note taking application. It&apos;s a
          simple and easy to use platform that allows you to create and manage
          notes in a secure and private environment.
        </p>
        <div className="flex gap-4 mt-6">
          <Button radius={'sm'} size={'lg'}>
            Get Started for free
          </Button>
          <Button radius={'sm'} size={'lg'} variant={'bordered'}>
            Learn More
          </Button>
        </div>
      </div>
      <div className="relative w-full aspect-video">
        <TiltedCard rotateAmplitude={5} scaleOnHover={1.02}>
          <MacWindow>
            <Image
              src="/Frame.webp"
              alt="App preview"
              width={1920}
              height={1080}
              priority
              className="object-cover"
            />
          </MacWindow>
        </TiltedCard>
      </div>
      <FeaturesSection />
    </div>
  );
};

export default HomePage;
