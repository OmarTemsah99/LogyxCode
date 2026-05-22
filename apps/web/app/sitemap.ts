import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://logyxcode.dev';

  const routes = [
    '',
    '/login',
    '/signup',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/docs',
    '/features',
    '/cookies',
    '/privacy',
    '/terms',
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === '' ? 'daily' : 'monthly',
    priority:
      route === ''
        ? 1.0
        : route === '/docs' || route === '/features'
          ? 0.9
          : 0.5,
  }));
}
