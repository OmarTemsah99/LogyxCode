import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Read the LogyxCode Privacy Policy to understand how your workspace data, cryptographic keys, and personal information are handled with local-first security.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    title: 'Privacy Policy | LogyxCode',
    description:
      'Read the LogyxCode Privacy Policy to understand how your workspace data, cryptographic keys, and personal information are handled with local-first security.',
    url: 'https://logyxcode.dev/privacy',
    siteName: 'LogyxCode',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Privacy Policy | LogyxCode',
    description:
      'Read the LogyxCode Privacy Policy to understand how your workspace data, cryptographic keys, and personal information are handled with local-first security.',
  },
};

const sections = [
  { id: 'information', title: '1. Information We Collect' },
  { id: 'usage', title: '2. How We Use Information' },
  { id: 'sharing', title: '3. Sharing of Information' },
  { id: 'security', title: '4. Data Security' },
  { id: 'local-first', title: '5. Local-First Architecture' },
  { id: 'retention', title: '6. Data Retention' },
  { id: 'rights', title: '7. Your Rights' },
  { id: 'contact', title: '8. Contact' },
];

const PrivacyPage = () => {
  return (
    <div className="min-h-screen text-foreground">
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
            Last Updated: May 14, 2026 · Effective immediately upon use
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-12">
          {/* Sticky Sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-8">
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
                  Local-First Promise
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Most of your data never leaves your device. Sync is optional.
                </p>
              </div>
            </div>
          </aside>

          {/* Content */}
          <main className="space-y-12">
            <section id="information" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">01</span>
                Information We Collect
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>We collect the following categories of information:</p>
                <ul className="space-y-3 pl-4">
                  {[
                    {
                      label: 'Account Data',
                      desc: 'Email address, name, and password (hashed) when you register.',
                    },
                    {
                      label: 'Usage Data',
                      desc: 'Interactions with the platform such as features used, session duration, and error reports.',
                    },
                    {
                      label: 'Content Data',
                      desc: 'Notes, files, and knowledge graphs you choose to sync to our servers for backup or multi-device access.',
                    },
                    {
                      label: 'Device Data',
                      desc: 'Browser type, OS version, and IP address for security and support purposes.',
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
              </div>
            </section>

            <section id="usage" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">02</span>
                How We Use Information
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>We use the information we collect to:</p>
                <ul className="space-y-2 pl-4">
                  {[
                    'Provide, maintain, and improve our services',
                    'Authenticate your identity and protect your account',
                    'Respond to support requests and troubleshoot issues',
                    'Send transactional emails (account confirmation, password reset)',
                    'Analyze anonymized usage patterns to improve the product',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p>We do not sell your personal data to third parties.</p>
              </div>
            </section>

            <section id="sharing" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">03</span>
                Sharing of Information
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>We may share your information in limited circumstances:</p>
                <ul className="space-y-2 pl-4">
                  {[
                    'With service providers who help us operate the platform (e.g. hosting, analytics), under strict data processing agreements',
                    'When required by law, court order, or governmental authority',
                    'In connection with a merger, acquisition, or sale of assets — you will be notified before any transfer',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section id="security" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">04</span>
                Data Security
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  We take reasonable and industry-standard measures to protect
                  your information from unauthorized access, loss, theft, and
                  misuse. This includes TLS encryption for all data in transit
                  and AES-256 encryption for data at rest on our servers.
                </p>
                <p>
                  No security system is impenetrable. In the event of a data
                  breach that affects your personal information, we will notify
                  affected users within 72 hours as required by applicable law.
                </p>
              </div>
            </section>

            <section id="local-first" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">05</span>
                Local-First Architecture
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  LogyxCode is designed with a local-first philosophy. Your
                  notes, knowledge graphs, Kanban boards, Fokera thoughts, and
                  files are stored primarily on your own device. Cloud
                  synchronization is entirely optional and used only for backup
                  and multi-device access.
                </p>
                <p>
                  When you do not enable sync, none of your content data is
                  transmitted to our servers. We have no access to, and do not
                  store, any content data for users who operate in offline or
                  local-only mode.
                </p>
              </div>
            </section>

            <section id="retention" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">06</span>
                Data Retention
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  We retain your account data for as long as your account is
                  active. If you delete your account, we will delete your
                  personal data within 30 days, except where retention is
                  required by law or for legitimate business purposes such as
                  fraud prevention.
                </p>
                <p>
                  Anonymized, aggregated analytics data may be retained
                  indefinitely as it cannot be used to identify you.
                </p>
              </div>
            </section>

            <section id="rights" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">07</span>
                Your Rights
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  Depending on your jurisdiction, you may have the right to:
                </p>
                <ul className="space-y-2 pl-4">
                  {[
                    'Access the personal data we hold about you',
                    'Request correction of inaccurate data',
                    'Request deletion of your personal data',
                    'Object to or restrict how we process your data',
                    'Port your data to another service',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p>
                  To exercise any of these rights, contact us at{' '}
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

            <section id="contact" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">08</span>
                Contact
              </h2>
              <div className="text-muted-foreground leading-relaxed">
                <p>
                  If you have any questions or concerns about this Privacy
                  Policy, please reach out to us at{' '}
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
              <a href="/terms" className="hover:text-primary transition-colors">
                Terms of Service
              </a>
              <span>·</span>
              <a
                href="/cookies"
                className="hover:text-primary transition-colors"
              >
                Cookie Policy
              </a>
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
