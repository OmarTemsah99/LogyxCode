'use client';

import React from 'react';
import { motion } from 'motion/react';
import { Check, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface PricingTier {
  name: string;
  price: string;
  period?: string;
  description: string;
  features: string[];
  comingSoon?: string[];
  highlight?: boolean;
  cta: string;
}

const pricingTiers: PricingTier[] = [
  {
    name: 'Free',
    price: '$0',
    description: 'For developers exploring the workflow',
    features: [
      'Local-first storage',
      'Graph View + Kanban',
      'Markdown editing',
      'Vim-inspired shortcuts',
      'Basic AI assistance',
      'Local encryption',
    ],
    comingSoon: [],
    cta: 'Get Started',
  },
  {
    name: 'Pro',
    price: '$8',
    period: '/month',
    description: 'For serious note-takers and privacy-conscious users',
    features: [
      'Everything in Free',
      'E2E encrypted sync',
      'Multi-device access',
      'Higher AI limits',
      'Priority performance',
    ],
    comingSoon: ['Git as source of truth', 'Advanced AI workflows'],
    highlight: true,
    cta: 'Start Pro Trial',
  },
  {
    name: 'Team',
    price: '$12',
    period: '/user/month',
    description: 'For small teams and research groups',
    features: [
      'Everything in Pro',
      'Encrypted shared workspaces',
      'Real-time collaboration',
      'Team-wide AI usage',
      'Basic admin controls',
    ],
    comingSoon: ['Granular permissions', 'Shared Git repos', 'Graph insights'],
    cta: 'Contact Sales',
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    description: 'For security-first organizations',
    features: [
      'Self-hosted deployment',
      'Custom authentication',
      'Dedicated support',
      'SLA guarantees',
    ],
    comingSoon: ['SOC2 / ISO compliance', 'Custom AI models', 'Audit logging'],
    cta: 'Contact Us',
  },
];

const PricingCard: React.FC<{ tier: PricingTier }> = ({ tier }) => {
  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className="relative pt-4"
    >
      {tier.highlight && (
        <Badge className="absolute top-0 left-1/2 -translate-x-1/2 z-20">
          Most Popular
        </Badge>
      )}

      <Card
        className={cn(
          'group relative h-full overflow-hidden transition-all duration-300 hover:shadow-2xl hover:shadow-primary/10 border-primary/10 bg-white/5 backdrop-blur-sm',
          tier.highlight && 'border-primary ring-1 ring-primary',
        )}
      >
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

        <CardHeader>
          <CardTitle className="text-xl">{tier.name}</CardTitle>
          <div className="mt-2 flex items-baseline">
            <span className="text-4xl font-bold">{tier.price}</span>
            {tier.period && (
              <span className="ml-1 text-muted-foreground">{tier.period}</span>
            )}
          </div>
          <CardDescription>{tier.description}</CardDescription>
        </CardHeader>

        <CardContent className="flex-1">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Includes at Launch
          </p>
          <ul className="space-y-2">
            {tier.features.map((feature, index) => (
              <li key={index} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          {tier.comingSoon && tier.comingSoon.length > 0 && (
            <>
              <p className="mb-3 mt-6 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Coming Soon
              </p>
              <ul className="space-y-2">
                {tier.comingSoon.map((feature, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-2 text-sm text-muted-foreground"
                  >
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>

        <CardFooter className="relative z-10">
          <Button
            radius="sm"
            size="lg"
            variant={tier.highlight ? 'solid' : 'bordered'}
            className="w-full"
          >
            {tier.cta}
          </Button>
        </CardFooter>

        {/* Decorative blur effect */}
        <div className="absolute -right-4 -bottom-4 h-24 w-24 rounded-full bg-primary/5 blur-3xl group-hover:bg-primary/10 transition-colors duration-500" />
      </Card>
    </motion.div>
  );
};

const PricingSection: React.FC = () => {
  return (
    <section className="w-full max-w-7xl">
      <div className="mb-12 text-center">
        <h2 className="text-3xl font-bold tracking-tight md:text-5xl">
          Simple, <span className="text-primary">honest pricing_</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
          Start free. Upgrade when you need sync, teams, or more AI.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {pricingTiers.map((tier, index) => (
          <PricingCard key={index} tier={tier} />
        ))}
      </div>
    </section>
  );
};

export default PricingSection;
