'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import LogyxCodeLogo from '@/components/logyxCodeLogo';
import { Separator } from '@/components/ui/separator';
import { APP_VERSION_TAG } from '@/lib/app-version';
import { GITHUB_ISSUES_URL } from '@/lib/external-docs';
import { cn } from '@/lib/utils';

interface FooterLinkItem {
  label: string;
  href?: string;
  external?: boolean;
  badge?: string;
}

const footerLinks: {
  product: FooterLinkItem[];
  company: FooterLinkItem[];
  legal: FooterLinkItem[];
} = {
  product: [
    { label: 'Features', href: '/features' },
    { label: 'Download Desktop', href: '/download' },
    { label: 'Changelog', href: '/changelog' },
    { label: 'Try Live Canvas', href: '/canvas-playground' },
    { label: 'Pricing', href: '/#pricing' },
    { label: 'Documentation', href: '/docs' },
    { label: 'LLMs.txt (AI Index)', href: '/llms.txt' },
  ],
  company: [
    { label: 'About', href: '/features' },
    { label: 'Blog', badge: 'Soon' },
    {
      label: 'GitHub',
      href: 'https://github.com/OmarTemsah99/LogyxCode',
      external: true,
    },
    {
      label: 'Feedback & Issues',
      href: GITHUB_ISSUES_URL,
      external: true,
    },
    { label: 'Careers', href: 'mailto:logyxcode@gmail.com?subject=Careers' },
  ],
  legal: [
    { label: 'Privacy', href: '/privacy' },
    { label: 'Terms', href: '/terms' },
    { label: 'Cookies', href: '/cookies' },
    { label: 'Security', href: '/docs/plugins#verification-policy' },
  ],
};

function FooterLinkEntry({ link }: { link: FooterLinkItem }) {
  if (!link.href) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground/80">
        {link.label}
        {link.badge ? (
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {link.badge}
          </span>
        ) : null}
      </span>
    );
  }

  if (link.external) {
    return (
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm text-muted-foreground hover:text-primary transition-colors"
      >
        {link.label}
      </a>
    );
  }

  return (
    <Link
      href={link.href}
      className="text-sm text-muted-foreground hover:text-primary transition-colors"
    >
      {link.label}
    </Link>
  );
}

const Footer = () => {
  const pathname = usePathname();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, '');
  const [isHealthy, setIsHealthy] = React.useState<boolean | null>(null);
  const isHiddenRoute =
    pathname === '/' ||
    pathname === '/docs' ||
    Boolean(pathname?.startsWith('/docs/'));

  React.useEffect(() => {
    if (isHiddenRoute || !apiUrl) return;
    const checkHealth = async () => {
      try {
        const response = await fetch(`${apiUrl}/health`);
        const data = await response.json();
        setIsHealthy(data.status === 'ok');
      } catch {
        setIsHealthy(false);
      }
    };

    void checkHealth();
  }, [apiUrl, isHiddenRoute]);

  if (isHiddenRoute) {
    return null;
  }

  return (
    <footer className="w-full mt-24 border-t bg-card/50 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-6 py-12 md:py-20">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-12 md:gap-8">
          {/* Brand Section */}
          <div className="col-span-2 md:col-span-1 flex flex-col gap-4">
            <Link href="/" className="flex items-center gap-2 group w-fit">
              <LogyxCodeLogo
                size={32}
                className="text-primary transition-transform duration-200 group-hover:scale-110"
              />
              <span className="font-bold text-xl tracking-tight text-primary">
                logyxCode_
              </span>
            </Link>
            <p className="text-sm text-muted-foreground leading-relaxed">
              The connected engineering and AI-agent workspace. Specs, spatial
              architecture canvases, Kanban, and 51 MCP tools in one graph.
            </p>
          </div>

          {/* Links Sections */}
          <div className="flex flex-col gap-4">
            <h4 className="font-bold text-sm uppercase tracking-wider">
              Product
            </h4>
            <ul className="flex flex-col gap-2">
              {footerLinks.product.map((link) => (
                <li key={link.label}>
                  <FooterLinkEntry link={link} />
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-4">
            <h4 className="font-bold text-sm uppercase tracking-wider">
              Company
            </h4>
            <ul className="flex flex-col gap-2">
              {footerLinks.company.map((link) => (
                <li key={link.label}>
                  <FooterLinkEntry link={link} />
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-4">
            <h4 className="font-bold text-sm uppercase tracking-wider">
              Legal
            </h4>
            <ul className="flex flex-col gap-2">
              {footerLinks.legal.map((link) => (
                <li key={link.label}>
                  <FooterLinkEntry link={link} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        <Separator className="my-12 opacity-50" />

        <div className="flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
            <p className="text-xs text-muted-foreground">
              © {new Date().getFullYear()} LogyxCode. All rights reserved. Built
              with precision for the systems-minded.
            </p>
            <Link
              href="/changelog"
              className="rounded-md border border-border/70 bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              {APP_VERSION_TAG}
            </Link>
          </div>
          {apiUrl && (
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    isHealthy === null
                      ? 'bg-muted animate-pulse'
                      : isHealthy
                        ? 'bg-success'
                        : 'bg-destructive',
                  )}
                />
                {isHealthy === null
                  ? 'Checking systems...'
                  : isHealthy
                    ? 'All systems operational'
                    : 'System degradation detected'}
              </span>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
};

export default Footer;
