import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Cookie Policy',
  description:
    'Learn about LogyxCode cookie usage, essential session tokens, and our privacy-first approach to local storage and analytics.',
  alternates: {
    canonical: '/cookies',
  },
  openGraph: {
    title: 'Cookie Policy | LogyxCode',
    description:
      'Learn about LogyxCode cookie usage, essential session tokens, and our privacy-first approach to local storage and analytics.',
    url: 'https://logyxcode.dev/cookies',
    siteName: 'LogyxCode',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Cookie Policy | LogyxCode',
    description:
      'Learn about LogyxCode cookie usage, essential session tokens, and our privacy-first approach to local storage and analytics.',
  },
};

const sections = [
  { id: 'what', title: '1. What Are Cookies?' },
  { id: 'how', title: '2. How We Use Cookies' },
  { id: 'types', title: '3. Types We Use' },
  { id: 'third-party', title: '4. Third-Party Cookies' },
  { id: 'managing', title: '5. Managing Cookies' },
  { id: 'contact', title: '6. Contact' },
];

type CookieRow = {
  name: string;
  purpose: string;
  duration: string;
};

const cookieTypes: {
  category: string;
  badge: string;
  description: string;
  cookies: CookieRow[];
}[] = [
  {
    category: 'Essential',
    badge: 'Always Active',
    description: 'Required for the platform to function. Cannot be disabled.',
    cookies: [
      {
        name: 'better-auth.session_token',
        purpose: 'Manages your authentication session securely',
        duration: '30 days',
      },
      {
        name: 'better-auth.csrf_token',
        purpose: 'Protects against cross-site request forgery attacks',
        duration: 'Session',
      },
    ],
  },
  {
    category: 'Preference',
    badge: 'Optional',
    description: 'Remembers your interface settings for a better experience.',
    cookies: [
      {
        name: 'sidebar:state',
        purpose:
          'Remembers if your navigation sidebar is collapsed or expanded',
        duration: '1 year',
      },
    ],
  },
];

const CookiePolicyPage = () => {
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
            Cookie Policy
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
                  Minimal by design
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  We use only the cookies we need. No ad tracking. No cross-site
                  profiling.
                </p>
              </div>
            </div>
          </aside>

          {/* Content */}
          <main className="space-y-12">
            <section id="what" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">01</span>
                What Are Cookies?
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  Cookies are small text files stored on your device when you
                  visit a website. They enable websites to remember your
                  preferences, keep you logged in, and understand how you use
                  the service.
                </p>
                <p>
                  LogyxCode uses cookies and similar technologies (such as local
                  storage) responsibly and minimally — only what is necessary to
                  run the platform well.
                </p>
              </div>
            </section>

            <section id="how" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">02</span>
                How We Use Cookies
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>We use cookies for three purposes:</p>
                <ul className="space-y-2 pl-4">
                  {[
                    'To keep you securely signed in across sessions',
                    'To remember your preferences such as theme and layout settings',
                    'To collect anonymized analytics that help us improve the product',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-2 w-1 h-1 rounded-full bg-primary/50 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p>
                  We do not use cookies for advertising or cross-site user
                  tracking.
                </p>
              </div>
            </section>

            <section id="types" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">03</span>
                Types We Use
              </h2>
              <div className="space-y-6">
                {cookieTypes.map((type) => (
                  <div
                    key={type.category}
                    className="rounded-lg border border-border overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-5 py-3 bg-muted/30 border-b border-border">
                      <span className="font-semibold text-sm">
                        {type.category} Cookies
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
                    <div className="px-5 py-4">
                      <p className="text-sm text-muted-foreground mb-4">
                        {type.description}
                      </p>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-xs text-muted-foreground uppercase tracking-wide">
                            <th className="text-left font-medium pb-2 pr-4">
                              Cookie Name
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
                          {type.cookies.map((c) => (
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

            <section id="third-party" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">04</span>
                Third-Party Cookies
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  We prioritize your privacy by avoiding third-party tracking
                  scripts. We do not use any advertising networks, social media
                  widgets, or external analytics services that set cookies on
                  your device.
                </p>
                <p>
                  Your interactions with LogyxCode are private by design and
                  stay between you and our local-first architecture.
                </p>
              </div>
            </section>

            <section id="managing" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">05</span>
                Managing Cookies
              </h2>
              <div className="space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  You can control and delete cookies through your browser
                  settings. Most modern browsers allow you to block or clear all
                  cookies, or only cookies from specific sites.
                </p>
                <p>
                  Note that disabling essential cookies will prevent you from
                  staying signed in and may degrade your experience. Preference
                  and analytics cookies can be disabled without affecting core
                  functionality.
                </p>
                <p>
                  You can also opt out of analytics tracking at any time by
                  enabling &quot;Do Not Track&quot; in your browser, which we
                  honour.
                </p>
              </div>
            </section>

            <section id="contact" className="scroll-mt-8">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-3">
                <span className="text-primary/40 font-mono text-sm">06</span>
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
              <a href="/terms" className="hover:text-primary transition-colors">
                Terms of Service
              </a>
              <span>·</span>
              <a
                href="/privacy"
                className="hover:text-primary transition-colors"
              >
                Privacy Policy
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

export default CookiePolicyPage;
