import React from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import FeaturesSection from '@/components/home/FeaturesSection';

const HomePage = () => {
  return (
    <div className="flex flex-col h-full min-h-[calc(100vh-56px)] items-center gap-10 pt-14">
      <div className="flex flex-col items-center justify-center h-full">
        <h1 className="flex flex-col items-center font-display text-5xl md:text-7xl font-bold tracking-tight mb-6 mt-20 leading-[1.1]">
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
      <Image src="/AppPreviewImage.png" alt="Hero" width={1000} height={1000} />
      <FeaturesSection />
    </div>
  );
};

export default HomePage;
