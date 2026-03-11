'use client';

import React, { useState } from 'react';
import LogyxLoader from '@/components/Loaders/LogyxLoader'; // Adjust path as needed

export default function LoaderDemo() {
  const [mode, setMode] = useState<'none' | 'auto' | 'controlled'>('none');
  const [isLoading, setIsLoading] = useState(false);

  const triggerAuto = () => {
    setMode('auto');
  };

  const triggerControlled = () => {
    setMode('controlled');
    setIsLoading(true);
    // Simulate an API call or app initialization
    setTimeout(() => {
      setIsLoading(false);
    }, 4000); // Loader will stay for 4s + fade out time
  };

  const handleDone = () => {
    console.log('Loader animation and fade-out finished.');
    setMode('none');
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white flex flex-col items-center justify-center p-8">
      <div className="max-w-md w-full space-y-8 text-center">
        <h1 className="text-4xl font-bold tracking-tighter text-[#a855d4]">
          Logyx UI Lab
        </h1>
        <p className="text-gray-400">
          Select a loading state to preview the SVG path-draw sequence.
        </p>

        <div className="grid grid-cols-1 gap-4">
          <button
            onClick={triggerAuto}
            className="px-6 py-4 bg-[#1a1a1a] border border-[#3d2450] hover:border-[#872eb9] transition-all rounded-xl text-left group"
          >
            <div className="font-bold text-[#c084e8]">Auto-Hide Mode</div>
            <div className="text-xs text-gray-500">
              Dismisses automatically after the 2.2s draw cycle.
            </div>
          </button>

          <button
            onClick={triggerControlled}
            className="px-6 py-4 bg-[#1a1a1a] border border-[#3d2450] hover:border-[#872eb9] transition-all rounded-xl text-left group"
          >
            <div className="font-bold text-[#c084e8]">Controlled Mode (4s)</div>
            <div className="text-xs text-gray-500">
              Stays visible until the async task completes.
            </div>
          </button>
        </div>

        <div className="pt-10">
          <p className="text-[10px] uppercase tracking-[0.3em] text-gray-600">
            Current Status: {mode === 'none' ? 'Ready' : 'Running Loader...'}
          </p>
        </div>
      </div>

      {/* --- The Loader Instances --- */}

      {mode === 'auto' && <LogyxLoader autoHide={true} onDone={handleDone} />}

      {mode === 'controlled' && (
        <LogyxLoader
          isLoading={isLoading}
          onDone={handleDone}
          size={200} // Custom size example
        />
      )}
    </div>
  );
}
