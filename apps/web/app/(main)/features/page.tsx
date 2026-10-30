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
    <div className="container mx-auto flex max-w-7xl flex-col items-center py-24 px-6">
      <div className="mb-16 text-center">
        <h1 className="mb-6 text-4xl font-bold md:text-6xl">
          Built for Systems Engineers &amp; AI Agents
        </h1>
        <p className="mx-auto max-w-2xl text-xl text-muted-foreground">
          Unite your engineering RFCs, spatial architecture canvases, Kanban
          sprint boards, and Model Context Protocol (MCP) tools in one
          dependency graph.
        </p>
      </div>

      <FeaturesSection />

      <div className="mt-24 flex w-full flex-col items-center">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold">Deep Integration &amp; Workflow</h2>
        </div>
        <BentoGrid />
      </div>
    </div>
  );
};

export default FeaturesPage;
