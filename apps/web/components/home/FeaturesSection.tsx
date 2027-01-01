import React from 'react';
import { Network, Kanban, Workflow, Terminal } from 'lucide-react';
import FeaturesCard from './FeaturesCard';

const features = [
  {
    title: 'Blast-Radius Graph',
    description:
      'Type [[ to link RFCs, schemas, and runbooks. Inspect every upstream and downstream dependency in an interactive 2D force-directed graph before touching production.',
    icon: <Network className="h-6 w-6" />,
  },
  {
    title: 'Thoughts Board Canvas',
    description:
      'Map system architecture on a 60fps hand-drawn spatial canvas with nested collapsible Thought Bubbles, Fokera cards, and live multi-cursor collaboration.',
    icon: <Workflow className="h-6 w-6" />,
  },
  {
    title: 'Cross-Linked Kanban',
    description:
      'Bind sprint tickets directly to BlockNote RFCs and spatial canvas nodes so your backlog, specs, and diagrams share one live dependency graph.',
    icon: <Kanban className="h-6 w-6" />,
  },
  {
    title: '51-Tool MCP Server',
    description:
      'Connect Claude Code, Cursor, or Antigravity via Cloud lyx_live_ API keys or Desktop Local MCP (127.0.0.1:47321/mcp) to read specs, update boards, and move tickets.',
    icon: <Terminal className="h-6 w-6" />,
  },
];

const FeaturesSection = () => {
  return (
    <section className="mx-auto w-full max-w-7xl flex flex-col items-center justify-center gap-10">
      <div className="text-center">
        <h2 className="text-3xl md:text-5xl font-bold tracking-tight">
          Stop syncing three tools.{' '}
          <span className="text-primary">Ship in one_</span>
        </h2>
        <p className="text-muted-foreground text-lg max-w-2xl mx-auto mt-3">
          When an engineer updates a rate limit or service boundary in the RFC,
          your architecture canvas, sprint backlog, and AI coding agent see the
          change immediately.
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
