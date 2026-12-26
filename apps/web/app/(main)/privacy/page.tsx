import type { Metadata } from 'next';
import Link from 'next/link';
import React from 'react';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Understand how LogyxCode separates local-only Desktop storage from the hosted cloud service, what sub-processors we use, and how your data is protected.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    title: 'Privacy Policy | LogyxCode',
    description:
      'Understand how LogyxCode separates local-only Desktop storage from the hosted cloud service, what sub-processors we use, and how your data is protected.',
    url: 'https://logyxcode.dev/privacy',
    siteName: 'LogyxCode',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Privacy Policy | LogyxCode',
    description:
      'Understand how LogyxCode separates local-only Desktop storage from the hosted cloud service, what sub-processors we use, and how your data is protected.',
  },
};

const sections = [
  { id: 'modes', title: '1. Desktop Local vs. Hosted Cloud' },
  { id: 'information', title: '2. Information We Collect' },
  { id: 'usage', title: '3. How We Use Information' },
  { id: 'subprocessors', title: '4. Service Providers & Sub-Processors' },
  { id: 'mcp', title: '5. MCP & External AI Clients' },
  { id: 'security', title: '6. Data Security & Encryption' },
  { id: 'retention', title: '7. Trash & Data Retention' },
  { id: 'rights', title: '8. Your Rights' },
  { id: 'contact', title: '9. Contact' },
];

const SUB_PROCESSORS = [
  {
    name: 'Vercel',
    purpose: 'Hosts the logyxcode.dev Next.js web frontend.',
  },
  {
    name: 'Render',
    purpose: 'Hosts the NestJS GraphQL API and remote MCP server.',
  },
  {
    name: 'Supabase',
    purpose: 'Provides managed PostgreSQL storage and binary file buckets for hosted workspaces.',
  },
  {
    name: 'Resend',
    purpose: 'Delivers transactional emails (verification, password reset, workspace invitations).',
  },
  {
    name: 'GitHub & Google OAuth',
    purpose: 'Optional third-party sign-in providers when chosen by the user.',
  },
  {
    name: 'GitHub Releases',
    purpose: 'Hosts Desktop installer downloads and signed latest.json auto-updater manifests.',
  },
] as const;

const PrivacyPage = () => {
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
            Privacy Policy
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
                  Zero Tracking Ads
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  We do not sell your data or run third-party advertising or
                  analytics trackers.
                </p>
              </div>
            </div>
          </aside>

          {/* Content */}
          <main className="space-y-12">
            <section id="modes" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">01</span>
                Desktop Local-Only vs. Hosted Cloud
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  How your data is stored depends on which mode you choose:
                </p>
                <ul className="space-y-3 pl-4">
                  <li className="flex items-start gap-2">
                    <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                    <span>
                      <span className="text-foreground font-medium">
                        Desktop App (Local-Only Mode):
                      </span>{' '}
                      All documents, canvases, Kanban tickets, attachments, and
                      plugin records remain exclusively inside your local{' '}
                      <code className="font-mono text-xs text-foreground">
                        &lt;dataDir&gt;/.logyx/
                      </code>{' '}
                      folder. Local sync credentials and tokens are stored in a
                      passwordless{' '}
                      <code className="font-mono text-xs text-foreground">
                        0o600
                      </code>{' '}
                      <code className="font-mono text-xs text-foreground">
                        keystore.json
                      </code>{' '}
                      file on your machine. If you opt into the Obsidian-style
                      Markdown mirror, mirrored <code className="font-mono text-xs">.md</code>{' '}
                      files and <code className="font-mono text-xs">assets/</code>{' '}
                      are written in plaintext to disk so external editors can
                      read them. No workspace content or telemetry is sent to
                      LogyxCode servers.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                    <span>
                      <span className="text-foreground font-medium">
                        Desktop Auto-Update Checks:
                      </span>{' '}
                      On startup and on manual check, the Desktop app requests
                      the public{' '}
                      <code className="font-mono text-xs text-foreground">
                        latest.json
                      </code>{' '}
                      manifest from GitHub Releases. Standard HTTP request
                      metadata (such as IP address and OS/arch) is processed by
                      GitHub to serve the manifest and update binaries; no
                      workspace content is transmitted.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                    <span>
                      <span className="text-foreground font-medium">
                        Hosted Web App &amp; Optional Cloud Sync:
                      </span>{' '}
                      When you create an account on{' '}
                      <span className="text-foreground font-medium">
                        logyxcode.dev
                      </span>{' '}
                      or link Desktop to LogyxCode Cloud, your account metadata
                      and synced workspace content are stored on our hosted
                      infrastructure described below.
                    </span>
                  </li>
                </ul>
              </div>
            </section>

            <section id="information" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">02</span>
                Information We Collect (Hosted Service)
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>For hosted cloud accounts, we collect:</p>
                <ul className="space-y-3 pl-4">
                  {[
                    {
                      label: 'Account Data',
                      desc: 'Name, email address, verification status, avatar URL, and authentication records managed by Better Auth.',
                    },
                    {
                      label: 'Workspace Content',
                      desc: 'Documents, Thoughts Board canvases, Kanban tickets, comments, links, bookmarks, and uploaded attachments you store or sync.',
                    },
                    {
                      label: 'Organization & Collaboration Data',
                      desc: 'Workspace membership, roles, invitations, and real-time presence metadata.',
                    },
                    {
                      label: 'API Keys & Security Logs',
                      desc: 'One-way SHA-256 hashes of generated API keys (plaintext keys are never stored), session tokens, and basic request metadata (such as IP address and user agent) for security and rate limiting.',
                    },
                  ].map((item) => (
                    <li key={item.label} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      <span>
                        <span className="text-foreground font-medium">
                          {item.label}:
                        </span>{' '}
                        {item.desc}
                      </span>
                    </li>
                  ))}
                </ul>
                <p>
                  We do not embed third-party behavioral analytics or
                  advertising tracking scripts.
                </p>
              </div>
            </section>

            <section id="usage" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">03</span>
                How We Use Information
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>We use hosted service data strictly to:</p>
                <ul className="space-y-2 pl-4">
                  {[
                    'Provide, sync, maintain, and secure your workspaces',
                    'Authenticate sessions, OAuth logins, and API key requests',
                    'Deliver transactional emails (verification, password resets, invitations)',
                    'Enforce rate limits, prevent abuse, and respond to support inquiries',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p>We never sell personal data to third parties.</p>
              </div>
            </section>

            <section id="subprocessors" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">04</span>
                Service Providers &amp; Sub-Processors
              </h2>
              <div className="space-y-4 text-muted-foreground leading-relaxed">
                <p>
                  We rely on the following infrastructure providers to operate
                  the hosted service and distribute Desktop releases:
                </p>
                <div className="overflow-hidden rounded-lg border border-border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="text-left font-medium px-4 py-2.5">
                          Provider
                        </th>
                        <th className="text-left font-medium px-4 py-2.5">
                          Purpose
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {SUB_PROCESSORS.map((provider) => (
                        <tr
                          key={provider.name}
                          className="border-t border-border"
                        >
                          <td className="px-4 py-2.5 font-medium text-foreground">
                            {provider.name}
                          </td>
                          <td className="px-4 py-2.5">{provider.purpose}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p>
                  We may also disclose information when required by law or in
                  connection with a merger or acquisition with prior user
                  notice.
                </p>
              </div>
            </section>

            <section id="mcp" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">05</span>
                MCP &amp; External AI Clients
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  LogyxCode does not run your prompts through its own LLM. When
                  you connect an external AI coding agent (such as Claude Code,
                  Cursor, Antigravity, or Codex) to the remote or Desktop
                  loopback MCP server, workspace records requested by that tool
                  are transmitted directly to your chosen AI provider under that
                  provider&apos;s privacy policy.
                </p>
              </div>
            </section>

            <section id="security" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">06</span>
                Data Security &amp; Encryption
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <ul className="space-y-2 pl-4">
                  {[
                    'TLS encryption for all network traffic in transit',
                    'Per-tenant AES-256-GCM encryption for stored document and canvas payloads on the server',
                    'One-way SHA-256 hashing for hosted lyx_live_ API keys',
                    'HTTP-only session cookies and Better Auth CSRF protection on the web app',
                    'Strict sandboxing (<iframe sandbox="">) for HTML attachment previews',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p>
                  No system is 100% impenetrable. If a breach affects your
                  personal information, we will notify impacted users within 72
                  hours where required by law.
                </p>
              </div>
            </section>

            <section id="retention" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">07</span>
                Trash &amp; Data Retention
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <ul className="space-y-2 pl-4">
                  <li className="flex items-start gap-2">
                    <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                    <span>
                      <span className="text-foreground font-medium">
                        Soft-Deleted Workspace Items:
                      </span>{' '}
                      Deleted documents, folders, and projects remain recoverable
                      in the Trash Bin for{' '}
                      <span className="text-foreground font-medium">7 days</span>;
                      deleted file uploads remain recoverable for{' '}
                      <span className="text-foreground font-medium">3 days</span>{' '}
                      before permanent purge.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                    <span>
                      <span className="text-foreground font-medium">
                        Account Deletion:
                      </span>{' '}
                      If you request deletion of your hosted account, we remove
                      personal data within 30 days unless retention is legally
                      required (e.g., fraud prevention or compliance records).
                    </span>
                  </li>
                </ul>
              </div>
            </section>

            <section id="rights" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">08</span>
                Your Rights
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  Depending on your jurisdiction, you may request to access,
                  correct, export, restrict, object to processing of, or delete
                  your personal data. You can export documents as Markdown,
                  canvases as SVG/JSON, or contact us at{' '}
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

            <section id="contact" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">09</span>
                Contact
              </h2>
              <div className="text-muted-foreground leading-relaxed">
                <p>
                  Questions or requests regarding privacy can be sent to{' '}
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
                href="/terms"
                className="hover:text-primary transition-colors"
              >
                Terms of Service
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

export default PrivacyPage;
