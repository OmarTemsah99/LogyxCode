import React from 'react';
import { Quote } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

const SocialProofSection: React.FC = () => {
  return (
    <section className="w-full max-w-4xl">
      <Card className="group relative overflow-hidden p-8 md:p-12 transition-all duration-300 hover:shadow-2xl hover:shadow-primary/10 border-primary/10 bg-white/5 backdrop-blur-sm">
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

        {/* Quote Icon */}
        <Quote className="absolute left-6 top-6 h-8 w-8 text-primary/20 z-10" />

        {/* Main Quote */}
        <CardContent className="relative z-10 p-0">
          <blockquote className="text-center">
            <p className="text-xl font-medium leading-relaxed md:text-2xl">
              &ldquo;Built by developers, for people who think in
              systems.&rdquo;
            </p>
            <footer className="mt-6">
              <p className="text-sm text-muted-foreground">
                Opinionated by design. Fast, local-first, and respectful of your
                data.
              </p>
            </footer>
          </blockquote>

          {/* Decorative Elements */}
          <Separator className="my-8" />
          <div className="flex flex-wrap items-center justify-center gap-6">
            <div className="text-center">
              <p className="text-2xl font-bold text-primary">100%</p>
              <p className="text-xs text-muted-foreground">Open Source Core</p>
            </div>
            <Separator orientation="vertical" className="h-8" />
            <div className="text-center">
              <p className="text-2xl font-bold text-primary">Zero</p>
              <p className="text-xs text-muted-foreground">Knowledge Sync</p>
            </div>
            <Separator orientation="vertical" className="h-8" />
            <div className="text-center">
              <p className="text-2xl font-bold text-primary">Local</p>
              <p className="text-xs text-muted-foreground">
                First Architecture
              </p>
            </div>
          </div>
        </CardContent>

        {/* Decorative blur effect */}
        <div className="absolute -right-4 -bottom-4 h-24 w-24 rounded-full bg-primary/5 blur-3xl group-hover:bg-primary/10 transition-colors duration-500" />
      </Card>
    </section>
  );
};

export default SocialProofSection;
