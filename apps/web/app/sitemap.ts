import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://logyxcode.dev';

  const lastModified = new Date('2026-12-30T00:00:00Z');

  const routes: Array<{
    route: string;
    priority: number;
    changeFrequency:
      | 'always'
      | 'hourly'
      | 'daily'
      | 'weekly'
      | 'monthly'
      | 'yearly'
      | 'never';
  }> = [
    { route: '', priority: 1.0, changeFrequency: 'daily' },
    { route: '/features', priority: 0.8, changeFrequency: 'weekly' },
    { route: '/download', priority: 0.9, changeFrequency: 'weekly' },
    { route: '/changelog', priority: 0.8, changeFrequency: 'weekly' },
    { route: '/docs', priority: 0.8, changeFrequency: 'weekly' },
    { route: '/docs/desktop', priority: 0.8, changeFrequency: 'weekly' },
    { route: '/docs/plugins', priority: 0.8, changeFrequency: 'weekly' },
    { route: '/docs/mcp', priority: 0.8, changeFrequency: 'weekly' },
    { route: '/canvas-playground', priority: 0.8, changeFrequency: 'weekly' },
    { route: '/login', priority: 0.5, changeFrequency: 'monthly' },
    { route: '/signup', priority: 0.5, changeFrequency: 'monthly' },
    { route: '/cookies', priority: 0.5, changeFrequency: 'monthly' },
    { route: '/privacy', priority: 0.5, changeFrequency: 'monthly' },
    { route: '/terms', priority: 0.5, changeFrequency: 'monthly' },
  ];

  return routes.map(({ route, priority, changeFrequency }) => ({
    url: `${baseUrl}${route}`,
    lastModified,
    changeFrequency,
    priority,
  }));
}
