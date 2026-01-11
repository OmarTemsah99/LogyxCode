import React from 'react';
import NavBar from '@/components/NavBar';

const HomePage = () => {
  return (
    <div className="w-full flex flex-col gap-2 mx-auto">
      <NavBar />
      <div>HomePage</div>
    </div>
  );
};

export default HomePage;
