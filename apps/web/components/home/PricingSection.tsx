'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Sparkles } from 'lucide-react';
import Link from 'next/link';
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
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

interface PricingTier {
  name: string;
  monthlyPrice: string;
  annualPrice: string;
  period?: string;
  annualSubtext?: string;
  description: string;
  features: string[];
  comingSoon?: string[];
  highlight?: boolean;
  badgeText?: string;
  cta: string;
  href: string;
}

const pricingTiers: PricingTier[] = [
  {
    name: 'Starter',
    monthlyPrice: '$0',
    annualPrice: '$0',
    period: '/forever',
    annualSubtext: 'Includes 14-day full Pro trial (no card required)',
    description:
      'For individual developers exploring connected RFCs, system diagrams, and MCP context.',
    features: [
      'Up to 2 active projects & 25 documents',
      'Personal Thoughts Board (up to 150 elements/board)',
      '2D Force-Directed Knowledge Graph',
      '1 Kanban board (up to 50 active tickets)',
      '1 lyx_live_ API key (Read & Search MCP tools, 100 req/day)',
      '7-day document version history & 100 MB storage',
      'Markdown (.md) & PNG export',
    ],
    comingSoon: [],
    cta: 'Start Free',
    href: '/signup?callbackURL=/workspace',
  },
  {
    name: 'Pro',
    monthlyPrice: '$12',
    annualPrice: '$10',
    period: '/month',
    annualSubtext: 'Billed $120/year (2 months free)',
    description:
      'For solo systems engineers and AI coding agents shipping production software.',
    features: [
      'Unlimited projects, documents, boards & tickets',
      'All 51 Read + Write MCP tools (create/update docs, boards & tickets)',
      '5,000 MCP requests/day & up to 5 lyx_live_ API keys',
      'Public shareable board links (/share/[token])',
      'Clean Vector (.svg) & Scene (.json) export',
      '90-day version history & 10 GB storage',
      'Up to 3 read-only guest viewers',
    ],
    comingSoon: ['Git repository webhook sync'],
    cta: 'Start 14-Day Pro Trial',
    href: '/signup?callbackURL=/workspace',
  },
  {
    name: 'Team',
    monthlyPrice: '$18',
    annualPrice: '$15',
    period: '/seat/month',
    annualSubtext: 'Billed $180/seat/year (2 months free)',
    description:
      'For startup & product engineering teams (2–50 seats) eliminating Three-Tool Drift.',
    features: [
      'Everything in Pro',
      'Unlimited organization members (Owner, Admin, Member roles)',
      'Real-time multi-cursor Team Thoughts Boards (boardOps + boardPresence)',
      'Shared Kanban with multi-assignees, watchers, comments & attachments',
      'Pooled 25,000 MCP requests/day (20 API keys/seat)',
      '1-year block-level audit log & version history',
      '25 GB/seat storage & unlimited guest viewers',
    ],
    comingSoon: ['Linear & GitHub PR bidirectional sync'],
    highlight: true,
    badgeText: 'Most Popular',
    cta: 'Start 14-Day Team Trial',
    href: '/signup?callbackURL=/workspace',
  },
  {
    name: 'Enterprise',
    monthlyPrice: 'Custom',
    annualPrice: 'Custom',
    annualSubtext: 'Annual contract · Custom seat tiers',
    description:
      'For security-first engineering organizations requiring dedicated or self-hosted control.',
    features: [
      'Self-hosted Docker or dedicated Render + Supabase deployment',
      'Custom MCP rate limits & IP allowlisting',
      'Unlimited audit history & custom retention policies',
      'Dedicated solutions engineer & priority SLA',
    ],
    comingSoon: ['SAML 2.0 / OIDC SSO', 'SOC 2 Type II compliance report'],
    cta: 'Contact Architecture Team',
    href: 'mailto:logyxcode@gmail.com',
  },
];

const PricingCard: React.FC<{ tier: PricingTier; isAnnual: boolean }> = ({
  tier,
  isAnnual,
}) => {
  const displayedPrice = isAnnual ? tier.annualPrice : tier.monthlyPrice;

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className="relative pt-4"
    >
      {tier.highlight && (
        <Badge className="absolute top-0 left-1/2 -translate-x-1/2 z-20">
          {tier.badgeText ?? 'Most Popular'}
        </Badge>
      )}

      <Card
        className={cn(
          'group relative flex h-full flex-col overflow-hidden transition-all duration-300 hover:shadow-2xl hover:shadow-primary/10 border-primary/10 bg-card/60 backdrop-blur-sm',
          tier.highlight && 'border-primary ring-1 ring-primary',
        )}
      >
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

        <CardHeader>
          <CardTitle className="text-xl">{tier.name}</CardTitle>
          <div className="mt-2 flex items-baseline">
            <span className="text-4xl font-bold">{displayedPrice}</span>
            {tier.period && (
              <span className="ml-1 text-sm text-muted-foreground">
                {tier.period}
              </span>
            )}
          </div>
          {tier.annualSubtext && (
            <p className="text-xs font-mono text-primary/90 mt-1">
              {isAnnual || tier.name === 'Starter' || tier.name === 'Enterprise'
                ? tier.annualSubtext
                : 'Billed monthly · Switch to annual for 2 months free'}
            </p>
          )}
          <CardDescription className="mt-2">{tier.description}</CardDescription>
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
                On Roadmap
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

        <CardFooter className="relative z-10 mt-auto">
          <Button
            radius="sm"
            size="lg"
            variant={tier.highlight ? 'solid' : 'bordered'}
            className="w-full"
            asChild
          >
            <Link href={tier.href}>{tier.cta}</Link>
          </Button>
        </CardFooter>

        {/* Decorative blur effect */}
        <div className="absolute -right-4 -bottom-4 h-24 w-24 rounded-full bg-primary/5 blur-3xl group-hover:bg-primary/10 transition-colors duration-500" />
      </Card>
    </motion.div>
  );
};

const PricingSection: React.FC = () => {
  const [isAnnual, setIsAnnual] = useState(true);

  return (
    <section id="pricing" className="w-full max-w-7xl scroll-mt-24">
      <div className="mb-10 text-center">
        <h2 className="text-3xl font-bold tracking-tight md:text-5xl">
          Simple, <span className="text-primary">honest pricing_</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
          Replace your disconnected doc wiki, diagram tool, and ticket tracker
          for less than the cost of one legacy SaaS seat.
        </p>

        <div className="mx-auto mt-6 flex max-w-2xl flex-col items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-center sm:flex-row sm:text-left">
          <Badge className="shrink-0 font-mono text-[10px] uppercase tracking-wider">
            Open Beta
          </Badge>
          <p className="text-xs leading-relaxed text-foreground">
            All Cloud &amp; Desktop features are free during Early Access — no
            credit card required. Planned post-beta tiers are shown below for
            transparency (Local Desktop stays free forever).
          </p>
        </div>

        {/* Billing Cycle Toggle */}
        <div className="mt-8 inline-flex items-center gap-3 rounded-lg border border-border/60 bg-card/60 px-4 py-2 backdrop-blur-sm">
          <span
            className={cn(
              'text-sm font-medium transition-colors',
              !isAnnual ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            Monthly
          </span>

          <Switch
            id="billing-cycle-switch"
            checked={isAnnual}
            onCheckedChange={setIsAnnual}
            aria-label="Toggle annual billing (save 17%)"
          />

          <Label
            htmlFor="billing-cycle-switch"
            className={cn(
              'cursor-pointer text-sm font-medium transition-colors',
              isAnnual ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            Annual
          </Label>
          <Badge variant="secondary" className="text-xs font-mono">
            Save 17% (2 months free)
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {pricingTiers.map((tier, index) => (
          <PricingCard key={index} tier={tier} isAnnual={isAnnual} />
        ))}
      </div>
    </section>
  );
};

export default PricingSection;
