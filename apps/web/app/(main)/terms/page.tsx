import type { Metadata } from 'next';
import Link from 'next/link';
import React from 'react';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Review the Terms of Service governing LogyxCode open-source software (MIT), the hosted cloud service, Desktop app, third-party plugins, and MCP integrations.',
  alternates: {
    canonical: '/terms',
  },
  openGraph: {
    title: 'Terms of Service | LogyxCode',
    description:
      'Review the Terms of Service governing LogyxCode open-source software (MIT), the hosted cloud service, Desktop app, third-party plugins, and MCP integrations.',
    url: 'https://logyxcode.dev/terms',
    siteName: 'LogyxCode',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Terms of Service | LogyxCode',
    description:
      'Review the Terms of Service governing LogyxCode open-source software (MIT), the hosted cloud service, Desktop app, third-party plugins, and MCP integrations.',
  },
};

const sections = [
  { id: 'acceptance', title: '1. Acceptance of Terms' },
  { id: 'description', title: '2. Description of Service' },
  { id: 'open-source', title: '3. Open-Source License & Trademarks' },
  { id: 'desktop', title: '4. Desktop App, Auto-Updates & Self-Hosting' },
  { id: 'accounts', title: '5. User Accounts & Workspaces' },
  { id: 'ip', title: '6. Your Content & Ownership' },
  { id: 'plugins', title: '7. Third-Party Plugins & Marketplace' },
  { id: 'mcp', title: '8. MCP & External AI Clients' },
  { id: 'sharing', title: '9. Public Share Links' },
  { id: 'conduct', title: '10. Acceptable Use' },
  { id: 'termination', title: '11. Termination' },
  { id: 'liability', title: '12. Limitation of Liability' },
  { id: 'changes', title: '13. Changes to Terms' },
  { id: 'contact', title: '14. Contact' },
];

const TermsPage = () => {
  return (
    <div className="min-h-dvh text-foreground">
      <div className="container mx-auto py-20 px-6 max-w-6xl">
        {/* Header */}
        <div className="mb-16 pb-8 border-b border-border">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-primary/10 text-primary text-xs font-medium mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />
            Legal Document
          </div>
          <h1 className="text-5xl font-bold tracking-tight mb-4">
            Terms of Service
          </h1>
          <p className="text-muted-foreground text-sm">
            Last Updated: December 26, 2026 · Effective immediately upon use
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-12">
          {/* Sticky Sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-20">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-4">
                Contents
              </p>
              <nav className="space-y-1">
                {sections.map((s) => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="block text-sm text-muted-foreground hover:text-primary transition-colors py-1.5 pl-3 border-l border-border hover:border-primary"
                  >
                    {s.title}
                  </a>
                ))}
              </nav>
              <div className="mt-8 p-4 rounded-lg bg-primary/5 border border-primary/10">
                <p className="text-xs font-semibold text-foreground mb-1">
                  Open Source (MIT)
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Our source code is licensed under MIT on{' '}
                  <a
                    href="https://github.com/OmarTemsah99/LogyxCode"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    GitHub
                  </a>
                  . These terms govern the hosted cloud service and brand.
                </p>
              </div>
            </div>
          </aside>

          {/* Content */}
          <main className="space-y-12">
            <section id="acceptance" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">01</span>
                Acceptance of Terms
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  By accessing or using the hosted LogyxCode web application,
                  API, MCP endpoints, or related services at{' '}
                  <span className="text-foreground font-medium">
                    logyxcode.dev
                  </span>
                  , you agree to be bound by these Terms of Service and all
                  applicable laws. If you do not agree, do not use the hosted
                  service.
                </p>
                <p>
                  Your rights to inspect, modify, redistribute, and self-host
                  the LogyxCode source code are governed separately by the MIT
                  License (see Section 3).
                </p>
              </div>
            </section>

            <section id="description" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">02</span>
                Description of Service
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  LogyxCode provides a connected engineering workspace available
                  as a hosted cloud web app and an open-source, local-first
                  Desktop app. Features include BlockNote document editing,
                  bidirectional 2D knowledge graphs, the Thoughts Board spatial
                  canvas, Kanban issue tracking, sandboxed file attachments and
                  previews, a 51-tool Model Context Protocol (MCP) server, and a
                  capability-guarded Plugin SDK &amp; Marketplace.
                </p>
                <p>
                  We reserve the right to modify, suspend, or discontinue any
                  hosted service feature at any time, with reasonable notice
                  where practicable.
                </p>
              </div>
            </section>

            <section id="open-source" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">03</span>
                Open-Source License &amp; Trademarks
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  The LogyxCode source code published at{' '}
                  <a
                    href="https://github.com/OmarTemsah99/LogyxCode"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    github.com/OmarTemsah99/LogyxCode
                  </a>{' '}
                  is licensed under the{' '}
                  <span className="text-foreground font-medium">
                    MIT License
                  </span>
                  . Nothing in these Terms restricts any right granted to you
                  under the MIT License, including studying, modifying,
                  compiling, or self-hosting the code.
                </p>
                <p>
                  The LogyxCode name, logo, domain (
                  <code className="font-mono text-xs text-foreground">
                    logyxcode.dev
                  </code>
                  ), and brand assets remain the property of LogyxCode. You may
                  not use LogyxCode trademarks to misrepresent an unofficial
                  fork or hosted service as an official LogyxCode product.
                </p>
              </div>
            </section>

            <section id="desktop" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">04</span>
                Desktop App, Auto-Updates &amp; Self-Hosting
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  The LogyxCode Desktop app (macOS, Windows, and Linux) operates
                  locally on your device without requiring a cloud account. You
                  may optionally link it to LogyxCode Cloud, your own
                  self-hosted server, or a LAN server.
                </p>
                <p>
                  Official Desktop builds include a signed in-app auto-updater
                  that checks GitHub Releases{' '}
                  <code className="font-mono text-xs text-foreground">
                    latest.json
                  </code>{' '}
                  and verifies update archives against LogyxCode&apos;s public
                  minisign key before installation. When self-hosting, you are
                  solely responsible for your infrastructure, backups, TLS
                  configuration, and access controls.
                </p>
              </div>
            </section>

            <section id="accounts" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">05</span>
                User Accounts &amp; Workspaces
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  You are responsible for safeguarding your account credentials,
                  OAuth sessions, and generated API keys (
                  <code className="font-mono text-xs text-foreground">
                    lyx_live_...
                  </code>
                  ), and for all activity performed under your account or keys.
                  Notify us immediately if you suspect unauthorized access.
                </p>
                <p>
                  Organization owners and admins are responsible for managing
                  member roles (<code className="font-mono text-xs">owner</code>
                  , <code className="font-mono text-xs">admin</code>,{' '}
                  <code className="font-mono text-xs">member</code>) and
                  invitations inside shared workspaces.
                </p>
              </div>
            </section>

            <section id="ip" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">06</span>
                Your Content &amp; Ownership
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  You retain all rights, title, and interest in the documents,
                  diagrams, Kanban tickets, comments, uploads, and knowledge
                  graphs you create or upload. We claim no ownership over your
                  workspace content.
                </p>
                <p>
                  When you use the hosted cloud service, you grant LogyxCode a
                  limited license solely to store, encrypt, transmit, index, and
                  display your content as necessary to operate the service for
                  you and your invited collaborators.
                </p>
              </div>
            </section>

            <section id="plugins" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">07</span>
                Third-Party Plugins &amp; Marketplace
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  LogyxCode classifies plugins into three trust tiers described
                  in our{' '}
                  <Link
                    href="/docs/plugins#verification-policy"
                    className="text-primary hover:underline"
                  >
                    Verification &amp; Safety Policy
                  </Link>
                  :
                </p>
                <ul className="space-y-2 pl-4">
                  <li className="flex items-start gap-2">
                    <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                    <span>
                      <span className="text-foreground font-medium">
                        verified:
                      </span>{' '}
                      Reviewed by the LogyxCode Security Review Team with bundle
                      SHA-256 pinning at the time of review. Review reduces risk
                      but does not constitute an absolute warranty.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                    <span>
                      <span className="text-foreground font-medium">
                        unverified:
                      </span>{' '}
                      Local sideloads or unpinned community plugins. Installing
                      or enabling them requires your explicit risk consent and
                      is at your own risk.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                    <span>
                      <span className="text-foreground font-medium">
                        unsafe:
                      </span>{' '}
                      Plugins revoked by security advisory are automatically
                      disabled, unregistered, purged from local plugin storage,
                      and blocked from re-installation to protect users.
                    </span>
                  </li>
                </ul>
              </div>
            </section>

            <section id="mcp" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">08</span>
                MCP &amp; External AI Clients
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  When you connect an external AI client or coding agent (such
                  as Claude Code, Claude Desktop, Cursor, Antigravity, or Codex)
                  using an API key or local loopback token, you authorize that
                  client to read or modify your workspace according to the
                  key&apos;s permissions.
                </p>
                <p>
                  You bring your own AI provider subscription. Data sent to your
                  chosen AI provider is governed by that provider&apos;s terms
                  and privacy policy, not LogyxCode&apos;s.
                </p>
              </div>
            </section>

            <section id="sharing" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">09</span>
                Public Share Links
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  If you generate a public share link (
                  <code className="font-mono text-xs text-foreground">
                    /share/[token]
                  </code>
                  ) for a document or Thoughts Board, anyone with that URL can
                  view the shared content until you revoke the link. Do not
                  share secrets, credentials, or confidential data via public
                  links.
                </p>
              </div>
            </section>

            <section id="conduct" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">10</span>
                Acceptable Use
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  While using the hosted service or Marketplace, you agree not
                  to:
                </p>
                <ul className="space-y-2 pl-4">
                  {[
                    'Violate any applicable laws or regulations',
                    'Transmit malware, abusive payloads, or illegal content via uploads or plugins',
                    'Attempt unauthorized access to accounts, workspaces, API keys, or hosted infrastructure',
                    'Bypass rate limits, disrupt availability, or abuse shared cloud resources',
                    'Submit malicious, deceptive, or impersonating plugins to the Marketplace',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section id="termination" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">11</span>
                Termination
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  We may suspend or terminate access to the hosted cloud service
                  if you materially violate these Terms or pose a security risk
                  to other users or infrastructure.
                </p>
                <p>
                  You may delete your account or stop using the hosted service
                  at any time. Termination of a hosted account does not delete
                  local data stored inside your Desktop app&apos;s{' '}
                  <code className="font-mono text-xs text-foreground">
                    .logyx/
                  </code>{' '}
                  folder or affect your right to self-host the MIT-licensed
                  software.
                </p>
              </div>
            </section>

            <section id="liability" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">12</span>
                Limitation of Liability
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  To the maximum extent permitted by law, LogyxCode shall not be
                  liable for any indirect, incidental, special, consequential,
                  or punitive damages, or any loss of profits, data, or
                  revenues, arising out of your use of the hosted service,
                  Desktop app, or third-party plugins.
                </p>
                <p>
                  The software and hosted service are provided &quot;as is&quot;
                  and &quot;as available&quot; without warranties of any kind,
                  express or implied, consistent with the MIT License disclaimer.
                </p>
              </div>
            </section>

            <section id="changes" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">13</span>
                Changes to Terms
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  We may update these Terms as LogyxCode evolves. For material
                  changes affecting the hosted service, we will notify
                  registered users via email or an in-app notice at least 14
                  days before they take effect.
                </p>
              </div>
            </section>

            <section id="contact" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">14</span>
                Contact
              </h2>
              <div className="text-muted-foreground leading-relaxed">
                <p>
                  If you have questions about these Terms of Service, contact us
                  at{' '}
                  <a
                    href="mailto:logyxcode@gmail.com"
                    className="text-primary hover:underline"
                  >
                    logyxcode@gmail.com
                  </a>
                  .
                </p>
              </div>
            </section>

            {/* Legal footer nav */}
            <div className="pt-8 border-t border-border flex flex-wrap gap-4 text-sm text-muted-foreground">
              <Link
                href="/privacy"
                className="hover:text-primary transition-colors"
              >
                Privacy Policy
              </Link>
              <span>·</span>
              <Link
                href="/cookies"
                className="hover:text-primary transition-colors"
              >
                Cookie Policy
              </Link>
              <span>·</span>
              <a
                href="mailto:logyxcode@gmail.com"
                className="hover:text-primary transition-colors"
              >
                Contact Legal
              </a>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

export default TermsPage;
