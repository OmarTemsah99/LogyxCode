import React from 'react';
import FeaturesSection from '@/components/home/FeaturesSection';
import BentoGrid from '@/components/home/BentoGrid';

export const metadata = {
  title: 'Features | LogyxCode',
  description: 'Discover the powerful features of LogyxCode knowledge system.',
  alternates: {
    canonical: '/features',
  },
};

const FeaturesPage = () => {
  return (
    <div className="container mx-auto py-20 px-6">
      <div className="text-center mb-16">
        <h1 className="text-4xl md:text-6xl font-bold mb-6">
          Built for Modern Developers
        </h1>
        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
          Every tool you need to manage your technical knowledge, documents, and
          projects in one place.
        </p>
      </div>

      <FeaturesSection />

      <div className="mt-24">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold">Deep Integration & Workflow</h2>
        </div>
        <BentoGrid />
      </div>
    </div>
  );
};

export default FeaturesPage;
