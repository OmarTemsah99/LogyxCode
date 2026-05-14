'use client';

import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  Brain,
  Database,
  FileText,
  Kanban,
  Network,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import Image from 'next/image';
import React, { useState } from 'react';

interface BentoItemProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  status: 'available' | 'coming-soon';
  size: 'small' | 'medium' | 'large';
  className?: string;
  visual?: React.ReactNode;
}

const BentoItem: React.FC<BentoItemProps> = ({
  title,
  description,
  icon,
  status,
  size,
  className,
  visual,
}) => {
  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className={cn(
        size === 'large' && 'md:col-span-2 md:row-span-2',
        size === 'medium' && 'md:col-span-1 md:row-span-1',
        size === 'small' && 'md:col-span-1 md:row-span-1',
        className,
      )}
    >
      <Card className="group relative h-full overflow-hidden transition-all duration-300 hover:border-primary/50 hover:shadow-2xl hover:shadow-primary/10 border-primary/10 bg-white/5 backdrop-blur-sm">
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

        {/* Status Badge */}
        <div className="absolute right-4 top-4 z-10">
          <Badge variant={status === 'coming-soon' ? 'outline' : 'secondary'}>
            {status === 'coming-soon' ? 'Coming Soon' : 'Available'}
          </Badge>
        </div>

        <CardHeader className="relative z-10 pb-2">
          {/* Icon */}
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            {icon}
          </div>
        </CardHeader>

        {/* Visual Content Area */}
        {visual && (
          <div className="relative flex-1 w-full overflow-hidden min-h-[120px] md:min-h-[160px]">
            {visual}
          </div>
        )}

        <CardContent className="relative z-10 mt-auto">
          <CardTitle className="mb-2 text-lg">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardContent>

        {/* Decorative blur effect */}
        <div className="absolute -right-4 -bottom-4 h-24 w-24 rounded-full bg-primary/5 blur-3xl group-hover:bg-primary/10 transition-colors duration-500" />
      </Card>
    </motion.div>
  );
};

const PlayableGraph = () => {
  const [hoveredNode, setHoveredNode] = useState<number | null>(null);
  const nodes = [
    { id: 0, x: 0, y: 0, level: 0 },
    // Level 1
    { id: 1, x: 45, y: -35, level: 1, parentId: 0 },
    { id: 2, x: 55, y: 25, level: 1, parentId: 0 },
    { id: 3, x: -40, y: 40, level: 1, parentId: 0 },
    { id: 4, x: -55, y: -20, level: 1, parentId: 0 },
    { id: 5, x: 5, y: 55, level: 1, parentId: 0 },
    // Level 2
    { id: 6, x: 80, y: -65, level: 2, parentId: 1 },
    { id: 7, x: 25, y: -80, level: 2, parentId: 1 },
    { id: 8, x: 95, y: 15, level: 2, parentId: 2 },
    { id: 9, x: 85, y: 65, level: 2, parentId: 2 },
    { id: 10, x: -30, y: 90, level: 2, parentId: 3 },
    { id: 11, x: -75, y: 70, level: 2, parentId: 3 },
    { id: 12, x: -95, y: -5, level: 2, parentId: 4 },
    { id: 13, x: -85, y: -55, level: 2, parentId: 4 },
    { id: 14, x: -10, y: -90, level: 2, parentId: 5 },
    { id: 15, x: 50, y: 85, level: 2, parentId: 5 },
  ];

  return (
    <div className="absolute inset-0 flex items-center justify-center p-8">
      <div className="relative w-full h-full max-w-[200px] max-h-[200px]">
        {nodes.map((node) => {
          const parentNode = nodes.find((n) => n.id === node.parentId);
          return (
            <React.Fragment key={node.id}>
              {/* Line to parent */}
              {parentNode && (
                <motion.div
                  className="absolute top-1/2 left-1/2 w-px bg-primary/20 origin-top-left"
                  animate={{
                    height: Math.sqrt(
                      (node.x - parentNode!.x) ** 2 +
                        (node.y - parentNode!.y) ** 2,
                    ),
                    rotate:
                      Math.atan2(
                        node.y - parentNode!.y,
                        node.x - parentNode!.x,
                      ) *
                        (180 / Math.PI) -
                      90,
                    x: parentNode!.x,
                    y: parentNode!.y,
                    opacity:
                      hoveredNode === node.id || hoveredNode === parentNode!.id
                        ? 0.6
                        : 0.2,
                  }}
                />
              )}
              {/* The Node */}
              <motion.div
                className={cn(
                  'absolute top-1/2 left-1/2 rounded-full cursor-pointer transition-colors z-20',
                  node.level === 0 &&
                    'bg-primary w-8 h-8 shadow-[0_0_20px_rgba(var(--primary),0.5)]',
                  node.level === 1 && 'bg-primary/70 hover:bg-primary w-4 h-4',
                  node.level === 2 && 'bg-primary/40 hover:bg-primary w-2 h-2',
                )}
                style={{
                  x: node.x,
                  y: node.y,
                  translateX: '-50%',
                  translateY: '-50%',
                }}
                whileHover={{ scale: 1.5 }}
                onMouseEnter={() => setHoveredNode(node.id)}
                onMouseLeave={() => setHoveredNode(null)}
              >
                {node.level === 0 && (
                  <div className="absolute inset-0 rounded-full bg-primary animate-ping opacity-30" />
                )}
              </motion.div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

const bentoItems: BentoItemProps[] = [
  {
    title: 'Graph View',
    description:
      'Explore your knowledge through an interactive network. Connections reveal patterns hidden in flat files.',
    icon: <Network className="h-6 w-6" />,
    status: 'available',
    size: 'large',
    visual: <PlayableGraph />,
  },
  {
    title: 'Block Editor',
    description:
      'Modern writing experience with slash commands and block-level control.',
    icon: <FileText className="h-6 w-6" />,
    status: 'available',
    size: 'medium',
  },
  {
    title: 'Kanban Board',
    description:
      'Track progress across projects with cards that link back to your graph.',
    icon: <Kanban className="h-6 w-6" />,
    status: 'available',
    size: 'medium',
  },
  {
    title: 'MCP',
    description:
      'Intelligent AI agents that contextually understand your entire workspace.',
    icon: <Sparkles className="h-6 w-6" />,
    status: 'coming-soon',
    size: 'medium',
  },
  {
    title: 'Fokera (Thoughts Board)',
    description:
      'Capture rapid-fire thoughts and organize them into actionable systems.',
    icon: <Brain className="h-6 w-6" />,
    status: 'available',
    size: 'large',
    visual: (
      <div className="absolute inset-0 p-4 opacity-60 group-hover:opacity-100 transition-opacity">
        <div className="relative w-full h-full rounded-lg overflow-hidden border border-primary/20">
          <Image
            src="/fokera.png"
            alt="Fokera thoughts board"
            fill
            className="object-cover"
          />
        </div>
      </div>
    ),
  },
  {
    title: 'Run Locally',
    description:
      'Full database ownership. Deploy your own instance with Supabase or PostgreSQL.',
    icon: <Database className="h-6 w-6" />,
    status: 'coming-soon',
    size: 'medium',
  },
];

const BentoGrid: React.FC = () => {
  return (
    <section className="w-full max-w-7xl">
      <div className="mb-12 text-center">
        <h2 className="text-3xl font-bold tracking-tight md:text-5xl">
          Built for <span className="text-primary">serious work_</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
          A knowledge system designed for speed, privacy, and system-level
          thinking.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:grid-rows-3">
        {bentoItems.map((item, index) => (
          <BentoItem key={index} {...item} />
        ))}
      </div>
    </section>
  );
};

export default BentoGrid;
