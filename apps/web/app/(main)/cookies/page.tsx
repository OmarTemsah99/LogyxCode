import type { Metadata } from 'next';
import Link from 'next/link';
import React from 'react';

export const metadata: Metadata = {
  title: 'Cookie Policy',
  description:
    'Learn which essential authentication cookies and local storage preferences LogyxCode uses on the web—and why Desktop does not use tracking cookies or banners.',
  alternates: {
    canonical: '/cookies',
  },
  openGraph: {
    title: 'Cookie Policy | LogyxCode',
    description:
      'Learn which essential authentication cookies and local storage preferences LogyxCode uses on the web—and why Desktop does not use tracking cookies or banners.',
    url: 'https://logyxcode.dev/cookies',
    siteName: 'LogyxCode',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Cookie Policy | LogyxCode',
    description:
      'Learn which essential authentication cookies and local storage preferences LogyxCode uses on the web—and why Desktop does not use tracking cookies or banners.',
  },
};

const sections = [
  { id: 'what', title: '1. What Are Cookies & Local Storage?' },
  { id: 'how', title: '2. How We Use Them' },
  { id: 'types', title: '3. Cookies & Browser Storage We Use' },
  { id: 'desktop', title: '4. Desktop App' },
  { id: 'third-party', title: '5. Third-Party Trackers' },
  { id: 'managing', title: '6. Managing Cookies' },
  { id: 'contact', title: '7. Contact' },
];

type StorageRow = {
  name: string;
  purpose: string;
  duration: string;
};

const storageCategories: {
  category: string;
  badge: string;
  description: string;
  rows: StorageRow[];
}[] = [
  {
    category: 'Essential Cookies',
    badge: 'Always Active',
    description:
      'Required for Better Auth sign-in sessions and CSRF security on the web app.',
    rows: [
      {
        name: 'better-auth.session_token',
        purpose: 'Authenticates your signed-in web session securely (HTTP-only)',
        duration: 'Up to 30 days',
      },
      {
        name: 'better-auth.csrf_token',
        purpose: 'Protects against cross-site request forgery attacks',
        duration: 'Session',
      },
    ],
  },
  {
    category: 'Preference Cookies & Local Storage',
    badge: 'Functional',
    description:
      'Stores interface settings locally in your browser without tracking you across sites.',
    rows: [
      {
        name: 'sidebar:state',
        purpose: 'Remembers whether the workspace sidebar is expanded or collapsed',
        duration: '1 year',
      },
      {
        name: 'cookie-consent',
        purpose: 'Remembers that you dismissed or accepted the web cookie notice (localStorage)',
        duration: 'Persistent until cleared',
      },
      {
        name: 'theme',
        purpose: 'Remembers your light or dark appearance preference (localStorage)',
        duration: 'Persistent until cleared',
      },
      {
        name: 'Workspace UI & appearance settings',
        purpose: 'Stores editor, accent color, font, and layout preferences (localStorage)',
        duration: 'Persistent until cleared',
      },
    ],
  },
];

const CookiePolicyPage = () => {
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
            Cookie Policy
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
                  Minimal by design
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Essential auth cookies and local UI preferences only. No ad
                  pixels or analytics trackers.
                </p>
              </div>
            </div>
          </aside>

          {/* Content */}
          <main className="space-y-12">
            <section id="what" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">01</span>
                What Are Cookies &amp; Local Storage?
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  Cookies are small text files stored by your browser when you
                  visit a website. Browser{' '}
                  <code className="font-mono text-xs text-foreground">
                    localStorage
                  </code>{' '}
                  serves a similar purpose on-device for interface preferences
                  such as theme and layout state.
                </p>
              </div>
            </section>

            <section id="how" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">02</span>
                How We Use Them
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>On the web app, we use cookies and local storage strictly:</p>
                <ul className="space-y-2 pl-4">
                  {[
                    'To keep you securely signed in and protect against CSRF attacks',
                    'To remember your UI preferences such as sidebar state, theme, accent color, and fonts',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p>
                  We do not use cookies or local storage for advertising,
                  behavioral analytics, or cross-site profiling.
                </p>
              </div>
            </section>

            <section id="types" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">03</span>
                Cookies &amp; Browser Storage We Use
              </h2>
              <div className="space-y-6">
                {storageCategories.map((type) => (
                  <div
                    key={type.category}
                    className="rounded-lg border border-border overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-5 py-3 bg-muted/30 border-b border-border">
                      <span className="font-semibold text-sm">
                        {type.category}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-md font-medium ${
                          type.badge === 'Always Active'
                            ? 'bg-primary/15 text-primary'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {type.badge}
                      </span>
                    </div>
                    <div className="px-5 py-4 overflow-x-auto">
                      <p className="text-sm text-muted-foreground mb-4">
                        {type.description}
                      </p>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-xs text-muted-foreground uppercase tracking-wide">
                            <th className="text-left font-medium pb-2 pr-4">
                              Key / Cookie Name
                            </th>
                            <th className="text-left font-medium pb-2 pr-4">
                              Purpose
                            </th>
                            <th className="text-left font-medium pb-2">
                              Duration
                            </th>
                          </tr>
                        </thead>
                        <tbody className="text-muted-foreground">
                          {type.rows.map((c) => (
                            <tr key={c.name} className="border-t border-border">
                              <td className="py-2 pr-4 font-mono text-xs text-foreground">
                                {c.name}
                              </td>
                              <td className="py-2 pr-4">{c.purpose}</td>
                              <td className="py-2">{c.duration}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section id="desktop" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">04</span>
                LogyxCode Desktop App
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  The native LogyxCode Desktop app does not use browser tracking
                  cookies and suppresses the cookie notice banner automatically.
                  Local workspace data lives inside{' '}
                  <code className="font-mono text-xs text-foreground">
                    &lt;dataDir&gt;/.logyx/
                  </code>
                  , and optional remote sync tokens are stored inside a local{' '}
                  <code className="font-mono text-xs text-foreground">
                    0o600
                  </code>{' '}
                  <code className="font-mono text-xs text-foreground">
                    keystore.json
                  </code>{' '}
                  file.
                </p>
              </div>
            </section>

            <section id="third-party" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">05</span>
                Third-Party Trackers
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  LogyxCode does not load third-party advertising networks,
                  social media tracking widgets, or external analytics cookies
                  on our site. If you choose GitHub or Google OAuth to sign in,
                  those providers may set their own cookies during the
                  authentication redirect.
                </p>
              </div>
            </section>

            <section id="managing" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">06</span>
                Managing Cookies
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  You can clear or block cookies and{' '}
                  <code className="font-mono text-xs text-foreground">
                    localStorage
                  </code>{' '}
                  anytime through your browser settings. Blocking essential
                  authentication cookies will prevent you from staying signed in
                  to the hosted web app.
                </p>
              </div>
            </section>

            <section id="contact" className="scroll-mt-20">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">07</span>
                Contact
              </h2>
              <div className="text-muted-foreground leading-relaxed">
                <p>
                  For questions about this Cookie Policy, reach out at{' '}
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
                href="/privacy"
                className="hover:text-primary transition-colors"
              >
                Privacy Policy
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

export default CookiePolicyPage;
