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
              &ldquo;Built for engineers who think in systems — where an RFC, a
              spatial architecture node, and a sprint ticket are live edges in
              the same graph.&rdquo;
            </p>
            <footer className="mt-6">
              <p className="text-sm text-muted-foreground">
                Keyboard-first navigation. 60fps spatial canvas. Native MCP
                integration for AI coding agents.
              </p>
            </footer>
          </blockquote>

          {/* Decorative Elements */}
          <Separator className="my-8" />
          <div className="flex flex-wrap items-center justify-center gap-8">
            <div className="text-center">
              <p className="text-2xl font-bold text-primary">34 Tools</p>
              <p className="text-xs text-muted-foreground">
                Native MCP Server
              </p>
            </div>
            <Separator orientation="vertical" className="h-8 hidden sm:block" />
            <div className="text-center">
              <p className="text-2xl font-bold text-primary">60 FPS</p>
              <p className="text-xs text-muted-foreground">
                Hand-Drawn Canvas Engine
              </p>
            </div>
            <Separator orientation="vertical" className="h-8 hidden sm:block" />
            <div className="text-center">
              <p className="text-2xl font-bold text-primary">Zero Lock-In</p>
              <p className="text-xs text-muted-foreground">
                Markdown, SVG &amp; JSON Export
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
