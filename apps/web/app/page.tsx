import React from 'react';
import NavBar from '@/components/NavBar';
import Image from 'next/image';
import { Button } from '@/components/ui/button';

const HomePage = () => {
  return (
    <div className="flex flex-col min-h-screen items-center">
      <NavBar />
      <div className="flex flex-col items-center justify-center h-full">
        <h1 className="flex flex-col items-center font-display text-5xl md:text-7xl font-bold tracking-tight mb-6 mt-20 leading-[1.1]">
          Where Notes <br />
          <span>
            Meet <span className="text-primary">Logic</span>
          </span>
        </h1>
        <p className="text-muted-foreground text-lg max-w-xl text-center">
          LogyxCode is a platform for creating and managing notes. It is a
          simple and easy to use platform that allows you to create and manage
          notes in a secure and private environment.
        </p>
        <div className="flex gap-4 mt-6">
          <Button radius={'sm'} size={'lg'}>Get Started for free</Button>
          <Button radius={'sm'} size={'lg'} variant={'bordered'}>Learn More</Button>
        </div>
      </div>
      <Image
        src="/AppPreviewImage.png"
        alt="Hero"
        width={1000}
        height={1000}
      />
    </div>
  );
};

export default HomePage;
