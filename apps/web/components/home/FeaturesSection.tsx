import React from 'react';
import { Network, LayoutDashboard, Users, Code2 } from 'lucide-react';
import FeaturesCard from './FeaturesCard';

const features = [
  {
    title: 'Graph View',
    description:
      'Visualize your knowledge graph. Interconnect notes just like your brain works. See the hidden connections between your ideas.',
    icon: <Network className="h-6 w-6" />,
  },
  {
    title: 'Kanban Boards',
    description:
      'Manage your project flow. Agile task management integrated directly with your documentation for seamless productivity.',
    icon: <LayoutDashboard className="h-6 w-6" />,
  },
  {
    title: 'Team Collaboration',
    description:
      'Real-time editing and sync. Built for high-performance teams to build, share, and iterate together without friction.',
    icon: <Users className="h-6 w-6" />,
  },
  {
    title: 'Developer-First',
    description:
      'Markdown-powered, keyboard shortcuts, and API-first philosophy. Built by devs, for devs who value speed and flexibility.',
    icon: <Code2 className="h-6 w-6" />,
  },
];

const FeaturesSection = () => {
  return (
    <section className="w-full max-w-7xl flex flex-col items-center justify-center gap-10 p-6">
      <div className="text-center">
        <h2 className="text-3xl md:text-5xl font-bold tracking-tight">
          Built for the modern <span className="text-primary">workflow_</span>
        </h2>
        <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
          Everything you need to manage your knowledge, team, and projects in
          one powerful, developer-centric platform.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {features.map((feature, index) => (
          <FeaturesCard
            key={index}
            title={feature.title}
            description={feature.description}
            icon={feature.icon}
          />
        ))}
      </div>
    </section>
  );
};

export default FeaturesSection;
