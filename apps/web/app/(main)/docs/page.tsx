import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BookOpen, Code, Zap, Shield } from 'lucide-react';
import Link from 'next/link';

export const metadata = {
  title: 'Documentation | LogyxCode',
  description: 'Learn how to use LogyxCode effectively.',
  alternates: {
    canonical: '/docs',
  },
};

const DocsPage = () => {
  const sections = [
    {
      title: 'Getting Started',
      icon: <Zap className="h-6 w-6 text-primary" />,
      description: 'Learn the basics and set up your first workspace.',
      links: ['Introduction', 'Installation', 'Your First Project'],
    },
    {
      title: 'Core Concepts',
      icon: <BookOpen className="h-6 w-6 text-primary" />,
      description: 'Understand how LogyxCode organizes your knowledge.',
      links: [
        'Folders & Documents',
        'Knowledge Graph',
        'Kanban Boards',
        'Fokera (Thoughts)',
        'Mentions & Links',
      ],
    },
    {
      title: 'Developer Tools',
      icon: <Code className="h-6 w-6 text-primary" />,
      description: 'Advanced features for power users and developers.',
      links: ['Markdown Extensions', 'MCP Server Integration', 'API Access'],
    },
    {
      title: 'Security',
      icon: <Shield className="h-6 w-6 text-primary" />,
      description: 'How we protect your data and privacy.',
      links: [
        'End-to-End Encryption',
        'Local-First Architecture',
        'Auth & Sessions',
      ],
    },
  ];

  return (
    <div className="container mx-auto py-20 px-6 max-w-5xl">
      <div className="mb-16">
        <h1 className="text-4xl md:text-5xl font-bold mb-4">Documentation</h1>
        <p className="text-xl text-muted-foreground">
          Everything you need to know about using LogyxCode.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {sections.map((section) => (
          <Card
            key={section.title}
            className="border-primary/10 bg-card/50 backdrop-blur-sm"
          >
            <CardHeader className="flex flex-row items-center gap-4">
              <div className="p-2 rounded-lg bg-primary/10">{section.icon}</div>
              <CardTitle>{section.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-6">
                {section.description}
              </p>
              <ul className="space-y-2">
                {section.links.map((link) => (
                  <li key={link}>
                    <Link
                      href={
                        link === 'MCP Server Integration' ? '/docs/mcp' : '#'
                      }
                      className="text-sm hover:text-primary transition-colors flex items-center gap-2"
                    >
                      <div className="h-1 w-1 rounded-full bg-primary/40" />
                      {link}
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Cheat Sheet Section */}
      <div className="mt-20">
        <h2 className="text-3xl font-bold mb-8 text-center">
          Editor Cheat Sheet
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              shortcut: '[[',
              label: 'Internal Link',
              desc: 'Search and link another document',
            },
            {
              shortcut: '>[!',
              label: 'Tip Block',
              desc: 'Create a highlighted callout or tip',
            },
            {
              shortcut: '/',
              label: 'Slash Menu',
              desc: 'Browse all available block types',
            },
            {
              shortcut: ':',
              label: 'Emoji Picker',
              desc: 'Quickly find and insert emojis',
            },
            {
              shortcut: '###',
              label: 'Heading 3',
              desc: 'Markdown-style header formatting',
            },
            {
              shortcut: '```',
              label: 'Code Block',
              desc: 'Insert a syntax-highlighted code block',
            },
          ].map((item) => (
            <div
              key={item.label}
              className="p-6 rounded-xl border border-primary/10 bg-card/30 flex flex-col gap-3"
            >
              <code className="text-primary font-mono font-bold bg-primary/10 w-fit px-2 py-1 rounded">
                {item.shortcut}
              </code>
              <div>
                <p className="font-bold text-sm mb-1">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-20 p-8 rounded-2xl bg-primary/5 border border-primary/10 text-center">
        <h2 className="text-2xl font-bold mb-4">
          Can&apos;t find what you&apos;re looking for?
        </h2>
        <p className="text-muted-foreground mb-6">
          Reach out to our support team or join our community.
        </p>
        <Link
          href="mailto:logyxcode@gmail.com"
          className="text-primary font-medium hover:underline"
        >
          Contact Support →
        </Link>
      </div>
    </div>
  );
};

export default DocsPage;
