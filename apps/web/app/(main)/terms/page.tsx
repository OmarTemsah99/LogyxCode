import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Review the Terms of Service governing the use of LogyxCode workspaces, MCP integrations, AI-assisted development tools, and collaborative canvas features.',
  alternates: {
    canonical: '/terms',
  },
  openGraph: {
    title: 'Terms of Service | LogyxCode',
    description:
      'Review the Terms of Service governing the use of LogyxCode workspaces, MCP integrations, AI-assisted development tools, and collaborative canvas features.',
    url: 'https://logyxcode.dev/terms',
    siteName: 'LogyxCode',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Terms of Service | LogyxCode',
    description:
      'Review the Terms of Service governing the use of LogyxCode workspaces, MCP integrations, AI-assisted development tools, and collaborative canvas features.',
  },
};

const sections = [
  { id: 'acceptance', title: '1. Acceptance of Terms' },
  { id: 'description', title: '2. Description of Service' },
  { id: 'accounts', title: '3. User Accounts' },
  { id: 'ip', title: '4. Intellectual Property' },
  { id: 'conduct', title: '5. Acceptable Use' },
  { id: 'termination', title: '6. Termination' },
  { id: 'liability', title: '7. Limitation of Liability' },
  { id: 'changes', title: '8. Changes to Terms' },
  { id: 'contact', title: '9. Contact' },
];

const TermsPage = () => {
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
            Terms of Service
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
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Questions about these terms?{' '}
                  <a
                    href="mailto:logyxcode@gmail.com"
                    className="text-primary hover:underline"
                  >
                    Contact us
                  </a>
                </p>
              </div>
            </div>
          </aside>

          {/* Content */}
          <main className="space-y-12">
            <section id="acceptance" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">01</span>
                Acceptance of Terms
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  By accessing or using LogyxCode, you agree to be bound by
                  these Terms of Service and all applicable laws and
                  regulations. If you do not agree to all of these terms, you
                  are prohibited from using our services.
                </p>
                <p>
                  These terms constitute a legally binding agreement between you
                  and LogyxCode. Your continued use of the platform after any
                  modifications to these terms constitutes acceptance of those
                  changes.
                </p>
              </div>
            </section>

            <section id="description" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">02</span>
                Description of Service
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  LogyxCode provides a local-first knowledge management system,
                  including document editing, file storage, knowledge graph
                  visualizations, Kanban boards, Fokera (Thoughts Board), AI
                  assistance, and Git-based version control for your knowledge.
                </p>
                <p>
                  We reserve the right to modify, suspend, or discontinue any
                  feature or aspect of the service at any time, with or without
                  notice. We shall not be liable to you or any third party for
                  any such modification, suspension, or discontinuation.
                </p>
              </div>
            </section>

            <section id="accounts" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">03</span>
                User Accounts
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  You are responsible for maintaining the confidentiality of
                  your account credentials and for all activities that occur
                  under your account. You agree to notify us immediately of any
                  unauthorized use of your account.
                </p>
                <p>
                  LogyxCode cannot and will not be liable for any loss or damage
                  arising from your failure to comply with this security
                  obligation. You may not use another person&apos;s account
                  without permission.
                </p>
              </div>
            </section>

            <section id="ip" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">04</span>
                Intellectual Property
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  You retain all rights, title, and interest in and to the
                  content you create, upload, or store on LogyxCode. We do not
                  claim ownership over your data, notes, or knowledge graphs.
                </p>
                <p>
                  The LogyxCode platform itself — including its software,
                  design, trademarks, and brand assets — is the exclusive
                  property of LogyxCode and protected by applicable intellectual
                  property laws.
                </p>
              </div>
            </section>

            <section id="conduct" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">05</span>
                Acceptable Use
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>You agree not to use LogyxCode to:</p>
                <ul className="space-y-2 pl-4">
                  {[
                    'Violate any applicable laws or regulations',
                    'Transmit harmful, offensive, or illegal content',
                    'Attempt to gain unauthorized access to any part of the service',
                    'Interfere with or disrupt the integrity or performance of the service',
                    'Reverse-engineer, decompile, or disassemble any part of the platform',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section id="termination" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">06</span>
                Termination
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  We reserve the right to suspend or terminate your account at
                  our sole discretion, without notice, for conduct that we
                  believe violates these Terms of Service or is harmful to other
                  users, us, or third parties.
                </p>
                <p>
                  You may terminate your account at any time by contacting us.
                  Upon termination, your right to use the service ceases
                  immediately. Because LogyxCode is local-first, your locally
                  stored data remains on your device.
                </p>
              </div>
            </section>

            <section id="liability" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">07</span>
                Limitation of Liability
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  To the maximum extent permitted by law, LogyxCode shall not be
                  liable for any indirect, incidental, special, consequential,
                  or punitive damages, or any loss of profits or revenues,
                  arising out of your use of the service.
                </p>
                <p>
                  The service is provided &quot;as is&quot; and &quot;as
                  available&quot; without warranties of any kind, either express
                  or implied, including but not limited to warranties of
                  merchantability or fitness for a particular purpose.
                </p>
              </div>
            </section>

            <section id="changes" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">08</span>
                Changes to Terms
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  We reserve the right to update these terms at any time. We
                  will notify registered users of significant changes via email
                  or an in-app notification at least 14 days before the changes
                  take effect.
                </p>
              </div>
            </section>

            <section id="contact" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">09</span>
                Contact
              </h2>
              <div className="text-muted-foreground leading-relaxed">
                <p>
                  If you have any questions about these Terms of Service, please
                  contact us at{' '}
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
              <a
                href="/privacy"
                className="hover:text-primary transition-colors"
              >
                Privacy Policy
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

export default TermsPage;
