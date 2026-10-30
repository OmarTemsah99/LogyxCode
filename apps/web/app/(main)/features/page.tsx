import React from 'react';
import FeaturesSection from '@/components/home/FeaturesSection';
import BentoGrid from '@/components/home/BentoGrid';

export const metadata = {
  title: 'Features | LogyxCode Connected Engineering & AI-Agent Workspace',
  description:
    'Explore LogyxCode features: BlockNote RFC editor, Thoughts Board spatial canvas, 2D force-directed knowledge graph, Kanban sprint boards, and 34-tool MCP server.',
  alternates: {
    canonical: '/features',
  },
};

const FeaturesPage = () => {
  return (
    <div className="container mx-auto py-20 px-6">
      <div className="text-center mb-16">
        <h1 className="text-4xl md:text-6xl font-bold mb-6">
          Built for Systems Engineers & AI Agents
        </h1>
        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
          Unite your engineering RFCs, spatial architecture canvases, Kanban
          sprint boards, and Model Context Protocol (MCP) tools in one
          dependency graph.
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
