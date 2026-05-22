import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin/', '/workspace/', '/share/'],
    },
    sitemap: 'https://logyxcode.dev/sitemap.xml',
  };
}
