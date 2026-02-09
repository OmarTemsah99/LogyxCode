'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  Network,
  Kanban,
  HardDrive,
  Sparkles,
  ShieldCheck,
  GitBranch,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface BentoItemProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  status: 'available' | 'coming-soon';
  size: 'small' | 'medium' | 'large';
  className?: string;
}

const BentoItem: React.FC<BentoItemProps> = ({
  title,
  description,
  icon,
  status,
  size,
  className,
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

const bentoItems: BentoItemProps[] = [
  {
    title: 'Graph View',
    description:
      'Visualize connections between ideas. Your knowledge forms a living network, not isolated files.',
    icon: <Network className="h-6 w-6" />,
    status: 'available',
    size: 'large',
  },
  {
    title: 'Kanban Boards',
    description:
      'Task management integrated with your knowledge graph. Every card is a node.',
    icon: <Kanban className="h-6 w-6" />,
    status: 'available',
    size: 'medium',
  },
  {
    title: 'Local-First',
    description:
      'Your data lives on your device first. No cloud dependency. No latency. Full ownership.',
    icon: <HardDrive className="h-6 w-6" />,
    status: 'available',
    size: 'medium',
  },
  {
    title: 'AI Assistance',
    description:
      'Summarize, structure, and expand your ideas. AI that works with your thinking, not against it.',
    icon: <Sparkles className="h-6 w-6" />,
    status: 'available',
    size: 'medium',
  },
  {
    title: 'End-to-End Encryption',
    description:
      'Your notes are encrypted before they leave your device. Zero-knowledge sync.',
    icon: <ShieldCheck className="h-6 w-6" />,
    status: 'available',
    size: 'large',
  },
  {
    title: 'Git as Source of Truth',
    description:
      'Bi-directional sync with Git repositories. Version control for your knowledge.',
    icon: <GitBranch className="h-6 w-6" />,
    status: 'coming-soon',
    size: 'small',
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
          Security and AI are not luxury features. They are baseline
          infrastructure.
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
