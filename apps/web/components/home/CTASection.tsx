'use client';

import React from 'react';
import { motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ShieldCheck, Zap, Lock } from 'lucide-react';
import Link from 'next/link';
import { useSession } from '@/lib/auth-client';

const CTASection: React.FC = () => {
  const { data: session } = useSession();

  return (
    <section className="w-full">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5 }}
      >
        <Card className="group relative overflow-hidden rounded-2xl transition-all duration-300 hover:shadow-2xl hover:shadow-primary/10 border-primary/10 bg-white/5 backdrop-blur-sm">
          {/* Background Gradient */}
          <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-primary/10" />

          <CardContent className="relative z-10 px-6 py-16 text-center md:px-12 md:py-24">
            {/* Icons Row */}
            <div className="mb-8 flex items-center justify-center gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                <Lock className="h-5 w-5 text-primary" />
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/20">
                <ShieldCheck className="h-6 w-6 text-primary" />
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                <Zap className="h-5 w-5 text-primary" />
              </div>
            </div>

            {/* Headline */}
            <h2 className="mx-auto max-w-3xl text-3xl font-bold tracking-tight md:text-5xl">
              Your knowledge.
              <br />
              Your device.
              <br />
              <span className="text-primary">Your rules_</span>
            </h2>

            {/* Subtext */}
            <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
              Start with local-first storage. Add encrypted sync when you need
              it. Scale to teams without compromising privacy.
            </p>

            {/* CTA Buttons */}
            <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Button
                radius="sm"
                size="lg"
                className="w-full sm:w-auto"
                asChild
              >
                <Link
                  href={
                    session ? '/workspace' : '/signup?callbackURL=/workspace'
                  }
                >
                  {session ? 'Go to Workspace' : 'Create your workspace now'}
                </Link>
              </Button>
              <Button
                radius="sm"
                size="lg"
                variant="bordered"
                className="w-full sm:w-auto"
                asChild
              >
                <Link href="/docs">View Documentation</Link>
              </Button>
            </div>

            {/* Trust Line */}
            <p className="mt-8 text-sm text-muted-foreground">
              No credit card required • Free forever tier • Cancel anytime
            </p>
          </CardContent>

          {/* Decorative blur effect */}
          <div className="absolute -right-4 -bottom-4 h-24 w-24 rounded-full bg-primary/5 blur-3xl group-hover:bg-primary/10 transition-colors duration-500" />
        </Card>
      </motion.div>
    </section>
  );
};

export default CTASection;
