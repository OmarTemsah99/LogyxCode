import { Button } from '@/components/ui/button';
import { ModeToggle } from '@/components/ui/ModeToggle';
import React from 'react';

const HomePage = () => {
  return (
    <div className="w-full flex flex-col gap-2">
      <div className="flex flex-row gap-2">
        <div>HomePage</div>
        <ModeToggle />
      </div>
      <Button variant="outline" size="lg">
        Click Me
      </Button>
    </div>
  );
};

export default HomePage;
